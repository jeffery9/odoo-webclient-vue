import { defineConfig, loadEnv } from 'vite';
import { fileURLToPath } from 'url';
import path from 'path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(({ mode }) => {
  // Load env file from the current workspace folder
  const env = loadEnv(mode, __dirname, '');
  const targetUrl = env.VITE_ODOO_TARGET || 'http://localhost:8019';

  return {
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
