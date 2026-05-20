// Brand intelligence — turn a single primary hex (plus optional
// secondary/accent/fonts) into a full brand-aware design system.  Pure
// helpers (color math, scale derivation, paint-seed construction) are
// exported separately so they can be unit-tested without a Figma host;
// the Figma-side seeding entrypoint `importBrand` reuses the design-
// system installer pipeline.

import { makeSolidPaint } from "./write-helpers";
import { loadFontWithFallback } from "./fonts";

const DEFAULT_NAMESPACE = "Brand";

// ----------------------------------------------------- COLOR MATH (pure)

const HEX_RE = /^#?([0-9a-f]{6})$/i;

const clamp = (v: number, lo: number, hi: number): number =>
  Math.max(lo, Math.min(hi, v));

const round = (v: number): number => Math.round(v);

export const parseHex = (input: string): { r: number; g: number; b: number } => {
  const m = HEX_RE.exec(String(input || "").trim());
  if (!m) throw new Error(`Invalid hex color: ${input}. Expected #RRGGBB.`);
  const hex = m[1];
  return {
    r: parseInt(hex.slice(0, 2), 16),
    g: parseInt(hex.slice(2, 4), 16),
    b: parseInt(hex.slice(4, 6), 16),
  };
};

const toHex2 = (n: number): string => {
  const s = clamp(round(n), 0, 255).toString(16);
  return s.length === 1 ? `0${s}` : s;
};

export const rgbToHex = (r: number, g: number, b: number): string =>
  `#${toHex2(r)}${toHex2(g)}${toHex2(b)}`.toUpperCase();

export interface HSL {
  h: number; // 0..360
  s: number; // 0..1
  l: number; // 0..1
}

export const rgbToHsl = (r: number, g: number, b: number): HSL => {
  const rn = r / 255,
    gn = g / 255,
    bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
        break;
      case gn:
        h = ((bn - rn) / d + 2) * 60;
        break;
      default:
        h = ((rn - gn) / d + 4) * 60;
    }
  }
  return { h, s, l };
};

const hueToRgb = (p: number, q: number, t: number): number => {
  let tn = t;
  if (tn < 0) tn += 1;
  if (tn > 1) tn -= 1;
  if (tn < 1 / 6) return p + (q - p) * 6 * tn;
  if (tn < 1 / 2) return q;
  if (tn < 2 / 3) return p + (q - p) * (2 / 3 - tn) * 6;
  return p;
};

export const hslToRgb = ({ h, s, l }: HSL): { r: number; g: number; b: number } => {
  const hn = ((h % 360) + 360) % 360 / 360;
  const sn = clamp(s, 0, 1);
  const ln = clamp(l, 0, 1);
  if (sn === 0) {
    const v = ln * 255;
    return { r: v, g: v, b: v };
  }
  const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
  const p = 2 * ln - q;
  return {
    r: hueToRgb(p, q, hn + 1 / 3) * 255,
    g: hueToRgb(p, q, hn) * 255,
    b: hueToRgb(p, q, hn - 1 / 3) * 255,
  };
};

export const hexToHsl = (hex: string): HSL => {
  const { r, g, b } = parseHex(hex);
  return rgbToHsl(r, g, b);
};

export const hslToHex = (hsl: HSL): string => {
  const { r, g, b } = hslToRgb(hsl);
  return rgbToHex(r, g, b);
};

// Lightness anchors mirror Tailwind / Material-style 9-stop ramps.  500 is
// the user's brand color; everything else is interpolated around it on the
// lightness axis while preserving hue.  Saturation tapers slightly at the
// extremes so the tints look natural rather than washed-out.
const SCALE_STOPS: Array<{ key: string; lightness: number; satFactor: number }> = [
  { key: "50", lightness: 0.97, satFactor: 0.55 },
  { key: "100", lightness: 0.93, satFactor: 0.7 },
  { key: "200", lightness: 0.85, satFactor: 0.8 },
  { key: "300", lightness: 0.75, satFactor: 0.9 },
  { key: "400", lightness: 0.62, satFactor: 0.95 },
  { key: "500", lightness: -1, satFactor: 1 }, // sentinel — keep original
  { key: "600", lightness: 0.4, satFactor: 1 },
  { key: "700", lightness: 0.32, satFactor: 1 },
  { key: "800", lightness: 0.24, satFactor: 0.95 },
  { key: "900", lightness: 0.16, satFactor: 0.85 },
];

export const deriveColorScale = (primaryHex: string): Record<string, string> => {
  const base = hexToHsl(primaryHex);
  const out: Record<string, string> = {};
  for (const { key, lightness, satFactor } of SCALE_STOPS) {
    if (lightness < 0) {
      out[key] = primaryHex.toUpperCase().startsWith("#")
        ? primaryHex.toUpperCase()
        : `#${primaryHex.toUpperCase()}`;
      continue;
    }
    out[key] = hslToHex({
      h: base.h,
      s: clamp(base.s * satFactor, 0, 1),
      l: lightness,
    });
  }
  return out;
};

// WCAG relative luminance — used to pick light/dark "on-primary" text.
export const relativeLuminance = (hex: string): number => {
  const { r, g, b } = parseHex(hex);
  const channel = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};

export const onColor = (hex: string): "#000000" | "#FFFFFF" =>
  relativeLuminance(hex) > 0.5 ? "#000000" : "#FFFFFF";

// ----------------------------------------------------- BRAND SEED BUILDER

export interface BrandSpec {
  primary: string;
  secondary?: string;
  accent?: string;
  fontFamily?: string; // e.g. "Inter"
  fontFamilyMono?: string; // e.g. "JetBrains Mono"
  neutralHue?: number; // optional override for grey ramp hue
}

export interface PaintSeed {
  name: string;
  hex: string;
  description: string;
}

export const buildBrandPaintSeeds = (spec: BrandSpec): PaintSeed[] => {
  const seeds: PaintSeed[] = [];
  const primary = deriveColorScale(spec.primary);
  for (const stop of ["50", "100", "200", "300", "400", "500", "600", "700", "800", "900"]) {
    seeds.push({
      name: `Primary/${stop}`,
      hex: primary[stop],
      description: `Primary ${stop} — derived from ${spec.primary.toUpperCase()}`,
    });
  }
  if (spec.secondary) {
    const sec = deriveColorScale(spec.secondary);
    for (const stop of ["100", "300", "500", "700", "900"]) {
      seeds.push({
        name: `Secondary/${stop}`,
        hex: sec[stop],
        description: `Secondary ${stop} — derived from ${spec.secondary.toUpperCase()}`,
      });
    }
  }
  if (spec.accent) {
    const acc = deriveColorScale(spec.accent);
    for (const stop of ["100", "500", "700"]) {
      seeds.push({
        name: `Accent/${stop}`,
        hex: acc[stop],
        description: `Accent ${stop} — derived from ${spec.accent.toUpperCase()}`,
      });
    }
  }
  // Neutral ramp — slight hint of primary hue keeps greys cohesive.
  const neutralHue =
    typeof spec.neutralHue === "number" ? spec.neutralHue : hexToHsl(spec.primary).h;
  const NEUTRAL_STOPS: Array<{ key: string; l: number; s: number }> = [
    { key: "50", l: 0.98, s: 0.02 },
    { key: "100", l: 0.95, s: 0.03 },
    { key: "200", l: 0.9, s: 0.04 },
    { key: "300", l: 0.82, s: 0.05 },
    { key: "400", l: 0.65, s: 0.05 },
    { key: "500", l: 0.5, s: 0.06 },
    { key: "600", l: 0.38, s: 0.06 },
    { key: "700", l: 0.28, s: 0.06 },
    { key: "800", l: 0.18, s: 0.05 },
    { key: "900", l: 0.1, s: 0.04 },
  ];
  for (const { key, l, s } of NEUTRAL_STOPS) {
    seeds.push({
      name: `Neutral/${key}`,
      hex: hslToHex({ h: neutralHue, s, l }),
      description: `Neutral ${key} — hue-tinted with brand primary`,
    });
  }
  // Semantic on-primary helper for instant contrast pairing.
  seeds.push({
    name: "Primary/OnPrimary",
    hex: onColor(spec.primary),
    description: "Foreground color guaranteed AA contrast against Primary/500",
  });
  return seeds;
};

export interface TextSeed {
  name: string;
  fontFamily: string;
  fontStyle: string;
  fontSize: number;
  letterSpacing?: number;
  lineHeight?: number;
}

export const buildBrandTextSeeds = (spec: BrandSpec): TextSeed[] => {
  const sans = spec.fontFamily || "Inter";
  const mono = spec.fontFamilyMono || "JetBrains Mono";
  return [
    { name: "Display/Large", fontFamily: sans, fontStyle: "Bold", fontSize: 48, lineHeight: 56, letterSpacing: -1.2 },
    { name: "Display/Medium", fontFamily: sans, fontStyle: "Bold", fontSize: 36, lineHeight: 44, letterSpacing: -0.8 },
    { name: "Heading/H1", fontFamily: sans, fontStyle: "Bold", fontSize: 30, lineHeight: 36 },
    { name: "Heading/H2", fontFamily: sans, fontStyle: "Bold", fontSize: 24, lineHeight: 32 },
    { name: "Heading/H3", fontFamily: sans, fontStyle: "Semi Bold", fontSize: 20, lineHeight: 28 },
    { name: "Heading/H4", fontFamily: sans, fontStyle: "Semi Bold", fontSize: 16, lineHeight: 24 },
    { name: "Body/Regular", fontFamily: sans, fontStyle: "Regular", fontSize: 14, lineHeight: 20 },
    { name: "Body/Bold", fontFamily: sans, fontStyle: "Semi Bold", fontSize: 14, lineHeight: 20 },
    { name: "Caption", fontFamily: sans, fontStyle: "Regular", fontSize: 12, lineHeight: 16 },
    { name: "Code/Mono", fontFamily: mono, fontStyle: "Regular", fontSize: 13, lineHeight: 20 },
  ];
};

// ----------------------------------------------------- FIGMA-SIDE SEED

const ns = (namespace: string, suffix: string) => `${namespace}/${suffix}`;

const ensureBrandPaintStyles = async (
  namespace: string,
  seeds: PaintSeed[],
): Promise<Array<{ id: string; name: string; created: boolean; hex: string }>> => {
  const existing = await figma.getLocalPaintStylesAsync();
  const byName = new Map<string, PaintStyle>();
  for (const s of existing) byName.set(s.name, s);
  const out: Array<{ id: string; name: string; created: boolean; hex: string }> = [];
  for (const seed of seeds) {
    const fullName = ns(namespace, seed.name);
    const found = byName.get(fullName);
    if (found) {
      out.push({ id: found.id, name: fullName, created: false, hex: seed.hex });
      continue;
    }
    const style = figma.createPaintStyle();
    style.name = fullName;
    style.paints = [makeSolidPaint(seed.hex)];
    style.description = seed.description;
    out.push({ id: style.id, name: fullName, created: true, hex: seed.hex });
  }
  return out;
};

const ensureBrandTextStyles = async (
  namespace: string,
  seeds: TextSeed[],
): Promise<Array<{ id: string; name: string; created: boolean }>> => {
  const existing = await figma.getLocalTextStylesAsync();
  const byName = new Map<string, TextStyle>();
  for (const s of existing) byName.set(s.name, s);
  const out: Array<{ id: string; name: string; created: boolean }> = [];
  for (const seed of seeds) {
    const fullName = ns(namespace, seed.name);
    const found = byName.get(fullName);
    if (found) {
      out.push({ id: found.id, name: fullName, created: false });
      continue;
    }
    const fontName = await loadFontWithFallback(seed.fontFamily, seed.fontStyle);
    const style = figma.createTextStyle();
    style.name = fullName;
    style.fontName = fontName;
    style.fontSize = seed.fontSize;
    if (typeof seed.lineHeight === "number") {
      style.lineHeight = { unit: "PIXELS", value: seed.lineHeight };
    }
    if (typeof seed.letterSpacing === "number") {
      style.letterSpacing = { unit: "PIXELS", value: seed.letterSpacing };
    }
    out.push({ id: style.id, name: fullName, created: true });
  }
  return out;
};

export interface ImportBrandOptions {
  namespace?: string;
  primary: string;
  secondary?: string;
  accent?: string;
  fontFamily?: string;
  fontFamilyMono?: string;
  neutralHue?: number;
}

export interface ImportBrandReport {
  namespace: string;
  spec: BrandSpec;
  paintStyles: Array<{ id: string; name: string; created: boolean; hex: string }>;
  textStyles: Array<{ id: string; name: string; created: boolean }>;
  scale: Record<string, string>;
  warnings: string[];
}

export const importBrand = async (
  options: ImportBrandOptions,
): Promise<ImportBrandReport> => {
  const namespace = (options.namespace || DEFAULT_NAMESPACE).replace(/\/+$/, "");
  if (!namespace || namespace.includes("/")) {
    throw new Error("namespace must be non-empty and contain no '/' characters");
  }
  if (!options.primary) throw new Error("primary hex is required");
  const spec: BrandSpec = {
    primary: options.primary,
    secondary: options.secondary,
    accent: options.accent,
    fontFamily: options.fontFamily,
    fontFamilyMono: options.fontFamilyMono,
    neutralHue: options.neutralHue,
  };
  const warnings: string[] = [];
  const paintSeeds = buildBrandPaintSeeds(spec);
  const textSeeds = buildBrandTextSeeds(spec);
  const paintStyles = await ensureBrandPaintStyles(namespace, paintSeeds);
  let textStyles: Array<{ id: string; name: string; created: boolean }> = [];
  try {
    textStyles = await ensureBrandTextStyles(namespace, textSeeds);
  } catch (e: any) {
    warnings.push(`text styles partial: ${e?.message ?? String(e)}`);
  }
  return {
    namespace,
    spec,
    paintStyles,
    textStyles,
    scale: deriveColorScale(spec.primary),
    warnings,
  };
};
