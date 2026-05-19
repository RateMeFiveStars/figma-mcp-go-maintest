# Ke Hoach Cai Thien `figma-mcp-go`

Muc tieu cua ke hoach nay la giup AI ve UI native trong Figma tot hon, nhanh hon va de kiem chung hon, trong khi van giu tuong thich nguoc voi cac MCP tools hien co.

## Muc Tieu Chinh

- Them workflow ve UI bang batch design spec de tao ca screen/component tree trong mot MCP request.
- Giam so luong round-trip giua AI tool, MCP server va Figma plugin.
- Tang chat luong output Figma: layer co ten ro, auto-layout dung, font fallback on dinh, token/style dung lai duoc.
- Them kha nang verify sau khi ve bang screenshot va design health inspection.
- Lam du an de build/test hon tren Windows.

## Phase 1: On Dinh Nen Tang

### Viec Can Lam

- Fix test Windows `TestResolveOutputPath_AbsoluteOutsideDir_Blocked` bang cach dung absolute path ngoai temp dir theo `filepath.VolumeName`/`filepath.TempDir` thay vi hardcode `/etc/passwd`.
- Them huong dan build plugin tren Windows bang npm/pnpm hoac Bun.
- Them script thay the cho moi truong khong co Bun, vi may hien tai chua cai Bun.
- Dam bao `plugin/dist/code.js` va `plugin/dist/index.html` duoc tao sau build.
- Cap nhat README hoac tai lieu rieng neu quy trinh import plugin thay doi.

### Acceptance Criteria

- `go test ./...` pass tren Windows.
- Co lenh build plugin ro rang cho Windows.
- Sau build, `plugin/manifest.json` tro dung toi `plugin/dist/code.js` va `plugin/dist/index.html`.
- Khong thay doi hanh vi cua 73 tools hien co.

## Phase 2: Batch Design Workflow

### Tool Moi: `create_design_from_spec`

Them MCP tool moi nhan mot JSON tree mo ta UI va tao toan bo node trong mot request.

Input chinh:

- `root`: cay node spec bat buoc.
- `parentId`: parent Figma node, neu bo trong thi dung current page.
- `mode`: `append` mac dinh hoac `replace_by_name`.
- `selectRoot`: chon root frame sau khi tao.
- `scrollToRoot`: zoom toi root frame sau khi tao.
- `preview`: neu true thi tra screenshot preview.

Node spec nen ho tro:

- `type`: `FRAME`, `RECTANGLE`, `ELLIPSE`, `TEXT`, `IMAGE`, `INSTANCE`, `SECTION`.
- `name`, `ref`, `x`, `y`, `width`, `height`.
- `fills`, `stroke`, `cornerRadius`, `effects`, `opacity`.
- `layout`: direction, padding, gap, alignment, wrap, sizing.
- `layoutChild`: align, grow, sizing horizontal/vertical.
- `text`: characters, font family/style/size, line height, align, color.
- `imageData`: base64 PNG/JPG cho image fill.
- `component`: local component ID hoac component key.
- `children`: node con.

Output:

- `rootId`
- `refMap`
- `createdCount`
- `warnings`
- `preview` neu duoc yeu cau

### Tool Moi: `update_nodes_batch`

Them tool chay nhieu thao tac update node trong mot request:

- set text
- set fills/strokes/effects
- move/resize
- rename
- set auto-layout
- set visibility/lock/opacity
- reparent

### Acceptance Criteria

- Tao duoc mot homepage 1440px gom header, hero, movie cards, schedule, promotions bang mot request.
- Chi goi `figma.commitUndo()` mot lan cho toan bo batch create.
- Return duoc `refMap` de request sau co the update node theo ref.
- Co warning thay vi crash cho loi co the bo qua, vi du duplicate `ref` hoac font fallback.

## Phase 3: Nang Chat Luong UI

### Font Fallback

- Them font resolver cache trong plugin.
- Ho tro alias thong dung: `SemiBold` -> `Semi Bold`, `ExtraBold` -> `Extra Bold`.
- Neu font/style khong co, fallback sang `Inter Regular`.
- Neu khong co Inter, fallback sang font dau tien tu `figma.listAvailableFontsAsync()`.

### Auto-layout Nang Cao

- Dam bao append child vao parent truoc khi set `layoutChild` co cac gia tri nhu `FILL`/`HUG`.
- Ho tro fixed/hug/fill sizing ro rang trong spec.
- Ho tro constraints cho node absolute layout.
- Ho tro `clipsContent`, `primaryAxisSizingMode`, `counterAxisSizingMode`, `layoutWrap`, `counterAxisSpacing`.

### Token Va Style Batch

Them tool `create_design_tokens` de tao batch:

- paint styles
- text styles
- effect styles
- variable collections
- variables va mode values

### Component Instance Va Overrides

Them tool `create_component_instance`:

- Tao instance tu local `componentId` hoac remote/imported `componentKey`.
- Ho tro `componentProperties` de override text, variant, boolean va swap property.
- Cho phep dung trong `create_design_from_spec` voi node type `INSTANCE`.

### Acceptance Criteria

- Text khong fail khi style font ghi sai dang pho bien.
- Layout tao ra co the resize/chinh sua trong Figma tot hon SVG import.
- Token/style duoc tao lai idempotent theo name neu da ton tai.
- Instance co the override label/text property ma khong detach component.

## Phase 4: Verify Va QA

### Tool Moi: `inspect_design_health`

Them tool doc mot root node va tra danh sach canh bao:

- text overflow hoac text box qua nho
- node nam ngoai bounds cua parent
- image placeholder thieu image fill
- missing font hoac font fallback da duoc dung
- frame co children lien quan nhung khong dung auto-layout
- duplicate layer name/ref trong cung scope

### Screenshot Preview

- `create_design_from_spec` co tuy chon `preview`.
- Neu preview bat, plugin export screenshot root node va tra base64/metadata.
- Neu preview qua lon, tra warning va de nguoi dung dung `save_screenshots`.

### Manual QA Scenario

- Mo Figma Desktop.
- Chay plugin `Figma MCP Go`.
- Chay MCP server local.
- Goi `create_design_from_spec` tao homepage rap chieu phim.
- Chay `inspect_design_health` tren root frame.
- Export screenshot de so sanh ket qua.

### Acceptance Criteria

- Health report co severity `info`, `warning`, `error`.
- Homepage test khong co `error`.
- Screenshot export thanh cong.
- UI plugin van hien trang thai Connected/Disconnected dung.

## Phase 5: Documentation Va Release

### Viec Can Lam

- Cap nhat README ve workflow moi.
- Them example JSON spec cho homepage va dashboard.
- Them troubleshooting cho:
  - plugin disconnected
  - port 1994 bi chiem
  - thieu Bun
  - font khong ton tai
  - MCP client khong validate nested schema
- Cap nhat `PROJECT_STATE.md` moi khi phase hoan thanh.

### Acceptance Criteria

- Nguoi dung moi co the cai server, build/import plugin va tao UI mau theo docs.
- Co changelog ngan cho cac tool moi.
- `PROJECT_STATE.md` co update log cho tung phase da implement.

## Ghi Chu Thiet Ke

- Giu tuong thich nguoc voi tat ca tool hien co.
- Khong dung Figma REST API.
- Uu tien mot request lon co cau truc ro hon nhieu request nho.
- Loi trong batch nen tra `warnings` va partial result neu co the an toàn, nhung loi nghiem trong ve schema hoac parent node khong ton tai thi fail request.
- Cac file export server-side van phai bi gioi han trong working directory.

## Thu Tu Trien Khai De Xuat

1. Fix Windows test va build docs.
2. Them schema va registration cho `create_design_from_spec`.
3. Implement plugin batch node builder.
4. Them tests cho builder va schema.
5. Them `update_nodes_batch`.
6. Them font fallback va health inspection.
7. Them component instance va token batch.
8. Cap nhat docs, examples va `PROJECT_STATE.md`.

---

## Phase 6 — UI Quality Improvements ✅ (2026-05-19)

**Muc tieu:** Nang cao kha nang tao UI chuyen nghiep bang cach bo sung typography, gradient fills va cac cong cu style.

### 6.1 Typography nang cao
- [x] Them `textAlignHorizontal`, `lineHeightValue/Unit`, `letterSpacingValue/Unit`, `textDecoration`, `textCase` vao:
  - `create_text` tool (Go schema + plugin handler)
  - `create_design_from_spec` designNode schema (Go JSON schema + plugin `createSceneNode`)
- [x] Them helper `applyTextProperties()` trong `write-helpers.ts`

### 6.2 Tool moi: `set_text_properties`
- [x] Dang ky MCP tool `set_text_properties` trong `tools_write_modify.go` (tool #75)
- [x] Them handler `set_text_properties` trong `write-modify.ts`
- [x] Them validation trong `schema.go` (nodeId + text properties)

### 6.3 Gradient fills
- [x] Them `makeGradientPaint()` + `parseGradientStops()` trong `write-helpers.ts`
- [x] Mo rong `set_fills` tool de nhan `gradientType`, `gradientStops`, `gradientAngle`
- [x] Ho tro `gradient` object trong `applyPaints` cua `write-create.ts`
- [x] Them validation gradient trong `schema.go` (type, stops >= 2)

### 6.4 Nang cap design_strategy prompt
- [x] Them 8pt grid spacing system
- [x] Them typography scale (Display → Caption)
- [x] Them color palette best practices (Primary, Secondary, Neutral, Semantic)
- [x] Them gradient usage guidelines va vi du cu the
- [x] Them auto-layout best practices
- [x] Them huong dan su dung `set_text_properties` va `create_design_from_spec`

### 6.5 Tests & Metadata
- [x] Cap nhat tool count 74 → 75 trong `tools_schema_test.go`
- [x] Them smoke tests cho `set_text_properties`, `create_text` typography, `set_fills` gradient
- [x] Them validation tests cho typography va gradient params
- [x] Cap nhat `glama.json`, `README.md`, `PROJECT_STATE.md`

---

## Phase 7 — Advanced AI Integration ✅ (2026-05-19)

**Muc tieu:** Dua cac tinh nang nang cao giup AI tuong tac voi Figma nhu mot Designer thuc thu.

### 7.1 Vector & SVG Support
- [x] Plugin `write-create.ts`: Them handler `import_svg` (`figma.createNodeFromSvg(svg)`).
- [x] Plugin `write-create.ts`: Them `LINE` vao batch builder `createSceneNode`.
- [x] Go `tools_write_create.go`: Dang ky tool `import_svg`.
- [x] Go `schema.go`: Them validation `import_svg` va them `LINE` vao `validDesignSpecNodeTypes`.

### 7.2 Auto-Layout Workflow (wrap_in_auto_layout)
- [x] Plugin `write-modify.ts`: Them handler `wrap_in_auto_layout` (tinh bounds, boc vao Frame).
- [x] Go `tools_write_modify.go`: Dang ky tool `wrap_in_auto_layout`.
- [x] Go `schema.go`: Them validation `wrap_in_auto_layout`.

### 7.3 Strict Design System Mapping
- [x] Plugin `read-styles.ts`: Them tool `find_closest_style` (tinh khoang cach mau).
- [x] Go `tools_read_styles.go` / `tools_read_document.go`: Dang ky `find_closest_style`.
- [x] Plugin `write-create.ts`: Support `fillStyleId`, `strokeStyleId`, `textStyleId` trong `create_design_from_spec`.
- [x] Go `schema.go`: Cap nhat schema `designNode` cho style IDs.

### 7.4 Design Linter
- [x] Plugin `read-document.ts`: Them logic de quy `run_design_linter`.
- [x] Go `tools_read_document.go`: Dang ky tool `run_design_linter`.
- [x] Go `schema.go`: Them validation `run_design_linter`.

### 7.5 Verification & Tests
- [x] Cap nhat tests `tools_schema_test.go` (count -> 79).
- [x] Them validation tests va handler tests cho cac tool moi.
- [x] Run `go test ./...`.
- [x] Cap nhat `glama.json`, `README.md`, `PROJECT_STATE.md`.

---

## Phase 8 — AI Workflow & State Management ✅ (2026-05-19)

**Mục tiêu:** Giải quyết vấn đề mất ngữ cảnh (context mismatch) giữa các phiên chat, tối ưu hóa lượng token tiêu thụ và xây dựng quy trình khởi động chuẩn (SOP) cho AI khi đối mặt với UI/UX phức tạp.

### 8.1 State Management Tools (Persist State in Figma)
Thay vì lưu `FIGMA_UI_STATE.md` ở local workspace của dev, chúng ta sẽ lưu State trực tiếp vào file Figma thông qua `figma.root.setSharedPluginData`. Điều này đảm bảo ai (hoặc AI nào) mở file lên cũng lấy được context mới nhất.
- [x] Thêm tool `set_ai_state`: Lưu nội dung markdown/JSON mô tả tiến độ, component đã có, style đang dùng vào file Figma.
- [x] Thêm tool `get_ai_state`: Đọc state hiện tại từ Figma file. Nếu trống, AI biết đây là file mới.
- [x] Cập nhật Go server schema và test.

### 8.2 New MCP Prompt: `advanced_workflow_strategy`
Tạo một built-in prompt mới để truyền đạt Quy trình thao tác chuẩn (SOP) cho AI.
- [x] Bổ sung prompt `advanced_workflow_strategy` vào MCP prompts.
- [x] **Nội dung Prompt - Quy tắc Component-Driven:** Yêu cầu AI luôn ưu tiên dùng `get_local_components`, style inventory, và `INSTANCE` khi có thể thay vì vẽ bằng raw primitives.
- [x] **Nội dung Prompt - Workflow Khởi động 3 bước:**
  1. *Macro Context:* Gọi `get_metadata`, `get_ai_state` và `get_design_context` (chế độ minimal) để hiểu file.
  2. *Inventory:* Gọi `get_styles` và `get_local_components` để nạp kho vũ khí (màu, font, blocks).
  3. *Diffing:* So sánh với yêu cầu người dùng, xác định cái gì thiếu để thiết kế mới, cái gì có sẵn để tái sử dụng.
- [x] **Nội dung Prompt - Naming Convention & Annotation:** Bắt buộc AI đặt tên chuẩn xác, lưu touched node IDs trong state, và dùng `search_nodes` để tìm lại thay vì nhớ ID cũ.

### 8.3 Verification & Documentation
- [x] Thêm test cho `get/set_ai_state`.
- [x] Cập nhật Tool Count, `glama.json`, `README.md`, `PROJECT_STATE.md`.
- [x] Publish ví dụ về luồng làm việc "Resume Context" trong `advanced_workflow_strategy` và README/PROJECT_STATE.
