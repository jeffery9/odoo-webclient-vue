# Odoo Semantic Compatibility SDK - Architecture Specification

This document details the architecture of `odoo-webclient-vue` as a feasibility harness. It is not a production client implementation. The scope stated here applies to `odoo-webclient-vue` only, not to the separate `webclient_next` normative workstream in `rust-odoo`.

**Normative scope.** Only the webclient shell surface (chrome, layout, theming, dialog framing) is replaceable. A conforming replacement must depend on and preserve OWL, registry, patch, services, QWeb compiler, ORM plugin and Odoo's own view/field classes identity-stable, with both `registry.add` and `patch` extension mounts intact. Where older sections contrast "SDK scope" with "rejected native implementation", read that as what this prototype does not reimplement — not as what a production shell should remove. Vue-authored module components are a second authoring path through new-key adapters; they do not replace OWL/patch mounts or substrate identities.

**Two responsibilities.** (1) Replace the shell using rich Vue ecosystem components (Element Plus, ECharts/`vue-echarts`, `vue-pivottable`, `frappe-gantt`, Leaflet, Tiptap, VueDatePicker) wrapped behind Odoo contracts. (2) Provide engineering support so Odoo modules can author Vue client components via the `webclient_vue.assets_custom` asset bundle and the `window.odooWebclientVue` bridge. Shell takeover is progressive: native Odoo remains the baseline and any shell surface, view type or client action without a Vue implementation is served by Odoo's native Web Client (`?webclient=odoo`). See `docs/odoo-addon-deployment.md` for the engineering path and takeover contract; production-grade SFC tooling is downstream work.

---

## 1. Core Architecture Vision
The Odoo Semantic Compatibility SDK is a framework-agnostic, pure TypeScript implementation of Odoo's core server semantics. Its design is guided by a single, uncompromising vision:

> **更快 (Faster), 更小 (Smaller), 更好 UX (Better UX)**

### Our Core Architectural Philosophy
1.  **更快 (Faster):** Eliminate client-side runtime XML parsing, dynamic view inheritance computation, and redundant DOM recalculations. Compile Odoo views AOT into flat, optimized JSON Semantic IR, utilizing reactive MVVM bindings for instantaneous view transitions and 0-ms state synchronization.
2.  **更小 (Smaller):** Keep core bundles pure and free of unnecessary dependencies. Zero legacy Bootstrap or heavy third-party framework overhead; let renderers adapt to native host framework micro-runtimes (like light Vue 3 render loops).
3.  **更好 UX (Better UX):** Reject Odoo's desktop-only, clunky legacy interfaces. Build mobile-first, high-fidelity responsive components that align with modern web standard accessibility, featuring smooth transitions, touch-friendly layouts, and beautiful typography.

---
### A. Semantic Contract (Compatible) vs. Implementation (Rejected)

| Category | Semantic Contract (SDK Scope) | Native Runtime (not reimplemented in prototype; preserved in production) |
| :--- | :--- | :--- |
| **ORM** | Active-record properties, caches, transactional dirty checks, bulk loads, server-side dynamic `onchange` / `default_get` RPC pipelines. | Legacy model classes with heavy class-based state managers, local record caches fighting local DOM states. |
| **DSLs** | Evaluating prefix Odoo domains, dynamic Python-like Context Expressions, active Modifier parsing (`attrs`). | Complex local state machines, custom runtime context evaluators coupled with visual OWL components. |
| **Views** | Structural parsing of Odoo layout XML and template attributes (Form, List, Search). | Parsing XML at runtime in the client, applying view inheritance on the browser, compiling templates dynamically. |
| **QWeb** | Directive execution semantics (`t-if`, `t-foreach`, `t-set`, `t-call`). | Running Odoo's client-side QWeb template engines or compiling XML directly into OWL Component Templates. |

---

## 2. System Layering (Runtime & Compiler Split)

The architecture is split cleanly into a **Compiler Layer** (responsible for translating Odoo's string/XML DSLs into structured Intermediate Representations) and a **Runtime Layer** (responsible for state evaluation, ORM logic, and RPC execution).

```text
                               Odoo Server
                                    │
                                 JSON-RPC
                                    │
    ┌───────────────────────────────▼───────────────────────────────┐
    │                       Odoo Client SDK                         │
    │                                                               │
    │    ┌─────────────────────────────────────────────────────┐    │
    │    │                  Compiler Layer                     │    │
    │    │                                                     │    │
    │    │  XML View Compiler      ──►  Semantic JSON IR       │    │
    │    │  QWeb AST Parser        ──►  Intermediate ASTs      │    │
    │    │  Domain & Expr Parser   ──►  Static AST nodes       │    │
    │    └─────────────────────────────────┬───────────────────┘    │
    │                                      │                        │
    │    ┌─────────────────────────────────▼───────────────────┐    │
    │    │                   Runtime Layer                     │    │
    │    │                                                     │    │
    │    │  RPC client (Keep-Alive, merging session context)   │    │
    │    │  ORM state engine (Reactive RelationalModel, proxy) │    │
    │    │  Action Stack & Router Synchronization              │    │
    │    └─────────────────────────────────┬───────────────────┘    │
    └──────────────────────────────────────┼────────────────────────┘
                                           │
                                     Semantic IR
                                           │
                    ┌──────────────────────┴──────────────────────┐
                    ▼                                             ▼
        ┌───────────────────────┐                     ┌───────────────────────┐
        │   Vue Runtime Layer   │                     │  React Runtime Layer  │
        │                       │                     │                       │
        │   Composable Hooks    │                     │   Functional Hooks    │
        │   Component-Based     │                     │   Component-Based     │
        │   Widget Registries   │                     │   Widget Registries   │
        └───────────────────────┘                     └───────────────────────┘
```

---

## 2.1 Workspace Layers: SDK, Vue Runtime, Web Client & Addons

This repository is a four-layer feasibility harness. The layers separate **semantic contracts** from **Vue rendering**, **shell composition** and **Odoo server deployment**. Odoo's native client runtime (`@odoo/owl`, `@web/core/registry`, `@web/env`, services, QWeb compiler, ORM plugin and Odoo's own view/field classes) is **not owned by any of these layers**: it is the identity-stable substrate loaded alongside the shell and must remain unpatched in identity.

### Responsibility matrix

| Layer | Workspace / path | Owns | Consumes | Must not |
| :--- | :--- | :--- | :--- | :--- |
| **SDK** | `packages/sdk` (`@odoo/sdk`) | Framework-free semantic core: JSON-RPC client, session & bus, Domain parser/evaluator, Context & Python-like expression runtime, Modifier compiler, reactive `RecordProxy`/field serializers/onchange cache, ActionManager & router helpers, Arch/QWeb Semantic IR compilers, framework-free extension admission rules. | Odoo server JSON-RPC endpoints and metadata only. | Import Vue or app/addon code; hardcode business/demo data; replace or re-identify Odoo's native runtime classes. |
| **Vue Runtime** | `packages/vue-runtime` (`@odoo/vue-runtime`) | Framework-specific presentation runtime: `componentRegistry`, `rendererRegistry`, `viewWidgetRegistry`, `shellRegistry` primitives, composables (`useOdooField`, `useOdooRelationField`), view renderers (form/list/kanban/search/complex/QWeb), field & composite widgets, `OdooDialog`, `OdooNotebook`, `OdooChatter`, `OdooCollaborationDock`, DI helpers and closed event bus. | `@odoo/sdk` services and Semantic IR; host Vue runtime primitives. | Hardcode app-specific data or routes; own Odoo backend state; redefine Odoo runtime identities. |
| **Web Client (shell)** | `apps/web-client` | Vue 3 + Vite shell orchestrator: bootstrap, progressive `ShellSurface` regions (`chrome.navbar`, `chrome.app_switcher`, `chrome.control_panel`, `chrome.workspace`, `chrome.dialogs`, `chrome.login_portal`), browser history/URL sync, auth/session/company state, workspace action orchestration, ecosystem adapter registrations (Element Plus, ECharts, PivotTable, Leaflet, Tiptap, VueDatePicker), and the `window.odooWebclientVue` addon bridge plus `runtime` exposure. | `@odoo/sdk`, `@odoo/vue-runtime`, and (in addon mode) the native runtime exports exposed through the bridge; Vite build assets. | Mount or replace native OWL view/field classes; hardcode business data; contain core runtime reimplementations. |
| **Addons** | `addons/webclient_vue`, `addons/webclient_vue_ux_demo` | Odoo 20 server boundary and deployment adapter. `webclient_vue` inherits `Home.web_client`, serves the shell template, reuses `web.assets_web` as `webclient_vue.assets_runtime` (minus `main.js`/`start.js`), defines `webclient_vue.assets_custom`, forwards session/menus/CSRF/menus controller data, and stamps `X-WebClient-Shell` for progressive fallback. `webclient_vue_ux_demo` is an example consumer shipping plain-JS Vue components via `assets_custom` and `window.odooWebclientVue`. | Odoo 20 server/ORM/auth; `web.assets_web`; the built `apps/web-client` bundle installed into `addons/webclient_vue/static/webclient` by `scripts/build-addon.mjs`. | Touch Odoo core files; reimplement Odoo controllers, auth, sessions, menus or ORM; introduce a second Vue or OWL runtime. |

### Dependency direction

```text
Odoo 20 Server (database, auth, session, menus, actions, ORM/JSON-RPC)
        │
        ▼
addons/webclient_vue  ── serves shell template + asset bundles ──┐
        │                                                         │
        │   webclient_vue.assets_runtime = web.assets_web         │  webclient_vue.assets_custom
        │   minus main.js / start.js                             │  (other addons' plain-JS Vue components)
        ▼                                                         ▼
native Odoo runtime substrate                              window.odooWebclientVue bridge
(OWL, registry, env, patch, services, QWeb, ORM, views)     ▲
        ▲                                                   │
        └────────────── identity-stable on window.owl etc. ─┘
                                                            │
apps/web-client  ◄── static bundle built by scripts/build-addon.mjs
   │        │
   │        └──► packages/vue-runtime  (renderers, widgets, shell primitives, registries)
   │                       │
   └───────────────────────┴──► packages/sdk  (RPC, session, ORM, Domain/Context/Modifiers, Arch IR, action/router)
```

- **Import direction is one-way:** `sdk` has no workspace dependencies; `vue-runtime` depends on `sdk`; `web-client` depends on both; `addons` consume the built web-client bundle at packaging time and never import TypeScript sources directly.
- **Second authoring path:** custom addons ship plain JavaScript through `webclient_vue.assets_custom` and execute through the real `odoo.loader`, registering components under new registry keys via `window.odooWebclientVue` (or overriding a shell surface through `shellRegistry`). Native OWL `registry.category(kind).add(...)` and `patch(...)` extensions continue to target the identity-stable runtime baseline.
- **Build and validation boundary:** `scripts/build-addon.mjs` copies the Vite build into `addons/webclient_vue/static/webclient`; `scripts/check-addon.py` validates manifest/controller/template/asset order and shell ownership. Unit tests live per workspace under `tests/`; native Odoo `HttpCase` tests live under `addons/webclient_vue/tests/`.

---

## 3. The Data Compilation Pipeline (AOT Views)

To guarantee high performance and light bundle sizes, **raw XML is never parsed on the client runtime**. The view definition flows through an Ahead-of-Time (AOT) compiler pipeline:

```text
 Raw XML (Odoo Arch)
         │
         ▼
 [ XML Parser ]  ──► Parses standard tags (`<form>`, `<field>`, `<group>`)
         │
         ▼
 [ QWeb Compiler ]  ──► Compiles directives (`t-if`, `t-foreach`) into AST blocks
         │
         ▼
   Semantic IR (Universal JSON structure)
         │
         ▼
 [ Framework Renderer (e.g., Vue) ]  ──► Directly generates VNode trees
```

### Example Transformation

**Odoo View Input XML**:
```xml
<form>
    <field name="partner_id" widget="many2one"/>
    <t t-if="record.state == 'done'">
        <field name="date_done"/>
    </t>
</form>
```

**Compiled Semantic JSON IR**:
```json
{
  "tag": "form",
  "children": [
    {
      "tag": "field",
      "attrs": {
        "name": "partner_id",
        "widget": "many2one"
      }
    },
    {
      "tag": "t",
      "type": "if",
      "expr": "state == 'done'",
      "children": [
        {
          "tag": "field",
          "attrs": {
            "name": "date_done"
          }
        }
      ]
    }
  ]
}
```

---

## 4. Key Architectural Pillars

### A. Reactive ORM (Proxy-Based)
Instead of replicating a manual class-based state manager, the ORM wraps standard Javascript objects in **Reactivity Proxies** provided by the rendering framework's core (e.g., Vue's `reactive()` or signal primitives).
- Field getters and setters are intercepted via proxy traps.
- Computational fields (`compute/inverse` logic) and active client-side `onchange` dependencies are managed automatically via a dynamic **Watch Graph** hooked into the reactivity system.

### B. Dependency Injection (DI) Service Bus
All core client infrastructure elements (notifications, router services, action managers, standard modal dialog controllers) are mapped through standard **DI (Dependency Injection)** mechanisms (like Vue's `provide` and `inject` context boundaries). This maintains strict decoupling of the core TypeScript SDK logic from the presentation runtime.

### C. Framework-Independent Component Registry
UI widgets are registered via a lightweight lookup system:
```ts
// packages/vue-runtime/src/registry/index.ts
Registry.register('field', 'many2one', VueFieldMany2oneComponent);
```
The central view renderer maps structural Semantic IR nodes directly to component registry lookup calls (`resolve('field', node.widget)`), enabling third-party plugins to seamlessly inject custom components without changing core framework codes.

### D. Controller-less MVVM Architecture (Dumb Views, Smart Proxies)
We completely reject Odoo's legacy MVC pattern (Model -> Renderer -> Controller -> View) in favor of a streamlined MVVM approach:
- **Smart Proxies (ORM Sink):** All data mutations and Odoo `onchange` logic are pushed down into the `RecordProxy`. When a renderer adapter calls `record.set('field', value)`, the proxy instantly captures the dirty state and automatically triggers the requisite ORM RPC evaluations.
- **Dumb Presentation Views:** Advanced visual components (Gantt, Pivot, Map, Graph) function as purely reactive presentation adapters. They do not contain any business routing or controller logic. They simply emit generic interaction intents (e.g., `onSelectRecord`).
- **Workspace Orchestration:** Global navigation and view transition state (e.g., clicking a map pin to open a Form view) are managed entirely by the central `MainWorkspace` and Action Manager router. This decouples visual rendering from action state routing, eliminating the need for bespoke View Controllers.

---

## 5. Deployment as a Native Odoo Addon Module

**Two supported deployment modes:**

- **Mode A (recommended):** install `webclient_vue` into the Odoo server so the compiled Vue shell is served from Odoo's own HTTP port and origin. `/web`, `/odoo`, `/scoped_app`, the built static bundle, session cookies, CSRF tokens, menus and ORM RPC all share the same origin; no separate Node/static server or additional port is required.
- **Mode B (optional):** run the standalone `apps/web-client` app (for example the Vite dev server on `http://localhost:5173` with `VITE_ODOO_TARGET` proxy) for local development, preview or a decoupled frontend deployment. The `window.odooWebclientVue` bridge is installed in both modes, but standalone mode must load extension scripts itself rather than receiving `webclient_vue.assets_custom`.

See **[docs/odoo-addon-deployment.md](./docs/odoo-addon-deployment.md#two-deployment-modes)** for the full mode comparison and verification scope.

In production environments, the Compiled Web Client SPA can be packed and deployed directly as a native Odoo addon module. 

### A. Directory Structure
```text
my_custom_webclient/
├── __init__.py
├── __manifest__.py
│   # Manifest registers our static JS/CSS assets into Odoo asset bundles
├── controllers/
│   └── main.py  # Serves custom routing if needed
├── static/
│   └── src/
│       ├── js/
│       │   └── index-ClqcTrB4.js  # Compiled SPA assets
│       └── css/
│           └── index-style.css
└── views/
    └── templates.xml  # Embeds client mounting point (<div id="app">)
```

### B. Auto SSO Boot Sequence (Relative Host Mode)
Because the app is served from the same origin under the Odoo Addon directory, browser sessions and HttpOnly cookies (`session_id`) are automatically shared. 
1. Our configuration layer (`config.ts`) automatically detects `isOdooAddonMode() === true`.
2. The `main.ts` loader disables manual `isDevMode` config inputs and attempts passwordless relative authentication.
3. It directly triggers `/web/webclient/load_menus` using the current browser domain origin.
4. Odoo's web server authenticates the session automatically, bypassing the manual sign-in portal entirely and delivering a true seamless Single Sign-On (SSO) experience!

