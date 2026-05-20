// Token-snap analyzer for `snap_to_tokens` and `audit_consistency`.
//
// Real-world bug: AI agents create design with hard-coded colors / sizes /
// spacing that happen to match an existing token (e.g. fill #2563EB is
// actually `Devin/Primary/500`).  Lint cannot catch this, but it
// undermines the entire design-system story.  Token-snap walks the tree,
// checks every solid fill / stroke / text style against the file's local
// paint + text styles (and Tokens variable collection), and flags
// hard-coded values that have a matching token — with a concrete
// "bind via fillStyleId: '@Devin/Primary/500'" suggestion.
//
// audit_consistency is the cross-screen cousin: given N root IDs, compute
// the union of palette / typography / spacing actually used and report
// divergences (e.g. Screen A uses #2563EB primary, Screen B uses
// #3B82F6).  This forces multi-screen flows to stay token-clean.

export interface TokenSnapFinding {
  nodeId: string;
  name: string;
  type: string;
  code: string;
  severity: "info" | "warning" | "error";
  issue: string;
  suggestion: string;
  /** If true, apply_linter_fixes can auto-bind. */
  fixable: boolean;
  details: Record<string, any>;
}

const rgbToHex = (c: { r: number; g: number; b: number }) => {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n * 255)))
      .toString(16)
      .padStart(2, "0")
      .toUpperCase();
  return "#" + toHex(c.r) + toHex(c.g) + toHex(c.b);
};

export interface PaintStyleRef {
  id: string;
  name: string;
  hex: string; // single-stop / first-paint SOLID hex
}

export interface TextStyleRef {
  id: string;
  name: string;
  fontFamily: string;
  fontStyle: string;
  fontSize: number;
}

/**
 * Build an in-memory index of local paint + text styles so token-snap can
 * resolve hard-coded values to style names.  Pass `figma` as the source.
 */
export const buildStyleIndex = (figmaApi: any): {
  paints: PaintStyleRef[];
  texts: TextStyleRef[];
} => {
  const paints: PaintStyleRef[] = [];
  const texts: TextStyleRef[] = [];

  try {
    const localPaints =
      figmaApi && typeof figmaApi.getLocalPaintStyles === "function"
        ? figmaApi.getLocalPaintStyles()
        : [];
    for (const ps of localPaints) {
      const p = Array.isArray(ps.paints) && ps.paints.length > 0 ? ps.paints[0] : null;
      if (p && p.type === "SOLID" && p.color) {
        paints.push({ id: ps.id, name: ps.name, hex: rgbToHex(p.color) });
      }
    }
  } catch (_e) {
    // figma API not available (e.g. unit-test environment) — skip
  }

  try {
    const localTexts =
      figmaApi && typeof figmaApi.getLocalTextStyles === "function"
        ? figmaApi.getLocalTextStyles()
        : [];
    for (const ts of localTexts) {
      texts.push({
        id: ts.id,
        name: ts.name,
        fontFamily: ts.fontName ? ts.fontName.family : "",
        fontStyle: ts.fontName ? ts.fontName.style : "",
        fontSize: typeof ts.fontSize === "number" ? ts.fontSize : 0,
      });
    }
  } catch (_e) {
    // ignore
  }

  return { paints, texts };
};

const firstSolidHex = (paints: any): { hex: string; index: number } | null => {
  if (!Array.isArray(paints)) return null;
  for (let i = 0; i < paints.length; i += 1) {
    const p = paints[i];
    if (p && p.type === "SOLID" && p.color) {
      return { hex: rgbToHex(p.color), index: i };
    }
  }
  return null;
};

const walk = (node: any, fn: (n: any) => void) => {
  if (!node) return;
  fn(node);
  if (Array.isArray(node.children)) {
    for (const c of node.children) walk(c, fn);
  }
};

/**
 * Snap hard-coded values in a subtree to existing local styles.  Pure
 * function over (root, index) so the unit tests can pass synthetic
 * indices without a live Figma file.
 */
export const snapToTokens = (
  root: any,
  index: { paints: PaintStyleRef[]; texts: TextStyleRef[] },
): TokenSnapFinding[] => {
  const findings: TokenSnapFinding[] = [];
  const paintByHex = new Map<string, PaintStyleRef>();
  for (const p of index.paints) {
    // Last-write-wins is fine; designs typically have 1 style per hex.
    paintByHex.set(p.hex.toUpperCase(), p);
  }

  walk(root, (n) => {
    if (!n || typeof n !== "object") return;
    const base = { nodeId: n.id, name: n.name, type: n.type };

    // Fill snap.
    if (Array.isArray(n.fills) && !n.fillStyleId) {
      const fillHit = firstSolidHex(n.fills);
      if (fillHit) {
        const match = paintByHex.get(fillHit.hex);
        if (match) {
          findings.push({
            ...base,
            code: "fill-matches-token",
            severity: "warning",
            issue: `fill ${fillHit.hex} matches paint style '${match.name}' but is hard-coded.`,
            suggestion: `Set fillStyleId: '@${match.name}' (id ${match.id}) instead of inline fill.`,
            fixable: true,
            details: {
              hex: fillHit.hex,
              styleName: match.name,
              styleId: match.id,
              kind: "fill",
            },
          });
        }
      }
    }

    // Stroke snap.
    if (Array.isArray(n.strokes) && !n.strokeStyleId) {
      const strokeHit = firstSolidHex(n.strokes);
      if (strokeHit) {
        const match = paintByHex.get(strokeHit.hex);
        if (match) {
          findings.push({
            ...base,
            code: "stroke-matches-token",
            severity: "warning",
            issue: `stroke ${strokeHit.hex} matches paint style '${match.name}' but is hard-coded.`,
            suggestion: `Set strokeStyleId: '@${match.name}' (id ${match.id}) instead of inline stroke.`,
            fixable: true,
            details: {
              hex: strokeHit.hex,
              styleName: match.name,
              styleId: match.id,
              kind: "stroke",
            },
          });
        }
      }
    }

    // Text style snap.
    if (
      n.type === "TEXT" &&
      !n.textStyleId &&
      n.fontName &&
      typeof n.fontSize === "number"
    ) {
      const fam = n.fontName.family || "";
      const sty = n.fontName.style || "";
      const sz = n.fontSize;
      const match = index.texts.find(
        (t) =>
          t.fontFamily === fam &&
          t.fontStyle === sty &&
          Math.abs(t.fontSize - sz) < 0.5,
      );
      if (match) {
        findings.push({
          ...base,
          code: "text-matches-token",
          severity: "warning",
          issue: `text ${fam} ${sty} ${sz}px matches text style '${match.name}' but is hard-coded.`,
          suggestion: `Set textStyleId: '@${match.name}' (id ${match.id}) instead of inline font.`,
          fixable: true,
          details: {
            styleName: match.name,
            styleId: match.id,
            fontFamily: fam,
            fontStyle: sty,
            fontSize: sz,
          },
        });
      }
    }
  });

  return findings;
};

// ─────────────────────────────────────── audit_consistency (cross-screen)

export interface ScreenSummary {
  rootId: string;
  rootName: string;
  fontFamilies: string[];
  uniqueFills: string[];
  spacingValues: number[];
  cornerRadii: number[];
}

export interface ConsistencyDivergence {
  code:
    | "fonts-diverge"
    | "primary-fills-diverge"
    | "spacing-scales-diverge"
    | "radii-diverge";
  severity: "info" | "warning";
  issue: string;
  suggestion: string;
  /** Map of rootId -> value(s) that differ */
  perRoot: Record<string, any>;
}

export interface ConsistencyReport {
  screens: ScreenSummary[];
  divergences: ConsistencyDivergence[];
  /** Aggregate counts across all screens */
  aggregate: {
    uniqueFonts: string[];
    uniqueFills: string[];
    uniqueSpacing: number[];
    uniqueRadii: number[];
  };
}

const summarizeScreen = (root: any): ScreenSummary => {
  const fonts = new Set<string>();
  const fills = new Set<string>();
  const spacings: number[] = [];
  const radii: number[] = [];

  walk(root, (n) => {
    if (n.type === "TEXT" && n.fontName && typeof n.fontName.family === "string") {
      fonts.add(n.fontName.family);
    }
    const hit = firstSolidHex(n.fills);
    if (hit) fills.add(hit.hex);
    const padCandidates = [
      n.paddingTop,
      n.paddingBottom,
      n.paddingLeft,
      n.paddingRight,
      n.itemSpacing,
    ];
    for (const v of padCandidates) {
      if (typeof v === "number" && Number.isFinite(v) && v > 0) spacings.push(v);
    }
    if (typeof n.cornerRadius === "number" && n.cornerRadius > 0) {
      radii.push(n.cornerRadius);
    }
  });

  return {
    rootId: (root as any).id || "",
    rootName: (root as any).name || "",
    fontFamilies: Array.from(fonts).sort(),
    uniqueFills: Array.from(fills).sort(),
    spacingValues: Array.from(new Set(spacings.map((v) => Math.round(v)))).sort(
      (a, b) => a - b,
    ),
    cornerRadii: Array.from(new Set(radii.map((v) => Math.round(v)))).sort(
      (a, b) => a - b,
    ),
  };
};

export const auditConsistency = (roots: any[]): ConsistencyReport => {
  const screens = roots.map(summarizeScreen);
  const divergences: ConsistencyDivergence[] = [];

  if (screens.length < 2) {
    return {
      screens,
      divergences,
      aggregate: {
        uniqueFonts: Array.from(
          new Set(screens.flatMap((s) => s.fontFamilies)),
        ).sort(),
        uniqueFills: Array.from(
          new Set(screens.flatMap((s) => s.uniqueFills)),
        ).sort(),
        uniqueSpacing: Array.from(
          new Set(screens.flatMap((s) => s.spacingValues)),
        ).sort((a, b) => a - b),
        uniqueRadii: Array.from(
          new Set(screens.flatMap((s) => s.cornerRadii)),
        ).sort((a, b) => a - b),
      },
    };
  }

  // Fonts: every screen should use the same set; differences are flagged.
  const fontUnion = new Set(screens.flatMap((s) => s.fontFamilies));
  if (fontUnion.size > 1) {
    const screenFontMismatch = screens.filter((s) => {
      // a screen "diverges" if its font set is strictly a different set
      // than the first screen's set.
      const first = new Set(screens[0].fontFamilies);
      const me = new Set(s.fontFamilies);
      if (first.size !== me.size) return true;
      for (const f of me) if (!first.has(f)) return true;
      return false;
    });
    if (screenFontMismatch.length > 0) {
      const perRoot: Record<string, string[]> = {};
      for (const s of screens) perRoot[s.rootId] = s.fontFamilies;
      divergences.push({
        code: "fonts-diverge",
        severity: "warning",
        issue: `Screens use different font families (${Array.from(fontUnion).join(", ")}).`,
        suggestion:
          "Standardize on 1 primary family across all screens (e.g. Inter). Replace stray fonts on the divergent screens.",
        perRoot,
      });
    }
  }

  // Primary fills: any color appearing on ≥1 screen but missing on others
  // is a candidate divergence.  We focus on saturated colors (likely
  // accent / primary) — neutrals near-grayscale are often legitimately
  // missing on some screens.
  const isAccent = (hex: string) => {
    const m = hex.replace("#", "");
    if (m.length !== 6) return false;
    const r = parseInt(m.slice(0, 2), 16);
    const g = parseInt(m.slice(2, 4), 16);
    const b = parseInt(m.slice(4, 6), 16);
    return Math.max(r, g, b) - Math.min(r, g, b) > 50;
  };
  const accentPerScreen = screens.map((s) => s.uniqueFills.filter(isAccent));
  const accentUnion = new Set(accentPerScreen.flat());
  if (accentUnion.size >= 2) {
    // If at least 2 screens have accent fills, and they don't intersect,
    // we likely have rival primary colors.
    const overlap = (() => {
      const sets = accentPerScreen.filter((a) => a.length > 0).map((a) => new Set(a));
      if (sets.length < 2) return true;
      const ref = sets[0];
      for (let i = 1; i < sets.length; i += 1) {
        let common = false;
        for (const x of sets[i]) {
          if (ref.has(x)) {
            common = true;
            break;
          }
        }
        if (!common) return false;
      }
      return true;
    })();
    if (!overlap) {
      const perRoot: Record<string, string[]> = {};
      for (let i = 0; i < screens.length; i += 1) {
        perRoot[screens[i].rootId] = accentPerScreen[i];
      }
      divergences.push({
        code: "primary-fills-diverge",
        severity: "warning",
        issue:
          "Different screens use different accent / primary colors — no shared primary.",
        suggestion:
          "Choose a single Primary/500 paint style and apply via fillStyleId on the CTA / brand surfaces of every screen.",
        perRoot,
      });
    }
  }

  // Spacing scales: union of spacing values across screens > 10 distinct
  // values is suspicious; some screens may be using a different ladder.
  const allSpacing = new Set(screens.flatMap((s) => s.spacingValues));
  if (allSpacing.size > 10) {
    const perRoot: Record<string, number[]> = {};
    for (const s of screens) perRoot[s.rootId] = s.spacingValues;
    divergences.push({
      code: "spacing-scales-diverge",
      severity: "info",
      issue: `Combined screens use ${allSpacing.size} distinct spacing values — likely multiple competing scales.`,
      suggestion:
        "Adopt one t-shirt scale (4/8/12/16/24/32) and re-snap divergent screens via apply_linter_fixes with the padding/item_spacing codes.",
      perRoot,
    });
  }

  // Radii: combined unique > 5
  const allRadii = new Set(screens.flatMap((s) => s.cornerRadii));
  if (allRadii.size > 5) {
    const perRoot: Record<string, number[]> = {};
    for (const s of screens) perRoot[s.rootId] = s.cornerRadii;
    divergences.push({
      code: "radii-diverge",
      severity: "info",
      issue: `Combined screens use ${allRadii.size} distinct corner radii — pick a fixed set (e.g. 4/8/12/full).`,
      suggestion:
        "Standardize the radius scale and update divergent components to match.",
      perRoot,
    });
  }

  return {
    screens,
    divergences,
    aggregate: {
      uniqueFonts: Array.from(fontUnion).sort(),
      uniqueFills: Array.from(
        new Set(screens.flatMap((s) => s.uniqueFills)),
      ).sort(),
      uniqueSpacing: Array.from(allSpacing).sort((a, b) => a - b),
      uniqueRadii: Array.from(allRadii).sort((a, b) => a - b),
    },
  };
};
