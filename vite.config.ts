import { createHash } from 'node:crypto';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const PUBLIC_SHELL_FILES = [
  'icon.svg',
  'icon-192.png',
  'icon-512.png',
  'manifest.webmanifest',
];

/**
 * 构建时生成同源 app-shell 的 Service Worker。
 * 仅缓存本项目的静态产物，不引入外部 CDN、运行时接口或第三方脚本。
 */
function offlineAppShell(): Plugin {
  return {
    name: 'night-shift-offline-app-shell',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const bundleFiles = Object.keys(bundle)
        .filter((fileName) => !fileName.endsWith('.map') && fileName !== 'sw.js')
        .sort();
      const precache = Array.from(
        new Set([...bundleFiles, ...PUBLIC_SHELL_FILES]),
      ).sort();

      const revisionHash = createHash('sha256');
      revisionHash.update('night-shift-shell-v1');
      for (const fileName of bundleFiles) {
        const output = bundle[fileName];
        if (!output) continue;
        revisionHash.update(fileName);
        if (output.type === 'chunk') {
          revisionHash.update(output.code);
        } else if (typeof output.source === 'string') {
          revisionHash.update(output.source);
        } else {
          revisionHash.update(Buffer.from(output.source));
        }
      }
      const revision = revisionHash.digest('hex').slice(0, 16);
      const cacheName = `night-shift-shell-${revision}`;
      const urls = precache.map((fileName) => `./${fileName}`);

      const worker = [
        '/* 由 vite.config.ts 在构建时生成，请勿手工编辑 dist/sw.js。 */',
        `const CACHE_PREFIX = 'night-shift-shell-';`,
        `const CACHE_NAME = '${cacheName}';`,
        `const PRECACHE_URLS = ${JSON.stringify(urls, null, 2)};`,
        '',
        "self.addEventListener('install', (event) => {",
        '  event.waitUntil(',
        '    caches',
        '      .open(CACHE_NAME)',
        '      .then((cache) => cache.addAll(PRECACHE_URLS))',
        '      .then(() => self.skipWaiting()),',
        '  );',
        '});',
        '',
        "self.addEventListener('activate', (event) => {",
        '  event.waitUntil(',
        '    caches',
        '      .keys()',
        '      .then((keys) =>',
        '        Promise.all(',
        '          keys',
        '            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)',
        '            .map((key) => caches.delete(key)),',
        '        ),',
        '      )',
        '      .then(() => self.clients.claim()),',
        '  );',
        '});',
        '',
        "self.addEventListener('fetch', (event) => {",
        '  const request = event.request;',
        "  if (request.method !== 'GET') return;",
        '  const url = new URL(request.url);',
        '  if (url.origin !== self.location.origin) return;',
        "  if (request.mode === 'navigate') {",
        '    event.respondWith(',
        "      caches.match('./index.html').then((cached) => cached || fetch(request)),",
        '    );',
        '    return;',
        '  }',
        '  event.respondWith(',
        '    caches',
        '      .match(request, { ignoreSearch: true })',
        '      .then((cached) => cached || fetch(request)),',
        '  );',
        '});',
        '',
      ].join('\n');

      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: worker,
      });
    },
  };
}

export default defineConfig({
  // 相对基址：同一份 dist 可部署在域名根路径或 GitHub Pages 子路径。
  base: './',
  plugins: [react(), offlineAppShell()],
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
  },
  build: {
    target: 'es2022',
  },
});
