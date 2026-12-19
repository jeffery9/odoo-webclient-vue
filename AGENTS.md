# 🌌 Odoo Semantic Compatibility SDK Workspace Protocol

`odoo-webclient-vue` is a **feasibility harness** for replacing only the Odoo webclient shell. This scope statement applies to this repository only; `webclient_next` in `rust-odoo` is a separate normative workstream. Its TypeScript SDK and Vue adapters witness interpretation of the Odoo data contract; they are not a production client implementation.

---

## 0. Normative Scope (read first)

The authoritative boundary:

- Replace only `shell_surface`: chrome, layout, theming, dialog framing.
- Depend on and preserve `runtime_substrate` identity-stable: OWL, registry, patch tool, services, QWeb compiler, ORM plugin, Odoo's own view/field classes.
- Keep both extension mounts working: `registry.category(kind).add(...)` and `patch(ImportedClass.prototype, ...)` on the class actually rendered.
- Support Vue-authored module components as an additive authoring path: register adapters under new registry keys, preserve Odoo descriptors/props/events/RPC semantics, and never replace or re-identify substrate classes. Native OWL extensions remain the compatibility baseline.
- Do not claim complete compatibility from code that merely executes. Shell conformance requires data-contract alignment plus substrate identity fidelity plus mount fidelity.
- `odoo-webclient-vue` has two responsibilities: (1) replace the shell using rich Vue ecosystem resources; (2) provide engineering support for Vue-authored Odoo client components (`webclient_vue.assets_custom` + `window.odooWebclientVue`). Prefer ecosystem reuse over bespoke UI primitives; production-grade SFC tooling is downstream work.

Concrete implementation is downstream work. This repository documents and verifies feasibility only.

---

## 1. Core Vision & Paradigm Split

We align with the **Odoo Semantic Contract** and treat Odoo's client runtime as the substrate a shell replacement must depend on, not as legacy to be replaced.

```text
                Odoo Client SDK (TypeScript)
                       │
      ┌────────────────────────────────┐
      │                                │
   Runtime                         Compiler
      │                                │
 RPC Runtime                     XML Compiler
 ORM Runtime                     QWeb Compiler
 Domain Runtime                  Domain Parser
 Context Runtime                 Expression Parser
 Action Runtime                  Modifier Parser
 Security Runtime                Search Compiler
      │                                │
      └────────────────────────────────┘
                       │
               Semantic IR (JSON / AST)
                       │
      ┌──────────────┼──────────────┐
      │              │              │
   Vue Runtime   React Runtime  Flutter Runtime
```

*   **The Semantic Contract (COMPATIBLE)**:
    *   ORM structures (`RelationalModel`, `Record`, `onchange`, `default_get`, dynamic cache).
    *   Odoo Domain DSL (AST, prefix expressions).
    *   Context merges & Evaluation expression runtime.
    *   Action dispatching (`doAction()`, Stack & Router sync).
    *   Modifiers (`attrs`, `states`, `readonly`, `invisible`).
    *   Search definition and grouping pipelines.
    *   QWeb directive semantics (`t-if`, `t-foreach`, etc. mapped to universal elements).
*   **The Native Runtime (PRESERVED IN A REAL SHELL REPLACEMENT; NOT REIMPLEMENTED IN THIS PROTOTYPE)**:
    *   OWL component model, template compilation and local rendering rules.
    *   Odoo registry categories, `env.services` and service identities.
    *   Odoo view/field classes and the patch tool that modules import to modify them.
    *   QWeb compiler and ORM plugin that realize the data contract.

---

## 2. Monorepo Directory Structure

The project is structured as a TypeScript monorepo under npm workspaces:

```text
odoo-client-sdk/
├── AGENTS.md               # Workspace Protocol (This File)
├── package.json            # Monorepo configuration (npm workspaces)
├── packages/
│   ├── sdk/                # Pure TypeScript SDK Core
│   │   ├── rpc/            # JSON-RPC, Session, Keep-Alive, Batching
│   │   ├── orm/            # RelationalModel, Record, Pinia-compatible reactivity
│   │   ├── domain/         # Domain AST Parser & Evaluator
│   │   ├── context/        # Context Evaluation & Expression Runtime
│   │   ├── action/         # ActionManager & Stack-router syncing
│   │   ├── arch/           # AOT XML Compiler (XML -> Semantic JSON IR)
│   │   ├── qweb/           # QWeb AST Parser & IR Generator
│   │   └── extensions/     # Framework-free extension admission rules
│   ├── vue-runtime/        # Vue-specific rendering & Composables layer
│   │   ├── composables/    # useRecord, useCollection, useAction
│   │   ├── components/     # FieldRenderer, ViewRenderer, shell.ts, OdooDialog
│   │   └── registry/       # Component-Based Widget Registry
│   └── react-runtime/      # (Planned) React-specific rendering layer
├── apps/
│   └── web-client/         # Vue reference SPA client application
├── addons/
│   ├── webclient_vue/      # Real Odoo 20 module serving the built Vue shell
│   └── webclient_vue_ux_demo/ # Reference addon using assets_custom + bridge
└── docs/                   # Deployment, verification and design notes
```

---

## 3. Core Architectural Paradigms

> 🚨 **First Principle (第一原则) — Pure Semantic Compatibility (纯粹语义兼容契约)**
> The prototype's working principle is **Pure Semantic Compatibility as feasibility evidence**. It does not reimplement OWL, native DOM mutation machinery, or Odoo service structures; it reads field types, schemas, actions and modifiers via standard Odoo APIs and compiles them into framework-agnostic Semantic IR. A production shell replacement must not remove or re-identify those Odoo runtime pieces: it must depend on them and keep them identity-stable so module bundles still resolve and patch the classes actually rendered.

### A. First-Class DSL Compilers & Runtimes
Odoo's Custom DSLs are compiled to a standard, framework-agnostic **Semantic IR** (JSON) before reaching the presentation layer:
1.  **Domain Compiler**: Parses prefix domain arrays into an AST for client-side local evaluation (`ast.evaluate(context)`) and standard RPC normalization.
2.  **Expression Compiler**: Evaluates Odoo contextual python expressions (e.g., `company_id == current_company`) in JS.
3.  **QWeb & XML Compiler**: Translates Odoo View XML and QWeb nodes to an Intermediate Representation (`IfNode`, `ForNode`, `FieldNode`). Client runtimes never parse raw XML.

### B. Reactive & DI-Driven Integration
*   **Reactive ORM**: State tracking is delegated directly to the rendering framework's reactivity core (e.g. Pinia, reactive primitives). No heavy, redundant custom model dirty-trackers.
*   **Dependency Injection (DI)**: SDK services (notifications, dialogs, router) are mapped to standard DI mechanics (such as Vue `provide()` / `inject()`), ensuring clean architectural boundaries.

### C. Application Separation & Metadata-Driven Semantics
*   **Separation of Tests**: All app modules (such as `apps/web-client`) must physically separate test suites from production source code. Production source code belongs strictly under the `src/` directory, while all unit, integration, and E2E tests belong in a dedicated sibling `tests/` directory to prevent compilation and build layout contamination.
*   **Zero Hardcoded Demo Data (绝对铁律 & 动态数据驱动准则)**: Under NO circumstances are hardcoded mock/demo data arrays, dummy communication lists, or faked fallback stubs (e.g. falling back to hardcoded strings like `'sale.order.line'` or static default models/schemas) permitted inside production or core rendering source files. All production/business source files must remain strictly metadata-driven and dynamically bound. Falling back to hardcoded values is strictly prohibited; all configurations, models, and parameters must be dynamically resolved from the active Odoo API context, emitting a clean developer exception/validation boundary if the environment parameters are missing. Hardcoded mock/demo data is strictly restricted to unit and integration testing suites under `tests/` directories to facilitate TDD/unit testing. Relational widgets (e.g. Odoo `<searchpanel>` fields like `category_id` or `user_id`) must resolve their options dynamically from the active Odoo database via ORM `search_read` pipelines, falling back to empty state representations if unconnected, while retaining test mock data strictly in test files under `tests/`.
*   **On-Demand Sidebar SearchPanel**: SearchPanel filters must strictly be rendered on-demand. The layout checks the compiled XML AST of the active action's search view (`searchArch`), mounting and displaying the sidebar filters if and only if a `<searchpanel>` node is explicitly declared.

### D. Vue Ecosystem Widget Integration & Adapter Design
We decouple Odoo field-rendering logic from any rigid presentation layer using a **Component-Based Widget Registry** (`componentRegistry` inside `@odoo/vue-runtime`):
1.  **Strict Adapter Contract**: Third-party Vue components (such as Element Plus, ECharts, or custom Tailwind elements) are encapsulated into light "adapter shells" that accept Odoo-standard props: `record` (RecordProxy), `name` (field name), `readonly` (boolean), and `options` (custom view parameters).
2.  **Explicit View Def Extraction & Widget Binding**: Client rendering engines (`FormRenderer` and `ListRenderer`) extract field elements directly from parsed XML view definitions (arch AST). They resolve and bind them to the appropriate widget components dynamically by calling `resolveFieldWidget(name, record, nodeAttrs, viewType)`. This resolution validates compatibility using strict contract whitelists (`WIDGET_COMPATIBILITY_MAP`) matching the view def's `widget` attribute against the underlying model's field type metadata, issuing warnings and falling back to native defaults when incompatible to ensure front-end stability.
3.  **Zero-DOM Reactivity**: Modifying field values inside widgets is performed exclusively through the reactive `RecordProxy.set(name, value)` method, automatically triggering downstream dependencies, modifer evaluations, and backend onchanges without manual DOM manipulation.
4.  **Strict Style Alignment**: When integrating Vue community/third-party components (such as Element Plus, ECharts, VuePivottable, or date pickers), their visual styling, themes, border-radius, and typography MUST be customized to align seamlessly with Odoo's corporate branding (e.g., Primary Purple `#714B67`, Secondary Teal `#01A299`, light gray borders `#e2e8f0`) and the global aesthetics of the `web-client`. Custom CSS variables or scoped style overrides should be applied to completely eliminate mismatched default styling.
5.  **Strict Component Composition Pattern (组合模式 - 绝对禁止重新发明轮子)**: Structural layout elements appearing in views—such as `<group>`, `<notebook>`, `<page>`, `<field>`, and the chatter panel `.oe_chatter`—must never be implemented as monolithic, custom inline HTML/DOM structures in core rendering engines. They must strictly follow the Composition Pattern (组合模式) to reuse decoupled, modular Vue components (e.g. `OdooNotebook`, `OdooChatter`, `OdooDialog`, or registered field widgets). High-level renderers (such as `FormRenderer` and `ListRenderer`) must act purely as orchestrators, assembling these atomic reusable components together via standard reactive bindings.

### E. Semantic Purity & Legacy Drift Isolation (The Supreme Principle)
During Odoo's 20+ years of rapid, multi-generational evolution (from OpenERP through OWL transition), legacy compatibility compromises and framework migrations have inevitably led to entangled, compromised, or drifted client-side semantic behaviors. 
1.  **Treat Drift as Anomaly, Not Norm**: We explicitly refuse to normalize or hardcode legacy architectural drifts into our core SDK logic. The SDK's AST compilers, context evaluations, and communication pipelines must represent **pure, elegant, and standard Odoo Client Semantics** in their highest architectural form.
2.  **Encapsulated Exception Boundaries**: Any necessary workaround to support legacy Odoo server quirks or "compromised" view syntax must be strictly isolated inside dedicated **Compatibility Adapters** or encapsulated **Exception Handlers** with explicit developer logging, keeping the main core SDK runtime pure, traceable, and pristine.

### F. Pure Semantic Compatibility (纯粹语义兼容契约)
The prototype's SDK is anchored on **Semantic Compatibility** as a feasibility witness, not as a replacement for Odoo's runtime:
1.  **Headless UI Surface**: The experimental shell contains no hardcoded fields or native representation rules.
2.  **Metadata-Driven Resolution**: Field definitions, schema properties and layout modifiers are fetched from Odoo APIs and compiled into Semantic IR.
3.  **Semantic Contract Mapping**: XML nodes are compiled to a universal Semantic IR and mapped to abstract primitives (`OdooNotebook`, `OdooPage`, `OdooChatter`) to demonstrate contract interpretation.
4.  **Production Boundary**: A real shell replacement must keep OWL, registry, patch, services, QWeb compiler, ORM plugin and Odoo view/field classes loaded and identity-stable; Vue primitives may be added under new registry keys but must not sever module `modify_mount` patches.

---

## 4. Environment & Command Pipeline

-   **Runtime Environment**: Node.js `v24.x.x` (ESM native), npm `11.x.x`
-   **Core Commands**:
    *   Initialize packages: `npm install`
    *   Build complete workspace: `npm run build`
    *   Run test suite (Vitest, 296 tests across all workspaces): `npm run test`
    *   Static analysis / Linting: `npm run lint` (ESLint & Prettier)
    *   Build addon static bundle and validate it: `npm run build:addon`, `npm run check:addon`
    *   Tests must be updated alongside implementation (TDD loops).

---

## 5. Odoo Addon Deployment Mode & Extension Admission

`addons/webclient_vue` is a real Odoo 20 module that replaces the QWeb page rendered by
`web.controllers.home.Home.web_client` while keeping Odoo's databases, sessions,
authentication, CSRF, menus, actions and ORM routes. Build it with `npm run build:addon`
and validate with `npm run check:addon`. See `docs/odoo-addon-deployment.md`.

**Primary deployment topology:** install `webclient_vue` into Odoo so the Vue shell is
served from Odoo's own HTTP port/origin (no separate app server or extra port; session,
CSRF, menus and RPC are shared). Running the standalone `apps/web-client` app is optional
and is intended for local development, preview or decoupled frontend deployments.

In addon mode the Vue client reads `window.odoo.__session_info__` and `window.odoo.csrf_token`
instead of showing the standalone login portal. An unauthenticated deep link redirects to
Odoo's native `/web/login?redirect=...` and returns to the original Vue route after login.
Logout calls `/web/session/destroy` and returns to `/web/login` with no Vue mount.

Other addons may publish JS scripts in the `webclient_vue.assets_custom` bundle
(demo example: `addons/webclient_vue_ux_demo/static/src/js/spotlight_tour.js`) and register
Vue-side extensions through the bounded `window.odooWebclientVue` registry surface:
`registerField`, `registerView`, `registerRenderer`, `registerAction`,
`registerViewWidget`, `registerShellSurface`, `shell.*` (`has`, `register`,
`fallbackToNative`, `surfaces`), `onBusEvent` / `emitBusEvent`, `vue` (host Vue runtime
and `h`), `action.*` (`doAction`, action handlers) and `dialogService`. The bridge is
mirrored on `window.odoo.webclientVue`. The shell loads `webclient_vue.assets_runtime`
(`web.assets_web` with `web/static/src/main.js` and `web/static/src/start.js` removed),
so Odoo's real `odoo.loader`/`odoo.define` and native runtime modules (`@odoo/owl`,
`@web/core/registry`, `@web/env`, services, QWeb templates, ORM and view/field classes)
are loaded identity-stable without auto-mounting the native Web Client. The bridge
exposes these through `window.odooWebclientVue.runtime` (`available`, `loader`, `require`,
`has`, `owl`, `registry`, `env`, `session`); custom asset scripts execute through the real
loader and may use standard Odoo module imports/requires. `@web/session` consumes
`odoo.__session_info__` and `@web/core/user`/`@web/core/currency` own the user/currency
fields, so the Vue shell reconstructs its session state from those native exports. The
mounted UI runtime remains Vue and does not mount native OWL templates/widgets.
`registerVueShellSurfaces()`
runs before the bridge flushes queued addon registrations, so addon overrides win.
Framework-free admission rules live in `packages/sdk/src/extensions/` (extension contract
table, closed bus events, action/report handlers, view descriptors, field widget
resolution order, action dialog/controller stack helpers).

---

## 6. Supreme Agent Alignment (ChatGPT & Gemini CLI Protocol)

*   **ChatGPT (Principal Architect)**: Controls decisions regarding the SDK API boundaries, compilation targets of Semantic IR, and architectural convergence.
*   **Gemini CLI (Execution Agent)**: Autonomously carries out TDD loops, writes and refactors modules in parallel, executes AST compilers, and preserves strict type safety. Always update corresponding tests with implementation.

---

## 7. Web Client Replacement Details & Native Verification

* All global UI CSS lives in `apps/web-client/src/styles.css` (imported from `main.ts`), Font Awesome is bundled from npm; do not put app styles back into `index.html`, the addon shell does not read it.
* Addon mode parses Odoo 20 URL paths (`/odoo/...`, `/scoped_app/...`, legacy `/web#...`) with `parseOdooLocation` / `buildOdooPath` in `packages/sdk/src/action/router.ts`, keeps browser history in sync, and restores action/record/view on reload.
* The shell template carries native PWA head tags (`manifest`, `apple-touch-icon`, `theme-color`) and `odoo.reloadMenus` / `odoo.loadMenusPromise`, plus the script order `webclient_vue.assets_runtime` -> `webclient_vue.assets_custom` -> Vite Vue module. No `odoo.define` shim is shipped: addon extension scripts use the real native loader, and `webclient_vue.assets_runtime` must keep `web/static/src/main.js` / `start.js` removed so only the Vue shell mounts. Native runtime identity is exposed at `window.odooWebclientVue.runtime`; browser checks assert `@odoo/owl`, `@web/core/registry`, `@web/env` and other substrate modules via `odoo.loader.require`, and that `@web/session` / `@web/core/user` / `@web/core/currency` still hydrate the Vue shell session with zero console errors.
* Shell regions are replaced progressively through `ShellSurface` + `shellRegistry`:
  `apps/web-client/src/shell/surfaces.ts` registers `chrome.navbar` (`NavbarSurface`),
  `chrome.app_switcher`, `chrome.control_panel` (`ControlPanel`), `chrome.workspace`
  (`MainWorkspace`), `chrome.dialogs` (`OdooDialogOutlet`) and `chrome.login_portal`.
  An absent component or missing core surface renders `NativeFallbackNotice` / hands
  the route to the native shell.
* Shell chrome lives in `shell/NavbarSurface.ts` (company switcher, developer debug
  menu, notifications, activity center, profile/logout); dialogs render through the
  `chrome.dialogs` outlet (`OdooDialogOutlet`), app switching through `AppSwitcher`.
  Breadcrumbs in `layout/ControlPanel.ts` fall back to `activeAction.name` on deep
  links that have no selected menu.
* `MainWorkspace` resolves views via `resolveViewSurface` and registered client
  actions via `resolveClientActionSurface`; implemented action types are
  `ir.actions.act_window`, `ir.actions.client`, `ir.actions.report`,
  `ir.actions.server` and `ir.actions.act_window_close`. Other action types (for
  example `ir.actions.act_url`) render `NativeFallbackNotice`
  (`reason: 'unimplemented-action-type'`) and hand off to native Odoo. Native
  handoff uses `?webclient=odoo` with `X-WebClient-Shell: odoo` and is not sticky:
  returning to `/odoo` or `/web` restores the Vue shell.
* Real-container verification uses the Docker Compose stack served at
  `http://localhost:8079` (admin/admin) plus the demo addon
  `webclient_vue_ux_demo` (client action 120), driven with host Playwright Chromium
  against the built addon bundle. The demo addon's root menu uses sequence `600`
  (after native Apps at 500) because Odoo's native `_loadDefaultApp()` picks the
  first root menu; a lower sequence breaks `/web?webclient=odoo` with an
  `actions` registry `KeyNotFoundError`.
* Native Odoo tests for the addon live in `addons/webclient_vue/tests/test_webclient_vue.py` (`WebClientVueShellTests`, run with `--test-tags /webclient_vue`). Native Hoot suites run from `/web/tests?...`; the `odoo:20.0` container lacks Chrome and linux64 Chrome crashes under arm64 emulation, so drive the same Hoot URL with host Playwright Chromium after `/web/session/authenticate`.
