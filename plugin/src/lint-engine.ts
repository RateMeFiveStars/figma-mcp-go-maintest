// Linter rules used by `run_design_linter`.  Findings are structured
// (`code`, `severity`, `suggestion`, `fixable`, `details`) so AI agents can
// drive a feedback loop: read warnings → call `apply_linter_fixes` with the
// codes they want auto-fixed → re-lint.

export type LintSeverity = "info" | "warning" | "error";

export interface LintFinding {
  nodeId: string;
  name: string;
  type: string;
  /** Stable identifier for the rule, used by apply_linter_fixes. */
  code: string;
  severity: LintSeverity;
  /** Human-readable summary kept short. */
  issue: string;
  /** Optional concrete recommendation the AI can act on. */
  suggestion?: string;
  /** Whether apply_linter_fixes can auto-resolve this finding. */
  fixable: boolean;
  /** Extra context the fixer or the AI needs (e.g. nearest 8pt value). */
  details?: Record<string, any>;
}

const getLuminance = (r: number, g: number, b: number) => {
  const [lr, lg, lb] = [r, g, b].map((c) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4),
  );
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
};

export const getContrastRatio = (fg: RGB, bg: RGB) => {
  const lum1 = getLuminance(fg.r, fg.g, fg.b);
  const lum2 = getLuminance(bg.r, bg.g, bg.b);
  const brightest = Math.max(lum1, lum2);
  const darkest = Math.min(lum1, lum2);
  return (brightest + 0.05) / (darkest + 0.05);
};

const isMeaninglessName = (name: string, type: string) => {
  const lowerName = name.toLowerCase();
  const lowerType = type.toLowerCase();
  if (lowerName === lowerType) return true;
  if (new RegExp(`^${lowerType} \\d+$`, "i").test(name)) return true;
  if (/^frame \d+$/i.test(name)) return true;
  if (/^rectangle \d+$/i.test(name)) return true;
  if (/^group \d+$/i.test(name)) return true;
  return false;
};

const nearestMultiple = (value: number, base: number) =>
  Math.round(value / base) * base;

const isLargeText = (n: any) => {
  // WCAG 2.1: "large text" is ≥18pt regular or ≥14pt bold.  Figma stores
  // font size in px; we approximate 1pt = 1.333px for the threshold.
  const sizePx = typeof n.fontSize === "number" ? n.fontSize : 0;
  if (sizePx >= 24) return true; // ~18pt
  if (sizePx >= 18.66) {
    const style =
      n.fontName && n.fontName !== Symbol.for("figma.mixed") ? n.fontName.style || "" : "";
    return /bold|black|heavy|extra/i.test(style);
  }
  return false;
};

const lintNode = (n: any, parent: any, findings: LintFinding[]) => {
  if ("visible" in n && !n.visible) return;

  const base = { nodeId: n.id, name: n.name, type: n.type };

  // ── Naming ────────────────────────────────────────────────────────────────
  if (
    isMeaninglessName(n.name, n.type) &&
    n.type !== "DOCUMENT" &&
    n.type !== "PAGE"
  ) {
    findings.push({
      ...base,
      code: "meaningless_name",
      severity: "warning",
      issue: "Meaningless name",
      suggestion: "Rename to describe role (e.g. 'Card / Header', 'CTA Button').",
      fixable: false,
    });
  }

  // ── Auto-layout & 8pt grid ────────────────────────────────────────────────
  if (n.type === "FRAME" || n.type === "COMPONENT" || n.type === "INSTANCE") {
    if (n.layoutMode && n.layoutMode !== "NONE") {
      const padFields = [
        ["paddingTop", n.paddingTop],
        ["paddingRight", n.paddingRight],
        ["paddingBottom", n.paddingBottom],
        ["paddingLeft", n.paddingLeft],
      ] as const;
      for (const [field, p] of padFields) {
        if (typeof p === "number" && p > 0 && p % 8 !== 0) {
          findings.push({
            ...base,
            code: "padding_not_8pt",
            severity: "warning",
            issue: `${field}=${p}px is not a multiple of 8`,
            suggestion: `Round to ${nearestMultiple(p, 8)}px to match 8pt grid.`,
            fixable: true,
            details: { field, current: p, suggested: nearestMultiple(p, 8) },
          });
        }
      }
      if (
        typeof n.itemSpacing === "number" &&
        n.itemSpacing > 0 &&
        n.itemSpacing % 8 !== 0
      ) {
        findings.push({
          ...base,
          code: "item_spacing_not_8pt",
          severity: "warning",
          issue: `itemSpacing=${n.itemSpacing}px is not a multiple of 8`,
          suggestion: `Round to ${nearestMultiple(n.itemSpacing, 8)}px.`,
          fixable: true,
          details: {
            current: n.itemSpacing,
            suggested: nearestMultiple(n.itemSpacing, 8),
          },
        });
      }
    } else if (Array.isArray(n.children) && n.children.length > 1) {
      // Suggest the most likely orientation based on child layout.
      const visibleChildren = n.children.filter((c: any) => c.visible !== false);
      const orientation = (() => {
        if (visibleChildren.length < 2) return "VERTICAL" as const;
        const sortedY = [...visibleChildren].sort((a, b) => a.y - b.y);
        const stacks = sortedY.every(
          (c: any, i: number) => i === 0 || c.y >= sortedY[i - 1].y + sortedY[i - 1].height - 1,
        );
        if (stacks) return "VERTICAL" as const;
        const sortedX = [...visibleChildren].sort((a, b) => a.x - b.x);
        const rows = sortedX.every(
          (c: any, i: number) => i === 0 || c.x >= sortedX[i - 1].x + sortedX[i - 1].width - 1,
        );
        if (rows) return "HORIZONTAL" as const;
        return "VERTICAL" as const;
      })();
      findings.push({
        ...base,
        code: "missing_autolayout",
        severity: "warning",
        issue: `Frame has ${n.children.length} children but no auto-layout`,
        suggestion: `Enable ${orientation} auto-layout so children flow consistently.`,
        fixable: true,
        details: { suggested: orientation },
      });
    }
  }

  // ── Contrast ──────────────────────────────────────────────────────────────
  if (
    n.type === "TEXT" &&
    Array.isArray(n.fills) &&
    n.fills.length === 1 &&
    n.fills[0].type === "SOLID" &&
    parent &&
    "fills" in parent &&
    Array.isArray(parent.fills) &&
    parent.fills.length === 1 &&
    parent.fills[0].type === "SOLID"
  ) {
    const fg = n.fills[0].color as RGB;
    const bg = parent.fills[0].color as RGB;
    const ratio = getContrastRatio(fg, bg);
    const minRatio = isLargeText(n) ? 3.0 : 4.5;
    if (ratio < minRatio) {
      findings.push({
        ...base,
        code: "contrast_below_wcag_aa",
        severity: "error",
        issue: `Contrast ${ratio.toFixed(2)}:1 is below WCAG AA (${minRatio}:1)`,
        suggestion: isLargeText(n)
          ? "Darken text or lighten background; or use a paint style with a known AA combo."
          : "Use stronger fg/bg combination — e.g. text #111827 on #F9FAFB.",
        fixable: false,
        details: { ratio: Number(ratio.toFixed(2)), threshold: minRatio },
      });
    }
  }

  // ── Off-frame children ────────────────────────────────────────────────────
  if (
    parent &&
    typeof parent.width === "number" &&
    typeof parent.height === "number" &&
    parent.type !== "PAGE" &&
    typeof n.x === "number" &&
    typeof n.y === "number"
  ) {
    const childRight = n.x + (n.width || 0);
    const childBottom = n.y + (n.height || 0);
    const overflowsX = n.x < -0.5 || childRight > parent.width + 0.5;
    const overflowsY = n.y < -0.5 || childBottom > parent.height + 0.5;
    const isAutoLayoutChild =
      parent.layoutMode && parent.layoutMode !== "NONE";
    if ((overflowsX || overflowsY) && !isAutoLayoutChild) {
      findings.push({
        ...base,
        code: "child_off_frame",
        severity: "warning",
        issue: `Child sits outside parent bounds (parent ${parent.width}x${parent.height})`,
        suggestion: "Resize parent, reposition child, or switch parent to auto-layout.",
        fixable: false,
        details: {
          parentSize: { width: parent.width, height: parent.height },
          childOrigin: { x: n.x, y: n.y },
          childSize: { width: n.width, height: n.height },
        },
      });
    }
  }

  // ── Stacked-at-corner detection ──────────────────────────────────────────
  // Final safety net for the "AI created a screen but everything is in one
  // corner" failure mode. If a free-positioning container (layoutMode = NONE)
  // has 2+ visible children that all share the same (x,y), we know they are
  // overlapping. Flag as error so verify mode catches it even when smart
  // defaults were bypassed.
  if (
    (n.type === "FRAME" || n.type === "COMPONENT" || n.type === "INSTANCE") &&
    (!n.layoutMode || n.layoutMode === "NONE") &&
    Array.isArray(n.children)
  ) {
    const visible = n.children.filter((c: any) => c && c.visible !== false);
    if (visible.length >= 2) {
      const samePos = visible.every(
        (c: any) =>
          typeof c.x === "number" &&
          typeof c.y === "number" &&
          Math.abs(c.x - visible[0].x) < 0.5 &&
          Math.abs(c.y - visible[0].y) < 0.5,
      );
      if (samePos) {
        findings.push({
          ...base,
          code: "children_stacked_at_origin",
          severity: "error",
          issue: `${visible.length} children all overlap at (${visible[0].x}, ${visible[0].y}) — they are stacked on top of each other`,
          suggestion:
            "Enable auto-layout on this frame (VERTICAL or HORIZONTAL) so children flow instead of overlapping. Use apply_linter_fixes to fix automatically.",
          fixable: true,
          details: {
            stackedCount: visible.length,
            origin: { x: visible[0].x, y: visible[0].y },
            suggested: "VERTICAL",
          },
        });
      }
    }
  }

  if ("children" in n && Array.isArray(n.children)) {
    for (const child of n.children) lintNode(child, n, findings);
  }
};

export const lintTree = (root: any): LintFinding[] => {
  const findings: LintFinding[] = [];
  lintNode(root, null, findings);
  return findings;
};

// ── Auto-fixer ────────────────────────────────────────────────────────────────
//
// applyLinterFix accepts a single node + a finding `code` and tries to mutate
// the node accordingly.  Returns true if the fix was applied.  Each branch is
// defensive — the node may not own the property in older Figma versions.
export const applyLinterFix = (
  node: any,
  code: string,
  details: any,
): { applied: boolean; note?: string } => {
  switch (code) {
    case "padding_not_8pt": {
      if (!details || !details.field || details.suggested == null) {
        return { applied: false, note: "missing details.field/suggested" };
      }
      if (!(details.field in node)) {
        return { applied: false, note: `node has no ${details.field}` };
      }
      try {
        node[details.field] = Number(details.suggested);
        return { applied: true };
      } catch (e) {
        return { applied: false, note: e instanceof Error ? e.message : String(e) };
      }
    }
    case "item_spacing_not_8pt": {
      if (!details || details.suggested == null) {
        return { applied: false, note: "missing details.suggested" };
      }
      if (!("itemSpacing" in node)) return { applied: false, note: "no itemSpacing" };
      try {
        node.itemSpacing = Number(details.suggested);
        return { applied: true };
      } catch (e) {
        return { applied: false, note: e instanceof Error ? e.message : String(e) };
      }
    }
    case "missing_autolayout": {
      if (!("layoutMode" in node)) return { applied: false, note: "no layoutMode" };
      const orientation = details && details.suggested === "HORIZONTAL" ? "HORIZONTAL" : "VERTICAL";
      try {
        node.layoutMode = orientation;
        if ("itemSpacing" in node && (node.itemSpacing == null || node.itemSpacing <= 0)) {
          node.itemSpacing = 8;
        }
        return { applied: true };
      } catch (e) {
        return { applied: false, note: e instanceof Error ? e.message : String(e) };
      }
    }
    case "children_stacked_at_origin": {
      // Promote to auto-layout so the overlapping children flow instead of
      // stacking. Default to VERTICAL — the most common layout for screens.
      if (!("layoutMode" in node)) return { applied: false, note: "no layoutMode" };
      const orientation =
        details && details.suggested === "HORIZONTAL" ? "HORIZONTAL" : "VERTICAL";
      try {
        node.layoutMode = orientation;
        if ("paddingTop" in node && (node.paddingTop == null || node.paddingTop === 0)) {
          node.paddingTop = 16;
          node.paddingRight = 16;
          node.paddingBottom = 16;
          node.paddingLeft = 16;
        }
        if ("itemSpacing" in node && (node.itemSpacing == null || node.itemSpacing <= 0)) {
          node.itemSpacing = 12;
        }
        return { applied: true };
      } catch (e) {
        return { applied: false, note: e instanceof Error ? e.message : String(e) };
      }
    }
    default:
      return { applied: false, note: "no auto-fix available for this code" };
  }
};
