# Odoo Semantic Compatibility SDK - Project TODO List

This TODO board for `odoo-webclient-vue` records the atomic engineering tasks that were used to build and verify the **feasibility prototype**. It is not a production implementation plan: concrete implementation work is intentionally left to downstream implementers. The normative boundary is that only the webclient shell surface is replaceable, and a real replacement must depend on and preserve Odoo's client runtime. The two documented responsibilities are (1) replacing the shell with rich Vue ecosystem resources and (2) providing engineering support for Vue-authored Odoo client components.

> **Progress sync (2026-12-19, commit `a868769`)** — Odoo 20.0 container + Playwright real-browser verification passed: 300 unit tests, 10 native `webclient_vue` tests, 55 browser checks (14 native runtime reuse + 16 progressive shell regression + 25 interactions), zero console errors. `build` and `check:addon` pass; `npm run lint` remains blocked by the missing ESLint v9 config. Completed shell/runtime-reuse work is tracked in Phase 23; partially implemented tasks carry **部分** notes below.

---

## 🌌 Phase 1: DSL Compilers & AST Foundation

### Task 1.1: Domain DSL Parser & Evaluator
- [x] Define TypeScript types for the Domain AST structure (`packages/sdk/src/domain/ast.ts`).
- [x] Implement `Domain.parse(domain: string | any[])` to parse prefix notation into an AST.
- [x] Implement `Domain.normalize(domain)` to simplify and standardize ASTs.
- [x] Implement `Domain.toRPC(ast)` to serialize back to Odoo server-compatible prefix array notation.
- [x] Implement `Domain.evaluate(ast, recordContext)` to calculate a boolean result locally against a record's fields.
- [x] Write Vitest test suite for prefix array parsing, string parsing, normalization, and evaluation.

### Task 1.2: Context & Expression Runtime
- [x] Implement `Expression.parse(expr: string)` to generate a simple JavaScript-compatible expression tree.
- [x] Implement `Expression.evaluate(ast, evaluationEnv)` to evaluate python-like syntax (e.g., `company_id == current_company_id`, `uid`, simple ternary operators).
- [x] Implement the layered `Context` merger (`Action -> View -> Field -> User -> Session` to output `effective context`).
- [x] Write Vitest test suite verifying context merge priorities and expression evaluation.

### Task 1.3: Modifier DSL Compiler
- [x] Implement `Modifier.compile(attrs: Record<string, any>)` that wraps target rules into evaluated functions.
- [x] Implement `Modifier.evaluate(compiledModifiers, record)` returning reactive boolean statuses: `invisible`, `readonly`, `required`.
- [x] Write Vitest test suite for compiling Odoo `attrs` and testing active record states.

### Task 1.4: XML Arch & QWeb Compiler
- [x] Install `fast-xml-parser` as a workspace dependency.
- [x] Implement `ArchCompiler` to convert Odoo standard views (Form, List, Search) from XML string into standard Semantic JSON IR.
- [x] Implement `QWebCompiler` to parse directives (`t-if`, `t-foreach`, `t-esc`, `t-set`) into Semantic JSON IR blocks (`IfNode`, `ForNode`, `EscNode`).
- [x] Write Vitest test suite converting XML templates into clean, JSON-based AST outputs.

---

## 📡 Phase 2: Runtime Infrastructure (Communication & State)

### Task 2.1: RPC Runtime
- [x] Implement the HTTP JSON-RPC Client (`packages/sdk/src/rpc/client.ts`).
- [x] Handle session cookie injection, CSRF tokens, and custom HTTP header pooling.
- [x] Implement ORM endpoints: `call_kw`, `search_read`, `read`, `write`, `create`, `unlink`.
- [x] Implement error parser translating server stack traces into strict typed client-side JS Exceptions (`OdooAccessError`, `OdooValidationError`).
- [x] Write Vitest mocks verifying RPC request mapping and exception propagation.

### Task 2.2: Session Runtime
- [x] Create session state tracker managing `uid`, user company profiles, currency listings, and active contextual attributes.
- [x] Implement authentication APIs (`login`, `logout`) against Odoo controller endpoints.

---

## 🛢️ Phase 3: Reactive ORM Runtime (Data Engine)

### Task 3.1: Record & RelationalModel Setup
- [x] Define reactive JS Proxy wrappers around standard record fields to enable simple read/write traps.
- [x] Set up the memory-level transactional cache for dirty changes (`new`, `dirty`, `deleted`, `pending` states).

### Task 3.2: Store Integration (Watch Graph)
- [x] Create field dependency manager (Watch Graph) resolving computational field triggers.
- [x] Implement onchange handlers executing server-side or local dependency recalculations.

### Task 3.3: Field Lifecycle
- [x] Implement parser, formatter, and serializer rules for base types: `Char`, `Integer`, `Float`, `Selection`, `Boolean`.
- [x] Implement relationship serializers for complex relational fields: `Many2one`, `One2many`, `Many2many`.

---

## 🧭 Phase 4: Business Dispatching (Action & Router)

### Task 4.1: Action Runtime
- [x] Implement `ActionManager` maintaining the active action stack.
- [x] Handle window actions (`ir.actions.act_window`), client actions, and dynamic view-mode switching.
- [x] Implement navigation trace utilities (Breadcrumbs) and dialog state stacks.

### Task 4.2: Router Sync
- [x] Map action state and active records (`id`, `view_type`, `model`) to browser URL hashes.
- [x] Handle back/forward navigation history state restorations.

---

## 🎨 Phase 5: Vue Rendering Layer (Vue-Runtime)

### Task 5.1: Registry & DI Bus
- [x] Implement Component Registry mapped to standard Odoo widget mappings (e.g., `widget="many2one"` -> `FieldMany2one`).
- [x] Set up Vue `provide/inject` boundaries for global services (notification system, dialog modals).

### Task 5.2: View Renderers
- [x] Implement `ListRenderer` converting List Semantic JSON IR into table layouts with pager utilities.
- [x] Implement `FormRenderer` compiling Form Semantic JSON IR into flexible reactive layouts with notebook page structures.

### Task 5.3: Base UI Widgets
- [x] Create essential field components: `FieldChar`, `FieldBoolean`, `FieldMany2one`.
- [x] Create functional frame elements: `Notebook/Tabs`, `ControlPanel`, `ButtonBox`, `StatusBar`.

---

## Phase 6: Assembly & E2E Validation

### Task 6.1: SPA Client Web App
- [x] Scaffold `apps/web-client` as a Single Page Application mounting the root ViewRenderer and ActionManager.
- [x] Configure Tailwind/CSS styles for modern interface visuals.
- [ ] Add high-fidelity, app-specific SVG icons to the Enterprise App Switcher dashboard for Sales, Purchase, Inventory, Accounting, and other core Odoo models. **未实现**：`AppSwitcher` 仍以名称首字母 + 渐变圆形占位。

### Task 6.2: E2E and Continuous Integration
- [x] Set up automated integration testing via Mock HTTP servers.
- [ ] Verify clean builds and baseline linting passes across all monorepo packages. **部分**：`npm run build` 通过；`npm run lint` 因仓库缺少 ESLint v9 的 `eslint.config.(js|mjs|cjs)` 而失败。

---

## 🎨 Phase 7: View Layout Semantic Alignment (Odoo UI/UX Fidelity)

### Task 7.1: `<header>` & `<statusbar>` Layouts
- [x] Render the statusflow bar at the top of Form views.
- [x] Parse `statusbar_visible` and compute active state highlighting.
- [x] Render functional stage transition buttons (e.g., "Confirm", "Draft").

### Task 7.2: `<sheet>` & `<group>` / `<col>` Responsive Grid
- [x] Implement Odoo's classic dual-column or multi-column grid via CSS Grid.
- [x] Ensure inner `<group>` tags align labels to the left and inputs to the right.
- [x] Apply the `<sheet>` white-card shadow layout constraints.
- [x] Deploy global mobile media queries (@media 768px) to auto-stack sidebars, control panel blocks, form grids, and App Switcher tiles on small viewports.
- [x] Correct Form field display layout split: Render both the semantic label (from XML string or ORM field name) and the reactive value/widget correctly, with pixel-perfect alignment inside `<group>` grid columns.

### Task 7.3: `<notebook>` & `<page>` Tabs
- [x] Build responsive Tab view components to handle `<notebook>`.
- [x] Lazy-load or conditionally render `<page>` contents to optimize performance, especially for One2many/Many2many sub-lists.

### Task 7.4: Title, Avatar & Lists Semantics (per `list_view.rng`)
- [x] Implement layout rules for `oe_title` (large font headers) and `oe_avatar` (floating top-right image placeholders). (`FormRenderer.ts` + `FormRenderer.test.ts`)
- [x] Support `decoration-*` attributes (e.g., `decoration-danger`, `decoration-muted`) for dynamic row styling based on record state in lists.
- [x] Implement `editable="top|bottom"` for inline list editing without opening a form view.

### Task 7.5: Analytics & Search View Semantics (per `graph_view.rng`, `pivot_view.rng`, `search_view.rng`)
- [ ] Graph: Support `type="bar|pie|line"`, `stacked`, and `cumulated` attributes for advanced charts. **部分**：`GraphRenderer` / `PremiumGraphRenderer` 已支持 bar/line/pie 与 ECharts 渲染；`stacked`、`cumulated` 未实现。
- [ ] Pivot: Support `disable_linking`, `display_quantity`, and dynamic measurement aggregations. **部分**：`PivotRenderer` / `PremiumPivotRenderer` 仅支持固定 Count 与行列合计，未实现上述属性与动态度量。
- [x] Search: Fully align `<searchpanel>` and hierarchical `<filter>` semantics to standard Odoo behaviors.

### Task 7.6: Advanced Form View Semantics (per `form_view.rng`)
- [x] Support `<div class="oe_button_box">` for Smart Buttons and `widget="statinfo"`.
- [x] Support `<div class="oe_chatter">` for mail threads, followers, and activity rendering. (Vue `OdooChatter` 渲染已接入；后端 RPC 缺口见 Task 22.1)
- [x] Render `<separator string="...">` as semantic section dividers within form groups. (`FormRenderer.ts` + test)

### Task 7.7: Advanced List & Kanban Semantics (per `list_view.rng`, `kanban_view.rng`)
- [ ] List: Support `<header>` action buttons for multi-selection list records (mass-actions like batch approval). **部分**：已渲染选中计数与 header 按钮；点击仍为 `ir.actions.act_window_close` 占位，未执行真实批量方法/动作。
- [x] List: Support `<control>` (Add a line / Add a section / Add a note) inside relational sub-lists.
- [x] List: Support column footers with aggregates (`sum`, `avg`, `max`, `min`).
- [x] List: Support `optional="show|hide"` for dynamic column visibility toggling.
- [ ] Kanban: Support QWeb `<templates>` evaluation, `kanban_color`, and drag-and-drop state transitions. **部分**：QWeb 模板渲染与本地拖拽排序已实现；`kanban_color` 与服务端写回未实现（见 Task 15.1）。

### Task 7.8: Advanced Search Semantics (per `search_view.rng`)
- [x] Fully implement `<filter>` domain evaluation and `<group expand="1">` for Group By context merging.
- [x] Support recursive `<group>` and `<separator/>` rendering inside search arch views (RNG alignment).
- [x] Implement SearchBar faceted dropdowns for active filter/group tracking. (`SearchView.ts` `renderFacets` + tests)

---

## ⚙️ Phase 8: View State Management & Finite-State Controls

### Task 8.1: Read/Write Mode Transition (Readonly State)
- [x] Implement global `readonlyMode` state toggling in workspaces.
- [x] Auto-degrade all input widgets (select, input, relations) into plain text spans when in readonly mode.
- [x] Wire up the "Edit", "Save", and "Discard" control panel buttons.

### Task 8.2: Transaction Cache & Rollover
- [x] Utilize `RecordProxy._changes` to track modified fields.
- [x] Clear modifications on "Discard" and restore pristine state.
- [ ] Implement robust error handling and validation hooks before "Save" (RPC write/create). **部分**：RPC write/create 与异常弹窗已接线；缺少保存前 required/业务校验钩子。

### Task 8.3: Dynamic Modifiers & Conditional Styling
- [x] Execute real-time evaluation of Python-style modifier expressions (using the upgraded SDK Modifier engine) upon every field change.
- [x] Dynamically mount/unmount DOM nodes (`invisible`) or toggle input states (`readonly` / `required`).
- [x] Implement dynamic field value state control (readonly, required, invisible) synchronized with active view-mode toggles and dynamic Python-style modifier evaluations.

### Task 8.4: RPC Onchange Cascades
- [ ] Intercept field updates and automatically dispatch `/web/dataset/call_kw/onchange` requests to Odoo. **部分**：仅新建表单/对话框初始加载时调用 onchange；字段变更后未自动派发。
- [ ] Merge the returned `value` payload into the proxy and update the DOM reactively. **部分**：仅初始 `default_get` + onchange 返回会合并；字段编辑后的 onchange 返回值未合并。
- [ ] Apply the returned `domain` restrictions to relational widgets (e.g., filtering `state_id` when `country_id` changes). **未实现**：`RecordProxy` 尚无 `evalDomainOf`。

---

## 🔗 Phase 9: Relational Widget Hardening (M2O, O2M, M2M)

### Task 9.1: Many2one Enhancements
- [x] Implement debounce-based Search/Autocomplete dropdowns.
- [ ] Add "Search More..." modal popup support. **未实现**：仅前 8 条建议 + 固定 `Create and Edit...`，无 Search More 选项/弹窗。

### Task 9.2: One2many / Many2many Inline Editing
- [x] Implement inline row addition (Add a line) in Sub-List (tree) views.
- [ ] Support popup form dialogs for complex O2M record creation. **未实现**：仅 M2O 的 `openRelationForm` 打开 `target:'new'` 对话框，`FieldOne2many` 直接委托 `ListRenderer`。

---

## 🚀 Phase 10: GitHub Open Source Readiness (DevOps & Docs)

### Task 10.1: Documentation & Guides
- [x] Document the architecture (AOT XML Compilation, Zero-DOM reactivity, and Controller-less MVVM) in a comprehensive `README.md` (see `README.md` and root `ARCHITECTURE.md`; feasibility scope).
- [x] Expand on `docs/` folder containing `ARCHITECTURE.md`, `LAYOUT.md`, and custom Widget Renderer development (architecture in root `ARCHITECTURE.md`; custom Vue widget renderer engineering path in `docs/odoo-addon-deployment.md`; a separate `LAYOUT.md` and production tooling remain downstream work).

### Task 10.2: CI/CD Pipeline Setup
- [ ] Automate Vitest test runs for PRs. **未实现**：仓库无 `.github/` 或任何 CI 配置。
- [ ] Setup ESLint / Prettier code quality gates. **未实现**：脚本与依赖存在但缺少配置文件，`npm run lint` 当前失败。
- [ ] Automate NPM package publishing (`@odoo/sdk`, `@odoo/vue-runtime`). **未实现**：无发布 workflow 或 `publishConfig`。

### Task 10.3: Mock Sandbox Environment
- [x] Provide a standalone, mocked Vite environment (or Dockerized Odoo) so contributors can run the Web Client without a live backend. (`docker-compose.yml` + `QUICKSTART.md` 提供 Odoo 20.0 + Postgres 沙箱；无独立 mocked Vite 后端)

---

## 🌌 Phase 11: Ecosystem & Extensibility

### Task 11.1: Action Manager Extensibility
- [x] Polish support for `ir.actions.report` (PDF downloads). (`MainWorkspace.ts` report download card + `/report/download` URL; 内嵌 PDF 预览见 Task 17.2)
- [x] Polish support for `ir.actions.client` (Custom Vue components).

### Task 11.2: Widget Registry Plugin System
- [x] Document how third-party developers can inject custom Vue widgets (e.g., Map, Gantt, Chart) into the `componentRegistry` without modifying the core (see `docs/odoo-addon-deployment.md` §Extension channel for other Odoo addons / §Engineering support for Vue-authored Odoo client components; feasibility-level bridge, production SFC toolchain downstream).

---

## 🌌 Phase 12: High-Fidelity Client-Side Semantics & Context Engine

### Task 12.1: Python Parent Evaluation in Sub-Views
- [ ] Implement `parent.` context proxy evaluation inside One2many / Many2many inline list/form views (allowing nested line modifiers to reactively query the parent form's field states). **未实现**：源码中无 `parent.` 解析或记录级 parent 代理。

### Task 12.2: Advanced Action Window Dispatching Targets
- [ ] Support complex target options in `ir.actions.act_window` (`target="current|new|fullscreen|main"`), managing distinct breadcrumb resets, full-viewport client views, and overlay modal stacking. **部分**：`target:'new'` 弹窗与 `dialogService` 堆叠已实现；`fullscreen`/`main` 无专门全屏/面包屑重置逻辑。
- [ ] Handle auto-reload triggers (e.g., `reload` or action callbacks) to automatically refresh parent list data upon modal wizard closure. **部分**：弹窗保存后 `onSaved` 会重新执行当前 action 刷新；无通用 `reload` action 处理。

### Task 12.3: Localized Formatting & Global Multi-Currency Mapping
- [ ] Resolve localized float format decimal rounding based on server-side Decimal Precision (`dp`) or field attributes. **未实现**：货币格式化固定 2 位小数，未读取服务端 Decimal Precision。
- [x] Support Odoo monetary symbols mapping (`res.currency` positional alignment - symbol on the left vs. right) based on active company configuration.

---

## ⚙️ Phase 13: Enterprise UX Hardening (Accessibility & High-Density Usability)

### Task 13.1: Power User Keyboard Navigation (Access Keys)
- [ ] Support global keyboard accelerators for core operations (e.g., `Alt + C` to create, `Alt + S` to save, `Alt + D` to discard). **未实现**：无全局 `altKey` 快捷键监听。
- [ ] Support keyboard arrow-key navigation on standard list tables and grid tiles. **未实现**：无 ArrowUp/ArrowDown 导航处理。

### Task 13.2: Multi-Company Security Parity & Dynamic Swapping
- [ ] Implement rigorous request-level context locking to ensure `allowed_company_ids` and `current_company_id` are explicitly injected into every single model write, create, and search_read transaction. **部分**：action 层 context 已构造 `company_id`/`allowed_company_ids`，但 `RPCClient` 与 ORM 调用未做请求级强制注入/锁定，也未注入 `current_company_id`。

---

## 🌌 Phase 14: Client-Side XML View Inheritances & Localization Catalog

### Task 14.1: Client-Side XPath View Inheritances (`<xpath>`)
- [ ] Implement client-side XML `<xpath>` processor with position descriptors (`before`, `after`, `replace`, `inside`, `attributes`) to support dynamic local view patching and custom user-level views extension. **未实现**：`ArchCompiler` 仅做 XML→AST 转换。

### Task 14.2: Dynamic Translation Catalog Injection & PO Parsing
- [ ] Support loading PO/JSON dynamic translation catalogs from Odoo translation endpoints, auto-localizing compiled JSON view titles, menu items, and field strings dynamically at the rendering layer. **部分**：`RPCClient.loadTranslations` 可请求 `/web/webclient/translations`，但结果未应用；无 PO 解析与渲染层翻译映射。

### Task 14.3: Dynamic Client-Side View Arch Composition & Fallback Priority Resolution
- [ ] Implement three-tier dynamic view resolution priority for x2many relational sub-views inside the rendering engine:
  - Priority 1: Check and parse the parent Form's Inline Arch (nested `<tree>` or `<form>` nodes). ✅ 已实现 inline `subViews` 优先。
  - Priority 2: Query the related model's default List/Form views dynamically via backend `get_views` if Inline Arch is absent. **未实现**：仅查询本地 `viewRegistry`，未回退请求后端 `get_views`。
  - Priority 3: Fall back to auto-generating a standard hardcoded view metadata block (containing `id` and `display_name`) if both are unavailable. ✅ 已有硬编码 `id`/`display_name` 回退（尚未抽成 `ArchFallbackGenerator`）。
- [ ] Implement runtime attribute composition merging, combining parent state evaluations with local active modifier context streams. **未实现**：依赖 `parent.` 上下文（Task 12.1）与属性合并层。

---

## ⚙️ Phase 15: Cross-View Direct Interactions & Server-Side Feedback

### Task 15.1: Kanban Column Group-by Drag-to-Write
- [ ] Implement reactive Drag-and-Drop between Kanban columns, triggering automated ORM `write` operations to modify the grouping field state (e.g., state, stage_id) and scheduling visual animations. **部分**：仅本地 `record.set` 更新 `_changes`，未触发 `write`/`save()`。

### Task 15.2: Server-Side Warnings & Constraint Violation Overlays
- [x] Capture and deserialize `/web/dataset/call_kw` execution warning envelopes (`{'warning': {'title': '...', 'message': '...'}}`), automatically rendering rich interactive Odoo-branded toast notifications or overlay modals instead of silent failures. (`RPCClient` single/batch + `showWarningDialog` + tests)

---

## 🌌 Phase 16: Advanced Breadcrumb Context Inheritance & Multi-Database Discovery

### Task 16.1: Breadcrumb Context State & Active ID Inheritance
- [ ] Implement historical breadcrumb data caching, ensuring that returning to parent breadcrumbs (e.g., `Partners / Mitchell Admin / 3 Purchase Orders`) reactively inherits contextual active parameters (e.g., `active_id=Mitchell Admin`) and dynamic filters, preventing state loss during nested action stack pops. **未实现**：仅计算字符串面包屑，`parseOdooLocation` 解析的 `activeId` 未写回 action context/active record 栈。

### Task 16.2: Dynamic Multi-Tenant Database Discovery & Portal Hardening
- [ ] Enhance the login connector to dynamically fetch available databases via `/web/database/list` RPC, rendering a smart selection dropdown on the portal screen while hardening JWT/Session cookie rotation for multi-tenant isolation. **部分**：`LoginPortal` 已请求 `/web/database/list` 并渲染数据库下拉（失败回退手动输入）；认证仍为 `/web/session/authenticate` + CSRF，JWT/Session cookie 轮换与多租户隔离未实现，且无专项测试。

---

## ⚙️ Phase 17: Collaborative Real-Time Concurrency Locks & PDF Previews

### Task 17.1: Real-Time Edit Collisions Lock Warning (Presence Bus)
- [ ] Hook into the `OdooBusClient` WebSocket stream to track active user presence, automatically rendering a collaborative warning banner (e.g., "User B is currently editing this record") upon record-level resource lock collisions. **部分**：`OdooBusClient` 重连/订阅/分发与测试已实现，登录后订阅 `res.partner`/`mail.channel`；但仅为静态通道，`OdooCollaborationDock` 的 discuss tab 仍是占位文本，无 presence 跟踪或 record 锁冲突警告。

### Task 17.2: In-Browser PDF Report Previewer Overlay
- [ ] Enhance `ir.actions.report` handler to render a beautifully styled, high-performance in-browser PDF previewer overlay (utilizing a light PDF.js or object iframe) supporting zoom, page navigation, and print spooling directly within the workspace. **未实现**：report action 仅渲染下载卡片与 `/report/download` 链接。

---

## 🌌 Phase 18: Action Redirections & Dynamic Context Prefill

### Task 18.1: Action Redirection `default_` Context Parsing
- [ ] Implement prefill logic in `ActionManager` and the ORM record instantiation runtime, ensuring that active action context parameters prefixed with `default_` are parsed and dynamically loaded into newly initialized `RecordProxy` instances. **部分**：`apps/web-client/src/workspace/actions.ts` 新建记录流程与 `ActionDialog` 的 `default_get`/onchange 已解析并注入 `default_*`（含测试）；尚未统一下沉至 `ActionManager` 与 `RecordProxy` 构造流程。

### Task 18.2: Special Context Keys Parsing & View Control (`search_default_`, `group_by`, `active_test`)
- [ ] Parse and evaluate special context keys:
  - [x] `search_default_xxx`: Pre-activate corresponding filter toggles in the SearchPanel. (`SearchView.ts` `extractSearchDefaults` + tests)
  - [x] `group_by`: Force clustering of List/Kanban columns on the specified field. (`SearchView.ts` + `web_read_group` 服务端分组)
  - [ ] `active_test`: Map `active_test=False` to RPC `search_read` params to query soft-deleted records. **部分**：`RecordProxy.read` / `loadRecordForForm` 固定传 `active_test: false`，未按 action/context 动态解析并统一映射到 `search_read`。

---

## ⚙️ Phase 19: Relational Field Domain Sandboxing & Dynamic Fields Meta-Attributes

### Task 19.1: Dynamic Context Sandbox for Autocomplete Autolookups
- [ ] Implement sandbox context evaluation during many2one search/autocomplete (`name_search`), ensuring dynamic domain constraints and context values declared on field XML tags are evaluated in real-time against active record proxy states. **部分**：`relationNameSearch` 已透传 `domain`/`context`，`useOdooRelationField` 调用 `record.evalContextWith`/`record.evalDomainOf`，但真实 `RecordProxy` 尚未实现这两个方法，XML 动态 domain/context 实际未对实时记录求值。

### Task 19.2: Dynamic Fields Meta-Attributes Resolution (`fields_get` / `get_views` compatibility layer)
- [ ] Support dynamic resolution of field attributes (e.g., string labels, options selection list, model relations) mapping custom ORM runtime modifications to `fields_get` or model meta-responses directly to UI rendering states. **部分**：`get_views` 的 `models[model].fields` 已写入 `modelFieldRegistry` 并映射到控件 props；`FieldFieldSelector`/`OdooDomainEditor` 会调用 `fields_get`；尚无统一的元数据刷新/兼容同步层。

---

## 🛡️ Phase 20: Legacy Drift Isolation & Anomaly Remediation (Supreme Principle Enforcement)

### Task 20.1: Isolate RPC get_views & fields_views Legacy Quirks
- [ ] Refactor RPCClient.call('get_views') in sdk/src/rpc/client.ts. Isolate the hardcoded mapping of Odoo 16+ tree to list view types and the fallback mapping of fields_views into a dedicated OdooLegacyAdapter class to keep the core RPC layer pristine. **未实现**：兼容逻辑仍内联在 `RPCClient.loadViews`（`tree`→`list`、`views`→`fields_views`），无 `OdooLegacyAdapter`。

### Task 20.2: Encapsulate Legacy Modifier Expressions
- [ ] Refactor Modifier.evaluate() in sdk/src/modifiers/modifier.ts. Move the branching logic that checks for legacy Odoo 14-16 Domain arrays (e.g., [('state', '=', 'draft')]) versus modern Odoo 19 Python AST expressions into an isolated ModifierDriftHandler. **未实现**：legacy Domain 与 Python 表达式分支仍内联在 `Modifier.evaluateCondition`，无 `ModifierDriftHandler`。

### Task 20.3: Centralize display_name Fallback Resolution
- [ ] Refactor the hardcoded display_name string fallbacks in vue-runtime/src/widgets.ts (e.g., tagSuggestions, record?.name || record?.display_name, (model_name, id)) and sdk/src/orm/record.ts. Centralize this Odoo convention quirk into a single resolveDisplayName(record) pure utility inside the SDK context engine. **未实现**：无 `resolveDisplayName`，回退逻辑分散在 `record.ts`、`FieldTag`、`relationValue`、`relationRpc`、`FieldBadges`。

### Task 20.4: Hardcoded Arch Fallback Abstraction
- [ ] Refactor the hardcoded { tag: 'field', attrs: { name: 'display_name', string: 'Name' } } fallback AST injections currently spread across FieldMany2many and FieldOne2many in vue-runtime/src/widgets.ts. Move these structural anomalies into a dedicated ArchFallbackGenerator factory within the ArchCompiler. **未实现**：`FieldOne2many`/`FieldMany2many` 仍各自内联硬编码回退 arch，无 `ArchFallbackGenerator`。

---

## 🦠 Phase 21: Native Odoo 19/20 Architectural Drifts & Backend Quirks Isolation

*(This phase tracks structural drifts inherent to Odoo 19/20's own official backend architecture and API design. We must isolate these external quirks from our SDK's pure semantic contract to prevent upstream pollution. Current baseline: Odoo 20.0.)*

### Task 21.1: Multi-Generational Modifier Syntax Entanglement (`attrs` vs Python Expr)
- **Odoo Drift**: Odoo 19's XML views heavily mix legacy Odoo 14-16 `attrs="{'invisible': [('x','=',True)]}"` arrays with modern Odoo 19 inline Python expressions `invisible="x == True"`. Odoo's own backend parsers often stumble when both exist or when third-party modules inject legacy `attrs` via `<xpath>` into modern views.
- **SDK Remediation**: Implement a strict AST normalization boundary in the `ArchCompiler`. All incoming XML modifier formats (legacy `attrs`, modern inline) must be transpiled into a unified, version-agnostic Semantic Modifier IR *before* reaching the client execution runtime.
- [ ] **进度：部分** — `ArchCompiler` 调用 `Modifier.compile` 同时解析 `attrs`、`states` 与内联表达式，但运行期仍同时保留 legacy Domain 与现代表达式两种 AST 并分支求值（`modifier.ts:127-142`），尚未收口为单一版本无关 IR。

### Task 21.2: The `load_views` vs `get_views` Response Schema Mismatch
- **Odoo Drift**: Odoo 16+ replaced `load_views` with `get_views`, changing the root payload key from `fields_views` to `views`, and reclassifying `tree` views as `list` views. However, historical action definitions and older third-party modules still request `view_type="tree"`, forcing Odoo's backend to do messy string mapping on the fly.
- **SDK Remediation**: Enforce a rigid Schema Translator at the `RPCClient` level. All incoming `get_views` responses must be normalized to standard SDK models. The frontend Router and Action Manager should natively operate on `list` and never pass `tree` to the backend.
- [ ] **进度：部分** — `RPCClient.loadViews` 已做 `tree`→`list` 与 `fields_views` 兼容映射，但 `actions.ts`/`viewSurfaces.ts` 仍会传递/处理 `tree`，尚未形成 RPC 层严格 Schema Translator。

### Task 21.3: Relational Widget Sub-View Bleeding
- **Odoo Drift**: In Odoo 19, One2many/Many2many fields often fail to include inline `<tree>` definitions in the XML. Instead of explicitly defining fallback logic, Odoo's OWL client heavily couples itself to the backend's default view resolution, causing massive N+1 RPC requests (`get_views` for every sub-model) and unpredictable UI rendering if the default list view contains heavy custom widgets.
- **SDK Remediation**: Mandate the Task 14.3 Priority Resolution Tree natively in the SDK. If no inline arch is provided, the SDK must enforce a lightweight `ArchFallbackGenerator` to prevent catastrophic N+1 RPC cascades when rendering deep relational grids.
- [ ] **进度：部分** — 已有 inline `subViews` → 本地 `viewRegistry` → 硬编码回退三级顺序（`FieldOne2many`/`FieldMany2many` + tests），但未接入后端 `get_views` Priority 2，硬编码回退尚未抽成 `ArchFallbackGenerator`（见 Task 14.3 / 20.4）。

### Task 21.4: Context Propagation Pollution (`active_id` vs `active_ids`)
- **Odoo Drift**: Odoo's backend action execution relies heavily on `active_id` and `active_ids` in the context. Over years of development, standard Odoo buttons and window actions inconsistently evaluate whether to pass a single ID or an array, often leading to backend Python `TypeError`s if a model expects `active_ids` but only receives `active_id`.
- **SDK Remediation**: Implement a Context Sanitizer in the `ActionManager`. When dispatching actions, automatically normalize `active_id` and `active_ids` to ensure both are present and correctly typed (array vs int) based on the current `RecordProxy` state, shielding the backend from its own ambiguity.
- [ ] **进度：部分** — 按钮执行与 client action URL state 已补齐 `active_id`/`active_ids`/`active_model`（`manager.ts`、`extensions/pure.ts` + tests），但 `ActionManager.doAction` 尚无统一 Context Sanitizer。

### Task 21.5: Global Services Registry Pollution (`env.services` coupling)
- **Odoo Drift**: Odoo 19's OWL client tightly couples components to a global `env.services` namespace (e.g. notifications, RPC, actions). This prevents standard Dependency Injection (DI), blocks clean isolated component testing, and prevents runtimes from being cleanly embedded in third-party micro-frontends.
- **SDK Remediation**: Enforce a strict Dependency Injection (DI) bus via standard framework primitives (e.g. Vue `provide`/`inject` or React context) mapping client services to local DI boundaries instead of relying on any global window-level pollution.
- [ ] **进度：部分** — `ActionManager` 通过 Vue `provide/inject` 注入，多个组件已 `inject`；但 dialog/notification 仍为直接 import 单例，`router`/`session` DI key 仅声明未 provide。

### Task 21.6: WebBus / Longpolling Core Messaging Standardization
- **Odoo Drift**: Odoo's native WebSocket bus (`bus.bus`) carries highly complex and historically volatile JSON notification envelopes. Instead of a messy client-side fallback array, this must be integrated into a unified realtime dispatching layer.
- **SDK Remediation**: Build our standard `OdooBusClient` to serve as the unified real-time protocol foundation. All Odoo bus channels (`mail.record.thread`, `mail.box`) must be mapped dynamically to standard, type-safe events, providing the backbone for standard live chatter and messaging.
- [ ] **进度：部分** — `OdooBusClient` 已实现 WebSocket URL、重连、订阅帧、通知分发与单测；但订阅通道仍硬编码 `res.partner`/`mail.channel`，未做 `mail.record.thread`/`mail.box` 动态通道映射与负载格式适配。

### Task 21.7: Dynamic Asset Bundling CSS/JS Pollution (`/web/assets` bundle loading)
- **Odoo Drift**: The Odoo backend dynamically bundles and injects compiled script/style tags into the browser DOM at runtime based on active database modules. This results in global namespace collisions, unmanageable CSS stylesheet cascades, and memory leaks.
- **SDK Remediation**: Establish a rigid, client-controlled modular asset pipeline. All style variables and layout components must be compiled Ahead-Of-Time (AOT) and scoped to the host workspace application, isolating external asset injections inside isolated Shadow DOM boundaries or scoped namespaces.
- [ ] **进度：部分** — addon 资产经 Vite AOT 打包，`assets_runtime`/`assets_custom` 通道与加载顺序受控；但仍 `include web.assets_web` 全局注入 Odoo 样式，主机应用全局 import CSS，无 Shadow DOM/作用域样式隔离。

### Task 21.8: Localized Currency/Float Cache Drifts (Locale String Pollution)
- **Odoo Drift**: Odoo 19 widgets often format floats based on active user locales (e.g. `1.000,50` vs `1,000.50`) and cache these formatted strings directly in the active record transactional dictionary, resulting in downstream float-to-string write exceptions during database RPC updates.
- **SDK Remediation**: Enforce a strict separation of presentation and transactional values. The active `RecordProxy` must strictly store pure JavaScript types (`Number`, `Date`, `Boolean`) inside its transactional cache, while localized formatting utilities format values on-demand only at the visual renderer border.
- [x] **已实现** — `RecordProxy` 只保存原始值/dirty changes；本地化格式仅在只读渲染边界进行（`numeric.ts`、`OdooEcosystemWidgets.ts`），字段 parse/format 为纯数值转换（`fields.ts`）。（按服务端 `dp` 精度取整仍属 Task 12.3）

---

## 💬 Phase 22: Collaborative Enterprise Chatter & Mail Thread Engine

*(Collaborative messaging, internal notes, followers, and activity logs are not optional addons—they are the heartbeat of the Odoo Enterprise UX. This phase establishes the Discuss and Chatter engine as first-class, core standards of our SDK client.)*

### Task 22.1: Standard Record-Level Chatter Widget (`oe_chatter`)
- [x] Build a high-performance, responsive Vue-runtime chatter widget mapping to the `<div class="oe_chatter">` tag. (`OdooChatter.ts` + `FormRenderer.ts` + test)
- [ ] Support three standard functional tabs: "Send Message" (email to followers), "Log Note" (internal metadata notes), and "Schedule Activity". **部分**：Composer 已提供消息/备注两个 tab，Activities 支持新增/完成；但 RPC 依赖 `record.env.rpc`，真实 `RecordProxy` 无 `env`，`message_post`/`mail.activity.create` 后端路径尚未接通。
- [ ] Support real-time follower listing (`mail.followers`) and follower additions/removals. **部分**：仅实现当前用户关注切换（`message_subscribe`/`message_unsubscribe`），无 follower 列表及其他关注者增删。

### Task 22.2: Standard Discuss Dashboard Workspace (`mail.box` Client Action)
- [ ] Implement a full-viewport, beautiful Discuss workspace containing three key panels: **未实现**（当前 `OdooCollaborationDock` 的 discuss tab 仅为占位文本）
  - Sidebar: Direct Messages (DMs), channels, group channels, and unread badges.
  - Chat Area: Infinite-scroll message thread list with user avatars, hover reaction triggers, and markdown formatting.
  - Control Box: Rich-text messaging inputs supporting file drops and user mentions (`@`).

### Task 22.3: Unified Live Bus Notifications Routing
- [ ] Wire our standard `OdooBusClient` to the global notification state. Real-time messages broadcasted via Odoo's backend bus must dynamically pop up in-app notification toasts and increment the top-bar unread counter badges. **部分**：bus 订阅回调已调用 `addNotification`，通知 store 驱动 `unreadCount` 与顶部徽标；但通道硬编码、假定负载含 `e.message`，尚无统一类型安全事件映射。

### Task 22.4: Native `ir.attachment` Upload & Drag-and-Drop Pipeline
- [ ] Implement native drag-and-drop file attachment uploads integrated directly within the `oe_chatter` notes box and discuss editor. **未实现**：chatter/discuss 无拖拽上传；仅图片字段有 `ElUpload` 适配器。
- [ ] Support uploading blobs dynamically via the standard Odoo ORM `create` endpoint mapping to the `ir.attachment` model, showing inline progress indicators and file type icons. **未实现**。

### Task 22.5: QWeb WYSIWYG HTML Template Editor Widget (`FieldHtml` / `widget="html"`)
- [x] Build a standard, rich-text/WYSIWYG HTML template editor widget (`FieldHtml`) inside the `@odoo/vue-runtime` widget registry. (Tiptap `useEditor`/`EditorContent` + `html` widget 注册 + test)
- [x] Support dynamic placeholder insertion (e.g. `${object.partner_id.name}` or modern Jinja-like Odoo syntax) dynamically populated from the active model's fields, allowing administrators to visually design Email Templates (`mail.template`). (字段下拉生成并插入 `${object.<field>}` + test)
- [ ] Implement robust HTML sanitization and entity encoding to ensure standard-compliant document structures before ORM commit. **未实现**：无 DOMPurify/清洗依赖，预览直接使用 `innerHTML`。

### Task 22.6: Dynamic QWeb Live Previewer & Code View Toggle
- [ ] Implement a dual-mode Editor view allowing advanced users to toggle between visual WYSIWYG editing and raw QWeb/HTML code views. **未实现**：`FieldHtml` 仅有 edit/preview 两个 tab，无源码编辑模式。
- [ ] Integrate our local AOT `QWebCompiler` to compile the active editor's HTML/QWeb template code against the current `RecordProxy` state in real-time, displaying a pixel-perfect, side-by-side live email/report preview before saving. **部分**：预览仅做简单占位符正则替换，未调用 `QWebCompiler` 或并排实时编译预览。

---

## ✅ Phase 23: Shell Surface Replacement & Native Runtime Reuse (Completed)

> Scope: replace only `shell_surface` (chrome, layout, theming, dialog framing) while depending on Odoo's native web runtime identity-stable. Verified on Odoo 20.0 container + Playwright Chromium (commit `a868769`).

### Task 23.1: Odoo Addon Progressive Shell Takeover
- [x] `addons/webclient_vue` subclasses `web.controllers.home.Home.web_client`, serves `webclient_vue.webclient_shell`, and stamps `X-WebClient-Shell`; unsupported routes/surfaces hand off non-stickily to native Odoo via `?webclient=odoo`.
- [x] `ShellSurface` + `shellRegistry` progressively replace 6 surfaces: `chrome.navbar`, `chrome.app_switcher`, `chrome.control_panel`, `chrome.workspace`, `chrome.dialogs`, `chrome.login_portal`; missing/unsupported ones render `NativeFallbackNotice` or hand off to native shell.
- [x] Real addon extension paths: `window.odooWebclientVue` registration bridge (fields/views/renderers/actions/view widgets/shell surfaces/bus/action/dialog) mirrored on `window.odoo.webclientVue`; `webclient_vue.assets_custom` scripts run as real Odoo modules.
- [x] Runnable Vue-authored addon example `addons/webclient_vue_ux_demo` (Element Plus `ElTour` spotlight tour registered as client action 120 via `assets_custom` + bridge).

### Task 23.2: Native Odoo Web Runtime Reuse (No Reimplementation)
- [x] `webclient_vue.assets_runtime` reuses `web.assets_web` with only `web/static/src/main.js` and `web/static/src/start.js` removed, loading the real `odoo.loader`/`odoo.define` and native modules without auto-mounting the native WebClient.
- [x] Shell template script order is `webclient_vue.assets_runtime` → `webclient_vue.assets_custom` → Vite Vue module; inline bootstrap queue only, no `odoo.define` shim.
- [x] Native identities preserved and exposed via `window.odooWebclientVue.runtime` (`available`, `loader`, `require`, `has`, `owl`, `registry`, `env`, `session`): `@odoo/owl`, `@web/core/registry`, `@web/env`, `@web/core/utils/patch`, `@web/core/templates`, `@web/model/relational_model/relational_model`.
- [x] Native session ownership: `@web/session` consumes inline `__session_info__`, `@web/core/user` and `@web/core/currency` own user/currency data; Vue side reconstructs session from those native exports (`apps/web-client/src/odooRuntime.ts`, `auth/state.ts`).
- [x] Native extension baseline remains intact: real registry (`add/get/remove`) and `patch` available; Vue-authored components live under new registry keys and do not re-identify substrate classes.

### Task 23.3: Verification Snapshot (Real Odoo 20.0 Container)
- [x] Unit tests: 300 passed (`@odoo/sdk` 76, `@odoo/vue-runtime` 162, `web-client` 62); `npm run build` and `npm run check:addon` pass (`assets/index-D34FPbH1.js` + 1 CSS).
- [x] Native Odoo `HttpCase` (`--test-tags /webclient_vue`): 10 tests, 0 failed, 0 error(s); asserts runtime bundle without `main.js`/`start.js`, no `odoo.define` shim, native module definitions present, asset order, shell takeover/handoff.
- [x] Real-browser Playwright against `http://localhost:8079` (`odoo_vue`): 14/14 runtime reuse checks (811 native modules, OWL/registry/env/session identity, real-loader custom asset, native `?webclient=odoo` boot), 16/16 progressive-shell regression checks, 25/25 interaction checks; zero console errors and zero failed requests.
- [x] Scope boundary documented (`AGENTS.md`, `docs/odoo-addon-deployment.md`): only `shell_surface` is replaceable; runtime substrate must stay identity-stable. Residual feasibility boundary: this prototype's Vue renderers/field widgets still perform view/field rendering, so OWL patches / `t-inherit` / widgets targeting native view/field classes are not yet mounted in the Vue render path; full mount-fidelity convergence is downstream work.
- [ ] CI automation / lint gate remains open (see Task 10.2; `npm run lint` fails on missing ESLint v9 config).

