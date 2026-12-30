/**
 * Service Worker de TeoNotas 2.0 (Modo Offline Real para PWA Web).
 * Pre-cachea todos los recursos locales de la aplicación sin depender de Internet.
 * No intercepta ni almacena textos bíblicos externos de jw.org.
 */

const CACHE_NAME = 'teonotas-web-v2-shell-v1';

const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './assets/apple-touch-icon.png',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './css/tokens.css',
  './css/base.css',
  './css/components.css',
  './css/layout.css',
  './css/views.css',
  './css/print.css',
  './js/app.js',
  './js/core/collections-repository.js',
  './js/core/event-bus.js',
  './js/core/meeting-types.js',
  './js/core/notes-repository.js',
  './js/core/platform.js',
  './js/core/sanitize.js',
  './js/core/theme-viewport.js',
  './js/core/ui-state.js',
  './js/core/storage/database-schema.js',
  './js/core/storage/indexeddb-driver.js',
  './js/core/storage/storage-engine.js',
  './js/core/storage/migration-service.js',
  './js/bible/bible-catalog.js',
  './js/bible/bible-history.js',
  './js/bible/reference-normalizer.js',
  './js/bible/reference-parser.js',
  './js/bible/reference-validator.js',
  './js/bible/tnm-service.js',
  './js/editor/formatting.js',
  './js/editor/note-editor.js',
  './js/editor/reference-highlighter.js',
  './js/export/export-helpers.js',
  './js/export/zip-store.js',
  './js/export/xlsx-generator.js',
  './js/export/pdf-generator.js',
  './js/export/export-service.js',
  './js/ui/bible-view.js',
  './js/ui/components.js',
  './js/ui/export-modal.js',
  './js/ui/icons.js',
  './js/ui/library-view.js',
  './js/ui/note-card.js',
  './js/ui/reference-modal.js',
  './js/ui/views.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((oldKey) => caches.delete(oldKey))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) {
        return cached;
      }
      return fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return networkResponse;
        })
        .catch(() => caches.match('./index.html'));
    })
  );
});
