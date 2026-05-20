package internal

import "testing"

func TestConsolidatedRoute_ManageStyle(t *testing.T) {
	cases := []struct {
		name    string
		op      string
		kind    string
		wantRPC string
		wantErr bool
	}{
		{"create paint", "create", "paint", "create_paint_style", false},
		{"create text", "create", "text", "create_text_style", false},
		{"create effect", "create", "effect", "create_effect_style", false},
		{"create grid", "create", "grid", "create_grid_style", false},
		{"create unknown kind", "create", "wat", "", true},
		{"create missing kind", "create", "", "", true},
		{"update paint", "update", "paint", "update_paint_style", false},
		{"update text not supported", "update", "text", "", true},
		{"delete (no kind needed)", "delete", "", "delete_style", false},
		{"list", "list", "", "get_styles", false},
		{"apply", "apply", "", "apply_style_to_node", false},
		{"find_closest", "find_closest", "", "find_closest_style", false},
		{"unknown op", "diff", "paint", "", true},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			rpc, errMsg := ConsolidatedRoute("manage_style", tc.op, tc.kind)
			if tc.wantErr {
				if errMsg == "" {
					t.Errorf("expected error but got none (rpc=%q)", rpc)
				}
				return
			}
			if errMsg != "" {
				t.Fatalf("unexpected error: %s", errMsg)
			}
			if rpc != tc.wantRPC {
				t.Errorf("rpc = %q, want %q", rpc, tc.wantRPC)
			}
		})
	}
}

func TestConsolidatedRoute_ManageVariable(t *testing.T) {
	cases := []struct {
		op      string
		wantRPC string
		wantErr bool
	}{
		{"create_collection", "create_variable_collection", false},
		{"add_mode", "add_variable_mode", false},
		{"create", "create_variable", false},
		{"set_value", "set_variable_value", false},
		{"bind", "bind_variable_to_node", false},
		{"delete", "delete_variable", false},
		{"list_defs", "get_variable_defs", false},
		{"unknown", "", true},
		{"", "", true},
	}
	for _, tc := range cases {
		t.Run(tc.op, func(t *testing.T) {
			rpc, errMsg := ConsolidatedRoute("manage_variable", tc.op, "")
			if tc.wantErr {
				if errMsg == "" {
					t.Errorf("expected error but got none (rpc=%q)", rpc)
				}
				return
			}
			if errMsg != "" {
				t.Fatalf("unexpected error: %s", errMsg)
			}
			if rpc != tc.wantRPC {
				t.Errorf("rpc = %q, want %q", rpc, tc.wantRPC)
			}
		})
	}
}

func TestConsolidatedRoute_ManagePage(t *testing.T) {
	cases := []struct {
		op      string
		wantRPC string
		wantErr bool
	}{
		{"add", "add_page", false},
		{"delete", "delete_page", false},
		{"rename", "rename_page", false},
		{"list", "get_pages", false},
		{"navigate", "navigate_to_page", false},
		{"flip", "", true},
	}
	for _, tc := range cases {
		t.Run(tc.op, func(t *testing.T) {
			rpc, errMsg := ConsolidatedRoute("manage_page", tc.op, "")
			if tc.wantErr {
				if errMsg == "" {
					t.Errorf("expected error but got none (rpc=%q)", rpc)
				}
				return
			}
			if errMsg != "" {
				t.Fatalf("unexpected error: %s", errMsg)
			}
			if rpc != tc.wantRPC {
				t.Errorf("rpc = %q, want %q", rpc, tc.wantRPC)
			}
		})
	}
}

func TestConsolidatedRoute_TransformNodes(t *testing.T) {
	cases := []struct {
		op      string
		wantRPC string
		wantErr bool
	}{
		{"move", "move_nodes", false},
		{"resize", "resize_nodes", false},
		{"rotate", "rotate_nodes", false},
		{"reorder", "reorder_nodes", false},
		{"lock", "lock_nodes", false},
		{"unlock", "unlock_nodes", false},
		{"set_visible", "set_visible", false},
		{"rename", "rename_node", false},
		{"batch_rename", "batch_rename_nodes", false},
		{"group", "group_nodes", false},
		{"ungroup", "ungroup_nodes", false},
		{"reparent", "reparent_nodes", false},
		{"delete", "delete_nodes", false},
		{"clone", "", true},
	}
	for _, tc := range cases {
		t.Run(tc.op, func(t *testing.T) {
			rpc, errMsg := ConsolidatedRoute("transform_nodes", tc.op, "")
			if tc.wantErr {
				if errMsg == "" {
					t.Errorf("expected error but got none (rpc=%q)", rpc)
				}
				return
			}
			if errMsg != "" {
				t.Fatalf("unexpected error: %s", errMsg)
			}
			if rpc != tc.wantRPC {
				t.Errorf("rpc = %q, want %q", rpc, tc.wantRPC)
			}
		})
	}
}

func TestConsolidatedRoute_UnknownTool(t *testing.T) {
	_, errMsg := ConsolidatedRoute("manage_universe", "create", "")
	if errMsg == "" {
		t.Errorf("expected error for unknown tool")
	}
}
