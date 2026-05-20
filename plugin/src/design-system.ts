// Default design system — Figma-side seed used by install_default_design_system.
//
// Goal: a single tool call lays down the same Paint / Text / Effect / Grid
// styles, component atoms, and variable collection that the design_strategy
// and complex_ui_workflow prompts assume exist. After this runs, an AI agent
// can use @Devin/Primary/500 or component: "@Devin/Button/Primary" without
// having to first design the system itself.
//
// Everything is namespaced (default "Devin/") and idempotent — re-running
// the tool returns the existing IDs instead of creating duplicates. The
// uninstall tool only removes nodes inside the namespace, so user-authored
// styles outside the namespace are safe.

import { makeSolidPaint, hexToRgb } from "./write-helpers";
import { loadFontWithFallback } from "./fonts";

const DEFAULT_NAMESPACE = "Devin";

type SeedReport = {
  namespace: string;
  paintStyles: Array<{ id: string; name: string; created: boolean }>;
  textStyles: Array<{ id: string; name: string; created: boolean }>;
  effectStyles: Array<{ id: string; name: string; created: boolean }>;
  gridStyles: Array<{ id: string; name: string; created: boolean }>;
  components: Array<{ id: string; name: string; created: boolean }>;
  variableCollections: Array<{
    id: string;
    name: string;
    created: boolean;
    modes: string[];
    variables: Array<{ id: string; name: string; created: boolean }>;
  }>;
  warnings: string[];
};

const ns = (namespace: string, suffix: string) => `${namespace}/${suffix}`;

// ----------------------------------------------------- PAINT STYLES

interface PaintSeed {
  name: string;
  hex: string;
  description: string;
}

const PAINT_SEEDS: PaintSeed[] = [
  // Brand
  { name: "Primary/500", hex: "#2563EB", description: "Brand primary action." },
  { name: "Primary/600", hex: "#1D4ED8", description: "Primary hover." },
  { name: "Primary/700", hex: "#1E40AF", description: "Primary pressed." },
  // Surfaces
  { name: "Surface/Background", hex: "#F9FAFB", description: "Page background." },
  { name: "Surface/Card", hex: "#FFFFFF", description: "Card surface." },
  { name: "Surface/CardHover", hex: "#F3F4F6", description: "Card hover surface." },
  // Text
  { name: "Text/Primary", hex: "#111827", description: "Default body text." },
  { name: "Text/Secondary", hex: "#4B5563", description: "Muted text." },
  { name: "Text/Muted", hex: "#9CA3AF", description: "Placeholder / disabled text." },
  { name: "Text/Inverse", hex: "#FFFFFF", description: "Text on colored backgrounds." },
  // Borders
  { name: "Border/Subtle", hex: "#E5E7EB", description: "Default border." },
  { name: "Border/Strong", hex: "#9CA3AF", description: "Emphasised border." },
  // Status
  { name: "Status/Success", hex: "#10B981", description: "Success state." },
  { name: "Status/Warning", hex: "#F59E0B", description: "Warning state." },
  { name: "Status/Danger", hex: "#DC2626", description: "Destructive state." },
  { name: "Status/Info", hex: "#3B82F6", description: "Informational state." },
];

const ensurePaintStyles = async (
  namespace: string,
): Promise<{ list: SeedReport["paintStyles"]; byName: Map<string, PaintStyle> }> => {
  const existing = await figma.getLocalPaintStylesAsync();
  const byName = new Map<string, PaintStyle>();
  for (const s of existing) byName.set(s.name, s);

  const out: SeedReport["paintStyles"] = [];
  for (const seed of PAINT_SEEDS) {
    const fullName = ns(namespace, seed.name);
    const found = byName.get(fullName);
    if (found) {
      out.push({ id: found.id, name: fullName, created: false });
      continue;
    }
    const style = figma.createPaintStyle();
    style.name = fullName;
    style.paints = [makeSolidPaint(seed.hex)];
    style.description = seed.description;
    byName.set(fullName, style);
    out.push({ id: style.id, name: fullName, created: true });
  }
  return { list: out, byName };
};

// ----------------------------------------------------- TEXT STYLES

interface TextSeed {
  name: string;
  fontFamily: string;
  fontStyle: string;
  fontSize: number;
  lineHeight?: number;
  description: string;
}

const TEXT_SEEDS: TextSeed[] = [
  { name: "Display/Large", fontFamily: "Inter", fontStyle: "Bold", fontSize: 56, lineHeight: 64, description: "Hero display." },
  { name: "Heading/H1", fontFamily: "Inter", fontStyle: "SemiBold", fontSize: 36, lineHeight: 44, description: "Page H1." },
  { name: "Heading/H2", fontFamily: "Inter", fontStyle: "SemiBold", fontSize: 28, lineHeight: 36, description: "Section H2." },
  { name: "Heading/H3", fontFamily: "Inter", fontStyle: "SemiBold", fontSize: 22, lineHeight: 28, description: "Subsection H3." },
  { name: "Heading/H4", fontFamily: "Inter", fontStyle: "SemiBold", fontSize: 18, lineHeight: 24, description: "Card title." },
  { name: "Body/Regular", fontFamily: "Inter", fontStyle: "Regular", fontSize: 14, lineHeight: 20, description: "Default body." },
  { name: "Body/Bold", fontFamily: "Inter", fontStyle: "Bold", fontSize: 14, lineHeight: 20, description: "Emphasised body." },
  { name: "Caption", fontFamily: "Inter", fontStyle: "Regular", fontSize: 12, lineHeight: 16, description: "Small caption." },
  { name: "Code/Mono", fontFamily: "JetBrains Mono", fontStyle: "Regular", fontSize: 13, lineHeight: 20, description: "Code block." },
];

const ensureTextStyles = async (
  namespace: string,
): Promise<{ list: SeedReport["textStyles"]; warnings: string[] }> => {
  const existing = await figma.getLocalTextStylesAsync();
  const byName = new Map<string, TextStyle>();
  for (const s of existing) byName.set(s.name, s);

  const out: SeedReport["textStyles"] = [];
  const warnings: string[] = [];
  for (const seed of TEXT_SEEDS) {
    const fullName = ns(namespace, seed.name);
    const found = byName.get(fullName);
    if (found) {
      out.push({ id: found.id, name: fullName, created: false });
      continue;
    }
    const font = await loadFontWithFallback(seed.fontFamily, seed.fontStyle);
    if (font.fallbackUsed) warnings.push(font.message);
    const style = figma.createTextStyle();
    style.name = fullName;
    style.fontName = font.fontName;
    style.fontSize = seed.fontSize;
    if (seed.lineHeight) {
      style.lineHeight = { value: seed.lineHeight, unit: "PIXELS" };
    }
    style.description = seed.description;
    out.push({ id: style.id, name: fullName, created: true });
  }
  return { list: out, warnings };
};

// ----------------------------------------------------- EFFECT STYLES

interface EffectSeed {
  name: string;
  effect: Effect;
  description: string;
}

const EFFECT_SEEDS: EffectSeed[] = [
  {
    name: "Shadow/Card",
    effect: {
      type: "DROP_SHADOW",
      color: { r: 0, g: 0, b: 0, a: 0.08 },
      offset: { x: 0, y: 4 },
      radius: 8,
      spread: 0,
      visible: true,
      blendMode: "NORMAL",
    },
    description: "Subtle card shadow.",
  },
  {
    name: "Shadow/Modal",
    effect: {
      type: "DROP_SHADOW",
      color: { r: 0, g: 0, b: 0, a: 0.18 },
      offset: { x: 0, y: 12 },
      radius: 24,
      spread: 0,
      visible: true,
      blendMode: "NORMAL",
    },
    description: "Elevated modal shadow.",
  },
  {
    name: "Glow/Focus",
    effect: {
      type: "DROP_SHADOW",
      color: { r: 0.15, g: 0.39, b: 0.92, a: 0.35 },
      offset: { x: 0, y: 0 },
      radius: 0,
      spread: 4,
      visible: true,
      blendMode: "NORMAL",
    },
    description: "Focus ring.",
  },
];

const ensureEffectStyles = async (
  namespace: string,
): Promise<SeedReport["effectStyles"]> => {
  const existing = await figma.getLocalEffectStylesAsync();
  const byName = new Map<string, EffectStyle>();
  for (const s of existing) byName.set(s.name, s);

  const out: SeedReport["effectStyles"] = [];
  for (const seed of EFFECT_SEEDS) {
    const fullName = ns(namespace, seed.name);
    const found = byName.get(fullName);
    if (found) {
      out.push({ id: found.id, name: fullName, created: false });
      continue;
    }
    const style = figma.createEffectStyle();
    style.name = fullName;
    style.effects = [seed.effect];
    style.description = seed.description;
    out.push({ id: style.id, name: fullName, created: true });
  }
  return out;
};

// ----------------------------------------------------- GRID STYLES

const GRID_SEEDS = [
  { name: "12 Col Web", grid: { pattern: "COLUMNS" as const, count: 12, gutterSize: 24, offset: 24, alignment: "STRETCH" as const, visible: true } },
  { name: "4 Col Mobile", grid: { pattern: "COLUMNS" as const, count: 4, gutterSize: 16, offset: 16, alignment: "STRETCH" as const, visible: true } },
  { name: "8pt Baseline", grid: { pattern: "ROWS" as const, count: 100, gutterSize: 0, sectionSize: 8, offset: 0, alignment: "MIN" as const, visible: true } as any },
];

const ensureGridStyles = async (
  namespace: string,
): Promise<SeedReport["gridStyles"]> => {
  const existing = await figma.getLocalGridStylesAsync();
  const byName = new Map<string, GridStyle>();
  for (const s of existing) byName.set(s.name, s);

  const out: SeedReport["gridStyles"] = [];
  for (const seed of GRID_SEEDS) {
    const fullName = ns(namespace, seed.name);
    const found = byName.get(fullName);
    if (found) {
      out.push({ id: found.id, name: fullName, created: false });
      continue;
    }
    const style = figma.createGridStyle();
    style.name = fullName;
    style.layoutGrids = [seed.grid as LayoutGrid];
    out.push({ id: style.id, name: fullName, created: true });
  }
  return out;
};

// ----------------------------------------------------- COMPONENT ATOMS

interface ComponentSeed {
  name: string;
  build: (namespace: string) => Promise<ComponentNode>;
}

const buildButtonComponent = (
  variant: "Primary" | "Secondary" | "Ghost",
): ComponentSeed["build"] => async (_namespace: string) => {
  const palette =
    variant === "Primary"
      ? { fill: "#2563EB", text: "#FFFFFF" }
      : variant === "Secondary"
        ? { fill: "#F3F4F6", text: "#111827" }
        : { fill: undefined as string | undefined, text: "#2563EB" };

  const component = figma.createComponent();
  component.layoutMode = "HORIZONTAL";
  component.primaryAxisSizingMode = "AUTO";
  component.counterAxisSizingMode = "AUTO";
  component.primaryAxisAlignItems = "CENTER";
  component.counterAxisAlignItems = "CENTER";
  component.paddingLeft = 16;
  component.paddingRight = 16;
  component.paddingTop = 8;
  component.paddingBottom = 8;
  component.itemSpacing = 8;
  component.cornerRadius = 6;
  if (palette.fill) {
    component.fills = [makeSolidPaint(palette.fill)];
  } else {
    component.fills = [];
  }

  const font = await loadFontWithFallback("Inter", "Medium");
  const text = figma.createText();
  text.fontName = font.fontName;
  text.fontSize = 14;
  text.characters = "Button";
  text.fills = [makeSolidPaint(palette.text)];
  component.appendChild(text);

  return component;
};

const buildInputComponent: ComponentSeed["build"] = async () => {
  const component = figma.createComponent();
  component.layoutMode = "HORIZONTAL";
  component.primaryAxisSizingMode = "FIXED";
  component.counterAxisSizingMode = "AUTO";
  component.counterAxisAlignItems = "CENTER";
  component.paddingLeft = 12;
  component.paddingRight = 12;
  component.paddingTop = 10;
  component.paddingBottom = 10;
  component.itemSpacing = 8;
  component.cornerRadius = 6;
  component.resize(320, component.height);
  component.fills = [makeSolidPaint("#FFFFFF")];
  component.strokes = [makeSolidPaint("#D1D5DB")];
  component.strokeWeight = 1;

  const font = await loadFontWithFallback("Inter", "Regular");
  const placeholder = figma.createText();
  placeholder.fontName = font.fontName;
  placeholder.fontSize = 14;
  placeholder.characters = "Placeholder";
  placeholder.fills = [makeSolidPaint("#9CA3AF")];
  component.appendChild(placeholder);

  return component;
};

const buildCardComponent: ComponentSeed["build"] = async () => {
  const component = figma.createComponent();
  component.layoutMode = "VERTICAL";
  component.primaryAxisSizingMode = "AUTO";
  component.counterAxisSizingMode = "FIXED";
  component.paddingTop = 20;
  component.paddingBottom = 20;
  component.paddingLeft = 20;
  component.paddingRight = 20;
  component.itemSpacing = 12;
  component.cornerRadius = 12;
  component.resize(320, component.height);
  component.fills = [makeSolidPaint("#FFFFFF")];
  component.strokes = [makeSolidPaint("#E5E7EB")];
  component.strokeWeight = 1;

  const titleFont = await loadFontWithFallback("Inter", "SemiBold");
  const title = figma.createText();
  title.fontName = titleFont.fontName;
  title.fontSize = 18;
  title.characters = "Card title";
  title.fills = [makeSolidPaint("#111827")];
  component.appendChild(title);

  const bodyFont = await loadFontWithFallback("Inter", "Regular");
  const body = figma.createText();
  body.fontName = bodyFont.fontName;
  body.fontSize = 14;
  body.characters = "Short description of the card content.";
  body.fills = [makeSolidPaint("#4B5563")];
  component.appendChild(body);

  return component;
};

const buildAvatarComponent: ComponentSeed["build"] = async () => {
  const component = figma.createComponent();
  component.resize(40, 40);
  component.cornerRadius = 20;
  component.fills = [makeSolidPaint("#E5E7EB")];

  const font = await loadFontWithFallback("Inter", "Medium");
  const initials = figma.createText();
  initials.fontName = font.fontName;
  initials.fontSize = 14;
  initials.characters = "AB";
  initials.textAlignHorizontal = "CENTER";
  initials.textAlignVertical = "CENTER";
  initials.fills = [makeSolidPaint("#374151")];
  initials.resize(40, 40);
  initials.x = 0;
  initials.y = 0;
  component.appendChild(initials);
  return component;
};

const buildTagComponent: ComponentSeed["build"] = async () => {
  const component = figma.createComponent();
  component.layoutMode = "HORIZONTAL";
  component.primaryAxisSizingMode = "AUTO";
  component.counterAxisSizingMode = "AUTO";
  component.primaryAxisAlignItems = "CENTER";
  component.counterAxisAlignItems = "CENTER";
  component.paddingLeft = 8;
  component.paddingRight = 8;
  component.paddingTop = 2;
  component.paddingBottom = 2;
  component.cornerRadius = 999;
  component.fills = [makeSolidPaint("#E0E7FF")];

  const font = await loadFontWithFallback("Inter", "Medium");
  const label = figma.createText();
  label.fontName = font.fontName;
  label.fontSize = 12;
  label.characters = "Tag";
  label.fills = [makeSolidPaint("#3730A3")];
  component.appendChild(label);
  return component;
};

const COMPONENT_SEEDS: ComponentSeed[] = [
  { name: "Button/Primary", build: buildButtonComponent("Primary") },
  { name: "Button/Secondary", build: buildButtonComponent("Secondary") },
  { name: "Button/Ghost", build: buildButtonComponent("Ghost") },
  { name: "Input", build: buildInputComponent },
  { name: "Card", build: buildCardComponent },
  { name: "Avatar", build: buildAvatarComponent },
  { name: "Tag", build: buildTagComponent },
];

const ensureComponents = async (
  namespace: string,
  parentPage: PageNode,
  storageX: number,
  storageY: number,
): Promise<SeedReport["components"]> => {
  // Walk the document once to find existing components in our namespace.
  const seen = new Map<string, ComponentNode>();
  const walk = (node: BaseNode) => {
    if (node.type === "COMPONENT" && node.name && node.name.startsWith(`${namespace}/`)) {
      seen.set(node.name, node as ComponentNode);
    }
    if ("children" in node) {
      for (const c of (node as any).children) walk(c);
    }
  };
  for (const page of figma.root.children) walk(page);

  const out: SeedReport["components"] = [];
  let cursorX = storageX;
  for (const seed of COMPONENT_SEEDS) {
    const fullName = ns(namespace, seed.name);
    const found = seen.get(fullName);
    if (found) {
      out.push({ id: found.id, name: fullName, created: false });
      continue;
    }
    const component = await seed.build(namespace);
    component.name = fullName;
    component.x = cursorX;
    component.y = storageY;
    cursorX += component.width + 24;
    parentPage.appendChild(component);
    out.push({ id: component.id, name: fullName, created: true });
  }
  return out;
};

// ----------------------------------------------------- VARIABLE COLLECTION

interface VariableSeed {
  name: string;
  light: string;
  dark: string;
}

const VAR_SEEDS: VariableSeed[] = [
  { name: "color/bg",        light: "#F9FAFB", dark: "#0B1220" },
  { name: "color/surface",   light: "#FFFFFF", dark: "#111827" },
  { name: "color/text",      light: "#111827", dark: "#F9FAFB" },
  { name: "color/text-muted",light: "#4B5563", dark: "#9CA3AF" },
  { name: "color/border",    light: "#E5E7EB", dark: "#1F2937" },
  { name: "color/primary",   light: "#2563EB", dark: "#3B82F6" },
];

const ensureVariableCollection = async (
  namespace: string,
): Promise<{ entry: SeedReport["variableCollections"][number]; warnings: string[] }> => {
  const warnings: string[] = [];
  const collectionName = ns(namespace, "Tokens");
  const allCollections = await figma.variables.getLocalVariableCollectionsAsync();
  let collection = allCollections.find((c) => c.name === collectionName);
  const created = !collection;
  if (!collection) {
    collection = figma.variables.createVariableCollection(collectionName);
    try {
      collection.renameMode(collection.modes[0].modeId, "Light");
    } catch (e) {
      // Renaming the default mode is non-essential — it can fail on some
      // file states with a no-op rename. Ignore and proceed.
    }
  }
  // Try to add a Dark mode. Figma Free plan caps collections at 1 mode, so
  // addMode() throws "in addMode: Limited to 1 modes only" — catch that and
  // fall back to a single-mode collection where Light and Dark resolve to
  // the same modeId. Variable values are then only set once.
  let darkMode = collection.modes.find((m) => m.name === "Dark");
  let multiModeAvailable = !!darkMode;
  if (!darkMode) {
    try {
      const darkModeId = collection.addMode("Dark");
      darkMode = { modeId: darkModeId, name: "Dark" };
      multiModeAvailable = true;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      warnings.push(
        `Variable collection '${collectionName}': could not add 'Dark' mode (${msg}). ` +
        `Falling back to a single-mode collection — typical on Figma Free plans ` +
        `which cap a collection at 1 mode. Variables will only have a 'Light' value.`,
      );
      // Fall back to the only available mode.
      darkMode = collection.modes[0];
      multiModeAvailable = false;
    }
  }
  const lightMode = collection.modes.find((m) => m.name === "Light") || collection.modes[0];

  const existingVars = await Promise.all(
    collection.variableIds.map((id) => figma.variables.getVariableByIdAsync(id)),
  );
  const byName = new Map<string, Variable>();
  for (const v of existingVars) if (v) byName.set(v.name, v);

  const variables: SeedReport["variableCollections"][number]["variables"] = [];
  for (const seed of VAR_SEEDS) {
    let v = byName.get(seed.name);
    let vCreated = false;
    if (!v) {
      v = figma.variables.createVariable(seed.name, collection, "COLOR");
      vCreated = true;
    }
    const lightRgb = hexToRgb(seed.light);
    v.setValueForMode(lightMode.modeId, { r: lightRgb.r, g: lightRgb.g, b: lightRgb.b, a: lightRgb.a });
    // Only set a separate Dark value if we actually got a second mode —
    // setting the same modeId twice is harmless but wastes a Figma roundtrip.
    if (multiModeAvailable && darkMode.modeId !== lightMode.modeId) {
      const darkRgb = hexToRgb(seed.dark);
      v.setValueForMode(darkMode.modeId, { r: darkRgb.r, g: darkRgb.g, b: darkRgb.b, a: darkRgb.a });
    }
    variables.push({ id: v.id, name: seed.name, created: vCreated });
  }

  return {
    entry: {
      id: collection.id,
      name: collectionName,
      created,
      modes: collection.modes.map((m) => m.name),
      variables,
    },
    warnings,
  };
};

// ----------------------------------------------------- PUBLIC API

export const installDefaultDesignSystem = async (
  params: { namespace?: string } = {},
): Promise<SeedReport> => {
  const namespace = params.namespace || DEFAULT_NAMESPACE;
  const warnings: string[] = [];

  // Storage page for the new components (one off-screen area on the current
  // page is fine — users can move them later).
  const currentPage = figma.currentPage;
  // Place new components below current bounding to avoid overlapping work.
  let storageY = 0;
  for (const child of currentPage.children) {
    if ("y" in child && "height" in (child as any)) {
      const c: any = child;
      storageY = Math.max(storageY, c.y + c.height);
    }
  }
  storageY += 80;

  const paintRes = await ensurePaintStyles(namespace);
  const textRes = await ensureTextStyles(namespace);
  warnings.push(...textRes.warnings);
  const effectRes = await ensureEffectStyles(namespace);
  const gridRes = await ensureGridStyles(namespace);
  const componentRes = await ensureComponents(namespace, currentPage, 0, storageY);

  // Variables are isolated in their own try/catch: an unrelated Figma API
  // failure (e.g. Free-plan mode limits, account permission issues) must NOT
  // wipe out the paint/text/effect/grid/component install we already did.
  let variableEntry: SeedReport["variableCollections"][number] = {
    id: "",
    name: ns(namespace, "Tokens"),
    created: false,
    modes: [],
    variables: [],
  };
  try {
    const variableRes = await ensureVariableCollection(namespace);
    warnings.push(...variableRes.warnings);
    variableEntry = variableRes.entry;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    warnings.push(
      `Variable collection install skipped: ${msg}. Paint/text/effect/grid/` +
        `component styles were created successfully and are usable on their own.`,
    );
  }

  figma.commitUndo();

  return {
    namespace,
    paintStyles: paintRes.list,
    textStyles: textRes.list,
    effectStyles: effectRes,
    gridStyles: gridRes,
    components: componentRes,
    variableCollections: [variableEntry],
    warnings,
  };
};

export const listDefaultDesignSystem = async (
  params: { namespace?: string } = {},
): Promise<SeedReport> => {
  const namespace = params.namespace || DEFAULT_NAMESPACE;
  const prefix = `${namespace}/`;
  const warnings: string[] = [];

  const paintStyles: SeedReport["paintStyles"] = (await figma.getLocalPaintStylesAsync())
    .filter((s) => s.name.startsWith(prefix))
    .map((s) => ({ id: s.id, name: s.name, created: false }));
  const textStyles: SeedReport["textStyles"] = (await figma.getLocalTextStylesAsync())
    .filter((s) => s.name.startsWith(prefix))
    .map((s) => ({ id: s.id, name: s.name, created: false }));
  const effectStyles: SeedReport["effectStyles"] = (await figma.getLocalEffectStylesAsync())
    .filter((s) => s.name.startsWith(prefix))
    .map((s) => ({ id: s.id, name: s.name, created: false }));
  const gridStyles: SeedReport["gridStyles"] = (await figma.getLocalGridStylesAsync())
    .filter((s) => s.name.startsWith(prefix))
    .map((s) => ({ id: s.id, name: s.name, created: false }));

  const components: SeedReport["components"] = [];
  const walk = (node: BaseNode) => {
    if (node.type === "COMPONENT" && node.name && node.name.startsWith(prefix)) {
      components.push({ id: node.id, name: node.name, created: false });
    }
    if ("children" in node) {
      for (const c of (node as any).children) walk(c);
    }
  };
  for (const page of figma.root.children) walk(page);

  const allCollections = await figma.variables.getLocalVariableCollectionsAsync();
  const collections = allCollections.filter((c) => c.name.startsWith(prefix));
  const variableCollections: SeedReport["variableCollections"] = [];
  for (const c of collections) {
    const vars = await Promise.all(
      c.variableIds.map((id) => figma.variables.getVariableByIdAsync(id)),
    );
    variableCollections.push({
      id: c.id,
      name: c.name,
      created: false,
      modes: c.modes.map((m) => m.name),
      variables: vars
        .filter((v): v is Variable => v != null)
        .map((v) => ({ id: v.id, name: v.name, created: false })),
    });
  }

  return {
    namespace,
    paintStyles,
    textStyles,
    effectStyles,
    gridStyles,
    components,
    variableCollections,
    warnings,
  };
};

export const uninstallDefaultDesignSystem = async (
  params: { namespace?: string } = {},
): Promise<{
  namespace: string;
  removed: {
    paintStyles: number;
    textStyles: number;
    effectStyles: number;
    gridStyles: number;
    components: number;
    variableCollections: number;
  };
}> => {
  const namespace = params.namespace || DEFAULT_NAMESPACE;
  const prefix = `${namespace}/`;
  const counts = {
    paintStyles: 0,
    textStyles: 0,
    effectStyles: 0,
    gridStyles: 0,
    components: 0,
    variableCollections: 0,
  };

  // Snapshot each list before mutating — Figma's getLocal*Async may return the
  // live array in some bridge implementations, which would skip entries if we
  // remove during iteration.
  for (const s of [...(await figma.getLocalPaintStylesAsync())]) {
    if (s.name.startsWith(prefix)) {
      s.remove();
      counts.paintStyles++;
    }
  }
  for (const s of [...(await figma.getLocalTextStylesAsync())]) {
    if (s.name.startsWith(prefix)) {
      s.remove();
      counts.textStyles++;
    }
  }
  for (const s of [...(await figma.getLocalEffectStylesAsync())]) {
    if (s.name.startsWith(prefix)) {
      s.remove();
      counts.effectStyles++;
    }
  }
  for (const s of [...(await figma.getLocalGridStylesAsync())]) {
    if (s.name.startsWith(prefix)) {
      s.remove();
      counts.gridStyles++;
    }
  }

  const removeComponent = (node: BaseNode) => {
    if (node.type === "COMPONENT" && node.name && node.name.startsWith(prefix)) {
      (node as ComponentNode).remove();
      counts.components++;
      return;
    }
    if ("children" in node) {
      for (const c of [...(node as any).children]) removeComponent(c);
    }
  };
  for (const page of figma.root.children) removeComponent(page);

  for (const c of [...(await figma.variables.getLocalVariableCollectionsAsync())]) {
    if (c.name.startsWith(prefix)) {
      c.remove();
      counts.variableCollections++;
    }
  }
  figma.commitUndo();
  return { namespace, removed: counts };
};
