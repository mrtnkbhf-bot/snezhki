// Service worker: keeps the game available offline.
// Bump VERSION whenever any file changes, so phones pick up the new version.
const VERSION = 'snezhki-v10';
const FILES = ['./', './index.html', './game.js', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network first, but wait at most 4 s: if the site is blocked or the network hangs, open the saved copy.
// (Without a saved copy it keeps waiting for the network.)
function netOrSaved(net, saved) {
  return new Promise(resolve => {
    let done = false;
    const finish = r => { if (!done && r) { done = true; resolve(r); } };
    const timer = setTimeout(() => saved().then(finish), 4000);
    net.then(r => { clearTimeout(timer); finish(r); })
      .catch(() => { clearTimeout(timer); saved().then(hit => finish(hit || Response.error())); });
  });
}

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  if (new URL(e.request.url).origin !== location.origin) return;
  // Network first, so updates arrive; the cache is used when offline.
  // no-cache: always ask the site whether the file changed (GitHub lets browsers keep files for 10 minutes otherwise)
  e.respondWith(netOrSaved(
    fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' })
      .then(r => { if (r.ok) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); } return r; }),
    () => caches.match(e.request, { ignoreSearch: true }).then(hit => hit || caches.match('./index.html'))
  ));
});
