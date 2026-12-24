import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

function strictProductionCspPlugin() {
  return {
    name: 'strict-production-csp',
    apply: 'build' as const,
    transformIndexHtml(html: string) {
      const envObj = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
      const wsEnv = envObj?.VITE_SANCTUARY_WS_URL || '';
      let extraConnect = '';
      if (wsEnv) {
        try {
          const u = new URL(wsEnv);
          const httpOrigin = `${u.protocol === 'wss:' ? 'https:' : 'http:'}//${u.host}`;
          extraConnect = ` ${u.origin} ${httpOrigin}`;
        } catch {
          // Ignore invalid env URL cleanly
        }
      }
      const prodCsp = [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com data:",
        "img-src 'self' data: blob:",
        "media-src 'self' data: blob:",
        "worker-src 'self' blob:",
        `connect-src 'self'${extraConnect}`,
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ].join('; ') + ';';
      return html.replace(
        /<meta\s+http-equiv="Content-Security-Policy"[\s\S]*?\/>/i,
        `<meta http-equiv="Content-Security-Policy" content="${prodCsp}" />`,
      );
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), strictProductionCspPlugin()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          pixi: ['pixi.js'],
          react: ['react', 'react-dom'],
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
