import { describe, it, expect } from "vitest";
import { expandTemplate, TEMPLATE_NAMES, TEMPLATES } from "./templates";

const walk = (spec: any, fn: (node: any) => void) => {
  fn(spec);
  if (Array.isArray(spec.children)) {
    for (const c of spec.children) walk(c, fn);
  }
};

describe("expandTemplate", () => {
  it("registers all 16 expected templates (8 atomic + 8 composite)", () => {
    expect(TEMPLATE_NAMES).toEqual(
      [
        // atomic (PR6)
        "button",
        "card",
        "feature-grid",
        "form-field",
        "hero-section",
        "list-item",
        "modal-dialog",
        "nav-bar",
        // composite (PR7)
        "dashboard-layout",
        "data-table",
        "form-stacked",
        "empty-state",
        "loading-state",
        "error-state",
        "bottom-nav",
        "onboarding-wizard",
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

  // ----------------- Composite templates (PR7) -----------------

  it("dashboard-layout: renders Sidebar + RightColumn(Topbar + Main) shell", () => {
    const { spec, notes } = expandTemplate("dashboard-layout", {});
    expect(spec.name).toBe("Dashboard");
    expect(spec.layout.layoutMode).toBe("HORIZONTAL");
    expect(spec.children.length).toBe(2);
    const sidebar = spec.children[0];
    const rightCol = spec.children[1];
    expect(sidebar.name).toBe("Sidebar");
    // Brand + 5 default nav items = 6 children
    expect(sidebar.children.length).toBe(6);
    expect(rightCol.name).toBe("RightColumn");
    expect(rightCol.children[0].name).toBe("Topbar");
    expect(rightCol.children[1].name).toBe("Main");
    const main = rightCol.children[1];
    // Stats row + body
    expect(main.children.length).toBe(2);
    expect(main.children[0].name).toBe("Stats");
    expect(main.children[0].children.length).toBe(4); // 4 default stats
    expect(notes[0]).toMatch(/dashboard/);
  });

  it("dashboard-layout: active sidebar item gets accent styling", () => {
    const { spec } = expandTemplate("dashboard-layout", {
      sidebarItems: [
        { label: "Home", active: true },
        { label: "Settings" },
      ],
    });
    const sidebar = spec.children[0];
    // [Brand, NavItem/Home, NavItem/Settings]
    expect(sidebar.children.length).toBe(3);
    expect(sidebar.children[1].fillColor).toBe("#EFF6FF");
    expect(sidebar.children[2].fillColor).toBe("");
  });

  it("dashboard-layout: negative delta is rendered in red", () => {
    const { spec } = expandTemplate("dashboard-layout", {
      stats: [
        { label: "Drop", value: "50", delta: "-3.2%" },
        { label: "Up", value: "50", delta: "+1.0%" },
      ],
    });
    const stats = spec.children[1].children[1].children[0]; // RightColumn > Main > Stats
    const drop = stats.children[0];
    const up = stats.children[1];
    const dropDelta = drop.children.find((c: any) => c.name === "Delta");
    const upDelta = up.children.find((c: any) => c.name === "Delta");
    expect(dropDelta.fillColor).toBe("#DC2626");
    expect(upDelta.fillColor).toBe("#16A34A");
  });

  it("data-table: 1 header row + N body rows", () => {
    const { spec } = expandTemplate("data-table", {
      headers: ["A", "B", "C"],
      rows: [
        ["a1", "b1", "c1"],
        ["a2", "b2", "c2"],
        ["a3", "b3", "c3"],
      ],
    });
    expect(spec.children.length).toBe(4); // header + 3 body
    expect(spec.children[0].name).toBe("Row/Header");
    expect(spec.children[0].children.length).toBe(3);
    expect(spec.children[1].children.map((c: any) => c.text)).toEqual([
      "a1",
      "b1",
      "c1",
    ]);
  });

  it("data-table: zebra striping alternates body row fill", () => {
    const { spec } = expandTemplate("data-table", {
      headers: ["A"],
      rows: [["r1"], ["r2"], ["r3"]],
      zebra: true,
    });
    // body rows: index 0 → white, index 1 → gray, index 2 → white
    expect(spec.children[1].fillColor).toBe("#FFFFFF");
    expect(spec.children[2].fillColor).toBe("#F9FAFB");
    expect(spec.children[3].fillColor).toBe("#FFFFFF");
  });

  it("form-stacked: title + fields + submit", () => {
    const { spec } = expandTemplate("form-stacked", {
      title: "Sign up",
      fields: [{ label: "Email" }, { label: "Password" }],
      submitLabel: "Create account",
    });
    // children: [Title, Field/Email, Field/Password, Submit/Primary]
    expect(spec.children.length).toBe(4);
    expect(spec.children[0].text).toBe("Sign up");
    expect(spec.children[1].name).toBe("Field/Email");
    expect(spec.children[3].name).toBe("Submit/Primary");
    expect(spec.children[3].children[0].text).toBe("Create account");
  });

  it("form-stacked: required adds * prefix, error renders red border + error text", () => {
    const { spec } = expandTemplate("form-stacked", {
      fields: [
        { label: "Email", required: true, error: "Invalid email" },
      ],
    });
    const field = spec.children.find((c: any) => c.name === "Field/Email");
    expect(field.children[0].text).toBe("* Email");
    expect(field.children[1].strokeColor).toBe("#DC2626");
    const errorNode = field.children.find((c: any) => c.name === "Error");
    expect(errorNode.text).toBe("Invalid email");
  });

  it("empty-state vs error-state: glyph color + border differ", () => {
    const empty = expandTemplate("empty-state", {}).spec;
    const error = expandTemplate("error-state", {}).spec;
    expect(empty.strokeColor).toBe("#E5E7EB");
    expect(error.strokeColor).toBe("#FCA5A5");
    const eGlyph = empty.children.find((c: any) => c.name === "Glyph");
    const errGlyph = error.children.find((c: any) => c.name === "Glyph");
    expect(eGlyph.fillColor).toBe("#6B7280");
    expect(errGlyph.fillColor).toBe("#DC2626");
  });

  it("empty-state: CTA only added when prop supplied", () => {
    const without = expandTemplate("empty-state", {}).spec;
    const withCta = expandTemplate("empty-state", { cta: "Create" }).spec;
    expect(without.children.length).toBe(3); // glyph + title + body
    expect(withCta.children.length).toBe(4); // + CTA
    expect(withCta.children[3].name).toBe("CTA/Primary");
  });

  it("loading-state: defaults to hourglass glyph + 'Loading…' title", () => {
    const { spec } = expandTemplate("loading-state", {});
    const glyph = spec.children.find((c: any) => c.name === "Glyph");
    const title = spec.children.find((c: any) => c.name === "Title");
    expect(glyph.text).toBe("⏳");
    expect(title.text).toBe("Loading…");
  });

  it("bottom-nav: one Tab per items entry, active gets accent color", () => {
    const items = [
      { label: "A", icon: "🅰", active: true },
      { label: "B", icon: "🅱" },
      { label: "C", icon: "🆑" },
    ];
    const { spec } = expandTemplate("bottom-nav", { items });
    expect(spec.children.length).toBe(3);
    const [tabA, tabB] = spec.children;
    const aLabel = tabA.children.find((c: any) => c.name === "Label");
    const bLabel = tabB.children.find((c: any) => c.name === "Label");
    expect(aLabel.fillColor).toBe("#2563EB");
    expect(aLabel.fontStyle).toBe("SemiBold");
    expect(bLabel.fillColor).toBe("#6B7280");
  });

  it("onboarding-wizard: progress dots = steps; first N <= current are accent", () => {
    const { spec } = expandTemplate("onboarding-wizard", { steps: 5, current: 3 });
    const progress = spec.children.find((c: any) => c.name === "Progress");
    expect(progress.children.length).toBe(5);
    expect(progress.children[0].fillColor).toBe("#2563EB");
    expect(progress.children[2].fillColor).toBe("#2563EB");
    expect(progress.children[3].fillColor).toBe("#E5E7EB");
    expect(progress.children[4].fillColor).toBe("#E5E7EB");
  });

  it("onboarding-wizard: last step swaps Next label to Finish", () => {
    const last = expandTemplate("onboarding-wizard", { steps: 3, current: 3 }).spec;
    const actions = last.children.find((c: any) => c.name === "Actions");
    const nextBtn = actions.children.find((c: any) => c.name === "Next/Primary");
    expect(nextBtn.children[0].text).toBe("Finish");
    const mid = expandTemplate("onboarding-wizard", { steps: 3, current: 2 }).spec;
    const midActions = mid.children.find((c: any) => c.name === "Actions");
    const midNext = midActions.children.find((c: any) => c.name === "Next/Primary");
    expect(midNext.children[0].text).toBe("Next");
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
