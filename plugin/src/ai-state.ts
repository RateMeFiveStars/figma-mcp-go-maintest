export const AI_STATE_NAMESPACE = "figma_mcp_go";
export const AI_STATE_KEY = "ai_workflow_state";

export type AIStateFormat = "markdown" | "json" | "text";

export type AIWorkflowState = {
  version: number;
  format: AIStateFormat;
  content: string;
  summary?: string;
  updatedAt: string;
};

const normalizeFormat = (format?: string): AIStateFormat => {
  switch (format) {
    case "json":
    case "text":
    case "markdown":
      return format;
    default:
      return "markdown";
  }
};

const parseJsonContent = (state: AIWorkflowState) => {
  if (state.format !== "json" || state.content.trim() === "") return undefined;
  try {
    return JSON.parse(state.content);
  } catch {
    return undefined;
  }
};

export const parseStoredAIState = (raw: string): AIWorkflowState | null => {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === "object" &&
      typeof parsed.content === "string"
    ) {
      return {
        version: typeof parsed.version === "number" ? parsed.version : 1,
        format: normalizeFormat(parsed.format),
        content: parsed.content,
        summary:
          typeof parsed.summary === "string" ? parsed.summary : undefined,
        updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : "",
      };
    }
    return {
      version: 0,
      format: "json",
      content: raw,
      updatedAt: "",
    };
  } catch {
    return {
      version: 0,
      format: "markdown",
      content: raw,
      updatedAt: "",
    };
  }
};

export const readAIState = () => {
  const raw = figma.root.getSharedPluginData(AI_STATE_NAMESPACE, AI_STATE_KEY);
  const state = parseStoredAIState(raw);
  return {
    exists: raw !== "",
    namespace: AI_STATE_NAMESPACE,
    key: AI_STATE_KEY,
    state,
    ...(state ? { parsedContent: parseJsonContent(state) } : {}),
  };
};

export const writeAIState = (params: any) => {
  if (!params || typeof params.content !== "string") {
    throw new Error("content is required and must be a string");
  }
  const format = normalizeFormat(params.format);
  if (format === "json" && params.content.trim() !== "") {
    try {
      JSON.parse(params.content);
    } catch (e: any) {
      throw new Error(
        `content must be valid JSON when format is json: ${e.message}`,
      );
    }
  }

  const state: AIWorkflowState = {
    version: 1,
    format,
    content: params.content,
    updatedAt: new Date().toISOString(),
    ...(typeof params.summary === "string" && params.summary !== ""
      ? { summary: params.summary }
      : {}),
  };
  const raw = JSON.stringify(state);
  figma.root.setSharedPluginData(AI_STATE_NAMESPACE, AI_STATE_KEY, raw);
  return {
    namespace: AI_STATE_NAMESPACE,
    key: AI_STATE_KEY,
    bytes: raw.length,
    state,
  };
};
