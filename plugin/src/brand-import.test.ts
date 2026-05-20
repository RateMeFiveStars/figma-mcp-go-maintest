import { describe, it, expect } from "vitest";
import {
  parseHex,
  rgbToHex,
  rgbToHsl,
  hslToRgb,
  hexToHsl,
  hslToHex,
  deriveColorScale,
  relativeLuminance,
  onColor,
  buildBrandPaintSeeds,
  buildBrandTextSeeds,
} from "./brand-import";

describe("parseHex", () => {
  it("accepts #RRGGBB", () => {
    expect(parseHex("#2563EB")).toEqual({ r: 0x25, g: 0x63, b: 0xeb });
  });

  it("accepts RRGGBB without leading #", () => {
    expect(parseHex("2563eb")).toEqual({ r: 0x25, g: 0x63, b: 0xeb });
  });

  it("is case-insensitive", () => {
    expect(parseHex("#abcdef")).toEqual(parseHex("#ABCDEF"));
  });

  it("throws on invalid input", () => {
    expect(() => parseHex("not-a-color")).toThrow();
    expect(() => parseHex("#FFF")).toThrow();
    expect(() => parseHex("#12345Z")).toThrow();
  });
});

describe("rgbToHex / rgbToHsl / hslToRgb roundtrip", () => {
  it("hex -> hsl -> hex preserves brand colors", () => {
    for (const hex of ["#2563EB", "#10B981", "#DC2626", "#F59E0B"]) {
      const hsl = hexToHsl(hex);
      const back = hslToHex(hsl);
      expect(back).toBe(hex);
    }
  });

  it("handles pure greyscale (no hue)", () => {
    const hsl = rgbToHsl(128, 128, 128);
    expect(hsl.s).toBe(0);
    expect(hsl.l).toBeCloseTo(128 / 255, 2);
  });

  it("rgbToHex pads single-digit channels", () => {
    expect(rgbToHex(0, 5, 16)).toBe("#000510");
  });

  it("hslToRgb clamps out-of-range inputs", () => {
    const v = hslToRgb({ h: 999, s: 5, l: -1 });
    expect(v.r).toBeCloseTo(0, 1);
  });
});

describe("deriveColorScale", () => {
  it("returns 10 stops keyed 50..900", () => {
    const scale = deriveColorScale("#2563EB");
    expect(Object.keys(scale).sort()).toEqual(
      ["100", "200", "300", "400", "50", "500", "600", "700", "800", "900"].sort(),
    );
  });

  it("preserves the user's exact hex at 500", () => {
    const scale = deriveColorScale("#2563EB");
    expect(scale["500"]).toBe("#2563EB");
  });

  it("uppercases the 500 stop even when input is lowercase", () => {
    const scale = deriveColorScale("#2563eb");
    expect(scale["500"]).toBe("#2563EB");
  });

  it("ramps lightness monotonically from 50 -> 900", () => {
    const scale = deriveColorScale("#2563EB");
    const lightnesses = ["50", "100", "200", "300", "400", "500", "600", "700", "800", "900"].map(
      (k) => hexToHsl(scale[k]).l,
    );
    for (let i = 1; i < lightnesses.length; i++) {
      expect(lightnesses[i]).toBeLessThan(lightnesses[i - 1] + 0.001);
    }
  });

  it("keeps the base hue stable across stops", () => {
    const scale = deriveColorScale("#2563EB");
    const baseHue = hexToHsl("#2563EB").h;
    for (const k of ["100", "300", "500", "700", "900"]) {
      const h = hexToHsl(scale[k]).h;
      expect(Math.abs(h - baseHue)).toBeLessThan(2); // tiny rounding tolerance
    }
  });

  it("handles greyscale primary without crashing", () => {
    const scale = deriveColorScale("#888888");
    expect(scale["500"]).toBe("#888888");
    expect(scale["50"]).toBeTruthy();
    expect(scale["900"]).toBeTruthy();
  });
});

describe("relativeLuminance / onColor", () => {
  it("returns 1 for white and 0 for black", () => {
    expect(relativeLuminance("#FFFFFF")).toBeCloseTo(1, 3);
    expect(relativeLuminance("#000000")).toBeCloseTo(0, 3);
  });

  it("onColor picks white text against dark primaries", () => {
    expect(onColor("#2563EB")).toBe("#FFFFFF");
    expect(onColor("#111827")).toBe("#FFFFFF");
  });

  it("onColor picks black text against pale primaries", () => {
    expect(onColor("#FBBF24")).toBe("#000000");
    expect(onColor("#F3F4F6")).toBe("#000000");
  });
});

describe("buildBrandPaintSeeds", () => {
  it("emits 10-stop primary ramp + neutral ramp + on-primary", () => {
    const seeds = buildBrandPaintSeeds({ primary: "#2563EB" });
    const names = seeds.map((s) => s.name);
    for (const stop of ["50", "100", "200", "300", "400", "500", "600", "700", "800", "900"]) {
      expect(names).toContain(`Primary/${stop}`);
      expect(names).toContain(`Neutral/${stop}`);
    }
    expect(names).toContain("Primary/OnPrimary");
  });

  it("includes secondary 5-stop ramp only when provided", () => {
    const without = buildBrandPaintSeeds({ primary: "#2563EB" });
    const withSec = buildBrandPaintSeeds({ primary: "#2563EB", secondary: "#10B981" });
    expect(without.find((s) => s.name.startsWith("Secondary/"))).toBeUndefined();
    expect(withSec.filter((s) => s.name.startsWith("Secondary/"))).toHaveLength(5);
  });

  it("includes accent 3-stop ramp only when provided", () => {
    const seeds = buildBrandPaintSeeds({ primary: "#2563EB", accent: "#F59E0B" });
    const acc = seeds.filter((s) => s.name.startsWith("Accent/"));
    expect(acc).toHaveLength(3);
    expect(acc.map((s) => s.name).sort()).toEqual([
      "Accent/100",
      "Accent/500",
      "Accent/700",
    ]);
  });

  it("OnPrimary contrasts with the brand color", () => {
    const lightBrand = buildBrandPaintSeeds({ primary: "#FBBF24" });
    const darkBrand = buildBrandPaintSeeds({ primary: "#2563EB" });
    const lightOn = lightBrand.find((s) => s.name === "Primary/OnPrimary");
    const darkOn = darkBrand.find((s) => s.name === "Primary/OnPrimary");
    expect(lightOn?.hex).toBe("#000000");
    expect(darkOn?.hex).toBe("#FFFFFF");
  });
});

describe("buildBrandTextSeeds", () => {
  it("emits 10 named text seeds", () => {
    const seeds = buildBrandTextSeeds({ primary: "#2563EB" });
    expect(seeds).toHaveLength(10);
    expect(seeds.map((s) => s.name)).toContain("Display/Large");
    expect(seeds.map((s) => s.name)).toContain("Body/Regular");
    expect(seeds.map((s) => s.name)).toContain("Code/Mono");
  });

  it("uses Inter / JetBrains Mono by default", () => {
    const seeds = buildBrandTextSeeds({ primary: "#2563EB" });
    const body = seeds.find((s) => s.name === "Body/Regular");
    const mono = seeds.find((s) => s.name === "Code/Mono");
    expect(body?.fontFamily).toBe("Inter");
    expect(mono?.fontFamily).toBe("JetBrains Mono");
  });

  it("honours custom font families", () => {
    const seeds = buildBrandTextSeeds({
      primary: "#2563EB",
      fontFamily: "Roboto",
      fontFamilyMono: "Fira Code",
    });
    expect(seeds.find((s) => s.name === "Body/Regular")?.fontFamily).toBe("Roboto");
    expect(seeds.find((s) => s.name === "Code/Mono")?.fontFamily).toBe("Fira Code");
  });

  it("scales heading sizes monotonically", () => {
    const seeds = buildBrandTextSeeds({ primary: "#2563EB" });
    const order = ["Display/Large", "Display/Medium", "Heading/H1", "Heading/H2", "Heading/H3", "Heading/H4"];
    const sizes = order.map((n) => seeds.find((s) => s.name === n)!.fontSize);
    for (let i = 1; i < sizes.length; i++) {
      expect(sizes[i]).toBeLessThan(sizes[i - 1]);
    }
  });
});
