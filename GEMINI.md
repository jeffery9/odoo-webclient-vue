# 🌌 Odoo Semantic Compatibility SDK Workspace Protocol

This repository is dedicated to building and maintaining the **Odoo Semantic Compatibility SDK**, a high-performance, type-safe, pure TypeScript engine that implements Odoo's core server semantics while completely shedding the legacy implementation baggage of Odoo's native Web Client.

---

## 1. Core Vision & Paradigm Split

We align strictly with the **Odoo Semantic Contract** and explicitly reject the Odoo Web Implementation legacy.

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
*   **The Native Implementation (REJECTED)**:
    *   OWL component trees and local rendering rules.
    *   Odoo global Service Registry (`env.services`).
    *   Legacy widgets, class-based controllers, and custom XML compilers in the client.

---

## 2. Monorepo Directory Structure

The project is structured as a TypeScript monorepo under npm workspaces:

```text
odoo-client-sdk/
├── GEMINI.md               # Workspace Protocol (This File)
├── package.json            # Monorepo configuration (npm workspaces)
├── packages/
│   ├── sdk/                # Pure TypeScript SDK Core
│   │   ├── rpc/            # JSON-RPC, Session, Keep-Alive, Batching
│   │   ├── orm/            # RelationalModel, Record, Pinia-compatible reactivity
│   │   ├── domain/         # Domain AST Parser & Evaluator
│   │   ├── context/        # Context Evaluation & Expression Runtime
│   │   ├── action/         # ActionManager & Stack-router syncing
│   │   ├── arch/           # AOT XML Compiler (XML -> Semantic JSON IR)
│   │   └── qweb/           # QWeb AST Parser & IR Generator
│   ├── vue-runtime/        # Vue-specific rendering & Composables layer
│   │   ├── composables/    # useRecord, useCollection, useAction
│   │   ├── components/     # FieldRenderer, ViewRenderer
│   │   └── registry/       # Component-Based Widget Registry
│   └── react-runtime/      # (Planned) React-specific rendering layer
└── apps/
    └── web-client/         # Vue reference SPA client application
```

---

## 3. Core Architectural Paradigms

> 🚨 **First Principle (第一原则) — Pure Semantic Compatibility (纯粹语义兼容契约)**
> The absolute supreme mandate of this project is **Pure Semantic Compatibility**. We do not replicate Odoo's front-end OWL components, native DOM mutations, or legacy Web Client service structures. The front-end is treated as a pure, headless shell, where field types, schemas, actions, and modifiers (invisible/readonly/required) are retrieved as metadata via standard Odoo server APIs (e.g., `fields_get` and `load_views`), compiled into framework-agnostic Semantic IR, and rendered recursively using clean composition. Platform runtimes (Vue, React, Flutter) are completely decoupled from Odoo's legacy UI, ensuring elegant portability, performance, and long-term maintainability.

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
The core design of our client runtime is anchored on pure **Semantic Compatibility** rather than replicate OWL component trees or local DOM templates:
1.  **Headless UI Shell (空壳渲染)**: The front-end layout engine acts as a headless UI shell. It contains zero hardcoded fields or native representation rules.
2.  **Metadata-Driven Resolution (元数据驱动)**: Field definitions, schema properties, and layout modifiers (invisible, readonly, required) are dynamically fetched and compiled from Odoo server APIs (such as `fields_get` and `load_views`), guaranteeing absolute runtime alignment with active backend models.
3.  **Semantic Contract Mapping (语义契约)**: XML nodes are compiled to a universal Semantic IR (JSON) and mapped to corresponding abstract component primitives (`OdooNotebook`, `OdooPage`, `OdooChatter`). View-renderers compose these decoupled layout components together recursively, completely shedding the legacy presentation coupling of OWL.

---

## 4. Environment & Command Pipeline

-   **Runtime Environment**: Node.js `v24.x.x` (ESM native), npm `11.x.x`
-   **Core Commands (Planned Setup)**:
    *   Initialize packages: `npm install`
    *   Build complete workspace: `npm run build`
    *   Run test suite (Vitest): `npm run test`
    *   Static analysis / Linting: `npm run lint` (ESLint & Prettier)

---

## 5. Supreme Agent Alignment (ChatGPT & Gemini CLI Protocol)

*   **ChatGPT (Principal Architect)**: Controls decisions regarding the SDK API boundaries, compilation targets of Semantic IR, and architectural convergence.
*   **Gemini CLI (Execution Agent)**: Autonomously carries out TDD loops, writes and refactors modules in parallel, executes AST compilers, and preserves strict type safety. Always update corresponding tests with implementation.
