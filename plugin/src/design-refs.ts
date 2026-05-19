// Resolvers for `@name`-style references and INSTANCE overrides used by
// `create_design_from_spec`.  These let AI agents reuse the local design
// system without first round-tripping to fetch concrete Figma IDs.

type StyleKind = "PAINT" | "TEXT" | "EFFECT" | "GRID";

// Trim leading "@", lower-case, collapse internal whitespace so users can
// freely write "@Primary/500", "@ primary/500 ", or "@Primary/500".
const normaliseRef = (raw: string) =>
  raw
    .replace(/^@/, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");

const callStyleApi = async (asyncName: string, syncName: string): Promise<BaseStyle[]> => {
  const fig = figma as any;
  try {
    if (typeof fig[asyncName] === "function") {
      const list = await fig[asyncName]();
      if (Array.isArray(list)) return list;
    }
  } catch (e) {
    // ignore — try the sync API
  }
  try {
    if (typeof fig[syncName] === "function") {
      const list = fig[syncName]();
      if (Array.isArray(list)) return list;
    }
  } catch (e) {
    // ignore — return empty
  }
  return [];
};

const fetchStyles = async (kind: StyleKind): Promise<BaseStyle[]> => {
  switch (kind) {
    case "PAINT":
      return callStyleApi("getLocalPaintStylesAsync", "getLocalPaintStyles");
    case "TEXT":
      return callStyleApi("getLocalTextStylesAsync", "getLocalTextStyles");
    case "EFFECT":
      return callStyleApi("getLocalEffectStylesAsync", "getLocalEffectStyles");
    case "GRID":
      return callStyleApi("getLocalGridStylesAsync", "getLocalGridStyles");
  }
};

// Cache styles by kind so a single spec doesn't repeatedly hit Figma's API.
export const buildStyleIndex = async () => {
  const kinds: StyleKind[] = ["PAINT", "TEXT", "EFFECT", "GRID"];
  const indices: Record<StyleKind, Map<string, string>> = {
    PAINT: new Map(),
    TEXT: new Map(),
    EFFECT: new Map(),
    GRID: new Map(),
  };
  for (const kind of kinds) {
    const styles = await fetchStyles(kind);
    for (const s of styles) indices[kind].set(normaliseRef(s.name), s.id);
  }
  return indices;
};

export type StyleIndex = Awaited<ReturnType<typeof buildStyleIndex>>;

export const resolveStyleRef = (
  index: StyleIndex,
  kind: StyleKind,
  ref: string,
): string | undefined => index[kind].get(normaliseRef(ref));

// Index local components and component sets by lower-cased name.  For sets we
// also expose the default-variant component so `@Button` resolves cleanly
// without forcing the agent to know the full variant suffix.
export const buildComponentIndex = async () => {
  const index = new Map<string, ComponentNode>();
  const walk = (node: any) => {
    if (!node) return;
    if (node.type === "COMPONENT") {
      index.set(normaliseRef(node.name), node);
    } else if (node.type === "COMPONENT_SET") {
      const def = node.defaultVariant as ComponentNode | null;
      if (def) index.set(normaliseRef(node.name), def);
      for (const child of node.children) {
        if (child.type === "COMPONENT") {
          // Allow "@Button/Variant=Primary" to match the variant's full name.
          index.set(normaliseRef(`${node.name}/${child.name}`), child);
        }
      }
    }
    if (Array.isArray(node.children)) for (const c of node.children) walk(c);
  };
  const pages = (figma as any).root?.children;
  if (Array.isArray(pages)) for (const page of pages) walk(page);
  return index;
};

export type ComponentIndex = Awaited<ReturnType<typeof buildComponentIndex>>;

export const resolveComponentRef = (
  index: ComponentIndex,
  ref: string,
): ComponentNode | undefined => index.get(normaliseRef(ref));

// Returns the resolved style ID (or undefined) for a spec value, which may be
// either a literal Figma style ID or an `@name` reference.
export const looksLikeRef = (value: any): value is string =>
  typeof value === "string" && value.startsWith("@");

// Walk a freshly-created instance subtree and resolve overrides keyed by the
// child *name* (or "name>name" path).  Returns a flat lookup so callers can
// match override entries to actual child nodes.
export const indexInstanceChildren = (instance: SceneNode) => {
  const index = new Map<string, SceneNode>();
  const recurse = (node: any, path: string[]) => {
    if (!node || !node.name) return;
    const trail = [...path, node.name];
    index.set(normaliseRef(node.name), node);
    index.set(normaliseRef(trail.join("/")), node);
    if (Array.isArray(node.children)) {
      for (const c of node.children) recurse(c, trail);
    }
  };
  if (Array.isArray((instance as any).children)) {
    for (const c of (instance as any).children) recurse(c, []);
  }
  return index;
};
