import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { qrcode } from 'vite-plugin-qrcode';

function offlineServiceWorkerPlugin(): Plugin {
  return {
    name: 'offline-sw-precache',
    closeBundle() {
      const distDir = path.resolve('dist');
      const assetsDir = path.join(distDir, 'assets');
      if (!fs.existsSync(distDir)) return;
      const assetFiles = fs.existsSync(assetsDir)
        // The run- chunk is physics for places without Web Workers (tests); a browser uses the worker.
        ? fs.readdirSync(assetsDir).filter((f) => !f.startsWith('run-')).map((f) => `/assets/${f}`)
        : [];
      const precacheUrls = ['/', '/index.html', '/manifest.webmanifest', ...assetFiles];
      const cacheName = `roboticsflex-${Date.now()}`;
      const swCode = `// Auto-generated offline-first service worker
const CACHE = ${JSON.stringify(cacheName)};
const PRECACHE_URLS = ${JSON.stringify(precacheUrls)};

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE_URLS)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))),
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  // Account data is private and changes: it is never cached.
  if (url.pathname.startsWith('/api/')) return;

  if (event.request.mode === 'navigate' || url.pathname === '/' || url.pathname === '/index.html') {
    event.respondWith(
      fetch(event.request)
        .then((resp) => {
          if (resp.ok) {
            const copy = resp.clone();
            caches.open(CACHE).then((cache) => cache.put(event.request, copy));
          }
          return resp;
        })
        .catch(() => caches.match('/index.html').then((r) => r || caches.match('/'))),
    );
    return;
  }

  event.respondWith(
    // ignoreVary: asset names change with their content, and a server that varies by Origin would miss.
    caches.match(event.request, { ignoreVary: true }).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((resp) => {
        if (resp.ok) {
          const copy = resp.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        }
        return resp;
      });
    }),
  );
});
`;
      fs.writeFileSync(path.join(distDir, 'sw.js'), swCode, 'utf8');
    },
  };
}

// The app and the API share one address, so the session cookie stays same-site. The Host header is
// kept as the browser sent it, because the server compares it with the Origin header.
const proxy = { '/api': { target: 'http://127.0.0.1:3001', changeOrigin: false } };

export default defineConfig({
  plugins: [react(), qrcode(), offlineServiceWorkerPlugin()],
  server: { proxy },
  preview: { proxy },
  worker: {
    format: 'es',
  },
});
