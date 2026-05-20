import { describe, it, expect } from "vitest";
import {
  relativeLuminance,
  contrastRatio,
  isLargeText,
  requiredContrast,
  meetsContrast,
  isInteractiveName,
  isGenericImageName,
  headingLevelFromStyleName,
  summariseFindings,
  meetsTouchTarget,
  headingSkipGap,
  type A11yFinding,
} from "./a11y-helpers";

const rgb = (r: number, g: number, b: number) => ({ r, g, b });
const WHITE = rgb(1, 1, 1);
const BLACK = rgb(0, 0, 0);

describe("relativeLuminance / contrastRatio", () => {
  it("white = 1, black = 0", () => {
    expect(relativeLuminance(WHITE)).toBeCloseTo(1, 4);
    expect(relativeLuminance(BLACK)).toBeCloseTo(0, 4);
  });

  it("returns 21 for black vs white", () => {
    expect(contrastRatio(BLACK, WHITE)).toBeCloseTo(21, 1);
  });

  it("is symmetric", () => {
    const blue = rgb(0x25 / 255, 0x63 / 255, 0xeb / 255);
    expect(contrastRatio(blue, WHITE)).toBeCloseTo(contrastRatio(WHITE, blue), 4);
  });

  it("yields close to 1 for identical colors", () => {
    expect(contrastRatio(WHITE, WHITE)).toBeCloseTo(1, 4);
  });
});

describe("isLargeText", () => {
  it("treats >= 18pt as large", () => {
    expect(isLargeText(18, 400)).toBe(true);
    expect(isLargeText(24, 400)).toBe(true);
  });

  it("treats >= 14pt bold (>=700) as large", () => {
    expect(isLargeText(14, 700)).toBe(true);
    expect(isLargeText(16, 800)).toBe(true);
  });

  it("rejects 14pt semibold (600) — strict WCAG", () => {
    expect(isLargeText(14, 600)).toBe(false);
  });

  it("rejects normal body text", () => {
    expect(isLargeText(13, 400)).toBe(false);
    expect(isLargeText(12, 700)).toBe(false);
  });
});

describe("requiredContrast / meetsContrast", () => {
  it("AA: 4.5 normal, 3.0 large", () => {
    expect(requiredContrast("AA", false)).toBe(4.5);
    expect(requiredContrast("AA", true)).toBe(3.0);
  });

  it("AAA: 7.0 normal, 4.5 large", () => {
    expect(requiredContrast("AAA", false)).toBe(7.0);
    expect(requiredContrast("AAA", true)).toBe(4.5);
  });

  it("uses an epsilon so exact thresholds pass", () => {
    expect(meetsContrast(4.5, "AA", false)).toBe(true);
    expect(meetsContrast(4.499, "AA", false)).toBe(true); // within epsilon
    expect(meetsContrast(4.45, "AA", false)).toBe(false);
  });
});

describe("isInteractiveName", () => {
  it("matches common control names", () => {
    for (const name of [
      "Primary Button",
      "btn-cta",
      "Login link",
      "Email Input",
      "Toggle",
      "menu-item",
      "Tab/Active",
    ]) {
      expect(isInteractiveName(name)).toBe(true);
    }
  });

  it("ignores unrelated names", () => {
    for (const name of ["Card", "Background", "Avatar", "Hero/Title"]) {
      expect(isInteractiveName(name)).toBe(false);
    }
  });

  it("handles empty / nullish inputs", () => {
    expect(isInteractiveName("")).toBe(false);
    // @ts-expect-error - undefined intentionally to confirm no throw
    expect(isInteractiveName(undefined)).toBe(false);
  });
});

describe("isGenericImageName", () => {
  it("flags blank / generic names", () => {
    for (const n of ["", "  ", "Image", "image 12", "Rectangle 1", "Photo"]) {
      expect(isGenericImageName(n)).toBe(true);
    }
  });

  it("passes meaningful names", () => {
    for (const n of ["Profile photo", "Hero illustration", "Logo / Acme"]) {
      expect(isGenericImageName(n)).toBe(false);
    }
  });
});

describe("headingLevelFromStyleName", () => {
  it("extracts H1..H6 from various style-name shapes", () => {
    expect(headingLevelFromStyleName("Heading/H1")).toBe(1);
    expect(headingLevelFromStyleName("Brand/Heading/H2")).toBe(2);
    expect(headingLevelFromStyleName("Devin/Heading H3")).toBe(3);
    expect(headingLevelFromStyleName("h4")).toBe(4);
  });

  it("returns 0 for non-heading styles", () => {
    expect(headingLevelFromStyleName("Body/Regular")).toBe(0);
    expect(headingLevelFromStyleName("Caption")).toBe(0);
    expect(headingLevelFromStyleName(undefined)).toBe(0);
    expect(headingLevelFromStyleName(null)).toBe(0);
    expect(headingLevelFromStyleName("")).toBe(0);
  });

  it("does not match levels outside 1..6", () => {
    expect(headingLevelFromStyleName("h7")).toBe(0);
    expect(headingLevelFromStyleName("h0")).toBe(0);
  });
});

describe("meetsTouchTarget", () => {
  it("AA threshold = 24x24", () => {
    expect(meetsTouchTarget(24, 24, "AA")).toBe(true);
    expect(meetsTouchTarget(23, 24, "AA")).toBe(false);
    expect(meetsTouchTarget(24, 23, "AA")).toBe(false);
  });

  it("AAA threshold = 44x44", () => {
    expect(meetsTouchTarget(44, 44, "AAA")).toBe(true);
    expect(meetsTouchTarget(40, 44, "AAA")).toBe(false);
  });
});

describe("headingSkipGap", () => {
  it("returns 0 for valid sequence H1 -> H2", () => {
    expect(headingSkipGap(1, 2)).toBe(0);
  });

  it("returns 0 when nesting heading at same level", () => {
    expect(headingSkipGap(2, 2)).toBe(0);
  });

  it("flags H1 -> H3 as gap of 1", () => {
    expect(headingSkipGap(1, 3)).toBe(1);
  });

  it("flags first heading not being H1", () => {
    expect(headingSkipGap(0, 3)).toBe(2);
    expect(headingSkipGap(0, 1)).toBe(0);
  });

  it("returns 0 for invalid current level", () => {
    expect(headingSkipGap(2, 0)).toBe(0);
  });
});

describe("summariseFindings", () => {
  const findings: A11yFinding[] = [
    {
      code: "A11Y_CONTRAST_TEXT",
      level: "AA",
      severity: "error",
      nodeId: "1:2",
      nodeName: "Body",
      message: "low contrast",
    },
    {
      code: "A11Y_CONTRAST_TEXT",
      level: "AA",
      severity: "error",
      nodeId: "1:3",
      nodeName: "Caption",
      message: "low contrast",
    },
    {
      code: "A11Y_TOUCH_TARGET_SMALL",
      level: "AA",
      severity: "warning",
      nodeId: "1:4",
      nodeName: "Icon",
      message: "20x20",
    },
  ];

  it("totals + counts by severity and code", () => {
    const s = summariseFindings(findings, ["A11Y_TEXT_TOO_SMALL"]);
    expect(s.total).toBe(3);
    expect(s.bySeverity).toEqual({ error: 2, warning: 1, info: 0 });
    expect(s.byCode).toEqual({
      A11Y_CONTRAST_TEXT: 2,
      A11Y_TOUCH_TARGET_SMALL: 1,
    });
    expect(s.passes).toEqual(["A11Y_TEXT_TOO_SMALL"]);
  });

  it("handles empty findings", () => {
    const s = summariseFindings([]);
    expect(s.total).toBe(0);
    expect(s.bySeverity).toEqual({ error: 0, warning: 0, info: 0 });
    expect(s.byCode).toEqual({});
    expect(s.passes).toEqual([]);
  });
});
