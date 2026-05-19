// Smart defaults applied to a design-spec tree before nodes are created.
// Goal: let weaker models hand us a sparse spec ("just make a button") and
// still produce a result that lints clean.
//
// We mutate the spec in-place because the existing creation pipeline reads
// directly off the spec, and emit a list of human-readable notes so the
// response can tell the caller exactly which defaults were filled in.

export interface SmartDefaultsOptions {
  /** Default font family when a TEXT node specifies none. */
  fontFamily?: string;
  /** Default fill color when an opaque shape spec has no `fillColor`. */
  fillColor?: string;
  /** Default text color for TEXT nodes with no fill. */
  textColor?: string;
  /** Default auto-layout padding when layoutMode is set but padding is 0. */
  padding?: number;
  /** Default auto-layout itemSpacing when layoutMode is set but spacing is 0. */
  itemSpacing?: number;
  /** Default font size for TEXT nodes with no fontSize. */
  fontSize?: number;
}

export const DEFAULT_OPTIONS: Required<SmartDefaultsOptions> = {
  fontFamily: "Inter",
  fillColor: "#FFFFFF",
  textColor: "#111827",
  padding: 16,
  itemSpacing: 12,
  fontSize: 14,
};

// Node types where we should apply a placeholder fill if missing.
const FILL_TYPES = new Set(["FRAME", "RECTANGLE", "ELLIPSE", "SECTION"]);

const isAutoLayoutFrame = (spec: any) => {
  if (spec.type !== "FRAME" && spec.type !== "COMPONENT") return false;
  const layout = spec.layout || {};
  return (
    layout.layoutMode === "HORIZONTAL" ||
    layout.layoutMode === "VERTICAL" ||
    spec.layoutMode === "HORIZONTAL" ||
    spec.layoutMode === "VERTICAL"
  );
};

const hasFill = (spec: any) => {
  if (typeof spec.fillColor === "string" && spec.fillColor) return true;
  if (typeof spec.fillStyleId === "string" && spec.fillStyleId) return true;
  if (spec.gradient && typeof spec.gradient === "object") return true;
  return false;
};

const visit = (
  spec: any,
  parent: any | null,
  opts: Required<SmartDefaultsOptions>,
  notes: string[],
) => {
  if (!spec || typeof spec !== "object") return;

  // TEXT defaults
  if (spec.type === "TEXT") {
    if (typeof spec.text === "string" && spec.text.length > 0) {
      if (!spec.fontFamily) {
        spec.fontFamily = opts.fontFamily;
        notes.push(
          `TEXT '${spec.text.slice(0, 24)}': no fontFamily — defaulted to ${opts.fontFamily}.`,
        );
      }
      if (spec.fontSize == null) {
        spec.fontSize = opts.fontSize;
        notes.push(
          `TEXT '${spec.text.slice(0, 24)}': no fontSize — defaulted to ${opts.fontSize}px.`,
        );
      }
      if (!hasFill(spec)) {
        spec.fillColor = opts.textColor;
        notes.push(
          `TEXT '${spec.text.slice(0, 24)}': no fill — defaulted to ${opts.textColor}.`,
        );
      }
    }
  }

  // FRAME / RECTANGLE / ELLIPSE / SECTION placeholder fill
  if (FILL_TYPES.has(spec.type) && !hasFill(spec)) {
    // Frames at the very top of the tree get a true placeholder (light grey),
    // while shapes inside an auto-layout frame inherit a neutral fill so the
    // layout is visible at a glance.
    const placeholder =
      spec.type === "FRAME" || spec.type === "SECTION"
        ? opts.fillColor
        : "#E5E7EB";
    spec.fillColor = placeholder;
    notes.push(
      `${spec.type} '${spec.name || "?"}': no fill — defaulted to ${placeholder}.`,
    );
  }

  // Auto-layout padding / spacing defaults
  if (isAutoLayoutFrame(spec)) {
    const layout = spec.layout || (spec.layout = {});
    const padFields: Array<keyof typeof layout> = [
      "paddingTop",
      "paddingRight",
      "paddingBottom",
      "paddingLeft",
    ] as any;
    const allPaddingZero = padFields.every(
      (f) => layout[f] == null || layout[f] === 0,
    );
    if (allPaddingZero && layout.padding == null) {
      for (const f of padFields) layout[f] = opts.padding;
      notes.push(
        `FRAME '${spec.name || "?"}': auto-layout with no padding — defaulted to ${opts.padding}px on all sides.`,
      );
    }
    if (
      (layout.itemSpacing == null || layout.itemSpacing === 0) &&
      Array.isArray(spec.children) &&
      spec.children.length > 1
    ) {
      layout.itemSpacing = opts.itemSpacing;
      notes.push(
        `FRAME '${spec.name || "?"}': auto-layout with no itemSpacing — defaulted to ${opts.itemSpacing}px.`,
      );
    }
  }

  if (Array.isArray(spec.children)) {
    for (const c of spec.children) visit(c, spec, opts, notes);
  }
};

export const applySmartDefaults = (
  root: any,
  options: SmartDefaultsOptions = {},
): { notes: string[] } => {
  const opts: Required<SmartDefaultsOptions> = { ...DEFAULT_OPTIONS, ...options };
  const notes: string[] = [];
  visit(root, null, opts, notes);
  return { notes };
};
