package prompts

import (
	"context"

	"github.com/mark3labs/mcp-go/mcp"
	"github.com/mark3labs/mcp-go/server"
)

func addAdvancedWorkflowStrategy(s *server.MCPServer) {
	s.AddPrompt(mcp.NewPrompt("advanced_workflow_strategy",
		mcp.WithPromptDescription("Stateful workflow for complex Figma design generation and iteration"),
	), func(ctx context.Context, req mcp.GetPromptRequest) (*mcp.GetPromptResult, error) {
		return mcp.NewGetPromptResult(
			"Stateful workflow for complex Figma design generation and iteration",
			[]mcp.PromptMessage{
				mcp.NewPromptMessage(
					mcp.RoleUser,
					mcp.NewTextContent(`Use this workflow for complex Figma tasks that span multiple screens, component systems, or iterative refinement:

1. Recover context first:
   - Call get_metadata() to identify file, pages, and current page.
   - Call get_ai_state() before making changes. Treat it as the handoff note from prior MCP sessions.
   - If state exists, reconcile it with current page metadata before acting.
   - If state is missing, create a small initial state after your first inventory pass.

2. Inventory the design system:
   - Call get_styles(), get_variable_defs(), get_local_components(), and get_fonts() when building or refactoring UI.
   - Use find_closest_style() before inventing a new color style.
   - Prefer existing components and styles over recreating similar elements.

3. Read only the context you need:
   - Use get_design_context() with compact or minimal detail for selected screens/components.
   - Scope reads to target frames or components whenever possible.
   - Use get_nodes_info() for multiple known node IDs instead of repeated get_node() calls.

4. Build in batches:
   - Use create_design_from_spec() for full screens, composed sections, or component trees.
   - Use semantic names, auto-layout frames, 8pt spacing, typography properties, gradients, effects, and style IDs directly in the spec.
   - Use smaller write tools only for targeted edits after the batch create.

5. Track decisions continuously:
   - After each meaningful milestone, call set_ai_state().
   - Store markdown for human-readable notes or JSON for structured workflows.
   - Include: goal, current page, touched node IDs, design inventory, decisions, open tasks, verification results, and next recommended action.

6. Verify before handoff:
   - Use get_design_context() or get_node() to inspect created/changed roots.
   - Use run_design_linter() on primary frames/components.
   - Use get_screenshot() for visual verification when layout or rendering quality matters.
   - Update set_ai_state() with final status and any unresolved risks.

7. Naming convention for persistent state:
   - Keep headings stable: Goal, Current Context, Inventory, Decisions, Open Tasks, Touched Nodes, Verification.
   - Keep node IDs in colon format.
   - Record source component/style IDs when reusing design-system assets.

8. Change discipline:
   - Make minimal scoped updates for existing designs.
   - Avoid overwriting unrelated frames.
   - Prefer mode="replace_by_name" in create_design_from_spec only when the target root name is explicit and intentional.`),
				),
			},
		), nil
	})
}
