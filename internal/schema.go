package internal

import (
	"fmt"
	"regexp"
	"strings"
)

// nodeIDPattern matches Figma node IDs:
//
//	simple:   "4029:12345"
//	compound: "I2167:9091;186:1579;186:1745" (instances/variants)
var nodeIDPattern = regexp.MustCompile(`^I?\d+:\d+(;\d+:\d+)*$`)

// NormalizeNodeID converts hyphen-format node IDs (LLM output artifact) to colon format.
// "4029-12345" → "4029:12345". No-ops for already-valid or unrecognized strings.
func NormalizeNodeID(s string) string {
	if strings.Contains(s, "-") && !strings.Contains(s, ":") {
		normalized := strings.ReplaceAll(s, "-", ":")
		if nodeIDPattern.MatchString(normalized) {
			return normalized
		}
	}
	return s
}

// ValidNodeID reports whether s is a valid Figma node ID.
func ValidNodeID(s string) bool {
	return nodeIDPattern.MatchString(s)
}

var hexColorPattern = regexp.MustCompile(`^#?[0-9a-fA-F]{6}$`)

// isValidHexColor reports whether s parses as an #RRGGBB hex color
// (case-insensitive, with or without leading #).
func isValidHexColor(s string) bool {
	return hexColorPattern.MatchString(s)
}

// ValidateRPC validates an incoming RPC request against the tool's expected
// input shape. Returns an error string on failure, empty string if valid.
func ValidateRPC(tool string, nodeIDs []string, params map[string]interface{}) string {
	switch tool {
	case "get_node", "run_design_linter":
		if len(nodeIDs) == 0 || nodeIDs[0] == "" {
			return "nodeId is required"
		}
		if !ValidNodeID(nodeIDs[0]) {
			return fmt.Sprintf("nodeId must use colon format e.g. 4029:12345, got: %s", nodeIDs[0])
		}

	case "grade_design":
		if len(nodeIDs) == 0 || nodeIDs[0] == "" {
			return "nodeId is required"
		}
		if !ValidNodeID(nodeIDs[0]) {
			return fmt.Sprintf("nodeId must use colon format e.g. 4029:12345, got: %s", nodeIDs[0])
		}
		if raw, ok := params["focus"]; ok && raw != nil {
			s, ok := raw.(string)
			if !ok {
				return "focus must be a string"
			}
			validFocus := map[string]bool{
				"overall":     true,
				"typography":  true,
				"color":       true,
				"spacing":     true,
				"hierarchy":   true,
				"consistency": true,
			}
			if !validFocus[s] {
				return fmt.Sprintf("focus must be one of: overall, typography, color, spacing, hierarchy, consistency. Got: %s", s)
			}
		}
		if raw, ok := params["topK"]; ok && raw != nil {
			f, ok := raw.(float64)
			if !ok {
				return "topK must be a number"
			}
			if f < 1 || f > 20 {
				return "topK must be between 1 and 20"
			}
		}

	case "snap_to_tokens":
		if len(nodeIDs) == 0 || nodeIDs[0] == "" {
			return "nodeId is required"
		}
		if !ValidNodeID(nodeIDs[0]) {
			return fmt.Sprintf("nodeId must use colon format e.g. 4029:12345, got: %s", nodeIDs[0])
		}

	case "audit_consistency":
		if len(nodeIDs) == 0 {
			return "rootIds array is required"
		}
		for i, id := range nodeIDs {
			if id == "" {
				return fmt.Sprintf("rootIds[%d] is empty", i)
			}
			if !ValidNodeID(id) {
				return fmt.Sprintf("rootIds[%d] must use colon format e.g. 4029:12345, got: %s", i, id)
			}
		}

	case "apply_style_preset":
		if len(nodeIDs) == 0 || nodeIDs[0] == "" {
			return "nodeId is required"
		}
		if !ValidNodeID(nodeIDs[0]) {
			return fmt.Sprintf("nodeId must use colon format e.g. 4029:12345, got: %s", nodeIDs[0])
		}
		preset, ok := params["preset"].(string)
		if !ok || preset == "" {
			return "preset is required and must be a string"
		}
		validPresets := map[string]bool{
			"modern":    true,
			"minimal":   true,
			"playful":   true,
			"brutalist": true,
		}
		if !validPresets[preset] {
			return fmt.Sprintf("preset must be one of modern|minimal|playful|brutalist, got: %s", preset)
		}

	case "adjust_density":
		if len(nodeIDs) == 0 || nodeIDs[0] == "" {
			return "nodeId is required"
		}
		if !ValidNodeID(nodeIDs[0]) {
			return fmt.Sprintf("nodeId must use colon format e.g. 4029:12345, got: %s", nodeIDs[0])
		}
		level, ok := params["level"].(string)
		if !ok || level == "" {
			return "level is required and must be a string"
		}
		validLevels := map[string]bool{
			"compact":  true,
			"default":  true,
			"spacious": true,
		}
		if !validLevels[level] {
			return fmt.Sprintf("level must be one of compact|default|spacious, got: %s", level)
		}

	case "extract_pattern":
		if len(nodeIDs) == 0 || nodeIDs[0] == "" {
			return "nodeId is required"
		}
		if !ValidNodeID(nodeIDs[0]) {
			return fmt.Sprintf("nodeId must use colon format e.g. 4029:12345, got: %s", nodeIDs[0])
		}

	case "apply_linter_fixes":
		if len(nodeIDs) == 0 || nodeIDs[0] == "" {
			return "nodeId is required"
		}
		if !ValidNodeID(nodeIDs[0]) {
			return fmt.Sprintf("nodeId must use colon format e.g. 4029:12345, got: %s", nodeIDs[0])
		}
		if raw, ok := params["codes"]; ok && raw != nil {
			arr, ok := raw.([]interface{})
			if !ok {
				return "codes must be an array of strings"
			}
			for i, c := range arr {
				if _, ok := c.(string); !ok {
					return fmt.Sprintf("codes[%d] must be a string", i)
				}
			}
		}
		if raw, ok := params["nodeIds"]; ok && raw != nil {
			arr, ok := raw.([]interface{})
			if !ok {
				return "nodeIds must be an array of strings"
			}
			for i, id := range arr {
				s, ok := id.(string)
				if !ok {
					return fmt.Sprintf("nodeIds[%d] must be a string", i)
				}
				if !ValidNodeID(s) {
					return fmt.Sprintf("nodeIds[%d] must use colon format, got: %s", i, s)
				}
			}
		}

	case "get_activity_log":
		if raw, ok := params["since"]; ok && raw != nil {
			if _, ok := raw.(float64); !ok {
				return "since must be a number (unix epoch milliseconds)"
			}
		}
		if raw, ok := params["limit"]; ok && raw != nil {
			n, ok := raw.(float64)
			if !ok {
				return "limit must be a number"
			}
			if n <= 0 {
				return "limit must be > 0"
			}
		}
		if raw, ok := params["tool"]; ok && raw != nil {
			if _, ok := raw.(string); !ok {
				return "tool must be a string"
			}
		}

	case "audit_design_state":
		if raw, ok := params["nodeId"]; ok && raw != nil {
			s, ok := raw.(string)
			if !ok {
				return "nodeId must be a string"
			}
			if s != "" && !ValidNodeID(s) {
				return fmt.Sprintf("nodeId must use colon format e.g. 4029:12345, got: %s", s)
			}
		}
		if raw, ok := params["rootName"]; ok && raw != nil {
			if _, ok := raw.(string); !ok {
				return "rootName must be a string"
			}
		}

	case "create_from_template":
		raw, ok := params["template"]
		if !ok || raw == nil {
			return "template is required"
		}
		s, ok := raw.(string)
		if !ok || s == "" {
			return "template must be a non-empty string"
		}
		validTemplates := map[string]bool{
			"button":            true,
			"card":              true,
			"nav-bar":           true,
			"form-field":        true,
			"list-item":         true,
			"modal-dialog":      true,
			"hero-section":      true,
			"feature-grid":      true,
			"dashboard-layout":  true,
			"data-table":        true,
			"form-stacked":      true,
			"empty-state":       true,
			"loading-state":     true,
			"error-state":       true,
			"bottom-nav":        true,
			"onboarding-wizard": true,
		}
		if !validTemplates[s] {
			return fmt.Sprintf("unknown template %q. Available: button, card, nav-bar, form-field, list-item, modal-dialog, hero-section, feature-grid, dashboard-layout, data-table, form-stacked, empty-state, loading-state, error-state, bottom-nav, onboarding-wizard", s)
		}
		if raw, ok := params["props"]; ok && raw != nil {
			if _, ok := raw.(map[string]interface{}); !ok {
				return "props must be an object"
			}
		}
		if raw, ok := params["parentId"]; ok && raw != nil {
			s, ok := raw.(string)
			if !ok {
				return "parentId must be a string"
			}
			if s != "" && !ValidNodeID(s) {
				return fmt.Sprintf("parentId must use colon format e.g. 4029:12345, got: %s", s)
			}
		}
		if raw, ok := params["smartDefaults"]; ok && raw != nil {
			if _, ok := raw.(bool); !ok {
				return "smartDefaults must be a boolean"
			}
		}
		if raw, ok := params["verify"]; ok && raw != nil {
			if _, ok := raw.(bool); !ok {
				return "verify must be a boolean"
			}
		}

	case "create_screens":
		raw, ok := params["screens"]
		if !ok || raw == nil {
			return "screens is required"
		}
		arr, ok := raw.([]interface{})
		if !ok {
			return "screens must be an array"
		}
		if len(arr) == 0 {
			return "screens must contain at least one entry"
		}
		for i, entry := range arr {
			obj, ok := entry.(map[string]interface{})
			if !ok {
				return fmt.Sprintf("screens[%d] must be an object", i)
			}
			spec, ok := obj["spec"]
			if !ok || spec == nil {
				return fmt.Sprintf("screens[%d].spec is required", i)
			}
			if _, ok := spec.(map[string]interface{}); !ok {
				return fmt.Sprintf("screens[%d].spec must be an object", i)
			}
			if name, has := obj["name"]; has && name != nil {
				if _, ok := name.(string); !ok {
					return fmt.Sprintf("screens[%d].name must be a string", i)
				}
			}
		}
		if v, ok := params["parentId"]; ok && v != nil {
			s, ok := v.(string)
			if !ok {
				return "parentId must be a string"
			}
			if s != "" && !ValidNodeID(s) {
				return fmt.Sprintf("parentId must use colon format e.g. 4029:12345, got: %s", s)
			}
		}
		if v, ok := params["gap"]; ok && v != nil {
			switch n := v.(type) {
			case float64:
				if n < 0 {
					return "gap must be >= 0"
				}
			case int:
				if n < 0 {
					return "gap must be >= 0"
				}
			default:
				return "gap must be a number"
			}
		}

	case "create_responsive_screens":
		raw, ok := params["spec"]
		if !ok || raw == nil {
			return "spec is required"
		}
		if _, ok := raw.(map[string]interface{}); !ok {
			return "spec must be an object"
		}
		if raw, ok := params["breakpoints"]; ok && raw != nil {
			arr, ok := raw.([]interface{})
			if !ok {
				return "breakpoints must be an array of strings"
			}
			if len(arr) == 0 {
				return "breakpoints array must not be empty"
			}
			validBreakpoints := map[string]bool{
				"mobile":  true,
				"tablet":  true,
				"desktop": true,
			}
			for i, v := range arr {
				s, ok := v.(string)
				if !ok {
					return fmt.Sprintf("breakpoints[%d] must be a string", i)
				}
				if !validBreakpoints[s] {
					return fmt.Sprintf("breakpoints[%d] must be one of mobile|tablet|desktop, got: %s", i, s)
				}
			}
		}
		if raw, ok := params["parentId"]; ok && raw != nil {
			s, ok := raw.(string)
			if !ok {
				return "parentId must be a string"
			}
			if s != "" && !ValidNodeID(s) {
				return fmt.Sprintf("parentId must use colon format e.g. 4029:12345, got: %s", s)
			}
		}

	case "export_code":
		fw, ok := params["framework"]
		if !ok || fw == nil {
			return "framework is required"
		}
		fwStr, ok := fw.(string)
		if !ok || fwStr == "" {
			return "framework must be a non-empty string"
		}
		switch fwStr {
		case "react", "html", "vue", "swiftui":
			// ok
		default:
			return fmt.Sprintf("framework must be one of react|html|vue|swiftui, got: %s", fwStr)
		}
		if v, ok := params["styling"]; ok && v != nil {
			s, ok := v.(string)
			if !ok {
				return "styling must be a string"
			}
			if s != "" && s != "tailwind" && s != "css" && s != "inline" {
				return fmt.Sprintf("styling must be one of tailwind|css|inline, got: %s", s)
			}
		}
		if v, ok := params["nodeId"]; ok && v != nil {
			s, ok := v.(string)
			if !ok {
				return "nodeId must be a string"
			}
			if s != "" && !ValidNodeID(s) {
				return fmt.Sprintf("nodeId must use colon format e.g. 4029:12345, got: %s", s)
			}
		}
		if v, ok := params["componentName"]; ok && v != nil {
			if _, ok := v.(string); !ok {
				return "componentName must be a string"
			}
		}

	case "audit_a11y":
		if v, ok := params["nodeId"]; ok && v != nil {
			s, ok := v.(string)
			if !ok {
				return "nodeId must be a string"
			}
			if s != "" && !ValidNodeID(s) {
				return fmt.Sprintf("nodeId must use colon format e.g. 4029:12345, got: %s", s)
			}
		}
		if v, ok := params["level"]; ok && v != nil {
			s, ok := v.(string)
			if !ok {
				return "level must be a string"
			}
			if s != "" && s != "AA" && s != "AAA" {
				return fmt.Sprintf("level must be 'AA' or 'AAA', got: %s", s)
			}
		}

	case "import_brand":
		raw, ok := params["primary"]
		if !ok || raw == nil {
			return "primary is required"
		}
		primaryStr, ok := raw.(string)
		if !ok || primaryStr == "" {
			return "primary must be a non-empty string e.g. '#2563EB'"
		}
		if !isValidHexColor(primaryStr) {
			return fmt.Sprintf("primary must be a hex color #RRGGBB, got: %s", primaryStr)
		}
		for _, optField := range []string{"secondary", "accent"} {
			if v, ok := params[optField]; ok && v != nil {
				str, ok := v.(string)
				if !ok {
					return fmt.Sprintf("%s must be a string", optField)
				}
				if str != "" && !isValidHexColor(str) {
					return fmt.Sprintf("%s must be a hex color #RRGGBB, got: %s", optField, str)
				}
			}
		}
		for _, optField := range []string{"namespace", "fontFamily", "fontFamilyMono"} {
			if v, ok := params[optField]; ok && v != nil {
				if _, ok := v.(string); !ok {
					return fmt.Sprintf("%s must be a string", optField)
				}
			}
		}
		if v, ok := params["namespace"]; ok && v != nil {
			if str, ok := v.(string); ok && strings.Contains(str, "/") {
				return "namespace must not contain '/' (it is used as a path separator)"
			}
		}
		if v, ok := params["neutralHue"]; ok && v != nil {
			n, ok := v.(float64)
			if !ok {
				return "neutralHue must be a number"
			}
			if n < 0 || n > 360 {
				return fmt.Sprintf("neutralHue must be 0-360, got: %v", n)
			}
		}

	case "install_default_design_system",
		"list_default_design_system",
		"uninstall_default_design_system":
		if raw, ok := params["namespace"]; ok && raw != nil {
			s, ok := raw.(string)
			if !ok {
				return "namespace must be a string"
			}
			if strings.Contains(s, "/") {
				return "namespace must not contain '/' (it is used as a path separator)"
			}
		}

	case "get_nodes_info":
		if len(nodeIDs) == 0 {
			return "nodeIds is required and must not be empty"
		}
		for _, id := range nodeIDs {
			if !ValidNodeID(id) {
				return fmt.Sprintf("invalid nodeId: %s — must use colon format e.g. 4029:12345", id)
			}
		}

	case "export_frames_to_pdf":
		if len(nodeIDs) == 0 {
			return "nodeIds is required and must not be empty"
		}
		for _, id := range nodeIDs {
			if !ValidNodeID(id) {
				return fmt.Sprintf("invalid nodeId: %s — must use colon format e.g. 4029:12345", id)
			}
		}

	case "get_screenshot":
		for _, id := range nodeIDs {
			if !ValidNodeID(id) {
				return fmt.Sprintf("invalid nodeId: %s — must use colon format e.g. 4029:12345", id)
			}
		}
		if format, ok := params["format"].(string); ok {
			if !validExportFormat(format) {
				return fmt.Sprintf("format must be PNG, SVG, JPG, or PDF, got: %s", format)
			}
		}

	case "save_screenshots":
		items, ok := params["items"]
		if !ok {
			return "items is required"
		}
		itemList, ok := items.([]interface{})
		if !ok || len(itemList) == 0 {
			return "items must be a non-empty array"
		}
		for i, item := range itemList {
			m, ok := item.(map[string]interface{})
			if !ok {
				return fmt.Sprintf("items[%d] must be an object", i)
			}
			nodeID, _ := m["nodeId"].(string)
			if !ValidNodeID(nodeID) {
				return fmt.Sprintf("items[%d].nodeId must use colon format e.g. 4029:12345", i)
			}
			outputPath, _ := m["outputPath"].(string)
			if outputPath == "" {
				return fmt.Sprintf("items[%d].outputPath is required", i)
			}
		}

	case "get_design_context":
		if depth, ok := params["depth"].(float64); ok {
			if depth < 0 {
				return "depth must be a non-negative number"
			}
		}
		if detail, ok := params["detail"].(string); ok && detail != "" {
			switch detail {
			case "minimal", "compact", "full":
			default:
				return fmt.Sprintf("detail must be minimal, compact, or full, got: %s", detail)
			}
		}

	case "search_nodes":
		query, _ := params["query"].(string)
		if query == "" {
			return "query is required"
		}
		if nodeID, ok := params["nodeId"].(string); ok && nodeID != "" {
			if !ValidNodeID(nodeID) {
				return fmt.Sprintf("nodeId must use colon format e.g. 4029:12345, got: %s", nodeID)
			}
		}
		if limit, ok := params["limit"].(float64); ok && limit <= 0 {
			return "limit must be a positive number"
		}

	case "get_reactions":
		if len(nodeIDs) == 0 || nodeIDs[0] == "" {
			return "nodeId is required"
		}
		if !ValidNodeID(nodeIDs[0]) {
			return fmt.Sprintf("nodeId must use colon format e.g. 4029:12345, got: %s", nodeIDs[0])
		}

	case "scan_text_nodes", "scan_nodes_by_types":
		nodeID, _ := params["nodeId"].(string)
		if nodeID == "" {
			return "nodeId is required"
		}
		if !ValidNodeID(nodeID) {
			return fmt.Sprintf("nodeId must use colon format e.g. 4029:12345, got: %s", nodeID)
		}
		if tool == "scan_nodes_by_types" {
			types, ok := params["types"].([]interface{})
			if !ok || len(types) == 0 {
				return "types must be a non-empty array"
			}
		}

	// ── Write tools ──────────────────────────────────────────────────────────

	case "set_opacity":
		if len(nodeIDs) == 0 {
			return "nodeIds is required"
		}
		for _, id := range nodeIDs {
			if !ValidNodeID(id) {
				return fmt.Sprintf("invalid nodeId: %s — must use colon format e.g. 4029:12345", id)
			}
		}
		op, ok := params["opacity"].(float64)
		if !ok {
			return "opacity is required"
		}
		if op < 0 || op > 1 {
			return "opacity must be between 0 and 1"
		}

	case "set_corner_radius":
		if len(nodeIDs) == 0 {
			return "nodeIds is required"
		}
		for _, id := range nodeIDs {
			if !ValidNodeID(id) {
				return fmt.Sprintf("invalid nodeId: %s — must use colon format e.g. 4029:12345", id)
			}
		}
		_, hasUniform := params["cornerRadius"]
		_, hasTL := params["topLeftRadius"]
		_, hasTR := params["topRightRadius"]
		_, hasBL := params["bottomLeftRadius"]
		_, hasBR := params["bottomRightRadius"]
		if !hasUniform && !hasTL && !hasTR && !hasBL && !hasBR {
			return "at least one of cornerRadius, topLeftRadius, topRightRadius, bottomLeftRadius, or bottomRightRadius is required"
		}

	case "group_nodes":
		if len(nodeIDs) < 2 {
			return "nodeIds must contain at least 2 nodes to group"
		}
		for _, id := range nodeIDs {
			if !ValidNodeID(id) {
				return fmt.Sprintf("invalid nodeId: %s — must use colon format e.g. 4029:12345", id)
			}
		}

	case "ungroup_nodes":
		if len(nodeIDs) == 0 {
			return "nodeIds is required and must not be empty"
		}
		for _, id := range nodeIDs {
			if !ValidNodeID(id) {
				return fmt.Sprintf("invalid nodeId: %s — must use colon format e.g. 4029:12345", id)
			}
		}

	case "navigate_to_page":
		pageID, _ := params["pageId"].(string)
		pageName, _ := params["pageName"].(string)
		if pageID == "" && pageName == "" {
			return "pageId or pageName is required"
		}

	case "create_component":
		if len(nodeIDs) == 0 || nodeIDs[0] == "" {
			return "nodeId is required"
		}
		if !ValidNodeID(nodeIDs[0]) {
			return fmt.Sprintf("nodeId must use colon format e.g. 4029:12345, got: %s", nodeIDs[0])
		}

	case "export_tokens":
		if format, ok := params["format"].(string); ok && format != "" {
			switch format {
			case "json", "css":
			default:
				return fmt.Sprintf("format must be json or css, got: %s", format)
			}
		}

	case "create_frame":
		if w, ok := params["width"].(float64); ok && w <= 0 {
			return "width must be positive"
		}
		if h, ok := params["height"].(float64); ok && h <= 0 {
			return "height must be positive"
		}
		if pid, ok := params["parentId"].(string); ok && pid != "" && !ValidNodeID(pid) {
			return fmt.Sprintf("parentId must use colon format e.g. 4029:12345, got: %s", pid)
		}
		if msg := validateAutoLayoutParams(params); msg != "" {
			return msg
		}

	case "create_design_from_spec":
		root, ok := params["root"].(map[string]interface{})
		if !ok {
			return "root is required and must be an object — hint: provide {root: {type: \"FRAME\", name: \"Screen\", width: 1440, height: 900, children: [...]}}"
		}
		if pid, ok := params["parentId"].(string); ok && pid != "" && !ValidNodeID(pid) {
			return fmt.Sprintf("parentId must use colon format e.g. 4029:12345, got: %s", pid)
		}
		if mode, ok := params["mode"].(string); ok && mode != "" {
			switch mode {
			case "append", "replace_by_name":
			default:
				return fmt.Sprintf("mode must be append or replace_by_name, got: %s", mode)
			}
		}
		if raw, ok := params["smartDefaults"]; ok && raw != nil {
			if _, ok := raw.(bool); !ok {
				return "smartDefaults must be a boolean — hint: omit it (defaults to true) or pass false to disable"
			}
		}
		if raw, ok := params["smartDefaultsOptions"]; ok && raw != nil {
			opts, ok := raw.(map[string]interface{})
			if !ok {
				return "smartDefaultsOptions must be an object — hint: keys are fontFamily, fillColor, textColor, padding, itemSpacing, fontSize"
			}
			for _, sf := range []string{"fontFamily", "fillColor", "textColor"} {
				if v, ok := opts[sf]; ok && v != nil {
					if _, ok := v.(string); !ok {
						return fmt.Sprintf("smartDefaultsOptions.%s must be a string", sf)
					}
				}
			}
			for _, nf := range []string{"padding", "itemSpacing", "fontSize"} {
				if v, ok := opts[nf]; ok && v != nil {
					n, ok := v.(float64)
					if !ok {
						return fmt.Sprintf("smartDefaultsOptions.%s must be a number", nf)
					}
					if n < 0 {
						return fmt.Sprintf("smartDefaultsOptions.%s must be non-negative", nf)
					}
				}
			}
		}
		if raw, ok := params["verify"]; ok && raw != nil {
			if _, ok := raw.(bool); !ok {
				return "verify must be a boolean — hint: set to true to auto-screenshot + auto-lint the new subtree"
			}
		}
		if msg := validateDesignSpecNode("root", root); msg != "" {
			return msg
		}

	case "wrap_in_auto_layout":
		if len(nodeIDs) == 0 {
			return "nodeIds is required"
		}
		for i, nid := range nodeIDs {
			if !ValidNodeID(nid) {
				return fmt.Sprintf("nodeIds[%d] must use colon format e.g. 4029:12345, got: %s", i, nid)
			}
		}
		if msg := validateAutoLayoutParams(params); msg != "" {
			return msg
		}

	case "set_auto_layout":
		if len(nodeIDs) == 0 || nodeIDs[0] == "" {
			return "nodeId is required"
		}
		if !ValidNodeID(nodeIDs[0]) {
			return fmt.Sprintf("nodeId must use colon format e.g. 4029:12345, got: %s", nodeIDs[0])
		}
		if msg := validateAutoLayoutParams(params); msg != "" {
			return msg
		}

	case "create_rectangle", "create_ellipse":
		if w, ok := params["width"].(float64); ok && w <= 0 {
			return "width must be positive"
		}
		if h, ok := params["height"].(float64); ok && h <= 0 {
			return "height must be positive"
		}
		if pid, ok := params["parentId"].(string); ok && pid != "" && !ValidNodeID(pid) {
			return fmt.Sprintf("parentId must use colon format e.g. 4029:12345, got: %s", pid)
		}

	case "create_text":
		if text, _ := params["text"].(string); text == "" {
			return "text is required"
		}
		if pid, ok := params["parentId"].(string); ok && pid != "" && !ValidNodeID(pid) {
			return fmt.Sprintf("parentId must use colon format e.g. 4029:12345, got: %s", pid)
		}
		if msg := validateTextProperties(params); msg != "" {
			return msg
		}

	case "set_text":
		if len(nodeIDs) == 0 || nodeIDs[0] == "" {
			return "nodeId is required"
		}
		if !ValidNodeID(nodeIDs[0]) {
			return fmt.Sprintf("nodeId must use colon format e.g. 4029:12345, got: %s", nodeIDs[0])
		}
		if _, ok := params["text"].(string); !ok {
			return "text is required"
		}

	case "set_ai_state":
		if _, ok := params["content"].(string); !ok {
			return "content is required"
		}
		if format, ok := params["format"].(string); ok && format != "" {
			switch format {
			case "markdown", "json", "text":
			default:
				return fmt.Sprintf("format must be markdown, json, or text, got: %s", format)
			}
		}

	case "set_fills":
		if len(nodeIDs) == 0 || nodeIDs[0] == "" {
			return "nodeId is required"
		}
		if !ValidNodeID(nodeIDs[0]) {
			return fmt.Sprintf("nodeId must use colon format e.g. 4029:12345, got: %s", nodeIDs[0])
		}
		color, _ := params["color"].(string)
		gradientType, _ := params["gradientType"].(string)
		if color == "" && gradientType == "" {
			return "color or gradientType is required"
		}
		if gradientType != "" {
			switch gradientType {
			case "GRADIENT_LINEAR", "GRADIENT_RADIAL":
			default:
				return fmt.Sprintf("gradientType must be GRADIENT_LINEAR or GRADIENT_RADIAL, got: %s", gradientType)
			}
			stops, ok := params["gradientStops"].([]interface{})
			if !ok || len(stops) < 2 {
				return "gradientStops must be an array with at least 2 stops when gradientType is set"
			}
		}
		if mode, ok := params["mode"].(string); ok && mode != "replace" && mode != "append" {
			return "mode must be 'replace' or 'append'"
		}

	case "set_strokes":
		if len(nodeIDs) == 0 || nodeIDs[0] == "" {
			return "nodeId is required"
		}
		if !ValidNodeID(nodeIDs[0]) {
			return fmt.Sprintf("nodeId must use colon format e.g. 4029:12345, got: %s", nodeIDs[0])
		}
		if color, _ := params["color"].(string); color == "" {
			return "color is required (hex string e.g. #FF5733)"
		}
		if mode, ok := params["mode"].(string); ok && mode != "replace" && mode != "append" {
			return "mode must be 'replace' or 'append'"
		}

	case "set_text_properties":
		if len(nodeIDs) == 0 || nodeIDs[0] == "" {
			return "nodeId is required"
		}
		if !ValidNodeID(nodeIDs[0]) {
			return fmt.Sprintf("nodeId must use colon format e.g. 4029:12345, got: %s", nodeIDs[0])
		}
		if msg := validateTextProperties(params); msg != "" {
			return msg
		}

	case "move_nodes":
		if len(nodeIDs) == 0 {
			return "nodeIds is required"
		}
		for _, id := range nodeIDs {
			if !ValidNodeID(id) {
				return fmt.Sprintf("invalid nodeId: %s — must use colon format e.g. 4029:12345", id)
			}
		}
		_, hasX := params["x"]
		_, hasY := params["y"]
		if !hasX && !hasY {
			return "at least one of x or y is required"
		}

	case "resize_nodes":
		if len(nodeIDs) == 0 {
			return "nodeIds is required"
		}
		for _, id := range nodeIDs {
			if !ValidNodeID(id) {
				return fmt.Sprintf("invalid nodeId: %s — must use colon format e.g. 4029:12345", id)
			}
		}
		_, hasW := params["width"]
		_, hasH := params["height"]
		if !hasW && !hasH {
			return "at least one of width or height is required"
		}

	case "delete_nodes":
		if len(nodeIDs) == 0 {
			return "nodeIds is required and must not be empty"
		}
		for _, id := range nodeIDs {
			if !ValidNodeID(id) {
				return fmt.Sprintf("invalid nodeId: %s — must use colon format e.g. 4029:12345", id)
			}
		}

	case "rename_node":
		if len(nodeIDs) == 0 || nodeIDs[0] == "" {
			return "nodeId is required"
		}
		if !ValidNodeID(nodeIDs[0]) {
			return fmt.Sprintf("nodeId must use colon format e.g. 4029:12345, got: %s", nodeIDs[0])
		}
		if name, _ := params["name"].(string); name == "" {
			return "name is required"
		}

	case "clone_node":
		if len(nodeIDs) == 0 || nodeIDs[0] == "" {
			return "nodeId is required"
		}
		if !ValidNodeID(nodeIDs[0]) {
			return fmt.Sprintf("nodeId must use colon format e.g. 4029:12345, got: %s", nodeIDs[0])
		}
		if pid, ok := params["parentId"].(string); ok && pid != "" && !ValidNodeID(pid) {
			return fmt.Sprintf("parentId must use colon format e.g. 4029:12345, got: %s", pid)
		}

	case "import_image":
		if imageData, _ := params["imageData"].(string); imageData == "" {
			return "imageData (base64) is required"
		}
		if sm, ok := params["scaleMode"].(string); ok && sm != "" {
			switch sm {
			case "FILL", "FIT", "CROP", "TILE":
			default:
				return fmt.Sprintf("scaleMode must be FILL, FIT, CROP, or TILE, got: %s", sm)
			}
		}
		if pid, ok := params["parentId"].(string); ok && pid != "" && !ValidNodeID(pid) {
			return fmt.Sprintf("parentId must use colon format e.g. 4029:12345, got: %s", pid)
		}

	// ── Style tools ──────────────────────────────────────────────────────────

	case "create_paint_style":
		if name, _ := params["name"].(string); name == "" {
			return "name is required"
		}
		if color, _ := params["color"].(string); color == "" {
			return "color is required (hex string e.g. #FF5733)"
		}

	case "create_text_style":
		if name, _ := params["name"].(string); name == "" {
			return "name is required"
		}
		if td, ok := params["textDecoration"].(string); ok && td != "" {
			switch td {
			case "NONE", "UNDERLINE", "STRIKETHROUGH":
			default:
				return fmt.Sprintf("textDecoration must be NONE, UNDERLINE, or STRIKETHROUGH, got: %s", td)
			}
		}
		if unit, ok := params["lineHeightUnit"].(string); ok && unit != "" {
			switch unit {
			case "PIXELS", "PERCENT":
			default:
				return fmt.Sprintf("lineHeightUnit must be PIXELS or PERCENT, got: %s", unit)
			}
		}
		if unit, ok := params["letterSpacingUnit"].(string); ok && unit != "" {
			switch unit {
			case "PIXELS", "PERCENT":
			default:
				return fmt.Sprintf("letterSpacingUnit must be PIXELS or PERCENT, got: %s", unit)
			}
		}

	case "create_effect_style":
		if name, _ := params["name"].(string); name == "" {
			return "name is required"
		}
		if t, ok := params["type"].(string); ok && t != "" {
			switch t {
			case "DROP_SHADOW", "INNER_SHADOW", "LAYER_BLUR", "BACKGROUND_BLUR":
			default:
				return fmt.Sprintf("type must be DROP_SHADOW, INNER_SHADOW, LAYER_BLUR, or BACKGROUND_BLUR, got: %s", t)
			}
		}

	case "create_grid_style":
		if name, _ := params["name"].(string); name == "" {
			return "name is required"
		}
		if p, ok := params["pattern"].(string); ok && p != "" {
			switch p {
			case "GRID", "COLUMNS", "ROWS":
			default:
				return fmt.Sprintf("pattern must be GRID, COLUMNS, or ROWS, got: %s", p)
			}
		}
		if a, ok := params["alignment"].(string); ok && a != "" {
			switch a {
			case "STRETCH", "CENTER", "MIN", "MAX":
			default:
				return fmt.Sprintf("alignment must be STRETCH, CENTER, MIN, or MAX, got: %s", a)
			}
		}

	case "update_paint_style":
		if styleId, _ := params["styleId"].(string); styleId == "" {
			return "styleId is required"
		}
		_, hasName := params["name"]
		_, hasColor := params["color"]
		_, hasDesc := params["description"]
		if !hasName && !hasColor && !hasDesc {
			return "at least one of name, color, or description is required"
		}

	case "delete_style":
		if styleId, _ := params["styleId"].(string); styleId == "" {
			return "styleId is required"
		}

	// ── Variable tools ───────────────────────────────────────────────────────

	case "create_variable_collection":
		if name, _ := params["name"].(string); name == "" {
			return "name is required"
		}

	case "add_variable_mode":
		if collectionId, _ := params["collectionId"].(string); collectionId == "" {
			return "collectionId is required"
		}
		if modeName, _ := params["modeName"].(string); modeName == "" {
			return "modeName is required"
		}

	case "create_variable":
		if name, _ := params["name"].(string); name == "" {
			return "name is required"
		}
		if collectionId, _ := params["collectionId"].(string); collectionId == "" {
			return "collectionId is required"
		}
		varType, _ := params["type"].(string)
		switch varType {
		case "COLOR", "FLOAT", "STRING", "BOOLEAN":
		default:
			return fmt.Sprintf("type must be COLOR, FLOAT, STRING, or BOOLEAN, got: %s", varType)
		}

	case "set_variable_value":
		if variableId, _ := params["variableId"].(string); variableId == "" {
			return "variableId is required"
		}
		if modeId, _ := params["modeId"].(string); modeId == "" {
			return "modeId is required"
		}
		if _, ok := params["value"]; !ok {
			return "value is required"
		}

	case "delete_variable":
		vid, _ := params["variableId"].(string)
		cid, _ := params["collectionId"].(string)
		if vid == "" && cid == "" {
			return "variableId or collectionId is required"
		}

	// ── Linked tools ─────────────────────────────────────────────────────────

	case "apply_style_to_node":
		if len(nodeIDs) == 0 || nodeIDs[0] == "" {
			return "nodeId is required"
		}
		if !ValidNodeID(nodeIDs[0]) {
			return fmt.Sprintf("nodeId must use colon format e.g. 4029:12345, got: %s", nodeIDs[0])
		}
		if styleId, _ := params["styleId"].(string); styleId == "" {
			return "styleId is required"
		}
		if target, ok := params["target"].(string); ok && target != "" {
			switch target {
			case "fill", "stroke":
			default:
				return fmt.Sprintf("target must be fill or stroke, got: %s", target)
			}
		}

	case "bind_variable_to_node":
		if len(nodeIDs) == 0 || nodeIDs[0] == "" {
			return "nodeId is required"
		}
		if !ValidNodeID(nodeIDs[0]) {
			return fmt.Sprintf("nodeId must use colon format e.g. 4029:12345, got: %s", nodeIDs[0])
		}
		if variableId, _ := params["variableId"].(string); variableId == "" {
			return "variableId is required"
		}
		if field, _ := params["field"].(string); field == "" {
			return "field is required"
		}

	case "swap_component":
		if len(nodeIDs) == 0 || nodeIDs[0] == "" {
			return "nodeId is required"
		}
		if !ValidNodeID(nodeIDs[0]) {
			return fmt.Sprintf("nodeId must use colon format e.g. 4029:12345, got: %s", nodeIDs[0])
		}
		if componentId, _ := params["componentId"].(string); componentId == "" {
			return "componentId is required"
		}
		if cid, _ := params["componentId"].(string); cid != "" && !ValidNodeID(cid) {
			return fmt.Sprintf("componentId must use colon format e.g. 4029:12345, got: %s", cid)
		}

	case "detach_instance":
		if len(nodeIDs) == 0 {
			return "nodeIds is required and must not be empty"
		}
		for _, id := range nodeIDs {
			if !ValidNodeID(id) {
				return fmt.Sprintf("invalid nodeId: %s — must use colon format e.g. 4029:12345", id)
			}
		}

	// ── Prototype tools ──────────────────────────────────────────────────────

	case "set_reactions":
		if len(nodeIDs) == 0 || nodeIDs[0] == "" {
			return "nodeId is required"
		}
		if !ValidNodeID(nodeIDs[0]) {
			return fmt.Sprintf("nodeId must use colon format e.g. 4029:12345, got: %s", nodeIDs[0])
		}
		rawReactions, ok := params["reactions"]
		if !ok {
			return "reactions is required"
		}
		reactions, ok := rawReactions.([]any)
		if !ok {
			return "reactions must be an array"
		}
		if mode, ok := params["mode"].(string); ok && mode != "" {
			if mode != "replace" && mode != "append" {
				return fmt.Sprintf("mode must be 'replace' or 'append', got: %s", mode)
			}
		}
		for i, raw := range reactions {
			r, ok := raw.(map[string]any)
			if !ok {
				return fmt.Sprintf("reactions[%d] must be an object", i)
			}
			if msg := validateReaction(i, r); msg != "" {
				return msg
			}
		}

	case "remove_reactions":
		if len(nodeIDs) == 0 || nodeIDs[0] == "" {
			return "nodeId is required"
		}
		if !ValidNodeID(nodeIDs[0]) {
			return fmt.Sprintf("nodeId must use colon format e.g. 4029:12345, got: %s", nodeIDs[0])
		}
		if raw, ok := params["indices"].([]any); ok {
			for i, v := range raw {
				if _, ok := v.(float64); !ok {
					return fmt.Sprintf("indices[%d] must be a number", i)
				}
			}
		}

	// ── Node Control ────────────────────────────────────────────────

	case "set_visible":
		if len(nodeIDs) == 0 {
			return "nodeIds is required"
		}
		for _, id := range nodeIDs {
			if !ValidNodeID(id) {
				return fmt.Sprintf("invalid nodeId: %s — must use colon format e.g. 4029:12345", id)
			}
		}
		if _, ok := params["visible"].(bool); !ok {
			return "visible (boolean) is required"
		}

	case "lock_nodes", "unlock_nodes":
		if len(nodeIDs) == 0 {
			return "nodeIds is required"
		}
		for _, id := range nodeIDs {
			if !ValidNodeID(id) {
				return fmt.Sprintf("invalid nodeId: %s — must use colon format e.g. 4029:12345", id)
			}
		}

	case "rotate_nodes":
		if len(nodeIDs) == 0 {
			return "nodeIds is required"
		}
		for _, id := range nodeIDs {
			if !ValidNodeID(id) {
				return fmt.Sprintf("invalid nodeId: %s — must use colon format e.g. 4029:12345", id)
			}
		}
		if _, ok := params["rotation"].(float64); !ok {
			return "rotation (degrees) is required"
		}

	case "reorder_nodes":
		if len(nodeIDs) == 0 {
			return "nodeIds is required"
		}
		for _, id := range nodeIDs {
			if !ValidNodeID(id) {
				return fmt.Sprintf("invalid nodeId: %s — must use colon format e.g. 4029:12345", id)
			}
		}
		order, _ := params["order"].(string)
		switch order {
		case "bringToFront", "sendToBack", "bringForward", "sendBackward":
		default:
			return fmt.Sprintf("order must be bringToFront, sendToBack, bringForward, or sendBackward, got: %s", order)
		}

	case "set_blend_mode":
		if len(nodeIDs) == 0 {
			return "nodeIds is required"
		}
		for _, id := range nodeIDs {
			if !ValidNodeID(id) {
				return fmt.Sprintf("invalid nodeId: %s — must use colon format e.g. 4029:12345", id)
			}
		}
		blendMode, _ := params["blendMode"].(string)
		if blendMode == "" {
			return "blendMode is required"
		}
		validBlendModes := map[string]bool{
			"NORMAL": true, "MULTIPLY": true, "SCREEN": true, "OVERLAY": true,
			"DARKEN": true, "LIGHTEN": true, "COLOR_DODGE": true, "COLOR_BURN": true,
			"HARD_LIGHT": true, "SOFT_LIGHT": true, "DIFFERENCE": true, "EXCLUSION": true,
			"HUE": true, "SATURATION": true, "COLOR": true, "LUMINOSITY": true,
			"PASS_THROUGH": true,
		}
		if !validBlendModes[blendMode] {
			return fmt.Sprintf("blendMode %q is not a valid Figma blend mode", blendMode)
		}

	case "set_constraints":
		if len(nodeIDs) == 0 {
			return "nodeIds is required"
		}
		for _, id := range nodeIDs {
			if !ValidNodeID(id) {
				return fmt.Sprintf("invalid nodeId: %s — must use colon format e.g. 4029:12345", id)
			}
		}
		_, hasH := params["horizontal"]
		_, hasV := params["vertical"]
		if !hasH && !hasV {
			return "at least one of horizontal or vertical is required"
		}
		if h, ok := params["horizontal"].(string); ok && h != "" {
			switch h {
			case "MIN", "MAX", "CENTER", "STRETCH", "SCALE":
			default:
				return fmt.Sprintf("horizontal must be MIN, MAX, CENTER, STRETCH, or SCALE, got: %s", h)
			}
		}
		if v, ok := params["vertical"].(string); ok && v != "" {
			switch v {
			case "MIN", "MAX", "CENTER", "STRETCH", "SCALE":
			default:
				return fmt.Sprintf("vertical must be MIN, MAX, CENTER, STRETCH, or SCALE, got: %s", v)
			}
		}

	case "reparent_nodes":
		if len(nodeIDs) == 0 {
			return "nodeIds is required"
		}
		for _, id := range nodeIDs {
			if !ValidNodeID(id) {
				return fmt.Sprintf("invalid nodeId: %s — must use colon format e.g. 4029:12345", id)
			}
		}
		parentID, _ := params["parentId"].(string)
		if parentID == "" {
			return "parentId is required"
		}
		if !ValidNodeID(parentID) {
			return fmt.Sprintf("parentId must use colon format e.g. 4029:12345, got: %s", parentID)
		}

	case "batch_rename_nodes":
		if len(nodeIDs) == 0 {
			return "nodeIds is required"
		}
		for _, id := range nodeIDs {
			if !ValidNodeID(id) {
				return fmt.Sprintf("invalid nodeId: %s — must use colon format e.g. 4029:12345", id)
			}
		}
		_, hasFind := params["find"]
		_, hasReplace := params["replace"]
		_, hasPrefix := params["prefix"]
		_, hasSuffix := params["suffix"]
		if !hasFind && !hasReplace && !hasPrefix && !hasSuffix {
			return "at least one of find/replace, prefix, or suffix is required"
		}
		if hasFind && !hasReplace {
			return "replace is required when find is provided"
		}

	case "find_replace_text":
		find, _ := params["find"].(string)
		if find == "" {
			return "find is required"
		}
		if _, ok := params["replace"]; !ok {
			return "replace is required"
		}
		if nodeID, ok := params["nodeId"].(string); ok && nodeID != "" && !ValidNodeID(nodeID) {
			return fmt.Sprintf("nodeId must use colon format e.g. 4029:12345, got: %s", nodeID)
		}
		if len(nodeIDs) > 0 && nodeIDs[0] != "" && !ValidNodeID(nodeIDs[0]) {
			return fmt.Sprintf("nodeId must use colon format e.g. 4029:12345, got: %s", nodeIDs[0])
		}

	// ── Page management ─────────────────────────────────────────────

	case "add_page":
		if idx, ok := params["index"].(float64); ok && idx < 0 {
			return "index must be non-negative"
		}

	case "delete_page", "rename_page":
		pageID, _ := params["pageId"].(string)
		pageName, _ := params["pageName"].(string)
		if pageID == "" && pageName == "" {
			return "pageId or pageName is required"
		}
		if tool == "rename_page" {
			if newName, _ := params["newName"].(string); newName == "" {
				return "newName is required"
			}
		}

	case "set_effects":
		if len(nodeIDs) == 0 || nodeIDs[0] == "" {
			return "nodeId is required"
		}
		if !ValidNodeID(nodeIDs[0]) {
			return fmt.Sprintf("nodeId must use colon format e.g. 4029:12345, got: %s", nodeIDs[0])
		}
		effects, ok := params["effects"]
		if !ok {
			return "effects array is required"
		}
		effectList, ok := effects.([]interface{})
		if !ok {
			return "effects must be an array"
		}
		for i, e := range effectList {
			em, ok := e.(map[string]interface{})
			if !ok {
				return fmt.Sprintf("effects[%d] must be an object", i)
			}
			t, _ := em["type"].(string)
			switch t {
			case "DROP_SHADOW", "INNER_SHADOW", "LAYER_BLUR", "BACKGROUND_BLUR":
			default:
				return fmt.Sprintf("effects[%d].type must be DROP_SHADOW, INNER_SHADOW, LAYER_BLUR, or BACKGROUND_BLUR, got: %s", i, t)
			}
		}

	case "create_section":
		if w, ok := params["width"].(float64); ok && w <= 0 {
			return "width must be positive"
		}
		if h, ok := params["height"].(float64); ok && h <= 0 {
			return "height must be positive"
		}

	case "import_svg":
		if svg, ok := params["svg"].(string); !ok || svg == "" {
			return "svg string is required"
		}
		if pid, ok := params["parentId"].(string); ok && pid != "" && !ValidNodeID(pid) {
			return fmt.Sprintf("parentId must use colon format e.g. 4029:12345, got: %s", pid)
		}

	case "find_closest_style":
		t, _ := params["type"].(string)
		if t == "PAINT" {
			if c, _ := params["color"].(string); c == "" {
				return "color is required for PAINT type"
			}
		}

	case "set_layout_grids":
		if len(nodeIDs) == 0 || nodeIDs[0] == "" {
			return "nodeId is required"
		}
		if !ValidNodeID(nodeIDs[0]) {
			return fmt.Sprintf("nodeId must use colon format e.g. 4029:12345, got: %s", nodeIDs[0])
		}
		if msg := validateLayoutGrids("set_layout_grids", params["grids"]); msg != "" {
			return msg
		}

	case "set_layout_sizing":
		if len(nodeIDs) == 0 {
			return "nodeIds is required"
		}
		for _, id := range nodeIDs {
			if !ValidNodeID(id) {
				return fmt.Sprintf("invalid nodeId: %s — must use colon format e.g. 4029:12345", id)
			}
		}
		h, _ := params["horizontal"].(string)
		v, _ := params["vertical"].(string)
		if h == "" && v == "" {
			return "at least one of horizontal or vertical sizing is required"
		}
		if h != "" && !validLayoutSizing(h) {
			return fmt.Sprintf("horizontal must be HUG, FILL, or FIXED, got: %s", h)
		}
		if v != "" && !validLayoutSizing(v) {
			return fmt.Sprintf("vertical must be HUG, FILL, or FIXED, got: %s", v)
		}

	case "set_text_resize":
		if len(nodeIDs) == 0 {
			return "nodeIds is required"
		}
		for _, id := range nodeIDs {
			if !ValidNodeID(id) {
				return fmt.Sprintf("invalid nodeId: %s — must use colon format e.g. 4029:12345", id)
			}
		}
		if v, ok := params["textAutoResize"].(string); ok && v != "" {
			switch v {
			case "NONE", "WIDTH", "HEIGHT", "WIDTH_AND_HEIGHT", "TRUNCATE":
			default:
				return fmt.Sprintf("textAutoResize must be NONE, WIDTH, HEIGHT, WIDTH_AND_HEIGHT, or TRUNCATE, got: %s", v)
			}
		}
		if v, ok := params["textTruncation"].(string); ok && v != "" {
			switch v {
			case "DISABLED", "ENDING":
			default:
				return fmt.Sprintf("textTruncation must be DISABLED or ENDING, got: %s", v)
			}
		}
		if ml, ok := params["maxLines"].(float64); ok && ml < 1 {
			return "maxLines must be >= 1"
		}

	case "set_strokes_advanced":
		if len(nodeIDs) == 0 {
			return "nodeIds is required"
		}
		for _, id := range nodeIDs {
			if !ValidNodeID(id) {
				return fmt.Sprintf("invalid nodeId: %s — must use colon format e.g. 4029:12345", id)
			}
		}
		if v, ok := params["strokeAlign"].(string); ok && v != "" {
			switch v {
			case "INSIDE", "OUTSIDE", "CENTER":
			default:
				return fmt.Sprintf("strokeAlign must be INSIDE, OUTSIDE, or CENTER, got: %s", v)
			}
		}
		if v, ok := params["strokeCap"].(string); ok && v != "" {
			switch v {
			case "NONE", "ROUND", "SQUARE", "ARROW_LINES", "ARROW_EQUILATERAL":
			default:
				return fmt.Sprintf("strokeCap must be NONE, ROUND, SQUARE, ARROW_LINES, or ARROW_EQUILATERAL, got: %s", v)
			}
		}
		if v, ok := params["strokeJoin"].(string); ok && v != "" {
			switch v {
			case "MITER", "BEVEL", "ROUND":
			default:
				return fmt.Sprintf("strokeJoin must be MITER, BEVEL, or ROUND, got: %s", v)
			}
		}
		if dp, ok := params["dashPattern"]; ok {
			arr, ok := dp.([]interface{})
			if !ok {
				return "dashPattern must be an array of numbers"
			}
			for i, v := range arr {
				if _, ok := v.(float64); !ok {
					return fmt.Sprintf("dashPattern[%d] must be a number", i)
				}
			}
		}
		hasAny := false
		for _, k := range []string{"strokeAlign", "strokeCap", "strokeJoin", "dashPattern", "strokeWeightTop", "strokeWeightRight", "strokeWeightBottom", "strokeWeightLeft"} {
			if _, ok := params[k]; ok {
				hasAny = true
				break
			}
		}
		if !hasAny {
			return "at least one stroke property is required (strokeAlign, strokeCap, strokeJoin, dashPattern, or per-side strokeWeight)"
		}
	}

	return ""
}

var validTriggerTypes = map[string]bool{
	"ON_CLICK": true, "ON_HOVER": true, "ON_PRESS": true, "ON_DRAG": true,
	"AFTER_TIMEOUT": true, "MOUSE_ENTER": true, "MOUSE_LEAVE": true,
	"MOUSE_UP": true, "MOUSE_DOWN": true,
}

var validActionTypes = map[string]bool{
	// Current Figma plugin API action types (plugin-api >= 1.0.0)
	"NODE": true, "BACK": true, "CLOSE": true, "URL": true,
	"CONDITIONAL": true, "SET_VARIABLE": true, "SET_VARIABLE_MODE": true,
	"UPDATE_MEDIA_RUNTIME": true,
}

func validateReaction(idx int, r map[string]any) string {
	if trigger, ok := r["trigger"].(map[string]any); ok {
		if msg := validateTriggerType(idx, trigger); msg != "" {
			return msg
		}
	}
	if action, ok := r["action"].(map[string]any); ok {
		if msg := validateActionType(idx, action); msg != "" {
			return msg
		}
	}
	return ""
}

func validateTriggerType(idx int, trigger map[string]any) string {
	t, _ := trigger["type"].(string)
	if t != "" && !validTriggerTypes[t] {
		return fmt.Sprintf("reactions[%d].trigger.type is invalid: %s", idx, t)
	}
	if t == "AFTER_TIMEOUT" {
		if _, ok := trigger["timeout"].(float64); !ok {
			return fmt.Sprintf("reactions[%d].trigger.timeout is required for AFTER_TIMEOUT and must be a number (milliseconds)", idx)
		}
	}
	return ""
}

func validateActionType(idx int, action map[string]any) string {
	t, _ := action["type"].(string)
	if t != "" && !validActionTypes[t] {
		return fmt.Sprintf("reactions[%d].action.type is invalid: %s", idx, t)
	}
	switch t {
	case "NODE":
		if nav, _ := action["navigation"].(string); nav == "" {
			return fmt.Sprintf("reactions[%d].action.navigation is required for NODE (e.g. NAVIGATE, OVERLAY, SCROLL_TO, SWAP, CHANGE_TO)", idx)
		}
	case "URL":
		if url, _ := action["url"].(string); url == "" {
			return fmt.Sprintf("reactions[%d].action.url is required for URL", idx)
		}
	}
	return ""
}

// validLayoutSizing reports whether v is a valid per-axis layout sizing mode.
func validLayoutSizing(v string) bool {
	switch v {
	case "HUG", "FILL", "FIXED":
		return true
	}
	return false
}

// validateLayoutChildProps validates the optional layoutChild block embedded
// in a design-spec node.  Empty/missing layoutChild is a no-op.
func validateLayoutChildProps(path string, raw interface{}) string {
	if raw == nil {
		return ""
	}
	lc, ok := raw.(map[string]interface{})
	if !ok {
		return fmt.Sprintf("%s.layoutChild must be an object", path)
	}
	if v, ok := lc["layoutSizingHorizontal"].(string); ok && v != "" && !validLayoutSizing(v) {
		return fmt.Sprintf("%s.layoutChild.layoutSizingHorizontal must be HUG, FILL, or FIXED, got: %s", path, v)
	}
	if v, ok := lc["layoutSizingVertical"].(string); ok && v != "" && !validLayoutSizing(v) {
		return fmt.Sprintf("%s.layoutChild.layoutSizingVertical must be HUG, FILL, or FIXED, got: %s", path, v)
	}
	if v, ok := lc["layoutAlign"].(string); ok && v != "" {
		switch v {
		case "MIN", "CENTER", "MAX", "STRETCH", "INHERIT":
		default:
			return fmt.Sprintf("%s.layoutChild.layoutAlign must be MIN, CENTER, MAX, STRETCH, or INHERIT, got: %s", path, v)
		}
	}
	if v, ok := lc["layoutPositioning"].(string); ok && v != "" {
		switch v {
		case "AUTO", "ABSOLUTE":
		default:
			return fmt.Sprintf("%s.layoutChild.layoutPositioning must be AUTO or ABSOLUTE, got: %s", path, v)
		}
	}
	if g, ok := lc["layoutGrow"].(float64); ok && (g < 0 || g > 1) {
		return fmt.Sprintf("%s.layoutChild.layoutGrow must be between 0 and 1", path)
	}
	return ""
}

// validateLayoutGrids validates an array of layout-grid specs attached to a
// FRAME node.  Each grid must be a valid Figma LayoutGrid pattern.
func validateLayoutGrids(path string, raw interface{}) string {
	if raw == nil {
		return ""
	}
	arr, ok := raw.([]interface{})
	if !ok {
		return fmt.Sprintf("%s.layoutGrids must be an array", path)
	}
	for i, item := range arr {
		g, ok := item.(map[string]interface{})
		if !ok {
			return fmt.Sprintf("%s.layoutGrids[%d] must be an object", path, i)
		}
		pattern, _ := g["pattern"].(string)
		if pattern == "" {
			continue // default to GRID at runtime
		}
		switch pattern {
		case "COLUMNS", "ROWS", "GRID":
		default:
			return fmt.Sprintf("%s.layoutGrids[%d].pattern must be COLUMNS, ROWS, or GRID, got: %s", path, i, pattern)
		}
		if pattern == "COLUMNS" || pattern == "ROWS" {
			if align, ok := g["alignment"].(string); ok && align != "" {
				switch align {
				case "MIN", "MAX", "CENTER", "STRETCH":
				default:
					return fmt.Sprintf("%s.layoutGrids[%d].alignment must be MIN, MAX, CENTER, or STRETCH, got: %s", path, i, align)
				}
			}
			if count, ok := g["count"].(float64); ok && count <= 0 {
				return fmt.Sprintf("%s.layoutGrids[%d].count must be positive", path, i)
			}
		}
	}
	return ""
}

func validateAutoLayoutParams(params map[string]interface{}) string {
	if lm, ok := params["layoutMode"].(string); ok && lm != "" {
		switch lm {
		case "HORIZONTAL", "VERTICAL", "NONE":
		default:
			return fmt.Sprintf("layoutMode must be HORIZONTAL, VERTICAL, or NONE, got: %s", lm)
		}
	}
	if v, ok := params["primaryAxisAlignItems"].(string); ok && v != "" {
		switch v {
		case "MIN", "CENTER", "MAX", "SPACE_BETWEEN":
		default:
			return fmt.Sprintf("primaryAxisAlignItems must be MIN, CENTER, MAX, or SPACE_BETWEEN, got: %s", v)
		}
	}
	if v, ok := params["counterAxisAlignItems"].(string); ok && v != "" {
		switch v {
		case "MIN", "CENTER", "MAX", "BASELINE":
		default:
			return fmt.Sprintf("counterAxisAlignItems must be MIN, CENTER, MAX, or BASELINE, got: %s", v)
		}
	}
	if v, ok := params["primaryAxisSizingMode"].(string); ok && v != "" {
		switch v {
		case "FIXED", "AUTO":
		default:
			return fmt.Sprintf("primaryAxisSizingMode must be FIXED or AUTO, got: %s", v)
		}
	}
	if v, ok := params["counterAxisSizingMode"].(string); ok && v != "" {
		switch v {
		case "FIXED", "AUTO":
		default:
			return fmt.Sprintf("counterAxisSizingMode must be FIXED or AUTO, got: %s", v)
		}
	}
	if v, ok := params["layoutWrap"].(string); ok && v != "" {
		switch v {
		case "NO_WRAP", "WRAP":
		default:
			return fmt.Sprintf("layoutWrap must be NO_WRAP or WRAP, got: %s", v)
		}
	}
	return ""
}

func validateTextProperties(params map[string]interface{}) string {
	if v, ok := params["textAlignHorizontal"].(string); ok && v != "" {
		switch v {
		case "LEFT", "CENTER", "RIGHT", "JUSTIFIED":
		default:
			return fmt.Sprintf("textAlignHorizontal must be LEFT, CENTER, RIGHT, or JUSTIFIED, got: %s", v)
		}
	}
	if v, ok := params["textDecoration"].(string); ok && v != "" {
		switch v {
		case "NONE", "UNDERLINE", "STRIKETHROUGH":
		default:
			return fmt.Sprintf("textDecoration must be NONE, UNDERLINE, or STRIKETHROUGH, got: %s", v)
		}
	}
	if v, ok := params["textCase"].(string); ok && v != "" {
		switch v {
		case "ORIGINAL", "UPPER", "LOWER", "TITLE":
		default:
			return fmt.Sprintf("textCase must be ORIGINAL, UPPER, LOWER, or TITLE, got: %s", v)
		}
	}
	if v, ok := params["lineHeightUnit"].(string); ok && v != "" {
		switch v {
		case "PIXELS", "PERCENT":
		default:
			return fmt.Sprintf("lineHeightUnit must be PIXELS or PERCENT, got: %s", v)
		}
	}
	if v, ok := params["letterSpacingUnit"].(string); ok && v != "" {
		switch v {
		case "PIXELS", "PERCENT":
		default:
			return fmt.Sprintf("letterSpacingUnit must be PIXELS or PERCENT, got: %s", v)
		}
	}
	return ""
}

var validDesignSpecNodeTypes = map[string]bool{
	"FRAME":     true,
	"RECTANGLE": true,
	"ELLIPSE":   true,
	"TEXT":      true,
	"IMAGE":     true,
	"INSTANCE":  true,
	"SECTION":   true,
}

func validateDesignSpecNode(path string, node map[string]interface{}) string {
	nodeType, _ := node["type"].(string)
	if nodeType == "" {
		return fmt.Sprintf("%s.type is required", path)
	}
	if !validDesignSpecNodeTypes[nodeType] {
		return fmt.Sprintf("%s.type must be FRAME, RECTANGLE, ELLIPSE, TEXT, IMAGE, INSTANCE, or SECTION, got: %s", path, nodeType)
	}

	for _, field := range []string{"width", "height"} {
		if value, ok := node[field].(float64); ok && value <= 0 {
			return fmt.Sprintf("%s.%s must be positive", path, field)
		}
	}

	if opacity, ok := node["opacity"].(float64); ok && (opacity < 0 || opacity > 1) {
		return fmt.Sprintf("%s.opacity must be between 0 and 1", path)
	}

	if scaleMode, ok := node["scaleMode"].(string); ok && scaleMode != "" {
		switch scaleMode {
		case "FILL", "FIT", "CROP", "TILE":
		default:
			return fmt.Sprintf("%s.scaleMode must be FILL, FIT, CROP, or TILE, got: %s", path, scaleMode)
		}
	}

	if nodeType == "IMAGE" {
		if imageData, _ := node["imageData"].(string); imageData == "" {
			return fmt.Sprintf("%s.imageData is required for IMAGE nodes", path)
		}
	}

	if nodeType == "INSTANCE" {
		componentID, _ := node["componentId"].(string)
		componentKey, _ := node["componentKey"].(string)
		componentRef, _ := node["component"].(string)
		if componentID == "" && componentKey == "" && componentRef == "" {
			return fmt.Sprintf("%s.componentId, %s.componentKey, or %s.component (\"@name\") is required for INSTANCE nodes", path, path, path)
		}
		if componentID != "" && !ValidNodeID(componentID) {
			return fmt.Sprintf("%s.componentId must use colon format e.g. 4029:12345, got: %s", path, componentID)
		}
		if componentRef != "" && !strings.HasPrefix(componentRef, "@") {
			return fmt.Sprintf("%s.component must start with '@' to reference a local component by name, got: %s", path, componentRef)
		}
		if raw, ok := node["componentProperties"]; ok && raw != nil {
			if _, ok := raw.(map[string]interface{}); !ok {
				return fmt.Sprintf("%s.componentProperties must be an object", path)
			}
		}
		if raw, ok := node["overrides"]; ok && raw != nil {
			if _, ok := raw.(map[string]interface{}); !ok {
				return fmt.Sprintf("%s.overrides must be an object keyed by child name", path)
			}
		}
	}

	for _, field := range []string{"fillStyleId", "strokeStyleId", "textStyleId", "effectStyleId", "gridStyleId"} {
		if v, ok := node[field].(string); ok && strings.HasPrefix(v, "@") {
			if strings.TrimSpace(strings.TrimPrefix(v, "@")) == "" {
				return fmt.Sprintf("%s.%s reference must include a style name after '@'", path, field)
			}
		}
	}

	if rawLayout, ok := node["layout"]; ok {
		layout, ok := rawLayout.(map[string]interface{})
		if !ok {
			return fmt.Sprintf("%s.layout must be an object", path)
		}
		if msg := validateAutoLayoutParams(layout); msg != "" {
			return fmt.Sprintf("%s.layout.%s", path, msg)
		}
	}

	if msg := validateLayoutChildProps(path, node["layoutChild"]); msg != "" {
		return msg
	}

	if msg := validateLayoutGrids(path, node["layoutGrids"]); msg != "" {
		return msg
	}

	if v, ok := node["textAutoResize"].(string); ok && v != "" {
		switch v {
		case "NONE", "WIDTH", "HEIGHT", "WIDTH_AND_HEIGHT", "TRUNCATE":
		default:
			return fmt.Sprintf("%s.textAutoResize must be NONE, WIDTH, HEIGHT, WIDTH_AND_HEIGHT, or TRUNCATE, got: %s", path, v)
		}
	}
	if v, ok := node["strokeAlign"].(string); ok && v != "" {
		switch v {
		case "INSIDE", "OUTSIDE", "CENTER":
		default:
			return fmt.Sprintf("%s.strokeAlign must be INSIDE, OUTSIDE, or CENTER, got: %s", path, v)
		}
	}
	if v, ok := node["strokeCap"].(string); ok && v != "" {
		switch v {
		case "NONE", "ROUND", "SQUARE", "ARROW_LINES", "ARROW_EQUILATERAL":
		default:
			return fmt.Sprintf("%s.strokeCap must be NONE, ROUND, SQUARE, ARROW_LINES, or ARROW_EQUILATERAL, got: %s", path, v)
		}
	}
	if v, ok := node["strokeJoin"].(string); ok && v != "" {
		switch v {
		case "MITER", "BEVEL", "ROUND":
		default:
			return fmt.Sprintf("%s.strokeJoin must be MITER, BEVEL, or ROUND, got: %s", path, v)
		}
	}
	if dp, ok := node["dashPattern"]; ok {
		arr, ok := dp.([]interface{})
		if !ok {
			return fmt.Sprintf("%s.dashPattern must be an array of numbers", path)
		}
		for i, v := range arr {
			if _, ok := v.(float64); !ok {
				return fmt.Sprintf("%s.dashPattern[%d] must be a number", path, i)
			}
		}
	}

	if rawChildren, ok := node["children"]; ok {
		children, ok := rawChildren.([]interface{})
		if !ok {
			return fmt.Sprintf("%s.children must be an array", path)
		}
		for i, rawChild := range children {
			child, ok := rawChild.(map[string]interface{})
			childPath := fmt.Sprintf("%s.children[%d]", path, i)
			if !ok {
				return fmt.Sprintf("%s must be an object", childPath)
			}
			if msg := validateDesignSpecNode(childPath, child); msg != "" {
				return msg
			}
		}
	}

	return ""
}

func validExportFormat(f string) bool {
	switch f {
	case "PNG", "SVG", "JPG", "PDF":
		return true
	}
	return false
}
