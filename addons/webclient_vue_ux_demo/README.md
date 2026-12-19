# WebClient Vue UX Demo: Spotlight Tour

Reference Odoo addon that contributes a Vue-ecosystem UX **the native Odoo web
client does not provide**: an anchored, masked, step-by-step spotlight tour
built with Element Plus `ElTour`.

## Why it is a Vue-only UX

- `ElTour` / `ElTourStep` are Element Plus components: they dim the page, cut a
  spotlight around a live DOM target, support placement/arrow/keyboard/close
  controls and replay from the same component tree.
- Odoo's web client ships onboarding scripts, but no user-invokable, addon-
  authorable spotlight tour component that renders from the Vue runtime.
- The page itself is a standard `ir.actions.client` action, reachable from the
  new **Vue UX → Spotlight Tour** menu entry.

## How it plugs in

1. `assets` publishes `static/src/js/spotlight_tour.js` through
   `webclient_vue.assets_custom`. Because the shell loads Odoo's native
   runtime bundle (`webclient_vue.assets_runtime`) first, Odoo wraps the script
   in `odoo.define(name, deps, factory)` and runs it through the real native
   `odoo.loader`; no `odoo.define` shim is involved.
2. Because that bundle loads before the Vue shell bundle, the script queues a
   `WEB_CLIENT_READY` listener on the bootstrapped `window.odooWebclientVue`.
3. When the shell is ready, the listener builds a plain-object Vue component
   with the host-shared helpers (`window.odooWebclientVue.vue`: `h`,
   `defineComponent`, `ref`, `onMounted`, `resolveComponent`, ...) and calls
   `registerAction('webclient_vue_ux_demo.spotlight_tour', SpotlightTour)`.
   Globally registered Element Plus components are resolved with
   `resolveComponent`, so the addon ships neither Vue nor Element Plus.
4. `views/vue_ux_demo_views.xml` defines the matching `ir.actions.client`
   record, the **Vue UX** application menu and its child menu entry.

No Odoo core file, OWL component or native webclient asset is modified;
uninstalling the module removes both the action and the menu.

## Install and verify

```bash
# from the repository root (fresh database or existing odoo_vue volume)
docker compose up -d
# or install manually in Odoo Apps: "WebClient Vue UX Demo: Spotlight Tour"
```

Open the **Vue UX** app in the app switcher (or
`/odoo/action-webclient_vue_ux_demo.action_spotlight_tour`), then use **Start the
spotlight tour** / **Replay tour**.

The Vitest case in `apps/web-client/tests/vueUxDemoAddon.test.ts` loads this
script against a fake window and verifies that it registers the client action
with the shared Vue helper surface.
