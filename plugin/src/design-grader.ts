// Design quality grader for `grade_design`.
//
// Rule-based UI quality scoring across 5 dimensions:
//
//   1. typography  - hierarchy: are there distinct heading vs body sizes?
//                    Are weights used purposefully?
//   2. color       - palette health: how many unique fills/strokes? Too
//                    many = inconsistent.  All on a token? Even better.
//   3. spacing     - rhythm: do paddings / item-spacings land on a
//                    consistent base (4/8/12/16/24/32) or are values
//                    arbitrary?
//   4. hierarchy   - does the "primary CTA" actually stand out
//                    (largest button, accent fill, higher visual weight)?
//   5. consistency - duplicated near-duplicate values (e.g. cornerRadius
//                    4 vs 6 vs 8 mixed across siblings) hurt visual
//                    polish.
//
// Each dimension yields a 0-100 sub-score and a list of concise findings;
// the overall score is the rounded mean, mapped to a letter grade.  This
// runs entirely on the spec tree currently in the file — no vision API
// dependency, no network — so it is cheap and deterministic, which is
// exactly what a weaker AI needs for a refinement loop.
//
// Returned alongside is a `topSuggestions` array (the K most-actionable
// findings across all dimensions) so an AI can decide what to fix first
// without reading the entire detail bag.

export type GradeDimension =
  | "typography"
  | "color"
  | "spacing"
  | "hierarchy"
  | "consistency";

export interface GradeFinding {
  dimension: GradeDimension;
  /** Stable identifier for the rule, useful for filtering or autofix. */
  code: string;
  severity: "info" | "warning" | "error";
  /** Short human-readable description of what's off. */
  issue: string;
  /** Concrete next action the AI can take. */
  suggestion: string;
  /** Optional extra context the AI may want. */
  details?: Record<string, any>;
}

export interface DimensionScore {
  dimension: GradeDimension;
  score: number;
  findings: GradeFinding[];
}

export interface DesignGrade {
  rootId: string;
  rootName: string;
  /** Rounded mean of dimension scores, 0..100. */
  score: number;
  /** Letter grade derived from the score. */
  letter: string;
  dimensions: DimensionScore[];
  /** Top-N suggestions across all dimensions sorted by severity. */
  topSuggestions: GradeFinding[];
}

const ALLOWED_BASES = [4, 8, 12, 16, 20, 24, 32, 40, 48, 56, 64];
const PRIMARY_ACCENT_LIKE = (hex: string) => {
  // Accent-ish if it is NOT close to neutral grayscale.  We use a fairly
  // generous threshold because real design-system grays (e.g. Tailwind's
  // gray-400 #9CA3AF) carry a small blue/warm tint with a channel spread
  // of ~20-30.  Vibrant colors (blue/red/green/purple) have a spread of
  // 80+ so anything above 50 is clearly "saturated".
  const m = hex.replace("#", "").toLowerCase();
  if (m.length !== 6) return false;
  const r = parseInt(m.slice(0, 2), 16);
  const g = parseInt(m.slice(2, 4), 16);
  const b = parseInt(m.slice(4, 6), 16);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max - min > 50;
};

const rgbToHex = (c: { r: number; g: number; b: number }) => {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n * 255)))
      .toString(16)
      .padStart(2, "0")
      .toUpperCase();
  return "#" + toHex(c.r) + toHex(c.g) + toHex(c.b);
};

const walk = (node: any, fn: (n: any) => void): void => {
  fn(node);
  if (Array.isArray(node.children)) {
    for (const c of node.children) walk(c, fn);
  }
};

// Extract solid-paint hex from a node (fill or stroke).
const solidHex = (paint: any): string | null => {
  if (!paint || paint.type !== "SOLID" || !paint.color) return null;
  return rgbToHex(paint.color);
};

const firstSolidFillHex = (n: any): string | null => {
  if (!Array.isArray(n.fills)) return null;
  for (const p of n.fills) {
    const hex = solidHex(p);
    if (hex) return hex;
  }
  return null;
};

const firstSolidStrokeHex = (n: any): string | null => {
  if (!Array.isArray(n.strokes)) return null;
  for (const p of n.strokes) {
    const hex = solidHex(p);
    if (hex) return hex;
  }
  return null;
};

// ----------------------------------------------------- DIMENSION: TYPOGRAPHY
const gradeTypography = (root: any): DimensionScore => {
  const sizes: number[] = [];
  const families = new Set<string>();
  walk(root, (n) => {
    if (n && n.type === "TEXT" && typeof n.fontSize === "number") {
      sizes.push(n.fontSize);
      const f = n.fontName && n.fontName.family;
      if (typeof f === "string") families.add(f);
    }
  });

  const findings: GradeFinding[] = [];
  let score = 100;
  const uniqueSizes = Array.from(new Set(sizes.map((s) => Math.round(s)))).sort(
    (a, b) => a - b,
  );

  if (sizes.length === 0) {
    // Nothing to grade — neutral score.
    return { dimension: "typography", score: 100, findings };
  }

  // Hierarchy: a healthy screen has 3–6 distinct sizes.
  if (uniqueSizes.length === 1) {
    score -= 25;
    findings.push({
      dimension: "typography",
      code: "type-no-hierarchy",
      severity: "warning",
      issue: "All text uses the same size — no visual hierarchy.",
      suggestion:
        "Introduce at least 2–3 distinct sizes (e.g. heading 24, subhead 16, body 14) so users can scan the screen.",
      details: { uniqueSizes },
    });
  } else if (uniqueSizes.length > 8) {
    score -= 20;
    findings.push({
      dimension: "typography",
      code: "type-too-many-sizes",
      severity: "warning",
      issue: `${uniqueSizes.length} distinct text sizes — typography ladder is fragmented.`,
      suggestion:
        "Collapse close sizes (e.g. 13/14/15 → 14) so you have 3–6 well-defined steps.",
      details: { uniqueSizes },
    });
  }

  // Heading presence: at least one node ≥18 (loose "heading") is expected
  // on a non-trivial screen.
  if (sizes.length >= 5 && uniqueSizes[uniqueSizes.length - 1] < 18) {
    score -= 15;
    findings.push({
      dimension: "typography",
      code: "type-no-heading",
      severity: "info",
      issue: "No heading-sized text (no element ≥18px).",
      suggestion:
        "Add a heading at the top of the screen (≥20px, SemiBold/Bold) to anchor the eye.",
      details: { largestSize: uniqueSizes[uniqueSizes.length - 1] },
    });
  }

  // Font family discipline: more than 2 families on a single screen is
  // almost always accidental.
  if (families.size > 2) {
    score -= 15;
    findings.push({
      dimension: "typography",
      code: "type-too-many-fonts",
      severity: "warning",
      issue: `${families.size} font families used — typography lacks discipline.`,
      suggestion:
        "Stick to 1 primary family (e.g. Inter) plus optionally 1 mono family for code.",
      details: { families: Array.from(families) },
    });
  }

  // Typography ladder ratio sanity: if min→max ratio < 1.4 the hierarchy
  // is too compressed (likely uniform).
  if (uniqueSizes.length >= 2) {
    const min = uniqueSizes[0];
    const max = uniqueSizes[uniqueSizes.length - 1];
    if (max / Math.max(1, min) < 1.4) {
      score -= 10;
      findings.push({
        dimension: "typography",
        code: "type-flat-ladder",
        severity: "info",
        issue: `Size range ${min}→${max} is too narrow to create clear hierarchy.`,
        suggestion:
          "Push heading sizes up (≥1.5× body) or pull caption sizes down for stronger contrast.",
        details: { minSize: min, maxSize: max, ratio: max / Math.max(1, min) },
      });
    }
  }

  return { dimension: "typography", score: Math.max(0, score), findings };
};

// ---------------------------------------------------------- DIMENSION: COLOR
const gradeColor = (root: any): DimensionScore => {
  const fillHex: string[] = [];
  const strokeHex: string[] = [];
  walk(root, (n) => {
    const f = firstSolidFillHex(n);
    if (f) fillHex.push(f);
    const s = firstSolidStrokeHex(n);
    if (s) strokeHex.push(s);
  });

  const uniqueFills = Array.from(new Set(fillHex));
  const uniqueStrokes = Array.from(new Set(strokeHex));
  const totalUnique = new Set([...uniqueFills, ...uniqueStrokes]).size;
  const findings: GradeFinding[] = [];
  let score = 100;

  if (fillHex.length === 0 && strokeHex.length === 0) {
    return { dimension: "color", score: 100, findings };
  }

  // Palette breadth.
  if (totalUnique > 16) {
    score -= 30;
    findings.push({
      dimension: "color",
      code: "color-palette-too-large",
      severity: "warning",
      issue: `${totalUnique} distinct colors in use — palette is fragmented.`,
      suggestion:
        "Reduce to ≤12 unique colors. Consolidate near-duplicates (e.g. #F3F4F6 vs #F4F5F7) into a single token.",
      details: { totalUnique, fills: uniqueFills, strokes: uniqueStrokes },
    });
  } else if (totalUnique > 12) {
    score -= 15;
    findings.push({
      dimension: "color",
      code: "color-palette-large",
      severity: "info",
      issue: `${totalUnique} distinct colors — slightly above the recommended 12.`,
      suggestion: "Aim for ≤12 unique colors per screen for a tighter look.",
      details: { totalUnique },
    });
  }

  // Accent presence: a screen with zero accent colors usually looks flat.
  const hasAccent = uniqueFills.some(PRIMARY_ACCENT_LIKE);
  if (!hasAccent && uniqueFills.length >= 3) {
    score -= 20;
    findings.push({
      dimension: "color",
      code: "color-no-accent",
      severity: "info",
      issue: "No accent color detected — the design reads as flat/grayscale.",
      suggestion:
        "Introduce a single accent (e.g. Primary/500) on the most important CTA, link, or active state.",
      details: { fills: uniqueFills },
    });
  }

  // Near-duplicate fills detection: any two fills within rgb euclidean
  // distance ≤ 16 count as near-duplicates.
  const nearDupes: string[][] = [];
  for (let i = 0; i < uniqueFills.length; i += 1) {
    for (let j = i + 1; j < uniqueFills.length; j += 1) {
      const a = uniqueFills[i];
      const b = uniqueFills[j];
      const ar = parseInt(a.slice(1, 3), 16);
      const ag = parseInt(a.slice(3, 5), 16);
      const ab = parseInt(a.slice(5, 7), 16);
      const br = parseInt(b.slice(1, 3), 16);
      const bg = parseInt(b.slice(3, 5), 16);
      const bb = parseInt(b.slice(5, 7), 16);
      const dist = Math.sqrt(
        (ar - br) ** 2 + (ag - bg) ** 2 + (ab - bb) ** 2,
      );
      if (dist > 0 && dist <= 16) nearDupes.push([a, b]);
    }
  }
  if (nearDupes.length > 0) {
    score -= Math.min(15, nearDupes.length * 5);
    findings.push({
      dimension: "color",
      code: "color-near-duplicates",
      severity: "info",
      issue: `${nearDupes.length} near-duplicate fill colors detected.`,
      suggestion:
        "Pick one canonical value per role (e.g. Surface/Card) and replace the near-duplicates.",
      details: { pairs: nearDupes.slice(0, 6) },
    });
  }

  return { dimension: "color", score: Math.max(0, score), findings };
};

// --------------------------------------------------------- DIMENSION: SPACING
const gradeSpacing = (root: any): DimensionScore => {
  const values: number[] = [];
  walk(root, (n) => {
    const candidates = [
      n.paddingTop,
      n.paddingBottom,
      n.paddingLeft,
      n.paddingRight,
      n.itemSpacing,
    ];
    for (const v of candidates) {
      if (typeof v === "number" && Number.isFinite(v) && v > 0) values.push(v);
    }
  });

  const findings: GradeFinding[] = [];
  let score = 100;
  if (values.length === 0) {
    return { dimension: "spacing", score: 100, findings };
  }

  // Off-scale ratio.
  const offScale = values.filter(
    (v) => !ALLOWED_BASES.includes(Math.round(v)),
  );
  const offRatio = offScale.length / values.length;
  if (offRatio > 0.4) {
    score -= 35;
    findings.push({
      dimension: "spacing",
      code: "spacing-off-scale",
      severity: "warning",
      issue: `${Math.round(offRatio * 100)}% of paddings / gaps are off the 4/8 base scale.`,
      suggestion:
        "Round values to the nearest 4 (or 8 when ≥16). run apply_linter_fixes({ codes: ['padding_not_8pt','item_spacing_not_8pt'] }).",
      details: {
        offCount: offScale.length,
        totalCount: values.length,
        sampleOff: Array.from(new Set(offScale)).slice(0, 5),
      },
    });
  } else if (offRatio > 0.15) {
    score -= 15;
    findings.push({
      dimension: "spacing",
      code: "spacing-some-off-scale",
      severity: "info",
      issue: `${Math.round(offRatio * 100)}% of paddings / gaps are off the 4/8 base scale.`,
      suggestion:
        "Snap remaining values to the nearest 4/8 step for visual rhythm.",
      details: { offCount: offScale.length, totalCount: values.length },
    });
  }

  // Diversity: too few distinct values = monotone; too many = chaotic.
  const unique = new Set(values.map((v) => Math.round(v)));
  if (unique.size > 8) {
    score -= 15;
    findings.push({
      dimension: "spacing",
      code: "spacing-too-many-values",
      severity: "info",
      issue: `${unique.size} distinct spacing values — choose 4–6 sizes max.`,
      suggestion:
        "Adopt a t-shirt-sized scale: 4/8/12/16/24/32 and reuse those keys.",
      details: { uniqueValues: Array.from(unique).sort((a, b) => a - b) },
    });
  }

  return { dimension: "spacing", score: Math.max(0, score), findings };
};

// ------------------------------------------------------- DIMENSION: HIERARCHY
const gradeHierarchy = (root: any): DimensionScore => {
  const findings: GradeFinding[] = [];
  let score = 100;

  // Heuristic "button-like" node: a FRAME with cornerRadius > 0, one
  // TEXT child, and either a solid fill or a stroke.
  const buttonLikes: any[] = [];
  walk(root, (n) => {
    if (
      n &&
      n.type === "FRAME" &&
      Array.isArray(n.children) &&
      n.children.length === 1 &&
      n.children[0] &&
      n.children[0].type === "TEXT" &&
      typeof n.cornerRadius === "number" &&
      n.cornerRadius > 0
    ) {
      const fill = firstSolidFillHex(n);
      const stroke = firstSolidStrokeHex(n);
      if (fill || stroke) buttonLikes.push(n);
    }
  });

  if (buttonLikes.length >= 2) {
    // Score each button-like by "visual weight":
    //   weight = (filled?20:0) + (accent fill?20:0) + label size + corner
    const weights = buttonLikes.map((b) => {
      const fill = firstSolidFillHex(b);
      const accent = fill ? (PRIMARY_ACCENT_LIKE(fill) ? 20 : 0) : 0;
      const filled = fill ? 20 : 0;
      const labelSize =
        b.children &&
        b.children[0] &&
        typeof b.children[0].fontSize === "number"
          ? b.children[0].fontSize
          : 14;
      const corner = typeof b.cornerRadius === "number" ? b.cornerRadius : 0;
      return filled + accent + labelSize + corner;
    });
    const max = Math.max(...weights);
    const top = weights.filter((w) => w === max).length;
    if (top === buttonLikes.length && buttonLikes.length >= 2) {
      score -= 25;
      findings.push({
        dimension: "hierarchy",
        code: "hierarchy-equal-ctas",
        severity: "warning",
        issue: "Multiple button-like elements share identical visual weight — no clear primary CTA.",
        suggestion:
          "Make exactly one CTA the heaviest (accent fill, slightly larger, bolder label). Use ghost / outline / link styles for secondary actions.",
        details: { buttonCount: buttonLikes.length },
      });
    }

    // Are there 4+ CTAs on screen?  Likely too many primaries.
    const filledCount = buttonLikes.filter((b) => firstSolidFillHex(b)).length;
    if (filledCount >= 4) {
      score -= 15;
      findings.push({
        dimension: "hierarchy",
        code: "hierarchy-too-many-ctas",
        severity: "info",
        issue: `${filledCount} filled buttons on one screen — choice fatigue.`,
        suggestion:
          "Reduce to 1 primary + 1–2 secondary. Convert the rest to ghost / link styles.",
        details: { filledCount },
      });
    }
  }

  return { dimension: "hierarchy", score: Math.max(0, score), findings };
};

// ----------------------------------------------------- DIMENSION: CONSISTENCY
const gradeConsistency = (root: any): DimensionScore => {
  const radii: number[] = [];
  const strokeWeights: number[] = [];
  walk(root, (n) => {
    if (typeof n.cornerRadius === "number" && n.cornerRadius > 0) {
      radii.push(n.cornerRadius);
    }
    if (typeof n.strokeWeight === "number" && n.strokeWeight > 0) {
      strokeWeights.push(n.strokeWeight);
    }
  });

  const findings: GradeFinding[] = [];
  let score = 100;

  const uniqueRadii = new Set(radii.map((r) => Math.round(r)));
  if (uniqueRadii.size > 4) {
    score -= 20;
    findings.push({
      dimension: "consistency",
      code: "consistency-radii",
      severity: "info",
      issue: `${uniqueRadii.size} distinct corner-radius values — pick a fixed set (e.g. 4/8/12/full).`,
      suggestion:
        "Define a small radius scale (4, 8, 12, 9999 for pill) and use it everywhere.",
      details: { uniqueRadii: Array.from(uniqueRadii).sort((a, b) => a - b) },
    });
  }

  const uniqueWeights = new Set(strokeWeights.map((w) => Math.round(w * 2) / 2));
  if (uniqueWeights.size > 3) {
    score -= 15;
    findings.push({
      dimension: "consistency",
      code: "consistency-stroke-weights",
      severity: "info",
      issue: `${uniqueWeights.size} distinct stroke widths — borders feel inconsistent.`,
      suggestion: "Standardize on 1px (dividers) and 2px (emphasis) max.",
      details: { uniqueWeights: Array.from(uniqueWeights).sort((a, b) => a - b) },
    });
  }

  return { dimension: "consistency", score: Math.max(0, score), findings };
};

const SEVERITY_RANK: Record<GradeFinding["severity"], number> = {
  error: 0,
  warning: 1,
  info: 2,
};

export const scoreToLetter = (score: number): string => {
  if (score >= 95) return "A+";
  if (score >= 90) return "A";
  if (score >= 85) return "A-";
  if (score >= 80) return "B+";
  if (score >= 75) return "B";
  if (score >= 70) return "B-";
  if (score >= 65) return "C+";
  if (score >= 60) return "C";
  if (score >= 55) return "C-";
  if (score >= 50) return "D";
  return "F";
};

export const gradeDesign = (
  root: any,
  opts: { focus?: GradeDimension | "overall"; topK?: number } = {},
): DesignGrade => {
  if (!root) throw new Error("gradeDesign requires a root node");
  const topK = Math.max(1, Math.min(20, opts.topK ?? 5));
  const focus = opts.focus || "overall";

  const all: DimensionScore[] = [
    gradeTypography(root),
    gradeColor(root),
    gradeSpacing(root),
    gradeHierarchy(root),
    gradeConsistency(root),
  ];

  // Filter when a single dimension is requested.
  const dimensions =
    focus === "overall" ? all : all.filter((d) => d.dimension === focus);
  if (dimensions.length === 0) {
    throw new Error(`Unknown focus dimension: ${focus}`);
  }

  const score = Math.round(
    dimensions.reduce((acc, d) => acc + d.score, 0) / dimensions.length,
  );
  const letter = scoreToLetter(score);

  const allFindings = dimensions.flatMap((d) => d.findings);
  const topSuggestions = allFindings
    .slice()
    .sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity])
    .slice(0, topK);

  return {
    rootId: (root as any).id || "",
    rootName: (root as any).name || "",
    score,
    letter,
    dimensions,
    topSuggestions,
  };
};
