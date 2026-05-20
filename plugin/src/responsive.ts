// Responsive multi-breakpoint helper.
//
// Takes a single design spec and explodes it into N specs — one per
// breakpoint — each pre-sized with the canonical width + layout grid
// for that breakpoint.  Optional per-breakpoint overrides under the
// `responsive` key let the caller swap layoutMode, paddings, font
// sizes, child visibility, etc. without copy-pasting the whole spec
// for each viewport.
//
//   buildResponsiveSpecs({
//     name: "Home",
//     type: "FRAME",
//     layoutMode: "VERTICAL",
//     paddingLeft: 24,
//     children: [...],
//     responsive: {
//       mobile:  { paddingLeft: 16 },
//       tablet:  { paddingLeft: 24 },
//       desktop: { paddingLeft: 64, children: [...] }
//     }
//   }, ["mobile", "tablet", "desktop"])
//
// returns 3 specs ready to be passed individually to
// create_design_from_spec.  Each top-level spec is renamed to
// `<name> · <Breakpoint>` so the screens are visually grouped in
// the Figma layers panel.

export type Breakpoint = "mobile" | "tablet" | "desktop";

export interface BreakpointDescriptor {
  width: number;
  height: number;
  /** Default 12/8/4 column grid for this breakpoint. */
  columns: number;
  /** Outer page padding (px) for the breakpoint. */
  margin: number;
  /** Gutter between grid columns (px). */
  gutter: number;
  /** Default label shown in the screen name suffix. */
  label: string;
}

export const BREAKPOINTS: Record<Breakpoint, BreakpointDescriptor> = {
  mobile: {
    width: 375,
    height: 812,
    columns: 4,
    margin: 16,
    gutter: 16,
    label: "Mobile",
  },
  tablet: {
    width: 768,
    height: 1024,
    columns: 8,
    margin: 32,
    gutter: 16,
    label: "Tablet",
  },
  desktop: {
    width: 1440,
    height: 900,
    columns: 12,
    margin: 64,
    gutter: 24,
    label: "Desktop",
  },
};

const isPlainObject = (v: unknown): v is Record<string, any> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Shallow merge with one level of recursion for plain-object values.
 * Arrays are REPLACED, not concatenated — overriding `children` means
 * "render this list instead of the base list", which is what callers
 * typically want for breakpoint differences.
 */
const mergeOverrides = (
  base: Record<string, any>,
  patch: Record<string, any>,
): Record<string, any> => {
  const out: Record<string, any> = { ...base };
  for (const key of Object.keys(patch)) {
    const a = base[key];
    const b = patch[key];
    if (isPlainObject(a) && isPlainObject(b)) {
      out[key] = mergeOverrides(a, b);
    } else {
      out[key] = b;
    }
  }
  return out;
};

const buildLayoutGrid = (bp: BreakpointDescriptor) => [
  {
    pattern: "COLUMNS",
    sectionSize: bp.columns,
    gutterSize: bp.gutter,
    alignment: "STRETCH",
    offset: bp.margin,
    visible: true,
  },
];

/**
 * Build a per-breakpoint variant of the spec.  Pure transformation —
 * does not mutate the input.
 */
export const buildResponsiveSpecs = (
  baseSpec: Record<string, any>,
  breakpoints: Breakpoint[],
): Array<{ breakpoint: Breakpoint; spec: Record<string, any> }> => {
  if (!isPlainObject(baseSpec)) {
    throw new Error("buildResponsiveSpecs: baseSpec must be an object");
  }
  if (!Array.isArray(breakpoints) || breakpoints.length === 0) {
    throw new Error("buildResponsiveSpecs: breakpoints must be a non-empty array");
  }

  // Strip the `responsive` key off the base so it doesn't leak into the
  // produced specs.
  const { responsive: responsiveOverrides, ...cleanBase } = baseSpec;
  const overrides: Record<string, Record<string, any>> =
    isPlainObject(responsiveOverrides) ? responsiveOverrides : {};

  const baseName = typeof cleanBase.name === "string" ? cleanBase.name : "Screen";

  return breakpoints.map((bp) => {
    const desc = BREAKPOINTS[bp];
    if (!desc) {
      throw new Error(
        `buildResponsiveSpecs: unknown breakpoint "${bp}" — valid: ${Object.keys(BREAKPOINTS).join(", ")}`,
      );
    }
    // 1. Base spec wins; 2. defaults filled in (width/height/grid) if
    //    base didn't set them; 3. per-breakpoint overrides win over both.
    let merged: Record<string, any> = {
      ...cleanBase,
      name: `${baseName} · ${desc.label}`,
    };
    if (typeof merged.width !== "number") merged.width = desc.width;
    if (typeof merged.height !== "number") merged.height = desc.height;
    if (!Array.isArray(merged.layoutGrids) || merged.layoutGrids.length === 0) {
      merged.layoutGrids = buildLayoutGrid(desc);
    }
    const patch = overrides[bp];
    if (isPlainObject(patch)) {
      merged = mergeOverrides(merged, patch);
    }
    return { breakpoint: bp, spec: merged };
  });
};
