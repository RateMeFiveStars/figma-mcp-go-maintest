import { describe, it, expect, beforeEach } from "vitest";
import {
  buildStyleIndex,
  resolveStyleRef,
  buildComponentIndex,
  resolveComponentRef,
  looksLikeRef,
  indexInstanceChildren,
} from "./design-refs";

const mockFigmaWith = (overrides: any) => {
  (globalThis as any).figma = {
    root: { children: [] },
    ...overrides,
  };
};

describe("looksLikeRef", () => {
  it("recognises @-prefixed strings", () => {
    expect(looksLikeRef("@Primary/500")).toBe(true);
    expect(looksLikeRef("@")).toBe(true);
  });
  it("rejects non-string and non-@ values", () => {
    expect(looksLikeRef("S:abc")).toBe(false);
    expect(looksLikeRef(42)).toBe(false);
    expect(looksLikeRef(undefined)).toBe(false);
    expect(looksLikeRef(null)).toBe(false);
  });
});

describe("buildStyleIndex + resolveStyleRef", () => {
  beforeEach(() => {
    mockFigmaWith({
      getLocalPaintStyles: () => [
        { id: "S:paint-1", name: "Primary/500" },
        { id: "S:paint-2", name: "Surface/Card" },
      ],
      getLocalTextStyles: () => [{ id: "S:text-1", name: "Heading/H1" }],
      getLocalEffectStyles: () => [],
      getLocalGridStyles: () => [],
    });
  });

  it("resolves paint refs case-insensitively with @ prefix", async () => {
    const idx = await buildStyleIndex();
    expect(resolveStyleRef(idx, "PAINT", "@Primary/500")).toBe("S:paint-1");
    expect(resolveStyleRef(idx, "PAINT", "@primary/500")).toBe("S:paint-1");
    expect(resolveStyleRef(idx, "PAINT", "Surface/Card")).toBe("S:paint-2");
  });

  it("returns undefined for unknown refs", async () => {
    const idx = await buildStyleIndex();
    expect(resolveStyleRef(idx, "PAINT", "@Missing")).toBeUndefined();
    expect(resolveStyleRef(idx, "TEXT", "@Body/Regular")).toBeUndefined();
  });

  it("prefers async API when available", async () => {
    let asyncCalls = 0;
    mockFigmaWith({
      getLocalPaintStylesAsync: async () => {
        asyncCalls += 1;
        return [{ id: "S:async-1", name: "Async/Token" }];
      },
      getLocalPaintStyles: () => [{ id: "S:sync-1", name: "Async/Token" }],
      getLocalTextStyles: () => [],
      getLocalEffectStyles: () => [],
      getLocalGridStyles: () => [],
    });
    const idx = await buildStyleIndex();
    expect(asyncCalls).toBe(1);
    expect(resolveStyleRef(idx, "PAINT", "@Async/Token")).toBe("S:async-1");
  });

  it("returns empty index when style APIs are missing", async () => {
    mockFigmaWith({});
    const idx = await buildStyleIndex();
    expect(resolveStyleRef(idx, "PAINT", "@whatever")).toBeUndefined();
  });
});

describe("buildComponentIndex + resolveComponentRef", () => {
  beforeEach(() => {
    const buttonPrimary = {
      type: "COMPONENT",
      id: "comp:btn-primary",
      name: "Variant=Primary",
    };
    const buttonSecondary = {
      type: "COMPONENT",
      id: "comp:btn-secondary",
      name: "Variant=Secondary",
    };
    const buttonSet = {
      type: "COMPONENT_SET",
      id: "compset:button",
      name: "Button",
      children: [buttonPrimary, buttonSecondary],
      defaultVariant: buttonPrimary,
    };
    const standalone = { type: "COMPONENT", id: "comp:card", name: "Card" };
    mockFigmaWith({
      root: { children: [{ children: [buttonSet, standalone] }] },
    });
  });

  it("indexes standalone components by name", async () => {
    const idx = await buildComponentIndex();
    expect(resolveComponentRef(idx, "@Card")?.id).toBe("comp:card");
  });

  it("resolves a component set to its default variant", async () => {
    const idx = await buildComponentIndex();
    expect(resolveComponentRef(idx, "@Button")?.id).toBe("comp:btn-primary");
  });

  it("resolves variants via the set/variant path", async () => {
    const idx = await buildComponentIndex();
    expect(resolveComponentRef(idx, "@Button/Variant=Secondary")?.id).toBe("comp:btn-secondary");
  });

  it("returns undefined for unknown refs", async () => {
    const idx = await buildComponentIndex();
    expect(resolveComponentRef(idx, "@Missing")).toBeUndefined();
  });
});

describe("indexInstanceChildren", () => {
  it("walks the subtree and indexes children by name + path", () => {
    const instance = {
      name: "Button",
      children: [
        { name: "Icon", children: [] },
        {
          name: "Inner",
          children: [{ name: "Label", children: [] }],
        },
      ],
    } as any;
    const idx = indexInstanceChildren(instance);
    expect(idx.get("icon")?.name).toBe("Icon");
    expect(idx.get("label")?.name).toBe("Label");
    expect(idx.get("inner/label")?.name).toBe("Label");
  });

  it("returns an empty index when the instance has no children", () => {
    const idx = indexInstanceChildren({ name: "Empty" } as any);
    expect(idx.size).toBe(0);
  });
});
