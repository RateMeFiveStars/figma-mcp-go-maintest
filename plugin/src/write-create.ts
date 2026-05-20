import { getBounds } from "./serializers";
import {
  makeSolidPaint,
  makeGradientPaint,
  getParentNode,
  base64ToBytes,
  applyAutoLayout,
  applyTextProperties,
  applyLayoutChildProps,
  buildLayoutGrids,
  applyStrokeAdvanced,
  applyTextResize,
  normalizePaintArray,
  normalizeEffectArray,
} from "./write-helpers";
import { loadFontWithFallback } from "./fonts";
import {
  buildStyleIndex,
  buildComponentIndex,
  resolveStyleRef,
  resolveComponentRef,
  looksLikeRef,
  indexInstanceChildren,
  type StyleIndex,
  type ComponentIndex,
} from "./design-refs";
import { applySmartDefaults } from "./smart-defaults";
import { lintTree } from "./lint-engine";
import { expandTemplate, TEMPLATE_NAMES } from "./templates";
import {
  buildResponsiveSpecs,
  BREAKPOINTS,
  type Breakpoint,
} from "./responsive";
import { importBrand } from "./brand-import";
import {
  installDefaultDesignSystem,
  listDefaultDesignSystem,
  uninstallDefaultDesignSystem,
} from "./design-system";

type DesignSpecContext = {
  refMap: Record<string, string>;
  warnings: string[];
  createdCount: number;
  styleIndex?: StyleIndex;
  componentIndex?: ComponentIndex;
};

// Resolve a style reference, mutating the spec in-place so the existing
// importStyleByKeyAsync code-path keeps working.  Warns when a ref does not
// match anything in the local library.
const resolveStyleField = (
  spec: any,
  field: string,
  kind: "PAINT" | "TEXT" | "EFFECT" | "GRID",
  ctx: DesignSpecContext,
) => {
  const value = spec[field];
  if (!looksLikeRef(value) || !ctx.styleIndex) return;
  const id = resolveStyleRef(ctx.styleIndex, kind, value);
  if (id) {
    spec[field] = id;
  } else {
    ctx.warnings.push(`Style ref ${value} did not match any local ${kind} style`);
    delete spec[field];
  }
};

const hasChildren = (node: any): node is ChildrenMixin & BaseNode =>
  node && typeof node.appendChild === "function";

const bytesToBase64 = (bytes: Uint8Array) => {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triplet = (a << 16) | (b << 8) | c;
    out += chars[(triplet >> 18) & 63];
    out += chars[(triplet >> 12) & 63];
    out += i + 1 < bytes.length ? chars[(triplet >> 6) & 63] : "=";
    out += i + 2 < bytes.length ? chars[triplet & 63] : "=";
  }
  return out;
};

const resizeNode = (node: any, spec: any, defaultWidth: number, defaultHeight: number) => {
  const width = spec.width != null ? Number(spec.width) : defaultWidth;
  const height = spec.height != null ? Number(spec.height) : defaultHeight;
  if (typeof node.resizeWithoutConstraints === "function") {
    node.resizeWithoutConstraints(width, height);
  } else if (typeof node.resize === "function") {
    node.resize(width, height);
  }
};

const applyPaints = async (node: any, spec: any, ctx?: DesignSpecContext) => {
  if (ctx) {
    resolveStyleField(spec, "fillStyleId", "PAINT", ctx);
    resolveStyleField(spec, "strokeStyleId", "PAINT", ctx);
  }
  if ("fillStyleId" in node && spec.fillStyleId) {
    try {
      const style = await figma.importStyleByKeyAsync(spec.fillStyleId) || figma.getStyleById(spec.fillStyleId);
      if (style) node.fillStyleId = style.id;
    } catch (e) {
      console.warn("Failed to apply fillStyleId", e);
    }
  } else if ("fills" in node) {
    if (Array.isArray(spec.fills)) {
      // Accept the natural AI shorthand `fills: ["#FFFFFF"]` and the long
      // form `fills: [{type:"SOLID", color:{r,g,b}}]`. normalizePaintArray
      // also backfills missing `visible` / `blendMode` so Figma's strict
      // Paint validator does not reject otherwise valid colors.
      node.fills = normalizePaintArray(spec.fills);
    } else if (spec.gradient && spec.type !== "IMAGE") {
      node.fills = [makeGradientPaint(spec.gradient)];
    } else if (spec.fillColor && spec.type !== "IMAGE") {
      node.fills = [makeSolidPaint(spec.fillColor, spec.fillOpacity)];
    }
  }

  if ("strokeStyleId" in node && spec.strokeStyleId) {
    try {
      const style = await figma.importStyleByKeyAsync(spec.strokeStyleId) || figma.getStyleById(spec.strokeStyleId);
      if (style) node.strokeStyleId = style.id;
    } catch (e) {
      console.warn("Failed to apply strokeStyleId", e);
    }
  } else if ("strokes" in node) {
    if (Array.isArray(spec.strokes)) {
      node.strokes = normalizePaintArray(spec.strokes);
    } else if (spec.strokeColor) {
      node.strokes = [makeSolidPaint(spec.strokeColor, spec.strokeOpacity)];
    }
  }
  if (spec.strokeWeight != null && "strokeWeight" in node) {
    node.strokeWeight = Number(spec.strokeWeight);
  }
  applyStrokeAdvanced(node, spec);
};

const applyNodeProperties = (node: any, spec: any, ctx?: DesignSpecContext) => {
  if (spec.name) node.name = spec.name;
  if (spec.x != null && "x" in node) node.x = Number(spec.x);
  if (spec.y != null && "y" in node) node.y = Number(spec.y);
  if (spec.opacity != null && "opacity" in node) node.opacity = Number(spec.opacity);
  if (spec.visible != null && "visible" in node) node.visible = Boolean(spec.visible);
  if (spec.rotation != null && "rotation" in node) node.rotation = Number(spec.rotation);
  if (spec.cornerRadius != null && "cornerRadius" in node) node.cornerRadius = Number(spec.cornerRadius);
  if (spec.constraints && "constraints" in node) node.constraints = spec.constraints;
  if (Array.isArray(spec.effects) && "effects" in node) {
    // normalizeEffectArray backfills `visible` / `blendMode` / `spread` etc.
    // so Figma does not reject DROP_SHADOW entries that the AI sent in their
    // minimal natural form.
    node.effects = normalizeEffectArray(spec.effects);
  }
  // Paints need await now, so we return a promise
  return applyPaints(node, spec, ctx);
};

const applyLayoutChild = (node: any, spec: any) => {
  applyLayoutChildProps(node, spec.layoutChild);
};

const createSceneNode = async (spec: any, ctx: DesignSpecContext): Promise<any> => {
  switch (spec.type) {
    case "FRAME": {
      const frame = figma.createFrame();
      resizeNode(frame, spec, 100, 100);
      await applyNodeProperties(frame, spec, ctx);
      applyAutoLayout(frame, spec.layout || spec);
      if (Array.isArray(spec.layoutGrids) && spec.layoutGrids.length > 0) {
        try {
          frame.layoutGrids = buildLayoutGrids(spec.layoutGrids);
        } catch (e) {
          ctx.warnings.push(
            `Failed to apply layoutGrids on ${frame.name || frame.id}: ${
              e instanceof Error ? e.message : String(e)
            }`
          );
        }
      }
      return frame;
    }

    case "RECTANGLE": {
      const rect = figma.createRectangle();
      resizeNode(rect, spec, 100, 100);
      await applyNodeProperties(rect, spec, ctx);
      return rect;
    }

    case "ELLIPSE": {
      const ellipse = figma.createEllipse();
      resizeNode(ellipse, spec, 100, 100);
      await applyNodeProperties(ellipse, spec, ctx);
      return ellipse;
    }

    case "TEXT": {
      const font = await loadFontWithFallback(spec.fontFamily || "Inter", spec.fontStyle || "Regular");
      const textNode = figma.createText();
      textNode.fontName = font.fontName;
      if (spec.fontSize != null) textNode.fontSize = Number(spec.fontSize);
      textNode.characters = spec.text || "";
      if (spec.width != null || spec.height != null) {
        resizeNode(textNode, spec, textNode.width || 100, textNode.height || 24);
      }
      await applyNodeProperties(textNode, spec, ctx);
      resolveStyleField(spec, "textStyleId", "TEXT", ctx);

      if (spec.textStyleId) {
        try {
          const style = await figma.importStyleByKeyAsync(spec.textStyleId) || figma.getStyleById(spec.textStyleId);
          if (style) textNode.textStyleId = style.id;
        } catch (e) {
          console.warn("Failed to apply textStyleId", e);
          applyTextProperties(textNode, spec);
        }
      } else {
        applyTextProperties(textNode, spec);
      }
      applyTextResize(textNode, spec);

      if (font.fallbackUsed && font.message) ctx.warnings.push(font.message);
      return textNode;
    }

    case "LINE": {
      const line = figma.createLine();
      if (spec.width != null) line.resize(Number(spec.width), 0);
      await applyNodeProperties(line, spec, ctx);
      return line;
    }

    case "IMAGE": {
      if (!spec.imageData) throw new Error("imageData (base64) is required for IMAGE nodes");
      const image = figma.createImage(base64ToBytes(spec.imageData));
      const rect = figma.createRectangle();
      resizeNode(rect, spec, 200, 200);
      rect.fills = [{ type: "IMAGE", imageHash: image.hash, scaleMode: spec.scaleMode || "FILL" }];
      await applyNodeProperties(rect, spec, ctx);
      return rect;
    }

    case "INSTANCE": {
      let component: any = null;
      if (spec.componentKey && typeof (figma as any).importComponentByKeyAsync === "function") {
        component = await (figma as any).importComponentByKeyAsync(spec.componentKey);
      } else if (spec.componentId) {
        component = await figma.getNodeByIdAsync(spec.componentId);
      } else if (looksLikeRef(spec.component) && ctx.componentIndex) {
        component = resolveComponentRef(ctx.componentIndex, spec.component);
        if (!component) {
          ctx.warnings.push(`Component ref ${spec.component} did not match any local component`);
        }
      }
      if (!component || typeof component.createInstance !== "function") {
        throw new Error(
          "INSTANCE nodes require a valid componentId, componentKey, or @name component reference"
        );
      }
      const instance = component.createInstance();
      if (spec.width != null || spec.height != null) {
        resizeNode(instance, spec, instance.width || 100, instance.height || 100);
      }
      await applyNodeProperties(instance, spec, ctx);

      if (spec.componentProperties && typeof instance.setProperties === "function") {
        try {
          instance.setProperties(spec.componentProperties);
        } catch (e) {
          ctx.warnings.push(
            `Failed to apply componentProperties on ${instance.name || instance.id}: ${
              e instanceof Error ? e.message : String(e)
            }`
          );
        }
      }

      if (spec.overrides && typeof spec.overrides === "object") {
        await applyInstanceOverrides(instance, spec.overrides, ctx);
      }
      return instance;
    }

    case "SECTION": {
      const section = figma.createSection();
      if (spec.width != null || spec.height != null) {
        resizeNode(section, spec, section.width || 200, section.height || 200);
      }
      applyNodeProperties(section, spec, ctx);
      return section;
    }

    default:
      throw new Error(`Unsupported design spec node type: ${spec.type}`);
  }
};

// Walk a freshly created INSTANCE subtree and apply spec overrides keyed by
// child name (or "name/name" path).  Each override is a partial design-spec
// node — only its leaf properties are applied, NOT its `type` (an instance
// child cannot be retyped).  Children of the override are recursed into
// matching child nodes.
const applyInstanceOverrides = async (
  instance: any,
  overrides: Record<string, any>,
  ctx: DesignSpecContext,
) => {
  const index = indexInstanceChildren(instance);
  for (const [key, override] of Object.entries(overrides)) {
    if (!override || typeof override !== "object") continue;
    const child = index.get(
      key.replace(/^@/, "").trim().toLowerCase().replace(/\s+/g, " "),
    );
    if (!child) {
      ctx.warnings.push(`Override target '${key}' did not match any child of instance ${instance.name}`);
      continue;
    }
    // TEXT overrides need the font loaded before changing characters.
    if (child.type === "TEXT" && override.text != null) {
      const fontName = (child as TextNode).fontName;
      const wantFamily =
        override.fontFamily ||
        (fontName !== figma.mixed ? fontName.family : "Inter");
      const wantStyle =
        override.fontStyle ||
        (fontName !== figma.mixed ? fontName.style : "Regular");
      const font = await loadFontWithFallback(wantFamily, wantStyle);
      if (override.fontFamily || override.fontStyle) (child as TextNode).fontName = font.fontName;
      (child as TextNode).characters = String(override.text);
      if (font.fallbackUsed && font.message) ctx.warnings.push(font.message);
    }
    if (child.type === "TEXT") applyTextProperties(child as TextNode, override);
    if (override.visible != null && "visible" in child) (child as any).visible = Boolean(override.visible);
    if (override.opacity != null && "opacity" in child) (child as any).opacity = Number(override.opacity);
    await applyPaints(child, override, ctx);
    applyStrokeAdvanced(child, override);
    applyLayoutChildProps(child, override.layoutChild);
    if (override.children && typeof override.children === "object" && !Array.isArray(override.children)) {
      await applyInstanceOverrides(child, override.children as Record<string, any>, ctx);
    }
  }
};

const createNodeFromSpec = async (spec: any, parent: any, ctx: DesignSpecContext): Promise<any> => {
  const node = await createSceneNode(spec, ctx);
  if (!hasChildren(parent)) throw new Error(`Parent ${parent?.id || "(unknown)"} cannot have children`);
  parent.appendChild(node);
  applyLayoutChild(node, spec);

  ctx.createdCount += 1;
  if (spec.ref) ctx.refMap[spec.ref] = node.id;

  const children = Array.isArray(spec.children) ? spec.children : [];
  if (children.length > 0 && !hasChildren(node)) {
    throw new Error(`Node ${node.id} (${node.type}) cannot have children`);
  }
  for (const child of children) {
    await createNodeFromSpec(child, node, ctx);
  }
  return node;
};

const removeDirectChildByName = (parent: any, name: string) => {
  if (!name || !Array.isArray(parent.children)) return false;
  const match = parent.children.find((child: any) => child.name === name);
  if (!match || typeof match.remove !== "function") return false;
  match.remove();
  return true;
};

export const handleWriteCreateRequest = async (request: any) => {
  switch (request.type) {
    case "create_design_from_spec": {
      const p = request.params || {};
      if (!p.root || typeof p.root !== "object") throw new Error("root is required");
      const parent = await getParentNode(p.parentId);
      if (p.mode === "replace_by_name" && p.root.name) {
        removeDirectChildByName(parent, p.root.name);
      }

      // Smart defaults — fill in obvious missing fields before creation so
      // weaker models don't have to specify every attribute. Defaults are
      // opt-out via { smartDefaults: false }.
      const enableDefaults = p.smartDefaults !== false;
      const defaultsNotes: string[] = [];
      if (enableDefaults) {
        const res = applySmartDefaults(p.root, p.smartDefaultsOptions || {});
        defaultsNotes.push(...res.notes);
      }

      const ctx: DesignSpecContext = {
        refMap: {},
        warnings: [],
        createdCount: 0,
        styleIndex: await buildStyleIndex(),
        componentIndex: await buildComponentIndex(),
      };
      const root = await createNodeFromSpec(p.root, parent, ctx);

      if (p.selectRoot && "selection" in figma.currentPage) {
        figma.currentPage.selection = [root as SceneNode];
      }
      if (p.scrollToRoot && (figma as any).viewport?.scrollAndZoomIntoView) {
        (figma as any).viewport.scrollAndZoomIntoView([root]);
      }

      let preview: any;
      if (p.preview && typeof (root as any).exportAsync === "function") {
        const bytes = await (root as any).exportAsync({ format: "PNG" });
        preview = { format: "PNG", bytes: bytes.length, base64: bytesToBase64(bytes) };
      }

      // Verify mode — auto-screenshot + auto-lint after creation so the AI
      // gets immediate visual + structural feedback without follow-up RPCs.
      let verification: any;
      if (p.verify) {
        let screenshot: any;
        if (typeof (root as any).exportAsync === "function") {
          const bytes = await (root as any).exportAsync({ format: "PNG" });
          screenshot = {
            format: "PNG",
            bytes: bytes.length,
            base64: bytesToBase64(bytes),
          };
        }
        const findings = lintTree(root);
        const bySeverity = findings.reduce<Record<string, number>>((acc, f) => {
          acc[f.severity] = (acc[f.severity] || 0) + 1;
          return acc;
        }, {});
        verification = {
          screenshot,
          lint: {
            total: findings.length,
            bySeverity,
            fixableCodes: Array.from(
              new Set(findings.filter((f) => f.fixable).map((f) => f.code)),
            ),
            findings,
          },
        };
      }

      figma.commitUndo();
      return {
        type: request.type,
        requestId: request.requestId,
        data: {
          rootId: root.id,
          name: root.name,
          type: root.type,
          bounds: getBounds(root),
          createdCount: ctx.createdCount,
          refMap: ctx.refMap,
          warnings: ctx.warnings,
          ...(defaultsNotes.length > 0 ? { defaultsApplied: defaultsNotes } : {}),
          ...(preview ? { preview } : {}),
          ...(verification ? { verification } : {}),
        },
      };
    }

    case "create_from_template": {
      const p = request.params || {};
      if (!p.template || typeof p.template !== "string") {
        throw new Error(
          `template is required. Available: ${TEMPLATE_NAMES.join(", ")}.`,
        );
      }
      const expanded = expandTemplate(p.template, p.props || {});
      // Reuse the full create_design_from_spec pipeline so smart defaults,
      // verify mode, @Name refs, and lint all keep working — just forward the
      // expanded spec and any caller-supplied flags.
      const forwarded: any = {
        ...request,
        type: "create_design_from_spec",
        params: {
          parentId: p.parentId,
          mode: p.mode,
          selectRoot: p.selectRoot,
          scrollToRoot: p.scrollToRoot,
          preview: p.preview,
          verify: p.verify,
          smartDefaults: p.smartDefaults,
          smartDefaultsOptions: p.smartDefaultsOptions,
          root: expanded.spec,
        },
      };
      const result = await handleWriteCreateRequest(forwarded);
      if (!result) return result;
      return {
        ...result,
        type: request.type,
        data: {
          ...result.data,
          template: p.template,
          templateNotes: expanded.notes,
        },
      };
    }

    case "create_responsive_screens": {
      const p = request.params || {};
      if (!p.spec || typeof p.spec !== "object") {
        throw new Error("spec is required for create_responsive_screens");
      }
      const breakpoints: Breakpoint[] = Array.isArray(p.breakpoints)
        ? p.breakpoints.filter(
            (b: any): b is Breakpoint =>
              typeof b === "string" && b in BREAKPOINTS,
          )
        : ["mobile", "tablet", "desktop"];
      if (breakpoints.length === 0) {
        throw new Error(
          `breakpoints array contained no valid entries. Valid: ${Object.keys(BREAKPOINTS).join(", ")}`,
        );
      }
      const built = buildResponsiveSpecs(p.spec, breakpoints);
      const created: Array<{
        breakpoint: Breakpoint;
        rootId: string;
        rootName: string;
        width: number;
        height: number;
        verification?: any;
      }> = [];
      for (const { breakpoint, spec } of built) {
        const forwarded: any = {
          ...request,
          type: "create_design_from_spec",
          params: {
            parentId: p.parentId,
            mode: p.mode,
            selectRoot: false,
            scrollToRoot: false,
            preview: p.preview,
            verify: p.verify,
            smartDefaults: p.smartDefaults,
            smartDefaultsOptions: p.smartDefaultsOptions,
            root: spec,
          },
        };
        const result = await handleWriteCreateRequest(forwarded);
        if (!result || !result.data) continue;
        created.push({
          breakpoint,
          rootId: result.data.rootId,
          rootName: result.data.rootName,
          width: BREAKPOINTS[breakpoint].width,
          height: BREAKPOINTS[breakpoint].height,
          ...(result.data.verification
            ? { verification: result.data.verification }
            : {}),
        });
      }
      return {
        type: request.type,
        requestId: request.requestId,
        data: {
          breakpoints: created,
          summary: {
            total: created.length,
            requested: breakpoints.length,
          },
        },
      };
    }

    case "create_screens": {
      const p = request.params || {};
      if (!Array.isArray(p.screens) || p.screens.length === 0) {
        throw new Error(
          "screens[] is required and must contain at least one { name, spec } entry",
        );
      }
      const parent = await getParentNode(p.parentId);

      // Compute a starting x for auto-arrange so screens don't stack on
      // top of each other.  We start to the right of the rightmost child
      // already in the parent (falling back to 0) and add `gap` between
      // each new screen.
      const arrange = p.arrange !== false; // default true
      const gap = typeof p.gap === "number" && p.gap >= 0 ? p.gap : 80;
      let cursorX = 0;
      let baseY = 0;
      if (arrange && "children" in (parent as any)) {
        const children: SceneNode[] = (parent as any).children || [];
        for (const c of children) {
          const cx = (c as any).x || 0;
          const cw = (c as any).width || 0;
          if (cx + cw > cursorX) cursorX = cx + cw;
          if ((c as any).y && (c as any).y < baseY) baseY = (c as any).y;
        }
        if (cursorX > 0) cursorX += gap;
      }

      const created: Array<{
        index: number;
        name: string;
        rootId: string;
        rootName: string;
        type: string;
        bounds: any;
        verification?: any;
        warnings?: string[];
        defaultsApplied?: string[];
      }> = [];
      const allWarnings: string[] = [];
      const sharedRefMap: Record<string, string> = {};

      for (let i = 0; i < p.screens.length; i++) {
        const entry = p.screens[i];
        if (!entry || typeof entry !== "object" || !entry.spec) {
          throw new Error(
            `screens[${i}] must be an object containing { name, spec }`,
          );
        }
        // The caller can override per-screen, otherwise inherit batch flags.
        const screenSpec = { ...entry.spec };
        if (entry.name && !screenSpec.name) screenSpec.name = entry.name;
        const forwarded: any = {
          ...request,
          type: "create_design_from_spec",
          params: {
            parentId: p.parentId,
            mode: entry.mode ?? p.mode,
            selectRoot: false,
            scrollToRoot: false,
            preview: false,
            verify: p.verify === true,
            smartDefaults: p.smartDefaults,
            smartDefaultsOptions: p.smartDefaultsOptions,
            root: screenSpec,
          },
        };
        const result = await handleWriteCreateRequest(forwarded);
        if (!result || !result.data) continue;
        // Merge refMap so later screens can reference earlier ones by
        // temporary spec ID — caller can wire cross-screen links.
        if (result.data.refMap) {
          for (const k of Object.keys(result.data.refMap)) {
            sharedRefMap[k] = result.data.refMap[k];
          }
        }
        if (Array.isArray(result.data.warnings)) {
          for (const w of result.data.warnings) allWarnings.push(w);
        }
        const root = (await figma.getNodeByIdAsync(result.data.rootId)) as any;
        if (arrange && root && typeof root.x === "number") {
          root.x = cursorX;
          root.y = baseY;
          cursorX += (root.width || 0) + gap;
        }
        created.push({
          index: i,
          name: entry.name || result.data.name,
          rootId: result.data.rootId,
          rootName: result.data.name,
          type: result.data.type,
          bounds: result.data.bounds,
          ...(result.data.verification
            ? { verification: result.data.verification }
            : {}),
          ...(result.data.defaultsApplied
            ? { defaultsApplied: result.data.defaultsApplied }
            : {}),
        });
      }

      figma.commitUndo();
      return {
        type: request.type,
        requestId: request.requestId,
        data: {
          screens: created,
          summary: {
            total: created.length,
            requested: p.screens.length,
            warnings: allWarnings.length,
            arranged: arrange,
            gap,
          },
          refMap: sharedRefMap,
          ...(allWarnings.length > 0 ? { warnings: allWarnings } : {}),
        },
      };
    }

    case "import_brand": {
      const p = request.params || {};
      const report = await importBrand({
        namespace: p.namespace,
        primary: p.primary,
        secondary: p.secondary,
        accent: p.accent,
        fontFamily: p.fontFamily,
        fontFamilyMono: p.fontFamilyMono,
        neutralHue: p.neutralHue,
      });
      return {
        type: request.type,
        requestId: request.requestId,
        data: report,
      };
    }

    case "install_default_design_system": {
      const p = request.params || {};
      const report = await installDefaultDesignSystem({ namespace: p.namespace });
      return {
        type: request.type,
        requestId: request.requestId,
        data: report,
      };
    }

    case "list_default_design_system": {
      const p = request.params || {};
      const report = await listDefaultDesignSystem({ namespace: p.namespace });
      return {
        type: request.type,
        requestId: request.requestId,
        data: report,
      };
    }

    case "uninstall_default_design_system": {
      const p = request.params || {};
      const report = await uninstallDefaultDesignSystem({ namespace: p.namespace });
      return {
        type: request.type,
        requestId: request.requestId,
        data: report,
      };
    }

    case "create_frame": {
      const p = request.params || {};
      const parent = await getParentNode(p.parentId);
      const frame = figma.createFrame();
      frame.resize(p.width || 100, p.height || 100);
      frame.x = p.x != null ? p.x : 0;
      frame.y = p.y != null ? p.y : 0;
      if (p.name) frame.name = p.name;
      if (p.fillColor) frame.fills = [makeSolidPaint(p.fillColor)];
      applyAutoLayout(frame, p);
      (parent as any).appendChild(frame);
      figma.commitUndo();
      return {
        type: request.type,
        requestId: request.requestId,
        data: { id: frame.id, name: frame.name, type: frame.type, bounds: getBounds(frame) },
      };
    }

    case "create_rectangle": {
      const p = request.params || {};
      const parent = await getParentNode(p.parentId);
      const rect = figma.createRectangle();
      rect.resize(p.width || 100, p.height || 100);
      rect.x = p.x != null ? p.x : 0;
      rect.y = p.y != null ? p.y : 0;
      if (p.name) rect.name = p.name;
      if (p.fillColor) rect.fills = [makeSolidPaint(p.fillColor)];
      if (p.cornerRadius != null) rect.cornerRadius = p.cornerRadius;
      (parent as any).appendChild(rect);
      figma.commitUndo();
      return {
        type: request.type,
        requestId: request.requestId,
        data: { id: rect.id, name: rect.name, type: rect.type, bounds: getBounds(rect) },
      };
    }

    case "create_ellipse": {
      const p = request.params || {};
      const parent = await getParentNode(p.parentId);
      const ellipse = figma.createEllipse();
      ellipse.resize(p.width || 100, p.height || 100);
      ellipse.x = p.x != null ? p.x : 0;
      ellipse.y = p.y != null ? p.y : 0;
      if (p.name) ellipse.name = p.name;
      if (p.fillColor) ellipse.fills = [makeSolidPaint(p.fillColor)];
      (parent as any).appendChild(ellipse);
      figma.commitUndo();
      return {
        type: request.type,
        requestId: request.requestId,
        data: { id: ellipse.id, name: ellipse.name, type: ellipse.type, bounds: getBounds(ellipse) },
      };
    }

    case "create_text": {
      const p = request.params || {};
      const parent = await getParentNode(p.parentId);
      const fontFamily = p.fontFamily || "Inter";
      const fontStyle = p.fontStyle || "Regular";
      const font = await loadFontWithFallback(fontFamily, fontStyle);
      const textNode = figma.createText();
      textNode.fontName = font.fontName;
      if (p.fontSize != null) textNode.fontSize = Number(p.fontSize);
      textNode.characters = p.text || "";
      textNode.x = p.x != null ? p.x : 0;
      textNode.y = p.y != null ? p.y : 0;
      if (p.name) textNode.name = p.name;
      if (p.fillColor) textNode.fills = [makeSolidPaint(p.fillColor)];
      applyTextProperties(textNode, p);
      (parent as any).appendChild(textNode);
      figma.commitUndo();
      return {
        type: request.type,
        requestId: request.requestId,
        data: {
          id: textNode.id,
          name: textNode.name,
          type: textNode.type,
          bounds: getBounds(textNode),
          ...(font.fallbackUsed ? { warning: font.message } : {}),
        },
      };
    }

    case "import_image": {
      const p = request.params || {};
      if (!p.imageData) throw new Error("imageData (base64) is required");
      const parent = await getParentNode(p.parentId);
      const bytes = base64ToBytes(p.imageData);
      const image = figma.createImage(bytes);
      const rect = figma.createRectangle();
      rect.resize(p.width || 200, p.height || 200);
      rect.x = p.x != null ? p.x : 0;
      rect.y = p.y != null ? p.y : 0;
      if (p.name) rect.name = p.name;
      rect.fills = [{ type: "IMAGE", imageHash: image.hash, scaleMode: p.scaleMode || "FILL" }];
      (parent as any).appendChild(rect);
      figma.commitUndo();
      return {
        type: request.type,
        requestId: request.requestId,
        data: { id: rect.id, name: rect.name, type: rect.type, bounds: getBounds(rect) },
      };
    }

    case "create_component": {
      const p = request.params || {};
      const nodeId = request.nodeIds && request.nodeIds[0];
      if (!nodeId) throw new Error("nodeId is required");
      const node = await figma.getNodeByIdAsync(nodeId) as any;
      if (!node) throw new Error(`Node not found: ${nodeId}`);
      if (node.type !== "FRAME") throw new Error(`Node ${nodeId} is not a FRAME — only frames can be converted to components`);

      const parent = node.parent as any;
      const index = parent.children.indexOf(node);

      const component = figma.createComponent();
      component.name = p.name || node.name;
      component.resize(node.width, node.height);
      component.x = node.x;
      component.y = node.y;
      component.fills = node.fills as Paint[];
      component.strokes = node.strokes as Paint[];
      if (node.cornerRadius != null && node.cornerRadius !== figma.mixed) {
        component.cornerRadius = node.cornerRadius as number;
      }
      if (node.layoutMode && node.layoutMode !== "NONE") {
        component.layoutMode = node.layoutMode;
        component.paddingTop = node.paddingTop;
        component.paddingRight = node.paddingRight;
        component.paddingBottom = node.paddingBottom;
        component.paddingLeft = node.paddingLeft;
        component.itemSpacing = node.itemSpacing;
        component.primaryAxisAlignItems = node.primaryAxisAlignItems;
        component.counterAxisAlignItems = node.counterAxisAlignItems;
      }
      // Move children from frame into component
      for (const child of [...node.children]) {
        component.appendChild(child);
      }
      parent.insertChild(index, component);
      node.remove();

      figma.commitUndo();
      return {
        type: request.type,
        requestId: request.requestId,
        data: { id: component.id, name: component.name, type: component.type, bounds: getBounds(component) },
      };
    }

    case "create_section": {
      const p = request.params || {};
      const section = figma.createSection();
      if (p.name) section.name = p.name;
      if (p.x != null) section.x = p.x;
      if (p.y != null) section.y = p.y;
      if (p.width != null || p.height != null) {
        section.resizeWithoutConstraints(p.width || section.width, p.height || section.height);
      }
      figma.commitUndo();
      return {
        type: request.type,
        requestId: request.requestId,
        data: { id: section.id, name: section.name, type: section.type, bounds: getBounds(section) },
      };
    }

    case "import_svg": {
      const p = request.params || {};
      if (!p.svg) throw new Error("svg is required");
      const parent = await getParentNode(p.parentId);
      const node = figma.createNodeFromSvg(p.svg);
      node.x = p.x != null ? Number(p.x) : 0;
      node.y = p.y != null ? Number(p.y) : 0;
      if (p.name) node.name = p.name;
      (parent as any).appendChild(node);
      figma.commitUndo();
      return {
        type: request.type,
        requestId: request.requestId,
        data: { id: node.id, name: node.name, type: node.type, bounds: getBounds(node) },
      };
    }

    default:
      return null;
  }
};
