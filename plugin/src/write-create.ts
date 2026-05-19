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
} from "./write-helpers";
import { loadFontWithFallback } from "./fonts";

type DesignSpecContext = {
  refMap: Record<string, string>;
  warnings: string[];
  createdCount: number;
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

const applyPaints = async (node: any, spec: any) => {
  if ("fillStyleId" in node && spec.fillStyleId) {
    try {
      const style = await figma.importStyleByKeyAsync(spec.fillStyleId) || figma.getStyleById(spec.fillStyleId);
      if (style) node.fillStyleId = style.id;
    } catch (e) {
      console.warn("Failed to apply fillStyleId", e);
    }
  } else if ("fills" in node) {
    if (Array.isArray(spec.fills)) node.fills = spec.fills as Paint[];
    else if (spec.gradient && spec.type !== "IMAGE") node.fills = [makeGradientPaint(spec.gradient)];
    else if (spec.fillColor && spec.type !== "IMAGE") node.fills = [makeSolidPaint(spec.fillColor, spec.fillOpacity)];
  }

  if ("strokeStyleId" in node && spec.strokeStyleId) {
    try {
      const style = await figma.importStyleByKeyAsync(spec.strokeStyleId) || figma.getStyleById(spec.strokeStyleId);
      if (style) node.strokeStyleId = style.id;
    } catch (e) {
      console.warn("Failed to apply strokeStyleId", e);
    }
  } else if ("strokes" in node) {
    if (Array.isArray(spec.strokes)) node.strokes = spec.strokes as Paint[];
    else if (spec.strokeColor) node.strokes = [makeSolidPaint(spec.strokeColor, spec.strokeOpacity)];
  }
  if (spec.strokeWeight != null && "strokeWeight" in node) {
    node.strokeWeight = Number(spec.strokeWeight);
  }
  applyStrokeAdvanced(node, spec);
};

const applyNodeProperties = (node: any, spec: any) => {
  if (spec.name) node.name = spec.name;
  if (spec.x != null && "x" in node) node.x = Number(spec.x);
  if (spec.y != null && "y" in node) node.y = Number(spec.y);
  if (spec.opacity != null && "opacity" in node) node.opacity = Number(spec.opacity);
  if (spec.visible != null && "visible" in node) node.visible = Boolean(spec.visible);
  if (spec.rotation != null && "rotation" in node) node.rotation = Number(spec.rotation);
  if (spec.cornerRadius != null && "cornerRadius" in node) node.cornerRadius = Number(spec.cornerRadius);
  if (spec.constraints && "constraints" in node) node.constraints = spec.constraints;
  if (Array.isArray(spec.effects) && "effects" in node) node.effects = spec.effects as Effect[];
  // Paints need await now, so we return a promise
  return applyPaints(node, spec);
};

const applyLayoutChild = (node: any, spec: any) => {
  applyLayoutChildProps(node, spec.layoutChild);
};

const createSceneNode = async (spec: any, ctx: DesignSpecContext): Promise<any> => {
  switch (spec.type) {
    case "FRAME": {
      const frame = figma.createFrame();
      resizeNode(frame, spec, 100, 100);
      await applyNodeProperties(frame, spec);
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
      await applyNodeProperties(rect, spec);
      return rect;
    }

    case "ELLIPSE": {
      const ellipse = figma.createEllipse();
      resizeNode(ellipse, spec, 100, 100);
      await applyNodeProperties(ellipse, spec);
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
      await applyNodeProperties(textNode, spec);
      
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
      await applyNodeProperties(line, spec);
      return line;
    }

    case "IMAGE": {
      if (!spec.imageData) throw new Error("imageData (base64) is required for IMAGE nodes");
      const image = figma.createImage(base64ToBytes(spec.imageData));
      const rect = figma.createRectangle();
      resizeNode(rect, spec, 200, 200);
      rect.fills = [{ type: "IMAGE", imageHash: image.hash, scaleMode: spec.scaleMode || "FILL" }];
      await applyNodeProperties(rect, spec);
      return rect;
    }

    case "INSTANCE": {
      let component: any = null;
      if (spec.componentKey && typeof (figma as any).importComponentByKeyAsync === "function") {
        component = await (figma as any).importComponentByKeyAsync(spec.componentKey);
      } else if (spec.componentId) {
        component = await figma.getNodeByIdAsync(spec.componentId);
      }
      if (!component || typeof component.createInstance !== "function") {
        throw new Error("INSTANCE nodes require a valid componentId or componentKey");
      }
      const instance = component.createInstance();
      if (spec.width != null || spec.height != null) {
        resizeNode(instance, spec, instance.width || 100, instance.height || 100);
      }
      await applyNodeProperties(instance, spec);
      return instance;
    }

    case "SECTION": {
      const section = figma.createSection();
      if (spec.width != null || spec.height != null) {
        resizeNode(section, spec, section.width || 200, section.height || 200);
      }
      applyNodeProperties(section, spec);
      return section;
    }

    default:
      throw new Error(`Unsupported design spec node type: ${spec.type}`);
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

      const ctx: DesignSpecContext = { refMap: {}, warnings: [], createdCount: 0 };
      const root = await createNodeFromSpec(p.root, parent, ctx);

      if (p.selectRoot && "selection" in figma.currentPage) {
        figma.currentPage.selection = [root as SceneNode];
      }
      if (p.scrollToRoot && (figma as any).viewport?.scrollAndZoomIntoView) {
        (figma as any).viewport.scrollAndZoomIntoView([root]);
      }

      let preview: any;
      if (p.preview && typeof root.exportAsync === "function") {
        const bytes = await root.exportAsync({ format: "PNG" });
        preview = { format: "PNG", bytes: bytes.length, base64: bytesToBase64(bytes) };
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
          ...(preview ? { preview } : {}),
        },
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
