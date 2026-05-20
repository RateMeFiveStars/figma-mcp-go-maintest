package internal

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/mark3labs/mcp-go/mcp"
	"github.com/mark3labs/mcp-go/server"
)

// orgKnowledge is the lazily-initialized singleton used by the four
// org_knowledge tools.  Tests can swap the path via the
// FIGMA_MCP_KNOWLEDGE_PATH environment variable.
var orgKnowledge = NewOrgKnowledgeStore("")

// SetOrgKnowledgeStoreForTesting swaps the singleton for tests.
func SetOrgKnowledgeStoreForTesting(s *OrgKnowledgeStore) {
	orgKnowledge = s
}

func registerOrgKnowledgeTools(s *server.MCPServer) {
	s.AddTool(mcp.NewTool("set_org_knowledge",
		mcp.WithDescription("Store a piece of cross-session knowledge that persists across Figma file switches, Figma restarts, and Go server restarts.  Unlike set_ai_state (which lives in the .fig file and is lost when the document is moved), this writes to ~/.figma-mcp-go/knowledge.json on the host running the MCP server, so it stays with the user across every project.  Use it to remember user-approved patterns, brand decisions the user has signed off on, or a Tailwind/component spec snippet they want reused everywhere.  Idempotent — calling set on an existing tag overwrites it (and bumps updatedAt)."),
		mcp.WithString("tag", mcp.Required(), mcp.Description("Short identifier for the entry, e.g. 'dashboard-pattern', 'brand-blue', 'preferred-font'.  Required.")),
		mcp.WithString("value", mcp.Required(), mcp.Description("Value to store.  May be a plain string OR a JSON-encoded object/array (we attempt to parse JSON automatically — if parsing fails, the raw string is stored).")),
		mcp.WithString("notes", mcp.Description("Optional human-readable notes about why this entry exists (e.g. 'User approved 2026-04-12').")),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		args := req.GetArguments()
		tag, _ := args["tag"].(string)
		notesRaw, _ := args["notes"].(string)
		rawValue, _ := args["value"].(string)
		if tag == "" {
			return mcp.NewToolResultError("tag is required"), nil
		}
		// Try to parse value as JSON; fall back to raw string.
		var parsed interface{}
		if err := json.Unmarshal([]byte(rawValue), &parsed); err != nil || rawValue == "" {
			parsed = rawValue
		}
		entry, err := orgKnowledge.Set(tag, parsed, notesRaw)
		if err != nil {
			return mcp.NewToolResultError(fmt.Sprintf("set_org_knowledge failed: %v", err)), nil
		}
		buf, _ := json.MarshalIndent(map[string]any{"entry": entry}, "", "  ")
		return mcp.NewToolResultText(string(buf)), nil
	})

	s.AddTool(mcp.NewTool("get_org_knowledge",
		mcp.WithDescription("Retrieve cross-session knowledge entries.  Pass `tag` for a specific entry; omit `tag` to list every entry sorted alphabetically.  Returns { entries: [...] } so callers can iterate the same way for both modes.  Empty result is NOT an error — it just means nothing has been set yet."),
		mcp.WithString("tag", mcp.Description("If provided, returns just this one entry (or empty entries[] if missing).  Otherwise lists everything.")),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		args := req.GetArguments()
		tag, _ := args["tag"].(string)
		out := map[string]any{}
		if tag != "" {
			e, err := orgKnowledge.Get(tag)
			if err != nil {
				return mcp.NewToolResultError(fmt.Sprintf("get_org_knowledge failed: %v", err)), nil
			}
			if e == nil {
				out["entries"] = []OrgKnowledgeEntry{}
			} else {
				out["entries"] = []OrgKnowledgeEntry{*e}
			}
		} else {
			list, err := orgKnowledge.List()
			if err != nil {
				return mcp.NewToolResultError(fmt.Sprintf("get_org_knowledge failed: %v", err)), nil
			}
			out["entries"] = list
		}
		buf, _ := json.MarshalIndent(out, "", "  ")
		return mcp.NewToolResultText(string(buf)), nil
	})

	s.AddTool(mcp.NewTool("delete_org_knowledge",
		mcp.WithDescription("Remove a cross-session knowledge entry by tag.  Returns { deleted: bool, tag } where deleted=false means the tag was not present (this is not treated as an error)."),
		mcp.WithString("tag", mcp.Required(), mcp.Description("Tag of the entry to remove.  Required.")),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		args := req.GetArguments()
		tag, _ := args["tag"].(string)
		if tag == "" {
			return mcp.NewToolResultError("tag is required"), nil
		}
		found, err := orgKnowledge.Delete(tag)
		if err != nil {
			return mcp.NewToolResultError(fmt.Sprintf("delete_org_knowledge failed: %v", err)), nil
		}
		buf, _ := json.MarshalIndent(map[string]any{"deleted": found, "tag": tag}, "", "  ")
		return mcp.NewToolResultText(string(buf)), nil
	})

	s.AddTool(mcp.NewTool("list_org_knowledge_tags",
		mcp.WithDescription("List just the tag names of every stored cross-session entry (compact — no values, no notes).  Cheap to call before deciding whether to fetch a specific entry.  Returns { tags: [...] }."),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		list, err := orgKnowledge.List()
		if err != nil {
			return mcp.NewToolResultError(fmt.Sprintf("list_org_knowledge_tags failed: %v", err)), nil
		}
		tags := make([]string, 0, len(list))
		for _, e := range list {
			tags = append(tags, e.Tag)
		}
		buf, _ := json.MarshalIndent(map[string]any{"tags": tags}, "", "  ")
		return mcp.NewToolResultText(string(buf)), nil
	})
}
