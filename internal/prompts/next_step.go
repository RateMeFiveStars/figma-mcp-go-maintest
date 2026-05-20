package prompts

import (
	"context"

	"github.com/mark3labs/mcp-go/mcp"
	"github.com/mark3labs/mcp-go/server"
)

// next_step is a tiny prompt the AI can call when it loses context
// (often after a disconnect, or after a long compound batch) and just
// needs the single next action.  It returns a checklist scoped to the
// current state of the file plus saved knowledge.

func addNextStep(s *server.MCPServer) {
	s.AddPrompt(mcp.NewPrompt("next_step",
		mcp.WithPromptDescription("Return ONE concrete next action for the AI to take, based on saved ai_state, recent activity, and org knowledge.  Use this when you're confused about what to do next, or after a long batch where you've forgotten where you are."),
		mcp.WithArgument("rootName", mcp.ArgumentDescription("Optional name of the root screen the user is currently working on (e.g. 'Dashboard'). Helps the prompt focus its checklist on that subtree.")),
		mcp.WithArgument("history", mcp.ArgumentDescription("Optional one-paragraph summary of what the AI has already done in this session (free-form). When provided, the prompt avoids suggesting things that are clearly done.")),
	), func(ctx context.Context, req mcp.GetPromptRequest) (*mcp.GetPromptResult, error) {
		rootName := req.Params.Arguments["rootName"]
		history := req.Params.Arguments["history"]

		body := `NEXT STEP — pick exactly ONE action.

Goal: choose the single most useful next call.  Do NOT enumerate every
option — pick the one that is BOTH (a) unblocked by current state and
(b) likely to move the user's goal forward the most.

Run this checklist in order and emit the FIRST one that applies:

1. CONNECTION
   - If you have no recent successful tool call, run get_metadata to
     confirm the plugin is reachable.  STOP after that.

2. RESUME
   - Call get_ai_state.  If 'open_tasks' is non-empty, pick the first
     one and emit the first concrete call it implies.  STOP.
   - Else call get_activity_log({ limit: 30 }).  If the most recent
     entries are write-tool errors, emit a call that addresses them
     (e.g. apply_linter_fixes for a lint error, load the missing font
     for a FONT_NOT_LOADED).  STOP.

3. AUDIT
   - Call audit_design_state` + scopeParam(rootName) + `.
   - If 'missingFromState' is non-empty: create the missing frames
     via create_design_from_spec (or create_screens for batch).  STOP.
   - If 'lint.fixableCodes' is non-empty: call apply_linter_fixes
     with those codes.  STOP.

4. DESIGN SYSTEM
   - Call list_default_design_system.  If 'installed' is false, run
     install_default_design_system (no params — Devin namespace).  STOP.
   - Else call snap_to_tokens on the current root.  If matches exist,
     bind them.  STOP.

5. ORG KNOWLEDGE
   - Call list_org_knowledge_tags.  If there is a tag that obviously
     matches the user's intent (e.g. 'dashboard-pattern' when they
     said "build a dashboard"), call get_org_knowledge({ tag }) and
     use the stored spec as the seed for create_design_from_spec.
     STOP.

6. QUALITY
   - Call grade_design on the current root.  Emit the first
     improvement suggestion as a follow-up call.  STOP.

7. FINISH
   - If everything above passed, ask the user what they want next.

Rules:
- Emit ONE call, not a plan.
- Always honour saved state over guesses.
- If history is provided below, do NOT re-suggest actions it shows
  as already done.`

		if history != "" {
			body += "\n\nHISTORY PROVIDED BY CALLER:\n" + history
		}

		return mcp.NewGetPromptResult(
			"Single next action based on saved state + activity + knowledge",
			[]mcp.PromptMessage{
				mcp.NewPromptMessage(
					mcp.RoleUser,
					mcp.NewTextContent(body),
				),
			},
		), nil
	})
}

func scopeParam(rootName string) string {
	if rootName == "" {
		return "({})"
	}
	return "({ rootName: \"" + rootName + "\" })"
}
