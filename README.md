# Odoo Web Client Vue (`odoo-webclient-vue`)

[![Vitest Unit Tests](https://img.shields.io/badge/Vitest-296%2F296%20Passed-brightgreen)](https://github.com/jeffery9/odoo-webclient-vue)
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
│   ├── sdk/                # Core Odoo SDK (RPC, Domain parsing, Modifiers, Context, Session)
│   └── vue-runtime/        # Vue view renderers, widget component registry, QWeb engine
├── apps/
│   └── web-client/         # Root SPA app shell (Vite proxy config, state, tailwind themes)
├── TODO.md                 # Master Open Source Roadmap (Phases 1-12)
├── QUICKSTART.md           # Step-by-step installation, compilation, and dev setup
└── ARCHITECTURE.md         # In-depth architectural design guidelines
```

---

## 🚀 Quick Start & Development

We support a **dual-boot setup** allowing you to either develop in a sandboxed local Vite proxy server or package and deploy directly into a production Odoo addon.

### Quick Start (NPM Workspaces)

```bash
# Clone the repository
git clone https://github.com/jeffery9/odoo-webclient-vue.git
cd odoo-webclient-vue

# Install and bootstrap the workspaces
npm install

# Run unit tests (296 tests passing across all workspaces)
npm run test

# Compile and build production assets
npm run build

# Build the deployable Odoo module bundle (addons/webclient_vue/static/webclient)
npm run build:addon

# Validate the Odoo addon manifest, controller, template and built bundle
npm run check:addon
```

### Deploy as an Odoo Module

The repository ships a feasibility Odoo 20 addon at `addons/webclient_vue`. Build the bundle with `npm run build:addon`, add the repository's `addons` directory to Odoo's `addons_path`, update the Apps list and install **WebClient Vue**. The module inherits Odoo's `Home.web_client`, keeps Odoo authentication, sessions, CSRF, menus and ORM endpoints, and progressively serves the Vue shell at `/web`, `/odoo` and `/scoped_app` (including `/odoo/...` deep links and browser history routing) as a feasibility witness: views, client actions and shell surfaces without a Vue implementation are handed back to the native Odoo Web Client instead of showing a stub. Native Odoo `HttpCase` tests live in `addons/webclient_vue/tests/`. A production shell replacement must additionally preserve the runtime substrate and extension mounts; this addon does not claim that conformance gate. See **[docs/odoo-addon-deployment.md](./docs/odoo-addon-deployment.md)** for details, native test commands and documented boundaries.

*For more details on connecting to a live Odoo database, running Vite dev proxy servers, and packaging assets, please refer to our **[Developer Quick Start Guide](./QUICKSTART.md)**.*

---

## 🗺️ Roadmap & Contributing

**[TODO.md](./TODO.md)** records the prototype's feasibility tasks and evidence. Concrete production implementation is intentionally left to downstream implementers; this repository's deliverable is the documented feasibility result and its verification record.

We warmly welcome contributions! To protect the project's ownership and preserve the ability to dual-license or commercially package this client in the future, all contributors are required to read and accept our **[Contributor License Agreement (CLA)](./CLA.md)** before any Pull Request can be merged.

---

## 📄 License

This project is licensed under the **GNU Affero General Public License v3 (AGPL-3.0-or-later)** - see the **[LICENSE](./LICENSE)** file for details. 

The original creator and copyright owner (Jeffery) retains full commercial sublicensing rights and is not bound by this license, permitting unrestricted proprietary SaaS hosting and dual-license distribution.
