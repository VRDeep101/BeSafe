/*
 * BeSafe - service-worker.js
 * Caches the app shell so the app opens offline.
 * - Own files: network first, cache fallback (so config changes show up).
 * - CDN files (Leaflet, EmailJS, Inter font): stale-while-revalidate.
 * - Map tiles and EmailJS API calls: network only, never cached.
 * Bump CACHE_VERSION when you change shell files.
 */
'use strict';

var CACHE_VERSION = 'besafe-v1';

var SHELL = [
  './',
  './index.html',
  './css/style.css',
  './manifest.json',
  './js/config.example.js',
  './js/storage.js',
  './js/seed.js',
  './js/mail.js',
  './js/loc.js',
  './js/contacts.js',
  './js/map.js',
  './js/reports.js',
  './js/share.js',
  './js/sos.js',
  './js/app.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];

/* Cached if present. js/config.js is git-ignored and may be missing. */
var OPTIONAL = [
  './js/config.js',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
  'https://cdn.jsdelivr.net/npm/@emailjs/browser@4.4.1/dist/email.min.js'
];

var CDN_HOSTS = ['unpkg.com', 'cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];
var NETWORK_ONLY_HOSTS = ['tile.openstreetmap.org', 'api.emailjs.com'];

async function precache() {
  try {
    var cache = await caches.open(CACHE_VERSION);
    await cache.addAll(SHELL);
    await Promise.all(OPTIONAL.map(function (url) {
      return cache.add(url).catch(function () { return null; });
    }));
  } catch (e) {
    throw new Error('BeSafe offline files could not be cached.');
  }
}

async function cleanOldCaches() {
  try {
    var keys = await caches.keys();
    await Promise.all(keys.map(function (key) {
      return key !== CACHE_VERSION ? caches.delete(key) : null;
    }));
    await self.clients.claim();
  } catch (e) {
    /* Old caches stay until the next activation. */
  }
}

async function networkFirst(request) {
  try {
    var response = await fetch(request);
    if (response && response.ok) {
      var cache = await caches.open(CACHE_VERSION);
      cache.put(request, response.clone());
    }
    return response;
  } catch (e) {
    var cached = await caches.match(request, { ignoreSearch: true });
    if (cached) return cached;
    if (request.mode === 'navigate') {
      var shell = await caches.match('./index.html');
      if (shell) return shell;
    }
    return new Response('You are offline and this file is not saved on the device.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' }
    });
  }
}

async function staleWhileRevalidate(request) {
  try {
    var cache = await caches.open(CACHE_VERSION);
    var cached = await cache.match(request);
    var network = fetch(request).then(function (response) {
      if (response && (response.ok || response.type === 'opaque')) {
        cache.put(request, response.clone());
      }
      return response;
    }).catch(function () { return null; });
    if (cached) return cached;
    var fresh = await network;
    if (fresh) return fresh;
    return new Response('', { status: 503 });
  } catch (e) {
    return new Response('', { status: 503 });
  }
}

self.addEventListener('install', function (event) {
  try {
    event.waitUntil(precache().then(function () { return self.skipWaiting(); }));
  } catch (e) {
    /* Install fails; the browser will retry on the next visit. */
  }
});

self.addEventListener('activate', function (event) {
  try {
    event.waitUntil(cleanOldCaches());
  } catch (e) {
    /* Activation continues without cleanup. */
  }
});

self.addEventListener('fetch', function (event) {
  try {
    var request = event.request;
    if (request.method !== 'GET') return;
    var url = new URL(request.url);

    if (NETWORK_ONLY_HOSTS.some(function (h) { return url.hostname.indexOf(h) !== -1; })) return;

    if (url.origin === self.location.origin) {
      event.respondWith(networkFirst(request));
      return;
    }
    if (CDN_HOSTS.indexOf(url.hostname) !== -1) {
      event.respondWith(staleWhileRevalidate(request));
    }
  } catch (e) {
    /* Let the browser handle the request normally. */
  }
});
