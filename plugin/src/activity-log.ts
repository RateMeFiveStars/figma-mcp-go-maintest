// In-memory ring buffer of recent write-tool invocations.  Used by the
// `get_activity_log` and `audit_design_state` tools so an AI agent that
// reconnected mid-session can see what was just touched without re-reading
// the entire document.  Capacity is bounded so a long session cannot grow
// the buffer unboundedly.

export interface ActivityEntry {
  ts: number;                    // epoch ms
  tool: string;                  // e.g. "create_design_from_spec"
  nodeIds: string[];             // best-effort list of node IDs the call touched
  ok: boolean;                   // false if the underlying handler threw
  durationMs: number;            // wall-clock duration of the handler
  summary?: string;              // short, human-readable summary (PII-free)
  params?: any;                  // selected, redacted subset of params (no base64 blobs)
  error?: string;                // error message when ok=false
}

const CAPACITY = 200;
const buffer: ActivityEntry[] = [];

// Tools whose params include large blobs we never want to log.
const REDACT_FIELDS = new Set([
  "imageData",
  "imageBytes",
  "imageBase64",
  "base64",
  "bytes",
  "svg",
  "content",
]);

const redactParams = (params: any, depth = 0): any => {
  if (params == null || typeof params !== "object") return params;
  if (depth > 4) return "[deep]";
  if (Array.isArray(params)) {
    if (params.length > 10) return `[array len=${params.length}]`;
    return params.map((p) => redactParams(p, depth + 1));
  }
  const out: Record<string, any> = {};
  for (const k of Object.keys(params)) {
    if (REDACT_FIELDS.has(k)) {
      const v = params[k];
      out[k] =
        typeof v === "string"
          ? `[redacted ${v.length} bytes]`
          : "[redacted]";
      continue;
    }
    const v = params[k];
    if (typeof v === "string" && v.length > 200) {
      out[k] = v.slice(0, 200) + `…[${v.length}]`;
    } else {
      out[k] = redactParams(v, depth + 1);
    }
  }
  return out;
};

const extractNodeIds = (request: any, response: any): string[] => {
  const ids = new Set<string>();
  const p = request?.params || {};
  const visit = (val: any) => {
    if (typeof val === "string" && /^[0-9]+:[0-9]+$/.test(val)) {
      ids.add(val);
      return;
    }
    if (Array.isArray(val)) {
      for (const v of val) visit(v);
      return;
    }
    if (val && typeof val === "object") {
      for (const k of ["nodeId", "parentId", "componentId", "rootId"]) {
        if (typeof val[k] === "string") visit(val[k]);
      }
      if (Array.isArray(val.nodeIds)) visit(val.nodeIds);
    }
  };
  visit(p);
  const d = response?.data;
  if (d) {
    if (typeof d.rootId === "string") ids.add(d.rootId);
    if (typeof d.nodeId === "string") ids.add(d.nodeId);
    if (Array.isArray(d.refMap)) {
      // refMap is technically an object; this is defensive.
    }
    if (d.refMap && typeof d.refMap === "object") {
      for (const v of Object.values(d.refMap)) {
        if (typeof v === "string") ids.add(v);
      }
    }
  }
  return Array.from(ids);
};

const summarise = (request: any, response: any): string | undefined => {
  const t = request?.type;
  const d = response?.data || {};
  switch (t) {
    case "create_design_from_spec":
      return `created ${d.createdCount ?? "?"} nodes under ${d.rootId ?? "?"}`;
    case "apply_linter_fixes":
      return `fixed ${d.fixedCount ?? 0}/${(d.fixedCount ?? 0) + (d.skippedCount ?? 0)} findings`;
    case "set_ai_state":
      return `state size=${typeof request?.params?.content === "string" ? request.params.content.length : 0}`;
    case "delete_nodes":
      return `removed ${Array.isArray(request?.params?.nodeIds) ? request.params.nodeIds.length : 0} nodes`;
    case "create_from_template": {
      const tpl = typeof request?.params?.template === "string" ? request.params.template : "?";
      return `template=${tpl} -> ${d.rootId ?? "?"}`;
    }
    case "install_default_design_system": {
      const ns = typeof d.namespace === "string" ? d.namespace : "?";
      const counts = [
        (d.paintStyles || []).length,
        (d.textStyles || []).length,
        (d.effectStyles || []).length,
        (d.gridStyles || []).length,
        (d.components || []).length,
      ].join("/");
      return `installed ${ns} (paint/text/effect/grid/component=${counts})`;
    }
    case "uninstall_default_design_system": {
      const ns = typeof d.namespace === "string" ? d.namespace : "?";
      const r = d.removed || {};
      return `uninstalled ${ns} (paint=${r.paintStyles ?? 0} text=${r.textStyles ?? 0} comp=${r.components ?? 0})`;
    }
  }
  return undefined;
};

export const isWriteTool = (toolType: string): boolean => {
  if (!toolType) return false;
  if (toolType.startsWith("get_") || toolType.startsWith("search_")) return false;
  if (toolType.startsWith("scan_")) return false;
  if (toolType.startsWith("find_")) return false;
  if (toolType.startsWith("export_") || toolType.startsWith("save_")) return false;
  if (toolType.startsWith("list_")) return false;
  if (toolType.startsWith("run_") || toolType === "apply_linter_fixes")
    return false;
  return (
    toolType.startsWith("create_") ||
    toolType.startsWith("set_") ||
    toolType.startsWith("update_") ||
    toolType.startsWith("delete_") ||
    toolType.startsWith("rename_") ||
    toolType.startsWith("batch_rename") ||
    toolType.startsWith("move_") ||
    toolType.startsWith("resize_") ||
    toolType.startsWith("clone_") ||
    toolType.startsWith("wrap_") ||
    toolType.startsWith("group_") ||
    toolType.startsWith("ungroup_") ||
    toolType.startsWith("reparent_") ||
    toolType.startsWith("reorder_") ||
    toolType.startsWith("rotate_") ||
    toolType.startsWith("swap_") ||
    toolType.startsWith("detach_") ||
    toolType.startsWith("apply_style") ||
    toolType.startsWith("bind_") ||
    toolType.startsWith("lock_") ||
    toolType.startsWith("unlock_") ||
    toolType.startsWith("add_") ||
    toolType.startsWith("remove_") ||
    toolType.startsWith("import_") ||
    toolType.startsWith("navigate_") ||
    toolType.startsWith("find_replace") ||
    toolType.startsWith("install_") ||
    toolType.startsWith("uninstall_")
  );
};

export const recordActivity = (
  request: any,
  response: any,
  startMs: number,
  error?: unknown,
): void => {
  const toolType = request?.type;
  if (!toolType || !isWriteTool(toolType)) return;
  const entry: ActivityEntry = {
    ts: Date.now(),
    tool: toolType,
    nodeIds: extractNodeIds(request, response),
    ok: !error,
    durationMs: Math.max(0, Math.round(Date.now() - startMs)),
    params: redactParams(request?.params),
  };
  const summary = summarise(request, response);
  if (summary) entry.summary = summary;
  if (error) entry.error = error instanceof Error ? error.message : String(error);
  buffer.push(entry);
  if (buffer.length > CAPACITY) buffer.shift();
};

export interface GetActivityLogParams {
  since?: number;
  tool?: string;
  limit?: number;
}

export const getActivityLog = (
  params: GetActivityLogParams = {},
): { capacity: number; total: number; entries: ActivityEntry[] } => {
  let entries = buffer.slice();
  if (typeof params.since === "number") {
    entries = entries.filter((e) => e.ts >= params.since!);
  }
  if (typeof params.tool === "string" && params.tool) {
    entries = entries.filter((e) => e.tool === params.tool);
  }
  if (typeof params.limit === "number" && params.limit > 0) {
    entries = entries.slice(-params.limit);
  }
  return { capacity: CAPACITY, total: buffer.length, entries };
};

export const clearActivityLog = (): void => {
  buffer.length = 0;
};

// Exposed for tests so we don't need to time-travel.
export const _pushForTest = (entry: ActivityEntry): void => {
  buffer.push(entry);
  if (buffer.length > CAPACITY) buffer.shift();
};
