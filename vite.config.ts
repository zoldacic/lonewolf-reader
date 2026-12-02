/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In dev, /aon/book/* is proxied to projectaon.org so the browser never makes a
// cross-origin request (Project Aon does not send CORS headers). server/server.mjs
// and netlify.toml do the same when hosted; on GitHub Pages books are imported instead.
export default defineConfig({
  plugins: [react()],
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
