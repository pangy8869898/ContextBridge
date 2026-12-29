import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type ProxyOptions } from 'vite';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function developmentProxy(): Record<string, ProxyOptions> | undefined {
  const target = process.env.CONTEXTBRIDGE_DEV_CORE;
  if (!target) return undefined;
  const core = new URL(target);
  if (core.hostname !== '127.0.0.1' && core.hostname !== 'localhost') {
    throw new Error('CONTEXTBRIDGE_DEV_CORE must be a loopback URL.');
  }
  const storage = process.env.CONTEXTBRIDGE_DEV_STORAGE ?? path.join(repo, '.tmp', 'contextbridge-dev');
  const tokenFile = path.join(storage, 'config', 'auth-token');

  const attach: ProxyOptions['configure'] = (proxy) => {
    proxy.on('proxyReq', (proxyReq) => {
      proxyReq.setHeader('host', core.host);
      proxyReq.removeHeader('origin');
      try {
        const token = readFileSync(tokenFile, 'utf8').trim();
        if (token.length >= 32) proxyReq.setHeader('authorization', `Bearer ${token}`);
      } catch {
        // The Core has not created the development token yet.
      }
    });
  };

  return {
    '/api': { target, changeOrigin: true, configure: attach },
    '/mcp': { target, changeOrigin: true, configure: attach },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  server: {
    host: '127.0.0.1',
    port: 4173,
    strictPort: true,
    proxy: developmentProxy(),
  },
});
