package internal

import (
	"context"
	"fmt"

	"github.com/mark3labs/mcp-go/mcp"
	"github.com/mark3labs/mcp-go/server"
)

// Consolidated "umbrella" tools that route by `op` (and optional `kind`)
// to the existing primitive RPCs.  They are intended as a smaller surface
// for small / context-constrained models — the primitives stay registered
// for backwards compatibility, but agents that only learn the four
// `manage_*` / `transform_nodes` tools can still drive the whole
// surface (styles, variables, pages, node transforms).
//
// All routing is data-driven via ConsolidatedRoute so the mapping is
// unit-testable without spinning up an MCP server.

// ConsolidatedRoute resolves an (op, kind) pair into the underlying RPC
// method name.  Returns "" + error message when the combination is not
// supported.
func ConsolidatedRoute(tool, op, kind string) (string, string) {
	switch tool {
	case "manage_style":
		switch op {
		case "create":
			switch kind {
			case "paint":
				return "create_paint_style", ""
			case "text":
				return "create_text_style", ""
			case "effect":
				return "create_effect_style", ""
			case "grid":
				return "create_grid_style", ""
			default:
				return "", fmt.Sprintf("manage_style.create requires kind in {paint,text,effect,grid}, got: %q", kind)
			}
		case "update":
			if kind == "paint" {
				return "update_paint_style", ""
			}
			return "", fmt.Sprintf("manage_style.update currently only supports kind=paint, got: %q", kind)
		case "delete":
			return "delete_style", ""
		case "list":
			return "get_styles", ""
		case "apply":
			return "apply_style_to_node", ""
		case "find_closest":
			return "find_closest_style", ""
		default:
			return "", fmt.Sprintf("manage_style.op must be one of create|update|delete|list|apply|find_closest, got: %q", op)
		}

	case "manage_variable":
		switch op {
		case "create_collection":
			return "create_variable_collection", ""
		case "add_mode":
			return "add_variable_mode", ""
		case "create":
			return "create_variable", ""
		case "set_value":
			return "set_variable_value", ""
		case "bind":
			return "bind_variable_to_node", ""
		case "delete":
			return "delete_variable", ""
		case "list_defs":
			return "get_variable_defs", ""
		default:
			return "", fmt.Sprintf("manage_variable.op must be one of create_collection|add_mode|create|set_value|bind|delete|list_defs, got: %q", op)
		}

	case "manage_page":
		switch op {
		case "add":
			return "add_page", ""
		case "delete":
			return "delete_page", ""
		case "rename":
			return "rename_page", ""
		case "list":
			return "get_pages", ""
		case "navigate":
			return "navigate_to_page", ""
		default:
			return "", fmt.Sprintf("manage_page.op must be one of add|delete|rename|list|navigate, got: %q", op)
		}

	case "transform_nodes":
		switch op {
		case "move":
			return "move_nodes", ""
		case "resize":
			return "resize_nodes", ""
		case "rotate":
			return "rotate_nodes", ""
		case "reorder":
			return "reorder_nodes", ""
		case "lock":
			return "lock_nodes", ""
		case "unlock":
			return "unlock_nodes", ""
		case "set_visible":
			return "set_visible", ""
		case "rename":
			return "rename_node", ""
		case "batch_rename":
			return "batch_rename_nodes", ""
		case "group":
			return "group_nodes", ""
		case "ungroup":
			return "ungroup_nodes", ""
		case "reparent":
			return "reparent_nodes", ""
		case "delete":
			return "delete_nodes", ""
		default:
			return "", fmt.Sprintf("transform_nodes.op must be one of move|resize|rotate|reorder|lock|unlock|set_visible|rename|batch_rename|group|ungroup|reparent|delete, got: %q", op)
		}
	}
	return "", fmt.Sprintf("unknown consolidated tool: %q", tool)
}

func dispatchConsolidated(
	ctx context.Context,
	node *Node,
	tool string,
	req mcp.CallToolRequest,
) (*mcp.CallToolResult, error) {
	args := req.GetArguments()
	op, _ := args["op"].(string)
	kind, _ := args["kind"].(string)
	rpc, errMsg := ConsolidatedRoute(tool, op, kind)
	if errMsg != "" {
		return mcp.NewToolResultError(errMsg), nil
	}
	// Forward every arg except the routing fields.
	forwarded := map[string]interface{}{}
	for k, v := range args {
		if k == "op" || k == "kind" {
			continue
		}
		forwarded[k] = v
	}
	resp, err := node.Send(ctx, rpc, nil, forwarded)
	return renderResponse(resp, err)
}

func registerConsolidatedTools(s *server.MCPServer, node *Node) {
	s.AddTool(mcp.NewTool("manage_style",
		mcp.WithDescription("Umbrella tool for paint / text / effect / grid styles. One tool covers create / update / delete / list / apply / find_closest, reducing the tool surface a small model has to learn. All non-routing params are forwarded to the underlying primitive (create_paint_style, create_text_style, ...). See those for full param docs. Examples:  manage_style({op:'create',kind:'paint',name:'Brand/Primary',color:'#2563EB'})  manage_style({op:'list'})  manage_style({op:'apply',nodeId:'4029:12345',styleId:'S:abc'})  manage_style({op:'delete',styleId:'S:abc'})"),
		mcp.WithString("op", mcp.Required(), mcp.Description("Operation: create | update | delete | list | apply | find_closest")),
		mcp.WithString("kind", mcp.Description("Style kind for create / update: paint | text | effect | grid")),
		mcp.WithString("name", mcp.Description("Style name (create)")),
		mcp.WithString("color", mcp.Description("Hex color (paint)")),
		mcp.WithString("styleId", mcp.Description("Style ID (update/delete/apply)")),
		mcp.WithString("nodeId", mcp.Description("Target node (apply)")),
		mcp.WithString("description", mcp.Description("Optional human-readable description")),
		mcp.WithNumber("fontSize", mcp.Description("Font size in px (text)")),
		mcp.WithString("fontFamily", mcp.Description("Font family (text)")),
		mcp.WithString("fontStyle", mcp.Description("Font style variant (text)")),
		mcp.WithString("type", mcp.Description("Style sub-type (effect) or kind filter (list)")),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		return dispatchConsolidated(ctx, node, "manage_style", req)
	})

	s.AddTool(mcp.NewTool("manage_variable",
		mcp.WithDescription("Umbrella tool for design tokens (Figma variables). Ops: create_collection | add_mode | create | set_value | bind | delete | list_defs. Forwards every non-routing arg to the underlying primitive. Examples:  manage_variable({op:'create_collection',name:'Tokens',modes:['Light','Dark']})  manage_variable({op:'create',collectionId:'VC:1',name:'color/primary',variableType:'COLOR'})  manage_variable({op:'bind',nodeId:'4029:12345',field:'fill',variableId:'V:1'})  manage_variable({op:'list_defs'})"),
		mcp.WithString("op", mcp.Required(), mcp.Description("Operation: create_collection | add_mode | create | set_value | bind | delete | list_defs")),
		mcp.WithString("name", mcp.Description("Collection / variable name")),
		mcp.WithString("collectionId", mcp.Description("Variable collection ID")),
		mcp.WithString("variableId", mcp.Description("Variable ID (set_value/bind/delete)")),
		mcp.WithString("variableType", mcp.Description("Variable type: COLOR | FLOAT | STRING | BOOLEAN")),
		mcp.WithString("nodeId", mcp.Description("Target node (bind)")),
		mcp.WithString("field", mcp.Description("Bound field name (bind)")),
		mcp.WithString("modeId", mcp.Description("Mode ID (set_value)")),
		mcp.WithArray("modes",
			mcp.Description("Initial modes for the new collection (create_collection)"),
			mcp.Items(map[string]any{"type": "string"}),
		),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		return dispatchConsolidated(ctx, node, "manage_variable", req)
	})

	s.AddTool(mcp.NewTool("manage_page",
		mcp.WithDescription("Umbrella tool for Figma page CRUD + navigation. Ops: add | delete | rename | list | navigate. Forwards every non-routing arg to the underlying primitive. Examples:  manage_page({op:'add',name:'Dashboard'})  manage_page({op:'navigate',pageId:'0:1'})  manage_page({op:'list'})"),
		mcp.WithString("op", mcp.Required(), mcp.Description("Operation: add | delete | rename | list | navigate")),
		mcp.WithString("name", mcp.Description("Page name (add / rename)")),
		mcp.WithString("pageId", mcp.Description("Page ID (delete / rename / navigate)")),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		return dispatchConsolidated(ctx, node, "manage_page", req)
	})

	s.AddTool(mcp.NewTool("transform_nodes",
		mcp.WithDescription("Umbrella tool for node-level transforms. Ops: move | resize | rotate | reorder | lock | unlock | set_visible | rename | batch_rename | group | ungroup | reparent | delete. Forwards every non-routing arg to the underlying primitive. Examples:  transform_nodes({op:'move',nodeIds:['4029:12345'],x:100,y:200})  transform_nodes({op:'resize',nodeIds:['4029:12345'],width:320,height:200})  transform_nodes({op:'set_visible',nodeIds:['4029:1'],visible:false})  transform_nodes({op:'group',nodeIds:['4029:1','4029:2'],name:'Card'})"),
		mcp.WithString("op", mcp.Required(), mcp.Description("Operation: move | resize | rotate | reorder | lock | unlock | set_visible | rename | batch_rename | group | ungroup | reparent | delete")),
		mcp.WithArray("nodeIds",
			mcp.Description("Target node IDs"),
			mcp.Items(map[string]any{"type": "string"}),
		),
		mcp.WithString("nodeId", mcp.Description("Single target node (rename, reparent)")),
		mcp.WithNumber("x", mcp.Description("X coordinate (move)")),
		mcp.WithNumber("y", mcp.Description("Y coordinate (move)")),
		mcp.WithNumber("width", mcp.Description("Width in px (resize)")),
		mcp.WithNumber("height", mcp.Description("Height in px (resize)")),
		mcp.WithNumber("rotation", mcp.Description("Rotation in degrees (rotate)")),
		mcp.WithBoolean("visible", mcp.Description("Visibility (set_visible)")),
		mcp.WithString("name", mcp.Description("New name (rename / group)")),
		mcp.WithString("parentId", mcp.Description("New parent (reparent)")),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		return dispatchConsolidated(ctx, node, "transform_nodes", req)
	})
}
