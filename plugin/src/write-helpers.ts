// Write helpers — utilities used exclusively by write handlers.

export const hexToRgb = (hex: string) => {
  const clean = hex.replace("#", "");
  return {
    r: parseInt(clean.slice(0, 2), 16) / 255,
    g: parseInt(clean.slice(2, 4), 16) / 255,
    b: parseInt(clean.slice(4, 6), 16) / 255,
    a: clean.length >= 8 ? parseInt(clean.slice(6, 8), 16) / 255 : 1,
  };
};

export const makeSolidPaint = (colorInput: any, opacityOverride?: number): SolidPaint => {
  const { r, g, b, a } = typeof colorInput === "string"
    ? hexToRgb(colorInput)
    : { r: colorInput.r, g: colorInput.g, b: colorInput.b, a: colorInput.a != null ? colorInput.a : 1 };
  const eff = opacityOverride != null ? opacityOverride : a;
  const paint: any = { type: "SOLID", color: { r, g, b } };
  if (eff !== 1) paint.opacity = eff;
  return paint;
};

// ── Spec normalizers ─────────────────────────────────────────────────────────
// Real-world AI agents send `fills: ["#FFFFFF"]` and DROP_SHADOW effects that
// omit `visible` / `blendMode`. Without normalization, Figma rejects these
// with confusing validation errors and the entire screen creation aborts.
// These helpers fill in the obvious defaults so the spec is accepted.

// Convert an entry that might be a hex/rgb string, a `{type:"SOLID", color}`
// object, or anything else into a valid Paint object. Returns null if the
// entry cannot be interpreted (caller should skip it).
export const normalizePaintEntry = (entry: any): Paint | null => {
  if (entry == null) return null;
  if (typeof entry === "string") {
    // "#FFFFFF" or "#fff" or "rgb(...)" — defer to hexToRgb via makeSolidPaint.
    try {
      return makeSolidPaint(entry);
    } catch (e) {
      return null;
    }
  }
  if (typeof entry !== "object") return null;
  // Already shaped like a SolidPaint with {r,g,b} color → trust it.
  if (entry.type) {
    // If the caller forgot `visible` / `blendMode`, fill them in — Figma
    // requires them on every Paint object.
    const out: any = { ...entry };
    if (out.visible === undefined) out.visible = true;
    if (out.blendMode === undefined) out.blendMode = "NORMAL";
    return out as Paint;
  }
  // Untagged color object → treat as solid {r,g,b,(a)}.
  if (typeof entry.r === "number" && typeof entry.g === "number" && typeof entry.b === "number") {
    return makeSolidPaint(entry);
  }
  // Caller passed `{color: "#xxx"}` or `{hex: "#xxx"}` — be generous.
  if (typeof entry.color === "string") return makeSolidPaint(entry.color, entry.opacity);
  if (typeof entry.hex === "string") return makeSolidPaint(entry.hex, entry.opacity);
  return null;
};

export const normalizePaintArray = (input: any): Paint[] => {
  if (!Array.isArray(input)) return [];
  const out: Paint[] = [];
  for (const entry of input) {
    const paint = normalizePaintEntry(entry);
    if (paint) out.push(paint);
  }
  return out;
};

// Convert one Effect entry into a fully-populated Figma Effect. Defaults:
// visible=true, blendMode="NORMAL", spread=0, offset={x:0,y:0}, radius=0,
// color={r:0,g:0,b:0,a:0.25}. Accepts color as hex string or {r,g,b} object.
export const normalizeEffectEntry = (entry: any): Effect | null => {
  if (!entry || typeof entry !== "object" || !entry.type) return null;
  const out: any = { ...entry };
  if (out.visible === undefined) out.visible = true;
  if (out.blendMode === undefined) out.blendMode = "NORMAL";

  // Shadow / inner-shadow / blur all default these similarly.
  if (out.type === "DROP_SHADOW" || out.type === "INNER_SHADOW") {
    if (out.radius === undefined) out.radius = 4;
    if (out.spread === undefined) out.spread = 0;
    if (!out.offset || typeof out.offset !== "object") out.offset = { x: 0, y: 2 };
    if (out.offset.x === undefined) out.offset.x = 0;
    if (out.offset.y === undefined) out.offset.y = 2;
    if (out.color === undefined) out.color = { r: 0, g: 0, b: 0, a: 0.25 };
    else if (typeof out.color === "string") {
      const rgb = hexToRgb(out.color);
      out.color = { r: rgb.r, g: rgb.g, b: rgb.b, a: rgb.a != null ? rgb.a : 1 };
    } else {
      if (out.color.a === undefined) out.color.a = 1;
    }
  }
  if (out.type === "LAYER_BLUR" || out.type === "BACKGROUND_BLUR") {
    if (out.radius === undefined) out.radius = 4;
  }
  return out as Effect;
};

export const normalizeEffectArray = (input: any): Effect[] => {
  if (!Array.isArray(input)) return [];
  const out: Effect[] = [];
  for (const entry of input) {
    const effect = normalizeEffectEntry(entry);
    if (effect) out.push(effect);
  }
  return out;
};

export const getParentNode = async (parentId: string | undefined) => {
  if (!parentId) return figma.currentPage;
  const parent = await figma.getNodeByIdAsync(parentId);
  if (!parent) throw new Error(`Parent node not found: ${parentId}`);
  if (!("appendChild" in parent)) throw new Error(`Node ${parentId} cannot have children`);
  return parent as ChildrenMixin & BaseNode;
};

export const applyAutoLayout = (frame: FrameNode, p: any) => {
  if (p.layoutMode != null) frame.layoutMode = p.layoutMode;
  if (p.paddingTop != null) frame.paddingTop = Number(p.paddingTop);
  if (p.paddingRight != null) frame.paddingRight = Number(p.paddingRight);
  if (p.paddingBottom != null) frame.paddingBottom = Number(p.paddingBottom);
  if (p.paddingLeft != null) frame.paddingLeft = Number(p.paddingLeft);
  if (p.itemSpacing != null) frame.itemSpacing = Number(p.itemSpacing);
  if (frame.layoutMode !== "NONE") {
    if (p.primaryAxisAlignItems) frame.primaryAxisAlignItems = p.primaryAxisAlignItems;
    if (p.counterAxisAlignItems) frame.counterAxisAlignItems = p.counterAxisAlignItems;
    if (p.primaryAxisSizingMode) frame.primaryAxisSizingMode = p.primaryAxisSizingMode;
    if (p.counterAxisSizingMode) frame.counterAxisSizingMode = p.counterAxisSizingMode;
    if (p.layoutWrap) frame.layoutWrap = p.layoutWrap;
    if (p.counterAxisSpacing != null && frame.layoutWrap === "WRAP") {
      frame.counterAxisSpacing = Number(p.counterAxisSpacing);
    }
  }
};

// Apply layout-child properties to a node that lives inside an auto-layout
// parent.  Includes per-axis sizing (HUG/FILL/FIXED) introduced in newer
// Figma APIs, mapping directly onto layoutSizingHorizontal/Vertical.
export const applyLayoutChildProps = (node: any, props: any) => {
  if (!props) return;
  for (const key of [
    "layoutGrow",
    "layoutAlign",
    "layoutPositioning",
    "layoutSizingHorizontal",
    "layoutSizingVertical",
  ]) {
    if (props[key] !== undefined && key in node) {
      try {
        (node as any)[key] = props[key];
      } catch (e) {
        // Sizing setters throw when the parent is not auto-layout; that's
        // expected and we want it to silently no-op rather than fail the batch.
      }
    }
  }
};

// Convert spec layoutGrids array (subset of Figma's LayoutGrid type) to
// concrete Figma LayoutGrid objects.  Accepts hex strings or {r,g,b,a}
// colors and provides sane defaults so AI specs can be terse.
export const buildLayoutGrids = (grids: any[]): LayoutGrid[] => {
  if (!Array.isArray(grids)) return [];
  return grids.map((g: any) => {
    const pattern = g.pattern || "GRID";
    const visible = g.visible !== false;
    const colorInput = g.color || "#0099FF";
    const { r, g: gg, b, a } =
      typeof colorInput === "string" ? hexToRgb(colorInput) : colorInput;
    // Default to a faint 10% overlay so the grid stays unobtrusive unless the
    // caller explicitly asks for a different opacity (or passes an object
    // color with an explicit alpha < 1).
    const opacity =
      g.opacity != null
        ? Number(g.opacity)
        : typeof colorInput !== "string" && a != null && a < 1
        ? a
        : 0.1;
    const color = { r, g: gg, b, a: opacity };
    if (pattern === "GRID") {
      return {
        pattern: "GRID",
        sectionSize: g.sectionSize != null ? Number(g.sectionSize) : 8,
        visible,
        color,
      } as LayoutGrid;
    }
    return {
      pattern,
      alignment: g.alignment || "STRETCH",
      gutterSize: g.gutterSize != null ? Number(g.gutterSize) : 20,
      count: g.count != null ? Number(g.count) : 12,
      sectionSize: g.sectionSize != null ? Number(g.sectionSize) : undefined,
      offset: g.offset != null ? Number(g.offset) : 0,
      visible,
      color,
    } as LayoutGrid;
  });
};

// Apply advanced stroke properties (alignment, dash pattern, per-side
// weights, joins/caps) to any node that exposes the matching mixins.
export const applyStrokeAdvanced = (node: any, spec: any) => {
  if (!spec) return;
  if (spec.strokeAlign != null && "strokeAlign" in node) {
    node.strokeAlign = spec.strokeAlign;
  }
  if (spec.strokeJoin != null && "strokeJoin" in node) {
    node.strokeJoin = spec.strokeJoin;
  }
  if (spec.strokeCap != null && "strokeCap" in node) {
    node.strokeCap = spec.strokeCap;
  }
  if (Array.isArray(spec.dashPattern) && "dashPattern" in node) {
    node.dashPattern = spec.dashPattern.map((v: any) => Number(v));
  }
  // Figma exposes per-side stroke weights as strokeTopWeight, etc.
  const sideMap: Record<string, string> = {
    Top: "strokeTopWeight",
    Right: "strokeRightWeight",
    Bottom: "strokeBottomWeight",
    Left: "strokeLeftWeight",
  };
  for (const side of Object.keys(sideMap)) {
    const key = `strokeWeight${side}`;
    if (spec[key] != null) {
      const apiKey = sideMap[side];
      if (apiKey in node) {
        try {
          node[apiKey] = Number(spec[key]);
        } catch (e) {
          /* ignore */
        }
      }
    }
  }
};

// Apply text-resize behaviour and line clamping to a text node.
export const applyTextResize = (node: TextNode, spec: any) => {
  if (!spec) return;
  if (spec.textAutoResize != null) {
    try {
      node.textAutoResize = spec.textAutoResize;
    } catch (e) {
      /* ignore unsupported value */
    }
  }
  if (spec.textTruncation != null && "textTruncation" in node) {
    try {
      (node as any).textTruncation = spec.textTruncation;
    } catch (e) {
      /* ignore */
    }
  }
  if (spec.maxLines != null && "maxLines" in node) {
    try {
      (node as any).maxLines = Number(spec.maxLines);
    } catch (e) {
      /* ignore */
    }
  }
};

export const parseGradientStops = (stops: any[]): ColorStop[] =>
  stops.map((s: any) => {
    const { r, g, b, a } = typeof s.color === "string" ? hexToRgb(s.color) : s.color;
    return { color: { r, g, b, a: a != null ? a : 1 }, position: s.position ?? 0 };
  });

export const makeGradientPaint = (spec: any): GradientPaint => {
  const stops = parseGradientStops(spec.gradientStops || []);
  const angle = spec.gradientAngle != null ? Number(spec.gradientAngle) : 0;
  const rad = (angle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const cx = 0.5;
  const cy = 0.5;
  const transform: Transform = [
    [cos, sin, cx - cx * cos - cy * sin],
    [-sin, cos, cy + cx * sin - cy * cos],
  ];
  return {
    type: spec.gradientType === "GRADIENT_RADIAL" ? "GRADIENT_RADIAL" : "GRADIENT_LINEAR",
    gradientStops: stops,
    gradientTransform: spec.gradientTransform || transform,
  } as GradientPaint;
};

export const applyTextProperties = (node: TextNode, p: any) => {
  if (p.textAlignHorizontal != null && "textAlignHorizontal" in node) {
    (node as any).textAlignHorizontal = p.textAlignHorizontal;
  }
  if (p.lineHeightValue != null) {
    node.lineHeight = { value: Number(p.lineHeightValue), unit: p.lineHeightUnit || "PIXELS" };
  }
  if (p.letterSpacingValue != null) {
    node.letterSpacing = { value: Number(p.letterSpacingValue), unit: p.letterSpacingUnit || "PIXELS" };
  }
  if (p.textDecoration != null && p.textDecoration !== "NONE") {
    node.textDecoration = p.textDecoration;
  }
  if (p.textCase != null && p.textCase !== "ORIGINAL") {
    node.textCase = p.textCase;
  }
};

export const base64ToBytes = (b64: string) => {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const lookup: Record<string, number> = {};
  for (let i = 0; i < chars.length; i++) lookup[chars[i]] = i;
  const padded = b64.replace(/[^A-Za-z0-9+/=]/g, "");
  const clean = padded.replace(/=/g, "");
  let outLen = Math.floor(padded.length * 3 / 4);
  if (padded.endsWith("==")) outLen -= 2;
  else if (padded.endsWith("=")) outLen -= 1;
  const bytes = new Uint8Array(outLen);
  let j = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = lookup[clean[i]] || 0;
    const bv = lookup[clean[i + 1]] || 0;
    const c = lookup[clean[i + 2]] || 0;
    const d = lookup[clean[i + 3]] || 0;
    bytes[j++] = (a << 2) | (bv >> 4);
    if (j < outLen) bytes[j++] = ((bv & 15) << 4) | (c >> 2);
    if (j < outLen) bytes[j++] = ((c & 3) << 6) | d;
  }
  return bytes;
};
