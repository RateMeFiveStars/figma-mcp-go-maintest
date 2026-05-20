// Iteration helpers — apply_style_preset, adjust_density, extract_pattern.
//
// These tools let the AI refine a freshly-created subtree without
// redoing it from scratch.  They are deliberately pure transformations
// over the spec tree (mutating Figma nodes in place when given live
// nodes, or returning the transformed spec for tests):
//
//   apply_style_preset({ nodeId, preset })
//     Swap the visual language of a subtree to one of:
//       "modern"     — soft 12px radius, light 1px strokes, subtle shadow
//       "minimal"    — 0px radius, no shadow, generous spacing
//       "playful"    — 20px radius, bouncy shadow, vibrant edges
//       "brutalist"  — 0-4px radius, hard 3-4px black border, no shadow
//     Structure / layout / content are preserved.
//
//   adjust_density({ nodeId, level })
//     Scale padding + itemSpacing across the subtree:
//       "compact"    — 0.5x
//       "default"    — 1x (no-op)
//       "spacious"   — 1.5x
//
//   extract_pattern({ nodeId })
//     Walk the subtree and return a reusable spec object that callers
//     can feed back into create_design_from_spec (or save in
//     organization knowledge for re-use across files).

export type StylePreset = "modern" | "minimal" | "playful" | "brutalist";
export type DensityLevel = "compact" | "default" | "spacious";

export interface StylePresetDescriptor {
  /** Default cornerRadius for FRAME/RECTANGLE/COMPONENT/INSTANCE. */
  cornerRadius: number;
  /** Stroke weight for nodes that already have strokes (0 to drop them). */
  strokeWeight: number;
  /** Hex colour applied to existing strokes (use null to leave colour). */
  strokeColor: string | null;
  /** Shadow effect descriptor or null to clear shadows. */
  shadow: ShadowSpec | null;
  /** Scaling factor for paddings + itemSpacing in this preset. */
  spacingMultiplier: number;
  /** Optional text-weight bias: "regular" | "bold". */
  textWeightBias: "regular" | "bold" | null;
}

export interface ShadowSpec {
  type: "DROP_SHADOW";
  color: { r: number; g: number; b: number; a: number };
  offset: { x: number; y: number };
  radius: number;
  spread?: number;
  visible: boolean;
  blendMode: "NORMAL";
}

const hexToRgba = (
  hex: string,
  alpha: number,
): { r: number; g: number; b: number; a: number } => {
  const m = hex.replace("#", "");
  return {
    r: parseInt(m.slice(0, 2), 16) / 255,
    g: parseInt(m.slice(2, 4), 16) / 255,
    b: parseInt(m.slice(4, 6), 16) / 255,
    a: alpha,
  };
};

export const STYLE_PRESETS: Record<StylePreset, StylePresetDescriptor> = {
  modern: {
    cornerRadius: 12,
    strokeWeight: 1,
    strokeColor: "#E5E7EB",
    shadow: {
      type: "DROP_SHADOW",
      color: hexToRgba("#000000", 0.06),
      offset: { x: 0, y: 2 },
      radius: 8,
      visible: true,
      blendMode: "NORMAL",
    },
    spacingMultiplier: 1,
    textWeightBias: null,
  },
  minimal: {
    cornerRadius: 0,
    strokeWeight: 0,
    strokeColor: null,
    shadow: null,
    spacingMultiplier: 1.25,
    textWeightBias: "regular",
  },
  playful: {
    cornerRadius: 20,
    strokeWeight: 2,
    strokeColor: "#FDE68A",
    shadow: {
      type: "DROP_SHADOW",
      color: hexToRgba("#F59E0B", 0.18),
      offset: { x: 0, y: 6 },
      radius: 12,
      visible: true,
      blendMode: "NORMAL",
    },
    spacingMultiplier: 1.1,
    textWeightBias: "bold",
  },
  brutalist: {
    cornerRadius: 0,
    strokeWeight: 3,
    strokeColor: "#111111",
    shadow: null,
    spacingMultiplier: 0.9,
    textWeightBias: "bold",
  },
};

export const DENSITY_FACTORS: Record<DensityLevel, number> = {
  compact: 0.5,
  default: 1,
  spacious: 1.5,
};

const PADDING_FIELDS = [
  "paddingTop",
  "paddingBottom",
  "paddingLeft",
  "paddingRight",
  "itemSpacing",
  "counterAxisSpacing",
] as const;

const supportsPadding = (n: any): boolean =>
  typeof n === "object" &&
  n !== null &&
  ("paddingTop" in n || "paddingLeft" in n || "itemSpacing" in n);

const supportsRadius = (n: any): boolean =>
  typeof n === "object" && n !== null && "cornerRadius" in n;

const supportsStroke = (n: any): boolean =>
  typeof n === "object" && n !== null && "strokes" in n;

const supportsEffects = (n: any): boolean =>
  typeof n === "object" && n !== null && "effects" in n;

const walk = (node: any, fn: (n: any) => void): void => {
  if (!node) return;
  fn(node);
  if (Array.isArray(node.children)) {
    for (const c of node.children) walk(c, fn);
  }
};

/**
 * Apply a style preset to every applicable node in the subtree.
 * Pure transformation — modifies the node objects in place but returns
 * a summary of what changed so the caller can show the user.
 */
export const applyStylePreset = (
  root: any,
  preset: StylePreset,
): { touched: number; preset: StylePreset; descriptor: StylePresetDescriptor } => {
  const descriptor = STYLE_PRESETS[preset];
  if (!descriptor) throw new Error(`Unknown preset: ${preset}`);

  let touched = 0;
  walk(root, (n) => {
    let changed = false;

    if (supportsRadius(n)) {
      n.cornerRadius = descriptor.cornerRadius;
      changed = true;
    }

    if (supportsStroke(n)) {
      if (descriptor.strokeWeight > 0 && descriptor.strokeColor) {
        n.strokes = [
          {
            type: "SOLID",
            color: hexToRgba(descriptor.strokeColor, 1),
          },
        ];
        n.strokeWeight = descriptor.strokeWeight;
        changed = true;
      } else if (descriptor.strokeWeight === 0) {
        // Don't aggressively remove strokes — only zero the weight so
        // designers can re-enable.  But if the node has no fill the
        // stroke is its only visible edge, keep it as a 1px outline.
        if (Array.isArray(n.fills) && n.fills.length > 0) {
          n.strokeWeight = 0;
          changed = true;
        }
      }
    }

    if (supportsEffects(n)) {
      if (descriptor.shadow) {
        n.effects = [descriptor.shadow];
      } else {
        n.effects = [];
      }
      changed = true;
    }

    if (supportsPadding(n) && descriptor.spacingMultiplier !== 1) {
      for (const f of PADDING_FIELDS) {
        if (typeof n[f] === "number") {
          n[f] = Math.max(0, Math.round(n[f] * descriptor.spacingMultiplier));
          changed = true;
        }
      }
    }

    if (n.type === "TEXT" && descriptor.textWeightBias && n.fontName) {
      const fam = n.fontName.family || "";
      const cur = (n.fontName.style || "").toLowerCase();
      if (descriptor.textWeightBias === "bold" && !cur.includes("bold")) {
        n.fontName = { family: fam, style: "Bold" };
        changed = true;
      } else if (
        descriptor.textWeightBias === "regular" &&
        (cur.includes("bold") || cur.includes("black"))
      ) {
        n.fontName = { family: fam, style: "Regular" };
        changed = true;
      }
    }

    if (changed) touched += 1;
  });

  return { touched, preset, descriptor };
};

/**
 * Adjust the density of a subtree by scaling every padding + itemSpacing
 * value by the level multiplier.  Returns a summary; pure transformation.
 */
export const adjustDensity = (
  root: any,
  level: DensityLevel,
): { touched: number; level: DensityLevel; multiplier: number } => {
  const multiplier = DENSITY_FACTORS[level];
  if (typeof multiplier !== "number") {
    throw new Error(`Unknown density level: ${level}`);
  }
  let touched = 0;
  if (multiplier === 1) {
    return { touched: 0, level, multiplier };
  }
  walk(root, (n) => {
    if (!supportsPadding(n)) return;
    let changed = false;
    for (const f of PADDING_FIELDS) {
      if (typeof n[f] === "number" && n[f] > 0) {
        n[f] = Math.max(0, Math.round(n[f] * multiplier));
        changed = true;
      }
    }
    if (changed) touched += 1;
  });
  return { touched, level, multiplier };
};

// ─────────────────────────────────────── extract_pattern

export interface ExtractedSpec {
  type: string;
  name?: string;
  width?: number;
  height?: number;
  layoutMode?: string;
  primaryAxisSizingMode?: string;
  counterAxisSizingMode?: string;
  primaryAxisAlignItems?: string;
  counterAxisAlignItems?: string;
  paddingTop?: number;
  paddingBottom?: number;
  paddingLeft?: number;
  paddingRight?: number;
  itemSpacing?: number;
  cornerRadius?: number;
  fills?: any[];
  strokes?: any[];
  strokeWeight?: number;
  effects?: any[];
  text?: string;
  fontSize?: number;
  fontName?: { family: string; style: string };
  children?: ExtractedSpec[];
}

const PASS_THROUGH_FIELDS = [
  "name",
  "width",
  "height",
  "layoutMode",
  "primaryAxisSizingMode",
  "counterAxisSizingMode",
  "primaryAxisAlignItems",
  "counterAxisAlignItems",
  "paddingTop",
  "paddingBottom",
  "paddingLeft",
  "paddingRight",
  "itemSpacing",
  "cornerRadius",
  "strokeWeight",
] as const;

const cloneFills = (raw: any): any[] | undefined => {
  if (!Array.isArray(raw)) return undefined;
  return raw.map((p) => {
    if (!p || typeof p !== "object") return p;
    return { ...p, color: p.color ? { ...p.color } : undefined };
  });
};

export const extractPattern = (root: any): ExtractedSpec => {
  if (!root || typeof root !== "object") {
    throw new Error("extractPattern: root must be a node-like object");
  }
  const spec: ExtractedSpec = { type: root.type || "FRAME" };
  for (const f of PASS_THROUGH_FIELDS) {
    if (root[f] !== undefined && root[f] !== null) (spec as any)[f] = root[f];
  }
  const fills = cloneFills(root.fills);
  if (fills && fills.length > 0) spec.fills = fills;
  const strokes = cloneFills(root.strokes);
  if (strokes && strokes.length > 0) spec.strokes = strokes;
  if (Array.isArray(root.effects) && root.effects.length > 0) {
    spec.effects = root.effects.map((e: any) => ({ ...e }));
  }
  if (root.type === "TEXT") {
    if (typeof root.characters === "string") spec.text = root.characters;
    if (typeof root.fontSize === "number") spec.fontSize = root.fontSize;
    if (root.fontName) {
      spec.fontName = {
        family: root.fontName.family || "Inter",
        style: root.fontName.style || "Regular",
      };
    }
  }
  if (Array.isArray(root.children) && root.children.length > 0) {
    spec.children = root.children.map((c: any) => extractPattern(c));
  }
  return spec;
};
