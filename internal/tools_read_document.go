package internal

import (
	"context"

	"github.com/mark3labs/mcp-go/mcp"
	"github.com/mark3labs/mcp-go/server"
)

func registerReadDocumentTools(s *server.MCPServer, node *Node) {
	s.AddTool(mcp.NewTool("get_document",
		mcp.WithDescription("Get the full node tree of the current page (not the whole file — only the active page). Returns all nodes recursively and can be very large. Prefer get_design_context for exploration or when token efficiency matters."),
	), makeHandler(node, "get_document", nil, nil))

	s.AddTool(mcp.NewTool("get_pages",
		mcp.WithDescription("List all pages in the document with their IDs and names. Lightweight alternative to get_document."),
	), makeHandler(node, "get_pages", nil, nil))

	s.AddTool(mcp.NewTool("get_metadata",
		mcp.WithDescription("Get metadata about the current Figma document: file name, pages, current page"),
	), makeHandler(node, "get_metadata", nil, nil))

	s.AddTool(mcp.NewTool("get_ai_state",
		mcp.WithDescription("Read persistent AI workflow state stored in this Figma file. Use before complex multi-step edits to recover prior decisions, inventory, and open tasks."),
	), makeHandler(node, "get_ai_state", nil, nil))

	s.AddTool(mcp.NewTool("get_selection",
		mcp.WithDescription("Get the nodes currently selected in Figma. Returns an empty array if nothing is selected. Use get_design_context or get_node to retrieve deeper detail about a specific node by ID."),
	), makeHandler(node, "get_selection", nil, nil))

	s.AddTool(mcp.NewTool("get_node",
		mcp.WithDescription("Get a single node by ID with full detail. Use get_nodes_info to fetch multiple nodes in one round-trip instead of calling this repeatedly. Node ID must be colon format e.g. '4029:12345', never hyphens."),
		mcp.WithString("nodeId",
			mcp.Required(),
			mcp.Description("Node ID in colon format e.g. '4029:12345'"),
		),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		nodeID, _ := req.GetArguments()["nodeId"].(string)
		resp, err := node.Send(ctx, "get_node", []string{nodeID}, nil)
		return renderResponse(resp, err)
	})

	s.AddTool(mcp.NewTool("get_nodes_info",
		mcp.WithDescription("Get full details for multiple nodes by ID in one round-trip. Prefer this over calling get_node repeatedly when you need several nodes."),
		mcp.WithArray("nodeIds",
			mcp.Required(),
			mcp.Description("List of node IDs in colon format e.g. ['4029:12345', '4029:67890']"),
			mcp.WithStringItems(),
		),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		raw, _ := req.GetArguments()["nodeIds"].([]interface{})
		nodeIDs := toStringSlice(raw)
		resp, err := node.Send(ctx, "get_nodes_info", nodeIDs, nil)
		return renderResponse(resp, err)
	})

	s.AddTool(mcp.NewTool("get_design_context",
		mcp.WithDescription("Get a depth-limited, token-efficient tree of the current selection or page. Use this instead of get_document when exploring large files. Supports detail levels (minimal/compact/full) and dedupe_components for pages heavy with repeated component instances."),
		mcp.WithNumber("depth",
			mcp.Description("How many levels deep to traverse (default 2)"),
		),
		mcp.WithString("detail",
			mcp.Description("Property verbosity: minimal (id/name/type/bounds only), compact (+fills/strokes/opacity), full (everything, default)"),
		),
		mcp.WithBoolean("dedupe_components",
			mcp.Description("When true, INSTANCE nodes are serialized compactly (mainComponentId + componentProperties + overrides array of differing text/nested content) and unique component definitions are collected once in a top-level componentDefs map. Highly token-efficient for screens with many repeated component instances."),
		),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		params := map[string]interface{}{}
		if d, ok := req.GetArguments()["depth"].(float64); ok && d > 0 {
			params["depth"] = d
		}
		if det, ok := req.GetArguments()["detail"].(string); ok && det != "" {
			params["detail"] = det
		}
		if dd, ok := req.GetArguments()["dedupe_components"].(bool); ok && dd {
			params["dedupeComponents"] = true
		}
		resp, err := node.Send(ctx, "get_design_context", nil, params)
		return renderResponse(resp, err)
	})

	s.AddTool(mcp.NewTool("search_nodes",
		mcp.WithDescription("Search for nodes by name substring and/or type within a subtree. Use this when you know (part of) the node name. Use scan_nodes_by_types when you want all nodes of a type regardless of name."),
		mcp.WithString("query",
			mcp.Required(),
			mcp.Description("Name substring to match (case-insensitive)"),
		),
		mcp.WithString("nodeId",
			mcp.Description("Scope search to this subtree (default: current page), colon format e.g. '4029:12345'"),
		),
		mcp.WithArray("types",
			mcp.Description("Filter by Figma node type e.g. ['TEXT', 'FRAME', 'COMPONENT']"),
			mcp.WithStringItems(),
		),
		mcp.WithNumber("limit",
			mcp.Description("Maximum results to return (default: 50)"),
		),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		params := map[string]interface{}{
			"query": req.GetArguments()["query"],
		}
		if id, ok := req.GetArguments()["nodeId"].(string); ok && id != "" {
			params["nodeId"] = id
		}
		if raw, ok := req.GetArguments()["types"].([]interface{}); ok && len(raw) > 0 {
			params["types"] = raw
		}
		if limit, ok := req.GetArguments()["limit"].(float64); ok && limit > 0 {
			params["limit"] = limit
		}
		resp, err := node.Send(ctx, "search_nodes", nil, params)
		return renderResponse(resp, err)
	})

	s.AddTool(mcp.NewTool("scan_text_nodes",
		mcp.WithDescription("Scan all TEXT nodes in a subtree and return their content. Shorthand for scan_nodes_by_types with ['TEXT'] — use when you only need text copy from a component or frame."),
		mcp.WithString("nodeId",
			mcp.Required(),
			mcp.Description("Root node ID to scan from, colon format e.g. '4029:12345'"),
		),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		nodeID, _ := req.GetArguments()["nodeId"].(string)
		resp, err := node.Send(ctx, "scan_text_nodes", nil, map[string]interface{}{"nodeId": nodeID})
		return renderResponse(resp, err)
	})

	s.AddTool(mcp.NewTool("scan_nodes_by_types",
		mcp.WithDescription("Find all nodes of specific types in a subtree, regardless of name. Use search_nodes instead when you need to filter by name."),
		mcp.WithString("nodeId",
			mcp.Required(),
			mcp.Description("Root node ID to scan from, colon format e.g. '4029:12345'"),
		),
		mcp.WithArray("types",
			mcp.Required(),
			mcp.Description("Node types to find e.g. ['FRAME', 'COMPONENT', 'INSTANCE']"),
			mcp.WithStringItems(),
		),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		nodeID, _ := req.GetArguments()["nodeId"].(string)
		raw, _ := req.GetArguments()["types"].([]interface{})
		resp, err := node.Send(ctx, "scan_nodes_by_types", nil, map[string]interface{}{
			"nodeId": nodeID,
			"types":  raw,
		})
		return renderResponse(resp, err)
	})

	s.AddTool(mcp.NewTool("get_reactions",
		mcp.WithDescription("Get the prototype reactions defined on a node. Returns an array of reaction objects — each has a trigger (e.g. ON_CLICK, ON_HOVER, AFTER_TIMEOUT) and an actions array (navigate to node, open URL, go back, etc.). Use set_reactions to add or replace reactions, remove_reactions to delete them."),
		mcp.WithString("nodeId",
			mcp.Required(),
			mcp.Description("Node ID in colon format e.g. '4029:12345'"),
		),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		nodeID, _ := req.GetArguments()["nodeId"].(string)
		resp, err := node.Send(ctx, "get_reactions", []string{nodeID}, nil)
		return renderResponse(resp, err)
	})

	s.AddTool(mcp.NewTool("get_viewport",
		mcp.WithDescription("Get the current Figma viewport: scroll center, zoom level, and visible bounds."),
	), makeHandler(node, "get_viewport", nil, nil))

	s.AddTool(mcp.NewTool("get_fonts",
		mcp.WithDescription("List all fonts used in the current page, sorted by usage frequency. Useful for understanding typography without scanning all text nodes."),
	), makeHandler(node, "get_fonts", nil, nil))

	s.AddTool(mcp.NewTool("run_design_linter",
		mcp.WithDescription("Audit a UI design tree for design-system errors: meaningless names, 8pt grid violations, missing auto-layout, WCAG AA contrast (large vs normal text), and children that sit outside their parent's bounds. Returns structured findings with `code`, `severity`, `suggestion`, and `fixable` flags so you can pass the fixable codes to apply_linter_fixes."),
		mcp.WithString("nodeId",
			mcp.Required(),
			mcp.Description("Root node ID to scan, colon format e.g. '4029:12345'"),
		),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		nodeID, _ := req.GetArguments()["nodeId"].(string)
		resp, err := node.Send(ctx, "run_design_linter", nil, map[string]interface{}{"nodeId": nodeID})
		return renderResponse(resp, err)
	})

	s.AddTool(mcp.NewTool("grade_design",
		mcp.WithDescription("Score a UI design subtree on 5 dimensions (typography hierarchy, color palette, spacing rhythm, visual hierarchy / CTA strength, consistency) and return concrete suggestions for the most impactful fixes. Returns 0-100 per dimension + overall score + letter grade + topSuggestions[]. Cheap and deterministic — runs entirely on the spec tree, no vision API. Use after run_design_linter to catch aesthetic issues lint can't see (e.g. 'no primary CTA stands out', 'palette is fragmented')."),
		mcp.WithString("nodeId",
			mcp.Required(),
			mcp.Description("Root node ID to grade, colon format e.g. '4029:12345'"),
		),
		mcp.WithString("focus",
			mcp.Description("Optional dimension to grade in isolation. One of: overall (default), typography, color, spacing, hierarchy, consistency."),
		),
		mcp.WithNumber("topK",
			mcp.Description("Number of top suggestions to return across all dimensions (default 5, max 20)."),
		),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		params := req.GetArguments()
		resp, err := node.Send(ctx, "grade_design", nil, params)
		return renderResponse(resp, err)
	})

	s.AddTool(mcp.NewTool("snap_to_tokens",
		mcp.WithDescription("Detect hard-coded fills, strokes, and font specs in a subtree that already match a LOCAL paint or text style. Returns findings with a stable `code`, the matching style's id+name, and a `suggestion` to bind via fillStyleId/strokeStyleId/textStyleId. Use after creating a screen with inline colors/fonts to enforce design-system reuse — model can then run apply_linter_fixes with the returned codes to auto-bind."),
		mcp.WithString("nodeId",
			mcp.Required(),
			mcp.Description("Root node ID to scan, colon format e.g. '4029:12345'"),
		),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		nodeID, _ := req.GetArguments()["nodeId"].(string)
		resp, err := node.Send(ctx, "snap_to_tokens", nil, map[string]interface{}{"nodeId": nodeID})
		return renderResponse(resp, err)
	})

	s.AddTool(mcp.NewTool("audit_consistency",
		mcp.WithDescription("Cross-screen consistency audit. Takes an array of root node IDs (typically your screens) and reports divergences in font families, primary/accent colors, spacing scales, and corner-radii. Use after creating a multi-screen flow to catch e.g. Screen A using #2563EB primary vs Screen B using #3B82F6, or different fonts on different screens. Returns per-screen summaries + aggregate union + concrete fix suggestions."),
		mcp.WithArray("rootIds",
			mcp.Required(),
			mcp.Description("Array of root node IDs (≥1) to audit together. Each ID must be in colon format e.g. '4029:12345'."),
			mcp.Items(map[string]any{"type": "string"}),
		),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		rawIDs, _ := req.GetArguments()["rootIds"].([]interface{})
		ids := make([]string, 0, len(rawIDs))
		for _, raw := range rawIDs {
			if s, ok := raw.(string); ok {
				ids = append(ids, s)
			}
		}
		resp, err := node.Send(ctx, "audit_consistency", ids, map[string]interface{}{"rootIds": ids})
		return renderResponse(resp, err)
	})

	s.AddTool(mcp.NewTool("apply_style_preset",
		mcp.WithDescription("Re-style a subtree by applying one of 4 visual presets while preserving structure / layout / content. Useful for rapid 'what if' iteration after the first draft is created. Presets: 'modern' (soft 12px radius, 1px gray stroke, subtle drop shadow), 'minimal' (0px radius, no shadow, 1.25x spacing, regular weight), 'playful' (20px radius, 2px amber stroke, bouncy orange shadow, bold text), 'brutalist' (0px radius, hard 3px black stroke, no shadow, bold text). Returns a touched count and the descriptor used."),
		mcp.WithString("nodeId",
			mcp.Required(),
			mcp.Description("Root node ID to re-style, colon format e.g. '4029:12345'"),
		),
		mcp.WithString("preset",
			mcp.Required(),
			mcp.Description("One of: modern | minimal | playful | brutalist"),
		),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		args := req.GetArguments()
		nodeID, _ := args["nodeId"].(string)
		preset, _ := args["preset"].(string)
		resp, err := node.Send(ctx, "apply_style_preset", []string{nodeID}, map[string]interface{}{
			"nodeId": nodeID,
			"preset": preset,
		})
		return renderResponse(resp, err)
	})

	s.AddTool(mcp.NewTool("adjust_density",
		mcp.WithDescription("Scale every padding and itemSpacing in a subtree by a density multiplier. Useful when the first draft feels too tight or too loose. Levels: 'compact' (0.5x), 'default' (1x — no-op), 'spacious' (1.5x). Operates only on numeric padding/itemSpacing/counterAxisSpacing fields > 0 — zeros are preserved. Returns touched count and the multiplier."),
		mcp.WithString("nodeId",
			mcp.Required(),
			mcp.Description("Root node ID, colon format e.g. '4029:12345'"),
		),
		mcp.WithString("level",
			mcp.Required(),
			mcp.Description("One of: compact | default | spacious"),
		),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		args := req.GetArguments()
		nodeID, _ := args["nodeId"].(string)
		level, _ := args["level"].(string)
		resp, err := node.Send(ctx, "adjust_density", []string{nodeID}, map[string]interface{}{
			"nodeId": nodeID,
			"level":  level,
		})
		return renderResponse(resp, err)
	})

	s.AddTool(mcp.NewTool("extract_pattern",
		mcp.WithDescription("Walk a subtree and return a reusable design-spec JSON tree (the same shape `create_design_from_spec` consumes). Use to capture a hand-crafted component pattern that the AI wants to re-instantiate elsewhere, or to seed cross-project pattern libraries / organization knowledge notes. Returns { rootId, rootName, spec } where spec is the deep-cloned structure. Read-only."),
		mcp.WithString("nodeId",
			mcp.Required(),
			mcp.Description("Root node ID to extract, colon format e.g. '4029:12345'"),
		),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		nodeID, _ := req.GetArguments()["nodeId"].(string)
		resp, err := node.Send(ctx, "extract_pattern", []string{nodeID}, map[string]interface{}{"nodeId": nodeID})
		return renderResponse(resp, err)
	})

	s.AddTool(mcp.NewTool("apply_linter_fixes",
		mcp.WithDescription("Re-run the design linter on a subtree and auto-fix every finding whose `fixable` flag is true (padding/spacing rounded to 8pt grid, auto-layout enabled on multi-child frames). Optionally filter by rule `codes` or specific `nodeIds`. Use after run_design_linter to close the feedback loop without manual edits."),
		mcp.WithString("nodeId",
			mcp.Required(),
			mcp.Description("Root node ID to scan/fix, colon format e.g. '4029:12345'"),
		),
		mcp.WithArray("codes",
			mcp.Description("Optional rule codes to apply (default: all fixable). Currently supports 'padding_not_8pt', 'item_spacing_not_8pt', 'missing_autolayout'."),
			mcp.Items(map[string]any{"type": "string"}),
		),
		mcp.WithArray("nodeIds",
			mcp.Description("Optional list of specific node IDs to fix (default: every fixable finding under the root)."),
			mcp.Items(map[string]any{"type": "string"}),
		),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		args := req.GetArguments()
		nodeID, _ := args["nodeId"].(string)
		params := map[string]interface{}{
			"nodeId": nodeID,
		}
		if codes, ok := args["codes"].([]interface{}); ok {
			params["codes"] = codes
		}
		if ids, ok := args["nodeIds"].([]interface{}); ok {
			params["nodeIds"] = ids
		}
		resp, err := node.Send(ctx, "apply_linter_fixes", []string{nodeID}, params)
		return renderResponse(resp, err)
	})

	s.AddTool(mcp.NewTool("get_activity_log",
		mcp.WithDescription("Return the recent in-memory log of write tool invocations (capacity 200). Useful after disconnect/resume so the agent can see what was just touched without re-reading the whole document. Filterable by tool name and timestamp."),
		mcp.WithString("tool",
			mcp.Description("Optional tool name to filter by (e.g. 'create_design_from_spec')."),
		),
		mcp.WithNumber("since",
			mcp.Description("Optional unix epoch milliseconds. Only entries with ts >= since are returned."),
		),
		mcp.WithNumber("limit",
			mcp.Description("Optional maximum number of entries to return (most recent first)."),
		),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		args := req.GetArguments()
		params := map[string]interface{}{}
		if v, ok := args["tool"].(string); ok && v != "" {
			params["tool"] = v
		}
		if v, ok := args["since"].(float64); ok {
			params["since"] = v
		}
		if v, ok := args["limit"].(float64); ok {
			params["limit"] = v
		}
		resp, err := node.Send(ctx, "get_activity_log", nil, params)
		return renderResponse(resp, err)
	})

	s.AddTool(mcp.NewTool("audit_design_state",
		mcp.WithDescription("Synthesize a single 'where am I?' report for an AI agent: saved ai_state metadata, recursive frame inventory, pending lint findings, recent activity log, and which IDs in saved state no longer exist. Call this after disconnect or before making a new batch when resuming a session. Defaults to the current page; pass nodeId or rootName to scope."),
		mcp.WithString("nodeId",
			mcp.Description("Optional node ID (colon format) to audit. Takes precedence over rootName."),
		),
		mcp.WithString("rootName",
			mcp.Description("Optional name of a direct child of the current page to audit (e.g. 'Dashboard'). Falls back to the current page when not found."),
		),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		args := req.GetArguments()
		params := map[string]interface{}{}
		if v, ok := args["nodeId"].(string); ok && v != "" {
			params["nodeId"] = v
		}
		if v, ok := args["rootName"].(string); ok && v != "" {
			params["rootName"] = v
		}
		resp, err := node.Send(ctx, "audit_design_state", nil, params)
		return renderResponse(resp, err)
	})

	s.AddTool(mcp.NewTool("export_code",
		mcp.WithDescription("Export a Figma subtree as source code for handoff. Walks the selected node (or `nodeId`) and emits framework-appropriate code: React JSX (with Tailwind arbitrary-value classes, inline style objects, or external CSS), HTML, Vue SFC, or a basic SwiftUI struct. Maps fills, strokes, corner radius, auto-layout (flex direction / gap / align / justify / wrap), padding, fixed width/height, and text styles (font family/weight/size/lineHeight/letterSpacing/align). Image fills emit <img> with a `placehold.co` placeholder and a warning so the consumer knows to export the asset. Returns { framework, styling, componentName, code, notes[] }. Tailwind output uses arbitrary-value syntax (bg-[#2563EB], p-[16px], rounded-[8px]) which is 100% accurate without a Tailwind config mapping."),
		mcp.WithString("nodeId",
			mcp.Description("Node ID (colon format) to export. Defaults to the first currently-selected node."),
		),
		mcp.WithString("framework",
			mcp.Required(),
			mcp.Description("Target framework: 'react' | 'html' | 'vue' | 'swiftui'."),
		),
		mcp.WithString("styling",
			mcp.Description("Styling mode: 'tailwind' (default for react/html), 'inline', or 'css'. SwiftUI ignores this."),
		),
		mcp.WithString("componentName",
			mcp.Description("Override the generated component name (defaults to PascalCased layer name)."),
		),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		args := req.GetArguments()
		params := map[string]interface{}{}
		for _, k := range []string{"nodeId", "framework", "styling", "componentName"} {
			if v, ok := args[k].(string); ok && v != "" {
				params[k] = v
			}
		}
		resp, err := node.Send(ctx, "export_code", nil, params)
		return renderResponse(resp, err)
	})

	s.AddTool(mcp.NewTool("audit_a11y",
		mcp.WithDescription("Run a WCAG 2.2 accessibility audit over a Figma subtree (or the current page when no nodeId is supplied). Checks text contrast against ancestor backgrounds (A11Y_CONTRAST_TEXT, AA 4.5:1 / 3.0:1 large or AAA 7.0:1 / 4.5:1 large), body text size >= 12pt (A11Y_TEXT_TOO_SMALL), touch-target size for interactively-named nodes (A11Y_TOUCH_TARGET_SMALL, AA >= 24x24 / AAA >= 44x44), heading-level skips when text styles are named Heading/H1..H6 (A11Y_HEADING_SKIP), and generic / missing image names (A11Y_IMAGE_NO_NAME). Returns { rootId, rootName, level, nodesScanned, findings[], summary{ total, bySeverity, byCode, passes[] } } so an agent can drive fix loops."),
		mcp.WithString("nodeId",
			mcp.Description("Optional node ID (colon format) to audit. Defaults to the current page."),
		),
		mcp.WithString("level",
			mcp.Description("WCAG conformance level: 'AA' (default) or 'AAA'."),
		),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		args := req.GetArguments()
		params := map[string]interface{}{}
		if v, ok := args["nodeId"].(string); ok && v != "" {
			params["nodeId"] = v
		}
		if v, ok := args["level"].(string); ok && v != "" {
			params["level"] = v
		}
		resp, err := node.Send(ctx, "audit_a11y", nil, params)
		return renderResponse(resp, err)
	})
}
