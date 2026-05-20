# Trang Thai Du An `figma-mcp-go`

Tai lieu nay ghi lai trang thai hien tai cua du an va se duoc cap nhat tiep khi co thay doi lon. Khi sua kien truc, them tool, doi cach build, hoac fix loi quan trong, hay ghi them vao muc `Update Log`.

## Tong Quan

`figma-mcp-go` la mot MCP server ma nguon mo cho Figma. Du an tranh viec goi Figma REST API truc tiep bang cach dung mot Figma plugin local ket noi WebSocket toi MCP server Go. Luong chay chinh la:

`AI tool / MCP client -> Go MCP server -> WebSocket bridge -> Figma plugin -> Figma file dang mo`

Cach nay giup tranh quota cua Figma REST API, dac biet huu ich voi Figma Starter plan. Doi lai, nguoi dung phai mo Figma Desktop va chay plugin trong file can doc/ghi.

## Kien Truc Hien Tai

- Go MCP server nam o `cmd/figma-mcp-go` va `internal`.
- Entry point la `cmd/figma-mcp-go/main.go`, mac dinh bind `127.0.0.1:1994`.
- `internal/bridge.go` quan ly WebSocket voi Figma plugin va map request/response bang `requestId`.
- `internal/leader.go` expose `/ws`, `/ping`, `/rpc`; `internal/follower.go` proxy request toi leader neu co nhieu process cung chay.
- `internal/tools_*.go` dang ky cac MCP tools doc/ghi Figma.
- Figma plugin nam o `plugin/src`, voi core dispatch trong `plugin/src/main.ts`.
- Plugin UI nam o `plugin/src/ui/App.svelte`, mac dinh ket noi `ws://127.0.0.1:1994/ws`.
- npm wrapper nam o `npm/bin/run.js`, chon binary theo OS/architecture khi chay package npm.

## Nang Luc Hien Co

Du an hien dang ky 81 MCP tools, gom cac nhom chinh:

- Read document va selection: `get_document`, `get_metadata`, `get_ai_state`, `get_pages`, `get_selection`, `get_node`, `get_nodes_info`, `get_design_context`, `search_nodes`, `scan_text_nodes`, `scan_nodes_by_types`, `get_viewport`, `get_fonts`, `run_design_linter`.
- Read styles, variables, components va prototype: `get_styles`, `find_closest_style`, `get_variable_defs`, `get_local_components`, `get_annotations`, `get_reactions`.
- Export: `get_screenshot`, `save_screenshots`, `export_frames_to_pdf`, `export_tokens`.
- Write create: `create_design_from_spec`, `create_frame`, `create_rectangle`, `create_ellipse`, `create_text`, `import_image`, `import_svg`, `create_component`, `create_section`.
- Write modify: `set_text`, `set_ai_state`, `set_fills`, `set_strokes`, `set_text_properties`, `move_nodes`, `resize_nodes`, `rename_node`, `clone_node`, `wrap_in_auto_layout`, `set_auto_layout`, `delete_nodes`, `set_visible`, `lock_nodes`, `unlock_nodes`, `rotate_nodes`, `reorder_nodes`, `set_blend_mode`, `set_constraints`, `reparent_nodes`, `batch_rename_nodes`, `find_replace_text`, `set_effects`.
- Styles, variables, components, prototype va page management: `create_paint_style`, `create_text_style`, `create_effect_style`, `create_grid_style`, `update_paint_style`, `apply_style_to_node`, `delete_style`, `create_variable_collection`, `add_variable_mode`, `create_variable`, `set_variable_value`, `bind_variable_to_node`, `delete_variable`, `group_nodes`, `ungroup_nodes`, `swap_component`, `detach_instance`, `set_reactions`, `remove_reactions`, `navigate_to_page`, `add_page`, `delete_page`, `rename_page`.

## Trang Thai Kiem Tra Gan Nhat

Kiem tra thuc hien tren Windows tai `D:\Coding\figma-mcp-go-main`:

- `go test ./...` pass.
- `go build -o bin\figma-mcp-go.exe .\cmd\figma-mcp-go` pass.
- `npm install --no-package-lock` trong `plugin` pass va khong tao `package-lock.json`.
- `npm test` trong `plugin` pass voi Vitest: 10 test files, 238 tests.
- `npm run build` trong `plugin` pass, tao `plugin/dist/code.js` va `plugin/dist/index.html`.
- Plugin test khong con phu thuoc Bun; `bun --version` van co the fail tren may nay nhung khong anh huong workflow npm.
- Lenh `make build-ts-npm` chua chay duoc tren may nay vi chua co `make`; dung truc tiep `npm run build` trong `plugin` da kiem chung thanh cong.
- Thu muc hien tai khong co `.git`, co ve la source tai/giai nen thay vi git clone day du.

## Diem Manh

- Tranh Figma REST API quota bang plugin bridge local.
- Co day du nhom read/write tool co ban de thao tac Figma.
- Co co che leader/follower de nhieu MCP process dung chung mot bridge.
- Co test Go va test plugin cho nhieu handler quan trong.
- Kien truc tach ro Go server, bridge, plugin core va plugin UI.

## Diem Yeu Va Han Che

- `create_design_from_spec` da giam so luong tool calls khi tao UI phuc tap, nhung DSL van nen duoc mo rong dan theo nhu cau thuc te.
- Cac write handler cu van `figma.commitUndo()` rieng; batch workflow moi da gom mot tree vao mot undo step.
- `plugin/dist` bi ignore va can build truoc khi import plugin tu manifest.
- Security can can than neu bind server ra ngoai `127.0.0.1`, vi README/code canh bao khong co authentication.

## Rui Ro Ky Thuat

- Batch request lon co the vuot timeout hien tai neu khong tang timeout va progress update.
- JSON schema long sau can khai bao bang raw schema hoac typed schema can than de MCP clients validate dung.
- Figma Plugin API co nhieu quy tac ve font loading, auto-layout sizing, append order va variable binding; batch builder can xu ly dung thu tu.
- Neu them tool moi, can cap nhat test dem tong so tools dang ky.
- Neu output file export cho phep absolute path, can dam bao khong ghi ra ngoai working directory.

## Update Log

### 2026-05-19

- Tao tai lieu `PROJECT_STATE.md` de ghi lai trang thai hien tai cua du an.
- Ghi nhan kien truc hien tai: Go MCP server, WebSocket bridge, Figma plugin va npm wrapper.
- Ghi nhan ket qua kiem tra gan nhat: Go test fail 1 test Windows path, Bun chua duoc cai, plugin dist chua ton tai.
- Fix `TestResolveOutputPath_AbsoluteOutsideDir_Blocked` de dung absolute path sinh tu `t.TempDir()` thay vi hardcode `/etc/passwd`, giup `go test ./...` pass tren Windows.
- Them target `make build-ts-npm` va tai lieu build plugin bang `npm install --no-package-lock` + `npm run build` cho moi truong khong co Bun.
- Build plugin bang npm thanh cong, tao `plugin/dist/code.js` va `plugin/dist/index.html`.
- Cap nhat `glama.json` tu 58 len 73 tools va bo sung cac tool con thieu trong metadata; sau do cap nhat len 74 tools khi them `create_design_from_spec`.
- Chuyen plugin tests tu `bun:test` sang Vitest, them `plugin/vitest.config.ts`, va cap nhat Makefile de `test-ts`/`coverage-ts` chay qua npm.
- Them font resolver/cache tai `plugin/src/fonts.ts` de xu ly fallback `SemiBold`/`Semi Bold`, `ExtraBold`/`Extra Bold`, va fallback ve `Inter Regular`/font kha dung.
- Them `create_design_from_spec` o Go MCP schema + plugin builder de tao ca tree FRAME/RECTANGLE/ELLIPSE/TEXT/IMAGE/INSTANCE/SECTION trong mot request, co `refMap`, warnings, selection/scroll va preview PNG tuy chon.
- Them `VERSION` va `scripts/sync-version.js` lam nguon version chinh, dong bo `server.json`, `npm/package.json`, va release workflow.
- **Phase 6 — UI Quality Improvements (2026-05-19):**
  - Them tool moi `set_text_properties` (#75) de thay doi typography tren TEXT node da ton tai (font, size, alignment, line height, letter spacing, decoration, text case).
  - Mo rong `create_text` va `create_design_from_spec` TEXT node voi cac thuoc tinh typography: `textAlignHorizontal`, `lineHeightValue/Unit`, `letterSpacingValue/Unit`, `textDecoration`, `textCase`.
  - Ho tro gradient fills (GRADIENT_LINEAR, GRADIENT_RADIAL) trong `set_fills` va `create_design_from_spec` (qua `gradient` object).
  - Nang cap `design_strategy` prompt voi 8pt grid, typography scale, color palette, gradient usage, va auto-layout best practices.
  - Cap nhat tests, schema validation, glama.json, va README (74→75 tools).
- **Phase 7 — Advanced AI Integration (2026-05-19):**
  - Them tool `import_svg` va ho tro node type `LINE` giup AI chen icon/vector va duong ke vao thiet ke.
  - Them tool `wrap_in_auto_layout` giup AI de dang boc cac node vao frame (mophong thao tac Shift+A).
  - Them tool `run_design_linter` giup AI tu audit Figma file (loi contrast, 8pt spacing, ten vo nghia, thieu auto-layout).
  - Them tool `find_closest_style` de map ma mau hex truc tiep ve Paint Style ID (Design System strict mapping).
  - Ho tro lien ket truc tiep style IDs (`fillStyleId`, `strokeStyleId`, `textStyleId`) trong `create_design_from_spec`.
  - Cap nhat tests, schema validation, glama.json, va README (75→79 tools).
- **Phase 8 — AI Workflow & State Management (2026-05-19):**
  - Them tool `get_ai_state` de doc state workflow duoc luu trong Figma file bang shared plugin data.
  - Them tool `set_ai_state` de luu markdown/text/JSON state gom goal, inventory, decisions, open tasks, touched node IDs va verification.
  - Them helper plugin `ai-state.ts`, validation Go cho format `markdown|json|text`, va tests Vitest cho luong doc/ghi state.
  - Them prompt `advanced_workflow_strategy` de chuan hoa workflow resume context, inventory, diffing, batch create va verification.
  - Dong bo `tools_schema_test.go`, `server.json`, `glama.json`, `README.md`, va tai lieu Phase 8 (79→81 tools).
- **Phase 9 — Complex UI / AI Self-Correction (PR1 & PR2 merged, PR3 in flight):**
  - **PR1 — Spec expressiveness (merged):** `create_design_from_spec` now accepts
    declarative `layoutGrids` (COLUMNS/ROWS/GRID with gutter/sectionSize/offset/
    color), `layoutChild.layoutSizingHorizontal/Vertical = HUG|FILL|FIXED`,
    `textAutoResize` (NONE/WIDTH/HEIGHT/WIDTH_AND_HEIGHT/TRUNCATE) with
    `textTruncation` + `maxLines`, per-side `strokeWeightTop/Right/Bottom/Left`,
    and stroke meta (`strokeAlign`, `strokeCap`, `strokeJoin`, `dashPattern`).
    Four new modify tools surface the same controls outside the batch
    (`set_layout_grids`, `set_layout_sizing`, `set_text_resize`,
    `set_strokes_advanced`). Tool count: 81 → 85.
  - **PR2 — @name references + INSTANCE overrides (merged):** style fields
    (`fillStyleId`, `strokeStyleId`, `textStyleId`, `effectStyleId`,
    `gridStyleId`) and INSTANCE `component` field accept `@Name` strings (e.g.
    `@Primary/500`, `@Button/Primary`, `@Button/Variant=Secondary`). New
    `plugin/src/design-refs.ts` owns the resolver (case-insensitive, async/sync
    Figma API fallback). INSTANCE spec also accepts `componentProperties`
    (batch `instance.setProperties`) and `overrides` keyed by child name or
    `name/name` path (text/fills/strokes/visibility/opacity/layoutChild + nested
    children). Unknown refs are emitted as warnings instead of crashing the
    batch.
  - **PR3 — Linter feedback loop (in flight):** `run_design_linter` now returns
    structured `findings[{nodeId, name, type, code, severity, issue,
    suggestion, fixable, details}]` plus a `summary{total, bySeverity,
    fixableCodes}`. WCAG checks split large vs normal text thresholds (3.0 vs
    4.5), and a new `child_off_frame` rule flags overflowing children when the
    parent isn't auto-layout. Existing `warnings` field is preserved for legacy
    callers. New tool `apply_linter_fixes(nodeId, codes?, nodeIds?)` re-runs
    the linter and auto-fixes every finding whose `fixable=true` (padding /
    itemSpacing rounded to nearest 8pt, missing auto-layout enabled with
    inferred VERTICAL/HORIZONTAL orientation). Plugin lint logic moved from
    `read-document.ts` into a dedicated `plugin/src/lint-engine.ts` so it can
    be unit-tested in isolation. Tool count: 85 → 86.
  - Vitest plugin suite: 280 passing (12 new lint-engine cases + 12 design-refs
    cases + 15 write-helpers cases on top of 238 baseline + 3 INSTANCE-override
    cases).
  - Go test suite: all packages green; tool-count constant in
    `tools_schema_test.go` and `glama.json` synced.
  - **Pending:** PR4 (smart defaults: Inter fallback, 8pt padding defaults,
    grey placeholder; verify mode auto-screenshot + auto-lint after
    `create_design_from_spec`; error-message hints). PR5 (`complex_ui_workflow`
    prompt SOP, upgraded `design_strategy`, activity log module +
    `audit_design_state` tool for AI resume). PR6 (optional templates: button,
    card, nav-bar, form-field, list-item, modal-dialog, hero-section,
    feature-grid).

### PR4 — Smart defaults + verify mode + error hints (2026-05-19)

- New plugin module `plugin/src/smart-defaults.ts` mutates a sparse spec
  tree in-place before creation:
  - TEXT nodes with `text` but no `fontFamily`/`fontSize`/`fill*` get
    Inter / 14px / `#111827`.
  - FRAME/RECTANGLE/ELLIPSE/SECTION with no fill get a placeholder
    (`#FFFFFF` for container frames, `#E5E7EB` for shapes).
  - Auto-layout frames with no padding get `paddingTop/Right/Bottom/Left
    = 16`; with multiple children and no `itemSpacing` get `itemSpacing
    = 12`.
  - User-supplied values are never overwritten. The list of applied
    defaults comes back on the response as `defaultsApplied[]` so the
    caller can audit what changed.
  - Opt-out via `smartDefaults: false`; override individual values via
    `smartDefaultsOptions: { fontFamily, fillColor, textColor, padding,
    itemSpacing, fontSize }`.
- `create_design_from_spec` now supports `verify: true`. When set, the
  response includes `verification.screenshot` (PNG base64) and
  `verification.lint` (`{total, bySeverity, fixableCodes, findings}`)
  derived from the new lint engine. Lets a model close the create →
  inspect → fix loop in a single RPC + `apply_linter_fixes` call.
- Validation now type-checks `smartDefaults`, `smartDefaultsOptions`,
  and `verify`; error messages include actionable `— hint: …` text.
- Tests: 8 new Vitest cases for `smart-defaults.ts`, 3 new cases in
  `write-create.test.ts` (smart defaults applied / opted out / verify
  mode), 1 new Go test (`TestValidateRPC_CreateDesignFromSpec_NewOptions`).
  Plugin suite: 291 passing (was 280). Tool count unchanged at 86 —
  no new tools; only new fields on `create_design_from_spec`.

### PR5 — Activity log + resume tools + workflow prompts (2026-05-19)

- New plugin module `plugin/src/activity-log.ts` — ring buffer (capacity
  200) of every write tool invocation routed through
  `handleWriteRequest`. Each entry captures `{ts, tool, nodeIds, ok,
  durationMs, summary, params, error}`. Heavy blobs (`imageData`,
  `imageBytes`, `bytes`, `base64`, `svg`, `content`) are redacted and
  long strings are truncated so the log stays compact.
- Two new MCP tools on top of the log:
  - `get_activity_log({ tool?, since?, limit? })` — filters the buffer
    so the agent can pull just what changed since a checkpoint or just
    the last N entries from a specific tool.
  - `audit_design_state({ nodeId?, rootName? })` — synthesises a
    single "where am I?" report: saved `ai_state` metadata + recursive
    frame inventory + pending lint findings + recent activity log +
    list of IDs mentioned in saved state that no longer exist. Pair
    with `get_ai_state` after a disconnect to resume cleanly.
- New prompt `complex_ui_workflow` — 6-step SOP (resume check →
  inventory → tokens → components → screens → verify → save) plus an
  explicit recovery pattern for "continue" / disconnect cases.
- Upgraded `design_strategy` with sections 12 and 13 that point models
  at `@Name` references and the PR4 verify/smartDefaults workflow.
- Schema validation added for both new tools. Tool count: 86 → 88;
  prompt count grew by 1.
- Tests: 9 new Vitest cases in `activity-log.test.ts`; 2 new Go test
  groups (`TestValidateRPC_GetActivityLog`,
  `TestValidateRPC_AuditDesignState`). Existing
  `TestToolSchemas_AllToolsRegistered` updated to 88.

### PR6 — Code templates + default design system bootstrap (2026-05-19)

- New plugin module `plugin/src/templates.ts` — pure functions that
  expand `{ template, props }` into a `create_design_from_spec` tree
  for 8 common UI atoms / sections: `button`, `card`, `nav-bar`,
  `form-field`, `list-item`, `modal-dialog`, `hero-section`,
  `feature-grid`. Every TEXT child uses Inter so smart-defaults +
  fallback stays consistent, and every container uses auto-layout so
  the linter is happy out of the box.
- New plugin module `plugin/src/design-system.ts` — Lop 2 bootstrap.
  `installDefaultDesignSystem({ namespace? = "Devin" })` seeds:
  15 paint styles (Primary, Surface, Text, Border, Status),
  9 text styles (Display/Heading/Body/Caption/Code),
  3 effect styles (Card / Modal shadow, Focus glow),
  3 grid styles (12 col web, 4 col mobile, 8pt baseline),
  7 component atoms (Button Primary/Secondary/Ghost, Input, Card,
  Avatar, Tag), and a `Tokens` variable collection with Light + Dark
  modes (6 color variables). Re-running returns existing IDs instead
  of duplicating — fully idempotent. List + uninstall helpers operate
  strictly on the namespace prefix so user-authored items are safe.
- Four new MCP tools:
  - `create_from_template({ template, props, parentId?, mode?, verify?,
    smartDefaults?, ... })` — internally forwards to
    `create_design_from_spec` so verify/lint/@Name resolution all
    keep working unchanged.
  - `install_default_design_system({ namespace? })`
  - `list_default_design_system({ namespace? })`
  - `uninstall_default_design_system({ namespace? })`
- Schema validation in `internal/schema.go` covers all four tools
  (whitelist of template names; namespace must not contain `/`).
- `complex_ui_workflow` prompt now points STEP 2 at
  `install_default_design_system` and STEP 4 at `create_from_template`
  for token-cheap atom creation.
- Tool count: 88 -> 92. `TestToolSchemas_AllToolsRegistered`
  bumped to 92. New Go test groups: `TestValidateRPC_CreateFromTemplate`,
  `TestValidateRPC_DefaultDesignSystem`.
- Plugin tests: 11 new template cases + 7 new design-system cases =
  18 new Vitest tests. Full suite: 320 passed.

### PR7 — Composite templates (2026-05-19)

- Extended `plugin/src/templates.ts` from 8 atomic to 16 templates total
  by adding 8 COMPOSITE entries that expand to multi-frame screens in
  one `create_from_template` call:
  - `dashboard-layout` — sidebar + topbar (search + CTA) + stats row +
    placeholder body
  - `data-table` — header row + N body rows with zebra striping
  - `form-stacked` — page-style form: title + fields (label + input +
    helper/error) + submit button
  - `empty-state` / `loading-state` / `error-state` — centered status
    blocks with glyph + title + body + optional CTA; error-state uses
    red accent border
  - `bottom-nav` — mobile tab bar; active tab swaps to accent color
  - `onboarding-wizard` — progress dots + step title + body + Back/Next
    pair; "Next" auto-renames to "Finish" on the last step
- Schema validation: whitelist in `internal/schema.go` now accepts
  16 template names; unknown names get a list of all 16 in the error.
- `create_from_template` tool description updated to enumerate both
  atomic and composite templates so the AI sees the new options.
- `complex_ui_workflow` STEP 4 now points models at composite templates
  for whole-screen scaffolding (dashboard, data-table, form-stacked,
  etc.) before falling back to hand-written specs.
- Tool count unchanged at 92 — composite templates reuse the existing
  `create_from_template` dispatch.
- Tests: 13 new Vitest cases in `templates.test.ts` (active-item
  styling, negative-delta colors, zebra alternation, validation error
  rendering, CTA presence, progress-dot count, last-step Finish swap,
  etc.); 8 new schema sub-tests in `TestValidateRPC_CreateFromTemplate`.
  Full suite: 333 passed.

### PR8 — Design grader (rule-based UI quality scoring, 2026-05-19)

- New tool `grade_design({ nodeId, focus?, topK? })` scores a UI subtree
  on 5 dimensions the linter cannot see:
    typography  — hierarchy ladder, font-family discipline, heading
                  presence, size ratio sanity
    color       — palette breadth, near-duplicate fills, accent
                  presence (vibrant vs all-grayscale)
    spacing     — share of values off the 4/8 base scale, diversity of
                  distinct paddings/gaps
    hierarchy   — primary CTA discriminability (multiple buttons with
                  identical visual weight, too many filled CTAs)
    consistency — distinct corner-radius and stroke-weight counts
  Returns 0–100 per dimension, overall score, letter grade (A+..F), and
  a `topSuggestions[]` array (configurable `topK`, default 5) sorted by
  severity. Each finding has a stable `code`, a concrete `suggestion`,
  and a `details` object the AI can reason over.
- `focus` param lets the AI grade a single dimension in isolation when
  iterating on a specific axis (e.g. `focus: "color"` after collapsing a
  palette).
- Entirely deterministic, no vision API needed — cheap to call in a
  feedback loop. Plugin runs grader on the live Figma node tree via
  same dispatch pattern as `run_design_linter`.
- `complex_ui_workflow` STEP 5 now mandates `grade_design` after lint
  passes, with a fix-and-re-grade loop that stops at score ≥ 85 or 3
  iterations.
- Tool count: 92 -> 93. `TestToolSchemas_AllToolsRegistered` bumped to
  93. New `TestValidateRPC_GradeDesign` with 11 sub-tests (missing /
  invalid nodeId, focus enum + non-string, topK range + non-number).
- Plugin tests: 19 new Vitest cases in `design-grader.test.ts`
  (typography ladder, palette breadth, accent detection, near-duplicate
  fills, spacing off-scale, hierarchy equal-CTAs, too-many filled CTAs,
  consistency radii/strokes, severity sorting, focus filter). Full
  suite: 333 -> 352 passed.

### PR9 — Token-snap linter + cross-screen audit (2026-05-19)

- New tool `snap_to_tokens({ nodeId })` walks a subtree and flags every
  hard-coded SOLID fill, SOLID stroke, and TEXT font spec that ALREADY
  matches a local paint or text style — i.e. the AI created an inline
  value that happens to equal an existing design-system token.  Returns
  findings with `code` (`fill-matches-token`, `stroke-matches-token`,
  `text-matches-token`), `severity: "warning"`, the matching style's
  `id`+`name`, and a `suggestion` telling the AI to bind via
  `fillStyleId` / `strokeStyleId` / `textStyleId` instead.  Especially
  important after `install_default_design_system` — screens that were
  created before the tokens existed will not bind automatically.
- New tool `audit_consistency({ rootIds: [...] })` performs a
  cross-screen consistency audit on N root frames.  Computes per-screen
  summaries (`fontFamilies`, `uniqueFills`, `spacingValues`,
  `cornerRadii`) and aggregate union, then flags 4 divergence codes:
    fonts-diverge            — screens use different font families
    primary-fills-diverge    — accent / primary colors have no overlap
    spacing-scales-diverge   — combined unique spacing values > 10
    radii-diverge            — combined unique radii > 5
  Each divergence carries a `perRoot` map and a concrete `suggestion`
  (typically "pick one canonical value and update the others").
- Both tools are pure functions over the spec tree — deterministic,
  cheap, fully unit-testable. `snapToTokens` accepts an in-memory style
  index built from `figma.getLocalPaintStyles()` /
  `getLocalTextStyles()`, so tests can pass synthetic indices.
- `complex_ui_workflow` STEP 5 now calls `snap_to_tokens` after lint
  + apply_linter_fixes and before grade_design, and adds a final
  `audit_consistency` pass over all screens with a fix-and-re-audit
  loop until the divergences list is empty.
- Tool count: 93 -> 95. `TestToolSchemas_AllToolsRegistered` bumped to
  95.  New `TestValidateRPC_SnapToTokens` (4 sub-tests) and
  `TestValidateRPC_AuditConsistency` (6 sub-tests) covering missing /
  invalid / mixed-valid+invalid rootIds.
- Plugin tests: 20 new Vitest cases in `token-snap.test.ts`
  (buildStyleIndex with empty / throwing / stub figma API; fill +
  stroke + text snap with positive / negative / bound-style /
  cross-family cases; auditConsistency with single screen, fonts
  diverge / match, primary-fills diverge / overlap, spacing-scales
  diverge, radii diverge, aggregate union). Full suite: 352 -> 372
  passed.

### PR10 — Iteration tools: style presets, density, pattern extract (2026-05-19)

- Three new tools that let the AI refine a design without rebuilding it:
    apply_style_preset({ nodeId, preset })   — re-skin in one call
    adjust_density({ nodeId, level })        — scale paddings + gaps
    extract_pattern({ nodeId })              — capture reusable spec
- `apply_style_preset` accepts 4 visual presets:
    "modern"    — soft 12px radius, light 1px gray stroke, subtle drop
                  shadow (rgba(0,0,0,0.06), y=2, blur=8)
    "minimal"   — 0px radius, no shadow, 1.25x spacing multiplier,
                  text rebiased to Regular
    "playful"   — 20px radius, 2px amber stroke, bouncy orange shadow,
                  text rebiased to Bold
    "brutalist" — 0px radius, hard 3px black stroke, no shadow, bold
                  text, slightly compressed spacing (0.9x)
  Structure / layout / content / children are preserved — only cosmetic
  fields mutate (cornerRadius, strokes/strokeWeight, effects, padding
  scaling, font style bias on TEXT).
- `adjust_density` scales every numeric padding + itemSpacing +
  counterAxisSpacing > 0 across the subtree by 0.5x / 1x / 1.5x.
  Zeros and `default` level are no-ops so undo is cheap.
- `extract_pattern` walks a subtree and returns a deep-cloned spec JSON
  tree the caller can feed back into `create_design_from_spec` or save
  into `set_ai_state.decisions` / org knowledge.  Captures fills /
  strokes / effects / sizing / paddings / cornerRadius / strokeWeight,
  plus characters + fontSize + fontName for TEXT nodes.
- `complex_ui_workflow` adds an ITERATION TOOLS section after STEP 5
  pointing the AI at these tools for user-driven refinement
  ("more playful", "less cramped", "extract this card pattern").
- Tool count: 95 -> 98. `TestToolSchemas_AllToolsRegistered` bumped
  to 98. New `TestValidateRPC_ApplyStylePreset` (9 sub-tests),
  `TestValidateRPC_AdjustDensity` (8 sub-tests), and
  `TestValidateRPC_ExtractPattern` (4 sub-tests).
- Plugin tests: 23 new Vitest cases in `iteration-tools.test.ts`
  (all 4 presets, density compact/default/spacious, child-walking,
  zero-preservation, pattern extraction with deep clone + TEXT
  capture + empty-array omission, constant exports). Full suite:
  372 -> 395 passed.

### PR11 — Responsive multi-breakpoint (2026-05-19)

- New tool `create_responsive_screens({ spec, breakpoints?, parentId?,
  ...createOpts })` produces N copies of one design spec — one per
  breakpoint — pre-sized with the canonical width / height / column
  grid for that viewport, all in a single tool call.
- Breakpoint descriptors (`plugin/src/responsive.ts`):
    mobile  — 375 x 812,  4-col grid, 16px margin, 16px gutter
    tablet  — 768 x 1024, 8-col grid, 32px margin, 16px gutter
    desktop — 1440 x 900, 12-col grid, 64px margin, 24px gutter
- Base spec may include a `responsive` key with per-breakpoint overrides
  (e.g. `responsive: { mobile: {paddingLeft: 16}, desktop: {paddingLeft:
  64} }`). Plain-object overrides are recursively merged; arrays are
  REPLACED so callers can swap children lists per breakpoint without
  fighting the merger.
- Each produced screen is renamed `<Base> · <Mobile|Tablet|Desktop>`
  so the Figma layers panel groups them cleanly. The plugin reuses the
  full `create_design_from_spec` pipeline per breakpoint, so smart
  defaults, @Name refs, verify mode, and per-screen lint all keep
  working without duplication.
- Tool count: 98 -> 99. `TestToolSchemas_AllToolsRegistered` bumped to
  99. New `TestValidateRPC_CreateResponsiveScreens` (10 sub-tests).
- Plugin tests: 16 new Vitest cases in `responsive.test.ts` (default
  breakpoint set, label suffix, width/height/grid backfill,
  preserve-explicit, scalar + plain-object + array overrides, no
  responsive-key leak, no input mutation, error paths). Full suite:
  395 -> 411 passed.

### PR12 — Plugin UI inspector panel (2026-05-19)

- Plugin UI (`plugin/src/ui/App.svelte`) refactored from single
  status pane into a 4-tab inspector:
    Status — file/page/selection (existing behaviour)
    Activity — recent write-tool calls via `get_activity_log`
    Lint — `run_design_linter` on selection (or page) +
      one-click `apply_linter_fixes` for fixable codes
    DS — `list_default_design_system` summary +
      `install_default_design_system` (idempotent)
- New `ui-local-request` / `ui-local-response` channel in `main.ts`
  lets the Svelte UI invoke local plugin tools without round-tripping
  over WebSocket.  Local requestIds use the `inspector-` prefix so
  the UI's existing relay logic does not forward them back to the
  server, and responses come back tagged `ui-local-response` for
  unambiguous routing.
- Plugin window resized 320x230 -> 360x480 to fit the new panels.
  Status payload now also carries `selectedNodeIds` so the Lint tab
  can scope a run to the user's current selection.
- New pure helper module `plugin/src/ui-helpers.ts` (formatters
  testable without a Svelte runtime): `formatTimestamp`,
  `formatActivityEntry`, `groupFindingsBySeverity`, `summariseDS`,
  `newRequestId`.
- Plugin tests: 17 new Vitest cases in `ui-helpers.test.ts`
  (relative-time formatting at all scales, activity entry shape +
  ok/fail variants + plural/single node + zero-duration omission,
  severity bucketing with unknowns -> info, DS kind tally with
  empty + 'unknown' fallback, request-ID uniqueness + prefix).
  Full suite: 411 -> 428 passed.
- Tool count unchanged (99) — the panel calls existing tools.

### PR13 — Brand import: derive a full system from one hex (2026-05-19)

- New tool `import_brand({ primary, namespace?, secondary?, accent?,
  fontFamily?, fontFamilyMono?, neutralHue? })` lets a caller hand
  the plugin a single brand primary hex and walks away with a full
  brand-aware design system in the file.
- Pure derivation in `plugin/src/brand-import.ts`:
    parseHex / rgbToHex / rgbToHsl / hslToRgb / hexToHsl / hslToHex
    deriveColorScale(primary) -> 10-stop ramp (50..900) preserving
      the user's exact hex at 500, ramping lightness around it
    relativeLuminance + onColor -> picks #FFFFFF or #000000 for
      guaranteed AA contrast against the primary
    buildBrandPaintSeeds(spec) -> primary 10-stop + optional
      secondary 5-stop + optional accent 3-stop + neutral 10-stop
      (hue-tinted with primary) + OnPrimary text color
    buildBrandTextSeeds(spec) -> Display Large/Medium, Heading H1-H4,
      Body Regular/Bold, Caption, Code/Mono — sans defaults to Inter,
      mono to JetBrains Mono, fully overridable
- Figma-side seeder reuses the existing makeSolidPaint + font fallback
  helpers, is idempotent (re-running returns existing IDs), and
  emits text-style warnings instead of aborting if a particular
  font weight can't be loaded.
- Tool count: 99 -> 100. New `TestValidateRPC_ImportBrand` (13
  sub-tests) covers primary required, hex format with/without #,
  invalid hex, optional ramps, namespace slash rejection, hue range,
  font-family type checks.
- New regex helper `isValidHexColor` in `schema.go` (re-usable for
  future tools that take colors).
- Plugin tests: 25 new Vitest cases in `brand-import.test.ts`
  (parseHex variants + errors, RGB/HSL roundtrip on real brand
  colors + greyscale + clamping, scale stop set + 500 preservation
  + uppercase normalisation + monotonic lightness + stable hue +
  greyscale primary, luminance bounds, on-color picks per primary,
  paint seed presence/secondary 5-stop/accent 3-stop + on-primary
  contrast, text seed count/defaults/custom fonts/monotonic sizing).
  Full suite: 428 -> 453 passed.

### PR14 — audit_a11y (WCAG 2.2 AA/AAA) (2026-05-19)

- New tool `audit_a11y({ nodeId?, level? })` walks a Figma subtree
  (defaults to the current page) and emits structured WCAG findings:
    A11Y_CONTRAST_TEXT — text vs nearest visible ancestor background,
      AA 4.5:1 / 3.0:1 large or AAA 7.0:1 / 4.5:1 large
    A11Y_TEXT_TOO_SMALL — body text under 12pt
    A11Y_TOUCH_TARGET_SMALL — interactively-named nodes (Button,
      Link, Input, Tab, Toggle, ...) under WCAG 2.2 SC 2.5.8 24x24
      (or 44x44 at AAA)
    A11Y_HEADING_SKIP — text styles named Heading/H{1..6} that
      jump levels (e.g. H1 then H3)
    A11Y_IMAGE_NO_NAME — image fills with blank or generic names
- Pure helpers in `plugin/src/a11y-helpers.ts` (no figma.* imports,
  fully unit-testable): relativeLuminance, contrastRatio,
  isLargeText (>= 18pt OR >= 14pt bold), requiredContrast +
  meetsContrast with epsilon, isInteractiveName (word-token match
  against a UI-controls vocabulary), isGenericImageName,
  headingLevelFromStyleName (regex over "h1".."h6"), meetsTouchTarget,
  headingSkipGap, summariseFindings.
- The audit also tracks which rules ran without findings and returns
  them as `summary.passes` so an agent can confirm a rule was
  actually exercised rather than silently skipped.
- Tool count: 100 -> 101.  New `TestValidateRPC_AuditA11y` (8
  sub-tests) covering nodeId / level acceptance and rejection.
- Plugin tests: 28 new Vitest cases in `a11y-helpers.test.ts`
  (luminance bounds + symmetry, large-text rules incl. 14pt
  semibold rejected, AA/AAA threshold table, interactive-name
  vocabulary, generic image regex incl. "Rectangle 23",
  heading-level extraction + invalid levels, touch-target
  thresholds, heading-skip gap math, summary buckets).
  Full suite: 453 -> 481 passed.

### PR15 — export_code (React / HTML / Vue / SwiftUI) (2026-05-19)

- New tool `export_code({ nodeId?, framework, styling?, componentName? })`
  walks a Figma subtree and emits source code for handoff.
- Two-stage pipeline keeps the emitters pure / unit-testable:
    1. `figmaNodeToCodeNode(node)` walks the tree -> framework-agnostic
       `CodeNode` IR.  Captures tag (semantic mapping by layer name +
       node type), attrs, style map (fills, strokes, corner radius,
       auto-layout flex direction / gap / align / justify / wrap,
       padding, fixed width/height, text family/weight/size/lineHeight/
       letterSpacing/align), children, text content.
    2. Emitters (`emitReact`, `emitHTML`, `emitVue`, `emitSwiftUI`)
       turn the IR into source code.  All four are string->string,
       no figma.* imports.
- Frameworks + styling:
    react: tailwind (default) | inline | css
    html : tailwind (default) | inline | css
    vue  : tailwind | inline (default css emits inline for simplicity)
    swiftui: ignores styling, maps to VStack/HStack/Text/.padding/
             .background/.cornerRadius/.foregroundColor/.font.
- Tailwind emission uses arbitrary-value syntax (bg-[#2563EB], p-[16px],
  rounded-[8px]) so it is 100% accurate without a Tailwind config
  mapping table.  Unit-less props (fontWeight, opacity, lineHeight)
  are emitted without a px suffix.
- Image fills emit <img> with a placehold.co src + a `notes` warning
  so the consumer knows to export the asset separately.
- Tool count: 101 -> 102.  New `TestValidateRPC_ExportCode` (13
  sub-tests) covering framework/styling/nodeId/componentName accept
  + reject paths.
- Plugin tests: 25 new Vitest cases in `code-export.test.ts` covering
  rgbToHex (rounding/clamping/brand blue), pascalCase, CSS object
  emission (camel->kebab, px), tailwind entry mapping (color /
  spacing / typography / flex / opacity / fontWeight unitless / unmapped
  -> ''), styleObjectToTailwind drops unmapped silently,
  figmaNodeToCodeNode (text -> p with color not bg; vertical
  auto-layout -> flex-col with padding+gap+radius; semantic tag
  detection for button/link/input/nav/header; invisible children
  skipped; image fill -> img with placeholder; text family/weight/
  lineHeight px+%/letterSpacing/textAlign), emitHTML (tailwind +
  inline + html escaping + img/input self-close), emitReact (className
  vs style={{...}}), emitVue SFC shape, emitSwiftUI VStack+padding+
  font+HStack fallback.
  Full suite: 481 -> 506 passed.

### PR16 — consolidated umbrella tools (2026-05-19)

- 4 new umbrella tools route by `op` (and optional `kind`) to the
  existing primitive RPCs.  Designed for context-constrained agents
  that don't want to learn 100+ tool names:

    `manage_style({ op, kind, ... })`
        ops: create | update | delete | list | apply | find_closest
        kinds: paint | text | effect | grid
        routes to: create_paint_style / create_text_style /
        create_effect_style / create_grid_style / update_paint_style /
        delete_style / get_styles / apply_style_to_node /
        find_closest_style

    `manage_variable({ op, ... })`
        ops: create_collection | add_mode | create | set_value |
             bind | delete | list_defs
        routes to: create_variable_collection / add_variable_mode /
        create_variable / set_variable_value / bind_variable_to_node /
        delete_variable / get_variable_defs

    `manage_page({ op, ... })`
        ops: add | delete | rename | list | navigate
        routes to: add_page / delete_page / rename_page / get_pages /
        navigate_to_page

    `transform_nodes({ op, ... })`
        ops: move | resize | rotate | reorder | lock | unlock |
             set_visible | rename | batch_rename | group | ungroup |
             reparent | delete
        routes to: move_nodes / resize_nodes / rotate_nodes /
        reorder_nodes / lock_nodes / unlock_nodes / set_visible /
        rename_node / batch_rename_nodes / group_nodes / ungroup_nodes /
        reparent_nodes / delete_nodes

- Routing is data-driven via `ConsolidatedRoute(tool, op, kind)`
  which returns the underlying RPC name or an actionable error string.
- All non-routing arguments (op, kind) are forwarded as-is to the
  underlying RPC, so the existing schema validation + plugin handlers
  do all the real work — no behavioral changes.
- The primitives remain registered for backwards compatibility; the
  consolidated set is purely additive.  Future v2 could drop the
  primitives once downstream usage migrates.
- Tool count: 102 -> 106 (4 umbrellas added).
- Go tests: `tools_consolidated_test.go` adds 4 routing tables (manage_style 13 sub-cases, manage_variable 9, manage_page 6, transform_nodes 14) + 1 unknown-tool sanity test = 43 sub-tests.  Plugin tests unchanged (506).

### PR17 — compound batch: create_screens (2026-05-19)

- New tool `create_screens({ screens[], parentId?, mode?, arrange?,
  gap?, verify?, smartDefaults?, smartDefaultsOptions? })` creates N
  independent screens in a single call with one `commitUndo`.
- Each entry in `screens[]` is `{ name?, spec, mode? }` — its own
  design-spec tree.  Use for distinct screens (Login / Dashboard /
  Settings); for multi-breakpoint clones keep using
  `create_responsive_screens`.
- Auto-arrange: defaults to true, lays new screens left-to-right
  starting AFTER any existing children of the parent so they don't
  stack.  Default `gap` is 80px; pass `0` to disable spacing
  (`arrange: false` skips repositioning entirely).
- Shared refMap: every per-screen `refMap` is merged into one
  top-level `refMap`, so later screens can reference earlier ones by
  the temporary spec IDs the caller used.
- Inherits `smartDefaults` / `verify` / `smartDefaultsOptions` from
  the batch unless overridden per entry (`entry.mode` takes precedence
  over batch `mode`).
- Returns:
    ```
    { screens: [{ index, name, rootId, rootName, type, bounds,
                  verification?, defaultsApplied? }],
      summary: { total, requested, warnings, arranged, gap },
      refMap: {...},
      warnings?: [...] }
    ```
- Tool count: 106 -> 107.  New `TestValidateRPC_CreateScreens` (9
  sub-tests) covering missing/empty screens, non-array, per-entry
  spec required + object, name typing, parentId colon format, gap
  >= 0.  Plugin tests unchanged (506).

### PR18 — cross-session memory + next_step prompt (2026-05-19)

- New Go-side store at `~/.figma-mcp-go/knowledge.json` (override with
  `$FIGMA_MCP_KNOWLEDGE_PATH`).  Persists across Figma file switches,
  Figma restarts, and Go server restarts.  Distinct from
  `set_ai_state` which lives in the .fig file (per-document and lost
  when the document is moved or duplicated).
- Four new tools (Go-only — no plugin RPC, so they work even when
  the plugin is not connected):
  - `set_org_knowledge({ tag, value, notes? })` — value is auto-
    parsed as JSON when possible, else stored as a raw string.
    Idempotent: setting the same tag overwrites it.
  - `get_org_knowledge({ tag? })` — fetch one or all; empty result
    is not an error, just `entries: []`.
  - `delete_org_knowledge({ tag })` — returns `{ deleted: bool, tag }`;
    deleting a missing tag is not an error.
  - `list_org_knowledge_tags` — compact tag-only listing (cheap to
    call before deciding what to fetch).
- New prompt `next_step({ rootName?, history? })` — returns ONE
  concrete next action picked from a 7-step checklist (connection,
  resume from ai_state, audit, design-system seed, org-knowledge
  reuse, quality grade, finish).  Designed for the case where the
  AI loses context after a long batch or a disconnect.
- Tool count: 107 -> 111 (4 org-knowledge tools).  Prompt count: 14
  -> 15.  `org_knowledge_test.go` adds 8 sub-tests for the disk
  store (set/get/list/delete, overwrite, persistence across fresh
  instances, empty-tag rejection).  Plugin tests unchanged (506).

### 2026-05-20 - Fix QuickJS stack underflow & SyntaxError

- Thay đổi `target: "es2017"` trong cấu hình `vite.config.main.ts` và `vite.config.ts` của plugin.
- Lý do: 
  - Nếu dùng `es2015` (hoặc `es6`), `async/await` bị transpile thành generators, gây lỗi `stack underflow (op=30, pc=119)` trên engine JS của Figma.
  - Nếu dùng `es2020` hoặc `es2022`, các cú pháp như optional chaining (`?.`) gây lỗi `Syntax error: Unexpected token .`.
  - `es2017` giữ được nguyên vẹn `async/await` (native) và hạ cấp optional chaining, giải quyết triệt để cả 2 lỗi và tương thích với môi trường Figma.
