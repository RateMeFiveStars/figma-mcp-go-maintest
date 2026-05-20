import { describe, it, expect } from "vitest";
import { gradeDesign, scoreToLetter } from "./design-grader";

// Helper builders so tests stay readable.
const fillRGB = (hex: string) => {
  const m = hex.replace("#", "");
  return {
    type: "SOLID",
    color: {
      r: parseInt(m.slice(0, 2), 16) / 255,
      g: parseInt(m.slice(2, 4), 16) / 255,
      b: parseInt(m.slice(4, 6), 16) / 255,
    },
  };
};

const text = (
  opts: Partial<{ fontSize: number; family: string }> = {},
): any => ({
  type: "TEXT",
  fontSize: opts.fontSize ?? 14,
  fontName: { family: opts.family ?? "Inter", style: "Regular" },
  fills: [fillRGB("#111827")],
});

const button = (opts: {
  fill?: string;
  label?: string;
  radius?: number;
  labelSize?: number;
}): any => ({
  type: "FRAME",
  cornerRadius: opts.radius ?? 6,
  fills: opts.fill ? [fillRGB(opts.fill)] : [],
  children: [text({ fontSize: opts.labelSize ?? 14 })],
});

describe("scoreToLetter", () => {
  it("maps key boundaries", () => {
    expect(scoreToLetter(100)).toBe("A+");
    expect(scoreToLetter(95)).toBe("A+");
    expect(scoreToLetter(90)).toBe("A");
    expect(scoreToLetter(80)).toBe("B+");
    expect(scoreToLetter(75)).toBe("B");
    expect(scoreToLetter(60)).toBe("C");
    expect(scoreToLetter(40)).toBe("F");
  });
});

describe("gradeDesign — typography", () => {
  it("perfect ladder gets full typography score", () => {
    const root = {
      id: "1:1",
      name: "Good",
      type: "FRAME",
      children: [
        text({ fontSize: 32 }),
        text({ fontSize: 20 }),
        text({ fontSize: 14 }),
        text({ fontSize: 12 }),
      ],
    };
    const r = gradeDesign(root);
    const typ = r.dimensions.find((d) => d.dimension === "typography")!;
    expect(typ.score).toBe(100);
    expect(typ.findings).toHaveLength(0);
  });

  it("uniform text size triggers type-no-hierarchy", () => {
    const root = {
      id: "1:1",
      name: "Flat",
      type: "FRAME",
      children: [
        text({ fontSize: 14 }),
        text({ fontSize: 14 }),
        text({ fontSize: 14 }),
      ],
    };
    const r = gradeDesign(root, { focus: "typography" });
    const codes = r.dimensions[0].findings.map((f) => f.code);
    expect(codes).toContain("type-no-hierarchy");
    expect(r.score).toBeLessThan(80);
  });

  it("flags too many fonts", () => {
    const root = {
      id: "1:1",
      name: "FontSoup",
      type: "FRAME",
      children: [
        text({ fontSize: 24, family: "Inter" }),
        text({ fontSize: 18, family: "Roboto" }),
        text({ fontSize: 14, family: "JetBrains Mono" }),
      ],
    };
    const r = gradeDesign(root, { focus: "typography" });
    const codes = r.dimensions[0].findings.map((f) => f.code);
    expect(codes).toContain("type-too-many-fonts");
  });
});

describe("gradeDesign — color", () => {
  it("flags palette with too many fills", () => {
    const palette = [
      "#FF0000",
      "#FF7F00",
      "#FFFF00",
      "#00FF00",
      "#00FFFF",
      "#0000FF",
      "#7F00FF",
      "#FF00FF",
      "#FFC0CB",
      "#A52A2A",
      "#808000",
      "#000080",
      "#008080",
      "#800080",
      "#FFD700",
      "#C0C0C0",
      "#808080",
      "#000000",
    ];
    const root = {
      id: "1:1",
      name: "Colorful",
      type: "FRAME",
      children: palette.map((hex) => ({
        type: "FRAME",
        fills: [fillRGB(hex)],
        children: [],
      })),
    };
    const r = gradeDesign(root, { focus: "color" });
    const codes = r.dimensions[0].findings.map((f) => f.code);
    expect(codes).toContain("color-palette-too-large");
  });

  it("flags no-accent (all-grayscale) screen", () => {
    const root = {
      id: "1:1",
      name: "Gray",
      type: "FRAME",
      children: [
        { type: "FRAME", fills: [fillRGB("#FFFFFF")], children: [] },
        { type: "FRAME", fills: [fillRGB("#F3F4F6")], children: [] },
        { type: "FRAME", fills: [fillRGB("#9CA3AF")], children: [] },
        { type: "FRAME", fills: [fillRGB("#374151")], children: [] },
      ],
    };
    const r = gradeDesign(root, { focus: "color" });
    const codes = r.dimensions[0].findings.map((f) => f.code);
    expect(codes).toContain("color-no-accent");
  });

  it("flags near-duplicate fills", () => {
    const root = {
      id: "1:1",
      name: "DupeColors",
      type: "FRAME",
      children: [
        { type: "FRAME", fills: [fillRGB("#F3F4F6")], children: [] },
        { type: "FRAME", fills: [fillRGB("#F4F5F7")], children: [] }, // near
      ],
    };
    const r = gradeDesign(root, { focus: "color" });
    const codes = r.dimensions[0].findings.map((f) => f.code);
    expect(codes).toContain("color-near-duplicates");
  });
});

describe("gradeDesign — spacing", () => {
  it("scale-clean screen gets full spacing score", () => {
    const root = {
      id: "1:1",
      name: "Clean",
      type: "FRAME",
      paddingTop: 16,
      paddingBottom: 16,
      paddingLeft: 24,
      paddingRight: 24,
      itemSpacing: 8,
      children: [
        { type: "FRAME", paddingTop: 12, paddingBottom: 12, children: [] },
        { type: "FRAME", paddingTop: 8, paddingBottom: 8, children: [] },
      ],
    };
    const r = gradeDesign(root, { focus: "spacing" });
    expect(r.dimensions[0].score).toBe(100);
  });

  it("flags spacing-off-scale when >40% values are off the 4/8 grid", () => {
    const root = {
      id: "1:1",
      name: "Off",
      type: "FRAME",
      paddingTop: 17,
      paddingBottom: 19,
      paddingLeft: 23,
      paddingRight: 21,
      itemSpacing: 9,
      children: [
        { type: "FRAME", paddingTop: 11, paddingBottom: 7, children: [] },
      ],
    };
    const r = gradeDesign(root, { focus: "spacing" });
    const codes = r.dimensions[0].findings.map((f) => f.code);
    expect(codes).toContain("spacing-off-scale");
  });

  it("flags too-many-values when 9+ distinct paddings used", () => {
    const root = {
      id: "1:1",
      name: "Many",
      type: "FRAME",
      children: Array.from({ length: 9 }, (_, i) => ({
        type: "FRAME",
        paddingTop: 4 + i * 4, // 4, 8, 12, 16, 20, 24, 28, 32, 36
        children: [],
      })),
    };
    const r = gradeDesign(root, { focus: "spacing" });
    const codes = r.dimensions[0].findings.map((f) => f.code);
    expect(codes).toContain("spacing-too-many-values");
  });
});

describe("gradeDesign — hierarchy", () => {
  it("flags equal CTAs when two buttons share visual weight", () => {
    const root = {
      id: "1:1",
      name: "TwoEqual",
      type: "FRAME",
      children: [
        button({ fill: "#2563EB", labelSize: 14, radius: 6 }),
        button({ fill: "#2563EB", labelSize: 14, radius: 6 }),
      ],
    };
    const r = gradeDesign(root, { focus: "hierarchy" });
    const codes = r.dimensions[0].findings.map((f) => f.code);
    expect(codes).toContain("hierarchy-equal-ctas");
  });

  it("does NOT flag when CTAs have clear primary/secondary differentiation", () => {
    const root = {
      id: "1:1",
      name: "PrimSec",
      type: "FRAME",
      children: [
        button({ fill: "#2563EB", labelSize: 16, radius: 8 }), // primary heavier
        button({ fill: "", labelSize: 14, radius: 6 }), // ghost-ish, no fill
      ],
    };
    const r = gradeDesign(root, { focus: "hierarchy" });
    // No equal-ctas finding — and only 1 of the 2 is button-like (filled+textchild)
    const codes = r.dimensions[0].findings.map((f) => f.code);
    expect(codes).not.toContain("hierarchy-equal-ctas");
  });

  it("flags too-many filled CTAs (≥4)", () => {
    const root = {
      id: "1:1",
      name: "CTASpam",
      type: "FRAME",
      children: [
        button({ fill: "#2563EB" }),
        button({ fill: "#7C3AED" }),
        button({ fill: "#DC2626" }),
        button({ fill: "#16A34A" }),
      ],
    };
    const r = gradeDesign(root, { focus: "hierarchy" });
    const codes = r.dimensions[0].findings.map((f) => f.code);
    expect(codes).toContain("hierarchy-too-many-ctas");
  });
});

describe("gradeDesign — consistency", () => {
  it("flags consistency-radii when 5+ distinct corner radii present", () => {
    const root = {
      id: "1:1",
      name: "RadiiSoup",
      type: "FRAME",
      children: Array.from({ length: 5 }, (_, i) => ({
        type: "FRAME",
        cornerRadius: 3 + i,
        children: [],
      })),
    };
    const r = gradeDesign(root, { focus: "consistency" });
    const codes = r.dimensions[0].findings.map((f) => f.code);
    expect(codes).toContain("consistency-radii");
  });

  it("flags consistency-stroke-weights when 4+ distinct widths", () => {
    const root = {
      id: "1:1",
      name: "StrokeSoup",
      type: "FRAME",
      children: [
        { type: "FRAME", strokeWeight: 0.5, children: [] },
        { type: "FRAME", strokeWeight: 1, children: [] },
        { type: "FRAME", strokeWeight: 2, children: [] },
        { type: "FRAME", strokeWeight: 3, children: [] },
      ],
    };
    const r = gradeDesign(root, { focus: "consistency" });
    const codes = r.dimensions[0].findings.map((f) => f.code);
    expect(codes).toContain("consistency-stroke-weights");
  });
});

describe("gradeDesign — overall + topSuggestions", () => {
  it("returns dimensions in canonical order", () => {
    const root = { id: "1:1", name: "Empty", type: "FRAME", children: [] };
    const r = gradeDesign(root);
    expect(r.dimensions.map((d) => d.dimension)).toEqual([
      "typography",
      "color",
      "spacing",
      "hierarchy",
      "consistency",
    ]);
  });

  it("topSuggestions sorts errors > warnings > infos", () => {
    // Construct a screen that breaks several dimensions to ensure mixed
    // severities exist.
    const root = {
      id: "1:1",
      name: "MixedSeverities",
      type: "FRAME",
      paddingTop: 17,
      paddingBottom: 19,
      paddingLeft: 23,
      paddingRight: 21,
      itemSpacing: 9,
      children: [
        text({ fontSize: 14 }),
        text({ fontSize: 14 }),
        text({ fontSize: 14 }),
      ],
    };
    const r = gradeDesign(root, { topK: 5 });
    // every finding should be warning|info|error and grouped by severity.
    const sev = r.topSuggestions.map((f) => f.severity);
    for (let i = 1; i < sev.length; i += 1) {
      const rankPrev = sev[i - 1] === "error" ? 0 : sev[i - 1] === "warning" ? 1 : 2;
      const rankNow = sev[i] === "error" ? 0 : sev[i] === "warning" ? 1 : 2;
      expect(rankNow).toBeGreaterThanOrEqual(rankPrev);
    }
  });

  it("focus='typography' returns only that dimension", () => {
    const root = { id: "1:1", name: "F", type: "FRAME", children: [] };
    const r = gradeDesign(root, { focus: "typography" });
    expect(r.dimensions).toHaveLength(1);
    expect(r.dimensions[0].dimension).toBe("typography");
  });

  it("score is between 0 and 100, letter is non-empty", () => {
    const root = { id: "1:1", name: "E", type: "FRAME", children: [] };
    const r = gradeDesign(root);
    expect(r.score).toBeGreaterThanOrEqual(0);
    expect(r.score).toBeLessThanOrEqual(100);
    expect(r.letter.length).toBeGreaterThan(0);
  });
});
