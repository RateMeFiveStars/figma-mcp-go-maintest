import { describe, it, expect } from "vitest";
import {
  lintTree,
  applyLinterFix,
  getContrastRatio,
} from "./lint-engine";

const FRAME = (overrides: any) => ({
  id: "frame:1",
  name: "Frame 1",
  type: "FRAME",
  layoutMode: "NONE",
  paddingTop: 0,
  paddingRight: 0,
  paddingBottom: 0,
  paddingLeft: 0,
  itemSpacing: 0,
  fills: [],
  width: 320,
  height: 200,
  visible: true,
  children: [],
  ...overrides,
});

const RECT = (overrides: any) => ({
  id: "rect:1",
  name: "Rectangle",
  type: "RECTANGLE",
  width: 100,
  height: 100,
  x: 0,
  y: 0,
  fills: [],
  visible: true,
  ...overrides,
});

const TEXT = (overrides: any) => ({
  id: "text:1",
  name: "Body",
  type: "TEXT",
  fills: [],
  fontSize: 14,
  fontName: { family: "Inter", style: "Regular" },
  visible: true,
  ...overrides,
});

describe("lintTree", () => {
  it("flags meaningless frame names", () => {
    const findings = lintTree(FRAME({ name: "Frame 1" }));
    expect(findings.some((f) => f.code === "meaningless_name")).toBe(true);
  });

  it("flags padding not on the 8pt grid", () => {
    const findings = lintTree(
      FRAME({
        name: "Card",
        layoutMode: "VERTICAL",
        paddingLeft: 10,
        itemSpacing: 13,
      }),
    );
    const padding = findings.find((f) => f.code === "padding_not_8pt");
    const spacing = findings.find((f) => f.code === "item_spacing_not_8pt");
    expect(padding?.fixable).toBe(true);
    expect(padding?.details?.suggested).toBe(8);
    expect(spacing?.details?.suggested).toBe(16);
  });

  it("suggests auto-layout when a frame stacks multiple children vertically", () => {
    const root = FRAME({
      name: "List",
      layoutMode: "NONE",
      children: [
        RECT({ id: "rect:a", x: 0, y: 0, height: 40 }),
        RECT({ id: "rect:b", x: 0, y: 50, height: 40 }),
      ],
    });
    const findings = lintTree(root);
    const missing = findings.find((f) => f.code === "missing_autolayout");
    expect(missing?.details?.suggested).toBe("VERTICAL");
    expect(missing?.fixable).toBe(true);
  });

  it("flags low contrast text against parent fill", () => {
    const text = TEXT({
      name: "Subtle",
      fills: [{ type: "SOLID", color: { r: 0.6, g: 0.6, b: 0.6 } }],
      fontSize: 14,
    });
    const parent = FRAME({
      name: "Card Body",
      fills: [{ type: "SOLID", color: { r: 0.95, g: 0.95, b: 0.95 } }],
      children: [text],
    });
    const findings = lintTree(parent);
    const contrast = findings.find((f) => f.code === "contrast_below_wcag_aa");
    expect(contrast).toBeDefined();
    expect(contrast?.severity).toBe("error");
  });

  it("allows lower contrast for large bold text", () => {
    const heading = TEXT({
      name: "Hero",
      fills: [{ type: "SOLID", color: { r: 0.45, g: 0.45, b: 0.45 } }],
      fontSize: 32,
      fontName: { family: "Inter", style: "Bold" },
    });
    const parent = FRAME({
      name: "Hero Block",
      fills: [{ type: "SOLID", color: { r: 1, g: 1, b: 1 } }],
      children: [heading],
    });
    const findings = lintTree(parent);
    // For large text the WCAG threshold is 3.0, ratio ≈ 4.5 so should not flag
    expect(findings.some((f) => f.code === "contrast_below_wcag_aa")).toBe(false);
  });

  it("detects off-frame children when parent isn't auto-layout", () => {
    const root = FRAME({
      name: "Surface",
      width: 200,
      height: 200,
      children: [
        RECT({ id: "rect:overflow", x: 180, y: 0, width: 100, height: 100 }),
      ],
    });
    const findings = lintTree(root);
    expect(findings.some((f) => f.code === "child_off_frame")).toBe(true);
  });

  it("does not flag off-frame when parent uses auto-layout", () => {
    const root = FRAME({
      name: "Surface",
      width: 200,
      height: 200,
      layoutMode: "VERTICAL",
      children: [
        RECT({ id: "rect:overflow", x: 180, y: 0, width: 100, height: 100 }),
      ],
    });
    const findings = lintTree(root);
    expect(findings.some((f) => f.code === "child_off_frame")).toBe(false);
  });

  it("ignores hidden subtrees", () => {
    const root = FRAME({
      name: "Hidden Frame 1",
      visible: false,
    });
    const findings = lintTree(root);
    expect(findings).toEqual([]);
  });
});

describe("applyLinterFix", () => {
  it("rounds padding to the suggested 8pt value", () => {
    const node = { paddingLeft: 10 };
    const res = applyLinterFix(node, "padding_not_8pt", {
      field: "paddingLeft",
      current: 10,
      suggested: 8,
    });
    expect(res.applied).toBe(true);
    expect(node.paddingLeft).toBe(8);
  });

  it("enables vertical auto-layout when missing", () => {
    const node: any = { layoutMode: "NONE", itemSpacing: 0 };
    const res = applyLinterFix(node, "missing_autolayout", { suggested: "VERTICAL" });
    expect(res.applied).toBe(true);
    expect(node.layoutMode).toBe("VERTICAL");
    expect(node.itemSpacing).toBe(8);
  });

  it("auto-fixes children_stacked_at_origin by promoting to vertical auto-layout with padding + gap", () => {
    const node: any = {
      layoutMode: "NONE",
      paddingTop: 0,
      paddingRight: 0,
      paddingBottom: 0,
      paddingLeft: 0,
      itemSpacing: 0,
    };
    const res = applyLinterFix(node, "children_stacked_at_origin", {
      suggested: "VERTICAL",
    });
    expect(res.applied).toBe(true);
    expect(node.layoutMode).toBe("VERTICAL");
    expect(node.paddingTop).toBe(16);
    expect(node.paddingLeft).toBe(16);
    expect(node.itemSpacing).toBe(12);
  });

  it("returns applied=false when code has no auto-fix", () => {
    const res = applyLinterFix({}, "meaningless_name", {});
    expect(res.applied).toBe(false);
  });
});

describe("lintTree: stacked-at-origin detection", () => {
  it("flags a free-positioning frame whose children all sit at (0,0)", () => {
    const root = FRAME({
      name: "Login",
      layoutMode: "NONE",
      children: [
        RECT({ id: "rect:a", name: "Email", x: 0, y: 0 }),
        RECT({ id: "rect:b", name: "Password", x: 0, y: 0 }),
        RECT({ id: "rect:c", name: "Submit", x: 0, y: 0 }),
      ],
    });
    const findings = lintTree(root);
    const stacked = findings.filter(
      (f) => f.code === "children_stacked_at_origin",
    );
    expect(stacked).toHaveLength(1);
    expect(stacked[0].severity).toBe("error");
    expect(stacked[0].fixable).toBe(true);
    expect((stacked[0].details as any).stackedCount).toBe(3);
  });

  it("does NOT flag children that have distinct positions", () => {
    const root = FRAME({
      name: "Layout",
      layoutMode: "NONE",
      children: [
        RECT({ id: "rect:a", x: 0, y: 0 }),
        RECT({ id: "rect:b", x: 0, y: 120 }),
        RECT({ id: "rect:c", x: 0, y: 240 }),
      ],
    });
    const findings = lintTree(root);
    expect(findings.some((f) => f.code === "children_stacked_at_origin")).toBe(
      false,
    );
  });

  it("does NOT flag children inside an auto-layout parent", () => {
    const root = FRAME({
      name: "Auto",
      layoutMode: "VERTICAL",
      children: [
        RECT({ id: "rect:a", x: 0, y: 0 }),
        RECT({ id: "rect:b", x: 0, y: 0 }),
      ],
    });
    const findings = lintTree(root);
    expect(findings.some((f) => f.code === "children_stacked_at_origin")).toBe(
      false,
    );
  });
});

describe("getContrastRatio", () => {
  it("computes 21:1 for pure black on pure white", () => {
    const ratio = getContrastRatio(
      { r: 0, g: 0, b: 0 },
      { r: 1, g: 1, b: 1 },
    );
    expect(ratio).toBeCloseTo(21, 0);
  });
});
