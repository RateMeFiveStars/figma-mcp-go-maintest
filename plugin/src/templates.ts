// Code templates — single-call shortcuts for common UI building blocks.
//
// Each template is a pure function from a props bag to a design-spec tree
// shaped exactly the same way as the spec accepted by
// create_design_from_spec. That means smart defaults, lint, verify, and
// @Name design-system references all keep working without change.
//
// Goal: let weaker models output `create_from_template({template:"card",
// props:{title:"…"}})` instead of writing the full spec tree, cutting
// tokens dramatically while still producing a clean, lint-friendly result.

export interface TemplateResult {
  /** The expanded design-spec tree (ready for createNodeFromSpec). */
  spec: any;
  /** Human-readable notes about what was filled in from defaults. */
  notes: string[];
}

type TemplateFn = (props: Record<string, any>) => TemplateResult;

const str = (v: unknown, fallback = ""): string =>
  typeof v === "string" ? v : fallback;

const num = (v: unknown, fallback: number): number =>
  typeof v === "number" && Number.isFinite(v) ? v : fallback;

const bool = (v: unknown, fallback: boolean): boolean =>
  typeof v === "boolean" ? v : fallback;

const arr = <T>(v: unknown, fallback: T[]): T[] =>
  Array.isArray(v) ? (v as T[]) : fallback;

// A simple Inter text spec — smart-defaults still applies fontFamily / size
// / color if absent, but we set them here so templates lint clean even with
// smartDefaults: false.
const textSpec = (
  text: string,
  opts: Partial<{
    fontSize: number;
    fontStyle: string;
    fillColor: string;
    name: string;
    textAlignHorizontal: string;
  }> = {},
) => ({
  type: "TEXT",
  text,
  name: opts.name || text,
  fontFamily: "Inter",
  fontStyle: opts.fontStyle || "Regular",
  fontSize: opts.fontSize ?? 14,
  fillColor: opts.fillColor || "#111827",
  ...(opts.textAlignHorizontal ? { textAlignHorizontal: opts.textAlignHorizontal } : {}),
  textAutoResize: "WIDTH_AND_HEIGHT",
});

// ------------------------------------------------------------------- BUTTON
const buttonTemplate: TemplateFn = (props) => {
  const variant = str(props.variant, "primary").toLowerCase();
  const label = str(props.label, "Button");
  const size = str(props.size, "md").toLowerCase();

  const padding =
    size === "sm" ? { x: 12, y: 6 } : size === "lg" ? { x: 20, y: 12 } : { x: 16, y: 8 };
  const fontSize = size === "sm" ? 12 : size === "lg" ? 16 : 14;

  const palette = (() => {
    switch (variant) {
      case "secondary":
        return { fill: "#F3F4F6", text: "#111827", stroke: "" };
      case "ghost":
        return { fill: "", text: "#2563EB", stroke: "" };
      case "danger":
        return { fill: "#DC2626", text: "#FFFFFF", stroke: "" };
      case "outline":
        return { fill: "#FFFFFF", text: "#111827", stroke: "#D1D5DB" };
      case "primary":
      default:
        return { fill: "#2563EB", text: "#FFFFFF", stroke: "" };
    }
  })();

  const spec: any = {
    type: "FRAME",
    name: `Button/${variant}`,
    layout: {
      layoutMode: "HORIZONTAL",
      primaryAxisSizingMode: "AUTO",
      counterAxisSizingMode: "AUTO",
      primaryAxisAlignItems: "CENTER",
      counterAxisAlignItems: "CENTER",
      paddingTop: padding.y,
      paddingBottom: padding.y,
      paddingLeft: padding.x,
      paddingRight: padding.x,
      itemSpacing: 8,
    },
    cornerRadius: 6,
    children: [textSpec(label, { fontSize, fillColor: palette.text, fontStyle: "Medium" })],
  };
  if (palette.fill) spec.fillColor = palette.fill;
  if (palette.stroke) {
    spec.strokeColor = palette.stroke;
    spec.strokeWeight = 1;
  }
  return { spec, notes: [`button variant=${variant} size=${size}`] };
};

// ------------------------------------------------------------------- CARD
const cardTemplate: TemplateFn = (props) => {
  const title = str(props.title, "Card title");
  const body = str(props.body, "Lorem ipsum dolor sit amet, consectetur adipiscing elit.");
  const cta = str(props.cta, "");

  const children: any[] = [
    textSpec(title, { fontSize: 18, fontStyle: "SemiBold", fillColor: "#111827", name: "Title" }),
    textSpec(body, { fontSize: 14, fillColor: "#4B5563", name: "Body" }),
  ];
  if (cta) {
    children.push(buttonTemplate({ label: cta, variant: "primary", size: "sm" }).spec);
  }

  const spec: any = {
    type: "FRAME",
    name: str(props.name, "Card"),
    fillColor: "#FFFFFF",
    strokeColor: "#E5E7EB",
    strokeWeight: 1,
    cornerRadius: 12,
    layout: {
      layoutMode: "VERTICAL",
      primaryAxisSizingMode: "AUTO",
      counterAxisSizingMode: "FIXED",
      paddingTop: 20,
      paddingBottom: 20,
      paddingLeft: 20,
      paddingRight: 20,
      itemSpacing: 12,
    },
    width: num(props.width, 320),
    children,
  };
  return { spec, notes: ["card with title + body" + (cta ? " + cta" : "")] };
};

// ------------------------------------------------------------------ NAV-BAR
const navBarTemplate: TemplateFn = (props) => {
  const brand = str(props.brand, "Brand");
  const items = arr<string>(props.items, ["Home", "Pricing", "Docs", "Contact"]);
  const ctaLabel = str(props.cta, "Sign up");

  const navItems = items.map((label) =>
    textSpec(label, { fontSize: 14, fontStyle: "Medium", fillColor: "#374151", name: label }),
  );

  const navGroup: any = {
    type: "FRAME",
    name: "Nav items",
    fillColor: "",
    layout: {
      layoutMode: "HORIZONTAL",
      primaryAxisSizingMode: "AUTO",
      counterAxisSizingMode: "AUTO",
      counterAxisAlignItems: "CENTER",
      itemSpacing: 24,
    },
    children: navItems,
  };

  const spec: any = {
    type: "FRAME",
    name: "Nav bar",
    fillColor: "#FFFFFF",
    strokeColor: "#E5E7EB",
    strokeWeight: 1,
    strokesAdvanced: { side: "BOTTOM" },
    layout: {
      layoutMode: "HORIZONTAL",
      primaryAxisSizingMode: "FIXED",
      counterAxisSizingMode: "AUTO",
      primaryAxisAlignItems: "SPACE_BETWEEN",
      counterAxisAlignItems: "CENTER",
      paddingTop: 16,
      paddingBottom: 16,
      paddingLeft: 24,
      paddingRight: 24,
      itemSpacing: 24,
    },
    width: num(props.width, 1280),
    children: [
      textSpec(brand, { fontSize: 18, fontStyle: "Bold", fillColor: "#111827", name: "Brand" }),
      navGroup,
      buttonTemplate({ label: ctaLabel, variant: "primary", size: "sm" }).spec,
    ],
  };
  return { spec, notes: [`nav bar with ${items.length} items`] };
};

// ---------------------------------------------------------------- FORM-FIELD
const formFieldTemplate: TemplateFn = (props) => {
  const label = str(props.label, "Label");
  const placeholder = str(props.placeholder, "Type here…");
  const helper = str(props.helper, "");
  const required = bool(props.required, false);

  const children: any[] = [
    textSpec(label + (required ? " *" : ""), {
      fontSize: 13,
      fontStyle: "Medium",
      fillColor: "#374151",
      name: "Label",
    }),
    {
      type: "FRAME",
      name: "Input",
      fillColor: "#FFFFFF",
      strokeColor: "#D1D5DB",
      strokeWeight: 1,
      cornerRadius: 6,
      layout: {
        layoutMode: "HORIZONTAL",
        primaryAxisSizingMode: "FIXED",
        counterAxisSizingMode: "AUTO",
        counterAxisAlignItems: "CENTER",
        paddingTop: 10,
        paddingBottom: 10,
        paddingLeft: 12,
        paddingRight: 12,
        itemSpacing: 8,
      },
      width: num(props.width, 320),
      children: [
        textSpec(placeholder, {
          fontSize: 14,
          fillColor: "#9CA3AF",
          name: "Placeholder",
        }),
      ],
    },
  ];
  if (helper) {
    children.push(
      textSpec(helper, { fontSize: 12, fillColor: "#6B7280", name: "Helper" }),
    );
  }

  const spec: any = {
    type: "FRAME",
    name: `Field/${label}`,
    fillColor: "",
    layout: {
      layoutMode: "VERTICAL",
      primaryAxisSizingMode: "AUTO",
      counterAxisSizingMode: "FIXED",
      itemSpacing: 6,
    },
    width: num(props.width, 320),
    children,
  };
  return { spec, notes: [`form field "${label}"` + (required ? " (required)" : "")] };
};

// ----------------------------------------------------------------- LIST-ITEM
const listItemTemplate: TemplateFn = (props) => {
  const title = str(props.title, "Item title");
  const subtitle = str(props.subtitle, "");
  const trailing = str(props.trailing, "");

  const left: any = {
    type: "FRAME",
    name: "Text",
    fillColor: "",
    layout: {
      layoutMode: "VERTICAL",
      primaryAxisSizingMode: "AUTO",
      counterAxisSizingMode: "AUTO",
      itemSpacing: 2,
    },
    children: [
      textSpec(title, { fontSize: 14, fontStyle: "Medium", fillColor: "#111827", name: "Title" }),
    ],
  };
  if (subtitle) {
    left.children.push(
      textSpec(subtitle, { fontSize: 12, fillColor: "#6B7280", name: "Subtitle" }),
    );
  }

  const children: any[] = [left];
  if (trailing) {
    children.push(
      textSpec(trailing, { fontSize: 13, fillColor: "#9CA3AF", name: "Trailing" }),
    );
  }

  const spec: any = {
    type: "FRAME",
    name: "List item",
    fillColor: "#FFFFFF",
    layout: {
      layoutMode: "HORIZONTAL",
      primaryAxisSizingMode: "FIXED",
      counterAxisSizingMode: "AUTO",
      primaryAxisAlignItems: trailing ? "SPACE_BETWEEN" : "MIN",
      counterAxisAlignItems: "CENTER",
      paddingTop: 12,
      paddingBottom: 12,
      paddingLeft: 16,
      paddingRight: 16,
      itemSpacing: 12,
    },
    width: num(props.width, 480),
    children,
  };
  return { spec, notes: ["list item"] };
};

// --------------------------------------------------------------- MODAL-DIALOG
const modalDialogTemplate: TemplateFn = (props) => {
  const title = str(props.title, "Modal title");
  const body = str(props.body, "Describe what this dialog asks the user to confirm.");
  const primaryCta = str(props.primaryCta, "Confirm");
  const secondaryCta = str(props.secondaryCta, "Cancel");

  const actions: any = {
    type: "FRAME",
    name: "Actions",
    fillColor: "",
    layout: {
      layoutMode: "HORIZONTAL",
      primaryAxisSizingMode: "AUTO",
      counterAxisSizingMode: "AUTO",
      primaryAxisAlignItems: "MAX",
      counterAxisAlignItems: "CENTER",
      itemSpacing: 8,
    },
    children: [
      buttonTemplate({ label: secondaryCta, variant: "secondary", size: "md" }).spec,
      buttonTemplate({ label: primaryCta, variant: "primary", size: "md" }).spec,
    ],
  };

  const spec: any = {
    type: "FRAME",
    name: "Modal",
    fillColor: "#FFFFFF",
    cornerRadius: 16,
    effects: [
      { type: "DROP_SHADOW", offset: { x: 0, y: 12 }, radius: 24, color: { r: 0, g: 0, b: 0, a: 0.18 } },
    ],
    layout: {
      layoutMode: "VERTICAL",
      primaryAxisSizingMode: "AUTO",
      counterAxisSizingMode: "FIXED",
      paddingTop: 24,
      paddingBottom: 24,
      paddingLeft: 24,
      paddingRight: 24,
      itemSpacing: 16,
    },
    width: num(props.width, 440),
    children: [
      textSpec(title, { fontSize: 20, fontStyle: "SemiBold", fillColor: "#111827", name: "Title" }),
      textSpec(body, { fontSize: 14, fillColor: "#4B5563", name: "Body" }),
      actions,
    ],
  };
  return { spec, notes: ["modal dialog with title/body/2 actions"] };
};

// ---------------------------------------------------------------- HERO-SECTION
const heroSectionTemplate: TemplateFn = (props) => {
  const eyebrow = str(props.eyebrow, "");
  const headline = str(props.headline, "Build beautiful UI faster");
  const subhead = str(
    props.subhead,
    "An MCP-powered Figma plugin that lets your AI agent design real product UIs in a single batch.",
  );
  const primaryCta = str(props.primaryCta, "Get started");
  const secondaryCta = str(props.secondaryCta, "Learn more");

  const children: any[] = [];
  if (eyebrow) {
    children.push(
      textSpec(eyebrow, {
        fontSize: 13,
        fontStyle: "Medium",
        fillColor: "#2563EB",
        name: "Eyebrow",
        textAlignHorizontal: "CENTER",
      }),
    );
  }
  children.push(
    textSpec(headline, {
      fontSize: 48,
      fontStyle: "Bold",
      fillColor: "#111827",
      name: "Headline",
      textAlignHorizontal: "CENTER",
    }),
    textSpec(subhead, {
      fontSize: 18,
      fillColor: "#4B5563",
      name: "Subhead",
      textAlignHorizontal: "CENTER",
    }),
    {
      type: "FRAME",
      name: "Actions",
      fillColor: "",
      layout: {
        layoutMode: "HORIZONTAL",
        primaryAxisSizingMode: "AUTO",
        counterAxisSizingMode: "AUTO",
        primaryAxisAlignItems: "CENTER",
        counterAxisAlignItems: "CENTER",
        itemSpacing: 12,
      },
      children: [
        buttonTemplate({ label: primaryCta, variant: "primary", size: "lg" }).spec,
        buttonTemplate({ label: secondaryCta, variant: "outline", size: "lg" }).spec,
      ],
    },
  );

  const spec: any = {
    type: "FRAME",
    name: "Hero",
    fillColor: "#F9FAFB",
    layout: {
      layoutMode: "VERTICAL",
      primaryAxisSizingMode: "AUTO",
      counterAxisSizingMode: "FIXED",
      primaryAxisAlignItems: "CENTER",
      counterAxisAlignItems: "CENTER",
      paddingTop: 96,
      paddingBottom: 96,
      paddingLeft: 24,
      paddingRight: 24,
      itemSpacing: 20,
    },
    width: num(props.width, 1280),
    children,
  };
  return { spec, notes: ["hero section with headline + 2 CTAs"] };
};

// ---------------------------------------------------------------- FEATURE-GRID
interface FeatureItem {
  title?: string;
  description?: string;
  icon?: string;
}

const featureGridTemplate: TemplateFn = (props) => {
  const columns = Math.max(1, Math.min(6, num(props.columns, 3)));
  const features = arr<FeatureItem>(props.features, [
    { title: "Fast", description: "Batch spec creates whole screens in one call." },
    { title: "Consistent", description: "@Name references reuse your real design system." },
    { title: "Self-healing", description: "Built-in linter + apply_linter_fixes loop." },
  ]);

  const cardChildren = features.map((feat, i) => ({
    type: "FRAME",
    name: `Feature ${i + 1}`,
    fillColor: "#FFFFFF",
    strokeColor: "#E5E7EB",
    strokeWeight: 1,
    cornerRadius: 12,
    layout: {
      layoutMode: "VERTICAL",
      primaryAxisSizingMode: "AUTO",
      counterAxisSizingMode: "FIXED",
      paddingTop: 20,
      paddingBottom: 20,
      paddingLeft: 20,
      paddingRight: 20,
      itemSpacing: 8,
      layoutAlign: "STRETCH",
      layoutGrow: 1,
    },
    children: [
      textSpec(str(feat.icon, "*"), { fontSize: 24, fillColor: "#2563EB", name: "Icon" }),
      textSpec(str(feat.title, `Feature ${i + 1}`), {
        fontSize: 16,
        fontStyle: "SemiBold",
        fillColor: "#111827",
        name: "Title",
      }),
      textSpec(
        str(feat.description, "Short description of the feature."),
        { fontSize: 14, fillColor: "#4B5563", name: "Description" },
      ),
    ],
  }));

  // Split features into rows of `columns`.
  const rows: any[] = [];
  for (let i = 0; i < cardChildren.length; i += columns) {
    rows.push({
      type: "FRAME",
      name: `Row ${rows.length + 1}`,
      fillColor: "",
      layout: {
        layoutMode: "HORIZONTAL",
        primaryAxisSizingMode: "FIXED",
        counterAxisSizingMode: "AUTO",
        itemSpacing: 16,
      },
      children: cardChildren.slice(i, i + columns),
    });
  }

  const spec: any = {
    type: "FRAME",
    name: "Feature grid",
    fillColor: "#FFFFFF",
    layout: {
      layoutMode: "VERTICAL",
      primaryAxisSizingMode: "AUTO",
      counterAxisSizingMode: "FIXED",
      paddingTop: 64,
      paddingBottom: 64,
      paddingLeft: 24,
      paddingRight: 24,
      itemSpacing: 16,
    },
    width: num(props.width, 1280),
    children: rows,
  };
  return {
    spec,
    notes: [`feature grid columns=${columns} items=${features.length}`],
  };
};

// ----------------------------------------------------------------- REGISTRY
export const TEMPLATES: Record<string, TemplateFn> = {
  button: buttonTemplate,
  card: cardTemplate,
  "nav-bar": navBarTemplate,
  "form-field": formFieldTemplate,
  "list-item": listItemTemplate,
  "modal-dialog": modalDialogTemplate,
  "hero-section": heroSectionTemplate,
  "feature-grid": featureGridTemplate,
};

export const TEMPLATE_NAMES = Object.keys(TEMPLATES).sort();

export const expandTemplate = (name: string, props: Record<string, any> = {}): TemplateResult => {
  const fn = TEMPLATES[name];
  if (!fn) {
    throw new Error(
      `Unknown template "${name}". Available: ${TEMPLATE_NAMES.join(", ")}.`,
    );
  }
  return fn(props || {});
};
