// Pure WCAG 2.2 helpers — extracted from the Figma audit so they can be
// unit-tested without a browser or plugin host.  Keep this file free of
// any `figma.*` calls.

export type WcagLevel = "AA" | "AAA";

export interface RGB {
  r: number; // 0..1
  g: number; // 0..1
  b: number; // 0..1
}

const channelLuminance = (c: number): number =>
  c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);

export const relativeLuminance = (rgb: RGB): number =>
  0.2126 * channelLuminance(rgb.r) +
  0.7152 * channelLuminance(rgb.g) +
  0.0722 * channelLuminance(rgb.b);

export const contrastRatio = (a: RGB, b: RGB): number => {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
};

// WCAG defines "large text" as >= 18pt OR >= 14pt bold.  Font weights of
// 700+ are conventionally bold; semibold (600) does not qualify in strict
// WCAG but most design tools treat it as such.  Conservative threshold:
// only weight >= 700 counts as bold.
export const isLargeText = (fontSizePt: number, fontWeight: number): boolean => {
  if (typeof fontSizePt !== "number" || Number.isNaN(fontSizePt)) return false;
  if (fontSizePt >= 18) return true;
  if (fontSizePt >= 14 && fontWeight >= 700) return true;
  return false;
};

export const requiredContrast = (level: WcagLevel, isLarge: boolean): number => {
  if (level === "AAA") return isLarge ? 4.5 : 7.0;
  return isLarge ? 3.0 : 4.5;
};

export const meetsContrast = (
  ratio: number,
  level: WcagLevel,
  isLarge: boolean,
): boolean => ratio + 1e-3 >= requiredContrast(level, isLarge);

// Heuristic: names that look like interactive UI controls.  Matches whole
// words to avoid false positives on words that merely contain "tab" etc.
const INTERACTIVE_NAMES = [
  "button",
  "btn",
  "link",
  "input",
  "checkbox",
  "radio",
  "toggle",
  "switch",
  "tab",
  "menu",
  "select",
  "dropdown",
  "slider",
  "stepper",
  "icon-button",
];

export const isInteractiveName = (name: string): boolean => {
  if (!name) return false;
  const tokens = name.toLowerCase().split(/[\s\-_\/]+/);
  return tokens.some((t) => INTERACTIVE_NAMES.includes(t));
};

// Generic / unhelpful names that suggest the node is a decorative image
// or icon missing an accessible label.
const GENERIC_IMAGE_NAMES = ["image", "img", "picture", "photo", "rectangle"];

export const isGenericImageName = (name: string): boolean => {
  if (!name) return true;
  const lower = name.toLowerCase().trim();
  if (lower === "") return true;
  if (GENERIC_IMAGE_NAMES.includes(lower)) return true;
  // "Rectangle 23", "Image 1", etc.
  if (/^(rectangle|image|img|picture|photo)\s+\d+$/.test(lower)) return true;
  return false;
};

// Extract heading level from a text-style name like "Heading/H1",
// "Brand/Heading/H2", "Devin/Heading H3", "h4" etc.
export const headingLevelFromStyleName = (name?: string | null): number => {
  if (!name) return 0;
  const match = /(?:^|[\s\/])h([1-6])(?:\b|$)/i.exec(name);
  return match ? parseInt(match[1], 10) : 0;
};

export type A11ySeverity = "error" | "warning" | "info";

export interface A11yFinding {
  code: string;
  level: WcagLevel | "best-practice";
  severity: A11ySeverity;
  nodeId: string;
  nodeName: string;
  message: string;
  recommendation?: string;
  details?: Record<string, any>;
}

export interface A11ySummary {
  total: number;
  bySeverity: { error: number; warning: number; info: number };
  byCode: Record<string, number>;
  passes: string[]; // rules that ran without findings
}

export const summariseFindings = (
  findings: A11yFinding[],
  passes: string[] = [],
): A11ySummary => {
  const bySeverity = { error: 0, warning: 0, info: 0 };
  const byCode: Record<string, number> = {};
  for (const f of findings) {
    bySeverity[f.severity]++;
    byCode[f.code] = (byCode[f.code] ?? 0) + 1;
  }
  return { total: findings.length, bySeverity, byCode, passes };
};

// Touch-target check — WCAG 2.2 SC 2.5.8 recommends >= 24x24 CSS px as
// the minimum target; >= 44x44 is the AAA-ish best practice.
export const meetsTouchTarget = (
  width: number,
  height: number,
  level: WcagLevel = "AA",
): boolean => {
  const min = level === "AAA" ? 44 : 24;
  return width >= min && height >= min;
};

// Heading skip detector: returns the gap if `current` skips one or more
// levels after `previousMax` (e.g. previousMax=2, current=4 -> gap of 1).
// Returns 0 when the sequence is valid (current <= previousMax+1) or when
// either value is invalid.
export const headingSkipGap = (previousMax: number, current: number): number => {
  if (current <= 0) return 0;
  if (previousMax <= 0) return current > 1 ? current - 1 : 0; // first heading should be H1
  if (current <= previousMax + 1) return 0;
  return current - (previousMax + 1);
};
