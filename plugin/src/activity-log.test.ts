import { describe, it, expect, beforeEach } from "vitest";
import {
  _pushForTest,
  clearActivityLog,
  getActivityLog,
  isWriteTool,
  recordActivity,
} from "./activity-log";

describe("isWriteTool", () => {
  it("treats common write tool names as writes", () => {
    expect(isWriteTool("create_frame")).toBe(true);
    expect(isWriteTool("create_design_from_spec")).toBe(true);
    expect(isWriteTool("set_text")).toBe(true);
    expect(isWriteTool("delete_nodes")).toBe(true);
    expect(isWriteTool("move_nodes")).toBe(true);
    expect(isWriteTool("install_default_design_system")).toBe(true);
  });

  it("does not treat read/search/export tools as writes", () => {
    expect(isWriteTool("get_node")).toBe(false);
    expect(isWriteTool("search_nodes")).toBe(false);
    expect(isWriteTool("scan_text_nodes")).toBe(false);
    expect(isWriteTool("export_node")).toBe(false);
    expect(isWriteTool("run_design_linter")).toBe(false);
    expect(isWriteTool("apply_linter_fixes")).toBe(false);
  });

  it("returns false for empty / unknown", () => {
    expect(isWriteTool("")).toBe(false);
    expect(isWriteTool("flubber")).toBe(false);
  });
});

describe("recordActivity / getActivityLog", () => {
  beforeEach(() => clearActivityLog());

  it("records a successful create_design_from_spec call with redacted params", () => {
    const start = Date.now() - 5;
    recordActivity(
      {
        type: "create_design_from_spec",
        params: {
          parentId: "1:1",
          root: { type: "FRAME", name: "Card" },
        },
      },
      {
        type: "create_design_from_spec",
        data: {
          rootId: "1:42",
          createdCount: 3,
          refMap: { card: "1:42" },
        },
      },
      start,
    );

    const log = getActivityLog();
    expect(log.total).toBe(1);
    const entry = log.entries[0];
    expect(entry.tool).toBe("create_design_from_spec");
    expect(entry.ok).toBe(true);
    expect(entry.nodeIds).toContain("1:1");
    expect(entry.nodeIds).toContain("1:42");
    expect(entry.summary).toContain("created 3 nodes");
  });

  it("redacts large blob fields from params", () => {
    recordActivity(
      {
        type: "create_image",
        params: { imageData: "a".repeat(50_000) },
      },
      { type: "create_image", data: { nodeId: "2:1" } },
      Date.now(),
    );
    const { entries } = getActivityLog();
    expect(entries[0].params.imageData).toMatch(/\[redacted/);
  });

  it("ignores read/search tools", () => {
    recordActivity(
      { type: "get_node", params: { nodeId: "1:1" } },
      { type: "get_node", data: {} },
      Date.now(),
    );
    expect(getActivityLog().total).toBe(0);
  });

  it("records failed writes with the error message", () => {
    recordActivity(
      { type: "delete_nodes", params: { nodeIds: ["1:1"] } },
      undefined,
      Date.now() - 2,
      new Error("Node not found: 1:1"),
    );
    const { entries } = getActivityLog();
    expect(entries[0].ok).toBe(false);
    expect(entries[0].error).toContain("Node not found");
  });

  it("filters by tool and since", () => {
    _pushForTest({
      ts: 1_000_000,
      tool: "create_frame",
      nodeIds: ["1:2"],
      ok: true,
      durationMs: 1,
    });
    _pushForTest({
      ts: 2_000_000,
      tool: "set_text",
      nodeIds: ["1:2"],
      ok: true,
      durationMs: 1,
    });

    const filteredByTool = getActivityLog({ tool: "set_text" });
    expect(filteredByTool.entries).toHaveLength(1);
    expect(filteredByTool.entries[0].tool).toBe("set_text");

    const filteredBySince = getActivityLog({ since: 1_500_000 });
    expect(filteredBySince.entries.every((e) => e.tool === "set_text")).toBe(true);
  });

  it("respects capacity by dropping the oldest entries", () => {
    for (let i = 0; i < 210; i++) {
      recordActivity(
        { type: "create_frame", params: { parentId: "1:1" } },
        { type: "create_frame", data: { nodeId: `${i}:1` } },
        Date.now(),
      );
    }
    const log = getActivityLog();
    expect(log.capacity).toBe(200);
    expect(log.total).toBe(200);
    expect(log.entries).toHaveLength(200);
  });
});
