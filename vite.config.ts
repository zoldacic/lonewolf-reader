/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In dev, /aon/* is proxied to projectaon.org so the browser never makes a
// cross-origin request (Project Aon does not send CORS headers).
// In production, server/server.mjs does the same and caches to disk.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/aon/xml': {
        target: 'https://www.projectaon.org',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/aon\/xml\//, '/data/trunk/en/xml/'),
      },
      '/aon/img': {
        target: 'https://www.projectaon.org',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/aon\/img\//, '/en/xhtml/lw/'),
      },
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
  },
});
