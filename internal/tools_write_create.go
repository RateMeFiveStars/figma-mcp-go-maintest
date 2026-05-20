package internal

import (
	"context"
	"encoding/json"

	"github.com/mark3labs/mcp-go/mcp"
	"github.com/mark3labs/mcp-go/server"
)

var createDesignFromSpecSchema = json.RawMessage(`{
  "type": "object",
  "additionalProperties": false,
  "required": ["root"],
  "properties": {
    "parentId": {
      "type": "string",
      "description": "Parent node ID in colon format. Defaults to current page."
    },
    "mode": {
      "type": "string",
      "enum": ["append", "replace_by_name"],
      "description": "append creates the tree under parent. replace_by_name removes an existing direct child with the same root.name first."
    },
    "selectRoot": {
      "type": "boolean",
      "description": "Select the newly-created root node after creation."
    },
    "scrollToRoot": {
      "type": "boolean",
      "description": "Scroll and zoom the Figma viewport to the newly-created root node."
    },
    "preview": {
      "type": "boolean",
      "description": "Export a PNG preview of the newly-created root node in the response."
    },
    "verify": {
      "type": "boolean",
      "description": "After creation, return a verification object with a PNG screenshot and a full lint pass over the new subtree. Combine with apply_linter_fixes to close the feedback loop."
    },
    "smartDefaults": {
      "type": "boolean",
      "description": "Apply smart defaults to the spec (font Inter, padding 16, gap 12, placeholder fills, default text color) before creation. Defaults to true. Set to false to opt out."
    },
    "smartDefaultsOptions": {
      "type": "object",
      "additionalProperties": true,
      "description": "Override individual smart defaults. Keys: fontFamily, fillColor, textColor, padding, itemSpacing, fontSize."
    },
    "root": {
      "$ref": "#/$defs/designNode"
    }
  },
  "$defs": {
    "designNode": {
      "type": "object",
      "additionalProperties": true,
      "required": ["type"],
      "properties": {
        "type": {
          "type": "string",
          "enum": ["FRAME", "RECTANGLE", "ELLIPSE", "TEXT", "IMAGE", "INSTANCE", "SECTION", "LINE"]
        },
        "ref": {
          "type": "string",
          "description": "Optional stable reference key returned in refMap."
        },
        "name": { "type": "string" },
        "x": { "type": "number" },
        "y": { "type": "number" },
        "width": { "type": "number" },
        "height": { "type": "number" },
        "text": { "type": "string" },
        "fontFamily": { "type": "string" },
        "fontStyle": { "type": "string" },
        "fontSize": { "type": "number" },
        "fillColor": { "type": "string" },
        "fillStyleId": { "type": "string", "description": "Paint style ID, or '@name' to reference a local paint style by name (e.g. '@Primary/500')." },
        "fillOpacity": { "type": "number" },
        "strokeColor": { "type": "string" },
        "strokeStyleId": { "type": "string", "description": "Paint style ID, or '@name' to reference a local paint style by name." },
        "strokeWeight": { "type": "number" },
        "strokeOpacity": { "type": "number" },
        "textStyleId": { "type": "string", "description": "Text style ID, or '@name' to reference a local text style by name (e.g. '@Body/Regular')." },
        "cornerRadius": { "type": "number" },
        "opacity": { "type": "number" },
        "visible": { "type": "boolean" },
        "rotation": { "type": "number" },
        "imageData": {
          "type": "string",
          "description": "Base64 image data for IMAGE nodes."
        },
        "scaleMode": {
          "type": "string",
          "enum": ["FILL", "FIT", "CROP", "TILE"]
        },
        "componentId": {
          "type": "string",
          "description": "Local component node ID for INSTANCE nodes."
        },
        "componentKey": {
          "type": "string",
          "description": "Published component key for INSTANCE nodes."
        },
        "component": {
          "type": "string",
          "description": "Reference a local component by name with '@' prefix (e.g. '@Button/Primary'). Use this instead of componentId when you only know the component name."
        },
        "componentProperties": {
          "type": "object",
          "description": "Map of component property name -> value, applied with setProperties() after INSTANCE creation (e.g. {'Label#1': 'Save', 'Variant': 'Primary'})."
        },
        "overrides": {
          "type": "object",
          "description": "INSTANCE child overrides keyed by child name (or 'name/name' path). Each value is a partial spec (text, fills, visibility, etc.) and may contain nested 'children' overrides."
        },
        "layout": { "type": "object" },
        "layoutChild": { "type": "object" },
        "constraints": { "type": "object" },
        "textAlignHorizontal": {
          "type": "string",
          "enum": ["LEFT", "CENTER", "RIGHT", "JUSTIFIED"],
          "description": "Horizontal text alignment for TEXT nodes."
        },
        "lineHeightValue": { "type": "number", "description": "Line height value for TEXT nodes." },
        "lineHeightUnit": { "type": "string", "enum": ["PIXELS", "PERCENT"], "description": "Line height unit (default PIXELS)." },
        "letterSpacingValue": { "type": "number", "description": "Letter spacing value for TEXT nodes." },
        "letterSpacingUnit": { "type": "string", "enum": ["PIXELS", "PERCENT"], "description": "Letter spacing unit (default PIXELS)." },
        "textDecoration": { "type": "string", "enum": ["NONE", "UNDERLINE", "STRIKETHROUGH"], "description": "Text decoration for TEXT nodes." },
        "textCase": { "type": "string", "enum": ["ORIGINAL", "UPPER", "LOWER", "TITLE"], "description": "Text case transform for TEXT nodes." },
        "gradient": {
          "type": "object",
          "description": "Gradient fill spec with gradientType, gradientStops, gradientAngle.",
          "properties": {
            "gradientType": { "type": "string", "enum": ["GRADIENT_LINEAR", "GRADIENT_RADIAL"] },
            "gradientStops": {
              "type": "array",
              "items": {
                "type": "object",
                "properties": {
                  "color": { "type": "string" },
                  "position": { "type": "number" }
                }
              }
            },
            "gradientAngle": { "type": "number" }
          }
        },
        "effects": {
          "type": "array",
          "items": { "type": "object" }
        },
        "layoutGrids": {
          "type": "array",
          "description": "Layout grids (columns/rows/grid) attached to FRAME nodes. Use for responsive UIs (e.g. 12-column web grid).",
          "items": {
            "type": "object",
            "properties": {
              "pattern": { "type": "string", "enum": ["COLUMNS", "ROWS", "GRID"] },
              "alignment": { "type": "string", "enum": ["MIN", "MAX", "CENTER", "STRETCH"], "description": "For COLUMNS/ROWS only." },
              "count": { "type": "number", "description": "Number of tracks for COLUMNS/ROWS (e.g. 12)." },
              "gutterSize": { "type": "number", "description": "Spacing between tracks for COLUMNS/ROWS." },
              "sectionSize": { "type": "number", "description": "Track size in px (COLUMNS/ROWS, or cell size for GRID)." },
              "offset": { "type": "number", "description": "Outer offset for COLUMNS/ROWS with MIN/MAX/CENTER alignment." },
              "color": { "type": "string", "description": "Grid colour as hex (default semi-transparent blue)." },
              "opacity": { "type": "number", "description": "Optional alpha override." },
              "visible": { "type": "boolean" }
            }
          }
        },
        "textAutoResize": {
          "type": "string",
          "enum": ["NONE", "WIDTH", "HEIGHT", "WIDTH_AND_HEIGHT", "TRUNCATE"],
          "description": "Auto-resize behaviour for TEXT nodes. Use TRUNCATE with maxLines to clip overflow."
        },
        "textTruncation": {
          "type": "string",
          "enum": ["DISABLED", "ENDING"],
          "description": "Whether to clip overflowing text with an ellipsis (TEXT nodes)."
        },
        "maxLines": { "type": "number", "description": "Maximum lines before truncation (TEXT nodes). Requires textTruncation = ENDING." },
        "strokeAlign": {
          "type": "string",
          "enum": ["INSIDE", "OUTSIDE", "CENTER"],
          "description": "Where the stroke sits relative to the shape edge."
        },
        "strokeCap": {
          "type": "string",
          "enum": ["NONE", "ROUND", "SQUARE", "ARROW_LINES", "ARROW_EQUILATERAL"]
        },
        "strokeJoin": {
          "type": "string",
          "enum": ["MITER", "BEVEL", "ROUND"]
        },
        "dashPattern": {
          "type": "array",
          "items": { "type": "number" },
          "description": "Dash pattern e.g. [4, 2] for 4-on/2-off dashes."
        },
        "strokeWeightTop": { "type": "number" },
        "strokeWeightRight": { "type": "number" },
        "strokeWeightBottom": { "type": "number" },
        "strokeWeightLeft": { "type": "number" },
        "children": {
          "type": "array",
          "items": {
            "type": "object",
            "$ref": "#/$defs/designNode"
          }
        }
      }
    }
  }
}`)

func registerWriteCreateTools(s *server.MCPServer, node *Node) {
	s.AddTool(mcp.NewToolWithRawSchema("create_design_from_spec",
		"Create a complete Figma screen or component tree from a structured design spec in one request. Supports frames (with optional layoutGrids for column/row responsive layouts), shapes, text (with textAutoResize/maxLines), images, sections, instances, auto-layout, fills, advanced strokes (alignment/dash/per-side weights), effects, layoutChild sizing (HUG/FILL/FIXED), optional PNG preview, and verify mode (auto screenshot + auto lint). Smart defaults (Inter font, 16px padding, 12px gap, placeholder colors) fill in missing fields automatically; set smartDefaults=false to opt out.",
		createDesignFromSpecSchema,
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		params := req.GetArguments()
		resp, err := node.Send(ctx, "create_design_from_spec", nil, params)
		return renderResponse(resp, err)
	})

	s.AddTool(mcp.NewTool("create_frame",
		mcp.WithDescription("Create a new frame on the current page or inside a parent node."),
		mcp.WithNumber("x", mcp.Description("X position (default 0)")),
		mcp.WithNumber("y", mcp.Description("Y position (default 0)")),
		mcp.WithNumber("width", mcp.Description("Width in pixels (default 100)")),
		mcp.WithNumber("height", mcp.Description("Height in pixels (default 100)")),
		mcp.WithString("name", mcp.Description("Frame name")),
		mcp.WithString("fillColor", mcp.Description("Fill color as hex e.g. #FFFFFF")),
		mcp.WithString("layoutMode", mcp.Description("Auto-layout direction: HORIZONTAL, VERTICAL, or NONE")),
		mcp.WithNumber("paddingTop", mcp.Description("Auto-layout top padding")),
		mcp.WithNumber("paddingRight", mcp.Description("Auto-layout right padding")),
		mcp.WithNumber("paddingBottom", mcp.Description("Auto-layout bottom padding")),
		mcp.WithNumber("paddingLeft", mcp.Description("Auto-layout left padding")),
		mcp.WithNumber("itemSpacing", mcp.Description("Auto-layout gap between children")),
		mcp.WithString("primaryAxisAlignItems", mcp.Description("Main-axis alignment: MIN, CENTER, MAX, or SPACE_BETWEEN")),
		mcp.WithString("counterAxisAlignItems", mcp.Description("Cross-axis alignment: MIN, CENTER, MAX, or BASELINE")),
		mcp.WithString("primaryAxisSizingMode", mcp.Description("Main-axis sizing: FIXED or AUTO (hug)")),
		mcp.WithString("counterAxisSizingMode", mcp.Description("Cross-axis sizing: FIXED or AUTO (hug)")),
		mcp.WithString("layoutWrap", mcp.Description("Wrap behaviour: NO_WRAP or WRAP")),
		mcp.WithNumber("counterAxisSpacing", mcp.Description("Gap between wrapped rows/columns (only when layoutWrap is WRAP)")),
		mcp.WithString("parentId", mcp.Description("Parent node ID in colon format. Defaults to current page.")),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		params := req.GetArguments()
		resp, err := node.Send(ctx, "create_frame", nil, params)
		return renderResponse(resp, err)
	})

	s.AddTool(mcp.NewTool("create_rectangle",
		mcp.WithDescription("Create a new rectangle on the current page or inside a parent node."),
		mcp.WithNumber("x", mcp.Description("X position (default 0)")),
		mcp.WithNumber("y", mcp.Description("Y position (default 0)")),
		mcp.WithNumber("width", mcp.Description("Width in pixels (default 100)")),
		mcp.WithNumber("height", mcp.Description("Height in pixels (default 100)")),
		mcp.WithString("name", mcp.Description("Rectangle name")),
		mcp.WithString("fillColor", mcp.Description("Fill color as hex e.g. #FF5733")),
		mcp.WithNumber("cornerRadius", mcp.Description("Corner radius in pixels")),
		mcp.WithString("parentId", mcp.Description("Parent node ID in colon format. Defaults to current page.")),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		params := req.GetArguments()
		resp, err := node.Send(ctx, "create_rectangle", nil, params)
		return renderResponse(resp, err)
	})

	s.AddTool(mcp.NewTool("create_ellipse",
		mcp.WithDescription("Create a new ellipse (circle/oval) on the current page or inside a parent node."),
		mcp.WithNumber("x", mcp.Description("X position (default 0)")),
		mcp.WithNumber("y", mcp.Description("Y position (default 0)")),
		mcp.WithNumber("width", mcp.Description("Width in pixels (default 100)")),
		mcp.WithNumber("height", mcp.Description("Height in pixels (default 100)")),
		mcp.WithString("name", mcp.Description("Ellipse name")),
		mcp.WithString("fillColor", mcp.Description("Fill color as hex e.g. #3B82F6")),
		mcp.WithString("parentId", mcp.Description("Parent node ID in colon format. Defaults to current page.")),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		params := req.GetArguments()
		resp, err := node.Send(ctx, "create_ellipse", nil, params)
		return renderResponse(resp, err)
	})

	s.AddTool(mcp.NewTool("create_text",
		mcp.WithDescription("Create a new text node on the current page or inside a parent node. The font is loaded automatically before insertion. Returns the created node ID and bounds. Use set_text to update the content of an existing text node."),
		mcp.WithString("text",
			mcp.Required(),
			mcp.Description("Text content to display"),
		),
		mcp.WithNumber("x", mcp.Description("X position in pixels (default 0)")),
		mcp.WithNumber("y", mcp.Description("Y position in pixels (default 0)")),
		mcp.WithNumber("fontSize", mcp.Description("Font size in pixels (default 14)")),
		mcp.WithString("fontFamily", mcp.Description("Font family name e.g. 'Inter', 'Roboto', 'SF Pro Display' (default Inter). Must be a font installed in Figma.")),
		mcp.WithString("fontStyle", mcp.Description("Font style variant e.g. 'Regular', 'Bold', 'Italic', 'Medium', 'SemiBold' (default Regular). Must match an available style for the chosen fontFamily.")),
		mcp.WithString("fillColor", mcp.Description("Text color as hex e.g. #000000 (default black)")),
		mcp.WithString("textAlignHorizontal", mcp.Description("Horizontal text alignment: LEFT (default), CENTER, RIGHT, or JUSTIFIED")),
		mcp.WithNumber("lineHeightValue", mcp.Description("Line height value in pixels or percent")),
		mcp.WithString("lineHeightUnit", mcp.Description("Line height unit: PIXELS (default) or PERCENT")),
		mcp.WithNumber("letterSpacingValue", mcp.Description("Letter spacing value in pixels or percent")),
		mcp.WithString("letterSpacingUnit", mcp.Description("Letter spacing unit: PIXELS (default) or PERCENT")),
		mcp.WithString("textDecoration", mcp.Description("Text decoration: NONE (default), UNDERLINE, or STRIKETHROUGH")),
		mcp.WithString("textCase", mcp.Description("Text case transform: ORIGINAL (default), UPPER, LOWER, or TITLE")),
		mcp.WithString("name", mcp.Description("Node name shown in the layers panel (defaults to the text content)")),
		mcp.WithString("parentId", mcp.Description("Parent node ID in colon format. Defaults to current page.")),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		params := req.GetArguments()
		resp, err := node.Send(ctx, "create_text", nil, params)
		return renderResponse(resp, err)
	})

	s.AddTool(mcp.NewTool("import_image",
		mcp.WithDescription("Import a base64-encoded image into Figma as a rectangle with an image fill. Use get_screenshot to capture images or provide your own base64 PNG/JPG."),
		mcp.WithString("imageData",
			mcp.Required(),
			mcp.Description("Base64-encoded image data (PNG or JPG)"),
		),
		mcp.WithNumber("x", mcp.Description("X position (default 0)")),
		mcp.WithNumber("y", mcp.Description("Y position (default 0)")),
		mcp.WithNumber("width", mcp.Description("Width in pixels (default 200)")),
		mcp.WithNumber("height", mcp.Description("Height in pixels (default 200)")),
		mcp.WithString("name", mcp.Description("Node name")),
		mcp.WithString("scaleMode", mcp.Description("Image scale mode: FILL (default), FIT, CROP, or TILE")),
		mcp.WithString("parentId", mcp.Description("Parent node ID in colon format. Defaults to current page.")),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		params := map[string]interface{}{
			"imageData": req.GetArguments()["imageData"],
		}
		if x, ok := req.GetArguments()["x"].(float64); ok {
			params["x"] = x
		}
		if y, ok := req.GetArguments()["y"].(float64); ok {
			params["y"] = y
		}
		if w, ok := req.GetArguments()["width"].(float64); ok {
			params["width"] = w
		}
		if h, ok := req.GetArguments()["height"].(float64); ok {
			params["height"] = h
		}
		if n, ok := req.GetArguments()["name"].(string); ok && n != "" {
			params["name"] = n
		}
		if sm, ok := req.GetArguments()["scaleMode"].(string); ok && sm != "" {
			params["scaleMode"] = sm
		}
		if pid, ok := req.GetArguments()["parentId"].(string); ok && pid != "" {
			params["parentId"] = pid
		}
		resp, err := node.Send(ctx, "import_image", nil, params)
		return renderResponse(resp, err)
	})

	s.AddTool(mcp.NewTool("create_component",
		mcp.WithDescription("Convert an existing FRAME node into a reusable COMPONENT. The frame is replaced in place by the new component."),
		mcp.WithString("nodeId",
			mcp.Required(),
			mcp.Description("FRAME node ID to convert, in colon format e.g. '4029:12345'"),
		),
		mcp.WithString("name", mcp.Description("Optional name for the component. Defaults to the frame's current name.")),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		nodeID, _ := req.GetArguments()["nodeId"].(string)
		nodeID = NormalizeNodeID(nodeID)
		params := map[string]interface{}{}
		if name, ok := req.GetArguments()["name"].(string); ok && name != "" {
			params["name"] = name
		}
		resp, err := node.Send(ctx, "create_component", []string{nodeID}, params)
		return renderResponse(resp, err)
	})

	s.AddTool(mcp.NewTool("create_section",
		mcp.WithDescription("Create a Figma Section node on the current page. Sections are the modern way to organize frames and groups on a page."),
		mcp.WithString("name", mcp.Description("Section name (default 'Section')")),
		mcp.WithNumber("x", mcp.Description("X position (default 0)")),
		mcp.WithNumber("y", mcp.Description("Y position (default 0)")),
		mcp.WithNumber("width", mcp.Description("Width in pixels")),
		mcp.WithNumber("height", mcp.Description("Height in pixels")),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		params := map[string]interface{}{}
		if name, ok := req.GetArguments()["name"].(string); ok && name != "" {
			params["name"] = name
		}
		if x, ok := req.GetArguments()["x"].(float64); ok {
			params["x"] = x
		}
		if y, ok := req.GetArguments()["y"].(float64); ok {
			params["y"] = y
		}
		if w, ok := req.GetArguments()["width"].(float64); ok {
			params["width"] = w
		}
		if h, ok := req.GetArguments()["height"].(float64); ok {
			params["height"] = h
		}
		resp, err := node.Send(ctx, "create_section", nil, params)
		return renderResponse(resp, err)
	})

	s.AddTool(mcp.NewTool("import_svg",
		mcp.WithDescription("Create a new Vector node from raw SVG code (e.g. for icons or complex shapes). The SVG string must be a valid, complete <svg> element."),
		mcp.WithString("svg", mcp.Required(), mcp.Description("Raw SVG string e.g. '<svg>...</svg>'")),
		mcp.WithString("parentId", mcp.Description("Optional parent node ID in colon format")),
		mcp.WithString("name", mcp.Description("Optional node name")),
		mcp.WithNumber("x", mcp.Description("X position")),
		mcp.WithNumber("y", mcp.Description("Y position")),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		params := req.GetArguments()
		resp, err := node.Send(ctx, "import_svg", nil, params)
		return renderResponse(resp, err)
	})

	s.AddTool(mcp.NewTool("create_from_template",
		mcp.WithDescription("Expand a built-in UI template into a full design-spec tree and create it on the canvas in one call. Atomic templates: button, card, nav-bar, form-field, list-item, modal-dialog, hero-section, feature-grid. Composite templates: dashboard-layout, data-table, form-stacked, empty-state, loading-state, error-state, bottom-nav, onboarding-wizard. Cheaper in tokens than writing the full spec tree yourself. Smart defaults + verify mode + @Name refs all still apply."),
		mcp.WithString("template", mcp.Required(), mcp.Description("Template name. Atomic: button, card, nav-bar, form-field, list-item, modal-dialog, hero-section, feature-grid. Composite: dashboard-layout, data-table, form-stacked, empty-state, loading-state, error-state, bottom-nav, onboarding-wizard.")),
		mcp.WithObject("props", mcp.Description("Template props. See template docs for accepted keys. Examples: button {label, variant, size}; card {title, body, cta}; dashboard-layout {title, sidebarItems[], stats[], width}; data-table {headers[], rows[][], zebra}; form-stacked {title, fields[{label, placeholder, required, helper, error}], submitLabel}; empty-state {glyph, title, body, cta}; bottom-nav {items[{label, icon, active}]}; onboarding-wizard {steps, current, title, body, nextLabel, backLabel}.")),
		mcp.WithString("parentId", mcp.Description("Parent node ID in colon format. Defaults to current page.")),
		mcp.WithString("mode", mcp.Description("append (default) or replace_by_name")),
		mcp.WithBoolean("selectRoot", mcp.Description("Select the newly-created root node after creation.")),
		mcp.WithBoolean("scrollToRoot", mcp.Description("Scroll and zoom the viewport to the new root.")),
		mcp.WithBoolean("preview", mcp.Description("Return a PNG preview of the new root.")),
		mcp.WithBoolean("verify", mcp.Description("Auto-screenshot + auto-lint the new subtree. Combine with apply_linter_fixes.")),
		mcp.WithBoolean("smartDefaults", mcp.Description("Apply smart defaults before creation (default true).")),
		mcp.WithObject("smartDefaultsOptions", mcp.Description("Override individual smart defaults.")),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		params := req.GetArguments()
		resp, err := node.Send(ctx, "create_from_template", nil, params)
		return renderResponse(resp, err)
	})

	s.AddTool(mcp.NewToolWithRawSchema("create_screens",
		"Create N independent screens in a single call (one undo step). Each entry is its own design-spec tree — use this for distinct screens (Login / Dashboard / Settings) rather than multi-breakpoint clones (use create_responsive_screens for that). Auto-arranges left-to-right with a gap (default 80px) starting after any existing children of the parent, so screens never stack on top of each other. Shares one refMap so later screens can reference earlier ones by temporary spec ID. Inherits smartDefaults / verify / smartDefaultsOptions from the batch unless overridden per-entry. Returns { screens[], summary{ total, requested, warnings, arranged, gap }, refMap, warnings? }.",
		[]byte(`{
"type":"object",
"required":["screens"],
"properties":{
  "screens":{
    "type":"array",
    "minItems":1,
    "items":{
      "type":"object",
      "required":["spec"],
      "properties":{
        "name":{"type":"string"},
        "spec":{"type":"object"},
        "mode":{"type":"string"}
      }
    }
  },
  "parentId":{"type":"string"},
  "mode":{"type":"string"},
  "arrange":{"type":"boolean"},
  "gap":{"type":"number"},
  "verify":{"type":"boolean"},
  "smartDefaults":{"type":"boolean"},
  "smartDefaultsOptions":{"type":"object"}
}
}`),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		params := req.GetArguments()
		resp, err := node.Send(ctx, "create_screens", nil, params)
		return renderResponse(resp, err)
	})

	s.AddTool(mcp.NewTool("create_responsive_screens",
		mcp.WithDescription("Take one design spec and create N copies — one per breakpoint — each pre-sized with the canonical width / height / column-grid for that breakpoint. Breakpoints: mobile (375x812, 4 col), tablet (768x1024, 8 col), desktop (1440x900, 12 col). The base spec may include a `responsive` key with per-breakpoint overrides (e.g. {mobile: {paddingLeft: 16}, desktop: {paddingLeft: 64}}); arrays are REPLACED not merged. Each created screen gets `<name> · <Mobile|Tablet|Desktop>` suffix in the layers panel. Returns array of created roots with rootId, rootName, width, height per breakpoint. Use after install_default_design_system + create_from_template to scaffold multi-viewport flows in a single call instead of N create_design_from_spec calls."),
		mcp.WithObject("spec",
			mcp.Required(),
			mcp.Description("Base design-spec tree (same shape as create_design_from_spec.root). May include an optional `responsive` key for per-breakpoint overrides."),
		),
		mcp.WithArray("breakpoints",
			mcp.Description("Subset of breakpoints to create. Defaults to all three: ['mobile', 'tablet', 'desktop']. Order is preserved."),
			mcp.Items(map[string]any{"type": "string", "enum": []string{"mobile", "tablet", "desktop"}}),
		),
		mcp.WithString("parentId", mcp.Description("Optional parent node ID. Defaults to current page.")),
		mcp.WithString("mode", mcp.Description("append (default) or replace_by_name (applied per-screen)")),
		mcp.WithBoolean("preview", mcp.Description("Return PNG previews for each new root.")),
		mcp.WithBoolean("verify", mcp.Description("Auto-screenshot + auto-lint each new subtree.")),
		mcp.WithBoolean("smartDefaults", mcp.Description("Apply smart defaults to every breakpoint (default true).")),
		mcp.WithObject("smartDefaultsOptions", mcp.Description("Smart defaults overrides; applied identically to every breakpoint.")),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		params := req.GetArguments()
		resp, err := node.Send(ctx, "create_responsive_screens", nil, params)
		return renderResponse(resp, err)
	})

	s.AddTool(mcp.NewTool("import_brand",
		mcp.WithDescription("Seed a brand-aware design system in the current Figma file from a single primary hex (plus optional secondary, accent, and font families). Derives a full 10-stop primary color ramp (50 → 900) by adjusting lightness around the user's exact hex (which is preserved as 500), plus a hue-tinted Neutral ramp, a 5-stop Secondary ramp, a 3-stop Accent ramp, an OnPrimary text color guaranteed AA-contrast against Primary/500, and 10 text styles (Display Large/Medium, Heading H1-H4, Body Regular/Bold, Caption, Code/Mono) with the requested fonts (Inter / JetBrains Mono fallback). Idempotent — re-running returns existing IDs rather than duplicating. Result: { namespace, paintStyles[], textStyles[], scale, warnings }. After this, reference items with @<namespace>/Primary/500, @<namespace>/Heading/H1, etc."),
		mcp.WithString("primary", mcp.Required(), mcp.Description("Brand primary color as #RRGGBB. This exact hex becomes the 500 stop; other stops are derived.")),
		mcp.WithString("namespace", mcp.Description("Namespace prefix for all created styles. Defaults to 'Brand'. Must not contain '/'.")),
		mcp.WithString("secondary", mcp.Description("Optional secondary color as #RRGGBB. Adds a 5-stop ramp (100, 300, 500, 700, 900).")),
		mcp.WithString("accent", mcp.Description("Optional accent color as #RRGGBB. Adds a 3-stop ramp (100, 500, 700).")),
		mcp.WithString("fontFamily", mcp.Description("Sans font family for headings/body. Defaults to 'Inter'. Falls back to Inter if not available.")),
		mcp.WithString("fontFamilyMono", mcp.Description("Mono font family for code styles. Defaults to 'JetBrains Mono'.")),
		mcp.WithNumber("neutralHue", mcp.Description("Hue (0-360) for the neutral grey ramp. Defaults to the primary's hue so greys stay cohesive.")),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		params := req.GetArguments()
		resp, err := node.Send(ctx, "import_brand", nil, params)
		return renderResponse(resp, err)
	})

	s.AddTool(mcp.NewTool("install_default_design_system",
		mcp.WithDescription("Seed a default design system into the current Figma file: paint styles (Primary, Surface, Text, Border, Status), text styles (Display, Heading, Body, Caption, Code), effect styles (Card / Modal shadow, Focus glow), grid styles (12 col web, 4 col mobile, 8pt baseline), component atoms (Button Primary/Secondary/Ghost, Input, Card, Avatar, Tag), and a Tokens variable collection with Light + Dark modes. All names are prefixed with the supplied namespace (default 'Devin/'). Idempotent — running again returns existing IDs instead of creating duplicates. After install, reference items with @Name e.g. fillStyleId: '@Devin/Primary/500' or component: '@Devin/Button/Primary'."),
		mcp.WithString("namespace", mcp.Description("Namespace prefix for all created styles/components/variables. Defaults to 'Devin'. Must not contain '/'.")),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		params := req.GetArguments()
		resp, err := node.Send(ctx, "install_default_design_system", nil, params)
		return renderResponse(resp, err)
	})

	s.AddTool(mcp.NewTool("list_default_design_system",
		mcp.WithDescription("List every paint style / text style / effect style / grid style / component / variable collection in the current file whose name starts with the supplied namespace. Use this before install_default_design_system to check whether the seed has already been laid down, or to inspect what is available for @Name references."),
		mcp.WithString("namespace", mcp.Description("Namespace prefix to search for. Defaults to 'Devin'.")),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		params := req.GetArguments()
		resp, err := node.Send(ctx, "list_default_design_system", nil, params)
		return renderResponse(resp, err)
	})

	s.AddTool(mcp.NewTool("uninstall_default_design_system",
		mcp.WithDescription("Remove every paint/text/effect/grid style, component, and variable collection in the current file whose name starts with the supplied namespace. Items outside the namespace are not touched. Returns a count of removed items per category."),
		mcp.WithString("namespace", mcp.Description("Namespace prefix to remove. Defaults to 'Devin'.")),
	), func(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
		params := req.GetArguments()
		resp, err := node.Send(ctx, "uninstall_default_design_system", nil, params)
		return renderResponse(resp, err)
	})
}
