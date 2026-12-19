# Odoo Module Deployment & Compatibility Scope

In `odoo-webclient-vue`, `addons/webclient_vue` is an Odoo 20 **feasibility
addon** that progressively takes over Odoo's own Web Client entry points with a
Vue 3 shell. Odoo keeps ownership of databases, sessions, authentication, CSRF
tokens, menus, actions and ORM routes; Odoo's native Web Client remains the
baseline for anything the Vue shell has not implemented.

**Normative scope.** Only `shell_surface` (chrome, layout, theming, dialog framing) is replaceable. A
conforming shell replacement must depend on and preserve the `runtime_substrate`
identity-stable — OWL, registry, patch tool, services, QWeb compiler, ORM
plugin and Odoo's own view/field classes — and keep both extension mounts
(`registry.add` and `patch` on the class actually rendered) working. Vue-authored module components are supported as an additive authoring
path: they register adapters under new registry keys and preserve Odoo
descriptor/props/event/RPC semantics, while native OWL extensions remain the
compatibility baseline. This addon demonstrates shell-side feasibility; it does
not claim that conformance gate.

## Build and install

```bash
npm run build:addon     # vite build with base /webclient_vue/static/webclient/
npm run check:addon     # manifest, Python/XML, template hooks, bundle presence
```

Output goes to `addons/webclient_vue/static/webclient/` together with
`.vite/manifest.json`. Add this repository's `addons/` directory to Odoo's
`addons_path` (or mount/copy `addons/webclient_vue`), restart Odoo, update the
Apps list and install **WebClient Vue** (`depends: base, web, bus`).

Uninstalling the module restores the native Odoo Web Client; no Odoo core file
is modified.

## Local verification with Docker Compose

`docker-compose.yml` starts PostgreSQL 16 and Odoo 20.0 Community Edition with
`addons/webclient_vue` mounted read-only and auto-installed into the `odoo_vue`
database:

```bash
npm run build:addon
docker compose up -d
# wait until http://localhost:8079/web/login responds, then open:
# http://localhost:8079/web   (default credentials: admin / admin)
docker compose logs -f odoo
docker compose down          # add -v to remove the database volumes
```

The HTTP port defaults to `8079` (override with `ODOO_HTTP_PORT`); the gevent
port defaults to `8073` (override with `ODOO_GEVENT_PORT`). The stack uses its
own compose project (`odoo-webclient-vue`) and volumes, so it does not touch
other Odoo containers or local databases.

## What the module does

- `controllers/home.py` subclasses `web.controllers.home.Home` and overrides
  `web_client`. It calls `super()`, then (only when Odoo rendered a QWeb page)
  decides between the two shells:
  - **Vue shell**: when the compiled Vue bundle is available and the request
    has not asked for Odoo (`?webclient=odoo`), it swaps the template and
    qcontext for `webclient_vue.webclient_shell` and sets the response header
    `X-WebClient-Shell: vue`.
  - **Native Odoo shell**: when the bundle is missing, or the request carries
    `?webclient=odoo`, the response from `super()` is returned untouched with
    `X-WebClient-Shell: odoo` (native Odoo Web Client assets included).
  Redirects (unauthenticated -> `/web/login`, access errors) are returned by
  `super()` and pass through unchanged.
- The Vue shell calls `web.layout`, adds `odoo.__session_info__` from Odoo's
  `session_info`, loads the hashed Vite JS/CSS from the module's static path,
  and mounts `<div id="app" data-odoo-webclient-vue="1">`. Odoo's `web.layout`
  already provides `odoo.csrf_token`. The head keeps the native PWA metadata
  Odoo tests expect (`manifest`, `apple-touch-icon`, `theme-color`) and defines
  `odoo.reloadMenus` / `odoo.loadMenusPromise` like `web.webclient_bootstrap`.
- Global UI styles live in `apps/web-client/src/styles.css` and Font Awesome is
  bundled from the `font-awesome` npm package, so the compiled CSS contains the
  full application look (not only Element Plus) with no CDN dependency.
- Headers: `X-Frame-Options: DENY`, `Cache-Control: no-store`,
  `X-Content-Type-Options: nosniff`.
- If the bundle has not been built the controller logs a warning and falls back
  to the native Odoo Web Client template instead of serving an incomplete
  shell (`X-WebClient-Shell: odoo`).

On the browser side (`apps/web-client`), addon mode is detected from the shell
meta tag / mount attribute / Odoo paths. `handleAddonAutoLogin` hydrates the
session store from `window.odoo.__session_info__` (`uid`, `name`, `db`,
`user_companies`, `currencies`, `user_context`, `home_action_id`) and
`window.odoo.csrf_token`, without showing the standalone login portal. Logout
calls `/web/session/destroy` and redirects to `/web/login`.

## Progressive shell takeover

Shell replacement is progressive rather than all-or-nothing: **Odoo's native
Web Client is the baseline, and Vue only takes over what it implements.**

The rule is applied at two levels:

1. **Shell surfaces (`shellRegistry`, `packages/vue-runtime/src/shell.ts`)**.
   Each shell region has a stable surface id. `apps/web-client/src/shell/surfaces.ts`
   registers the Vue implementations at boot, before the addon bridge flushes,
   so addon scripts can override a surface. An unregistered surface renders
   `ShellSurface`'s `NativeFallbackNotice` instead of a stub.
2. **Route capabilities (views and client actions)**.
   `resolveViewSurface(viewType)` and `resolveClientActionSurface(tag)`
   (`apps/web-client/src/shell/viewSurfaces.ts`) return a Vue component only
   when one exists (built-in, `rendererRegistry`, or `actionRegistry`). When
   none exists, the shell hands that route to Odoo's native Web Client.

| Shell surface id | Vue implementation | Fallback when absent |
|---|---|---|
| `chrome.navbar` | `NavbarSurface` | native handoff |
| `chrome.app_switcher` | `AppSwitcher` | native handoff |
| `chrome.control_panel` | `ControlPanel` | native handoff |
| `chrome.workspace` | `MainWorkspace` | native handoff |
| `chrome.dialogs` | `OdooDialogOutlet` | native handoff |
| `chrome.login_portal` | `LoginPortal` (standalone dev mode) | native handoff |

`CORE_SHELL_SURFACES` are the surfaces a page needs before Vue may boot
(`chrome.navbar`, `chrome.app_switcher`, `chrome.control_panel`,
`chrome.workspace`, `chrome.dialogs`). `missingCoreShellSurfaces()` is checked
before the Vue app mounts; if any is missing, `handoffToNativeOdoo()` runs and
Odoo's native Web Client serves the same route.

For route capabilities:

- **Client action**: every `ir.actions.client` tag Vue has not registered in
  `actionRegistry` (for example Odoo's `mysubscription.dashboard`) is handed to
  Odoo. The Vue shell canonicalises the URL to `/odoo/action-<id>` with
  `?webclient=odoo`, and Odoo's native Web Client renders it.
- **View type**: every view type without a Vue renderer (for example `cohort` or
  `grid`, unless an addon registers a renderer) hands the route over with
  `?webclient=odoo` (plus `view_type=<type>`). A view type registered by an
  addon through `rendererRegistry` is rendered by that component.
- **Action type**: `ir.actions.act_window`, `ir.actions.client`,
  `ir.actions.report` (the Vue report download card), `ir.actions.server` and
  `ir.actions.act_window_close` are handled by Vue. Any other type (for example
  `ir.actions.act_url`) is handed to Odoo's native Web Client with
  `reason=unimplemented-action-type` instead of raising a model error.
- **Loop guard**: `handoffToNativeOdoo()` refuses to navigate when the current
  URL is already native or when the same target was attempted in the last five
  seconds (sessionStorage); the notice then shows a manual link instead of
  looping.
- **Not sticky**: the handoff is a full page navigation. A later navigation to
  a route Vue implements (for example `/odoo/action-120`) is served by the Vue
  shell again. Native Odoo's own router may normalise the URL and drop the
  query marker, which is why the server header (`X-WebClient-Shell`) is the
  reliable way to observe the serving shell.

Server-side contract (`addons/webclient_vue/controllers/home.py`):

- `?webclient=odoo` -> native template + `X-WebClient-Shell: odoo`.
- `?webclient=vue` or no marker -> Vue shell + `X-WebClient-Shell: vue`.
- Missing compiled bundle -> native template + `X-WebClient-Shell: odoo`.

## Odoo endpoints used

- `POST /web/session/authenticate`, `/web/session/destroy`
- `GET /web/webclient/load_menus`, `/web/webclient/translations`
- `POST /web/action/load` (id, `module.xmlid` or `path`), `/web/action/run`
- `POST /web/dataset/call_kw` (including `get_views`, `search_count`, `search_read`,
  `default_get`, `read`, `create`, `write`, `unlink`)
- `POST /web/dataset/call_button/<model>/<method>` for form/stat buttons

`ir.actions.act_window` (`target: current` and `target: new`), `ir.actions.client`
(with a client-action registry), `ir.actions.report`,
`ir.actions.server` and `ir.actions.act_window_close` are routed through the
shared `ActionManager`. Dialog actions render `ActionDialog` (loads the form
view, `default_get`/`read`, saves through `RecordProxy.save`).

## Extension channel for other Odoo addons

The manifest reserves the asset bundle `webclient_vue.assets_custom`. The shell
renders it with `t-call-assets` and defines a tiny inline bootstrap that queues
registrations in `window.odooWebclientVue` before the Vue bundle executes.
Another addon can add files to that bundle and call, for example:

```python
# my_addon/__manifest__.py
'assets': {
    'webclient_vue.assets_custom': [
        'my_addon/static/src/webclient_vue_ext.js',
    ],
},
```

```js
// my_addon/static/src/webclient_vue_ext.js
window.odooWebclientVue.registerField('my_widget', MyVueComponent, { sequence: 20 });
window.odooWebclientVue.registerAction('my.client_action', MyClientAction);
window.odooWebclientVue.registerRenderer('my_view', MyRenderer);
window.odooWebclientVue.registerViewWidget('my_widget', MyWidget);
window.odooWebclientVue.onBusEvent('WEB_CLIENT_READY', function (detail) { /* ... */ });
window.odooWebclientVue.action.registerActionHandler('my.action.type', function (action) { /* ... */ });
```

After startup `window.odooWebclientVue` (also mirrored at
`window.odoo.webclientVue`) exposes the registries, `dialogService`, closed-set
bus helpers (`emitBusEvent`, `subscribeBusEvents`), the action service
(`doAction`, `doActionButton`, `loadAction`, handler registration), the
progressive shell surface service (`shell` / `registerShellSurface`) and a
shared `vue` helper surface: `h`, `defineComponent`, `ref`, `reactive`,
`computed`, `watch`, `watchEffect`, `onMounted`, `onBeforeUnmount`, `onUpdated`,
`nextTick`, `resolveComponent`, `provide` and `inject`. These are the host's
single Vue instance, so plain-JavaScript addon scripts can author Vue
components without a second Vue runtime or bare `import` specifiers. Because
custom assets load before the Vue bundle, a script that needs the runtime must
queue a `WEB_CLIENT_READY` handler first and build/register its component
inside it.

Progressive replacement from an addon:

```js
// Custom assets run before the Vue bundle, so queue the registration. Either
// call the bootstrap `register()` shim directly...
window.odooWebclientVue.register('shell_surface', 'chrome.navbar', MyNavbar);
// ...or wait for WEB_CLIENT_READY and use the full bridge API.
window.odooWebclientVue.onBusEvent('WEB_CLIENT_READY', function () {
  window.odooWebclientVue.registerShellSurface('chrome.control_panel', MyControlPanel);
  window.odooWebclientVue.shell.fallbackToNative({ surface: 'chrome.control_panel' });
});
// surface ids live in window.odooWebclientVue.shell.surfaces
```

## Reference addon: `webclient_vue_ux_demo` (Element Plus spotlight tour)

`addons/webclient_vue_ux_demo` is a runnable demonstration of a Vue-ecosystem
UX that the native Odoo web client does not provide: an anchored, masked,
step-by-step spotlight tour built with Element Plus `ElTour`. The addon ships no
Python models or controllers and touches no Odoo core file:

- `assets` publishes `static/src/js/spotlight_tour.js` through
  `webclient_vue.assets_custom`.
- The script queues `onBusEvent('WEB_CLIENT_READY', ...)`, then builds a plain
  Vue component from `window.odooWebclientVue.vue` and calls
  `registerAction('webclient_vue_ux_demo.spotlight_tour', ...)`. It resolves the
  globally registered `ElTour`, `ElTourStep`, `ElButton` and `ElTag` components
  with `resolveComponent`.
- `views/vue_ux_demo_views.xml` defines the matching `ir.actions.client` record
  plus a **Vue UX → Spotlight Tour** menu entry (root menu sequence `600`, after
  Odoo's own apps so the native Web Client's default-app selection does not pick
  this Vue-only client action). Opening the menu renders the
  tour page; **Start the spotlight tour** / **Replay tour** run `ElTour` against
  live DOM targets.

`docker-compose.yml` mounts the whole `addons/` directory and installs both
`webclient_vue` and `webclient_vue_ux_demo`, so a fresh `docker compose up -d`
exposes the demo from the app switcher immediately.

## Engineering support for Vue-authored Odoo client components

The second responsibility of `odoo-webclient-vue` is to make Vue a practical
authoring language for Odoo client components shipped inside Odoo modules. This
is feasibility-level engineering support: reuse the Vue ecosystem first, wrap the
result behind Odoo contracts, and leave production-grade SFC build tooling to
downstream implementers.

### Asset order and bootstrap

1. `addons/webclient_vue/__manifest__.py` reserves an empty
   `webclient_vue.assets_custom` bundle.
2. `addons/webclient_vue/views/webclient_shell.xml` defines an inline
   `window.odooWebclientVue` bootstrap with `_queue`, `register` and
   `onBusEvent`, plus a tiny `odoo.define` shim, then renders the custom bundle
   with `t-call-assets` **before** the Vue module script. Odoo's asset pipeline
   wraps every published JS file in `odoo.define(name, [], factory)`; the shim
   invokes those factories with a throwing `require` so plain-JS extension
   scripts execute without the native Odoo asset loader. Extension scripts must
   therefore not `require()` Odoo AMD modules or OWL assets.
3. `apps/web-client/src/addonBridge.ts:121` installs the real bridge once the
   Vue bundle executes, flushes queued registrations into the registries, and
   mirrors the API to `window.odoo.webclientVue`.

### Registry surface

| Bridge method | Registry | Typical use |
|---|---|---|
| `register(kind, name, value, options)` | selected by `kind` | generic path; aliases `field`/`fields`, `view`/`views`, `renderer`/`renderers`, `action`/`actions`, `view_widget`/`viewWidget`/`viewWidgets`, `error_handler`/`errorHandler`, `formatter`/`formatters` |
| `registerField` | `componentRegistry` | field widget / composite UI adapter |
| `registerView` | `viewRegistry` | view descriptor |
| `registerRenderer` | `rendererRegistry` | view-level renderer |
| `registerAction` | `actionRegistry` | client action tag |
| `registerViewWidget` | `viewWidgetRegistry` | `<widget>` node |
| `registerErrorHandler`, `registerFormatter` | `errorHandlerRegistry`, `formatterRegistry` | error and formatter adapters |

Options `{ sequence, force }` pass through to `Registry.add`
(`packages/vue-runtime/src/registry.ts:18`). A module should register under
**new keys** with `force: false` so it never replaces an Odoo identity that
other addons import or patch. `onBusEvent`, `subscribeBusEvents`,
`emitBusEvent`, `dialogService` and the `action` service complete the runtime
surface; all data access stays on standard Odoo RPC/ORM endpoints.

### Component contract

For field widgets, `resolveFieldWidget`
(`packages/vue-runtime/src/renderers/index.ts:93`) resolves
`<jsClass>.<widget>`, then `<viewType>.<widget>`, then the unscoped `<widget>`
key. A registered descriptor may declare `supportedTypes`; otherwise
`WIDGET_COMPATIBILITY_MAP` drives Odoo-style compatibility warnings.
`FormRenderer` (`packages/vue-runtime/src/renderers/FormRenderer.ts:701`) only
passes props the component declares, from `record`, `name`, `readonly`,
`required`, `options`, `relation`, `selection`, `subViews`, `placeholder` and
`string`, plus `class` and `data-fieldname`. Vue components therefore stay behind
Odoo's descriptor/props contract instead of inventing a second UI contract.

### Authoring and build boundaries

- Odoo's asset pipeline serves plain JavaScript, not `.vue` SFCs. Precompile
  SFCs (Vite/Rollup) into a plain JS component object, and prebundle any Vue
  ecosystem dependency with it; bare npm specifiers are not resolved by
  `t-call-assets`.
- Do not ship a second Vue runtime. Use the shared `window.odooWebclientVue.vue`
  helpers (host Vue instance) and `resolveComponent` for globally registered
  Element Plus components; a complete SFC loader remains downstream work.
  Bundling a duplicate Vue is not needed for plain-JS component objects.
- Keep OWL, registry, patch, services, QWeb compiler, ORM plugin and Odoo
  view/field classes identity-stable. A Vue component that makes a native
  `patch` target stop being the class actually rendered is non-conforming.
- Native OWL `registry.add` / `patch` extensions remain the compatibility
  baseline; Vue adapters are additive, not a third mount path.

### Verification path

- `scripts/check-addon.py` checks the custom asset channel, shell bootstrap
  hooks and the progressive fallback contract in the controller.
- `addons/webclient_vue/tests/test_webclient_vue.py` verifies that a fixture
  published through `webclient_vue.assets_custom` is served, that the default
  response carries `X-WebClient-Shell: vue`, that `?webclient=odoo` returns
  native Odoo assets with `X-WebClient-Shell: odoo`, and that a missing bundle
  falls back to the native shell.
- `apps/web-client/tests/webclient.test.ts:402` covers queue flushing and direct
  bridge registration; `apps/web-client/tests/vueUxDemoAddon.test.ts` verifies
  the shared `vue` helper surface and that `spotlight_tour.js` registers its
  client action after `WEB_CLIENT_READY`; `apps/web-client/tests/progressiveShell.test.ts`
  covers the shell surface registry, core-surface gate, view/action resolution,
  native fallback URLs, loop guard and `ShellSurface` rendering.
- For visible component changes, use a visible Chrome for Testing run with
  temporary `ir.asset` / view / action fixtures, then delete the fixtures.
  Static registration alone is not evidence that a Vue module component
  rendered.

## URL routing in addon mode

`parseOdooLocation` / `buildOdooPath` in `packages/sdk/src/action/router.ts`
implement Odoo 20's pathname router for the Vue shell:

- `/odoo`, `/scoped_app`, `/odoo/action-<id>`, `/odoo/action-<xmlid>`,
  `/odoo/<action path>` (e.g. `/odoo/users`), `/odoo/<model>[/<resId>]`,
  `/odoo/m-<model>` and legacy `/web#action=...&id=...&view_type=...` deep links.
- Opening an action pushes `/odoo/action-<id>?menu_id=...&view_type=...`;
  choosing a record or a new record adds `/resId` or `/new`; browser
  back/forward re-applies the route. A reload keeps the active action, record
  and view type.

## Native Odoo verification

Run the addon's own Odoo `HttpCase` tests (`addons/webclient_vue/tests/`) and a
representative set of Odoo's native `/web` tests inside the compose container:

```bash
docker exec odoo-webclient-vue-odoo-1 odoo -d odoo_vue \
  --db_host=db --db_port=5432 --db_user=odoo --db_password=odoo \
  --test-enable --test-tags /webclient_vue --stop-after-init \
  --http-port=8070 --gevent-port=8071 --log-level=test
```

`WebClientVueShellTests` verifies all entry routes (`/web`, `/odoo`,
`/odoo/action-67`, `/odoo/res.users/2`, `/scoped_app/action-67`) render the Vue
shell with the expected headers/PWA head, that unauthenticated `/web` redirects
to `/web/login`, that the manifest assets are served, that an `ir.asset` added
to `webclient_vue.assets_custom` is published in the head, and that the embedded
session info plus `load_menus`, `/web/action/load` and `/web/dataset/call_kw`
work.

Native `/web` tests run the same way with `--test-tags` restricted to classes
such as `LoadMenusTests`, `TestSessionInfo`, `TestWebRedirect`, `TestWebRouter`,
`TestWebLogin`, `TestLoadBreadcrumbs`, `WebManifestRoutesTest` and `TestLoad`.

Hoot (Odoo's native JS unit runner) is served at `/web/tests?...`. The compose
image has no Chrome; Odoo's `WebSuite.test_unit_desktop` needs a Chrome binary
(`ODOO_BROWSER_BIN`) and `websocket-client`. On an arm64 host the linux64 Chrome
for Testing build crashes under emulation (`Trace/breakpoint trap`), so the
same native Hoot page can be driven from host Playwright Chromium after posting
`/web/session/authenticate`; e.g. `@web/core/router` (51 tests, 301 assertions)
and `@web/core/registry` (17 tests, 41 assertions) pass on the addon-enabled
database.

## Compatibility helpers (webclient_next-style admission)

`packages/sdk/src/extensions/` contains framework-free, bounded admission rules:
extension contract table and levels (`EXTENSION_CONTRACTS`), closed bus event
names, action/report handler admission, view subtype / root classes /
descriptor validation, field widget lookup order
(`jsClass.* -> view.* -> unscoped`; an explicit widget that resolves is final
and only warns on unsupported types, a missing widget falls back to field type),
client action
contracts, dialog info/sizes, controller stack and URL state helpers. See
`packages/sdk/tests/extensions/extensions.test.ts`.

## Verified scope and boundaries

Verified against a real Odoo 20.0 instance and browser (Playwright Chromium):

- Progressive shell takeover verified in the browser: `/odoo/action-120` (the
  Vue-only demo client action) stays on the Vue shell and renders `ElTour`;
  `/odoo/action-87` (native `mysubscription.dashboard`, no Vue implementation)
  shows the fallback notice, hands off with `?webclient=odoo`, and Odoo's
  native Web Client renders that same route with native assets; navigating to
  `/odoo/action-120` afterwards returns to the Vue shell (fallback is not
  sticky); `/web?webclient=odoo` serves the native shell directly with
  `X-WebClient-Shell: odoo`.
- Module installs cleanly; `/web`, `/odoo`, `/odoo/action-67`, `/odoo/action-67/2`,
  `/odoo/res.users`, `/scoped_app/action-67` and legacy `/web#action=...` all
  render the Vue shell; after login the page requests only
  `/webclient_vue/static/webclient/` assets (no `/web/assets/web.assets_web`
  native webclient assets) and RPCs (`load_menus`, `translations`,
  `action/load`, `call_kw`) all return 200.
- Browser flow verified: native login redirect -> Home Menu -> real menu tree
  from `load_menus` (Apps, Settings; Settings contains General Settings and
  Users & Companies -> Users / Companies) -> selecting menus updates the
  sidebar, breadcrumb, URL (`/odoo/action-<id>?menu_id=<item>&view_type=...`)
  and survives reload -> Apps shows 53 application modules by default because
  the action context's `search_default_app=1` is applied (`Apps` facet active;
  the search panel pre-selects `Official Apps` from
  `searchpanel_default_module_type`) -> search, Filters, Group By and search
  panel selections (`Sales` category narrows to 8 cards) work -> Users list
  and forms, Companies, Languages, API keys, Cron, Views, Groups and
  `ir.model` fields tab render -> record deep links outside the first page
  (e.g. `/odoo/ir.model/91`) load full form data and nested x2many lists ->
  Settings saves through `create` + `execute`, action buttons such as
  "Manage Users" navigate to their target actions, and the document layout
  wizards open in dialogs -> no page errors.
- Native `WebClientVueShellTests`: 0 failed. Selected native `/web` HTTP tests:
  0 failed (1 skipped: `TestFavorite` needs a Chrome browser and
  `websocket-client`, which are not in the base `odoo:20.0` image). Native Hoot
  unit runner page: filtered suites pass (see "Native Odoo verification").
- Document layout wizard (`/odoo/action-82`): `badges_many2one` renders the 8
  layout badges with the current layout selected, `badges_selection` renders
  the 7 table-design badges, `color` renders the two company color pickers
  (`#5e4766` / `#010101`), `selection` on many2one lists paper formats (`A4`
  selected), `font` shows `Lato`, and `iframe_wrapper` renders the 29,580-char
  QWeb preview in a `srcdoc` iframe; clicking badges updates the selection.
- Group By: selecting Company then Country shows two group facets; expanding a
  folded first-level group fetches its subgroups with `web_read_group`
  (`groupby: ['country_id']`, domain `[['parent_id', '=', false]]`), expanding
  a subgroup loads records with the combined domain, collapsing/re-expanding
  reuses cached rows without new RPCs, and removing the Country facet returns
  to single-level grouping. Editable list views (`/odoo/action-61`,
  `res.country.state`) expose per-row save/discard actions: discard performs no
  write, save persists through `write` and refreshes the row, and reverting
  restores the record.
- Form widgets verified on real pages: `color_picker` on the company form
  (12-swatch palette), `code_ir_ui_view` on `ir.ui.view` (monospace textarea
  with the 1,241-char architecture) and `boolean_toggle` on its Active field;
  archived records (e.g. `/odoo/res.partner/4`) load with the `Archived`
  ribbon.
- Action view resolution follows the `views` and `search_view_id` returned by
  `/web/action/load`: custom action views are requested by id (e.g. Users
  full form view 168, Change My Preferences view 174, External Identifiers
  list view 57) instead of always loading default views.
- Extra widgets verified on real pages: `additional_identifiers_button` /
  `additional_identifiers_list` on the company and partner forms (dropdown
  offers DUNS / Company ID, adding creates the row and the input commits the
  JSON value in edit mode); `res_partner_many2one` / `many2one_avatar_user`
  render `/web/image/<model>/<id>/avatar_128` avatars with the target link on
  the partner "Sales & Purchase" page; `contact_statistics` renders on partner
  list rows; `many2one_reference_integer` and `reference` on
  `ir.model.data` (7729) show `30` and the resolved `Attachment` link;
  `field_selector` on `ir.actions.server` 83 (after switching the state badge
  to "Update Record") lists the 73 `res.partner` fields and accepts typed
  paths; `res_user_group_ids` on the Users full form renders the Master Data
  privilege selects and Extra Rights checkboxes (selection and checkbox edits
  update `group_ids`); `timezone_mismatch` renders on the Users Calendar page
  (warning hidden when the browser offset matches `tz_offset`).
- Composite ecosystem wrappers verified on real pages: the form notebook uses
  `ElTabs` with three visible partner pages, hidden pages render lazily and
  switching tabs renders only the active page; search filters use `ElSelectV2`
  for quick fields and date periods, and selecting `Invoice` / `November 2026`
  produces facet chips plus `type like invoice` and `create_date` range
  domains. Teleported select popovers are excluded from outside-click closing
  so their options remain clickable.
- 296 automated unit tests pass across `@odoo/sdk` (76), `@odoo/vue-runtime`
  (162) and `web-client` (58).

Feasibility prototype boundaries (not a shell-conformance claim):

- Vue-native renderers/field widgets replace Odoo view/field rendering in this
  prototype. That makes it a useful contract witness, but it does **not**
  satisfy substrate/mount fidelity: native OWL components, registry
  keys, patch targets and Odoo view/field class identities are not preserved as
  the runtime a production shell must depend on. Downstream implementation must
  restore that substrate rather than ship these Vue renderers as drop-in
  replacements.
- Concretely, OWL patches, `t-inherit` templates and business widgets from
  other Odoo addons are not mounted directly. Implemented widgets include `char`,
  `text`, `html`, numeric/monetary/percentage, `boolean`/`boolean_toggle`,
  `selection`/
  `radio`/`badges_selection`/`label_selection`, `date`/`datetime`,
  `many2one` (plus the `selection`-as-select mode), `one2many`, `many2many`,
  `many2many_tags`/`many2many_tags_avatar`/`tag`, `statusbar`, `image`/`contact_image`/`avatar`,
  `handle`, `url`/`email`/`phone`, `badge`, `progressbar`, `priority`, `icon`,
  `image_url`, `password`, `code`/`code_ir_ui_view`, `color`/`color_picker`,
  `badges_many2one`, `iframe_wrapper`, `CopyClipboardButton`/
  `CopyClipboardField`/`CopyClipboardChar`/`CopyClipboardURL`, `domain_editor`,
  `res_user_group_ids`, `timezone_mismatch`, `many2one_avatar_user`/
  `many2one_avatar_employee`/`many2one_avatar`/`res_partner_many2one`,
  `many2many_avatar_user`, `float_time`, `relative_date`, `boolean_favorite`,
  `many2many_checkboxes`, `upgrade_boolean`, `properties`/`property_selection`,
  `contact_statistics`, `additional_identifiers_button`/
  `additional_identifiers_list`, `many2one_reference_integer`, `reference`,
  `field_selector`, `profiling_qweb_view` and `tour_start_widget`. Generic
  form `<widget>` nodes now resolve through `viewWidgetRegistry` (then
  `componentRegistry`) after the built-in special widgets; unregistered names
  still render nothing. The web-client app overrides `char`, `text`, `boolean`,
  `boolean_toggle`, `integer`, `float`, `monetary`, `percentage`, `statusbar`,
  `radio` and `image` with Vue ecosystem adapters: Element Plus `ElInput`,
  `ElInputNumber`, `ElCheckbox`, `ElSwitch`, `ElSteps`, `ElRadioGroup` and
  `ElUpload` are wrapped behind the unchanged Odoo field contract. The image
  adapter admits only image data URLs, absolute URLs and same-origin paths,
  maps Odoo 20 binary metadata to `/web/image/<model>/<id>/<field>?unique=...`,
  and rejects uploads above 20 MB. At the view level the web-client app now
  resolves `list`, `kanban` and `form` through `rendererRegistry` before the
  runtime defaults, and overrides `list` with an Element Plus `ElTable`/
  `ElTableColumn`/`ElCheckbox`/`ElPopover` wrapper that keeps Odoo grouping,
  aggregates, decorations, editable rows and batch actions. The control panel
  pager is an Element Plus `ElPagination` wrapper mapped to Odoo offset/limit.
  Existing
  `selection`, `many2one`, `many2many_tags`, `date`/`datetime` (including the
  premium VueDatePicker override), `html` (Tiptap), graph/pivot/gantt/map and
  searchpanel trees already reuse third-party Vue components. Widgets not yet implemented still fall back to their generic field type (`domain`/
  `domain_editor` aliases, `properties_definition`, `dynamic_selection`,
  `daterange`, `x2many_buttons`, `many2many_tax_tags`, `analytic_distribution`,
  `timesheet_uom`, `many2one_uom` and other module-specific widgets;
  `statinfo` is only handled inside `button_box`). Simplified widget
  boundaries: `properties` edits scalar values in place but has no
  definition-editing popover; `field_selector` offers flat field names in a
  datalist (no nested relational field popover); `tour_start_widget` shows a
  notice and opens the tour URL rather than playing the tour; the
  `profiling_qweb_view` renders profile lines as a table instead of an Ace
  editor; `res_user_group_ids` renders privilege selects and extra-rights
  checkboxes but not disabled/disjoint group popovers; `upgrade_boolean` never
  enables the setting and shows an upgrade notice. `<app>` / `<block>` /
  `<setting>` only render the General Settings blocks, `t-call` is not
  implemented, and the Add Languages wizard renders a basic form fallback
  rather than its full Odoo UX. Odoo's `get_views` already removes nodes whose
  `groups` attribute does not match the current user, but the client does not
  re-evaluate `groups` expressions without a view reload.
- Server-side grouping uses `web_read_group` for all active Group By fields in
  list views: first-level groups show server subgroups, folded levels fetch
  their subgroups on demand, leaf groups lazily load records with the combined
  ancestor domain, and kanban grouping uses the first field only (auto-unfold
  per group). Search date filters now honour `date="..."`, `default_period`,
  `search_default_*` period ids, custom period options and relative-period
  navigation; group aggregate footers use server `web_read_group` values
  (`field:operator`) with a client-side fallback. Multi-period OR selections
  are generated from the domain, but the UI exposes a single period at a time;
  relative week/month boundaries use the browser's local timezone.
- Action/view coverage focuses on the implemented renderers (list, form, kanban,
  graph, pivot, calendar, activity, gantt, qweb, map placeholder, search) and the
  actions listed above; advanced Odoo features (embedded actions, multi-action
  URL `actionStack`, complex onchange diffing, module installation from the Apps
  cards, all view sub-types) remain incremental work. In the current database
  the Preferences form hides its Calendar tab (`role == 'light_user'`) and the
  `upgrade_boolean` setting is server-stripped (`groups="base.group_multi_company"`),
  so those two paths are covered by unit tests rather than live pages.
- `/web/login` and the authentication flow stay on Odoo's native login
  template; the Vue shell takes over after login. `/web/tests` is Odoo's native
  Hoot page (not the Vue shell).
- Extension APIs are bounded/admitted and deliberately fail closed rather than
  executing arbitrary Odoo-internal hooks.
