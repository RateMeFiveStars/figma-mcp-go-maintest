package prompts

import (
	"context"

	"github.com/mark3labs/mcp-go/mcp"
	"github.com/mark3labs/mcp-go/server"
)

func addComplexUIWorkflow(s *server.MCPServer) {
	s.AddPrompt(mcp.NewPrompt("complex_ui_workflow",
		mcp.WithPromptDescription("6-step SOP for producing complex, design-system-aware UIs and recovering after disconnect. Pair with design_strategy for visual rules."),
	), func(ctx context.Context, req mcp.GetPromptRequest) (*mcp.GetPromptResult, error) {
		return mcp.NewGetPromptResult(
			"6-step SOP for complex multi-screen UI generation with resume support",
			[]mcp.PromptMessage{
				mcp.NewPromptMessage(
					mcp.RoleUser,
					mcp.NewTextContent(`COMPLEX UI WORKFLOW — 6 STEPS

Use this when the user asks for a multi-screen flow, a dashboard, or a screen
that must obey a design system. Bias toward fewer, larger batch calls.

STEP 0 — RESUME CHECK (always first when re-entering a session)
- Call get_ai_state to read prior workflow plan, decisions, touched node IDs.
- Call get_activity_log({ limit: 50 }) to see the last write tool calls and
  their results. Compare 'touched' IDs against your saved plan to find what
  was completed vs what is still pending.
- Call audit_design_state({ rootName?, namespace? }) to get one consolidated
  view: saved plan, frames present in this session, unresolved lint findings,
  nodes that diverge from the spec. Use this BEFORE making any new write
  calls so you don't duplicate work.

STEP 1 — INVENTORY
- get_metadata + get_pages: understand the document.
- get_local_components: list COMPONENT and COMPONENT_SET in the file.
- get_styles + get_variable_defs: list paint/text/effect/grid styles and
  variable collections (design tokens). Note the human names — you will
  reference them by '@Name' in step 4, not by ID.
- get_fonts: list fonts already used; favour those to avoid extra loads.

STEP 2 — TOKENS
- Call list_default_design_system({ namespace: "Devin" }) first to see if
  the seed is already laid down. If not, call install_default_design_system
  to create a 'Devin/' namespace with 15+ paint styles, 9 text styles,
  3 effect styles, 3 grid styles, 7 component atoms, and a Tokens
  variable collection with Light + Dark modes. install is idempotent.
- Otherwise reuse the existing style names — never invent new tokens
  unless the user explicitly asks for them.

STEP 3 — COMPONENTS
- Look up local components by name in step 1's inventory. After
  install_default_design_system, you can reference '@Devin/Button/Primary',
  '@Devin/Card', '@Devin/Input', '@Devin/Avatar', '@Devin/Tag' directly.
- If the design needs an atom that is missing (e.g. a custom badge),
  create it ONCE via create_component, then reference it in screens via
  INSTANCE with 'component: "@Name"' plus 'componentProperties' and
  'overrides'. Do NOT recreate the same atom in every screen.

STEP 4 — SCREENS (batch)

CRITICAL RULE: every FRAME / COMPONENT that has 'children' MUST also have
a layout mode. The cardinal sin is sending {type:"FRAME", children:[...]}
without 'layout.layoutMode'. Figma treats that as free positioning and
puts every child at (0,0), so the entire screen collapses into the
top-left corner. Always include:
    layout: { layoutMode: "VERTICAL" | "HORIZONTAL", ... }
The plugin's smart-defaults will retro-fit auto-layout when you forget,
but you should set it explicitly so YOU pick the right orientation and
control padding/itemSpacing/sizing. Use layoutMode "NONE" ONLY when you
genuinely need free positioning (e.g. a marker overlay on a map).

- For each screen, call create_design_from_spec with:
    smartDefaults: true        (let the plugin backfill font/padding/colors)
    verify: true               (auto-screenshot + auto-lint after creation)
    root: { type: "FRAME", layout: { layoutMode: "VERTICAL", ... }, ... }
- Reference styles by '@Name' inside the spec ('fillStyleId',
  'textStyleId', 'strokeStyleId', etc.). Reference components by
  'component: "@Name"' plus 'componentProperties'.
- Group screens onto a SECTION when you have more than 2. One section per
  feature area keeps the page navigable.
- For ATOMIC building blocks (button, card, nav-bar, form-field, list-item,
  modal-dialog, hero-section, feature-grid), prefer create_from_template
  ({ template, props }) over hand-writing the spec — same defaults/verify
  apply, but you save tokens. Use the expanded spec inside a larger
  create_design_from_spec via 'children' when assembling whole screens.
- For COMPOSITE screens, also prefer single-call composite templates:
    dashboard-layout      — full sidebar + topbar + stats + body shell
    data-table            — sticky-header table with zebra rows
    form-stacked          — page-style form with fields + validation + CTA
    empty-state / loading-state / error-state — centered status blocks
    bottom-nav            — mobile tab bar
    onboarding-wizard     — progress dots + step + Back/Next pair
  Override only the props you care about (title, items, fields, etc.);
  unspecified props get sensible placeholder content so you can iterate.

STEP 5 — VERIFY
- For each screen result, inspect data.verification.lint.fixableCodes.
- If non-empty, call apply_linter_fixes({ nodeId: rootId, codes: <those> }).
- Re-run run_design_linter once after fixes to confirm only intentional
  warnings remain (e.g. contrast errors on illustrations are usually OK).
- Call snap_to_tokens({ nodeId: rootId }) to detect inline colors / fonts
  that already match a local paint or text style. Each finding carries
  the matching style's id+name; bind via fillStyleId / strokeStyleId /
  textStyleId so the screen reuses the design system instead of carrying
  hard-coded values. (Especially important after install_default_design_system
  — a screen that was created before tokens existed will not bind
  automatically.)
- Then call grade_design({ nodeId: rootId }) to score the screen on 5
  AESTHETIC dimensions the linter cannot see — typography hierarchy,
  color palette health, spacing rhythm, visual hierarchy / CTA strength,
  consistency. Read 'topSuggestions[]' — each entry has a concrete
  'suggestion'. Apply the top 1–3 highest-severity fixes (e.g. make the
  primary CTA visually heavier, collapse a fragmented palette, snap
  spacing to the 4/8 base scale), then re-grade. Stop iterating when the
  overall score is ≥ 85 (letter A- or better) or after 3 iterations.
- After ALL screens are graded, call audit_consistency({ rootIds: [...] })
  with every screen ID. This catches cross-screen divergences the
  per-screen passes cannot: different primary colors between Screen A
  and Screen B, mixed fonts, conflicting spacing scales, mismatched
  radii. Apply the suggested fixes (typically choosing one canonical
  value per divergence and updating the others) and re-audit until the
  divergences list is empty.
- Optionally call get_screenshot on each root to attach to the response.

ITERATION TOOLS (use AFTER step 5 if the user asks to refine the look):
- apply_style_preset({ nodeId, preset: "modern"|"minimal"|"playful"|"brutalist" })
  Re-skins a subtree in one call while preserving layout / content.  Use
  when the user says e.g. "make it more playful" or "less corporate".
- adjust_density({ nodeId, level: "compact"|"default"|"spacious" })
  Scales every padding + itemSpacing by 0.5x / 1x / 1.5x.  Use when the
  user says "feels too cramped" or "too much whitespace".
- extract_pattern({ nodeId }) — capture a hand-crafted block as a
  reusable spec object; feed back into create_design_from_spec or save
  in your set_ai_state under decisions/pattern_libraries.

STEP 6 — SAVE STATE
- Call set_ai_state with:
    goal           — the user's original ask in 1 sentence
    inventory      — short summary of step 1 (key components + tokens used)
    decisions      — any non-obvious choices (e.g. 'dark mode first')
    touched        — node IDs of frames created, keyed by screen name
    open_tasks     — anything you deferred (e.g. 'wire login → dashboard
                     prototype', 'design empty states')
    verification   — counts from step 5 (warnings remaining, errors fixed)
- This lets the NEXT session call get_ai_state in step 0 and pick up
  exactly where you left off.

RECOVERY PATTERN (use when the user says "continue", "you got disconnected",
or after an error):
  STEP 0 → identify last completed screen
  STEP 5 → re-verify that screen
  Resume STEP 4 from the next pending screen in 'open_tasks'

GENERAL RULES
- Prefer ONE create_design_from_spec call per screen over many small calls.
- Never reference styles/components by Figma colon ID if you only have the
  human name — use '@Name' and let the plugin resolve it.
- If smartDefaults backfilled something you did not intend, set the field
  explicitly in your next call; do NOT disable smartDefaults globally.
- If a lint finding is non-fixable (e.g. contrast on a photo), document the
  decision in set_ai_state.decisions; do NOT silently delete the node.
- Activity log is bounded (200 entries). For long sessions, snapshot
  important state into set_ai_state between major steps.`),
				),
			},
		), nil
	})
}
