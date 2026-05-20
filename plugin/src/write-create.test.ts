import { describe, it, expect, beforeEach } from "vitest";
import { handleWriteCreateRequest } from "./write-create";

// ── Figma global mock ─────────────────────────────────────────────────────────

let mockNodes: Record<string, any>;
let commitUndoCalled: boolean;
let createdComponents: any[];

const makeRequest = (type: string, nodeIds?: string[], params?: any) => ({
  type,
  requestId: "req-test-1",
  nodeIds: nodeIds ?? [],
  params: params ?? {},
});

beforeEach(() => {
  commitUndoCalled = false;
  createdComponents = [];
  mockNodes = {};
  (globalThis as any).figma = {
    get currentPage() { return { id: "0:1", name: "Page 1", appendChild: () => {} }; },
    getNodeByIdAsync: async (id: string) => mockNodes[id] ?? null,
    createComponent: () => {
      const comp: any = {
        id: "comp:new",
        name: "Component",
        type: "COMPONENT",
        x: 0, y: 0, width: 100, height: 100,
        fills: [], strokes: [], cornerRadius: 0, layoutMode: "NONE",
        children: [] as any[],
        resize(w: number, h: number) { this.width = w; this.height = h; },
        appendChild(child: any) { this.children.push(child); },
      };
      createdComponents.push(comp);
      return comp;
    },
    commitUndo: () => { commitUndoCalled = true; },
    mixed: Symbol("mixed"),
  };
});

// ── create_design_from_spec ──────────────────────────────────────────────────

describe("create_design_from_spec", () => {
  let currentPage: any;
  let loadedFonts: FontName[];
  let nextId: number;

  const makeNode = (type: string, defaults: any = {}) => ({
    id: `${type.toLowerCase()}:${++nextId}`,
    name: type,
    type,
    x: 0,
    y: 0,
    width: defaults.width ?? 100,
    height: defaults.height ?? 100,
    fills: [],
    strokes: [],
    effects: [],
    fillStyleId: "",
    strokeStyleId: "",
    children: [] as any[],
    parent: null,
    resize(w: number, h: number) { this.width = w; this.height = h; },
    resizeWithoutConstraints(w: number, h: number) { this.width = w; this.height = h; },
    appendChild(child: any) { child.parent = this; this.children.push(child); },
    remove() {
      if (!this.parent) return;
      this.parent.children = this.parent.children.filter((child: any) => child !== this);
    },
    ...defaults,
  });

  beforeEach(() => {
    nextId = 0;
    loadedFonts = [];
    currentPage = {
      id: "0:1",
      name: "Page 1",
      type: "PAGE",
      children: [] as any[],
      selection: [] as any[],
      appendChild(child: any) { child.parent = this; this.children.push(child); },
    };

    (globalThis as any).figma = {
      ...(globalThis as any).figma,
      currentPage,
      createFrame: () => makeNode("FRAME"),
      createRectangle: () => makeNode("RECTANGLE"),
      createEllipse: () => makeNode("ELLIPSE"),
      createText: () => makeNode("TEXT", { width: 0, height: 0, characters: "", fontName: null }),
      createImage: () => ({ hash: "image:hash" }),
      createSection: () => makeNode("SECTION", { width: 200, height: 200 }),
      listAvailableFontsAsync: async () => [
        { fontName: { family: "Inter", style: "Semi Bold" } },
        { fontName: { family: "Inter", style: "Regular" } },
      ],
      loadFontAsync: async (font: FontName) => {
        loadedFonts.push(font);
        if (font.style === "SemiBold") throw new Error("missing style");
      },
      viewport: { scrollAndZoomIntoView: () => {} },
    };
  });

  it("creates a complete node tree in one undo step", async () => {
    const res = await handleWriteCreateRequest(makeRequest("create_design_from_spec", [], {
      selectRoot: true,
      root: {
        type: "FRAME",
        ref: "screen",
        name: "Checkout",
        width: 390,
        height: 844,
        fillColor: "#ffffff",
        layout: { layoutMode: "VERTICAL", paddingTop: 24, itemSpacing: 12 },
        children: [
          { type: "RECTANGLE", ref: "hero", name: "Hero", width: 342, height: 160, fillColor: "#0f172a" },
          { type: "TEXT", ref: "title", text: "Pay now", fontStyle: "SemiBold", fontSize: 24, fillColor: "#111827" },
        ],
      },
    }));

    const root = currentPage.children[0];
    expect(root.name).toBe("Checkout");
    expect(root.width).toBe(390);
    expect(root.layoutMode).toBe("VERTICAL");
    expect(root.children).toHaveLength(2);
    expect(root.children[1].characters).toBe("Pay now");
    expect(res?.data.createdCount).toBe(3);
    expect(res?.data.refMap).toEqual({
      screen: root.id,
      hero: root.children[0].id,
      title: root.children[1].id,
    });
    expect(res?.data.warnings[0]).toContain("SemiBold -> Inter Semi Bold");
    expect(currentPage.selection).toEqual([root]);
    expect(commitUndoCalled).toBe(true);
    expect(loadedFonts.map((font) => font.style)).toContain("Semi Bold");
  });

  it("resolves @-name component refs and applies componentProperties + overrides", async () => {
    // Wire up a fake local component the spec can target by name.
    const labelChild = makeNode("TEXT", {
      name: "Label",
      characters: "Default",
      fontName: { family: "Inter", style: "Regular" },
      children: [],
    });
    const iconChild = makeNode("RECTANGLE", { name: "Icon", visible: true });
    const setPropsCalls: any[] = [];
    const instanceTemplate = {
      id: "comp:btn-primary",
      type: "INSTANCE",
      name: "Button",
      width: 120,
      height: 40,
      children: [labelChild, iconChild],
      setProperties(props: any) {
        setPropsCalls.push(props);
      },
      resize() {},
      resizeWithoutConstraints() {},
    };
    const component = {
      type: "COMPONENT",
      id: "comp:btn-primary",
      name: "Button/Primary",
      createInstance: () => instanceTemplate,
    };
    (globalThis as any).figma.root = { children: [{ children: [component] }] };
    (globalThis as any).figma.getLocalPaintStyles = () => [];
    (globalThis as any).figma.getLocalTextStyles = () => [];
    (globalThis as any).figma.getLocalEffectStyles = () => [];
    (globalThis as any).figma.getLocalGridStyles = () => [];
    (globalThis as any).figma.importComponentByKeyAsync = undefined;

    const res = await handleWriteCreateRequest(makeRequest("create_design_from_spec", [], {
      root: {
        type: "FRAME",
        name: "Toolbar",
        children: [
          {
            type: "INSTANCE",
            component: "@Button/Primary",
            componentProperties: { Label: "Save" },
            overrides: {
              Label: { text: "Save now" },
              Icon: { visible: false },
            },
          },
        ],
      },
    }));

    expect(setPropsCalls).toEqual([{ Label: "Save" }]);
    expect(labelChild.characters).toBe("Save now");
    expect(iconChild.visible).toBe(false);
    expect(res?.data.warnings).toEqual([]);
  });

  it("resolves @-name style refs against the local style library", async () => {
    (globalThis as any).figma.root = { children: [{ children: [] }] };
    (globalThis as any).figma.getLocalPaintStyles = () => [
      { id: "S:primary", name: "Primary/500" },
    ];
    (globalThis as any).figma.getLocalTextStyles = () => [];
    (globalThis as any).figma.getLocalEffectStyles = () => [];
    (globalThis as any).figma.getLocalGridStyles = () => [];
    (globalThis as any).figma.importStyleByKeyAsync = async (id: string) => ({ id });

    const res = await handleWriteCreateRequest(makeRequest("create_design_from_spec", [], {
      root: {
        type: "RECTANGLE",
        name: "Surface",
        width: 100,
        height: 100,
        fillStyleId: "@Primary/500",
      },
    }));

    const root = currentPage.children[0];
    expect(root.fillStyleId).toBe("S:primary");
    expect(res?.data.warnings).toEqual([]);
  });

  it("warns when an @-name style ref is unresolved instead of crashing", async () => {
    (globalThis as any).figma.root = { children: [{ children: [] }] };
    (globalThis as any).figma.getLocalPaintStyles = () => [];
    (globalThis as any).figma.getLocalTextStyles = () => [];
    (globalThis as any).figma.getLocalEffectStyles = () => [];
    (globalThis as any).figma.getLocalGridStyles = () => [];

    const res = await handleWriteCreateRequest(makeRequest("create_design_from_spec", [], {
      root: {
        type: "RECTANGLE",
        name: "Surface",
        width: 100,
        height: 100,
        fillStyleId: "@Missing/Style",
      },
    }));

    expect(res?.data.warnings.some((w: string) => w.includes("@Missing/Style"))).toBe(true);
  });

  it("applies smart defaults when the spec leaves common fields blank", async () => {
    const res = await handleWriteCreateRequest(makeRequest("create_design_from_spec", [], {
      root: {
        type: "FRAME",
        name: "Stack",
        layout: { layoutMode: "VERTICAL" },
        children: [
          { type: "TEXT", text: "A" },
          { type: "TEXT", text: "B" },
        ],
      },
    }));

    const notes = res?.data.defaultsApplied as string[] | undefined;
    expect(Array.isArray(notes)).toBe(true);
    expect(notes!.some((n) => n.includes("paddingTop") === false && n.includes("padding"))).toBe(true);
    expect(notes!.some((n) => n.includes("itemSpacing"))).toBe(true);
    // Smart defaults backfilled the auto-layout padding/spacing.
    const root = currentPage.children[currentPage.children.length - 1];
    expect(root.paddingTop).toBe(16);
    expect(root.itemSpacing).toBe(12);
  });

  it("can be opted out of smart defaults", async () => {
    const res = await handleWriteCreateRequest(makeRequest("create_design_from_spec", [], {
      smartDefaults: false,
      root: {
        type: "FRAME",
        name: "Bare",
        layout: { layoutMode: "VERTICAL" },
        children: [
          { type: "RECTANGLE", name: "Box A", width: 40, height: 40 },
          { type: "RECTANGLE", name: "Box B", width: 40, height: 40 },
        ],
      },
    }));

    expect(res?.data.defaultsApplied).toBeUndefined();
    const root = currentPage.children[currentPage.children.length - 1];
    expect(root.paddingTop).toBeFalsy();
    expect(root.itemSpacing).toBeFalsy();
  });

  it("verify=true returns a screenshot and a structured lint pass", async () => {
    const res = await handleWriteCreateRequest(makeRequest("create_design_from_spec", [], {
      verify: true,
      smartDefaults: false,
      root: {
        type: "FRAME",
        name: "Surface",
        width: 200,
        height: 200,
        children: [
          {
            type: "RECTANGLE",
            name: "Overflow",
            width: 100,
            height: 100,
            x: 180,
            y: 0,
            fillColor: "#cccccc",
          },
        ],
      },
    }));

    const verification = res?.data.verification;
    expect(verification).toBeDefined();
    expect(verification.lint.total).toBeGreaterThanOrEqual(1);
    expect(verification.lint.findings.some((f: any) => f.code === "child_off_frame")).toBe(true);
    expect(Array.isArray(verification.lint.fixableCodes)).toBe(true);
  });

  it("replaces a direct child with the same root name when requested", async () => {
    const oldRoot = makeNode("FRAME", { name: "Dashboard" });
    currentPage.appendChild(oldRoot);

    await handleWriteCreateRequest(makeRequest("create_design_from_spec", [], {
      mode: "replace_by_name",
      root: { type: "FRAME", name: "Dashboard", width: 100, height: 100 },
    }));

    expect(currentPage.children).toHaveLength(1);
    expect(currentPage.children[0]).not.toBe(oldRoot);
    expect(currentPage.children[0].name).toBe("Dashboard");
  });

  // ── Regression: stacked-at-corner bug ─────────────────────────────────
  // The real-world AI failure mode: caller hands us a FRAME with children
  // but no layoutMode anywhere. Before the smart-defaults fix the resulting
  // Figma frame had layoutMode=NONE and every child was placed at (0,0),
  // collapsing the entire screen into the top-left corner.
  it("regression: applies auto-layout when AI omits layoutMode so children do not collapse to (0,0)", async () => {
    await handleWriteCreateRequest(
      makeRequest("create_design_from_spec", [], {
        root: {
          type: "FRAME",
          name: "Login",
          width: 1200,
          height: 800,
          children: [
            { type: "TEXT", text: "Sign in" },
            { type: "FRAME", name: "Email field", width: 320, height: 48 },
            { type: "FRAME", name: "Password field", width: 320, height: 48 },
            { type: "FRAME", name: "Submit", width: 320, height: 48 },
          ],
        },
      }),
    );

    const root = currentPage.children[0];
    // The fix forces auto-layout so the frame is no longer free-positioning.
    expect(root.layoutMode).not.toBe("NONE");
    expect(["VERTICAL", "HORIZONTAL"]).toContain(root.layoutMode);
    // Padding + spacing were also filled in so the layout is not glued to
    // the edges with everything kissing each other.
    expect(root.paddingTop).toBe(16);
    expect(root.paddingLeft).toBe(16);
    expect(root.itemSpacing).toBe(12);
    expect(root.children).toHaveLength(4);
  });

  // ── Regression: PR21 — strict Paint / Effect validation broke real specs ─
  // Real-world AI activity log showed two distinct failures:
  //   create_screens: "fills: Expected object, received string at index 0"
  //   create_design_from_spec: "effects: Required blendMode, visible missing"
  // Both shapes are natural for an LLM to emit, and both are now normalized
  // before being handed to the Figma API.
  it("regression: accepts AI shorthand `fills: ['#FFFFFF']` without throwing", async () => {
    await handleWriteCreateRequest(
      makeRequest("create_design_from_spec", [], {
        smartDefaults: false,
        root: {
          type: "FRAME",
          name: "Home Page",
          layoutMode: "VERTICAL",
          width: 1440,
          fills: ["#FFFFFF"],
          children: [
            { type: "FRAME", name: "Header", fills: ["#FFFFFF"], width: 1440, height: 72 },
          ],
        },
      }),
    );

    const root = currentPage.children[0];
    expect(root.fills).toHaveLength(1);
    expect(root.fills[0].type).toBe("SOLID");
    expect(root.fills[0].color.r).toBeCloseTo(1);
    expect(root.fills[0].color.g).toBeCloseTo(1);
    expect(root.fills[0].color.b).toBeCloseTo(1);
    expect(root.children[0].fills[0].type).toBe("SOLID");
  });

  it("regression: accepts DROP_SHADOW effects missing `visible` and `blendMode`", async () => {
    await handleWriteCreateRequest(
      makeRequest("create_design_from_spec", [], {
        smartDefaults: false,
        root: {
          type: "FRAME",
          name: "Header",
          layoutMode: "HORIZONTAL",
          width: 1440,
          height: 72,
          fillColor: "#FFFFFF",
          effects: [
            {
              type: "DROP_SHADOW",
              color: { r: 0, g: 0, b: 0, a: 0.08 },
              offset: { x: 0, y: 2 },
              radius: 8,
            },
          ],
        },
      }),
    );

    const root = currentPage.children[0];
    expect(root.effects).toHaveLength(1);
    expect(root.effects[0].type).toBe("DROP_SHADOW");
    expect(root.effects[0].visible).toBe(true);
    expect(root.effects[0].blendMode).toBe("NORMAL");
    expect(root.effects[0].spread).toBe(0);
  });

  it("regression: accepts string-array strokes the same way as string-array fills", async () => {
    await handleWriteCreateRequest(
      makeRequest("create_design_from_spec", [], {
        smartDefaults: false,
        root: {
          type: "FRAME",
          name: "Card",
          layoutMode: "VERTICAL",
          width: 200,
          height: 100,
          strokes: ["#E5E7EB"],
          strokeWeight: 1,
        },
      }),
    );

    const root = currentPage.children[0];
    expect(root.strokes).toHaveLength(1);
    expect(root.strokes[0].type).toBe("SOLID");
    expect(root.strokes[0].color.r).toBeCloseTo(229 / 255);
  });

  // Verify mode should additionally surface a lint pass so the AI can see
  // that no layout problems were left behind.
  it("regression: verify mode reports clean lint after auto-layout fallback fires", async () => {
    const res = await handleWriteCreateRequest(
      makeRequest("create_design_from_spec", [], {
        verify: true,
        root: {
          type: "FRAME",
          name: "Card",
          width: 320,
          height: 240,
          children: [
            { type: "TEXT", text: "Title" },
            { type: "TEXT", text: "Description" },
            { type: "FRAME", name: "Actions", width: 80, height: 32 },
          ],
        },
      }),
    );
    expect(res?.data?.verification).toBeDefined();
    // No missing_autolayout finding should be present since we forced it.
    const findings = res?.data?.verification?.lint?.findings ?? [];
    const missing = findings.filter(
      (f: any) => f.code === "missing_autolayout",
    );
    expect(missing).toEqual([]);
  });
});

// ── create_component ──────────────────────────────────────────────────────────

describe("create_component", () => {
  const makeParent = () => ({
    id: "0:1",
    children: [] as any[],
    insertChild(_: number, c: any) { this.children.push(c); },
  });

  it("converts a FRAME to a COMPONENT in place", async () => {
    const child = { id: "2:1", type: "RECTANGLE" };
    let frameRemoved = false;
    const parent = makeParent();
    const frame = {
      id: "1:1", name: "Card", type: "FRAME",
      x: 10, y: 20, width: 200, height: 100,
      fills: [{ type: "SOLID" }], strokes: [],
      cornerRadius: 8, layoutMode: "NONE",
      children: [child], parent,
      remove() { frameRemoved = true; },
    };
    parent.children = [frame];
    mockNodes["1:1"] = frame;

    const res = await handleWriteCreateRequest(makeRequest("create_component", ["1:1"]));
    expect(res?.data.type).toBe("COMPONENT");
    expect(createdComponents[0].name).toBe("Card");
    expect(createdComponents[0].cornerRadius).toBe(8);
    expect(createdComponents[0].children).toContain(child);
    expect(frameRemoved).toBe(true);
    expect(commitUndoCalled).toBe(true);
  });

  it("copies frame dimensions", async () => {
    const parent = makeParent();
    const frame = {
      id: "1:1", name: "Banner", type: "FRAME",
      x: 0, y: 0, width: 320, height: 64,
      fills: [], strokes: [], cornerRadius: 0, layoutMode: "NONE",
      children: [], parent,
      remove() {},
    };
    parent.children = [frame];
    mockNodes["1:1"] = frame;

    await handleWriteCreateRequest(makeRequest("create_component", ["1:1"]));
    expect(createdComponents[0].width).toBe(320);
    expect(createdComponents[0].height).toBe(64);
  });

  it("uses custom name when provided", async () => {
    const parent = makeParent();
    const frame = {
      id: "1:1", name: "Frame", type: "FRAME",
      x: 0, y: 0, width: 100, height: 100,
      fills: [], strokes: [], cornerRadius: 0, layoutMode: "NONE",
      children: [], parent,
      remove() {},
    };
    parent.children = [frame];
    mockNodes["1:1"] = frame;

    await handleWriteCreateRequest(makeRequest("create_component", ["1:1"], { name: "Button" }));
    expect(createdComponents[0].name).toBe("Button");
  });

  it("copies auto-layout properties when layoutMode is set", async () => {
    const parent = makeParent();
    const frame = {
      id: "1:1", name: "Row", type: "FRAME",
      x: 0, y: 0, width: 200, height: 48,
      fills: [], strokes: [], cornerRadius: 0,
      layoutMode: "HORIZONTAL",
      paddingTop: 8, paddingRight: 16, paddingBottom: 8, paddingLeft: 16,
      itemSpacing: 12,
      primaryAxisAlignItems: "CENTER",
      counterAxisAlignItems: "CENTER",
      children: [], parent,
      remove() {},
    };
    parent.children = [frame];
    mockNodes["1:1"] = frame;

    await handleWriteCreateRequest(makeRequest("create_component", ["1:1"]));
    const comp = createdComponents[0];
    expect(comp.layoutMode).toBe("HORIZONTAL");
    expect(comp.paddingTop).toBe(8);
    expect(comp.paddingRight).toBe(16);
    expect(comp.itemSpacing).toBe(12);
    expect(comp.primaryAxisAlignItems).toBe("CENTER");
  });

  it("throws when nodeId not found", async () => {
    await expect(
      handleWriteCreateRequest(makeRequest("create_component", ["9:9"]))
    ).rejects.toThrow("Node not found: 9:9");
  });

  it("throws when node is not a FRAME", async () => {
    mockNodes["1:1"] = { id: "1:1", type: "RECTANGLE" };
    await expect(
      handleWriteCreateRequest(makeRequest("create_component", ["1:1"]))
    ).rejects.toThrow("is not a FRAME");
  });

  it("throws when no nodeId provided", async () => {
    await expect(
      handleWriteCreateRequest(makeRequest("create_component", []))
    ).rejects.toThrow("nodeId is required");
  });
});

// ── create_section ────────────────────────────────────────────────────────────

describe("create_section", () => {
  let createdSection: any;

  beforeEach(() => {
    createdSection = null;
    (globalThis as any).figma = {
      ...(globalThis as any).figma,
      currentPage: { id: "0:1", name: "Page 1", appendChild: () => {} },
      createSection: () => {
        createdSection = {
          id: "section:new", name: "Section", type: "SECTION",
          x: 0, y: 0, width: 200, height: 200,
          resizeWithoutConstraints(w: number, h: number) { this.width = w; this.height = h; },
        };
        return createdSection;
      },
    };
  });

  it("creates a section with a name", async () => {
    const res = await handleWriteCreateRequest(makeRequest("create_section", [], { name: "Sprint 1" }));
    expect(createdSection.name).toBe("Sprint 1");
    expect(res?.data.type).toBe("SECTION");
    expect(res?.data.id).toBe("section:new");
    expect(commitUndoCalled).toBe(true);
  });

  it("creates a section at a specific position", async () => {
    const res = await handleWriteCreateRequest(makeRequest("create_section", [], { x: 100, y: 200 }));
    expect(createdSection.x).toBe(100);
    expect(createdSection.y).toBe(200);
  });

  it("creates a section with custom size", async () => {
    await handleWriteCreateRequest(makeRequest("create_section", [], { width: 800, height: 600 }));
    expect(createdSection.width).toBe(800);
    expect(createdSection.height).toBe(600);
  });

  it("creates a section with default values when no params given", async () => {
    const res = await handleWriteCreateRequest(makeRequest("create_section", [], {}));
    expect(res?.data.id).toBe("section:new");
  });
});
