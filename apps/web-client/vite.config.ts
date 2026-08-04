import { defineConfig } from 'vite';
import { fileURLToPath } from 'url';
import path from 'path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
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
        target: 'http://localhost:8019',
        changeOrigin: true,
      },
      '/websocket': {
        target: 'ws://localhost:8019',
        ws: true,
      },
      '/report': {
        target: 'http://localhost:8019',
        changeOrigin: true,
      }
    }
  }
});
