import { describe, it, expect, beforeEach } from "vitest";
import { handleReadDocumentRequest } from "./read-document";
import { handleWriteModifyRequest } from "./write-modify";

let sharedData: Record<string, string>;
let commitUndoCalled: boolean;

const makeRequest = (type: string, params?: any) => ({
  type,
  requestId: "req-test-1",
  nodeIds: [],
  params: params ?? {},
});

beforeEach(() => {
  sharedData = {};
  commitUndoCalled = false;
  (globalThis as any).figma = {
    root: {
      name: "Test File",
      children: [],
      getSharedPluginData: (namespace: string, key: string) =>
        sharedData[`${namespace}:${key}`] ?? "",
      setSharedPluginData: (namespace: string, key: string, value: string) => {
        sharedData[`${namespace}:${key}`] = value;
      },
    },
    currentPage: {
      id: "0:1",
      name: "Page 1",
      selection: [],
    },
    commitUndo: () => {
      commitUndoCalled = true;
    },
  };
});

describe("ai workflow state", () => {
  it("returns an empty state when nothing has been stored", async () => {
    const res = await handleReadDocumentRequest(makeRequest("get_ai_state"));
    expect(res?.data.exists).toBe(false);
    expect(res?.data.state).toBeNull();
  });

  it("stores markdown state in shared plugin data", async () => {
    const write = await handleWriteModifyRequest(
      makeRequest("set_ai_state", {
        content: "# Dashboard\n\n- Use 8pt grid",
        format: "markdown",
        summary: "Dashboard checkpoint",
      }),
    );
    expect(write?.data.bytes).toBeGreaterThan(0);
    expect(write?.data.state.summary).toBe("Dashboard checkpoint");
    expect(commitUndoCalled).toBe(true);

    const read = await handleReadDocumentRequest(makeRequest("get_ai_state"));
    expect(read?.data.exists).toBe(true);
    expect(read?.data.state.content).toContain("Dashboard");
    expect(read?.data.state.format).toBe("markdown");
  });

  it("stores JSON state and returns parsed content", async () => {
    await handleWriteModifyRequest(
      makeRequest("set_ai_state", {
        content: '{"page":"Checkout","openTasks":["lint"]}',
        format: "json",
      }),
    );

    const read = await handleReadDocumentRequest(makeRequest("get_ai_state"));
    expect(read?.data.state.format).toBe("json");
    expect(read?.data.parsedContent.page).toBe("Checkout");
    expect(read?.data.parsedContent.openTasks).toEqual(["lint"]);
  });

  it("rejects invalid JSON when format is json", async () => {
    await expect(
      handleWriteModifyRequest(
        makeRequest("set_ai_state", {
          content: "{bad json",
          format: "json",
        }),
      ),
    ).rejects.toThrow("content must be valid JSON");
  });
});
