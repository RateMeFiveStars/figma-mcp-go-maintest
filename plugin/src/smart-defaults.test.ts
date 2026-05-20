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

  // ── Regression: stacked-at-corner bug ────────────────────────────────────
  // Before this fix, a sparse FRAME spec with children but no layoutMode
  // resulted in layoutMode = NONE inside Figma, which placed every child at
  // (0,0) — the entire screen collapsed into one corner.
  describe("regression: stacked-at-corner bug", () => {
    it("forces VERTICAL auto-layout when a FRAME has children but no layoutMode", () => {
      const spec: any = {
        type: "FRAME",
        name: "Login",
        width: 1200,
        height: 800,
        children: [
          { type: "TEXT", text: "Sign in" },
          { type: "TEXT", text: "Email" },
          { type: "FRAME", name: "Email input" },
          { type: "TEXT", text: "Password" },
          { type: "FRAME", name: "Password input" },
          { type: "FRAME", name: "Submit button" },
        ],
      };
      const { notes } = applySmartDefaults(spec);
      expect(spec.layout?.layoutMode).toBe("VERTICAL");
      expect(spec.layout.paddingTop).toBe(16);
      expect(spec.layout.paddingRight).toBe(16);
      expect(spec.layout.paddingBottom).toBe(16);
      expect(spec.layout.paddingLeft).toBe(16);
      expect(spec.layout.itemSpacing).toBe(12);
      // Width + height given → both axes are FIXED so the frame keeps its
      // declared bounds while children flow vertically.
      expect(spec.layout.primaryAxisSizingMode).toBe("FIXED");
      expect(spec.layout.counterAxisSizingMode).toBe("FIXED");
      expect(notes.some((n) => /forced VERTICAL auto-layout/.test(n))).toBe(true);
    });

    it("does not force auto-layout when caller explicitly sets layoutMode='NONE'", () => {
      const spec: any = {
        type: "FRAME",
        name: "Free canvas",
        layoutMode: "NONE",
        children: [
          { type: "RECTANGLE", x: 100, y: 100 },
          { type: "RECTANGLE", x: 400, y: 200 },
        ],
      };
      applySmartDefaults(spec);
      // Caller asked for free positioning — respect it.
      expect(spec.layout?.layoutMode).toBeUndefined();
    });

    it("respects an existing HORIZONTAL layoutMode and only fills missing defaults", () => {
      const spec: any = {
        type: "FRAME",
        name: "Toolbar",
        layout: { layoutMode: "HORIZONTAL" },
        children: [
          { type: "FRAME", name: "Btn 1" },
          { type: "FRAME", name: "Btn 2" },
          { type: "FRAME", name: "Btn 3" },
        ],
      };
      applySmartDefaults(spec);
      expect(spec.layout.layoutMode).toBe("HORIZONTAL");
      expect(spec.layout.paddingTop).toBe(16);
      expect(spec.layout.itemSpacing).toBe(12);
    });

    it("infers HORIZONTAL when caller already placed children along the x-axis", () => {
      const spec: any = {
        type: "FRAME",
        name: "Row",
        children: [
          { type: "RECTANGLE", x: 0, y: 0 },
          { type: "RECTANGLE", x: 200, y: 0 },
          { type: "RECTANGLE", x: 400, y: 0 },
        ],
      };
      applySmartDefaults(spec);
      expect(spec.layout.layoutMode).toBe("HORIZONTAL");
    });

    it("uses AUTO sizing on axes where no width/height is given", () => {
      const spec: any = {
        type: "FRAME",
        name: "Card",
        children: [{ type: "TEXT", text: "Hi" }, { type: "TEXT", text: "Bye" }],
      };
      applySmartDefaults(spec);
      expect(spec.layout.layoutMode).toBe("VERTICAL");
      // No explicit width or height → both axes HUG content.
      expect(spec.layout.primaryAxisSizingMode).toBe("AUTO");
      expect(spec.layout.counterAxisSizingMode).toBe("AUTO");
    });

    it("forces auto-layout on a deeply nested screen where the AI only set layoutMode on the root", () => {
      // Realistic AI-generated spec: root has layoutMode but inner sections
      // (rows, cards) do not. Without the fix, those inner sections collapse.
      const spec: any = {
        type: "FRAME",
        name: "Dashboard",
        width: 1440,
        height: 900,
        layout: { layoutMode: "VERTICAL" },
        children: [
          {
            type: "FRAME",
            name: "Topbar",
            children: [
              { type: "TEXT", text: "Logo" },
              { type: "TEXT", text: "Menu" },
              { type: "TEXT", text: "Avatar" },
            ],
          },
          {
            type: "FRAME",
            name: "Body",
            children: [
              {
                type: "FRAME",
                name: "Sidebar",
                children: [
                  { type: "TEXT", text: "Home" },
                  { type: "TEXT", text: "Settings" },
                ],
              },
              {
                type: "FRAME",
                name: "Content",
                children: [
                  { type: "FRAME", name: "Card A" },
                  { type: "FRAME", name: "Card B" },
                ],
              },
            ],
          },
        ],
      };
      applySmartDefaults(spec);
      const topbar = spec.children[0];
      const body = spec.children[1];
      const sidebar = body.children[0];
      const content = body.children[1];
      expect(topbar.layout?.layoutMode).toBeDefined();
      expect(body.layout?.layoutMode).toBeDefined();
      expect(sidebar.layout?.layoutMode).toBe("VERTICAL");
      expect(content.layout?.layoutMode).toBe("VERTICAL");
      // None of them should be NONE — that's the bug.
      expect(topbar.layout.layoutMode).not.toBe("NONE");
      expect(body.layout.layoutMode).not.toBe("NONE");
    });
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
