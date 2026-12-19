#!/usr/bin/env node
// Build the Vue Web Client into addons/webclient_vue/static/webclient so the
// addon can be installed and served directly by Odoo.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const manifestPath = resolve(root, 'addons/webclient_vue/static/webclient/.vite/manifest.json');

const result = spawnSync('npm', ['run', 'build', '--workspace=apps/web-client'], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, BUILD_TARGET: 'addon' },
});

if (result.status !== 0) {
  console.error('Failed to build the Vue bundle for the Odoo addon.');
  process.exit(result.status ?? 1);
}

if (!existsSync(manifestPath)) {
  console.error('Build finished but the Vite manifest is missing:', manifestPath);
  process.exit(1);
}

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const entry = manifest['index.html'];
if (!entry || typeof entry.file !== 'string') {
  console.error('Vite manifest has no index.html entry.');
  process.exit(1);
}

console.log(`WebClient Vue addon bundle ready: ${entry.file}`);
