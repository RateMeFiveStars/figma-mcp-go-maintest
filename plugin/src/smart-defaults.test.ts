import { describe, it, expect } from "vitest";
import { applySmartDefaults } from "./smart-defaults";

describe("applySmartDefaults", () => {
  it("fills in font, fontSize, and text color for a bare TEXT node", () => {
    const spec: any = { type: "TEXT", text: "Hello" };
    const { notes } = applySmartDefaults(spec);
    expect(spec.fontFamily).toBe("Inter");
    expect(spec.fontSize).toBe(14);
    expect(spec.fillColor).toBe("#111827");
    expect(notes.length).toBeGreaterThanOrEqual(3);
  });

  it("does not override fields the user already provided on TEXT", () => {
    const spec: any = {
      type: "TEXT",
      text: "Hi",
      fontFamily: "Roboto",
      fontSize: 22,
      fillColor: "#FF0000",
    };
    applySmartDefaults(spec);
    expect(spec.fontFamily).toBe("Roboto");
    expect(spec.fontSize).toBe(22);
    expect(spec.fillColor).toBe("#FF0000");
  });

  it("treats fillStyleId or gradient as 'already has fill' on shapes", () => {
    const a: any = { type: "RECTANGLE", fillStyleId: "S:1" };
    const b: any = { type: "FRAME", gradient: { type: "GRADIENT_LINEAR" } };
    applySmartDefaults(a);
    applySmartDefaults(b);
    expect(a.fillColor).toBeUndefined();
    expect(b.fillColor).toBeUndefined();
  });

  it("applies placeholder fill to FRAME and RECTANGLE without any fill info", () => {
    const root: any = {
      type: "FRAME",
      name: "Card",
      children: [{ type: "RECTANGLE", name: "Cover" }],
    };
    applySmartDefaults(root);
    expect(root.fillColor).toBe("#FFFFFF");
    expect(root.children[0].fillColor).toBe("#E5E7EB");
  });

  it("defaults padding and itemSpacing on auto-layout frames that lack them", () => {
    const spec: any = {
      type: "FRAME",
      name: "Stack",
      layout: { layoutMode: "VERTICAL" },
      children: [
        { type: "RECTANGLE", name: "A" },
        { type: "RECTANGLE", name: "B" },
      ],
    };
    applySmartDefaults(spec);
    expect(spec.layout.paddingTop).toBe(16);
    expect(spec.layout.paddingLeft).toBe(16);
    expect(spec.layout.itemSpacing).toBe(12);
  });

  it("does not touch padding when the user already supplied any side", () => {
    const spec: any = {
      type: "FRAME",
      name: "Stack",
      layout: { layoutMode: "VERTICAL", paddingTop: 24 },
      children: [{ type: "RECTANGLE" }, { type: "RECTANGLE" }],
    };
    applySmartDefaults(spec);
    expect(spec.layout.paddingTop).toBe(24);
    expect(spec.layout.paddingLeft).toBeUndefined();
  });

  it("respects caller overrides for default options", () => {
    const spec: any = { type: "TEXT", text: "Hi" };
    applySmartDefaults(spec, { fontFamily: "Roboto", fontSize: 18 });
    expect(spec.fontFamily).toBe("Roboto");
    expect(spec.fontSize).toBe(18);
  });

  it("walks nested children", () => {
    const spec: any = {
      type: "FRAME",
      name: "Outer",
      layout: { layoutMode: "VERTICAL" },
      children: [
        {
          type: "FRAME",
          name: "Inner",
          layout: { layoutMode: "HORIZONTAL" },
          children: [
            { type: "TEXT", text: "A" },
            { type: "TEXT", text: "B" },
          ],
        },
      ],
    };
    applySmartDefaults(spec);
    const inner = spec.children[0];
    expect(inner.layout.paddingTop).toBe(16);
    expect(inner.children[0].fontFamily).toBe("Inter");
  });
});
