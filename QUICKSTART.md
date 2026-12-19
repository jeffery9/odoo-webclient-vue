# Odoo Custom Web Client - Developer Quick Start Guide

This guide describes how to compile, run, test, and deploy the `odoo-webclient-vue` monorepo as a **feasibility harness**. Production shell implementation is intentionally downstream work. Only the shell surface is replaceable; a real replacement must depend on and preserve Odoo's client runtime (OWL, registry, patch, services, QWeb compiler, ORM plugin, Odoo view/field classes). The second responsibility is the engineering path for Vue-authored Odoo module components, documented in **[docs/odoo-addon-deployment.md](./docs/odoo-addon-deployment.md)**.

---

## 🛠️ 1. Installation & Monorepo Initialization

The project is structured as an NPM workspaces Monorepo. Make sure you have **Node.js (v18+)** and **NPM** installed.

```bash
# Clone the repository (if not already done)
git clone https://github.com/jeffery9/odoo-webclient-vue.git
cd odoo-webclient-vue

# Install dependencies and link workspace packages
npm install
```

---

## 🏗️ 2. Build & Compiling

Compile all TypeScript packages and build the Single Page Application assets.

```bash
# Build all workspaces (SDK core, Vue runtime, and Web Client)
npm run build
```

This compiles:
*   `@odoo/sdk` inside `packages/sdk/dist/`
*   `@odoo/vue-runtime` inside `packages/vue-runtime/dist/`
*   `apps/web-client` inside `apps/web-client/dist/` (static HTML/JS/CSS assets)

---

## 🧪 3. Running Unit Tests

Our entire codebase is secured with Vitest unit tests.

```bash
# Run all unit tests once
npm run test

# Or run tests in watch mode (interactive)
npx vitest
```

---

## 🚀 4. Local Development (Vite Proxy Sandbox)

To develop against a running Odoo instance (e.g., Odoo 19 Enterprise/Community running locally on port 8069), use our built-in CORS bypass proxy.

### Step 1: Configure the Target Odoo Server
Create an `.env` file or set the environment variables in `apps/web-client/`:

```bash
# Target backend endpoint (Vite proxy redirects /web requests here)
VITE_ODOO_ENDPOINT=http://localhost:8069
```

### Step 2: Launch the Dev Server
```bash
# Start Vite development dev server
npm run dev --workspace=apps/web-client
```

Now open **`http://localhost:5173`** in your browser. You can select your database, enter your Odoo credentials, and run the alternative web client side-by-side with your standard Odoo backend!

---

## 📦 5. Native Odoo Addon Deployment

The repository includes a deployable Odoo 20 module at `addons/webclient_vue`:

1.  Build the Vue shell bundle into the module's static directory:
    ```bash
    npm run build:addon
    npm run check:addon
    ```
    This writes `addons/webclient_vue/static/webclient/` (including `.vite/manifest.json`).
2.  Add `/path/to/odoo-client-sdk/addons` to your Odoo server's `addons_path` (or copy/mount `addons/webclient_vue` into an existing addons directory).
3.  Restart Odoo, update the Apps list and install **WebClient Vue** (depends on `base`, `web`, `bus`).
4.  Visit `/web` or `/odoo`. Without an Odoo session Odoo redirects to `/web/login`; after login the Vue shell loads `/web/webclient/load_menus`, `/web/action/load`, `/web/dataset/call_kw` and `/web/dataset/call_button/...` using the existing Odoo cookie session and CSRF token.

The module progressively takes over the QWeb template rendered by Odoo's `Home.web_client`; it does not patch Odoo core files. Anything the Vue shell has not implemented is handed to Odoo's native Web Client (`?webclient=odoo`), uninstalling the module restores the native Odoo Web Client everywhere. Third-party addons can publish Vue-side extensions from the `webclient_vue.assets_custom` asset bundle through `window.odooWebclientVue`. See **[docs/odoo-addon-deployment.md](./docs/odoo-addon-deployment.md)** for the extension API, progressive takeover contract and compatibility scope.

### Verify with Docker Compose (Odoo 20.0 CE)

```bash
npm run build:addon
docker compose up -d
# open http://localhost:8079/web and log in with admin / admin
docker compose down
```

The stack uses its own volumes and ports (`8079` HTTP, `8073` gevent) and does not conflict with other Odoo instances.

Run the addon's native Odoo HTTP tests inside the running container:

```bash
docker exec odoo-webclient-vue-odoo-1 odoo -d odoo_vue \
  --db_host=db --db_port=5432 --db_user=odoo --db_password=odoo \
  --test-enable --test-tags /webclient_vue --stop-after-init \
  --http-port=8070 --gevent-port=8071 --log-level=test
```

Addon mode routes `/odoo/...` and `/scoped_app/...` deep links (action id/xmlid/path, model and record id), keeps browser back/forward in sync, and keeps the selected action/view across reloads. See `docs/odoo-addon-deployment.md` for the verified scope and boundaries.
