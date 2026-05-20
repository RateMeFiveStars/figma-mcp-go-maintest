// Pure helpers used by the Inspector Panel UI to render activity log
// entries, lint findings, and design-system summaries.  Kept separate
// from App.svelte so they can be unit-tested without a Svelte runtime
// or a Figma plugin host.

export interface ActivityEntryView {
  ts: number;
  tool: string;
  nodeIds?: string[];
  ok: boolean;
  durationMs?: number;
  summary?: string;
  error?: string;
}

export interface LintFindingView {
  code: string;
  severity: "error" | "warning" | "info" | string;
  message: string;
  nodeId?: string;
  nodeName?: string;
  fixable?: boolean;
}

export const formatTimestamp = (ts: number, now: number = Date.now()): string => {
  const deltaSec = Math.max(0, Math.floor((now - ts) / 1000));
  if (deltaSec < 60) return `${deltaSec}s ago`;
  const deltaMin = Math.floor(deltaSec / 60);
  if (deltaMin < 60) return `${deltaMin}m ago`;
  const deltaHr = Math.floor(deltaMin / 60);
  if (deltaHr < 24) return `${deltaHr}h ago`;
  const deltaDay = Math.floor(deltaHr / 24);
  return `${deltaDay}d ago`;
};

export const formatActivityEntry = (
  e: ActivityEntryView,
  now: number = Date.now(),
): { time: string; tool: string; status: "ok" | "fail"; detail: string } => {
  const detailParts: string[] = [];
  if (e.summary) detailParts.push(e.summary);
  if (Array.isArray(e.nodeIds) && e.nodeIds.length > 0) {
    detailParts.push(`${e.nodeIds.length} node${e.nodeIds.length === 1 ? "" : "s"}`);
  }
  if (typeof e.durationMs === "number" && e.durationMs > 0) {
    detailParts.push(`${e.durationMs}ms`);
  }
  if (!e.ok && e.error) detailParts.push(e.error);
  return {
    time: formatTimestamp(e.ts, now),
    tool: e.tool,
    status: e.ok ? "ok" : "fail",
    detail: detailParts.join(" · "),
  };
};

export const groupFindingsBySeverity = (
  findings: LintFindingView[],
): {
  error: LintFindingView[];
  warning: LintFindingView[];
  info: LintFindingView[];
} => {
  const buckets = { error: [] as LintFindingView[], warning: [] as LintFindingView[], info: [] as LintFindingView[] };
  for (const f of findings) {
    if (f.severity === "error") buckets.error.push(f);
    else if (f.severity === "warning") buckets.warning.push(f);
    else buckets.info.push(f);
  }
  return buckets;
};

export interface DSItemView {
  kind: string;
  name: string;
  id: string;
}

export const summariseDS = (items: DSItemView[]): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const it of items) {
    const key = String(it.kind || "unknown");
    out[key] = (out[key] || 0) + 1;
  }
  return out;
};

export const newRequestId = (prefix: string = "ui-local"): string => {
  const random = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now()}-${random}`;
};
