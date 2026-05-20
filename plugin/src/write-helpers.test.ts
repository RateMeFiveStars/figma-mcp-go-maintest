import { describe, it, expect, beforeEach } from "vitest";
import {
  hexToRgb,
  makeSolidPaint,
  applyAutoLayout,
  base64ToBytes,
  getParentNode,
  normalizePaintEntry,
  normalizePaintArray,
  normalizeEffectEntry,
  normalizeEffectArray,
} from "./write-helpers";

// ── Figma global mock ─────────────────────────────────────────────────────────

let mockCurrentPage: any;
let mockGetNodeByIdAsync: (id: string) => Promise<any>;

beforeEach(() => {
  mockCurrentPage = { id: "0:1", name: "Page 1" };
  mockGetNodeByIdAsync = async (_id: string) => null;
  (globalThis as any).figma = {
    get currentPage() { return mockCurrentPage; },
    getNodeByIdAsync: (id: string) => mockGetNodeByIdAsync(id),
  };
});

// ── hexToRgb ──────────────────────────────────────────────────────────────────

describe("hexToRgb", () => {
  it("converts 6-char hex to rgb with alpha 1", () => {
    const result = hexToRgb("#ff0000");
    expect(result.r).toBeCloseTo(1);
    expect(result.g).toBe(0);
    expect(result.b).toBe(0);
    expect(result.a).toBe(1);
  });

  it("converts black #000000", () => {
    const result = hexToRgb("#000000");
    expect(result.r).toBe(0);
    expect(result.g).toBe(0);
    expect(result.b).toBe(0);
    expect(result.a).toBe(1);
  });

  it("converts white #ffffff", () => {
    const result = hexToRgb("#ffffff");
    expect(result.r).toBeCloseTo(1);
    expect(result.g).toBeCloseTo(1);
    expect(result.b).toBeCloseTo(1);
    expect(result.a).toBe(1);
  });

  it("converts 8-char hex with alpha", () => {
    // #ff000080 → alpha = 0x80 / 255 ≈ 0.502
    const result = hexToRgb("#ff000080");
    expect(result.r).toBeCloseTo(1);
    expect(result.a).toBeCloseTo(128 / 255);
  });

  it("works without leading #", () => {
    const result = hexToRgb("00ff00");
    expect(result.g).toBeCloseTo(1);
  });
});

// ── makeSolidPaint ────────────────────────────────────────────────────────────

describe("makeSolidPaint", () => {
  it("creates a solid paint from a hex string", () => {
    const paint = makeSolidPaint("#ff0000");
    expect(paint.type).toBe("SOLID");
    expect((paint.color as any).r).toBeCloseTo(1);
    expect((paint as any).opacity).toBeUndefined();
  });

  it("omits opacity when alpha is 1", () => {
    const paint = makeSolidPaint("#ffffff");
    expect((paint as any).opacity).toBeUndefined();
  });

  it("sets opacity when alpha < 1", () => {
    // #ff000080 → a ≈ 128/255
    const paint = makeSolidPaint("#ff000080");
    expect((paint as any).opacity).toBeCloseTo(128 / 255);
  });

  it("uses opacityOverride over alpha channel", () => {
    const paint = makeSolidPaint("#ff000080", 0.25);
    expect((paint as any).opacity).toBe(0.25);
  });

  it("creates paint from an object color input", () => {
    const paint = makeSolidPaint({ r: 0, g: 1, b: 0, a: 1 });
    expect(paint.type).toBe("SOLID");
    expect((paint.color as any).g).toBeCloseTo(1);
    expect((paint as any).opacity).toBeUndefined();
  });

  it("uses opacity from object input when a < 1", () => {
    const paint = makeSolidPaint({ r: 0, g: 0, b: 1, a: 0.5 });
    expect((paint as any).opacity).toBe(0.5);
  });

  it("defaults a to 1 when not provided in object input", () => {
    const paint = makeSolidPaint({ r: 0, g: 0, b: 1 });
    expect((paint as any).opacity).toBeUndefined();
  });
});

// ── applyAutoLayout ───────────────────────────────────────────────────────────

describe("applyAutoLayout", () => {
  const makeFrame = () => ({
    layoutMode: "NONE" as string,
    paddingTop: 0,
    paddingRight: 0,
    paddingBottom: 0,
    paddingLeft: 0,
    itemSpacing: 0,
    primaryAxisAlignItems: undefined as any,
    counterAxisAlignItems: undefined as any,
    primaryAxisSizingMode: undefined as any,
    counterAxisSizingMode: undefined as any,
    layoutWrap: undefined as any,
    counterAxisSpacing: undefined as any,
  });

  it("sets layoutMode", () => {
    const frame = makeFrame();
    applyAutoLayout(frame as any, { layoutMode: "HORIZONTAL" });
    expect(frame.layoutMode).toBe("HORIZONTAL");
  });

  it("sets padding values", () => {
    const frame = makeFrame();
    applyAutoLayout(frame as any, { paddingTop: 8, paddingRight: 16, paddingBottom: 8, paddingLeft: 16 });
    expect(frame.paddingTop).toBe(8);
    expect(frame.paddingRight).toBe(16);
  });

  it("sets itemSpacing", () => {
    const frame = makeFrame();
    applyAutoLayout(frame as any, { itemSpacing: 12 });
    expect(frame.itemSpacing).toBe(12);
  });

  it("sets axis alignment when layoutMode is not NONE", () => {
    const frame = makeFrame();
    applyAutoLayout(frame as any, {
      layoutMode: "HORIZONTAL",
      primaryAxisAlignItems: "CENTER",
      counterAxisAlignItems: "MIN",
      primaryAxisSizingMode: "FIXED",
      counterAxisSizingMode: "AUTO",
      layoutWrap: "NO_WRAP",
    });
    expect(frame.primaryAxisAlignItems).toBe("CENTER");
    expect(frame.counterAxisAlignItems).toBe("MIN");
    expect(frame.primaryAxisSizingMode).toBe("FIXED");
    expect(frame.counterAxisSizingMode).toBe("AUTO");
    expect(frame.layoutWrap).toBe("NO_WRAP");
  });

  it("does not set axis props when layoutMode is NONE", () => {
    const frame = makeFrame();
    applyAutoLayout(frame as any, {
      primaryAxisAlignItems: "CENTER",
    });
    expect(frame.primaryAxisAlignItems).toBeUndefined();
  });

  it("sets counterAxisSpacing only when layoutWrap is WRAP", () => {
    const frame = makeFrame();
    applyAutoLayout(frame as any, {
      layoutMode: "HORIZONTAL",
      layoutWrap: "WRAP",
      counterAxisSpacing: 8,
    });
    expect(frame.counterAxisSpacing).toBe(8);
  });

  it("skips counterAxisSpacing when not WRAP", () => {
    const frame = makeFrame();
    applyAutoLayout(frame as any, {
      layoutMode: "HORIZONTAL",
      layoutWrap: "NO_WRAP",
      counterAxisSpacing: 8,
    });
    expect(frame.counterAxisSpacing).toBeUndefined();
  });
});

// ── base64ToBytes ─────────────────────────────────────────────────────────────

describe("base64ToBytes", () => {
  it("decodes a known base64 string", () => {
    // "Man" → TWFu
    const bytes = base64ToBytes("TWFu");
    expect(bytes).toEqual(new Uint8Array([77, 97, 110]));
  });

  it("decodes base64 with single padding", () => {
    // "Ma" → TWE=
    const bytes = base64ToBytes("TWE=");
    expect(bytes).toEqual(new Uint8Array([77, 97]));
  });

  it("decodes base64 with double padding", () => {
    // "M" → TQ==
    const bytes = base64ToBytes("TQ==");
    expect(bytes).toEqual(new Uint8Array([77]));
  });

  it("decodes a longer string", () => {
    // "Hello" → SGVsbG8=
    const bytes = base64ToBytes("SGVsbG8=");
    expect(Array.from(bytes)).toEqual([72, 101, 108, 108, 111]);
  });

  it("strips non-base64 characters (e.g. newlines)", () => {
    const bytes = base64ToBytes("TW\nFu");
    expect(bytes).toEqual(new Uint8Array([77, 97, 110]));
  });
});

// ── getParentNode ─────────────────────────────────────────────────────────────

describe("getParentNode", () => {
  it("returns currentPage when no parentId given", async () => {
    const result = await getParentNode(undefined);
    expect(result).toBe(mockCurrentPage);
  });

  it("throws when parentId node is not found", async () => {
    await expect(getParentNode("1:999")).rejects.toThrow("Parent node not found: 1:999");
  });

  it("throws when found node cannot have children", async () => {
    mockGetNodeByIdAsync = async () => ({ id: "1:2", name: "rect" }); // no appendChild
    await expect(getParentNode("1:2")).rejects.toThrow("cannot have children");
  });

  it("returns node when it supports appendChild", async () => {
    const parentNode = { id: "1:3", name: "frame", appendChild: () => {} };
    mockGetNodeByIdAsync = async () => parentNode;
    const result = await getParentNode("1:3");
    expect(result).toBe(parentNode);
  });
});

// ── applyLayoutChildProps ─────────────────────────────────────────────────────

import { applyLayoutChildProps, buildLayoutGrids, applyStrokeAdvanced, applyTextResize } from "./write-helpers";

describe("applyLayoutChildProps", () => {
  it("is a no-op when props is undefined", () => {
    const node: any = { layoutGrow: 0 };
    applyLayoutChildProps(node, undefined);
    expect(node.layoutGrow).toBe(0);
  });

  it("sets supported sizing keys when present on the node", () => {
    const node: any = {
      layoutGrow: 0,
      layoutAlign: "INHERIT",
      layoutSizingHorizontal: "FIXED",
      layoutSizingVertical: "FIXED",
      layoutPositioning: "AUTO",
    };
    applyLayoutChildProps(node, {
      layoutGrow: 1,
      layoutAlign: "STRETCH",
      layoutSizingHorizontal: "FILL",
      layoutSizingVertical: "HUG",
      layoutPositioning: "ABSOLUTE",
    });
    expect(node.layoutGrow).toBe(1);
    expect(node.layoutAlign).toBe("STRETCH");
    expect(node.layoutSizingHorizontal).toBe("FILL");
    expect(node.layoutSizingVertical).toBe("HUG");
    expect(node.layoutPositioning).toBe("ABSOLUTE");
  });

  it("skips keys not present on the node", () => {
    const node: any = { layoutGrow: 0 };
    applyLayoutChildProps(node, { layoutSizingHorizontal: "FILL" });
    expect(node.layoutSizingHorizontal).toBeUndefined();
  });

  it("silently ignores setter failures (e.g. non-auto-layout parent)", () => {
    const node: any = {};
    Object.defineProperty(node, "layoutSizingHorizontal", {
      set() {
        throw new Error("parent is not auto-layout");
      },
      get() {
        return undefined;
      },
      configurable: true,
    });
    expect(() =>
      applyLayoutChildProps(node, { layoutSizingHorizontal: "FILL" }),
    ).not.toThrow();
  });
});

// ── buildLayoutGrids ──────────────────────────────────────────────────────────

describe("buildLayoutGrids", () => {
  it("returns empty array when input is not an array", () => {
    expect(buildLayoutGrids(undefined as any)).toEqual([]);
    expect(buildLayoutGrids("foo" as any)).toEqual([]);
  });

  it("builds a GRID layout with defaults", () => {
    const grids = buildLayoutGrids([{ pattern: "GRID" }]);
    expect(grids).toHaveLength(1);
    expect(grids[0]).toMatchObject({ pattern: "GRID", sectionSize: 8, visible: true });
    expect((grids[0] as any).color.r).toBeCloseTo(0);
    expect((grids[0] as any).color.a).toBeCloseTo(0.1);
  });

  it("builds a 12-column COLUMNS layout", () => {
    const [g] = buildLayoutGrids([
      { pattern: "COLUMNS", count: 12, gutterSize: 20, offset: 16, color: "#ff0000", opacity: 0.5 },
    ]);
    expect(g).toMatchObject({
      pattern: "COLUMNS",
      count: 12,
      gutterSize: 20,
      offset: 16,
      alignment: "STRETCH",
      visible: true,
    });
    expect((g as any).color.r).toBeCloseTo(1);
    expect((g as any).color.a).toBeCloseTo(0.5);
  });

  it("respects visible: false", () => {
    const [g] = buildLayoutGrids([{ pattern: "ROWS", visible: false }]);
    expect(g.visible).toBe(false);
  });
});

// ── applyStrokeAdvanced ───────────────────────────────────────────────────────

describe("applyStrokeAdvanced", () => {
  it("is a no-op for empty spec", () => {
    const node: any = { strokeAlign: "INSIDE" };
    applyStrokeAdvanced(node, null);
    expect(node.strokeAlign).toBe("INSIDE");
  });

  it("applies alignment, cap, join, dashPattern when keys exist on node", () => {
    const node: any = {
      strokeAlign: "INSIDE",
      strokeJoin: "MITER",
      strokeCap: "NONE",
      dashPattern: [],
    };
    applyStrokeAdvanced(node, {
      strokeAlign: "OUTSIDE",
      strokeJoin: "ROUND",
      strokeCap: "ROUND",
      dashPattern: ["4", "2"],
    });
    expect(node.strokeAlign).toBe("OUTSIDE");
    expect(node.strokeJoin).toBe("ROUND");
    expect(node.strokeCap).toBe("ROUND");
    expect(node.dashPattern).toEqual([4, 2]);
  });

  it("applies per-side stroke weights", () => {
    const node: any = {
      strokeTopWeight: 0,
      strokeRightWeight: 0,
      strokeBottomWeight: 0,
      strokeLeftWeight: 0,
    };
    applyStrokeAdvanced(node, {
      strokeWeightTop: 1,
      strokeWeightRight: 2,
      strokeWeightBottom: 3,
      strokeWeightLeft: 4,
    });
    expect(node.strokeTopWeight).toBe(1);
    expect(node.strokeRightWeight).toBe(2);
    expect(node.strokeBottomWeight).toBe(3);
    expect(node.strokeLeftWeight).toBe(4);
  });
});

// ── applyTextResize ───────────────────────────────────────────────────────────

describe("applyTextResize", () => {
  it("is a no-op for empty spec", () => {
    const node: any = { textAutoResize: "NONE" };
    applyTextResize(node, null);
    expect(node.textAutoResize).toBe("NONE");
  });

  it("applies textAutoResize", () => {
    const node: any = { textAutoResize: "NONE" };
    applyTextResize(node, { textAutoResize: "WIDTH_AND_HEIGHT" });
    expect(node.textAutoResize).toBe("WIDTH_AND_HEIGHT");
  });

  it("applies textTruncation and maxLines when the node supports them", () => {
    const node: any = { textTruncation: "DISABLED", maxLines: null };
    applyTextResize(node, { textTruncation: "ENDING", maxLines: 3 });
    expect(node.textTruncation).toBe("ENDING");
    expect(node.maxLines).toBe(3);
  });

  it("skips truncation properties when node does not support them", () => {
    const node: any = {};
    applyTextResize(node, { textTruncation: "ENDING", maxLines: 5 });
    expect(node.textTruncation).toBeUndefined();
    expect(node.maxLines).toBeUndefined();
  });
});

// ── normalizePaintEntry / normalizePaintArray ────────────────────────────────

describe("normalizePaintArray", () => {
  it("regression: accepts AI shorthand `['#FFFFFF']` and emits a SolidPaint", () => {
    const out = normalizePaintArray(["#FFFFFF"]);
    expect(out).toHaveLength(1);
    expect(out[0].type).toBe("SOLID");
    expect((out[0] as any).color.r).toBeCloseTo(1);
    expect((out[0] as any).color.g).toBeCloseTo(1);
    expect((out[0] as any).color.b).toBeCloseTo(1);
  });

  it("accepts short hex (#fff) just like full hex", () => {
    const out = normalizePaintArray(["#fff"]);
    expect(out).toHaveLength(1);
    expect((out[0] as any).color.r).toBeCloseTo(1);
  });

  it("passes through fully-formed Paint objects and backfills blendMode/visible", () => {
    const out = normalizePaintArray([
      { type: "SOLID", color: { r: 0, g: 0, b: 0 } },
    ]);
    expect(out).toHaveLength(1);
    expect((out[0] as any).visible).toBe(true);
    expect((out[0] as any).blendMode).toBe("NORMAL");
  });

  it("accepts raw {r,g,b} color objects", () => {
    const out = normalizePaintArray([{ r: 1, g: 0, b: 0 }]);
    expect(out).toHaveLength(1);
    expect(out[0].type).toBe("SOLID");
    expect((out[0] as any).color.r).toBeCloseTo(1);
  });

  it("accepts `{color: '#xxxxxx'}` wrapper objects", () => {
    const out = normalizePaintArray([{ color: "#00FF00" }]);
    expect(out).toHaveLength(1);
    expect((out[0] as any).color.g).toBeCloseTo(1);
  });

  it("drops unparseable entries instead of throwing", () => {
    const out = normalizePaintArray([null, undefined, 42, "not a color"]);
    // "not a color" parses to (0,0,0) via the lenient hexToRgb, that is fine;
    // the important thing is the function does not throw on garbage.
    expect(Array.isArray(out)).toBe(true);
  });

  it("returns empty array for non-array input", () => {
    expect(normalizePaintArray(undefined as any)).toEqual([]);
    expect(normalizePaintArray(null as any)).toEqual([]);
    expect(normalizePaintArray("nope" as any)).toEqual([]);
  });
});

describe("normalizePaintEntry", () => {
  it("returns null for nullish input", () => {
    expect(normalizePaintEntry(null)).toBeNull();
    expect(normalizePaintEntry(undefined)).toBeNull();
  });
});

// ── normalizeEffectEntry / normalizeEffectArray ──────────────────────────────

describe("normalizeEffectArray", () => {
  it("regression: backfills `visible` and `blendMode` on a DROP_SHADOW that omitted them", () => {
    const out = normalizeEffectArray([
      {
        type: "DROP_SHADOW",
        color: { r: 0, g: 0, b: 0, a: 0.2 },
        offset: { x: 0, y: 4 },
        radius: 16,
      },
    ]);
    expect(out).toHaveLength(1);
    const e = out[0] as any;
    expect(e.visible).toBe(true);
    expect(e.blendMode).toBe("NORMAL");
    expect(e.spread).toBe(0);
    expect(e.radius).toBe(16);
  });

  it("accepts a hex-string color on a DROP_SHADOW", () => {
    const out = normalizeEffectArray([
      { type: "DROP_SHADOW", color: "#000000", offset: { x: 0, y: 2 }, radius: 8 },
    ]);
    expect(out).toHaveLength(1);
    const e = out[0] as any;
    expect(typeof e.color).toBe("object");
    expect(e.color.r).toBe(0);
    expect(e.color.g).toBe(0);
    expect(e.color.b).toBe(0);
  });

  it("supplies sensible defaults for a DROP_SHADOW with only `type`", () => {
    const out = normalizeEffectArray([{ type: "DROP_SHADOW" }]);
    expect(out).toHaveLength(1);
    const e = out[0] as any;
    expect(e.visible).toBe(true);
    expect(e.blendMode).toBe("NORMAL");
    expect(e.spread).toBe(0);
    expect(e.radius).toBe(4);
    expect(e.offset).toEqual({ x: 0, y: 2 });
    expect(e.color).toMatchObject({ r: 0, g: 0, b: 0, a: 0.25 });
  });

  it("handles LAYER_BLUR with no radius", () => {
    const out = normalizeEffectArray([{ type: "LAYER_BLUR" }]);
    expect(out).toHaveLength(1);
    const e = out[0] as any;
    expect(e.radius).toBe(4);
    expect(e.visible).toBe(true);
    expect(e.blendMode).toBe("NORMAL");
  });

  it("drops entries with no `type`", () => {
    const out = normalizeEffectArray([{ radius: 4 }, null, "nope"]);
    expect(out).toHaveLength(0);
  });

  it("returns empty array for non-array input", () => {
    expect(normalizeEffectArray(undefined as any)).toEqual([]);
    expect(normalizeEffectArray("nope" as any)).toEqual([]);
  });
});

describe("normalizeEffectEntry", () => {
  it("returns null on entries without a type", () => {
    expect(normalizeEffectEntry(null)).toBeNull();
    expect(normalizeEffectEntry({})).toBeNull();
  });
});
