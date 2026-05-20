import { describe, it, expect } from "vitest";
import {
  snapToTokens,
  auditConsistency,
  buildStyleIndex,
  type PaintStyleRef,
  type TextStyleRef,
} from "./token-snap";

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

const paintIdx = (entries: PaintStyleRef[]) => ({ paints: entries, texts: [] });
const fullIdx = (
  paints: PaintStyleRef[],
  texts: TextStyleRef[] = [],
) => ({ paints, texts });

describe("buildStyleIndex", () => {
  it("returns empty index when figma API is not available", () => {
    const idx = buildStyleIndex({});
    expect(idx.paints).toEqual([]);
    expect(idx.texts).toEqual([]);
  });

  it("handles thrown errors gracefully (no figma in tests)", () => {
    const throwing = {
      getLocalPaintStyles: () => {
        throw new Error("not available");
      },
      getLocalTextStyles: () => {
        throw new Error("not available");
      },
    };
    const idx = buildStyleIndex(throwing);
    expect(idx.paints).toEqual([]);
    expect(idx.texts).toEqual([]);
  });

  it("indexes paint + text styles from a stub figma API", () => {
    const fakeFigma = {
      getLocalPaintStyles: () => [
        {
          id: "S:1",
          name: "Devin/Primary/500",
          paints: [fillRGB("#2563EB")],
        },
        {
          id: "S:2",
          name: "Devin/Surface/Card",
          paints: [fillRGB("#FFFFFF")],
        },
      ],
      getLocalTextStyles: () => [
        {
          id: "T:1",
          name: "Devin/Body/Regular",
          fontName: { family: "Inter", style: "Regular" },
          fontSize: 14,
        },
      ],
    };
    const idx = buildStyleIndex(fakeFigma);
    expect(idx.paints).toHaveLength(2);
    expect(idx.paints[0].hex).toBe("#2563EB");
    expect(idx.texts).toHaveLength(1);
    expect(idx.texts[0].name).toBe("Devin/Body/Regular");
  });
});

describe("snapToTokens — fills", () => {
  it("flags hard-coded fill that matches a token", () => {
    const node = {
      id: "1:1",
      name: "Btn",
      type: "FRAME",
      fills: [fillRGB("#2563EB")],
      children: [],
    };
    const idx = paintIdx([{ id: "S:1", name: "Devin/Primary/500", hex: "#2563EB" }]);
    const f = snapToTokens(node, idx);
    expect(f).toHaveLength(1);
    expect(f[0].code).toBe("fill-matches-token");
    expect(f[0].fixable).toBe(true);
    expect(f[0].details.styleId).toBe("S:1");
  });

  it("does NOT flag if node already has fillStyleId set", () => {
    const node = {
      id: "1:1",
      name: "Btn",
      type: "FRAME",
      fills: [fillRGB("#2563EB")],
      fillStyleId: "S:1",
      children: [],
    };
    const idx = paintIdx([{ id: "S:1", name: "Devin/Primary/500", hex: "#2563EB" }]);
    expect(snapToTokens(node, idx)).toHaveLength(0);
  });

  it("does NOT flag fill that has no matching token", () => {
    const node = {
      id: "1:1",
      name: "Btn",
      type: "FRAME",
      fills: [fillRGB("#123456")],
      children: [],
    };
    const idx = paintIdx([{ id: "S:1", name: "Devin/Primary/500", hex: "#2563EB" }]);
    expect(snapToTokens(node, idx)).toHaveLength(0);
  });

  it("walks recursively into children", () => {
    const child = {
      id: "1:2",
      name: "Inner",
      type: "FRAME",
      fills: [fillRGB("#2563EB")],
      children: [],
    };
    const node = {
      id: "1:1",
      name: "Outer",
      type: "FRAME",
      fills: [],
      children: [child],
    };
    const idx = paintIdx([{ id: "S:1", name: "Devin/Primary/500", hex: "#2563EB" }]);
    const f = snapToTokens(node, idx);
    expect(f).toHaveLength(1);
    expect(f[0].nodeId).toBe("1:2");
  });
});

describe("snapToTokens — strokes", () => {
  it("flags hard-coded stroke that matches a token", () => {
    const node = {
      id: "1:1",
      name: "Btn",
      type: "FRAME",
      strokes: [fillRGB("#DC2626")],
      children: [],
    };
    const idx = paintIdx([{ id: "S:9", name: "Devin/Danger/500", hex: "#DC2626" }]);
    const f = snapToTokens(node, idx);
    expect(f).toHaveLength(1);
    expect(f[0].code).toBe("stroke-matches-token");
    expect(f[0].details.kind).toBe("stroke");
  });

  it("does NOT flag if strokeStyleId is bound", () => {
    const node = {
      id: "1:1",
      name: "Btn",
      type: "FRAME",
      strokes: [fillRGB("#DC2626")],
      strokeStyleId: "S:9",
      children: [],
    };
    const idx = paintIdx([{ id: "S:9", name: "Devin/Danger/500", hex: "#DC2626" }]);
    expect(snapToTokens(node, idx)).toHaveLength(0);
  });
});

describe("snapToTokens — text", () => {
  it("flags hard-coded font that matches a text style", () => {
    const node = {
      id: "1:1",
      name: "Label",
      type: "TEXT",
      fontSize: 14,
      fontName: { family: "Inter", style: "Regular" },
    };
    const idx = fullIdx(
      [],
      [
        {
          id: "T:1",
          name: "Devin/Body/Regular",
          fontFamily: "Inter",
          fontStyle: "Regular",
          fontSize: 14,
        },
      ],
    );
    const f = snapToTokens(node, idx);
    expect(f).toHaveLength(1);
    expect(f[0].code).toBe("text-matches-token");
    expect(f[0].details.styleId).toBe("T:1");
  });

  it("does NOT flag when textStyleId already bound", () => {
    const node = {
      id: "1:1",
      name: "Label",
      type: "TEXT",
      fontSize: 14,
      fontName: { family: "Inter", style: "Regular" },
      textStyleId: "T:1",
    };
    const idx = fullIdx(
      [],
      [
        {
          id: "T:1",
          name: "Devin/Body/Regular",
          fontFamily: "Inter",
          fontStyle: "Regular",
          fontSize: 14,
        },
      ],
    );
    expect(snapToTokens(node, idx)).toHaveLength(0);
  });

  it("does NOT match across font families", () => {
    const node = {
      id: "1:1",
      name: "Label",
      type: "TEXT",
      fontSize: 14,
      fontName: { family: "Roboto", style: "Regular" },
    };
    const idx = fullIdx(
      [],
      [
        {
          id: "T:1",
          name: "Devin/Body/Regular",
          fontFamily: "Inter",
          fontStyle: "Regular",
          fontSize: 14,
        },
      ],
    );
    expect(snapToTokens(node, idx)).toHaveLength(0);
  });
});

describe("auditConsistency", () => {
  const screen = (
    id: string,
    name: string,
    overrides: Partial<{
      fontFamily: string;
      fills: string[];
      pad: number;
      radii: number[];
    }> = {},
  ): any => ({
    id,
    name,
    type: "FRAME",
    paddingTop: overrides.pad ?? 16,
    paddingBottom: overrides.pad ?? 16,
    paddingLeft: 16,
    paddingRight: 16,
    itemSpacing: 8,
    cornerRadius: overrides.radii ? overrides.radii[0] : 8,
    fills: (overrides.fills || []).map(fillRGB),
    children: (overrides.radii || []).map((r, i) => ({
      id: `${id}:${i}`,
      name: `r${i}`,
      type: "FRAME",
      cornerRadius: r,
      fills: [],
      children: [],
    })).concat([
      {
        id: `${id}:txt`,
        name: "label",
        type: "TEXT",
        fontName: { family: overrides.fontFamily || "Inter", style: "Regular" },
        fontSize: 14,
        fills: [],
        children: [],
      } as any,
    ]),
  });

  it("returns empty divergences for a single screen", () => {
    const r = auditConsistency([screen("1:1", "A")]);
    expect(r.screens).toHaveLength(1);
    expect(r.divergences).toHaveLength(0);
  });

  it("flags fonts-diverge when screens use different families", () => {
    const a = screen("1:1", "A", { fontFamily: "Inter" });
    const b = screen("2:1", "B", { fontFamily: "Roboto" });
    const r = auditConsistency([a, b]);
    const codes = r.divergences.map((d) => d.code);
    expect(codes).toContain("fonts-diverge");
  });

  it("does NOT flag fonts-diverge when families match", () => {
    const a = screen("1:1", "A", { fontFamily: "Inter" });
    const b = screen("2:1", "B", { fontFamily: "Inter" });
    const r = auditConsistency([a, b]);
    const codes = r.divergences.map((d) => d.code);
    expect(codes).not.toContain("fonts-diverge");
  });

  it("flags primary-fills-diverge when accents have no overlap", () => {
    const a = screen("1:1", "A", { fills: ["#2563EB"] }); // blue
    const b = screen("2:1", "B", { fills: ["#DC2626"] }); // red
    const r = auditConsistency([a, b]);
    const codes = r.divergences.map((d) => d.code);
    expect(codes).toContain("primary-fills-diverge");
  });

  it("does NOT flag primary-fills-diverge when at least one accent overlaps", () => {
    const a = screen("1:1", "A", { fills: ["#2563EB", "#DC2626"] });
    const b = screen("2:1", "B", { fills: ["#2563EB"] });
    const r = auditConsistency([a, b]);
    const codes = r.divergences.map((d) => d.code);
    expect(codes).not.toContain("primary-fills-diverge");
  });

  it("flags spacing-scales-diverge when combined unique > 10", () => {
    // Build screens whose children produce many distinct paddings.
    const make = (id: string, padBase: number) => ({
      id,
      name: id,
      type: "FRAME",
      paddingTop: padBase,
      paddingBottom: padBase + 1,
      paddingLeft: padBase + 2,
      paddingRight: padBase + 3,
      itemSpacing: padBase + 4,
      children: Array.from({ length: 5 }, (_, i) => ({
        id: `${id}:${i}`,
        name: `c${i}`,
        type: "FRAME",
        paddingTop: padBase + 10 + i,
        children: [],
      })),
    });
    const r = auditConsistency([make("1:1", 7), make("2:1", 21)]);
    const codes = r.divergences.map((d) => d.code);
    expect(codes).toContain("spacing-scales-diverge");
  });

  it("flags radii-diverge when combined unique > 5", () => {
    const a = {
      id: "1:1",
      name: "A",
      type: "FRAME",
      children: [3, 4, 5].map((r, i) => ({
        id: `1:${i}`,
        name: `r${i}`,
        type: "FRAME",
        cornerRadius: r,
        children: [],
      })),
    };
    const b = {
      id: "2:1",
      name: "B",
      type: "FRAME",
      children: [7, 9, 11].map((r, i) => ({
        id: `2:${i}`,
        name: `r${i}`,
        type: "FRAME",
        cornerRadius: r,
        children: [],
      })),
    };
    const r = auditConsistency([a, b]);
    const codes = r.divergences.map((d) => d.code);
    expect(codes).toContain("radii-diverge");
  });

  it("returns aggregate union of fonts/fills/spacing/radii", () => {
    const a = screen("1:1", "A", { fills: ["#2563EB"], fontFamily: "Inter" });
    const b = screen("2:1", "B", { fills: ["#16A34A"], fontFamily: "Roboto" });
    const r = auditConsistency([a, b]);
    expect(r.aggregate.uniqueFonts.sort()).toEqual(["Inter", "Roboto"]);
    expect(r.aggregate.uniqueFills).toContain("#2563EB");
    expect(r.aggregate.uniqueFills).toContain("#16A34A");
  });
});
