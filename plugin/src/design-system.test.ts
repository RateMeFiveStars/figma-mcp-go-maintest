import { describe, it, expect, beforeEach } from "vitest";
import {
  installDefaultDesignSystem,
  listDefaultDesignSystem,
  uninstallDefaultDesignSystem,
} from "./design-system";

// Lightweight Figma stub — captures created styles/components/variables so we
// can assert on the seed behaviour without booting a real Figma instance.

type FakeNode = {
  id: string;
  name: string;
  type?: string;
  paints?: any[];
  fontName?: any;
  fontSize?: number;
  lineHeight?: any;
  effects?: any[];
  layoutGrids?: any[];
  description?: string;
  width?: number;
  height?: number;
  cornerRadius?: number;
  fills?: any[];
  strokes?: any[];
  strokeWeight?: number;
  characters?: string;
  layoutMode?: string;
  primaryAxisSizingMode?: string;
  counterAxisSizingMode?: string;
  primaryAxisAlignItems?: string;
  counterAxisAlignItems?: string;
  paddingTop?: number;
  paddingBottom?: number;
  paddingLeft?: number;
  paddingRight?: number;
  itemSpacing?: number;
  textAlignHorizontal?: string;
  textAlignVertical?: string;
  children?: FakeNode[];
  resize?: (w: number, h: number) => void;
  appendChild?: (n: FakeNode) => void;
  remove?: () => void;
  x?: number;
  y?: number;
};

let idCounter = 0;
const nextId = (prefix: string) => `${prefix}:${++idCounter}`;

const paintStyles: FakeNode[] = [];
const textStyles: FakeNode[] = [];
const effectStyles: FakeNode[] = [];
const gridStyles: FakeNode[] = [];
const currentPage: FakeNode = {
  id: "1:0",
  name: "Page 1",
  children: [],
  appendChild(n: FakeNode) {
    this.children!.push(n);
  },
};

const variableCollections: any[] = [];

const makeStub = (kind: string, list: FakeNode[]): FakeNode => {
  const node: FakeNode = {
    id: nextId(kind),
    name: "",
    paints: [],
    fontName: { family: "Inter", style: "Regular" },
    fontSize: 12,
    effects: [],
    layoutGrids: [],
    remove() {
      const idx = list.indexOf(node);
      if (idx >= 0) list.splice(idx, 1);
    },
  };
  list.push(node);
  return node;
};

const makeComponent = (parent: FakeNode): FakeNode => {
  const node: FakeNode = {
    id: nextId("comp"),
    name: "",
    type: "COMPONENT",
    children: [],
    width: 100,
    height: 40,
    fills: [],
    strokes: [],
    cornerRadius: 0,
    resize(w: number, h: number) {
      this.width = w;
      this.height = h;
    },
    appendChild(n: FakeNode) {
      this.children!.push(n);
    },
    remove() {
      const idx = parent.children!.indexOf(node);
      if (idx >= 0) parent.children!.splice(idx, 1);
    },
  };
  return node;
};

const makeText = (): FakeNode => ({
  id: nextId("text"),
  name: "text",
  type: "TEXT",
  characters: "",
  fontName: { family: "Inter", style: "Regular" },
  fontSize: 14,
  fills: [],
  resize(w: number, h: number) {
    this.width = w;
    this.height = h;
  },
});

beforeEach(() => {
  idCounter = 0;
  paintStyles.length = 0;
  textStyles.length = 0;
  effectStyles.length = 0;
  gridStyles.length = 0;
  currentPage.children = [];
  variableCollections.length = 0;

  (globalThis as any).figma = {
    root: { children: [currentPage] },
    currentPage,
    commitUndo: () => {},
    createPaintStyle: () => makeStub("paint", paintStyles),
    createTextStyle: () => makeStub("text-style", textStyles),
    createEffectStyle: () => makeStub("effect", effectStyles),
    createGridStyle: () => makeStub("grid", gridStyles),
    createComponent: () => makeComponent(currentPage),
    createText: () => makeText(),
    getLocalPaintStylesAsync: async () => paintStyles,
    getLocalTextStylesAsync: async () => textStyles,
    getLocalEffectStylesAsync: async () => effectStyles,
    getLocalGridStylesAsync: async () => gridStyles,
    loadFontAsync: async () => {},
    variables: {
      getLocalVariableCollectionsAsync: async () => variableCollections,
      getVariableCollectionByIdAsync: async (id: string) =>
        variableCollections.find((c) => c.id === id) ?? null,
      getVariableByIdAsync: async (id: string) => {
        for (const c of variableCollections) {
          const v = c._variables.find((v: any) => v.id === id);
          if (v) return v;
        }
        return null;
      },
      createVariableCollection: (name: string) => {
        const modeId = nextId("mode");
        const collection: any = {
          id: nextId("col"),
          name,
          modes: [{ modeId, name: "Mode 1" }],
          _variables: [],
          variableIds: [] as string[],
          renameMode(id: string, newName: string) {
            const m = this.modes.find((m: any) => m.modeId === id);
            if (m) m.name = newName;
          },
          addMode(newName: string) {
            const newModeId = nextId("mode");
            this.modes.push({ modeId: newModeId, name: newName });
            return newModeId;
          },
          remove() {
            const idx = variableCollections.indexOf(collection);
            if (idx >= 0) variableCollections.splice(idx, 1);
          },
        };
        variableCollections.push(collection);
        return collection;
      },
      createVariable: (name: string, collection: any, _type: string) => {
        const variable: any = {
          id: nextId("var"),
          name,
          resolvedType: "COLOR",
          valuesByMode: {} as Record<string, any>,
          setValueForMode(modeId: string, value: any) {
            this.valuesByMode[modeId] = value;
          },
        };
        collection._variables.push(variable);
        collection.variableIds.push(variable.id);
        return variable;
      },
    },
  };
});

describe("installDefaultDesignSystem", () => {
  it("creates the full default seed in a fresh file", async () => {
    const report = await installDefaultDesignSystem();
    expect(report.namespace).toBe("Devin");
    expect(report.paintStyles.length).toBeGreaterThanOrEqual(15);
    expect(report.textStyles.length).toBeGreaterThanOrEqual(8);
    expect(report.effectStyles.length).toBeGreaterThanOrEqual(3);
    expect(report.gridStyles.length).toBeGreaterThanOrEqual(2);
    expect(report.components.length).toBeGreaterThanOrEqual(7);
    expect(report.variableCollections.length).toBe(1);
    const tokens = report.variableCollections[0];
    expect(tokens.modes).toContain("Light");
    expect(tokens.modes).toContain("Dark");
    expect(tokens.variables.length).toBeGreaterThanOrEqual(6);
    expect(report.paintStyles.every((s) => s.created)).toBe(true);
  });

  it("namespaces every entry under the supplied prefix", async () => {
    const report = await installDefaultDesignSystem({ namespace: "Acme" });
    for (const p of report.paintStyles) expect(p.name.startsWith("Acme/")).toBe(true);
    for (const t of report.textStyles) expect(t.name.startsWith("Acme/")).toBe(true);
    for (const c of report.components) expect(c.name.startsWith("Acme/")).toBe(true);
    expect(report.variableCollections[0].name).toBe("Acme/Tokens");
  });

  it("is idempotent — second install returns existing IDs and creates nothing new", async () => {
    const first = await installDefaultDesignSystem();
    const paintCount = paintStyles.length;
    const compCount = currentPage.children!.length;

    const second = await installDefaultDesignSystem();
    expect(paintStyles.length).toBe(paintCount);
    expect(currentPage.children!.length).toBe(compCount);
    expect(second.paintStyles.every((s) => !s.created)).toBe(true);
    expect(second.components.every((c) => !c.created)).toBe(true);

    const firstIds = first.paintStyles.map((s) => s.id).sort();
    const secondIds = second.paintStyles.map((s) => s.id).sort();
    expect(secondIds).toEqual(firstIds);
  });

  it("seeds light + dark values for every variable", async () => {
    const report = await installDefaultDesignSystem();
    const collection = variableCollections[0];
    expect(collection._variables.length).toBeGreaterThanOrEqual(6);
    const lightModeId = collection.modes.find((m: any) => m.name === "Light").modeId;
    const darkModeId = collection.modes.find((m: any) => m.name === "Dark").modeId;
    for (const v of collection._variables) {
      expect(v.valuesByMode[lightModeId]).toBeDefined();
      expect(v.valuesByMode[darkModeId]).toBeDefined();
    }
    expect(report.warnings).toEqual(expect.any(Array));
  });

  it("regression (Figma Free plan): when addMode throws 'Limited to 1 modes only', install still succeeds with paint/text/effect/grid/component styles created and only a single-mode variable collection", async () => {
    // Patch the existing figma stub so createVariableCollection returns a
    // collection whose addMode() throws the exact error Figma uses on Free
    // plan files. Other surfaces are untouched.
    const realCreateVariableCollection = (globalThis as any).figma.variables.createVariableCollection;
    (globalThis as any).figma.variables.createVariableCollection = (name: string) => {
      const collection = realCreateVariableCollection(name);
      collection.addMode = () => {
        throw new Error("in addMode: Limited to 1 modes only");
      };
      return collection;
    };

    const report = await installDefaultDesignSystem();

    // The paint/text/effect/grid/component styles must STILL be installed —
    // failing to add a second variable mode must not abort the whole seed.
    expect(report.paintStyles.length).toBeGreaterThan(0);
    expect(report.textStyles.length).toBeGreaterThan(0);
    expect(report.effectStyles.length).toBeGreaterThan(0);
    expect(report.gridStyles.length).toBeGreaterThan(0);
    expect(report.components.length).toBeGreaterThan(0);

    // The variable collection itself was created with a single mode.
    expect(report.variableCollections).toHaveLength(1);
    expect(report.variableCollections[0].modes.length).toBe(1);

    // A clear warning is surfaced so the AI knows what happened.
    const text = report.warnings.join("\n");
    expect(text).toMatch(/Limited to 1 modes only|single-mode|Free plan/i);
  });
});

describe("listDefaultDesignSystem", () => {
  it("returns empty lists when no seed has been installed", async () => {
    const report = await listDefaultDesignSystem();
    expect(report.paintStyles).toHaveLength(0);
    expect(report.textStyles).toHaveLength(0);
    expect(report.components).toHaveLength(0);
    expect(report.variableCollections).toHaveLength(0);
  });

  it("filters to entries whose name starts with the namespace", async () => {
    await installDefaultDesignSystem({ namespace: "MyTeam" });
    // Add a non-namespaced style — it should not appear in the listing.
    const noise = makeStub("paint", paintStyles);
    noise.name = "Random/Noise";

    const report = await listDefaultDesignSystem({ namespace: "MyTeam" });
    expect(report.paintStyles.every((p) => p.name.startsWith("MyTeam/"))).toBe(true);
    expect(report.paintStyles.find((p) => p.name === "Random/Noise")).toBeUndefined();
    expect(report.components.length).toBeGreaterThan(0);
    expect(report.variableCollections).toHaveLength(1);
  });
});

describe("uninstallDefaultDesignSystem", () => {
  it("removes only entries whose name starts with the namespace", async () => {
    await installDefaultDesignSystem();
    // Add an unrelated paint style + collection.
    const noise = makeStub("paint", paintStyles);
    noise.name = "Other/Color";
    // Need to provide the same mock createVariableCollection used during install
    // — push a dummy collection directly.
    variableCollections.push({
      id: "col:noise",
      name: "Other/Tokens",
      modes: [],
      _variables: [],
      variableIds: [],
      remove() {
        const idx = variableCollections.indexOf(this);
        if (idx >= 0) variableCollections.splice(idx, 1);
      },
    });

    const result = await uninstallDefaultDesignSystem();
    expect(result.namespace).toBe("Devin");
    expect(result.removed.paintStyles).toBeGreaterThanOrEqual(15);
    expect(result.removed.components).toBeGreaterThanOrEqual(7);
    expect(result.removed.variableCollections).toBe(1);

    // Noise survived.
    expect(paintStyles.find((p) => p.name === "Other/Color")).toBeDefined();
    expect(variableCollections.find((c) => c.name === "Other/Tokens")).toBeDefined();
  });
});
