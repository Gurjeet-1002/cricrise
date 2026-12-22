// Keeps a copy of the app on the phone, so it opens and scores without internet.
// FILES and VERSION are filled in by `node tools/stamp.js`. A new VERSION is what tells
// phones to download the app again, and `node --test` fails if it's out of date.
const FILES = [
  'app.js',
  'calls.js',
  'card.js',
  'charts.js',
  'fixes.js',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'index.html',
  'live.js',
  'livedata.js',
  'logo.svg',
  'manifest.webmanifest',
  'match.js',
  'matches.js',
  'offline.js',
  'score.js',
  'scorer.js',
  'setup.js',
  'sound.js',
  'stats.js',
  'styles.css',
  'teams.js',
  'theme.css',
  'voice.js',
  'wagon.js',
  'watch.js',
];
const VERSION = '4292cabd15e3';

const APP = `cricrise-app-${VERSION}`;
const LIBRARY = 'cricrise-firebase'; // Its addresses include a version, so a saved copy never goes stale.

// All the files are saved, or none are, so an old and a new version are never mixed.
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const saved = await Promise.all(FILES.map(async (file) => {
      const response = await fetch(`${file}?v=${VERSION}`, { cache: 'reload' });
      if (!response.ok) throw new Error(`${file}: ${response.status}`);
      return [file, response];
    }));
    const cache = await caches.open(APP);
    await Promise.all(saved.map(([file, response]) => cache.put(file, response)));
  })());
});

// The page says when it has finished loading, so an update never lands halfway through.
self.addEventListener('message', ({ data }) => {
  if (data === 'update') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith('cricrise-app-') && name !== APP) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.href.startsWith('https://www.gstatic.com/firebasejs/')) return event.respondWith(library(request));
  if (!url.href.startsWith(self.registration.scope)) return; // Live scores always come from the internet.
  const file = url.pathname.slice(new URL(self.registration.scope).pathname.length) || 'index.html';
  if (FILES.includes(file)) event.respondWith(appFile(file, request));
});

async function appFile(file, request) {
  const cache = await caches.open(APP);
  return (await cache.match(file)) || fetch(request);
}
async function library(request) {
  const cache = await caches.open(LIBRARY);
  const saved = await cache.match(request.url);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok) await cache.put(request.url, response.clone());
  return response;
}
