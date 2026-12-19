import { defineConfig, loadEnv } from 'vite';
import { fileURLToPath } from 'url';
import path from 'path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(({ mode }) => {
  // Load env from the current workspace folder
  const env = loadEnv(mode, __dirname, '');
  const targetUrl = env.VITE_ODOO_TARGET || 'http://localhost:8019';
  const addonBuild = process.env.BUILD_TARGET === 'addon';
  const addonBase = '/webclient_vue/static/webclient/';

  return {
    base: addonBuild ? addonBase : '/',
    build: addonBuild
      ? {
          outDir: path.resolve(__dirname, '../../addons/webclient_vue/static/webclient'),
          emptyOutDir: true,
          manifest: true,
        }
      : {
          outDir: 'dist',
        },
    resolve: {
      alias: {
        '@odoo/sdk': path.resolve(__dirname, '../../packages/sdk/src/index.ts'),
        '@odoo/vue-runtime': path.resolve(__dirname, '../../packages/vue-runtime/src/index.ts')
      }
    },
    server: {
      port: 5173,
      proxy: {
        '/web': {
          target: targetUrl,
          changeOrigin: true,
        },
        '/websocket': {
          target: targetUrl.replace(/^http/, 'ws'),
          ws: true,
        },
        '/report': {
          target: targetUrl,
          changeOrigin: true,
        }
      }
    }
  };
});
