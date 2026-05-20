import { describe, it, expect } from "vitest";
import {
  applyStylePreset,
  adjustDensity,
  extractPattern,
  STYLE_PRESETS,
  DENSITY_FACTORS,
} from "./iteration-tools";

const frame = (overrides: Partial<any> = {}): any => ({
  type: "FRAME",
  name: "F",
  cornerRadius: 4,
  strokes: [],
  strokeWeight: 0,
  effects: [],
  paddingTop: 16,
  paddingBottom: 16,
  paddingLeft: 16,
  paddingRight: 16,
  itemSpacing: 8,
  fills: [{ type: "SOLID", color: { r: 1, g: 1, b: 1 } }],
  children: [],
  ...overrides,
});

const text = (overrides: Partial<any> = {}): any => ({
  type: "TEXT",
  name: "T",
  characters: "Hello",
  fontSize: 14,
  fontName: { family: "Inter", style: "Regular" },
  fills: [{ type: "SOLID", color: { r: 0, g: 0, b: 0 } }],
  ...overrides,
});

describe("applyStylePreset — modern", () => {
  it("sets cornerRadius 12 and adds light stroke + soft shadow", () => {
    const f = frame();
    const r = applyStylePreset(f, "modern");
    expect(f.cornerRadius).toBe(12);
    expect(f.strokes).toHaveLength(1);
    expect(f.strokeWeight).toBe(1);
    expect(f.effects).toHaveLength(1);
    expect(f.effects[0].type).toBe("DROP_SHADOW");
    expect(r.touched).toBeGreaterThanOrEqual(1);
    expect(r.preset).toBe("modern");
  });

  it("walks children", () => {
    const inner = frame({ name: "Inner" });
    const outer = frame({ name: "Outer", children: [inner] });
    applyStylePreset(outer, "modern");
    expect(inner.cornerRadius).toBe(12);
  });
});

describe("applyStylePreset — minimal", () => {
  it("zeros cornerRadius, drops shadow, expands paddings 1.25x", () => {
    const f = frame({ paddingTop: 16, itemSpacing: 8 });
    applyStylePreset(f, "minimal");
    expect(f.cornerRadius).toBe(0);
    expect(f.effects).toHaveLength(0);
    expect(f.paddingTop).toBe(20);
    expect(f.itemSpacing).toBe(10);
  });

  it("biases bold text back to Regular", () => {
    const t = text({ fontName: { family: "Inter", style: "Bold" } });
    applyStylePreset(t, "minimal");
    expect(t.fontName.style).toBe("Regular");
  });
});

describe("applyStylePreset — playful", () => {
  it("sets 20px radius and orange shadow", () => {
    const f = frame();
    applyStylePreset(f, "playful");
    expect(f.cornerRadius).toBe(20);
    expect(f.effects).toHaveLength(1);
    expect(f.effects[0].color.a).toBeGreaterThan(0);
  });

  it("biases regular text to Bold", () => {
    const t = text();
    applyStylePreset(t, "playful");
    expect(t.fontName.style).toBe("Bold");
  });
});

describe("applyStylePreset — brutalist", () => {
  it("hard 3px black stroke, no radius, no shadow", () => {
    const f = frame();
    applyStylePreset(f, "brutalist");
    expect(f.cornerRadius).toBe(0);
    expect(f.strokes).toHaveLength(1);
    expect(f.strokeWeight).toBe(3);
    expect(f.effects).toHaveLength(0);
  });
});

describe("applyStylePreset — unknown", () => {
  it("throws on unknown preset", () => {
    expect(() => applyStylePreset(frame(), "wat" as any)).toThrow();
  });
});

describe("adjustDensity", () => {
  it("compact halves paddings", () => {
    const f = frame({ paddingTop: 16, paddingBottom: 24, itemSpacing: 8 });
    const r = adjustDensity(f, "compact");
    expect(f.paddingTop).toBe(8);
    expect(f.paddingBottom).toBe(12);
    expect(f.itemSpacing).toBe(4);
    expect(r.multiplier).toBe(0.5);
    expect(r.touched).toBe(1);
  });

  it("spacious multiplies paddings by 1.5", () => {
    const f = frame({ paddingTop: 16, itemSpacing: 8 });
    adjustDensity(f, "spacious");
    expect(f.paddingTop).toBe(24);
    expect(f.itemSpacing).toBe(12);
  });

  it("default is a no-op (touched=0)", () => {
    const f = frame();
    const r = adjustDensity(f, "default");
    expect(r.touched).toBe(0);
    expect(f.paddingTop).toBe(16);
  });

  it("walks children", () => {
    const inner = frame({ paddingTop: 16 });
    const outer = frame({ paddingTop: 16, children: [inner] });
    adjustDensity(outer, "compact");
    expect(inner.paddingTop).toBe(8);
    expect(outer.paddingTop).toBe(8);
  });

  it("ignores fields that are 0 or undefined", () => {
    const f = frame({ paddingTop: 0, paddingBottom: 16, itemSpacing: 0 });
    adjustDensity(f, "compact");
    expect(f.paddingTop).toBe(0);
    expect(f.paddingBottom).toBe(8);
  });

  it("throws on unknown level", () => {
    expect(() => adjustDensity(frame(), "huge" as any)).toThrow();
  });
});

describe("extractPattern", () => {
  it("captures type + name + sizing + paddings", () => {
    const f = frame({
      name: "Card",
      width: 320,
      height: 200,
      layoutMode: "VERTICAL",
      cornerRadius: 8,
      paddingTop: 16,
      paddingLeft: 16,
    });
    const spec = extractPattern(f);
    expect(spec.type).toBe("FRAME");
    expect(spec.name).toBe("Card");
    expect(spec.width).toBe(320);
    expect(spec.layoutMode).toBe("VERTICAL");
    expect(spec.cornerRadius).toBe(8);
    expect(spec.paddingTop).toBe(16);
  });

  it("clones fills + strokes (no shared reference)", () => {
    const f = frame({
      fills: [{ type: "SOLID", color: { r: 0.5, g: 0.5, b: 0.5 } }],
      strokes: [{ type: "SOLID", color: { r: 0, g: 0, b: 0 } }],
      strokeWeight: 1,
    });
    const spec = extractPattern(f);
    expect(spec.fills).toBeDefined();
    expect(spec.strokes).toBeDefined();
    expect(spec.strokeWeight).toBe(1);
    // mutate source; spec should be unaffected
    f.fills[0].color.r = 0.99;
    expect((spec.fills as any[])[0].color.r).toBe(0.5);
  });

  it("captures effects with shallow clone", () => {
    const f = frame({
      effects: [
        { type: "DROP_SHADOW", radius: 8, offset: { x: 0, y: 2 } },
      ],
    });
    const spec = extractPattern(f);
    expect(spec.effects).toHaveLength(1);
    expect((spec.effects as any[])[0].type).toBe("DROP_SHADOW");
  });

  it("captures TEXT nodes with content + font", () => {
    const t = text({ characters: "Title", fontSize: 24 });
    const spec = extractPattern(t);
    expect(spec.type).toBe("TEXT");
    expect(spec.text).toBe("Title");
    expect(spec.fontSize).toBe(24);
    expect(spec.fontName?.family).toBe("Inter");
  });

  it("recursively captures children", () => {
    const inner = text({ characters: "Inner" });
    const outer = frame({ children: [inner] });
    const spec = extractPattern(outer);
    expect(spec.children).toHaveLength(1);
    expect(spec.children?.[0].text).toBe("Inner");
  });

  it("throws on non-object root", () => {
    expect(() => extractPattern(null as any)).toThrow();
    expect(() => extractPattern(42 as any)).toThrow();
  });

  it("omits empty fills/strokes/effects from output", () => {
    const f = frame({ fills: [], strokes: [], effects: [] });
    const spec = extractPattern(f);
    expect(spec.fills).toBeUndefined();
    expect(spec.strokes).toBeUndefined();
    expect(spec.effects).toBeUndefined();
  });
});

describe("preset / density constants", () => {
  it("exports all 4 presets", () => {
    expect(Object.keys(STYLE_PRESETS).sort()).toEqual([
      "brutalist",
      "minimal",
      "modern",
      "playful",
    ]);
  });

  it("exports all 3 density levels", () => {
    expect(Object.keys(DENSITY_FACTORS).sort()).toEqual([
      "compact",
      "default",
      "spacious",
    ]);
    expect(DENSITY_FACTORS.default).toBe(1);
  });
});
