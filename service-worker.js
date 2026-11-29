'use strict';

var CACHE_VERSION = 'besafe-v4';
var TILE_CACHE = 'besafe-osm-tiles-v1';
var MAX_TILES = 300;
var SHELL = [
  './',
  './index.html',
  './css/style.css',
  './manifest.json',
  './js/config.example.js',
  './js/validate.js',
  './js/storage.js',
  './js/contacts.js',
  './js/loc.js',
  './js/mail.js',
  './js/sos.js',
  './js/share.js',
  './js/live.js',
  './js/map.js',
  './js/reports.js',
  './js/seed.js',
  './js/auth.js',
  './js/permissions.js',
  './js/route.js',
  './js/route-safety.js',
  './js/emergency.js',
  './js/offline.js',
  './js/app.js',
  './js/ui.js',
  './service-worker.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './icons/icon-maskable-512.png'
];
var OPTIONAL = [
  './js/config.js',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
  'https://cdn.jsdelivr.net/npm/@emailjs/browser@4.4.1/dist/email.min.js',
  'https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js',
  'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js',
  'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js',
  'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap'
];
var CDN_HOSTS = [
  'unpkg.com',
  'cdn.jsdelivr.net',
  'www.gstatic.com',
  'fonts.googleapis.com',
  'fonts.gstatic.com'
];
var NETWORK_ONLY_HOSTS = [
  'firestore.googleapis.com',
  'identitytoolkit.googleapis.com',
  'securetoken.googleapis.com',
  'emailjs.com',
  'router.project-osrm.org',
  'overpass-api.de'
];

async function precacheAppShell() {
  try {
    var cache = await caches.open(CACHE_VERSION);
    await cache.addAll(SHELL);
    await Promise.all(OPTIONAL.map(async function (url) {
      try {
        var response = await fetch(url, { mode: 'no-cors' });
        if (response && (response.ok || response.type === 'opaque')) {
          await cache.put(url, response);
        }
      } catch (e) {
        return null;
      }
      return true;
    }));
  } catch (e) {
    throw new Error('BeSafe offline files could not be cached.');
  }
}

async function removeOldCaches() {
  try {
    var keys = await caches.keys();
    await Promise.all(keys.map(function (key) {
      if (key.indexOf('besafe-') === 0 && key !== CACHE_VERSION && key !== TILE_CACHE) {
        return caches.delete(key);
      }
      return null;
    }));
    await self.clients.claim();
  } catch (e) {
    throw new Error('Old app caches could not be cleaned up.');
  }
}

async function cacheFirst(request) {
  try {
    var cache = await caches.open(CACHE_VERSION);
    var cached = await cache.match(request);
    if (cached) return cached;
    var response = await fetch(request);
    if (response && response.ok) await cache.put(request, response.clone());
    return response;
  } catch (e) {
    var fallback = await caches.match(request, { ignoreSearch: true });
    if (fallback) return fallback;
    if (request.mode === 'navigate') {
      var shell = await caches.match('./index.html');
      if (shell) return shell;
    }
    return new Response('You are offline and this app file is not saved on this device.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' }
    });
  }
}

async function cacheCdn(request) {
  try {
    var cache = await caches.open(CACHE_VERSION);
    var cached = await cache.match(request);
    if (cached) return cached;
    var response = await fetch(request);
    if (response && (response.ok || response.type === 'opaque')) {
      await cache.put(request, response.clone());
    }
    return response;
  } catch (e) {
    var fallback = await caches.match(request);
    if (fallback) return fallback;
    return new Response('', { status: 503 });
  }
}

async function networkOnly(request) {
  try {
    return await fetch(request);
  } catch (e) {
    return new Response('This service needs an internet connection.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' }
    });
  }
}

async function trimTileCache(cache) {
  try {
    var keys = await cache.keys();
    if (keys.length <= MAX_TILES) return;
    var excess = keys.length - MAX_TILES;
    await Promise.all(keys.slice(0, excess).map(function (key) {
      return cache.delete(key);
    }));
  } catch (e) {
    throw new Error('Old map tiles could not be removed from offline storage.');
  }
}

async function cacheTile(request) {
  try {
    var cache = await caches.open(TILE_CACHE);
    var cached = await cache.match(request);
    if (cached) return cached;
    var response = await fetch(request);
    if (response && (response.ok || response.type === 'opaque')) {
      await cache.put(request, response.clone());
      await trimTileCache(cache);
    }
    return response;
  } catch (e) {
    var fallback = await caches.match(request);
    if (fallback) return fallback;
    return new Response('', { status: 503 });
  }
}

self.addEventListener('install', function (event) {
  try {
    event.waitUntil(precacheAppShell().then(function () {
      return self.skipWaiting();
    }));
  } catch (e) {
    throw new Error('BeSafe could not prepare for offline use.');
  }
});

self.addEventListener('activate', function (event) {
  try {
    event.waitUntil(removeOldCaches());
  } catch (e) {
    throw new Error('BeSafe offline storage could not be activated.');
  }
});

self.addEventListener('fetch', function (event) {
  try {
    var request = event.request;
    if (request.method !== 'GET') return;
    var url = new URL(request.url);
    if (NETWORK_ONLY_HOSTS.some(function (host) {
      return url.hostname === host || url.hostname.endsWith('.' + host);
    })) {
      event.respondWith(networkOnly(request));
      return;
    }
    if (url.hostname === 'tile.openstreetmap.org' ||
        /^tile\d+\.openstreetmap\.org$/.test(url.hostname)) {
      event.respondWith(cacheTile(request));
      return;
    }
    if (url.origin === self.location.origin) {
      event.respondWith(cacheFirst(request));
      return;
    }
    if (CDN_HOSTS.indexOf(url.hostname) !== -1) {
      event.respondWith(cacheCdn(request));
    }
  } catch (e) {
    throw new Error('An offline request could not be handled.');
  }
});
