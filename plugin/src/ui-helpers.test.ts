import { describe, it, expect } from "vitest";
import {
  formatTimestamp,
  formatActivityEntry,
  groupFindingsBySeverity,
  summariseDS,
  newRequestId,
} from "./ui-helpers";

describe("formatTimestamp", () => {
  it("returns seconds when < 1 minute", () => {
    const now = 1000_000;
    expect(formatTimestamp(now - 30_000, now)).toBe("30s ago");
  });

  it("returns minutes when 1-59 minutes", () => {
    const now = 10_000_000;
    expect(formatTimestamp(now - 5 * 60_000, now)).toBe("5m ago");
  });

  it("returns hours when 1-23 hours", () => {
    const now = 100_000_000;
    expect(formatTimestamp(now - 3 * 3_600_000, now)).toBe("3h ago");
  });

  it("returns days for older entries", () => {
    const now = 1_000_000_000;
    expect(formatTimestamp(now - 2 * 86_400_000, now)).toBe("2d ago");
  });

  it("never returns negative numbers (clock skew)", () => {
    const now = 1000;
    expect(formatTimestamp(now + 500, now)).toBe("0s ago");
  });
});

describe("formatActivityEntry", () => {
  it("renders summary + node count + duration on ok", () => {
    const now = 100_000;
    const result = formatActivityEntry(
      {
        ts: now - 1000,
        tool: "create_design_from_spec",
        nodeIds: ["1:1", "1:2"],
        ok: true,
        durationMs: 42,
        summary: "Home / 2 frames",
      },
      now,
    );
    expect(result.status).toBe("ok");
    expect(result.tool).toBe("create_design_from_spec");
    expect(result.time).toBe("1s ago");
    expect(result.detail).toContain("Home / 2 frames");
    expect(result.detail).toContain("2 nodes");
    expect(result.detail).toContain("42ms");
  });

  it("renders error when ok=false", () => {
    const now = 5000;
    const result = formatActivityEntry(
      { ts: now, tool: "x", ok: false, error: "boom" },
      now,
    );
    expect(result.status).toBe("fail");
    expect(result.detail).toContain("boom");
  });

  it("pluralises single node", () => {
    const now = 0;
    const result = formatActivityEntry(
      { ts: now, tool: "x", ok: true, nodeIds: ["1:1"] },
      now,
    );
    expect(result.detail).toContain("1 node");
    expect(result.detail).not.toContain("1 nodes");
  });

  it("skips durationMs when zero", () => {
    const now = 0;
    const result = formatActivityEntry(
      { ts: now, tool: "x", ok: true, durationMs: 0 },
      now,
    );
    expect(result.detail).not.toContain("0ms");
  });
});

describe("groupFindingsBySeverity", () => {
  it("buckets findings by severity, treating unknown as info", () => {
    const result = groupFindingsBySeverity([
      { code: "A", severity: "error", message: "" },
      { code: "B", severity: "warning", message: "" },
      { code: "C", severity: "warning", message: "" },
      { code: "D", severity: "info", message: "" },
      { code: "E", severity: "weird-thing", message: "" },
    ]);
    expect(result.error).toHaveLength(1);
    expect(result.warning).toHaveLength(2);
    expect(result.info).toHaveLength(2);
  });

  it("returns empty buckets when no findings", () => {
    const result = groupFindingsBySeverity([]);
    expect(result.error).toEqual([]);
    expect(result.warning).toEqual([]);
    expect(result.info).toEqual([]);
  });
});

describe("summariseDS", () => {
  it("counts items per kind", () => {
    const out = summariseDS([
      { kind: "paint", name: "a", id: "1" },
      { kind: "paint", name: "b", id: "2" },
      { kind: "text", name: "c", id: "3" },
      { kind: "component", name: "d", id: "4" },
    ]);
    expect(out).toEqual({ paint: 2, text: 1, component: 1 });
  });

  it("handles empty input", () => {
    expect(summariseDS([])).toEqual({});
  });

  it("falls back to 'unknown' for missing kind", () => {
    const out = summariseDS([{ kind: "", name: "a", id: "1" } as any]);
    expect(out["unknown"]).toBe(1);
  });
});

describe("newRequestId", () => {
  it("produces unique ids on consecutive calls", () => {
    const ids = new Set<string>();
    for (let i = 0; i < 20; i++) ids.add(newRequestId());
    expect(ids.size).toBe(20);
  });

  it("starts with the provided prefix", () => {
    const id = newRequestId("inspector");
    expect(id.startsWith("inspector-")).toBe(true);
  });

  it("defaults prefix to 'ui-local'", () => {
    const id = newRequestId();
    expect(id.startsWith("ui-local-")).toBe(true);
  });
});
