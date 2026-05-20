// Code export — turn a Figma subtree into source code (React / HTML /
// Vue / SwiftUI) so designs can be handed off without manual translation.
//
// The pipeline is intentionally two-staged:
//
//   1. `figmaNodeToCodeNode(node)` walks the Figma tree and produces a
//      framework-agnostic `CodeNode` IR. The walker is the only part
//      that touches Figma; everything else operates on pure data.
//
//   2. `emitReact / emitHTML / emitVue / emitSwiftUI` take that IR and
//      render source code. Each emitter is pure (string -> string) so
//      it is fully unit-testable.
//
// Tailwind emission uses arbitrary-value syntax (e.g. `bg-[#2563EB]`,
// `p-[16px]`) instead of a giant mapping table.  This stays 100%
// accurate to the design and works with any Tailwind v3 install.

export type EmitFramework = "react" | "html" | "vue" | "swiftui";
export type EmitStyling = "tailwind" | "css" | "inline";

export interface CodeNode {
  tag: string;
  attrs?: Record<string, string>;
  classes?: string[];
  style?: Record<string, string | number>;
  children?: CodeNode[];
  text?: string;
  // Debug hint surfaced as a JSX/HTML comment.
  comment?: string;
}

export interface ExportCodeOptions {
  framework: EmitFramework;
  styling?: EmitStyling;
  componentName?: string; // React / SwiftUI top-level identifier
}

export interface ExportCodeReport {
  framework: EmitFramework;
  styling: EmitStyling;
  componentName: string;
  code: string;
  // Notes the walker would like the consumer to know — e.g. "image src
  // is a placeholder", "icon node represented as <span>".
  notes: string[];
}

// ── Pure helpers ──────────────────────────────────────────────────────

const channelToHex = (c: number): string => {
  const v = Math.max(0, Math.min(255, Math.round(c * 255)));
  return v.toString(16).padStart(2, "0");
};

export const rgbToHex = (r: number, g: number, b: number): string =>
  `#${channelToHex(r)}${channelToHex(g)}${channelToHex(b)}`.toUpperCase();

export const pascalCase = (s: string): string => {
  if (!s) return "Component";
  const parts = s.split(/[\s\-_\/]+/).filter(Boolean);
  if (parts.length === 0) return "Component";
  return parts
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())
    .join("");
};

const escapeText = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const escapeAttr = (s: string): string => escapeText(s).replace(/"/g, "&quot;");

const cssKey = (k: string): string =>
  k.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase());

const CSS_UNITLESS = new Set(["fontWeight", "opacity", "lineHeight", "zIndex"]);

const styleValue = (key: string, v: string | number): string => {
  if (typeof v === "number") {
    return CSS_UNITLESS.has(key) ? String(v) : `${v}px`;
  }
  return String(v);
};

// Build a CSS string `"key: value; key: value"` for inline style attrs.
export const styleObjectToCSS = (style: Record<string, string | number>): string => {
  const parts: string[] = [];
  for (const k of Object.keys(style)) {
    parts.push(`${cssKey(k)}: ${styleValue(k, style[k])}`);
  }
  return parts.join("; ");
};

// Tailwind arbitrary-value encoder for a single CSS prop. Returns the
// class string (or "" when no mapping is sensible).
// Some Tailwind props are unitless (fontWeight, opacity) and must not
// receive a px suffix.
const UNITLESS_KEYS = new Set(["fontWeight", "opacity", "lineHeight"]);

export const styleEntryToTailwind = (key: string, value: string | number): string => {
  const isUnitless = UNITLESS_KEYS.has(key);
  const v =
    typeof value === "number" && !isUnitless ? `${value}px` : String(value);
  const noSpaces = v.replace(/\s+/g, "_");
  switch (key) {
    case "backgroundColor":
      return `bg-[${v}]`;
    case "color":
      return `text-[${v}]`;
    case "borderColor":
      return `border-[${v}]`;
    case "borderWidth":
      return `border-[${v}]`;
    case "borderRadius":
      return `rounded-[${v}]`;
    case "padding":
      return `p-[${v}]`;
    case "paddingTop":
      return `pt-[${v}]`;
    case "paddingRight":
      return `pr-[${v}]`;
    case "paddingBottom":
      return `pb-[${v}]`;
    case "paddingLeft":
      return `pl-[${v}]`;
    case "gap":
      return `gap-[${v}]`;
    case "width":
      return `w-[${v}]`;
    case "height":
      return `h-[${v}]`;
    case "fontSize":
      return `text-[${v}]`;
    case "fontWeight":
      return `font-[${v}]`;
    case "fontFamily":
      return `font-[${noSpaces}]`;
    case "lineHeight":
      return `leading-[${v}]`;
    case "letterSpacing":
      return `tracking-[${v}]`;
    case "textAlign":
      return `text-${v}`;
    case "boxShadow":
      return `shadow-[${noSpaces}]`;
    case "display":
      return v === "flex" ? "flex" : v === "inline-flex" ? "inline-flex" : "";
    case "flexDirection":
      return v === "column" ? "flex-col" : "flex-row";
    case "alignItems":
      return v === "flex-start"
        ? "items-start"
        : v === "flex-end"
        ? "items-end"
        : v === "center"
        ? "items-center"
        : "";
    case "justifyContent":
      return v === "flex-start"
        ? "justify-start"
        : v === "flex-end"
        ? "justify-end"
        : v === "center"
        ? "justify-center"
        : v === "space-between"
        ? "justify-between"
        : v === "space-around"
        ? "justify-around"
        : "";
    case "flexWrap":
      return v === "wrap" ? "flex-wrap" : "";
    case "opacity":
      return `opacity-[${v}]`;
    default:
      return "";
  }
};

export const styleObjectToTailwind = (
  style: Record<string, string | number>,
): string[] => {
  const out: string[] = [];
  for (const k of Object.keys(style)) {
    const cls = styleEntryToTailwind(k, style[k]);
    if (cls) out.push(cls);
  }
  return out;
};

// ── Figma node → IR walker ────────────────────────────────────────────

// We deliberately accept `any` here because the walker is meant to run
// on real Figma node objects (whose types are not portable to tests)
// and also on plain-object fixtures (used in unit tests).
const layoutModeFlex = (n: any): Partial<Record<string, string | number>> => {
  const layoutMode = n.layoutMode;
  if (!layoutMode || layoutMode === "NONE") return {};
  const out: Record<string, string | number> = {
    display: "flex",
    flexDirection: layoutMode === "VERTICAL" ? "column" : "row",
  };
  if (typeof n.itemSpacing === "number" && n.itemSpacing > 0) {
    out.gap = n.itemSpacing;
  }
  if (n.layoutWrap === "WRAP") out.flexWrap = "wrap";
  const primary = n.primaryAxisAlignItems;
  if (primary) {
    out.justifyContent =
      primary === "MIN"
        ? "flex-start"
        : primary === "MAX"
        ? "flex-end"
        : primary === "CENTER"
        ? "center"
        : primary === "SPACE_BETWEEN"
        ? "space-between"
        : "";
  }
  const counter = n.counterAxisAlignItems;
  if (counter) {
    out.alignItems =
      counter === "MIN"
        ? "flex-start"
        : counter === "MAX"
        ? "flex-end"
        : counter === "CENTER"
        ? "center"
        : "";
  }
  return out;
};

const paintToColor = (paint: any): string | null => {
  if (!paint || paint.type !== "SOLID") return null;
  const c = paint.color;
  if (!c) return null;
  return rgbToHex(c.r, c.g, c.b);
};

const firstSolidFill = (n: any): string | null => {
  if (!Array.isArray(n.fills)) return null;
  for (const fill of n.fills) {
    if (fill && fill.visible === false) continue;
    const hex = paintToColor(fill);
    if (hex) return hex;
  }
  return null;
};

const firstSolidStroke = (n: any): string | null => {
  if (!Array.isArray(n.strokes)) return null;
  for (const stroke of n.strokes) {
    if (stroke && stroke.visible === false) continue;
    const hex = paintToColor(stroke);
    if (hex) return hex;
  }
  return null;
};

const hasImageFill = (n: any): boolean =>
  Array.isArray(n.fills) && n.fills.some((f: any) => f && f.type === "IMAGE");

const tagForNode = (n: any): string => {
  const name = (n.name || "").toLowerCase();
  const type = n.type;
  // Heuristic mapping by name first — picks up component intent.
  if (/(^|[\s\-_\/])button(\b|$)/.test(name)) return "button";
  if (/(^|[\s\-_\/])(input|textfield|text-field)(\b|$)/.test(name)) return "input";
  if (/(^|[\s\-_\/])link(\b|$)/.test(name)) return "a";
  if (/(^|[\s\-_\/])(img|image|avatar|photo)(\b|$)/.test(name)) return "img";
  if (/(^|[\s\-_\/])(ul|list)(\b|$)/.test(name)) return "ul";
  if (/(^|[\s\-_\/])(li|list-item)(\b|$)/.test(name)) return "li";
  if (/(^|[\s\-_\/])(nav|navbar|nav-bar)(\b|$)/.test(name)) return "nav";
  if (/(^|[\s\-_\/])(header|head)(\b|$)/.test(name)) return "header";
  if (/(^|[\s\-_\/])(footer|foot)(\b|$)/.test(name)) return "footer";
  if (/(^|[\s\-_\/])(section)(\b|$)/.test(name)) return "section";
  if (/(^|[\s\-_\/])(article)(\b|$)/.test(name)) return "article";
  if (/(^|[\s\-_\/])(form)(\b|$)/.test(name)) return "form";
  if (type === "TEXT") return "p";
  if (hasImageFill(n)) return "img";
  return "div";
};

const styleForNode = (n: any): Record<string, string | number> => {
  const style: Record<string, string | number> = {};

  // Background fill (solid colors only — gradients fall through as a
  // walker note).
  const bg = firstSolidFill(n);
  if (bg) style.backgroundColor = bg;

  // Strokes
  const stroke = firstSolidStroke(n);
  if (stroke) {
    style.borderColor = stroke;
    if (typeof n.strokeWeight === "number") style.borderWidth = n.strokeWeight;
    else style.borderWidth = 1;
  }

  // Corner radius (uniform; treat mixed as the first per-corner value).
  if (typeof n.cornerRadius === "number" && n.cornerRadius > 0) {
    style.borderRadius = n.cornerRadius;
  }

  // Auto-layout
  Object.assign(style, layoutModeFlex(n));

  // Padding
  if (typeof n.paddingTop === "number" && n.paddingTop) style.paddingTop = n.paddingTop;
  if (typeof n.paddingRight === "number" && n.paddingRight) style.paddingRight = n.paddingRight;
  if (typeof n.paddingBottom === "number" && n.paddingBottom)
    style.paddingBottom = n.paddingBottom;
  if (typeof n.paddingLeft === "number" && n.paddingLeft) style.paddingLeft = n.paddingLeft;

  // Sizing — only emit when the node is fixed-sized (HUG/FILL leave it
  // up to the parent's layout).
  if (n.layoutSizingHorizontal === "FIXED" && typeof n.width === "number") {
    style.width = n.width;
  }
  if (n.layoutSizingVertical === "FIXED" && typeof n.height === "number") {
    style.height = n.height;
  }

  // Text-specific
  if (n.type === "TEXT") {
    if (typeof n.fontSize === "number") style.fontSize = n.fontSize;
    if (n.fontName && typeof n.fontName === "object") {
      const family = (n.fontName as any).family;
      if (family) style.fontFamily = family;
      const fontStyle = (n.fontName as any).style as string | undefined;
      if (fontStyle) {
        const s = fontStyle.toLowerCase();
        if (s.includes("thin")) style.fontWeight = 100;
        else if (s.includes("light")) style.fontWeight = 300;
        else if (s.includes("medium")) style.fontWeight = 500;
        else if (s.includes("semibold") || s.includes("demibold")) style.fontWeight = 600;
        else if (s.includes("extrabold")) style.fontWeight = 800;
        else if (s.includes("black") || s.includes("heavy")) style.fontWeight = 900;
        else if (s.includes("bold")) style.fontWeight = 700;
      }
    }
    if (typeof n.letterSpacing === "object" && n.letterSpacing) {
      const ls = n.letterSpacing as any;
      if (ls.unit === "PIXELS" && typeof ls.value === "number") {
        style.letterSpacing = ls.value;
      }
    }
    if (typeof n.lineHeight === "object" && n.lineHeight) {
      const lh = n.lineHeight as any;
      if (lh.unit === "PIXELS" && typeof lh.value === "number") {
        style.lineHeight = lh.value;
      } else if (lh.unit === "PERCENT" && typeof lh.value === "number") {
        style.lineHeight = `${lh.value / 100}`;
      }
    }
    if (n.textAlignHorizontal) {
      style.textAlign = String(n.textAlignHorizontal).toLowerCase();
    }
    // Text color from first solid fill — overrides backgroundColor we
    // set above for text-only nodes.
    if (bg) {
      style.color = bg;
      delete style.backgroundColor;
    }
  }

  return style;
};

export const figmaNodeToCodeNode = (
  n: any,
  notes: string[] = [],
  depth = 0,
): CodeNode => {
  const tag = tagForNode(n);
  const style = styleForNode(n);
  const ir: CodeNode = { tag, comment: `${n.name || ""} (${n.id || ""})`.trim() };
  if (Object.keys(style).length > 0) ir.style = style;

  if (tag === "img") {
    ir.attrs = {
      src: "https://placehold.co/" +
        Math.round(n.width || 100) +
        "x" +
        Math.round(n.height || 100),
      alt: n.name || "",
    };
    if (hasImageFill(n)) notes.push(`${n.name || "image"} — src is a placeholder; export the image fill separately.`);
    return ir;
  }

  if (tag === "input") {
    ir.attrs = { type: "text", placeholder: n.characters || n.name || "" };
    return ir;
  }

  if (n.type === "TEXT" && typeof n.characters === "string") {
    ir.text = n.characters;
    return ir;
  }

  if (Array.isArray(n.children) && n.children.length > 0) {
    ir.children = [];
    for (const child of n.children) {
      // Skip invisible nodes — they would render zero-sized DOM at best.
      if (child && child.visible === false) continue;
      ir.children.push(figmaNodeToCodeNode(child, notes, depth + 1));
    }
  }

  return ir;
};

// ── Emitters ─────────────────────────────────────────────────────────

const indent = (depth: number): string => "  ".repeat(depth);

const emitHTMLNode = (
  ir: CodeNode,
  styling: EmitStyling,
  depth: number,
): string => {
  const lines: string[] = [];
  const attrs: string[] = [];
  if (ir.attrs) {
    for (const k of Object.keys(ir.attrs)) {
      attrs.push(`${k}="${escapeAttr(ir.attrs[k])}"`);
    }
  }
  if (styling === "tailwind" && ir.style) {
    const classes = (ir.classes || []).concat(styleObjectToTailwind(ir.style));
    if (classes.length > 0) attrs.push(`class="${classes.join(" ")}"`);
  } else if (styling === "inline" && ir.style) {
    attrs.push(`style="${escapeAttr(styleObjectToCSS(ir.style))}"`);
  } else if (styling === "css" && ir.style) {
    // CSS output writes attrs but emits style as inline (a real
    // export-to-css-file flow could collect these into a stylesheet —
    // for now we keep one file for simplicity).
    attrs.push(`style="${escapeAttr(styleObjectToCSS(ir.style))}"`);
  }
  const attrStr = attrs.length > 0 ? " " + attrs.join(" ") : "";
  const open = `${indent(depth)}<${ir.tag}${attrStr}>`;
  if (ir.tag === "img" || ir.tag === "input") {
    // self-closing-ish in HTML — actually browsers accept either; keep
    // void-element form without children.
    lines.push(`${indent(depth)}<${ir.tag}${attrStr} />`);
    return lines.join("\n");
  }
  if (ir.text !== undefined && (!ir.children || ir.children.length === 0)) {
    lines.push(`${open}${escapeText(ir.text)}</${ir.tag}>`);
    return lines.join("\n");
  }
  lines.push(open);
  if (ir.children) {
    for (const child of ir.children) {
      lines.push(emitHTMLNode(child, styling, depth + 1));
    }
  }
  lines.push(`${indent(depth)}</${ir.tag}>`);
  return lines.join("\n");
};

export const emitHTML = (
  ir: CodeNode,
  styling: EmitStyling = "tailwind",
): string => emitHTMLNode(ir, styling, 0);

// React variant — JSX attributes use camelCase + curly braces around
// style objects.
const emitReactNode = (
  ir: CodeNode,
  styling: EmitStyling,
  depth: number,
): string => {
  const lines: string[] = [];
  const attrs: string[] = [];
  if (ir.attrs) {
    for (const k of Object.keys(ir.attrs)) {
      attrs.push(`${k}="${escapeAttr(ir.attrs[k])}"`);
    }
  }
  if (styling === "tailwind" && ir.style) {
    const classes = (ir.classes || []).concat(styleObjectToTailwind(ir.style));
    if (classes.length > 0) attrs.push(`className="${classes.join(" ")}"`);
  } else if ((styling === "inline" || styling === "css") && ir.style) {
    const parts: string[] = [];
    for (const k of Object.keys(ir.style)) {
      const v = ir.style[k];
      const lit = typeof v === "number" ? `${v}` : `"${escapeAttr(String(v))}"`;
      parts.push(`${k}: ${lit}`);
    }
    attrs.push(`style={{ ${parts.join(", ")} }}`);
  }
  const attrStr = attrs.length > 0 ? " " + attrs.join(" ") : "";
  if (ir.tag === "img" || ir.tag === "input") {
    lines.push(`${indent(depth)}<${ir.tag}${attrStr} />`);
    return lines.join("\n");
  }
  if (ir.text !== undefined && (!ir.children || ir.children.length === 0)) {
    lines.push(`${indent(depth)}<${ir.tag}${attrStr}>${escapeText(ir.text)}</${ir.tag}>`);
    return lines.join("\n");
  }
  lines.push(`${indent(depth)}<${ir.tag}${attrStr}>`);
  if (ir.children) {
    for (const child of ir.children) {
      lines.push(emitReactNode(child, styling, depth + 1));
    }
  }
  lines.push(`${indent(depth)}</${ir.tag}>`);
  return lines.join("\n");
};

export const emitReact = (
  ir: CodeNode,
  componentName: string,
  styling: EmitStyling = "tailwind",
): string => {
  const body = emitReactNode(ir, styling, 2);
  return `export const ${componentName} = () => (\n${body}\n);\n`;
};

// Vue SFC emitter — uses <template> + <style scoped> when styling=css.
export const emitVue = (
  ir: CodeNode,
  componentName: string,
  styling: EmitStyling = "css",
): string => {
  const body = emitHTMLNode(ir, styling === "tailwind" ? "tailwind" : "inline", 1);
  return `<script setup lang="ts">\n// ${componentName}\n</script>\n\n<template>\n${body}\n</template>\n`;
};

// SwiftUI emitter — much simpler / less complete; covers VStack/HStack
// + Text + Color + frame + padding. Anything else degrades to a
// commented hint so reviewers can see what the design intended.
const emitSwiftUINode = (ir: CodeNode, depth: number): string => {
  const ind = indent(depth);
  if (ir.text !== undefined && (!ir.children || ir.children.length === 0)) {
    let line = `${ind}Text("${ir.text.replace(/"/g, '\\"')}")`;
    if (ir.style) {
      if (ir.style.fontSize) {
        line += `\n${ind}    .font(.system(size: ${Number(ir.style.fontSize)}))`;
      }
      if (ir.style.color) {
        line += `\n${ind}    .foregroundColor(Color(hex: "${ir.style.color}"))`;
      }
    }
    return line;
  }
  const isVertical =
    ir.style && ir.style.display === "flex" && ir.style.flexDirection === "column";
  const stack = isVertical ? "VStack" : "HStack";
  const stackArgs: string[] = [];
  if (ir.style && typeof ir.style.gap === "number") {
    stackArgs.push(`spacing: ${ir.style.gap}`);
  }
  const argStr = stackArgs.length > 0 ? `(${stackArgs.join(", ")})` : "";
  const lines: string[] = [`${ind}${stack}${argStr} {`];
  if (ir.children) {
    for (const c of ir.children) lines.push(emitSwiftUINode(c, depth + 1));
  }
  lines.push(`${ind}}`);
  if (ir.style) {
    if (typeof ir.style.padding === "number") {
      lines.push(`${ind}.padding(${ir.style.padding})`);
    } else if (typeof ir.style.paddingTop === "number") {
      lines.push(`${ind}.padding(${ir.style.paddingTop})`);
    }
    if (ir.style.backgroundColor) {
      lines.push(`${ind}.background(Color(hex: "${ir.style.backgroundColor}"))`);
    }
    if (typeof ir.style.borderRadius === "number") {
      lines.push(`${ind}.cornerRadius(${ir.style.borderRadius})`);
    }
  }
  return lines.join("\n");
};

export const emitSwiftUI = (ir: CodeNode, componentName: string): string => {
  const body = emitSwiftUINode(ir, 2);
  return [
    "import SwiftUI",
    "",
    `struct ${componentName}: View {`,
    "  var body: some View {",
    body,
    "  }",
    "}",
    "",
  ].join("\n");
};

// ── Top-level entry point used by the plugin ──────────────────────────

export const exportCode = async (
  options: ExportCodeOptions & { nodeId?: string },
): Promise<ExportCodeReport> => {
  const framework: EmitFramework = options.framework;
  const styling: EmitStyling = options.styling || "tailwind";
  let root: any = null;
  if (options.nodeId) {
    root = await figma.getNodeByIdAsync(options.nodeId);
    if (!root) throw new Error(`Node ${options.nodeId} not found`);
  } else {
    const sel = figma.currentPage.selection;
    if (sel.length === 0) {
      throw new Error("Either nodeId or a current selection is required.");
    }
    root = sel[0];
  }
  const notes: string[] = [];
  const ir = figmaNodeToCodeNode(root, notes);
  const componentName = options.componentName || pascalCase(root.name || "Component");

  let code = "";
  switch (framework) {
    case "react":
      code = emitReact(ir, componentName, styling);
      break;
    case "html":
      code = emitHTML(ir, styling);
      break;
    case "vue":
      code = emitVue(ir, componentName, styling);
      break;
    case "swiftui":
      code = emitSwiftUI(ir, componentName);
      break;
    default:
      throw new Error(`Unknown framework: ${framework}`);
  }
  return { framework, styling, componentName, code, notes };
};
