// Accessibility audit engine — WCAG 2.2 oriented checks that run over a
// Figma subtree.  The pure logic (contrast math, name heuristics,
// heading-skip detection, severity bucketing) lives in `a11y-helpers.ts`
// for unit testing; this file holds the Figma-specific tree walker.

import {
  contrastRatio,
  isLargeText,
  meetsContrast,
  isInteractiveName,
  isGenericImageName,
  headingLevelFromStyleName,
  meetsTouchTarget,
  headingSkipGap,
  summariseFindings,
  type A11yFinding,
  type A11ySummary,
  type WcagLevel,
} from "./a11y-helpers";

export interface AuditA11yOptions {
  nodeId?: string;
  level?: WcagLevel; // defaults to "AA"
  includeImages?: boolean; // default true
  includeHeadings?: boolean; // default true
}

export interface AuditA11yReport {
  rootId: string;
  rootName: string;
  level: WcagLevel;
  nodesScanned: number;
  findings: A11yFinding[];
  summary: A11ySummary;
}

const safeRGB = (paint?: any): { r: number; g: number; b: number } | null => {
  if (!paint || paint.type !== "SOLID") return null;
  const c = paint.color;
  if (!c) return null;
  return { r: c.r, g: c.g, b: c.b };
};

// Walks ancestor chain to find the nearest visible background fill.
const ancestorBackground = (
  node: any,
): { r: number; g: number; b: number } | null => {
  let cur = node.parent;
  while (cur) {
    if (Array.isArray(cur.fills)) {
      for (const fill of cur.fills) {
        const rgb = safeRGB(fill);
        if (rgb && fill.visible !== false && (fill.opacity ?? 1) > 0.1) return rgb;
      }
    }
    cur = cur.parent;
  }
  return { r: 1, g: 1, b: 1 }; // fall back to white canvas
};

const firstVisibleFill = (node: any): { r: number; g: number; b: number } | null => {
  if (!Array.isArray(node.fills) || node.fills.length === 0) return null;
  for (const fill of node.fills) {
    const rgb = safeRGB(fill);
    if (rgb && fill.visible !== false && (fill.opacity ?? 1) > 0.1) return rgb;
  }
  return null;
};

// Naive font-weight mapping from Figma fontName.style strings.  When the
// node uses mixed fontWeight (rare for design system text), we treat it
// as the lighter, more conservative case.
const fontStyleToWeight = (style: string): number => {
  if (!style) return 400;
  const s = style.toLowerCase();
  if (s.includes("thin")) return 100;
  if (s.includes("extralight") || s.includes("ultralight")) return 200;
  if (s.includes("light")) return 300;
  if (s.includes("regular") || s === "" || s === "normal") return 400;
  if (s.includes("medium")) return 500;
  if (s.includes("semibold") || s.includes("demibold")) return 600;
  if (s.includes("extrabold") || s.includes("ultrabold")) return 800;
  if (s.includes("black") || s.includes("heavy")) return 900;
  if (s.includes("bold")) return 700;
  return 400;
};

interface AuditCtx {
  level: WcagLevel;
  findings: A11yFinding[];
  rulesSeen: Set<string>;
  prevMaxHeading: number;
  nodesScanned: number;
}

const checkText = async (node: any, ctx: AuditCtx) => {
  ctx.rulesSeen.add("A11Y_CONTRAST_TEXT");
  ctx.rulesSeen.add("A11Y_TEXT_TOO_SMALL");

  const fontSize: number = typeof node.fontSize === "number" ? node.fontSize : 0;
  // Mixed font sizes -> skip (would otherwise mis-fire)
  if (typeof node.fontSize !== "number") return;
  if (fontSize > 0 && fontSize < 12) {
    ctx.findings.push({
      code: "A11Y_TEXT_TOO_SMALL",
      level: "best-practice",
      severity: "warning",
      nodeId: node.id,
      nodeName: node.name || "Text",
      message: `Text is ${fontSize}pt — below the 12pt body-text guideline.`,
      recommendation: "Use >= 12pt for body text; 14pt+ recommended for primary reading flows.",
      details: { fontSize },
    });
  }

  const fontName = node.fontName as FontName | typeof figma.mixed | undefined;
  let weight = 400;
  if (fontName && typeof fontName === "object" && "style" in fontName) {
    weight = fontStyleToWeight((fontName as FontName).style);
  }
  const large = isLargeText(fontSize, weight);

  const fgRgb = firstVisibleFill(node);
  const bgRgb = ancestorBackground(node);
  if (fgRgb && bgRgb) {
    const ratio = contrastRatio(fgRgb, bgRgb);
    if (!meetsContrast(ratio, ctx.level, large)) {
      const required = ctx.level === "AAA" ? (large ? 4.5 : 7.0) : large ? 3.0 : 4.5;
      ctx.findings.push({
        code: "A11Y_CONTRAST_TEXT",
        level: ctx.level,
        severity: "error",
        nodeId: node.id,
        nodeName: node.name || "Text",
        message: `Contrast ratio ${ratio.toFixed(2)}:1 is below WCAG ${ctx.level} (needs >= ${required}:1)`,
        recommendation: large
          ? "Increase contrast or reduce text size to disqualify from large-text treatment."
          : "Darken the text or lighten the background until ratio >= " + required + ":1.",
        details: { ratio: Number(ratio.toFixed(2)), required, large, fontSize, weight },
      });
    }
  }

  // Heading hierarchy — try to attach to text style name if any.
  let styleName = "";
  const styleId = (node as any).textStyleId;
  if (styleId && styleId !== figma.mixed) {
    try {
      const style = await figma.getStyleByIdAsync(styleId as string);
      if (style) styleName = style.name;
    } catch {
      // ignore lookup failures
    }
  }
  const level = headingLevelFromStyleName(styleName);
  if (level > 0) {
    ctx.rulesSeen.add("A11Y_HEADING_SKIP");
    const gap = headingSkipGap(ctx.prevMaxHeading, level);
    if (gap > 0) {
      ctx.findings.push({
        code: "A11Y_HEADING_SKIP",
        level: "AA",
        severity: "warning",
        nodeId: node.id,
        nodeName: node.name || `H${level}`,
        message: `Heading jumps from H${ctx.prevMaxHeading || "0"} to H${level} (gap of ${gap}).`,
        recommendation: "Insert the intermediate heading levels or downgrade this heading.",
        details: { previousMax: ctx.prevMaxHeading, current: level, gap, styleName },
      });
    }
    ctx.prevMaxHeading = Math.max(ctx.prevMaxHeading, level);
  }
};

const checkInteractive = (node: any, ctx: AuditCtx) => {
  ctx.rulesSeen.add("A11Y_TOUCH_TARGET_SMALL");
  if (!isInteractiveName(node.name || "")) return;
  const w = typeof node.width === "number" ? node.width : 0;
  const h = typeof node.height === "number" ? node.height : 0;
  if (w === 0 || h === 0) return;
  if (!meetsTouchTarget(w, h, ctx.level)) {
    const required = ctx.level === "AAA" ? 44 : 24;
    ctx.findings.push({
      code: "A11Y_TOUCH_TARGET_SMALL",
      level: ctx.level,
      severity: "warning",
      nodeId: node.id,
      nodeName: node.name || node.type,
      message: `Interactive node is ${Math.round(w)}x${Math.round(h)} — below WCAG ${ctx.level} ${required}x${required} target.`,
      recommendation: `Expand to >= ${required}x${required} (use padding if the visual must stay smaller).`,
      details: { width: w, height: h, required, level: ctx.level },
    });
  }
};

const checkImage = (node: any, ctx: AuditCtx) => {
  ctx.rulesSeen.add("A11Y_IMAGE_NO_NAME");
  const t = node.type;
  const looksLikeImage =
    t === "RECTANGLE" &&
    Array.isArray(node.fills) &&
    node.fills.some((f: any) => f && f.type === "IMAGE");
  if (!looksLikeImage) return;
  if (isGenericImageName(node.name)) {
    ctx.findings.push({
      code: "A11Y_IMAGE_NO_NAME",
      level: "AA",
      severity: "warning",
      nodeId: node.id,
      nodeName: node.name || "Image",
      message: `Image has a generic name "${node.name || ""}" — screen-readers will get no context.`,
      recommendation:
        "Rename the layer to describe the image (or mark it decorative).",
    });
  }
};

const walk = async (node: any, ctx: AuditCtx) => {
  ctx.nodesScanned++;
  if (node.visible === false) return;
  if (node.type === "TEXT") await checkText(node, ctx);
  checkInteractive(node, ctx);
  checkImage(node, ctx);
  if ("children" in node && Array.isArray(node.children)) {
    for (const child of node.children) {
      await walk(child, ctx);
    }
  }
};

export const auditA11y = async (
  options: AuditA11yOptions = {},
): Promise<AuditA11yReport> => {
  const level: WcagLevel = options.level === "AAA" ? "AAA" : "AA";
  let root: any = null;
  if (options.nodeId) {
    root = await figma.getNodeByIdAsync(options.nodeId);
    if (!root) throw new Error(`Node ${options.nodeId} not found`);
  } else {
    root = figma.currentPage;
  }
  const ctx: AuditCtx = {
    level,
    findings: [],
    rulesSeen: new Set(),
    prevMaxHeading: 0,
    nodesScanned: 0,
  };
  await walk(root, ctx);
  const passes: string[] = [];
  for (const rule of ctx.rulesSeen) {
    if (!ctx.findings.some((f) => f.code === rule)) passes.push(rule);
  }
  return {
    rootId: root.id,
    rootName: root.name || "",
    level,
    nodesScanned: ctx.nodesScanned,
    findings: ctx.findings,
    summary: summariseFindings(ctx.findings, passes.sort()),
  };
};
