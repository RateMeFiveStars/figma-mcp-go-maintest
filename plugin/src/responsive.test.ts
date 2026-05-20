import { describe, it, expect } from "vitest";
import { buildResponsiveSpecs, BREAKPOINTS } from "./responsive";

describe("buildResponsiveSpecs", () => {
  it("returns one spec per breakpoint", () => {
    const result = buildResponsiveSpecs(
      { name: "Home", type: "FRAME" },
      ["mobile", "tablet", "desktop"],
    );
    expect(result).toHaveLength(3);
    expect(result.map((r) => r.breakpoint)).toEqual([
      "mobile",
      "tablet",
      "desktop",
    ]);
  });

  it("renames each spec with breakpoint label suffix", () => {
    const result = buildResponsiveSpecs(
      { name: "Home", type: "FRAME" },
      ["mobile", "desktop"],
    );
    expect(result[0].spec.name).toBe("Home · Mobile");
    expect(result[1].spec.name).toBe("Home · Desktop");
  });

  it("backfills width/height from breakpoint descriptor", () => {
    const result = buildResponsiveSpecs(
      { name: "Home", type: "FRAME" },
      ["mobile", "desktop"],
    );
    expect(result[0].spec.width).toBe(BREAKPOINTS.mobile.width);
    expect(result[0].spec.height).toBe(BREAKPOINTS.mobile.height);
    expect(result[1].spec.width).toBe(BREAKPOINTS.desktop.width);
  });

  it("preserves base spec width/height when explicitly set", () => {
    const result = buildResponsiveSpecs(
      { name: "Home", type: "FRAME", width: 320, height: 700 },
      ["mobile"],
    );
    expect(result[0].spec.width).toBe(320);
    expect(result[0].spec.height).toBe(700);
  });

  it("attaches a layout grid by default", () => {
    const result = buildResponsiveSpecs(
      { name: "Home", type: "FRAME" },
      ["desktop"],
    );
    const grids = result[0].spec.layoutGrids;
    expect(Array.isArray(grids)).toBe(true);
    expect(grids[0].pattern).toBe("COLUMNS");
    expect(grids[0].sectionSize).toBe(BREAKPOINTS.desktop.columns);
    expect(grids[0].gutterSize).toBe(BREAKPOINTS.desktop.gutter);
  });

  it("preserves explicit layoutGrids when caller already set them", () => {
    const customGrid = [
      { pattern: "GRID", sectionSize: 8, visible: true },
    ];
    const result = buildResponsiveSpecs(
      { name: "Home", type: "FRAME", layoutGrids: customGrid },
      ["mobile"],
    );
    expect(result[0].spec.layoutGrids).toEqual(customGrid);
  });

  it("applies per-breakpoint scalar overrides", () => {
    const result = buildResponsiveSpecs(
      {
        name: "Home",
        type: "FRAME",
        paddingLeft: 24,
        responsive: {
          mobile: { paddingLeft: 16 },
          desktop: { paddingLeft: 64 },
        },
      },
      ["mobile", "desktop"],
    );
    expect(result[0].spec.paddingLeft).toBe(16);
    expect(result[1].spec.paddingLeft).toBe(64);
  });

  it("does NOT leak the `responsive` key into produced specs", () => {
    const result = buildResponsiveSpecs(
      {
        name: "Home",
        type: "FRAME",
        responsive: { mobile: { paddingLeft: 16 } },
      },
      ["mobile"],
    );
    expect(result[0].spec.responsive).toBeUndefined();
  });

  it("REPLACES (not merges) children arrays in overrides", () => {
    const baseChildren = [{ type: "TEXT", name: "Hero" }];
    const mobileChildren = [{ type: "TEXT", name: "MobileHero" }];
    const result = buildResponsiveSpecs(
      {
        name: "Home",
        type: "FRAME",
        children: baseChildren,
        responsive: {
          mobile: { children: mobileChildren },
        },
      },
      ["mobile", "desktop"],
    );
    expect(result[0].spec.children).toEqual(mobileChildren);
    expect(result[1].spec.children).toEqual(baseChildren);
  });

  it("does not mutate the input baseSpec", () => {
    const base = {
      name: "Home",
      type: "FRAME",
      paddingLeft: 24,
      responsive: { mobile: { paddingLeft: 16 } },
    };
    buildResponsiveSpecs(base, ["mobile"]);
    expect(base.name).toBe("Home");
    expect(base.paddingLeft).toBe(24);
    expect(base.responsive).toEqual({ mobile: { paddingLeft: 16 } });
  });

  it("throws when breakpoints array is empty", () => {
    expect(() =>
      buildResponsiveSpecs({ name: "Home", type: "FRAME" }, []),
    ).toThrow();
  });

  it("throws on unknown breakpoint", () => {
    expect(() =>
      buildResponsiveSpecs(
        { name: "Home", type: "FRAME" },
        ["watch" as any],
      ),
    ).toThrow();
  });

  it("throws when baseSpec is not an object", () => {
    expect(() => buildResponsiveSpecs(null as any, ["mobile"])).toThrow();
    expect(() => buildResponsiveSpecs([] as any, ["mobile"])).toThrow();
  });

  it("uses 'Screen' as default name if base has none", () => {
    const result = buildResponsiveSpecs({ type: "FRAME" }, ["mobile"]);
    expect(result[0].spec.name).toBe("Screen · Mobile");
  });

  it("recursively merges plain-object override values", () => {
    const result = buildResponsiveSpecs(
      {
        name: "Home",
        type: "FRAME",
        smartDefaults: { font: "Inter", padding: 16 },
        responsive: {
          mobile: { smartDefaults: { padding: 8 } },
        },
      },
      ["mobile"],
    );
    expect(result[0].spec.smartDefaults).toEqual({
      font: "Inter",
      padding: 8,
    });
  });

  it("exports descriptor map with mobile/tablet/desktop", () => {
    expect(Object.keys(BREAKPOINTS).sort()).toEqual([
      "desktop",
      "mobile",
      "tablet",
    ]);
    expect(BREAKPOINTS.mobile.columns).toBe(4);
    expect(BREAKPOINTS.tablet.columns).toBe(8);
    expect(BREAKPOINTS.desktop.columns).toBe(12);
  });
});
