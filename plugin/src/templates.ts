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

// ---------------------------------------------------------- DASHBOARD LAYOUT
// Composite: sidebar + topbar + main content grid. Goal is to give an AI a
// one-call way to scaffold an entire admin/dashboard screen with a real
// shell — sidebar nav items, topbar with search + actions, and a content
// area with stat cards + a placeholder body.
interface DashboardItem {
  label?: string;
  icon?: string;
  active?: boolean;
}
interface DashboardStat {
  label?: string;
  value?: string;
  delta?: string;
}

const dashboardLayoutTemplate: TemplateFn = (props) => {
  const title = str(props.title, "Dashboard");
  const sidebarWidth = Math.max(160, num(props.sidebarWidth, 240));
  const width = num(props.width, 1440);
  const sidebarItems = arr<DashboardItem>(props.sidebarItems, [
    { label: "Overview", icon: "📊", active: true },
    { label: "Projects", icon: "📁" },
    { label: "Team", icon: "👥" },
    { label: "Reports", icon: "📈" },
    { label: "Settings", icon: "⚙️" },
  ]);
  const stats = arr<DashboardStat>(props.stats, [
    { label: "Revenue", value: "$24,580", delta: "+12.4%" },
    { label: "Active users", value: "1,284", delta: "+3.1%" },
    { label: "Conversion", value: "4.6%", delta: "-0.4%" },
    { label: "Avg order", value: "$192", delta: "+1.8%" },
  ]);

  const sidebarChildren: any[] = [
    textSpec(str(props.brand, "Acme"), {
      fontSize: 18,
      fontStyle: "Bold",
      fillColor: "#111827",
      name: "Brand",
    }),
    ...sidebarItems.map((item, i) => ({
      type: "FRAME",
      name: `NavItem/${str(item.label, `Item ${i + 1}`)}`,
      fillColor: item.active ? "#EFF6FF" : "",
      cornerRadius: 8,
      layout: {
        layoutMode: "HORIZONTAL",
        primaryAxisSizingMode: "FIXED",
        counterAxisSizingMode: "AUTO",
        paddingTop: 10,
        paddingBottom: 10,
        paddingLeft: 12,
        paddingRight: 12,
        itemSpacing: 10,
        layoutAlign: "STRETCH",
      },
      children: [
        textSpec(str(item.icon, "•"), { fontSize: 14, name: "Icon" }),
        textSpec(str(item.label, `Item ${i + 1}`), {
          fontSize: 14,
          fontStyle: item.active ? "SemiBold" : "Regular",
          fillColor: item.active ? "#1D4ED8" : "#374151",
          name: "Label",
        }),
      ],
    })),
  ];

  const sidebar = {
    type: "FRAME",
    name: "Sidebar",
    fillColor: "#FFFFFF",
    strokeColor: "#E5E7EB",
    strokeWeight: 1,
    layout: {
      layoutMode: "VERTICAL",
      primaryAxisSizingMode: "FIXED",
      counterAxisSizingMode: "FIXED",
      paddingTop: 20,
      paddingBottom: 20,
      paddingLeft: 16,
      paddingRight: 16,
      itemSpacing: 8,
    },
    width: sidebarWidth,
    children: sidebarChildren,
  };

  const topbar = {
    type: "FRAME",
    name: "Topbar",
    fillColor: "#FFFFFF",
    strokeColor: "#E5E7EB",
    strokeWeight: 1,
    layout: {
      layoutMode: "HORIZONTAL",
      primaryAxisSizingMode: "FIXED",
      counterAxisSizingMode: "AUTO",
      paddingTop: 14,
      paddingBottom: 14,
      paddingLeft: 24,
      paddingRight: 24,
      itemSpacing: 16,
      primaryAxisAlignItems: "SPACE_BETWEEN",
      counterAxisAlignItems: "CENTER",
      layoutAlign: "STRETCH",
    },
    children: [
      textSpec(title, {
        fontSize: 20,
        fontStyle: "SemiBold",
        fillColor: "#111827",
        name: "Title",
      }),
      {
        type: "FRAME",
        name: "Actions",
        fillColor: "",
        layout: {
          layoutMode: "HORIZONTAL",
          primaryAxisSizingMode: "AUTO",
          counterAxisSizingMode: "AUTO",
          itemSpacing: 8,
          counterAxisAlignItems: "CENTER",
        },
        children: [
          {
            type: "FRAME",
            name: "Search",
            fillColor: "#F3F4F6",
            cornerRadius: 8,
            layout: {
              layoutMode: "HORIZONTAL",
              primaryAxisSizingMode: "FIXED",
              counterAxisSizingMode: "AUTO",
              paddingTop: 8,
              paddingBottom: 8,
              paddingLeft: 12,
              paddingRight: 12,
              itemSpacing: 8,
              counterAxisAlignItems: "CENTER",
            },
            width: 240,
            children: [
              textSpec("🔍", { fontSize: 14, name: "SearchIcon" }),
              textSpec("Search…", {
                fontSize: 14,
                fillColor: "#6B7280",
                name: "Placeholder",
              }),
            ],
          },
          // Primary CTA (button)
          {
            type: "FRAME",
            name: "Button/Primary",
            fillColor: "#2563EB",
            cornerRadius: 6,
            layout: {
              layoutMode: "HORIZONTAL",
              primaryAxisSizingMode: "AUTO",
              counterAxisSizingMode: "AUTO",
              paddingTop: 8,
              paddingBottom: 8,
              paddingLeft: 16,
              paddingRight: 16,
              itemSpacing: 8,
              primaryAxisAlignItems: "CENTER",
              counterAxisAlignItems: "CENTER",
            },
            children: [
              textSpec(str(props.ctaLabel, "New"), {
                fontSize: 14,
                fontStyle: "SemiBold",
                fillColor: "#FFFFFF",
                name: "Label",
              }),
            ],
          },
        ],
      },
    ],
  };

  const statCards = stats.map((s, i) => ({
    type: "FRAME",
    name: `Stat/${str(s.label, `Metric ${i + 1}`)}`,
    fillColor: "#FFFFFF",
    strokeColor: "#E5E7EB",
    strokeWeight: 1,
    cornerRadius: 12,
    layout: {
      layoutMode: "VERTICAL",
      primaryAxisSizingMode: "AUTO",
      counterAxisSizingMode: "FIXED",
      paddingTop: 16,
      paddingBottom: 16,
      paddingLeft: 20,
      paddingRight: 20,
      itemSpacing: 8,
      layoutAlign: "STRETCH",
      layoutGrow: 1,
    },
    children: [
      textSpec(str(s.label, `Metric ${i + 1}`), {
        fontSize: 12,
        fillColor: "#6B7280",
        name: "Label",
      }),
      textSpec(str(s.value, "—"), {
        fontSize: 24,
        fontStyle: "Bold",
        fillColor: "#111827",
        name: "Value",
      }),
      ...(s.delta
        ? [
            textSpec(s.delta, {
              fontSize: 12,
              fillColor: s.delta.startsWith("-") ? "#DC2626" : "#16A34A",
              name: "Delta",
            }),
          ]
        : []),
    ],
  }));

  const main = {
    type: "FRAME",
    name: "Main",
    fillColor: "#F9FAFB",
    layout: {
      layoutMode: "VERTICAL",
      primaryAxisSizingMode: "AUTO",
      counterAxisSizingMode: "FIXED",
      paddingTop: 24,
      paddingBottom: 24,
      paddingLeft: 24,
      paddingRight: 24,
      itemSpacing: 16,
      layoutAlign: "STRETCH",
      layoutGrow: 1,
    },
    children: [
      {
        type: "FRAME",
        name: "Stats",
        fillColor: "",
        layout: {
          layoutMode: "HORIZONTAL",
          primaryAxisSizingMode: "FIXED",
          counterAxisSizingMode: "AUTO",
          itemSpacing: 16,
          layoutAlign: "STRETCH",
        },
        children: statCards,
      },
      // Placeholder content card
      {
        type: "FRAME",
        name: "Body",
        fillColor: "#FFFFFF",
        strokeColor: "#E5E7EB",
        strokeWeight: 1,
        cornerRadius: 12,
        layout: {
          layoutMode: "VERTICAL",
          primaryAxisSizingMode: "FIXED",
          counterAxisSizingMode: "FIXED",
          paddingTop: 20,
          paddingBottom: 20,
          paddingLeft: 20,
          paddingRight: 20,
          itemSpacing: 12,
          layoutAlign: "STRETCH",
        },
        height: 320,
        children: [
          textSpec(str(props.bodyTitle, "Recent activity"), {
            fontSize: 16,
            fontStyle: "SemiBold",
            fillColor: "#111827",
            name: "BodyTitle",
          }),
          textSpec(
            str(
              props.bodyDescription,
              "Replace this placeholder with charts, tables, or any other content you need.",
            ),
            { fontSize: 14, fillColor: "#6B7280", name: "BodyDescription" },
          ),
        ],
      },
    ],
  };

  const spec: any = {
    type: "FRAME",
    name: "Dashboard",
    fillColor: "#F9FAFB",
    layout: {
      layoutMode: "HORIZONTAL",
      primaryAxisSizingMode: "FIXED",
      counterAxisSizingMode: "FIXED",
      paddingTop: 0,
      paddingBottom: 0,
      paddingLeft: 0,
      paddingRight: 0,
      itemSpacing: 0,
    },
    width,
    height: num(props.height, 900),
    children: [
      sidebar,
      {
        type: "FRAME",
        name: "RightColumn",
        fillColor: "#F9FAFB",
        layout: {
          layoutMode: "VERTICAL",
          primaryAxisSizingMode: "FIXED",
          counterAxisSizingMode: "FIXED",
          itemSpacing: 0,
          layoutAlign: "STRETCH",
          layoutGrow: 1,
        },
        children: [topbar, main],
      },
    ],
  };
  return {
    spec,
    notes: [
      `dashboard width=${width} sidebar=${sidebarWidth}px nav=${sidebarItems.length} stats=${stats.length}`,
    ],
  };
};

// ------------------------------------------------------------------ DATA TABLE
// Composite: header row + body rows + optional footer. Rows are passed as
// a 2D array of strings; columns inferred from the headers array.
interface DataTableProps {
  headers?: string[];
  rows?: string[][];
  zebra?: boolean;
}

const dataTableTemplate: TemplateFn = (props) => {
  const p = props as DataTableProps & Record<string, any>;
  const headers = arr<string>(p.headers, ["Name", "Status", "Owner", "Updated"]);
  const rows = arr<string[]>(p.rows, [
    ["Acme Onboarding", "Active", "Alex", "2 days ago"],
    ["Quarterly Review", "Draft", "Sam", "5 hours ago"],
    ["Pricing Page", "Live", "Jordan", "1 week ago"],
  ]);
  const zebra = bool(p.zebra, true);
  const colCount = headers.length;

  const cellWidth = Math.floor(num(props.width, 960) / Math.max(1, colCount));

  const headerCells = headers.map((h, i) =>
    textSpec(h, {
      fontSize: 12,
      fontStyle: "SemiBold",
      fillColor: "#374151",
      name: `H${i + 1}`,
    }),
  );

  const headerRow = {
    type: "FRAME",
    name: "Row/Header",
    fillColor: "#F9FAFB",
    layout: {
      layoutMode: "HORIZONTAL",
      primaryAxisSizingMode: "FIXED",
      counterAxisSizingMode: "AUTO",
      paddingTop: 12,
      paddingBottom: 12,
      paddingLeft: 16,
      paddingRight: 16,
      itemSpacing: 12,
      layoutAlign: "STRETCH",
    },
    children: headerCells.map((c) => ({
      ...c,
      layoutAlign: "STRETCH",
      layoutGrow: 1,
    })),
  };

  const bodyRows = rows.map((cells, i) => ({
    type: "FRAME",
    name: `Row/${i + 1}`,
    fillColor: zebra && i % 2 === 1 ? "#F9FAFB" : "#FFFFFF",
    strokeColor: "#E5E7EB",
    strokeWeight: 0,
    layout: {
      layoutMode: "HORIZONTAL",
      primaryAxisSizingMode: "FIXED",
      counterAxisSizingMode: "AUTO",
      paddingTop: 12,
      paddingBottom: 12,
      paddingLeft: 16,
      paddingRight: 16,
      itemSpacing: 12,
      layoutAlign: "STRETCH",
    },
    children: cells.map((cell, ci) =>
      textSpec(cell, {
        fontSize: 14,
        fillColor: ci === 0 ? "#111827" : "#4B5563",
        name: `Cell${i + 1}.${ci + 1}`,
      }),
    ),
  }));

  const spec: any = {
    type: "FRAME",
    name: str(p.name, "Data table"),
    fillColor: "#FFFFFF",
    strokeColor: "#E5E7EB",
    strokeWeight: 1,
    cornerRadius: 12,
    layout: {
      layoutMode: "VERTICAL",
      primaryAxisSizingMode: "AUTO",
      counterAxisSizingMode: "FIXED",
      itemSpacing: 0,
    },
    width: num(p.width, 960),
    children: [headerRow, ...bodyRows],
  };
  return {
    spec,
    notes: [
      `data-table cols=${colCount} rows=${rows.length} zebra=${zebra} cellWidth≈${cellWidth}`,
    ],
  };
};

// -------------------------------------------------------------- FORM STACKED
// Composite: page-style stacked form — title + description + N form-field
// rows + submit button. Each field is { label, placeholder?, helper?,
// required?, type?, error? }.
interface FormFieldDef {
  label?: string;
  placeholder?: string;
  helper?: string;
  required?: boolean;
  type?: string;
  error?: string;
}

const formStackedTemplate: TemplateFn = (props) => {
  const title = str(props.title, "Form");
  const description = str(props.description, "");
  const fields = arr<FormFieldDef>(props.fields, [
    { label: "Email", placeholder: "you@example.com", required: true },
    { label: "Password", placeholder: "••••••••", required: true, type: "password" },
  ]);
  const submitLabel = str(props.submitLabel, "Submit");
  const width = num(props.width, 480);

  const fieldChildren = fields.map((f, i) => {
    const labelText = (f.required ? "* " : "") + str(f.label, `Field ${i + 1}`);
    const isError = !!f.error;
    return {
      type: "FRAME",
      name: `Field/${str(f.label, `Field ${i + 1}`)}`,
      fillColor: "",
      layout: {
        layoutMode: "VERTICAL",
        primaryAxisSizingMode: "AUTO",
        counterAxisSizingMode: "FIXED",
        itemSpacing: 6,
        layoutAlign: "STRETCH",
      },
      children: [
        textSpec(labelText, {
          fontSize: 13,
          fontStyle: "SemiBold",
          fillColor: "#374151",
          name: "Label",
        }),
        {
          type: "FRAME",
          name: "Input",
          fillColor: "#FFFFFF",
          strokeColor: isError ? "#DC2626" : "#D1D5DB",
          strokeWeight: 1,
          cornerRadius: 8,
          layout: {
            layoutMode: "HORIZONTAL",
            primaryAxisSizingMode: "FIXED",
            counterAxisSizingMode: "AUTO",
            paddingTop: 10,
            paddingBottom: 10,
            paddingLeft: 12,
            paddingRight: 12,
            itemSpacing: 8,
            layoutAlign: "STRETCH",
          },
          children: [
            textSpec(str(f.placeholder, "Enter value"), {
              fontSize: 14,
              fillColor: "#6B7280",
              name: "Placeholder",
            }),
          ],
        },
        ...(f.error
          ? [
              textSpec(f.error, {
                fontSize: 12,
                fillColor: "#DC2626",
                name: "Error",
              }),
            ]
          : f.helper
            ? [
                textSpec(f.helper, {
                  fontSize: 12,
                  fillColor: "#6B7280",
                  name: "Helper",
                }),
              ]
            : []),
      ],
    };
  });

  const spec: any = {
    type: "FRAME",
    name: title,
    fillColor: "#FFFFFF",
    strokeColor: "#E5E7EB",
    strokeWeight: 1,
    cornerRadius: 12,
    layout: {
      layoutMode: "VERTICAL",
      primaryAxisSizingMode: "AUTO",
      counterAxisSizingMode: "FIXED",
      paddingTop: 32,
      paddingBottom: 32,
      paddingLeft: 32,
      paddingRight: 32,
      itemSpacing: 16,
    },
    width,
    children: [
      textSpec(title, {
        fontSize: 22,
        fontStyle: "Bold",
        fillColor: "#111827",
        name: "Title",
      }),
      ...(description
        ? [
            textSpec(description, {
              fontSize: 14,
              fillColor: "#6B7280",
              name: "Description",
            }),
          ]
        : []),
      ...fieldChildren,
      {
        type: "FRAME",
        name: "Submit/Primary",
        fillColor: "#2563EB",
        cornerRadius: 8,
        layout: {
          layoutMode: "HORIZONTAL",
          primaryAxisSizingMode: "FIXED",
          counterAxisSizingMode: "AUTO",
          paddingTop: 12,
          paddingBottom: 12,
          paddingLeft: 16,
          paddingRight: 16,
          itemSpacing: 8,
          primaryAxisAlignItems: "CENTER",
          counterAxisAlignItems: "CENTER",
          layoutAlign: "STRETCH",
        },
        children: [
          textSpec(submitLabel, {
            fontSize: 14,
            fontStyle: "SemiBold",
            fillColor: "#FFFFFF",
            name: "Label",
          }),
        ],
      },
    ],
  };
  return {
    spec,
    notes: [`form-stacked fields=${fields.length} width=${width}`],
  };
};

// ------------------------------------------------------- EMPTY / LOADING / ERROR
// Three small composite "state" templates. Each is a vertical centered
// frame: glyph + headline + body + optional CTA. Color/glyph swap by
// variant so all three share one structure.
const stateTemplate = (variant: "empty" | "loading" | "error"): TemplateFn => {
  return (props) => {
    const defaults =
      variant === "empty"
        ? { glyph: "📭", title: "No items yet", body: "Create your first one to get started." }
        : variant === "loading"
          ? { glyph: "⏳", title: "Loading…", body: "Please wait while we fetch your data." }
          : { glyph: "⚠️", title: "Something went wrong", body: "Please try again in a moment." };
    const glyph = str(props.glyph, defaults.glyph);
    const title = str(props.title, defaults.title);
    const body = str(props.body, defaults.body);
    const cta = str(props.cta, "");

    const accent =
      variant === "error"
        ? { glyph: "#DC2626", border: "#FCA5A5" }
        : { glyph: "#6B7280", border: "#E5E7EB" };

    const children: any[] = [
      textSpec(glyph, { fontSize: 40, fillColor: accent.glyph, name: "Glyph" }),
      textSpec(title, {
        fontSize: 18,
        fontStyle: "SemiBold",
        fillColor: "#111827",
        name: "Title",
        textAlignHorizontal: "CENTER",
      }),
      textSpec(body, {
        fontSize: 14,
        fillColor: "#6B7280",
        name: "Body",
        textAlignHorizontal: "CENTER",
      }),
    ];
    if (cta) {
      children.push({
        type: "FRAME",
        name: "CTA/Primary",
        fillColor: "#2563EB",
        cornerRadius: 6,
        layout: {
          layoutMode: "HORIZONTAL",
          primaryAxisSizingMode: "AUTO",
          counterAxisSizingMode: "AUTO",
          paddingTop: 10,
          paddingBottom: 10,
          paddingLeft: 16,
          paddingRight: 16,
          itemSpacing: 8,
          primaryAxisAlignItems: "CENTER",
          counterAxisAlignItems: "CENTER",
        },
        children: [
          textSpec(cta, {
            fontSize: 14,
            fontStyle: "SemiBold",
            fillColor: "#FFFFFF",
            name: "Label",
          }),
        ],
      });
    }

    const spec: any = {
      type: "FRAME",
      name: `${variant.charAt(0).toUpperCase() + variant.slice(1)} state`,
      fillColor: "#FFFFFF",
      strokeColor: accent.border,
      strokeWeight: 1,
      cornerRadius: 12,
      layout: {
        layoutMode: "VERTICAL",
        primaryAxisSizingMode: "AUTO",
        counterAxisSizingMode: "FIXED",
        paddingTop: 48,
        paddingBottom: 48,
        paddingLeft: 32,
        paddingRight: 32,
        itemSpacing: 12,
        primaryAxisAlignItems: "CENTER",
        counterAxisAlignItems: "CENTER",
      },
      width: num(props.width, 480),
      children,
    };
    return {
      spec,
      notes: [`${variant}-state cta=${cta ? "yes" : "no"}`],
    };
  };
};

// ----------------------------------------------------------------- BOTTOM NAV
// Composite: mobile-style horizontal tab bar at fixed width. Each item is
// { label, icon?, active? }.
interface BottomNavItem {
  label?: string;
  icon?: string;
  active?: boolean;
}

const bottomNavTemplate: TemplateFn = (props) => {
  const items = arr<BottomNavItem>(props.items, [
    { label: "Home", icon: "🏠", active: true },
    { label: "Search", icon: "🔍" },
    { label: "Inbox", icon: "✉️" },
    { label: "Profile", icon: "👤" },
  ]);
  const width = num(props.width, 390);

  const children = items.map((it, i) => ({
    type: "FRAME",
    name: `Tab/${str(it.label, `Tab ${i + 1}`)}`,
    fillColor: "",
    layout: {
      layoutMode: "VERTICAL",
      primaryAxisSizingMode: "AUTO",
      counterAxisSizingMode: "AUTO",
      paddingTop: 8,
      paddingBottom: 8,
      paddingLeft: 8,
      paddingRight: 8,
      itemSpacing: 4,
      primaryAxisAlignItems: "CENTER",
      counterAxisAlignItems: "CENTER",
      layoutAlign: "STRETCH",
      layoutGrow: 1,
    },
    children: [
      textSpec(str(it.icon, "•"), {
        fontSize: 22,
        fillColor: it.active ? "#2563EB" : "#6B7280",
        name: "Icon",
      }),
      textSpec(str(it.label, `Tab ${i + 1}`), {
        fontSize: 11,
        fontStyle: it.active ? "SemiBold" : "Regular",
        fillColor: it.active ? "#2563EB" : "#6B7280",
        name: "Label",
      }),
    ],
  }));

  const spec: any = {
    type: "FRAME",
    name: "BottomNav",
    fillColor: "#FFFFFF",
    strokeColor: "#E5E7EB",
    strokeWeight: 1,
    layout: {
      layoutMode: "HORIZONTAL",
      primaryAxisSizingMode: "FIXED",
      counterAxisSizingMode: "AUTO",
      paddingTop: 8,
      paddingBottom: 8,
      paddingLeft: 8,
      paddingRight: 8,
      itemSpacing: 4,
    },
    width,
    children,
  };
  return { spec, notes: [`bottom-nav items=${items.length} width=${width}`] };
};

// ---------------------------------------------------------- ONBOARDING WIZARD
// Composite: progress dots + step number + title + body + Back/Next pair.
const onboardingWizardTemplate: TemplateFn = (props) => {
  const steps = Math.max(1, Math.min(10, num(props.steps, 4)));
  const current = Math.max(1, Math.min(steps, num(props.current, 1)));
  const title = str(props.title, `Step ${current} of ${steps}`);
  const body = str(
    props.body,
    "Walk users through a simple, focused flow one screen at a time.",
  );
  const nextLabel = str(props.nextLabel, current === steps ? "Finish" : "Next");
  const backLabel = str(props.backLabel, "Back");
  const width = num(props.width, 560);

  const dots: any[] = [];
  for (let i = 0; i < steps; i += 1) {
    dots.push({
      type: "ELLIPSE",
      name: `Dot ${i + 1}`,
      fillColor: i + 1 <= current ? "#2563EB" : "#E5E7EB",
      width: 10,
      height: 10,
    });
  }

  const spec: any = {
    type: "FRAME",
    name: "OnboardingWizard",
    fillColor: "#FFFFFF",
    strokeColor: "#E5E7EB",
    strokeWeight: 1,
    cornerRadius: 16,
    layout: {
      layoutMode: "VERTICAL",
      primaryAxisSizingMode: "AUTO",
      counterAxisSizingMode: "FIXED",
      paddingTop: 32,
      paddingBottom: 32,
      paddingLeft: 32,
      paddingRight: 32,
      itemSpacing: 20,
    },
    width,
    children: [
      {
        type: "FRAME",
        name: "Progress",
        fillColor: "",
        layout: {
          layoutMode: "HORIZONTAL",
          primaryAxisSizingMode: "AUTO",
          counterAxisSizingMode: "AUTO",
          itemSpacing: 8,
          primaryAxisAlignItems: "CENTER",
          counterAxisAlignItems: "CENTER",
        },
        children: dots,
      },
      textSpec(title, {
        fontSize: 22,
        fontStyle: "Bold",
        fillColor: "#111827",
        name: "Title",
      }),
      textSpec(body, { fontSize: 14, fillColor: "#4B5563", name: "Body" }),
      {
        type: "FRAME",
        name: "Actions",
        fillColor: "",
        layout: {
          layoutMode: "HORIZONTAL",
          primaryAxisSizingMode: "FIXED",
          counterAxisSizingMode: "AUTO",
          itemSpacing: 12,
          primaryAxisAlignItems: "SPACE_BETWEEN",
          counterAxisAlignItems: "CENTER",
          layoutAlign: "STRETCH",
        },
        children: [
          {
            type: "FRAME",
            name: "Back",
            fillColor: "#F3F4F6",
            cornerRadius: 6,
            layout: {
              layoutMode: "HORIZONTAL",
              primaryAxisSizingMode: "AUTO",
              counterAxisSizingMode: "AUTO",
              paddingTop: 10,
              paddingBottom: 10,
              paddingLeft: 16,
              paddingRight: 16,
              itemSpacing: 4,
              primaryAxisAlignItems: "CENTER",
              counterAxisAlignItems: "CENTER",
            },
            children: [
              textSpec(backLabel, {
                fontSize: 14,
                fontStyle: "SemiBold",
                fillColor: "#374151",
                name: "Label",
              }),
            ],
          },
          {
            type: "FRAME",
            name: "Next/Primary",
            fillColor: "#2563EB",
            cornerRadius: 6,
            layout: {
              layoutMode: "HORIZONTAL",
              primaryAxisSizingMode: "AUTO",
              counterAxisSizingMode: "AUTO",
              paddingTop: 10,
              paddingBottom: 10,
              paddingLeft: 16,
              paddingRight: 16,
              itemSpacing: 4,
              primaryAxisAlignItems: "CENTER",
              counterAxisAlignItems: "CENTER",
            },
            children: [
              textSpec(nextLabel, {
                fontSize: 14,
                fontStyle: "SemiBold",
                fillColor: "#FFFFFF",
                name: "Label",
              }),
            ],
          },
        ],
      },
    ],
  };
  return {
    spec,
    notes: [`onboarding-wizard steps=${steps} current=${current}`],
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
  "dashboard-layout": dashboardLayoutTemplate,
  "data-table": dataTableTemplate,
  "form-stacked": formStackedTemplate,
  "empty-state": stateTemplate("empty"),
  "loading-state": stateTemplate("loading"),
  "error-state": stateTemplate("error"),
  "bottom-nav": bottomNavTemplate,
  "onboarding-wizard": onboardingWizardTemplate,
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
