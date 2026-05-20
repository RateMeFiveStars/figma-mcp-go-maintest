# figma-mcp-go — Hướng dẫn sử dụng cho AI

> Đối tượng: AI agent (Claude, Cursor, Cline, Copilot, Codex) hoặc developer
> đứng sau AI agent muốn ra UI/UX trong Figma nhanh, đẹp, có design system,
> và phục hồi được sau khi bị ngắt.

Tài liệu này **không** thay thế `README.md` (cài đặt). Đây là sổ tay vận hành:
cách AI nên gọi tool nào, theo thứ tự nào, để ra kết quả tốt nhất.

---

## Mục lục

1. [Cách kết nối plugin (3 phút)](#1-cách-kết-nối-plugin)
2. [Kiến trúc tổng quát](#2-kiến-trúc-tổng-quát)
3. [Catalogue 111 tools theo nhóm](#3-catalogue-111-tools-theo-nhóm)
4. [5 SOP workflows AI nên dùng](#4-5-sop-workflows-ai-nên-dùng)
5. [Resume sau khi bị ngắt giữa chừng](#5-resume-sau-khi-bị-ngắt-giữa-chừng)
6. [Best practices cho AI agent](#6-best-practices-cho-ai-agent)
7. [Troubleshooting nhanh](#7-troubleshooting-nhanh)

---

## 1. Cách kết nối plugin

### Bước 1 — Cài MCP server cho AI tool

| AI tool | Lệnh |
| --- | --- |
| Claude Code CLI | `claude mcp add -s project figma-mcp-go -- npx -y @vkhanhqui/figma-mcp-go@latest` |
| Codex CLI       | `codex mcp add figma-mcp-go -- npx -y @vkhanhqui/figma-mcp-go@latest` |
| Cursor / VS Code / Copilot | tạo `.vscode/mcp.json` với entry `figma-mcp-go` chạy `npx -y @vkhanhqui/figma-mcp-go` |
| MCP client khác | điền config tương đương vào `.mcp.json` |

Sau khi cài, restart AI tool để nó load MCP server. AI giờ thấy 111 tools +
15 prompts dưới namespace `figma-mcp-go`.

### Bước 2 — Cài Figma plugin

1. Figma Desktop → **Plugins → Development → Import plugin from manifest**
2. Chọn `manifest.json` trong [plugin.zip release](https://github.com/vkhanhqui/figma-mcp-go/releases)
3. Mở 1 file Figma bất kỳ → **Plugins → Development → figma-mcp-go**

Khi plugin chạy lần đầu nó sẽ tự bắt đầu một WebSocket bridge ở `localhost:19940`
và in trạng thái lên UI panel của plugin.

### Bước 3 — Verify kết nối

Trong AI:

```
get_metadata({})
```

Nếu plugin đang chạy → trả về `{ fileKey, name, currentPage, ... }`.
Nếu lỗi `bridge unreachable` → quay lại bước 2, đảm bảo plugin đang chạy.

### Leader / Follower (cho team có nhiều người cùng dùng plugin)

Bridge dùng election: process đầu tiên gọi `localhost:19940` thành Leader, các
process sau thành Follower và relay qua HTTP `/rpc`. Bạn không cần làm gì đặc
biệt — chỉ cần biết là **nhiều AI tool có thể chia sẻ cùng 1 plugin instance**.

---

## 2. Kiến trúc tổng quát

```
┌─────────────────────────┐         ┌─────────────────────────┐
│  AI tool                │         │  Figma Desktop          │
│  (Claude / Cursor /     │         │                         │
│   Cline / Copilot)      │         │  ┌───────────────────┐  │
│                         │         │  │ figma-mcp-go      │  │
│  └──┐ MCP stdio          │         │  │ plugin (TS+Svelte)│  │
│     │                   │         │  │                   │  │
└─────┼───────────────────┘         │  └─────────┬─────────┘  │
      │                              │            │            │
      ▼                              └────────────┼────────────┘
┌──────────────┐    WebSocket /ws                 │
│ figma-mcp-go │ ◄───────────────────────────────┘
│ Go server    │      HTTP /rpc (Follower)
│ (npm pkg)    │
└──────────────┘
```

- **MCP server (Go binary)** đăng ký 111 tools + 15 prompts qua stdio cho AI
- **Plugin** chạy trong Figma, giữ WebSocket bridge tới Go server
- **`set_ai_state`** lưu workflow metadata vào file `.fig` hiện tại
- **`set_org_knowledge`** lưu workflow metadata vào ổ cứng (cross-file)

---

## 3. Catalogue 111 tools theo nhóm

### 3.1. Read — đọc tài liệu (12 tools)

| Tool | Khi nào dùng |
| --- | --- |
| `get_metadata` | Mở đầu mọi session — check kết nối + lấy fileKey |
| `get_pages` | List page trong file |
| `get_selection` | Lấy node user đang chọn |
| `get_design_context` | Tree mô tả root đang quan tâm + bounds + auto-layout |
| `get_fonts` | List font đã dùng trong file |
| `get_local_components` | List COMPONENT / COMPONENT_SET + variants |
| `get_styles` | List paint/text/effect/grid styles |
| `get_variable_defs` | List Tokens collections + modes |
| `get_image_fills` | Trích image fill cho 1 node |
| `get_annotations` | Đọc annotation handoff |
| `get_reactions` | Đọc prototype reactions |
| `read_design_strategy` | Prompt SOP cho task "AI cần phân tích design hiện có" |

### 3.2. Write — Create (7 tools)

| Tool | Mô tả |
| --- | --- |
| `create_design_from_spec` | Batch tạo cả 1 cây node từ JSON spec (1 commitUndo) |
| `create_from_template` | 16 templates atomic + composite (button, card, dashboard, data-table, ...) |
| `create_screens` | N screens độc lập trong 1 call, auto-arrange |
| `create_responsive_screens` | 1 spec → 3 frame Mobile/Tablet/Desktop với grid khác nhau |
| `import_brand` | 1 hex → full design system (paint scale, text styles, fonts) |
| `install_default_design_system` | Bootstrap `Devin/` namespace (15 paint + 9 text + components) |
| `set_image_fill` | Gán image cho 1 fill paint |

### 3.3. Write — Modify (16 tools)

`set_fills`, `set_strokes`, `set_strokes_advanced`, `set_effects`,
`set_text`, `set_text_resize`, `set_layout_mode`, `set_layout_sizing`,
`set_layout_grids`, `set_constraints`, `set_corner_radius`, `set_opacity`,
`set_blend_mode`, `apply_style_preset`, `adjust_density`,
`apply_linter_fixes`.

### 3.4. Write — Transform (13 tools)

`move_nodes`, `resize_nodes`, `rotate_nodes`, `reorder_nodes`, `lock_nodes`,
`unlock_nodes`, `set_node_visible`, `rename_nodes`, `batch_rename`,
`group_nodes`, `ungroup_nodes`, `reparent_nodes`, `delete_nodes`.
Tất cả có thể truy cập qua umbrella **`transform_nodes({op, nodeIds, ...})`**
cho AI dùng ít tool surface.

### 3.5. Write — Styles & Variables (16 tools)

- 9 style primitives (`create_paint_style` / `update_paint_style` /
  `create_text_style` / `create_effect_style` / `create_grid_style` /
  `delete_style` / `apply_style_*` / `find_closest_style` / `list_styles`)
  → gộp dưới umbrella **`manage_style({op, kind, ...})`**.
- 7 variable primitives (`create_variable_collection` / `add_variable_mode` /
  `create_variable` / `set_variable_value` / `bind_variable` /
  `delete_variable` / `list_variable_defs`) → gộp dưới umbrella
  **`manage_variable({op, ...})`**.

### 3.6. Write — Pages (5 tools)

`add_page`, `delete_page`, `rename_page`, `list_pages`, `navigate_to_page`
→ umbrella **`manage_page({op, ...})`**.

### 3.7. Write — Components & Prototype (10 tools)

`create_component`, `create_instance`, `swap_instance`, `detach_instance`,
`set_component_property`, `add_component_property`,
`create_reaction`, `delete_reaction`, `update_reaction`,
`navigate_to_node`.

### 3.8. AI workflow tools (8 tools)

| Tool | Mô tả |
| --- | --- |
| `set_ai_state` | Lưu workflow plan vào `.fig` |
| `get_ai_state` | Đọc lại |
| `get_activity_log` | Ring buffer 200 entry write-tool gần nhất |
| `audit_design_state` | 1 call gom: ai_state + frames + lint + recentActivity + missingFromState |
| `run_design_linter` | Lint contrast/padding/off-frame |
| `snap_to_tokens` | Tìm hard-coded color/spacing trùng với token đã có |
| `audit_consistency` | Cross-screen consistency audit |
| `extract_pattern` | Trích spec JSON tái dùng được từ 1 nhánh đã đẹp |

### 3.9. Quality & Accessibility (3 tools)

| Tool | Mô tả |
| --- | --- |
| `grade_design` | Score 5 chiều: typography / spacing / contrast / alignment / hierarchy |
| `audit_a11y` | WCAG 2.2 AA/AAA: contrast, text size, touch target, heading skips, image names |
| `export_code` | Sinh React / HTML / Vue / SwiftUI + Tailwind / CSS / inline |

### 3.10. Cross-session memory (4 tools — Go-only, không cần plugin)

| Tool | Mô tả |
| --- | --- |
| `set_org_knowledge` | Lưu pattern/brand decision vào `~/.figma-mcp-go/knowledge.json` |
| `get_org_knowledge` | Đọc lại (theo tag hoặc list tất cả) |
| `delete_org_knowledge` | Xoá entry |
| `list_org_knowledge_tags` | List tag (compact, không value) |

### 3.11. Default design system management (3 tools)

| Tool | Mô tả |
| --- | --- |
| `install_default_design_system` | Bootstrap `Devin/` namespace |
| `list_default_design_system` | Check đã install chưa, list những gì có |
| `uninstall_default_design_system` | Xoá namespace |

### 3.12. Prompts đi kèm (15 prompts)

| Prompt | Khi nào dùng |
| --- | --- |
| `complex_ui_workflow` | **SOP chính** — 6 bước tạo UI phức tạp + resume |
| `next_step` | Khi mất context, hỏi "tôi nên làm gì tiếp" |
| `design_strategy` | Visual rules tổng quát |
| `read_design_strategy` | SOP phân tích design hiện có |
| `advanced_workflow_strategy` | Patterns nâng cao |
| `style_audit_strategy` | Audit style nhất quán |
| `design_token_generation_strategy` | Generate tokens từ design hiện có |
| `generate_color_palette` | Sinh palette từ 1 màu |
| `generate_type_scale` | Sinh type scale modular |
| `generate_component_variants` | Sinh variants cho component |
| `text_replacement_strategy` | Bulk replace text |
| `annotation_conversion_strategy` | Annotation → handoff |
| `swap_overrides_instances` | Bulk swap instances |
| `reaction_to_connector_strategy` | Reactions → flow connectors |
| `bulk_rename_strategy` | Bulk rename layers |

---

## 4. 5 SOP workflows AI nên dùng

### SOP 1 — Read-only audit (AI muốn hiểu file trước khi viết)

```text
1. get_metadata()
2. get_pages()
3. get_local_components()
4. get_styles()
5. get_variable_defs()
6. get_design_context({ nodeId: <page hoặc frame mục tiêu> })
7. (optional) audit_consistency({ rootIds: [<page id>] })
```

AI giờ biết: tên file, page nào đang active, có sẵn component nào (để
reference bằng `@Name`), token nào đã có (để không tạo trùng).

### SOP 2 — Tạo 1 screen từ đầu (single screen)

```text
1. install_default_design_system({})           # idempotent
2. create_from_template({ template: "card",
     props: { title: "Hello", body: "World", cta: "Go" },
     verify: true })
3. Đọc data.verification.lint.fixableCodes
4. Nếu có: apply_linter_fixes({ nodeId: <rootId>, codes: [...] })
5. (optional) grade_design({ nodeId: <rootId> })
```

Hoặc dùng `create_design_from_spec` cho thiết kế custom (không từ template).

### SOP 3 — Multi-screen project với design system (Login + Dashboard + Settings)

```text
1. install_default_design_system({})           # 1 lần / file
2. create_screens({
     screens: [
       { name: "Login",     spec: {...} },
       { name: "Dashboard", spec: {...} },
       { name: "Settings",  spec: {...} },
     ],
     verify: true,
     arrange: true,      # auto sắp xếp ngang, gap 80px
   })
3. Đọc warnings + verification.lint trong từng screen
4. Cho mỗi screen còn lint: apply_linter_fixes(...)
5. set_ai_state({ format: "json", content: <plan đã hoàn thành> })
```

**Lý do dùng `create_screens` thay vì 3 lần `create_design_from_spec`:**
1 undo step thay vì 3 → user roll-back dễ. Shared refMap → screen sau
reference được node trong screen trước. Auto-arrange → không stack đè.

### SOP 4 — Brand-aware design (user có hex brand riêng)

```text
1. import_brand({ primary: "#2563EB", fontFamily: "Inter" })
   → Tự sinh ramp 50-900, secondary, accent, text styles
2. install_default_design_system({})           # bổ sung Devin/ components
3. set_org_knowledge({                          # lưu brand cho lần sau
     tag: "brand-blue",
     value: "#2563EB",
     notes: "User-approved primary, 2026-05-19"
   })
4. create_screens({ screens: [...], verify: true })
   → Bên trong spec, dùng @Brand/Primary/500, @Brand/Heading/H1, ...
5. audit_a11y({ rootId: <rootId>, level: "AA" })
   → Verify contrast brand đạt AA
```

### SOP 5 — Code export (Figma → React/Vue/SwiftUI)

```text
1. (Sau khi design đẹp) audit_a11y({ rootId: <rootId>, level: "AA" })
2. snap_to_tokens({ nodeId: <rootId> })
3. apply_linter_fixes(...) cho findings còn lại
4. export_code({
     nodeId: <rootId>,
     framework: "react",            # react | html | vue | swiftui
     styling: "tailwind",           # tailwind | css | inline
     componentName: "DashboardCard"
   })
   → Trả về { code, framework, styling, componentName, notes[] }
```

Lưu ý: `export_code` dùng Tailwind **arbitrary-value** syntax
(`bg-[#2563EB]`, `p-[16px]`) nên không cần `tailwind.config.js` cụ thể.

---

## 5. Resume sau khi bị ngắt giữa chừng

### Vấn đề

User chat với AI để design 1 dashboard 5 màn hình. Đến màn 3, session bị ngắt
(restart laptop, đổi AI tool, hết context window). User mở session mới và bảo
"tiếp tục đi". **AI có nhớ đang ở đâu không?**

### Có — 3 lớp ghi nhận

```text
STEP 0 — RESUME CHECK (luôn làm đầu tiên)

1. get_ai_state()
   → Đọc plan + open_tasks + touched IDs đã lưu lần trước

2. get_activity_log({ limit: 50 })
   → 50 write-tool call gần nhất + params + result + lỗi

3. audit_design_state({ rootName: "Dashboard" })
   → 5 thứ trong 1 call:
       - savedState (từ ai_state)
       - frames hiện có trong file (đối chiếu plan)
       - lint còn pending
       - recentActivity (20 entry mới nhất)
       - missingFromState (ID nhắc trong state nhưng đã bị xoá)

4. (optional) Gọi prompt next_step({ rootName: "Dashboard" })
   → Trả về 1 hành động cụ thể tiếp theo
```

So 3 nguồn → biết: screen X đã xong, screen Y dở chỗ Z, lint còn N lỗi → AI
tiếp tục không cần đoán.

### Cross-file persistence (PR18)

`set_ai_state` lưu vào `.fig` → mất nếu user đổi file.
`set_org_knowledge` lưu vào `~/.figma-mcp-go/knowledge.json` → **sống qua mọi
file, mọi project, mọi restart Figma**. Dùng cho pattern user đã approve và
muốn tái sử dụng:

```text
set_org_knowledge({
  tag: "dashboard-pattern",
  value: '{"type":"FRAME","layoutMode":"HORIZONTAL", ...}',
  notes: "User approved Apr 2026 — sidebar + topbar + grid"
})
```

Session sau, AI gọi `list_org_knowledge_tags` → thấy `dashboard-pattern` →
`get_org_knowledge({ tag })` → dùng làm seed cho `create_design_from_spec`.

---

## 6. Best practices cho AI agent

### 6.1. Luôn `verify: true` khi tạo

`verify: true` trong `create_design_from_spec` / `create_from_template` /
`create_screens` → plugin tự screenshot + tự lint sau khi tạo, AI nhận feedback
trong cùng 1 round-trip thay vì phải gọi `run_design_linter` lại.

### 6.2. Reference style/component theo `@Name`, đừng nhồi ID

```
❌ bad:
  { "fillStyleId": "S:abc123def..." }   # AI phải nhớ ID cụ thể

✅ good:
  { "fillStyleId": "@Devin/Primary/500" }  # plugin tự resolve
  { "component":  "@Button/Primary" }
```

### 6.3. Tin smart-defaults — đừng nhồi mọi field

`smartDefaults: true` (mặc định) → plugin tự backfill font Inter, padding
8/16/24, gap 12, placeholder xám. AI chỉ cần nói ý chính, không cần mọi attr.

### 6.4. Ưu tiên umbrella tool khi context AI nhỏ

Với model nhỏ (Claude Haiku, GPT-4o-mini), 111 tool là quá nhiều. Dùng:

```
manage_style({ op: "create", kind: "paint", name: "Primary/500", color: "#2563EB" })
manage_variable({ op: "create_collection", name: "Tokens" })
manage_page({ op: "add", name: "Designs" })
transform_nodes({ op: "move", nodeIds: [...], x: 100, y: 0 })
```

4 umbrella → 34 primitive bên dưới. Giảm tool surface để AI focus.

### 6.5. Batch hơn là gọi từng cái

```
❌ bad:
  for each screen: create_design_from_spec({...})

✅ good:
  create_screens({ screens: [...] })
```

1 commitUndo, 1 lint pass, 1 refMap chung.

### 6.6. Save state thường xuyên

Sau mỗi milestone:

```
set_ai_state({
  format: "json",
  content: JSON.stringify({
    plan: "Dashboard 5 screens",
    completed: ["Login", "Dashboard"],
    open_tasks: ["Settings", "Profile", "Onboarding"],
    touchedIds: [...],
  }),
  summary: "Done Login + Dashboard, 3 screens left"
})
```

Cost vài tokens, nhưng nếu bị ngắt sẽ tiết kiệm hàng trăm tokens reasoning.

### 6.7. Gọi linter + a11y + grade theo thứ tự đúng

```
1. run_design_linter (structural: contrast/padding/off-frame)
2. apply_linter_fixes (autofix)
3. snap_to_tokens (đổi hard-coded → token)
4. audit_a11y (WCAG)
5. grade_design (visual quality score)
```

Không bỏ qua bước nào nếu muốn UI production-grade.

### 6.8. Đừng tạo trùng

Trước khi `install_default_design_system` → gọi `list_default_design_system`
để check đã install chưa. Trước khi `create_component` → gọi
`get_local_components` để xem có component tên tương tự không.

Mọi `install_*` / `import_*` đều idempotent, nhưng tốn 1 round-trip thừa.

---

## 7. Troubleshooting nhanh

| Triệu chứng | Nguyên nhân thường gặp | Cách xử lý |
| --- | --- | --- |
| `bridge unreachable` / mọi tool timeout | Plugin không chạy trong Figma | Plugins → Development → figma-mcp-go |
| Plugin UI báo "Disconnected" | WebSocket bị firewall hoặc port 19940 đã bị chiếm | Đóng app khác đang dùng 19940, restart plugin |
| `font not loaded` error | Spec dùng font Figma chưa load | `get_fonts` để xem font đã có; ưu tiên Inter (smart-default) |
| `node not found` ID | AI dùng ID dạng `1-2` thay vì `1:2` | Plugin tự normalize, nhưng nên dùng colon format `<page>:<id>` |
| Lint trả contrast error trên ảnh/illustration | False positive — text trên ảnh OK | Bỏ qua, hoặc thêm overlay đen-bán-trong-suốt |
| `import_brand` ra màu lệch hex | Hex user đưa là 500-stop; các stop khác derive bằng lightness | Đúng behavior; kiểm tra `@Brand/Primary/500` = hex gốc |
| `create_screens` tạo overlap | `arrange: false` được set | Bỏ flag hoặc tăng `gap` |
| `get_ai_state` trả về empty | File mới, hoặc đã chạy `set_ai_state({format:"text", content:""})` | Bình thường — gọi `set_ai_state` để khởi tạo |
| `set_org_knowledge` ghi vào đâu | Mặc định `~/.figma-mcp-go/knowledge.json` | Override bằng `FIGMA_MCP_KNOWLEDGE_PATH=/tmp/x.json` |

### Khi vẫn không chạy được

1. Mở plugin UI → tab **Status** xem connection state.
2. Mở tab **Activity** xem 200 call gần nhất + lỗi.
3. Mở tab **Lint** chạy linter thủ công 1 lần để check engine OK.
4. Nếu MCP server tự exit liên tục → check `npx -y @vkhanhqui/figma-mcp-go`
   chạy được standalone trong terminal (in version, đợi stdio).

---

## Phụ lục — Tham chiếu nhanh

- **Tổng số tool:** 111
- **Tổng số prompt:** 15
- **Plugin compile:** ~315KB raw, ~60KB gzip
- **Go binary:** ~24MB
- **Test suite:** 231+ Go tests + 506 Vitest, đều PASS
- **License:** MIT
- **Repo:** https://github.com/RateMeFiveStars/figma-mcp-go-maintest

Để hiểu chi tiết từng PR đã add gì, xem `PROJECT_STATE.md` (changelog kỹ thuật
theo PR).
