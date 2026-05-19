import { describe, it, expect } from "vitest";
import { expandTemplate, TEMPLATE_NAMES, TEMPLATES } from "./templates";

const walk = (spec: any, fn: (node: any) => void) => {
  fn(spec);
  if (Array.isArray(spec.children)) {
    for (const c of spec.children) walk(c, fn);
  }
};

describe("expandTemplate", () => {
  it("registers all 8 expected templates", () => {
    expect(TEMPLATE_NAMES).toEqual(
      [
        "button",
        "card",
        "feature-grid",
        "form-field",
        "hero-section",
        "list-item",
        "modal-dialog",
        "nav-bar",
      ].sort(),
    );
  });

  it("throws on unknown template name", () => {
    expect(() => expandTemplate("nope")).toThrow(/Unknown template/);
  });

  it("button: applies size + variant props", () => {
    const { spec } = expandTemplate("button", { label: "Save", variant: "primary", size: "lg" });
    expect(spec.type).toBe("FRAME");
    expect(spec.fillColor).toBe("#2563EB");
    expect(spec.layout.paddingTop).toBe(12);
    const textNode = spec.children[0];
    expect(textNode.text).toBe("Save");
    expect(textNode.fontSize).toBe(16);
  });

  it("button: ghost variant has no fill but coloured label", () => {
    const { spec } = expandTemplate("button", { label: "More", variant: "ghost" });
    expect(spec.fillColor).toBeUndefined();
    expect(spec.children[0].fillColor).toBe("#2563EB");
  });

  it("card: includes title, body, and optional CTA", () => {
    const noCta = expandTemplate("card", { title: "A", body: "B" }).spec;
    expect(noCta.children.length).toBe(2);
    const withCta = expandTemplate("card", { title: "A", body: "B", cta: "Go" }).spec;
    expect(withCta.children.length).toBe(3);
    const cta = withCta.children[2];
    expect(cta.children[0].text).toBe("Go");
  });

  it("nav-bar: renders one TEXT per items array entry", () => {
    const items = ["A", "B", "C", "D", "E"];
    const { spec } = expandTemplate("nav-bar", { items });
    // children: [brand TEXT, navGroup FRAME, cta FRAME]
    expect(spec.children.length).toBe(3);
    const navGroup = spec.children[1];
    expect(navGroup.children.length).toBe(5);
    expect(navGroup.children.map((c: any) => c.text)).toEqual(items);
  });

  it("form-field: required adds * to label and helper text adds 3rd child", () => {
    const a = expandTemplate("form-field", { label: "Email", required: true }).spec;
    expect(a.children[0].text).toBe("Email *");
    expect(a.children.length).toBe(2);
    const b = expandTemplate("form-field", { label: "Email", helper: "We never share." }).spec;
    expect(b.children.length).toBe(3);
    expect(b.children[2].text).toBe("We never share.");
  });

  it("list-item: trailing switches primaryAxisAlignItems to SPACE_BETWEEN", () => {
    const a = expandTemplate("list-item", { title: "x" }).spec;
    expect(a.layout.primaryAxisAlignItems).toBe("MIN");
    const b = expandTemplate("list-item", { title: "x", trailing: ">" }).spec;
    expect(b.layout.primaryAxisAlignItems).toBe("SPACE_BETWEEN");
    expect(b.children.length).toBe(2);
  });

  it("modal-dialog: actions row has secondary + primary buttons in that order", () => {
    const { spec } = expandTemplate("modal-dialog", {
      title: "Confirm",
      primaryCta: "Yes",
      secondaryCta: "No",
    });
    const actions = spec.children[2];
    expect(actions.children.length).toBe(2);
    expect(actions.children[0].children[0].text).toBe("No");
    expect(actions.children[1].children[0].text).toBe("Yes");
  });

  it("hero-section: eyebrow is optional", () => {
    const noEyebrow = expandTemplate("hero-section", { headline: "H" }).spec;
    expect(noEyebrow.children[0].text).toBe("H");
    const withEyebrow = expandTemplate("hero-section", { eyebrow: "NEW", headline: "H" }).spec;
    expect(withEyebrow.children[0].text).toBe("NEW");
    expect(withEyebrow.children[1].text).toBe("H");
  });

  it("feature-grid: splits features into rows by columns", () => {
    const features = Array.from({ length: 7 }, (_, i) => ({ title: `T${i + 1}` }));
    const { spec } = expandTemplate("feature-grid", { columns: 3, features });
    expect(spec.children.length).toBe(3); // 3 + 3 + 1
    expect(spec.children[0].children.length).toBe(3);
    expect(spec.children[2].children.length).toBe(1);
  });

  it("every template uses Inter as fontFamily on every TEXT child", () => {
    for (const name of TEMPLATE_NAMES) {
      const { spec } = TEMPLATES[name]({});
      walk(spec, (n) => {
        if (n && n.type === "TEXT") {
          expect(n.fontFamily, `${name}: TEXT child should set Inter`).toBe("Inter");
        }
      });
    }
  });

  it("every template lays out children with auto-layout", () => {
    // Skip pure single-text templates — all real templates here are containers.
    for (const name of TEMPLATE_NAMES) {
      const { spec } = TEMPLATES[name]({});
      if (spec.type === "FRAME" && Array.isArray(spec.children) && spec.children.length > 0) {
        expect(spec.layout, `${name}: root needs a layout`).toBeTruthy();
        expect(spec.layout.layoutMode, `${name}: needs a layoutMode`).toMatch(/^(HORIZONTAL|VERTICAL)$/);
      }
    }
  });
});
