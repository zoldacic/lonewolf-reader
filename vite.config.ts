/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { execSync } from 'node:child_process';

// Build version: commit + build time. Shown in the app, and published as version.json
// so a running app can tell that a newer version has been deployed.
function gitSha(): string {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 7);
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return 'dev';
  }
}
const BUILT_AT = new Date().toISOString();
const APP_VERSION = `${gitSha()}-${BUILT_AT.slice(0, 16).replace(/[-:T]/g, '')}`;

// In dev, /aon/book/* is proxied to projectaon.org so the browser never makes a
// cross-origin request (Project Aon does not send CORS headers). server/server.mjs
// and netlify.toml do the same when hosted; on GitHub Pages books are imported instead.
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'version-json',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: APP_VERSION, builtAt: BUILT_AT }) });
      },
    },
  ],
  define: { __APP_VERSION__: JSON.stringify(APP_VERSION), __APP_BUILT_AT__: JSON.stringify(BUILT_AT) },
  // GitHub Pages serves the app from /<repo>/; the workflow sets BASE_PATH.
  base: process.env.BASE_PATH ?? '/',
  server: {
    proxy: {
      '/aon/book': {
        target: 'https://www.projectaon.org',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/aon\/book\//, '/en/xhtml-simple/lw/'),
      },
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
  },
});
