# Complex UI / AI Self-Correction — Implementation Plan

This document tracks the multi-phase plan to make `figma-mcp-go` produce
high-quality, complex UIs declaratively while letting AI agents self-correct
when something goes wrong. Each row reflects the live status — keep it in
sync as PRs land.

## Goals

1. **Spec expressiveness** — a single `create_design_from_spec` batch can
   describe responsive grids, auto-layout sizing, advanced strokes, and text
   resize behaviour without follow-up RPCs.
2. **Design-system reuse** — refer to existing styles/components by human
   name (`@Primary/500`, `@Button/Primary`), and override component instances
   in the same batch.
3. **Feedback loop** — the linter emits structured findings; AI calls
   `apply_linter_fixes` to close common 8pt-grid / auto-layout issues
   automatically.
4. **Cheap correctness** — smart defaults, verify mode, and actionable error
   messages so weaker models don't have to brute-force fields.
5. **Resumability & observability** — every write is captured in an activity
   log; `audit_design_state` lets an agent re-orient after disconnect or
   process restart.
6. **Speed** — templates and prompt SOPs cut the token/round-trip cost of
   building common UI primitives.

## Phase status

| PR  | Scope                                                                 | Status     | Key files |
|-----|-----------------------------------------------------------------------|------------|-----------|
| PR1 | Spec expressiveness: `layoutGrids`, `layoutChild.sizing`, text resize, strokes-advanced + 4 new RPC tools | **Merged** | `internal/schema.go`, `internal/tools_write_create.go`, `internal/tools_write_modify.go`, `plugin/src/write-helpers.ts`, `plugin/src/write-create.ts`, `plugin/src/write-modify.ts` |
| PR2 | `@name` references for styles + components; INSTANCE `componentProperties` and child `overrides` | **Merged** | `plugin/src/design-refs.ts` (new), `plugin/src/write-create.ts`, `internal/schema.go`, `internal/tools_write_create.go` |
| PR3 | Linter findings with `code/severity/suggestion/fixable`; new `apply_linter_fixes` tool; WCAG large-text threshold; off-frame rule | **Merged** | `plugin/src/lint-engine.ts` (new), `plugin/src/read-document.ts`, `internal/tools_read_document.go`, `internal/schema.go` |
| PR4 | Smart defaults (Inter fallback, 16/12 padding-gap defaults, placeholder grey); verify mode (auto-screenshot + auto-lint); error message hints | **Merged** | `plugin/src/smart-defaults.ts` (new), `plugin/src/write-create.ts`, `internal/schema.go`, `internal/tools_write_create.go` |
| PR5 | `complex_ui_workflow` prompt SOP; upgraded `design_strategy`; activity log module + `get_activity_log` + `audit_design_state` tools (AI resume) | **Merged** | `plugin/src/activity-log.ts` (new), `plugin/src/write-handlers.ts`, `plugin/src/read-document.ts`, `internal/tools_read_document.go`, `internal/schema.go`, `internal/prompts/complex_ui_workflow.go` (new), `internal/prompts/design_strategy.go` |
| PR6 | Two layers: (a) code templates `create_from_template` (`button`/`card`/`nav-bar`/`form-field`/`list-item`/`modal-dialog`/`hero-section`/`feature-grid`); (b) **Figma-side design system** seed: `install_default_design_system` / `list_default_design_system` / `uninstall_default_design_system` (paint + text + effect + grid styles, base components, light/dark variable collection — namespaced under `Devin/`) | **In review** | `plugin/src/templates.ts` (new), `plugin/src/design-system.ts` (new), `plugin/src/write-create.ts`, `internal/tools_write_create.go`, `internal/schema.go`, `internal/prompts/complex_ui_workflow.go` |
| PR7 | (Optional) Measured tool-call / token deltas for a Dashboard example — before/after Phase 9 | Planned | docs only |

## PR-by-PR details

### PR1 — Spec expressiveness (merged)

- `create_design_from_spec` JSON-schema additions:
  - `layoutGrids[]` on FRAME — pattern (COLUMNS/ROWS/GRID), count,
    gutterSize, sectionSize, offset, alignment, color, opacity, visible.
  - `layoutChild` — `layoutSizingHorizontal`/`layoutSizingVertical` (HUG /
    FILL / FIXED), `layoutGrow`, `layoutAlign`, `layoutPositioning`.
  - `textAutoResize`, `textTruncation`, `maxLines`.
  - Per-side `strokeWeightTop/Right/Bottom/Left`, plus `strokeAlign`,
    `strokeCap`, `strokeJoin`, `dashPattern`.
- New MCP tools: `set_layout_grids`, `set_layout_sizing`, `set_text_resize`,
  `set_strokes_advanced`.
- Plugin helpers (`plugin/src/write-helpers.ts`): `buildLayoutGrids`,
  `applyLayoutChildProps`, `applyStrokeAdvanced`, `applyTextResize`.

### PR2 — Design-system references (merged)

- Style fields accept `@name` strings; the plugin resolves them against
  local paint/text/effect/grid styles (async API preferred, sync fallback,
  no-op when both are absent).
- INSTANCE specs accept `component: "@Name"` — looks up local components or
  component sets (defaults to the default variant; `Set/Variant=Value` picks
  a specific variant).
- INSTANCE specs accept `componentProperties` (passed to
  `instance.setProperties`) and an `overrides` tree keyed by child name or
  `name/name` path.
- Unresolved refs surface as warnings; they do not crash the batch.

### PR3 — Linter feedback loop (in review)

- `run_design_linter` returns structured findings with stable rule codes:
  `meaningless_name`, `padding_not_8pt`, `item_spacing_not_8pt`,
  `missing_autolayout`, `contrast_below_wcag_aa`, `child_off_frame`.
  Each finding carries `severity`, a short `issue`, an actionable
  `suggestion`, and a `fixable` flag.
- `apply_linter_fixes` consumes the same engine and resolves every fixable
  finding (padding / itemSpacing rounded to nearest 8, auto-layout enabled
  with inferred orientation). Filterable by `codes` or `nodeIds`.
- Linter logic lives in `plugin/src/lint-engine.ts` so it can be unit-tested
  without booting the WebSocket bridge.

### PR4 — Smart defaults + verify mode (planned)

- Spec normalisation: fall back to Inter when font is missing, default
  padding/gap to 16/12 on auto-layout, fill missing colors with the project
  placeholder grey, default text size by node role.
- `verify` parameter on `create_design_from_spec` triggers an automatic
  `get_screenshot` + `run_design_linter` after the batch and folds both
  into the response.
- Validation errors include actionable hints (e.g. *"itemSpacing missing —
  default to 8px or set layoutMode=NONE"*).

### PR5 — Workflow prompts + activity log (planned)

- New prompt `complex_ui_workflow` — 6-step SOP: inventory → tokens →
  components → screens → verify → save.
- Upgraded `design_strategy` enforcing `@name` references and inline
  patterns.
- **Activity log:** every write tool pushes
  `{ts, tool, params, ok, nodeIds, diff?}` into a ring buffer (≤ 200
  entries) backed by Figma shared plugin data. New tool
  `get_activity_log({since?, tool?, limit?})` lets the AI replay recent
  changes.
- New tool `audit_design_state` collates: saved AI state, frames created
  this session, unresolved lint findings, and nodes that diverge from the
  spec. Closes the "AI disconnected → can it pick up where it left off?"
  gap.

### PR6 — Code templates + default design system bootstrap (merged-pending-review)

**Lop 1 (code templates).** `plugin/src/templates.ts` exposes
`expandTemplate(name, props)` for 8 building blocks: `button`, `card`,
`nav-bar`, `form-field`, `list-item`, `modal-dialog`, `hero-section`,
`feature-grid`. Every container uses auto-layout, every TEXT child sets
Inter so smart-defaults stays predictable, and every spec is shaped
identically to what `create_design_from_spec` expects — the new
`create_from_template` MCP tool simply forwards the expanded tree to the
existing pipeline so verify mode, @Name refs, and lint all keep working.

**Lop 2 (design system seed).** `plugin/src/design-system.ts` adds three
MCP tools:

- `install_default_design_system({ namespace? = "Devin" })` seeds the
  current file with paint styles (Primary/Surface/Text/Border/Status),
  text styles (Display/Heading/Body/Caption/Code), effect styles
  (Shadow/Card, Shadow/Modal, Glow/Focus), grid styles (12 col, 4 col,
  8pt), 7 component atoms (Button × 3, Input, Card, Avatar, Tag), and a
  `Tokens` variable collection with Light + Dark modes. Idempotent.
- `list_default_design_system({ namespace? })` returns everything in
  the file whose name starts with the namespace prefix. Use this
  before install to detect an existing seed.
- `uninstall_default_design_system({ namespace? })` removes only items
  inside the prefix, never user-authored styles outside it.

**Schema + tests.** `internal/schema.go` validates the 4 new tools
(template whitelist, namespace must not contain `/`). Go tests:
`TestValidateRPC_CreateFromTemplate`,
`TestValidateRPC_DefaultDesignSystem`. Plugin tests: 11 cases in
`templates.test.ts`, 7 cases in `design-system.test.ts`. Total
plugin suite: 320 passing. Tool count: 88 -> 92.

### PR7 — Credit/tool-call deltas (planned, optional)

- `create_from_template({template, props, parentId?})` expands canonical
  templates: button, card, nav-bar, form-field, list-item, modal-dialog,
  hero-section, feature-grid. Each template is itself a design-spec tree
  so it benefits from PR1–PR4.
- Document measured deltas (tool-call count, output tokens) for a
  representative Dashboard task before / after the phase.

## Testing baseline

- Go: `go test ./...` — all packages pass after each PR.
- Plugin: `npx vitest run --config vitest.config.ts` — 280 passing after
  PR3, up from 238 baseline pre-Phase 9.
- Tool-count assertion in `internal/tools_schema_test.go` and the tool
  catalog in `glama.json` are bumped in each PR that adds tools.
