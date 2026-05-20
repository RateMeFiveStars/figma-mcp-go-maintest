import {
  serializeNode,
  getBounds,
  serializeStyles,
  isMixed,
  deduplicateStyles,
} from "./serializers";
import { readAIState } from "./ai-state";
import { lintTree, applyLinterFix } from "./lint-engine";
import { getActivityLog } from "./activity-log";
import { gradeDesign, type GradeDimension } from "./design-grader";
import { auditA11y } from "./a11y-audit";
import { exportCode } from "./code-export";
import {
  buildStyleIndex,
  snapToTokens,
  auditConsistency,
} from "./token-snap";
import {
  applyStylePreset,
  adjustDensity,
  extractPattern,
  STYLE_PRESETS,
  DENSITY_FACTORS,
  type StylePreset,
  type DensityLevel,
} from "./iteration-tools";

export const handleReadDocumentRequest = async (request: any) => {
  switch (request.type) {
    case "get_document": {
      const raw = await serializeNode(figma.currentPage);
      const { tree, globalVars } = deduplicateStyles(raw);
      return {
        type: request.type,
        requestId: request.requestId,
        data: globalVars ? { ...tree, globalVars } : tree,
      };
    }

    case "get_selection":
      return {
        type: request.type,
        requestId: request.requestId,
        data: await Promise.all(
          figma.currentPage.selection.map((node) => serializeNode(node)),
        ),
      };

    case "get_node": {
      const nodeId = request.nodeIds && request.nodeIds[0];
      if (!nodeId) throw new Error("nodeIds is required for get_node");
      const node = await figma.getNodeByIdAsync(nodeId);
      if (!node || node.type === "DOCUMENT")
        throw new Error(`Node not found: ${nodeId}`);
      return {
        type: request.type,
        requestId: request.requestId,
        data: await serializeNode(node),
      };
    }

    case "get_nodes_info": {
      if (!request.nodeIds || request.nodeIds.length === 0)
        throw new Error("nodeIds is required for get_nodes_info");
      const nodes = await Promise.all(
        request.nodeIds.map((id: string) => figma.getNodeByIdAsync(id)),
      );
      return {
        type: request.type,
        requestId: request.requestId,
        data: await Promise.all(
          nodes
            .filter((n) => n !== null && n.type !== "DOCUMENT")
            .map((n) => serializeNode(n)),
        ),
      };
    }

    case "get_design_context": {
      const depth =
        request.params && request.params.depth != null
          ? request.params.depth
          : 2;
      const detail = (request.params && request.params.detail) || "full";
      const dedupeComponents = !!(
        request.params && request.params.dedupeComponents
      );
      const componentDefs = new Map<string, any>();

      const serializeForDetail = async (n: any) => {
        const base = {
          id: n.id,
          name: n.name,
          type: n.type,
          bounds: getBounds(n),
        };
        if (detail === "minimal") return base;
        const styles = await serializeStyles(n);
        const result: any = Object.assign({}, base);
        if (Object.keys(styles).length > 0) result.styles = styles;
        if ("opacity" in n && n.opacity !== 1) result.opacity = n.opacity;
        if ("visible" in n && !n.visible) result.visible = false;
        if (detail === "compact") return result;
        return await serializeNode(n);
      };

      const extractInstanceOverrides = async (
        instanceNode: any,
        componentNode: any,
      ): Promise<
        {
          id: string;
          name: string;
          type: string;
          characters?: string;
          mainComponentId?: string | null;
          visible?: boolean;
          opacity?: number;
          fills?: any;
        }[]
      > => {
        const overrides: any[] = [];
        if (!instanceNode?.children || !componentNode?.children)
          return overrides;
        for (let i = 0; i < instanceNode.children.length; i++) {
          const instChild = instanceNode.children[i];
          const compChild = componentNode.children[i];
          if (!instChild || !compChild) continue;

          // Detect property overrides (visible, opacity, fills) for all node types
          const propChanges: any = {};
          if (
            "visible" in instChild &&
            "visible" in compChild &&
            instChild.visible !== compChild.visible
          ) {
            propChanges.visible = instChild.visible;
          }
          if (
            "opacity" in instChild &&
            "opacity" in compChild &&
            instChild.opacity !== compChild.opacity
          ) {
            propChanges.opacity = instChild.opacity;
          }
          if (
            "fills" in instChild &&
            "fills" in compChild &&
            !isMixed(instChild.fills) &&
            !isMixed(compChild.fills)
          ) {
            if (
              JSON.stringify(instChild.fills) !==
              JSON.stringify(compChild.fills)
            ) {
              propChanges.fills = instChild.fills;
            }
          }

          if (instChild.type === "TEXT") {
            const override: any = {
              id: instChild.id,
              name: instChild.name,
              type: "TEXT",
            };
            let hasChange = false;
            if (instChild.characters !== compChild.characters) {
              override.characters = instChild.characters;
              hasChange = true;
            }
            if (Object.keys(propChanges).length > 0) {
              Object.assign(override, propChanges);
              hasChange = true;
            }
            if (hasChange) overrides.push(override);
            continue;
          }

          if (instChild.type === "INSTANCE") {
            const [nestedMc, compMc] = await Promise.all([
              instChild.getMainComponentAsync(),
              compChild.type === "INSTANCE"
                ? compChild.getMainComponentAsync()
                : Promise.resolve(null),
            ]);
            if (nestedMc?.id !== compMc?.id) {
              const override: any = {
                id: instChild.id,
                name: instChild.name,
                type: "INSTANCE",
                mainComponentId: nestedMc?.id ?? null,
              };
              if (Object.keys(propChanges).length > 0)
                Object.assign(override, propChanges);
              overrides.push(override);
              continue;
            }
            if (Object.keys(propChanges).length > 0) {
              overrides.push({
                id: instChild.id,
                name: instChild.name,
                type: "INSTANCE",
                mainComponentId: nestedMc?.id ?? null,
                ...propChanges,
              });
            }
            if (nestedMc)
              overrides.push(
                ...(await extractInstanceOverrides(instChild, nestedMc)),
              );
            continue;
          }

          if (Object.keys(propChanges).length > 0) {
            overrides.push({
              id: instChild.id,
              name: instChild.name,
              type: instChild.type,
              ...propChanges,
            });
          }
          if ("children" in instChild) {
            overrides.push(
              ...(await extractInstanceOverrides(instChild, compChild)),
            );
          }
        }
        return overrides;
      };

      const serializeWithDepth = async (
        node: any,
        currentDepth: number,
      ): Promise<any> => {
        if (dedupeComponents && node.type === "INSTANCE") {
          const mc = await node.getMainComponentAsync();
          if (mc && !componentDefs.has(mc.id)) {
            componentDefs.set(mc.id, await serializeNode(mc));
          }
          const props: Record<string, any> = {};
          if (node.componentProperties) {
            for (const [key, prop] of Object.entries(
              node.componentProperties,
            )) {
              props[key] = (prop as any).value;
            }
          }
          const result: any = {
            id: node.id,
            name: node.name,
            type: node.type,
            bounds: getBounds(node),
            mainComponentId: mc?.id ?? null,
          };
          if (Object.keys(props).length > 0) result.componentProperties = props;
          const overrides = await extractInstanceOverrides(node, mc);
          if (overrides.length > 0) result.overrides = overrides;
          return result;
        }
        if (detail === "full") {
          const serialized = await serializeNode(node);
          if (currentDepth >= depth && serialized.children) {
            return Object.assign({}, serialized, {
              children: undefined,
              childCount: node.children ? node.children.length : 0,
            });
          }
          if (serialized.children) {
            const childNodes = await Promise.all(
              serialized.children.map((child: any) =>
                figma.getNodeByIdAsync(child.id),
              ),
            );
            const serializedChildren = await Promise.all(
              childNodes
                .filter((n) => n !== null && n.type !== "DOCUMENT")
                .map((n) => serializeWithDepth(n, currentDepth + 1)),
            );
            return Object.assign({}, serialized, {
              children: serializedChildren,
            });
          }
          return serialized;
        }

        const serialized = await serializeForDetail(node);
        const hasChildren = "children" in node && node.children.length > 0;
        if (!hasChildren) return serialized;
        if (currentDepth >= depth) {
          return Object.assign({}, serialized, {
            childCount: node.children.length,
          });
        }
        const serializedChildren = await Promise.all(
          node.children
            .filter((n: any) => n.type !== "DOCUMENT")
            .map((n: any) => serializeWithDepth(n, currentDepth + 1)),
        );
        return Object.assign({}, serialized, { children: serializedChildren });
      };

      const selection = figma.currentPage.selection;
      const rawContextNodes =
        selection.length > 0
          ? await Promise.all(
              selection.map((node) => serializeWithDepth(node, 0)),
            )
          : [await serializeWithDepth(figma.currentPage, 0)];
      const { tree: dedupedNodes, globalVars } = deduplicateStyles({
        children: rawContextNodes,
      });
      const contextNodes = (dedupedNodes as any).children;
      return {
        type: request.type,
        requestId: request.requestId,
        data: {
          fileName: figma.root.name,
          currentPage: {
            id: figma.currentPage.id,
            name: figma.currentPage.name,
          },
          selectionCount: selection.length,
          context: contextNodes,
          ...(componentDefs.size > 0
            ? { componentDefs: Object.fromEntries(componentDefs) }
            : {}),
          ...(globalVars ? { globalVars } : {}),
        },
      };
    }

    case "get_metadata":
      return {
        type: request.type,
        requestId: request.requestId,
        data: {
          fileName: figma.root.name,
          currentPageId: figma.currentPage.id,
          currentPageName: figma.currentPage.name,
          pageCount: figma.root.children.length,
          pages: figma.root.children.map((page) => ({
            id: page.id,
            name: page.name,
          })),
        },
      };

    case "get_ai_state":
      return {
        type: request.type,
        requestId: request.requestId,
        data: readAIState(),
      };

    case "get_pages":
      return {
        type: request.type,
        requestId: request.requestId,
        data: {
          currentPageId: figma.currentPage.id,
          pages: figma.root.children.map((page) => ({
            id: page.id,
            name: page.name,
          })),
        },
      };

    case "get_viewport":
      return {
        type: request.type,
        requestId: request.requestId,
        data: {
          center: { x: figma.viewport.center.x, y: figma.viewport.center.y },
          zoom: figma.viewport.zoom,
          bounds: {
            x: figma.viewport.bounds.x,
            y: figma.viewport.bounds.y,
            width: figma.viewport.bounds.width,
            height: figma.viewport.bounds.height,
          },
        },
      };

    case "get_fonts": {
      const fontMap = new Map<string, any>();
      const collectFonts = (n: any) => {
        if (n.type === "TEXT") {
          const fontName = n.fontName;
          if (typeof fontName !== "symbol" && fontName) {
            const key = `${fontName.family}::${fontName.style}`;
            if (!fontMap.has(key)) {
              fontMap.set(key, {
                family: fontName.family,
                style: fontName.style,
                nodeCount: 0,
              });
            }
            fontMap.get(key).nodeCount++;
          }
        }
        if ("children" in n) n.children.forEach(collectFonts);
      };
      collectFonts(figma.currentPage);
      const fonts = Array.from(fontMap.values()).sort(
        (a, b) => b.nodeCount - a.nodeCount,
      );
      return {
        type: request.type,
        requestId: request.requestId,
        data: { count: fonts.length, fonts },
      };
    }

    case "search_nodes": {
      const query =
        request.params && request.params.query
          ? request.params.query.toLowerCase()
          : "";
      const scopeNodeId = request.params && request.params.nodeId;
      const types =
        request.params && request.params.types ? request.params.types : [];
      const limit =
        request.params && request.params.limit ? request.params.limit : 50;
      const root = scopeNodeId
        ? await figma.getNodeByIdAsync(scopeNodeId)
        : figma.currentPage;
      if (!root) throw new Error(`Node not found: ${scopeNodeId}`);
      const results: any[] = [];
      const search = async (n: any) => {
        if (results.length >= limit) return;
        if (n !== root) {
          const nameMatch = !query || n.name.toLowerCase().includes(query);
          const typeMatch = types.length === 0 || types.includes(n.type);
          if (nameMatch && typeMatch) {
            results.push({
              id: n.id,
              name: n.name,
              type: n.type,
              bounds: getBounds(n),
            });
          }
        }
        if (results.length < limit && "children" in n) {
          for (const child of n.children) await search(child);
        }
      };
      await search(root);
      return {
        type: request.type,
        requestId: request.requestId,
        data: { count: results.length, nodes: results },
      };
    }

    case "get_reactions": {
      const nodeId = request.nodeIds && request.nodeIds[0];
      if (!nodeId) throw new Error("nodeId is required for get_reactions");
      const node = await figma.getNodeByIdAsync(nodeId);
      if (!node || node.type === "DOCUMENT")
        throw new Error(`Node not found: ${nodeId}`);
      const reactions = "reactions" in node ? node.reactions : [];
      return {
        type: request.type,
        requestId: request.requestId,
        data: { nodeId: node.id, name: node.name, reactions },
      };
    }

    case "scan_text_nodes": {
      const nodeId = request.params && request.params.nodeId;
      if (!nodeId) throw new Error("nodeId is required for scan_text_nodes");
      const root = await figma.getNodeByIdAsync(nodeId);
      if (!root) throw new Error(`Node not found: ${nodeId}`);
      const textNodes: any[] = [];
      const findText = async (n: any) => {
        if (n.type === "TEXT") {
          textNodes.push({
            id: n.id,
            name: n.name,
            characters: n.characters,
            fontSize: isMixed(n.fontSize) ? "mixed" : n.fontSize,
            fontName: isMixed(n.fontName) ? "mixed" : n.fontName,
          });
        }
        if ("children" in n)
          for (const child of n.children) await findText(child);
      };
      figma.ui.postMessage({
        type: "progress_update",
        requestId: request.requestId,
        progress: 10,
        message: "Scanning text nodes...",
      });
      await new Promise((r) => setTimeout(r, 0));
      await findText(root);
      return {
        type: request.type,
        requestId: request.requestId,
        data: { count: textNodes.length, textNodes },
      };
    }

    case "scan_nodes_by_types": {
      const nodeId = request.params && request.params.nodeId;
      const types =
        request.params && request.params.types ? request.params.types : [];
      if (!nodeId)
        throw new Error("nodeId is required for scan_nodes_by_types");
      if (types.length === 0)
        throw new Error("types must be a non-empty array");
      const root = await figma.getNodeByIdAsync(nodeId);
      if (!root) throw new Error(`Node not found: ${nodeId}`);
      const matchingNodes: any[] = [];
      const findByTypes = async (n: any) => {
        if ("visible" in n && !n.visible) return;
        if (types.includes(n.type)) {
          matchingNodes.push({
            id: n.id,
            name: n.name,
            type: n.type,
            bbox: {
              x: "x" in n ? n.x : 0,
              y: "y" in n ? n.y : 0,
              width: "width" in n ? n.width : 0,
              height: "height" in n ? n.height : 0,
            },
          });
        }
        if ("children" in n)
          for (const child of n.children) await findByTypes(child);
      };
      figma.ui.postMessage({
        type: "progress_update",
        requestId: request.requestId,
        progress: 10,
        message: `Scanning for types: ${types.join(", ")}...`,
      });
      await new Promise((r) => setTimeout(r, 0));
      await findByTypes(root);
      return {
        type: request.type,
        requestId: request.requestId,
        data: {
          count: matchingNodes.length,
          matchingNodes,
          searchedTypes: types,
        },
      };
    }

    case "run_design_linter": {
      const nodeId = request.params && request.params.nodeId;
      if (!nodeId) throw new Error("nodeId is required for run_design_linter");
      const root = await figma.getNodeByIdAsync(nodeId);
      if (!root) throw new Error(`Node not found: ${nodeId}`);

      figma.ui.postMessage({
        type: "progress_update",
        requestId: request.requestId,
        progress: 10,
        message: "Linting design...",
      });
      await new Promise((r) => setTimeout(r, 0));

      const findings = lintTree(root);
      const bySeverity = findings.reduce<Record<string, number>>((acc, f) => {
        acc[f.severity] = (acc[f.severity] || 0) + 1;
        return acc;
      }, {});
      const fixableCodes = Array.from(
        new Set(findings.filter((f) => f.fixable).map((f) => f.code)),
      );

      return {
        type: request.type,
        requestId: request.requestId,
        data: {
          rootId: root.id,
          rootName: (root as any).name,
          warningCount: findings.length,
          // Keep legacy field name `warnings` so older callers don't break.
          warnings: findings,
          findings,
          summary: {
            total: findings.length,
            bySeverity,
            fixableCodes,
          },
        },
      };
    }

    case "grade_design": {
      const params = request.params || {};
      const nodeId = params.nodeId;
      if (!nodeId) throw new Error("nodeId is required for grade_design");
      const root = await figma.getNodeByIdAsync(nodeId);
      if (!root) throw new Error(`Node not found: ${nodeId}`);

      const validFocus = new Set<string>([
        "overall",
        "typography",
        "color",
        "spacing",
        "hierarchy",
        "consistency",
      ]);
      let focus: GradeDimension | "overall" = "overall";
      if (typeof params.focus === "string") {
        if (!validFocus.has(params.focus)) {
          throw new Error(
            `Unknown focus '${params.focus}'. Use one of: ${Array.from(validFocus).join(", ")}.`,
          );
        }
        focus = params.focus as GradeDimension | "overall";
      }
      const topK =
        typeof params.topK === "number" && Number.isFinite(params.topK)
          ? Math.max(1, Math.min(20, Math.round(params.topK)))
          : 5;

      const grade = gradeDesign(root as any, { focus, topK });
      return {
        type: request.type,
        requestId: request.requestId,
        data: grade,
      };
    }

    case "snap_to_tokens": {
      const params = request.params || {};
      const nodeId = params.nodeId;
      if (!nodeId) throw new Error("nodeId is required for snap_to_tokens");
      const root = await figma.getNodeByIdAsync(nodeId);
      if (!root) throw new Error(`Node not found: ${nodeId}`);

      const index = buildStyleIndex(figma);
      const findings = snapToTokens(root as any, index);
      const bySeverity = findings.reduce<Record<string, number>>((acc, f) => {
        acc[f.severity] = (acc[f.severity] || 0) + 1;
        return acc;
      }, {});
      return {
        type: request.type,
        requestId: request.requestId,
        data: {
          rootId: (root as any).id,
          rootName: (root as any).name,
          findings,
          summary: {
            total: findings.length,
            bySeverity,
            stylesIndexed: {
              paints: index.paints.length,
              texts: index.texts.length,
            },
          },
        },
      };
    }

    case "audit_consistency": {
      const params = request.params || {};
      const rawIds = params.rootIds;
      if (!Array.isArray(rawIds) || rawIds.length === 0) {
        throw new Error("rootIds array is required for audit_consistency");
      }
      const roots: any[] = [];
      const missing: string[] = [];
      for (const id of rawIds) {
        if (typeof id !== "string" || !id) continue;
        const n = await figma.getNodeByIdAsync(id);
        if (n) roots.push(n);
        else missing.push(id);
      }
      if (roots.length === 0) {
        throw new Error(
          `No nodes resolved from rootIds. Missing: ${missing.join(", ")}`,
        );
      }
      const report = auditConsistency(roots);
      return {
        type: request.type,
        requestId: request.requestId,
        data: {
          ...report,
          missing,
          summary: {
            screens: report.screens.length,
            divergences: report.divergences.length,
            bySeverity: report.divergences.reduce<Record<string, number>>(
              (acc, d) => {
                acc[d.severity] = (acc[d.severity] || 0) + 1;
                return acc;
              },
              {},
            ),
          },
        },
      };
    }

    case "apply_style_preset": {
      const params = request.params || {};
      const nodeId = params.nodeId;
      if (!nodeId) throw new Error("nodeId is required for apply_style_preset");
      const preset = params.preset as StylePreset;
      if (!preset || !(preset in STYLE_PRESETS)) {
        throw new Error(
          `preset must be one of: ${Object.keys(STYLE_PRESETS).join(", ")}`,
        );
      }
      const root = await figma.getNodeByIdAsync(nodeId);
      if (!root) throw new Error(`Node not found: ${nodeId}`);
      const result = applyStylePreset(root as any, preset);
      figma.commitUndo();
      return {
        type: request.type,
        requestId: request.requestId,
        data: {
          rootId: (root as any).id,
          rootName: (root as any).name,
          preset,
          touched: result.touched,
          descriptor: result.descriptor,
        },
      };
    }

    case "adjust_density": {
      const params = request.params || {};
      const nodeId = params.nodeId;
      if (!nodeId) throw new Error("nodeId is required for adjust_density");
      const level = params.level as DensityLevel;
      if (!level || !(level in DENSITY_FACTORS)) {
        throw new Error(
          `level must be one of: ${Object.keys(DENSITY_FACTORS).join(", ")}`,
        );
      }
      const root = await figma.getNodeByIdAsync(nodeId);
      if (!root) throw new Error(`Node not found: ${nodeId}`);
      const result = adjustDensity(root as any, level);
      figma.commitUndo();
      return {
        type: request.type,
        requestId: request.requestId,
        data: {
          rootId: (root as any).id,
          rootName: (root as any).name,
          level,
          multiplier: result.multiplier,
          touched: result.touched,
        },
      };
    }

    case "extract_pattern": {
      const params = request.params || {};
      const nodeId = params.nodeId;
      if (!nodeId) throw new Error("nodeId is required for extract_pattern");
      const root = await figma.getNodeByIdAsync(nodeId);
      if (!root) throw new Error(`Node not found: ${nodeId}`);
      const spec = extractPattern(root as any);
      return {
        type: request.type,
        requestId: request.requestId,
        data: {
          rootId: (root as any).id,
          rootName: (root as any).name,
          spec,
        },
      };
    }

    case "apply_linter_fixes": {
      const params = request.params || {};
      const rootId = params.nodeId;
      if (!rootId) throw new Error("nodeId is required for apply_linter_fixes");
      const root = await figma.getNodeByIdAsync(rootId);
      if (!root) throw new Error(`Node not found: ${rootId}`);

      const requestedCodes: string[] = Array.isArray(params.codes)
        ? params.codes
            .map((c: any) => (typeof c === "string" ? c : null))
            .filter((c: any): c is string => !!c)
        : [];
      const targetIds: Set<string> | null = Array.isArray(params.nodeIds)
        ? new Set(params.nodeIds.filter((id: any) => typeof id === "string"))
        : null;

      const findings = lintTree(root);
      const fixed: any[] = [];
      const skipped: any[] = [];
      for (const f of findings) {
        if (!f.fixable) continue;
        if (requestedCodes.length > 0 && !requestedCodes.includes(f.code)) continue;
        if (targetIds && !targetIds.has(f.nodeId)) continue;
        const target = await figma.getNodeByIdAsync(f.nodeId);
        if (!target) {
          skipped.push({ ...f, reason: "node missing" });
          continue;
        }
        const result = applyLinterFix(target, f.code, f.details);
        if (result.applied) {
          fixed.push({
            nodeId: f.nodeId,
            code: f.code,
            applied: f.details,
          });
        } else {
          skipped.push({ ...f, reason: result.note || "fix failed" });
        }
      }

      figma.commitUndo();
      return {
        type: request.type,
        requestId: request.requestId,
        data: {
          rootId: root.id,
          fixedCount: fixed.length,
          skippedCount: skipped.length,
          fixed,
          skipped,
        },
      };
    }

    case "get_activity_log": {
      const params = request.params || {};
      const log = getActivityLog({
        since: typeof params.since === "number" ? params.since : undefined,
        tool: typeof params.tool === "string" ? params.tool : undefined,
        limit: typeof params.limit === "number" ? params.limit : undefined,
      });
      return {
        type: request.type,
        requestId: request.requestId,
        data: log,
      };
    }

    case "export_code": {
      const p = request.params || {};
      const report = await exportCode({
        nodeId: typeof p.nodeId === "string" ? p.nodeId : undefined,
        framework: p.framework as any,
        styling: p.styling as any,
        componentName: typeof p.componentName === "string" ? p.componentName : undefined,
      });
      return {
        type: request.type,
        requestId: request.requestId,
        data: report,
      };
    }

    case "audit_a11y": {
      const params = request.params || {};
      const report = await auditA11y({
        nodeId: typeof params.nodeId === "string" ? params.nodeId : undefined,
        level: params.level === "AAA" ? "AAA" : "AA",
      });
      return {
        type: request.type,
        requestId: request.requestId,
        data: report,
      };
    }

    case "audit_design_state": {
      const params = request.params || {};

      // 1. Read the saved AI state (if any) so the agent can compare its
      //    plan against the current document.
      const aiState = await readAIState();

      // 2. Decide which subtree to audit: explicit nodeId > rootName match >
      //    current page.
      let root: any | null = null;
      if (typeof params.nodeId === "string" && params.nodeId) {
        root = await figma.getNodeByIdAsync(params.nodeId);
        if (!root) throw new Error(`Node not found: ${params.nodeId}`);
      } else if (typeof params.rootName === "string" && params.rootName) {
        const wanted = params.rootName;
        for (const child of figma.currentPage.children) {
          if (child.name === wanted) {
            root = child;
            break;
          }
        }
      }
      const auditRoot = root || figma.currentPage;

      // 3. Recursive frame inventory under the audit root.
      const frames: any[] = [];
      const walk = (node: any) => {
        if (!node) return;
        if (node.type === "FRAME" || node.type === "SECTION" || node.type === "COMPONENT") {
          frames.push({
            id: node.id,
            name: node.name,
            type: node.type,
            width: node.width,
            height: node.height,
            childCount: Array.isArray(node.children) ? node.children.length : 0,
          });
        }
        if (Array.isArray(node.children)) {
          for (const c of node.children) walk(c);
        }
      };
      if (Array.isArray((auditRoot as any).children)) {
        for (const c of (auditRoot as any).children) walk(c);
      } else {
        walk(auditRoot);
      }

      // 4. Lint findings — only those still pending under the audit root.
      let findings: any[] = [];
      try {
        findings = lintTree(auditRoot);
      } catch (e) {
        findings = [];
      }
      const bySeverity = findings.reduce<Record<string, number>>((acc, f) => {
        acc[f.severity] = (acc[f.severity] || 0) + 1;
        return acc;
      }, {});
      const fixableCodes = Array.from(
        new Set(findings.filter((f) => f.fixable).map((f) => f.code)),
      );

      // 5. Recent activity from the in-memory log.
      const activity = getActivityLog({ limit: 20 });

      // 6. Diff: which IDs are mentioned in saved state but no longer exist
      //    in the document.  Helps the agent notice that a touched node has
      //    been deleted between sessions.
      const missingFromState: string[] = [];
      if (aiState && typeof aiState.content === "string") {
        const ids = aiState.content.match(/\b\d+:\d+\b/g) || [];
        for (const id of ids) {
          const n = await figma.getNodeByIdAsync(id);
          if (!n) missingFromState.push(id);
        }
      }

      return {
        type: request.type,
        requestId: request.requestId,
        data: {
          rootId: (auditRoot as any).id || null,
          rootName: (auditRoot as any).name || figma.currentPage.name,
          aiState: aiState
            ? {
                format: aiState.format,
                length:
                  typeof aiState.content === "string"
                    ? aiState.content.length
                    : 0,
                updatedAt: aiState.updatedAt,
              }
            : null,
          frames,
          lint: {
            total: findings.length,
            bySeverity,
            fixableCodes,
            findings,
          },
          recentActivity: activity.entries,
          missingFromState,
        },
      };
    }

    default:
      return null;
  }
};
