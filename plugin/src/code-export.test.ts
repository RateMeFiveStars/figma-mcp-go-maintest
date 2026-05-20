import { describe, it, expect } from "vitest";
import {
  rgbToHex,
  pascalCase,
  styleObjectToCSS,
  styleEntryToTailwind,
  styleObjectToTailwind,
  figmaNodeToCodeNode,
  emitHTML,
  emitReact,
  emitVue,
  emitSwiftUI,
  type CodeNode,
} from "./code-export";

// Build a minimal Figma-shaped object for the walker.
const text = (props: Partial<any>) => ({
  type: "TEXT",
  id: "1:1",
  name: "Body",
  visible: true,
  characters: "Hello",
  fontSize: 14,
  fontName: { family: "Inter", style: "Regular" },
  fills: [{ type: "SOLID", color: { r: 0, g: 0, b: 0 }, visible: true }],
  ...props,
});

const frame = (children: any[], props: Partial<any> = {}) => ({
  type: "FRAME",
  id: "1:2",
  name: "Card",
  visible: true,
  layoutMode: "VERTICAL",
  itemSpacing: 12,
  paddingTop: 16,
  paddingRight: 16,
  paddingBottom: 16,
  paddingLeft: 16,
  fills: [{ type: "SOLID", color: { r: 1, g: 1, b: 1 } }],
  cornerRadius: 8,
  children,
  ...props,
});

describe("rgbToHex", () => {
  it("rounds + clamps + uppercases", () => {
    expect(rgbToHex(0, 0, 0)).toBe("#000000");
    expect(rgbToHex(1, 1, 1)).toBe("#FFFFFF");
    expect(rgbToHex(2, -1, 0.5)).toBe("#FF0080");
  });

  it("converts a brand blue accurately", () => {
    expect(rgbToHex(0x25 / 255, 0x63 / 255, 0xeb / 255)).toBe("#2563EB");
  });
});

describe("pascalCase", () => {
  it("handles spaces / dashes / slashes / underscores", () => {
    expect(pascalCase("login screen")).toBe("LoginScreen");
    expect(pascalCase("brand/card-primary")).toBe("BrandCardPrimary");
    expect(pascalCase("hero_section")).toBe("HeroSection");
  });

  it("falls back to 'Component' for blank input", () => {
    expect(pascalCase("")).toBe("Component");
    expect(pascalCase("   ")).toBe("Component");
  });
});

describe("styleObjectToCSS", () => {
  it("converts camelCase to kebab-case and adds px to numbers", () => {
    expect(
      styleObjectToCSS({
        backgroundColor: "#FFF",
        paddingTop: 16,
        fontFamily: "Inter",
      }),
    ).toBe("background-color: #FFF; padding-top: 16px; font-family: Inter");
  });
});

describe("styleEntryToTailwind", () => {
  it("maps the common color / spacing / typography props", () => {
    expect(styleEntryToTailwind("backgroundColor", "#2563EB")).toBe("bg-[#2563EB]");
    expect(styleEntryToTailwind("padding", 16)).toBe("p-[16px]");
    expect(styleEntryToTailwind("gap", 12)).toBe("gap-[12px]");
    expect(styleEntryToTailwind("borderRadius", 8)).toBe("rounded-[8px]");
    expect(styleEntryToTailwind("fontSize", 14)).toBe("text-[14px]");
    expect(styleEntryToTailwind("fontWeight", 700)).toBe("font-[700]");
  });

  it("escapes spaces in family / shadow strings", () => {
    expect(styleEntryToTailwind("fontFamily", "JetBrains Mono")).toBe(
      "font-[JetBrains_Mono]",
    );
  });

  it("translates flex modes", () => {
    expect(styleEntryToTailwind("display", "flex")).toBe("flex");
    expect(styleEntryToTailwind("flexDirection", "column")).toBe("flex-col");
    expect(styleEntryToTailwind("flexDirection", "row")).toBe("flex-row");
    expect(styleEntryToTailwind("alignItems", "center")).toBe("items-center");
    expect(styleEntryToTailwind("justifyContent", "space-between")).toBe(
      "justify-between",
    );
  });

  it("returns '' for unmapped props instead of throwing", () => {
    expect(styleEntryToTailwind("zIndex", 5)).toBe("");
  });
});

describe("styleObjectToTailwind", () => {
  it("returns a list of classes, drops empty strings", () => {
    const classes = styleObjectToTailwind({
      backgroundColor: "#FFF",
      padding: 16,
      display: "flex",
      flexDirection: "row",
      zIndex: 5, // unmapped — must not pollute output
    });
    expect(classes).toEqual(["bg-[#FFF]", "p-[16px]", "flex", "flex-row"]);
  });
});

describe("figmaNodeToCodeNode", () => {
  it("turns a text node into a <p> with text content", () => {
    const ir = figmaNodeToCodeNode(text({}));
    expect(ir.tag).toBe("p");
    expect(ir.text).toBe("Hello");
    expect(ir.style?.fontSize).toBe(14);
    // Text fills become color, not backgroundColor.
    expect(ir.style?.color).toBe("#000000");
    expect(ir.style?.backgroundColor).toBeUndefined();
  });

  it("turns a vertical auto-layout frame into a flex column div with padding + gap", () => {
    const ir = figmaNodeToCodeNode(frame([text({})]));
    expect(ir.tag).toBe("div");
    expect(ir.style?.display).toBe("flex");
    expect(ir.style?.flexDirection).toBe("column");
    expect(ir.style?.gap).toBe(12);
    expect(ir.style?.paddingTop).toBe(16);
    expect(ir.style?.backgroundColor).toBe("#FFFFFF");
    expect(ir.style?.borderRadius).toBe(8);
    expect(ir.children).toHaveLength(1);
    expect(ir.children?.[0].tag).toBe("p");
  });

  it("picks semantic HTML tags from layer names", () => {
    expect(figmaNodeToCodeNode({ type: "FRAME", name: "Primary Button", children: [] }).tag).toBe("button");
    expect(figmaNodeToCodeNode({ type: "FRAME", name: "Login Link", children: [] }).tag).toBe("a");
    expect(figmaNodeToCodeNode({ type: "FRAME", name: "Email Input", children: [] }).tag).toBe("input");
    expect(figmaNodeToCodeNode({ type: "FRAME", name: "Top Nav", children: [] }).tag).toBe("nav");
    expect(figmaNodeToCodeNode({ type: "FRAME", name: "header", children: [] }).tag).toBe("header");
  });

  it("skips invisible children", () => {
    const ir = figmaNodeToCodeNode(
      frame([text({ visible: false }), text({ id: "1:2" })]),
    );
    expect(ir.children).toHaveLength(1);
  });

  it("treats image fills as <img> with placeholder src", () => {
    const ir = figmaNodeToCodeNode({
      type: "RECTANGLE",
      id: "1:7",
      name: "Hero Image",
      width: 400,
      height: 200,
      fills: [{ type: "IMAGE" }],
    });
    expect(ir.tag).toBe("img");
    expect(ir.attrs?.src).toContain("400x200");
    expect(ir.attrs?.alt).toBe("Hero Image");
  });

  it("emits text-related properties (weight, lineHeight px / percent, letterSpacing, align)", () => {
    const ir = figmaNodeToCodeNode(
      text({
        fontName: { family: "Inter", style: "Bold" },
        fontSize: 18,
        lineHeight: { unit: "PIXELS", value: 24 },
        letterSpacing: { unit: "PIXELS", value: 0.5 },
        textAlignHorizontal: "CENTER",
      }),
    );
    expect(ir.style?.fontWeight).toBe(700);
    expect(ir.style?.lineHeight).toBe(24);
    expect(ir.style?.letterSpacing).toBe(0.5);
    expect(ir.style?.textAlign).toBe("center");

    const irPct = figmaNodeToCodeNode(
      text({ lineHeight: { unit: "PERCENT", value: 150 } }),
    );
    // Percent line-heights become a unitless ratio string.
    expect(irPct.style?.lineHeight).toBe("1.5");
  });
});

describe("emitHTML", () => {
  const ir: CodeNode = {
    tag: "div",
    style: { display: "flex", padding: 16 },
    children: [
      { tag: "p", text: "Hi", style: { fontSize: 14, color: "#000000" } },
    ],
  };

  it("emits tailwind classes by default", () => {
    const out = emitHTML(ir, "tailwind");
    expect(out).toContain('class="flex p-[16px]"');
    expect(out).toContain('class="text-[14px] text-[#000000]"');
    expect(out).toContain(">Hi<");
  });

  it("emits inline styles when styling=inline", () => {
    const out = emitHTML(ir, "inline");
    expect(out).toContain('style="display: flex; padding: 16px"');
  });

  it("escapes HTML special chars in text", () => {
    const dangerous: CodeNode = { tag: "p", text: "<script>alert(1)</script>" };
    const out = emitHTML(dangerous, "tailwind");
    expect(out).toContain("&lt;script&gt;");
    expect(out).not.toContain("<script>alert");
  });

  it("self-closes <img> and <input>", () => {
    expect(emitHTML({ tag: "img", attrs: { src: "x", alt: "" } })).toContain("<img");
    expect(emitHTML({ tag: "img", attrs: { src: "x", alt: "" } })).toContain("/>");
  });
});

describe("emitReact", () => {
  const ir: CodeNode = {
    tag: "div",
    style: { display: "flex", flexDirection: "column", gap: 8 },
    children: [{ tag: "p", text: "Hello", style: { fontSize: 14 } }],
  };

  it("emits a React component with className when styling=tailwind", () => {
    const out = emitReact(ir, "Hello", "tailwind");
    expect(out).toContain("export const Hello = () => (");
    expect(out).toContain('className="flex flex-col gap-[8px]"');
    expect(out).toContain('className="text-[14px]"');
    expect(out).toContain(">Hello<");
  });

  it("emits a style={{...}} object when styling=inline", () => {
    const out = emitReact(ir, "Hello", "inline");
    expect(out).toMatch(/style=\{\{[^}]*display: "flex"[^}]*\}\}/);
  });
});

describe("emitVue", () => {
  it("emits a Vue 3 SFC with template + script setup", () => {
    const ir: CodeNode = { tag: "div", children: [{ tag: "p", text: "Hi" }] };
    const out = emitVue(ir, "MyCard", "css");
    expect(out).toContain("<script setup lang=\"ts\">");
    expect(out).toContain("// MyCard");
    expect(out).toContain("<template>");
    expect(out).toContain("<p>Hi</p>");
  });
});

describe("emitSwiftUI", () => {
  it("emits a SwiftUI struct with VStack + Text", () => {
    const ir: CodeNode = {
      tag: "div",
      style: { display: "flex", flexDirection: "column", gap: 8, padding: 16 },
      children: [
        { tag: "p", text: "Hello", style: { fontSize: 14, color: "#000000" } },
      ],
    };
    const out = emitSwiftUI(ir, "HelloView");
    expect(out).toContain("import SwiftUI");
    expect(out).toContain("struct HelloView: View");
    expect(out).toContain("VStack(spacing: 8)");
    expect(out).toContain('Text("Hello")');
    expect(out).toContain(".padding(16)");
    expect(out).toContain(".font(.system(size: 14))");
  });

  it("uses HStack when flexDirection is row (or default)", () => {
    const ir: CodeNode = {
      tag: "div",
      children: [{ tag: "p", text: "A" }],
    };
    const out = emitSwiftUI(ir, "V");
    expect(out).toContain("HStack");
  });
});
