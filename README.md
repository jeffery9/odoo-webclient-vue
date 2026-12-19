# Odoo Web Client Vue (`odoo-webclient-vue`)

[![Vitest Unit Tests](https://img.shields.io/badge/Vitest-300%2F300%20Passed-brightgreen)](https://github.com/jeffery9/odoo-webclient-vue)
[![Framework](https://img.shields.io/badge/Framework-Vue%203-4fc08d)](https://vuejs.org/)
[![Language](https://img.shields.io/badge/Language-TypeScript-blue)](https://www.typescriptlang.org/)
[![Odoo Version](https://img.shields.io/badge/Odoo-v20%20baseline-714B67)](https://www.odoo.com/)

English | [简体中文](./README.zh-CN.md)

`odoo-webclient-vue` is a **feasibility harness** for replacing only the Odoo webclient **shell**. It demonstrates that the shell surface (chrome, layout, theming, dialog framing) can be swapped while the Odoo client runtime remains the substrate a real replacement must depend on. Production implementation is deliberately out of scope and is left to downstream implementers.

Only the shell surface is replaceable. OWL, registry, patch, services, QWeb compiler, ORM plugin and Odoo's own view/field classes must remain loaded and identity-stable. The Vue renderers and ecosystem adapters here are proof-of-feasibility witnesses; they are **not** a complete Odoo Web Client implementation and do not claim shell conformance. Odoo modules may also author frontend components in Vue, but only as adapters registered under new registry keys that preserve Odoo descriptors/props/events/RPC semantics; native OWL `registry.add` / `patch` extensions remain the compatibility baseline.

## Two responsibilities

1. **Replace the Odoo webclient shell with rich Vue ecosystem resources.** Chrome, layout, theming, dialog framing and composite view UI are wrapped from existing Vue libraries rather than reimplemented: Element Plus (`ElInput`, `ElTable`, `ElTabs`, `ElSelectV2`, `ElPagination`, ...), `vue-echarts`/ECharts, `vue-pivottable`, `frappe-gantt`, Leaflet, Tiptap and `@vuepic/vue-datepicker`. App-layer registries (`componentRegistry`, `rendererRegistry`, `viewWidgetRegistry`) keep these adapters behind Odoo contracts without changing `@odoo/vue-runtime` defaults.
2. **Provide engineering support for Vue-authored Odoo client components.** Other Odoo addons can ship prebuilt Vue components through `webclient_vue.assets_custom` and register them via `window.odooWebclientVue` without modifying the core. See **[docs/odoo-addon-deployment.md](./docs/odoo-addon-deployment.md)** for the asset order, registry kinds, field props contract, boundaries and verification path.

Both responsibilities are feasibility witnesses; production-grade SFC build tooling and mass replacement of Odoo runtime classes remain downstream work. The guiding principle is to reuse the Vue ecosystem first and wrap it into Odoo-compatible contracts.

Shell takeover is **progressive**: Odoo's native Web Client is always the baseline. Each shell surface (`shellRegistry`) and each view/client-action capability is resolved at runtime; when Vue has an implementation it is used, otherwise that surface or route is handed to Odoo's native Web Client (`?webclient=odoo`) instead of rendering a stub. See [Progressive shell takeover](./docs/odoo-addon-deployment.md#progressive-shell-takeover).

---

## 📸 Screenshots

### 🔑 1. Enterprise-Grade Login & Synchronization Portal
The Odoo Enterprise Connect portal supports dynamic server endpoint selection, database discovery, and secure user synchronization directly to Odoo's JSON-RPC layers.

| Standard Dev Mode View | Compact Production Mode View |
| :---: | :---: |
| <img src="./docs/images/login-portal.png" width="400px" alt="Odoo Web Client Vue - Login Portal"/> | <img src="./docs/images/login-portal-compact.png" width="400px" alt="Odoo Web Client Vue - Compact Login Portal"/> |

### ⚏ 2. High-Fidelity Odoo Enterprise App Switcher
Features a highly responsive CSS grid overlay with name-derived, auto-generated gradients, quick search filter options, and seamless waffle-menu navigation connected to a live Odoo 19 instance.

<p align="center">
  <img src="./docs/images/app-switcher.png" width="800px" alt="Odoo Web Client Vue - App Switcher"/>
</p>

### ☰ 3. Dynamic Purchase Order List View & Navigation Sidebar
Showcases the unified List view rendering engine loaded with real Odoo 19 **`purchase.order`** (Requests for Quotation) columns, featuring multi-faceted filtering, group-by logic, direct categories sidebar navigation, and paginated record counters.

<p align="center">
  <img src="./docs/images/list-view.png" width="800px" alt="Odoo Web Client Vue - List View"/>
</p>

### ▭ 4. Live Purchase Order Creation Form View (FormRenderer)
Implements Odoo's classic `<sheet>` card view with advanced responsive CSS grid layouts, aligning `<group>` elements and auto-binding labels cleanly across all screen sizes for the live `purchase.order` model.

<p align="center">
  <img src="./docs/images/form-view.png" width="800px" alt="Odoo Web Client Vue - Form View"/>
</p>

### 🧩 5. Addon-Mode Vue Shell on Odoo 20.0 (Real Browser Captures)
Captured from the live Docker Compose stack (`http://localhost:8079`) after the `webclient_vue` addon takeover, with Odoo's native runtime loaded identity-stable behind the Vue shell.

| Vue shell home / app switcher | Apps kanban with real menus, icons and facets |
| :---: | :---: |
| <img src="./docs/images/shell-home-menu.png" width="400px" alt="Odoo Web Client Vue - Shell Home Menu"/> | <img src="./docs/images/shell-apps-kanban.png" width="400px" alt="Odoo Web Client Vue - Apps Kanban"/> |

| Customers list and search bar | Filters / quick-search dropdown |
| :---: | :---: |
| <img src="./docs/images/shell-customers-list.png" width="400px" alt="Odoo Web Client Vue - Customers List"/> | <img src="./docs/images/shell-search-filters.png" width="400px" alt="Odoo Web Client Vue - Search Filters"/> |

| User form with notebook tabs | Profile menu in the Vue navbar |
| :---: | :---: |
| <img src="./docs/images/shell-users-form.png" width="400px" alt="Odoo Web Client Vue - User Form"/> | <img src="./docs/images/shell-profile-menu.png" width="400px" alt="Odoo Web Client Vue - Profile Menu"/> |

### 🧩 6. Vue-Authored Addon Component & Native Fallback
`webclient_vue_ux_demo` ships a plain-JS Vue component through `webclient_vue.assets_custom`; the Element Plus `ElTour` runs over the Vue shell. Routes or surfaces without a Vue implementation still hand off to Odoo's native Web Client (`?webclient=odoo`) instead of rendering a stub.

| Spotlight tour (`ElTour`) from a Vue addon | Native Odoo Web Client fallback |
| :---: | :---: |
| <img src="./docs/images/shell-spotlight-tour.png" width="400px" alt="Odoo Web Client Vue - Spotlight Tour Addon"/> | <img src="./docs/images/shell-native-fallback.png" width="400px" alt="Odoo Web Client Vue - Native Fallback"/> |

---

## 🌟 Key Highlights & Architectural Advantages

*   **Controller-less MVVM Architecture**
    *   Eliminates complex django-like or backbone controller states.
    *   Uses reactive **`RecordProxy`** wrappers directly inside the host framework's reactivity engine (Vue reactive refs) as the physical data sink, achieving real-time data binding.
*   **Ahead-Of-Time (AOT) View Compilation**
    *   No heavy XML parser running in the user's browser.
    *   All raw Odoo XML views and QWeb templates compile cleanly into high-performance, structured JSON ASTs.
*   **High-Fidelity Odoo RNG Semantics**
    *   Implements `<sheet>` card layouts, `<header>` statusbar flow, and responsive nested `<group>` layouts using modern CSS Grid and automatic label bindings.
    *   Upgraded Odoo 19 inline Python modifier engines for fields (`invisible`, `readonly`, `required`).
*   **Advanced Analytics & Renderers Included**
    *   **Graph Renderer**: Responsive Bar, Line, and Pie charts using `echarts`.
    *   **Pivot Renderer**: Cross-tab drag-and-drop analytics using `vue-pivottable`.
    *   **Map Renderer**: Interactive map markers with automatic clustering powered by `Leaflet`.
    *   **Gantt Renderer**: Timeline task progress visualizations via `frappe-gantt`.
    *   **QWeb Renderer**: Dynamic evaluation of `t-if`, `t-foreach`, `t-esc`, and local scope bindings.
*   **Native Odoo Addon Compatibility**
    *   Can be compiled and placed inside a native Odoo module directory.
    *   Includes automatic Single Sign-On (SSO) context and CSRF token injection from the Odoo backend session, requiring **zero login configurations** when installed!

---

## 📂 Monorepo Structure

```
odoo-webclient-vue/
├── packages/
│   ├── sdk/                # @odoo/sdk — framework-free semantic core (RPC, session, ORM, Domain/Context/Modifiers, Arch/QWeb IR, actions)
│   └── vue-runtime/        # @odoo/vue-runtime — Vue renderers, widgets, registries, shell primitives, QWeb engine
├── apps/
│   └── web-client/         # Vue 3 shell orchestrator, ecosystem adapters, addon bridge, global styles
├── addons/
│   ├── webclient_vue/      # Odoo 20 addon: serves the Vue shell, reuses native runtime, publishes assets_custom channel
│   └── webclient_vue_ux_demo/ # Example addon: Vue component shipped via assets_custom + bridge
├── scripts/                # build-addon.mjs (Vite → addon static bundle), check-addon.py (manifest/template/bundle checks)
├── docs/                   # Deployment guide, verification report, screenshot gallery
├── TODO.md                 # Feasibility roadmap and progress board
├── QUICKSTART.md           # Step-by-step installation, compilation, and dev setup
└── ARCHITECTURE.md         # In-depth architectural design and layer responsibilities
```

### Layer responsibilities and relationships

| Layer | Path | Responsibility | Depends on |
| :--- | :--- | :--- | :--- |
| **SDK** | `packages/sdk` (`@odoo/sdk`) | Framework-agnostic semantic core: JSON-RPC/session/bus, Domain & Context/Expression/Modifier runtimes, reactive `RecordProxy` ORM, `ActionManager`/router, Arch/QWeb Semantic IR compilers and extension admission rules. | Odoo JSON-RPC only — never Vue or app code. |
| **Vue Runtime** | `packages/vue-runtime` (`@odoo/vue-runtime`) | Vue presentation runtime consuming the SDK: registries (`componentRegistry`, `rendererRegistry`, `viewWidgetRegistry`, `shellRegistry`), composables, view renderers, field/composite widgets, dialog/notebook/chatter primitives and DI/event bus. | `@odoo/sdk` + host Vue runtime. |
| **Web Client** | `apps/web-client` | Shell orchestrator: bootstrap, progressive `ShellSurface` regions, routing/history sync, session/company state, workspace action dispatch, Element Plus/ECharts/Tiptap/etc. adapters, `window.odooWebclientVue` bridge and `runtime` exposure. | `@odoo/sdk`, `@odoo/vue-runtime`, native runtime via bridge. |
| **Addons** | `addons/webclient_vue`, `addons/webclient_vue_ux_demo` | Odoo server/deployment boundary: `webclient_vue` inherits `Home.web_client`, serves the shell template, reuses `web.assets_web` as `assets_runtime` (minus `main.js`/`start.js`) and defines `assets_custom`. Demo addon shows third-party Vue authoring via the bridge. | Odoo 20 server, `web.assets_web`, built `web-client` bundle. |

```text
Odoo 20 Server (DB, auth, session, menus, actions, ORM RPC)
        │
addons/webclient_vue ── serves shell + assets_runtime + assets_custom
        │                         │
        │                         └── native Odoo runtime (OWL, registry, env, patch, services, QWeb, ORM, views)
        │                                identity-stable substrate — never re-identified
        ▼
apps/web-client (shell surfaces + action orchestration + ecosystem adapters + addon bridge)
        ├── packages/vue-runtime (renderers, widgets, registries, shell primitives)
        └── packages/sdk (RPC, session, ORM, Domain/Context/Modifiers, Arch IR, actions/router)
```

Only the shell surface is replaced; the native Odoo runtime remains the loaded substrate. Custom addons ship plain-JS Vue components through `webclient_vue.assets_custom` and register via `window.odooWebclientVue` (or override a shell surface), while native OWL `registry.add` / `patch` extensions remain the compatibility baseline. See [ARCHITECTURE.md](./ARCHITECTURE.md#21-workspace-layers-sdk-vue-runtime-web-client-addons) for the full responsibility matrix and boundaries.

---

## 🚀 Quick Start & Development

Two deployment modes are supported and verified live:

- **Mode A — `webclient_vue` Odoo addon (recommended):** install the addon in Odoo and serve the Vue shell from Odoo's own HTTP port and origin, with no separate Node/static server or additional port. Session, CSRF, menus and ORM RPC are shared; plain-JS Vue extensions load automatically via `webclient_vue.assets_custom`.
- **Mode B — standalone `apps/web-client` app (optional):** run the Vite app separately for local development, preview or a decoupled frontend, proxying to Odoo via `VITE_ODOO_TARGET`. The `window.odooWebclientVue` bridge is installed, but extension scripts must be imported/included by the standalone app. See **[Two deployment modes](./docs/odoo-addon-deployment.md#two-deployment-modes)** for the full comparison.

### Quick Start (NPM Workspaces)

```bash
# Clone the repository
git clone https://github.com/jeffery9/odoo-webclient-vue.git
cd odoo-webclient-vue

# Install and bootstrap the workspaces
npm install

# Run unit tests (300 tests passing across all workspaces)
npm run test

# Compile and build production assets
npm run build

# Build the deployable Odoo module bundle (addons/webclient_vue/static/webclient)
npm run build:addon

# Validate the Odoo addon manifest, controller, template and built bundle
npm run check:addon
```

### Deploy as an Odoo Module (Recommended)

The repository ships a feasibility Odoo 20 addon at `addons/webclient_vue`. Build the bundle with `npm run build:addon`, add the repository's `addons` directory to Odoo's `addons_path`, update the Apps list and install **WebClient Vue**. Odoo serves the compiled Vue shell from its own HTTP port and origin (no separate server or additional port), sharing session cookies, CSRF tokens, menus and ORM RPC endpoints. The module inherits Odoo's `Home.web_client`, keeps Odoo authentication, sessions, CSRF, menus and ORM endpoints, and progressively serves the Vue shell at `/web`, `/odoo` and `/scoped_app` (including `/odoo/...` deep links and browser history routing) as a feasibility witness: views, client actions and shell surfaces without a Vue implementation are handed back to the native Odoo Web Client instead of showing a stub. Native Odoo `HttpCase` tests live in `addons/webclient_vue/tests/`. A production shell replacement must additionally preserve the runtime substrate and extension mounts; this addon does not claim that conformance gate. See **[docs/odoo-addon-deployment.md](./docs/odoo-addon-deployment.md)** for details, native test commands and documented boundaries.

### Optional: Run the Standalone Web Client App

`apps/web-client` can be run independently with Vite (for local development, preview or a decoupled frontend deployment), proxying to an Odoo backend. This is optional and not required when deploying `webclient_vue`; see **[QUICKSTART.md](./QUICKSTART.md)** for the Vite proxy workflow and configuration.

*For more details on connecting to a live Odoo database, running Vite dev proxy servers, and packaging assets, please refer to our **[Developer Quick Start Guide](./QUICKSTART.md)**.*

---

## 🗺️ Roadmap & Contributing

**[TODO.md](./TODO.md)** records the prototype's feasibility tasks and evidence. Concrete production implementation is intentionally left to downstream implementers; this repository's deliverable is the documented feasibility result and its verification record.

We warmly welcome contributions! To protect the project's ownership and preserve the ability to dual-license or commercially package this client in the future, all contributors are required to read and accept our **[Contributor License Agreement (CLA)](./CLA.md)** before any Pull Request can be merged.

---

## 📄 License

This project is licensed under the **GNU Affero General Public License v3 (AGPL-3.0-or-later)** - see the **[LICENSE](./LICENSE)** file for details. 

The original creator and copyright owner (Jeffery) retains full commercial sublicensing rights and is not bound by this license, permitting unrestricted proprietary SaaS hosting and dual-license distribution.
