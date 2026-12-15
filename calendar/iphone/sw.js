const C = 'luach-v1', CORE = ['./', 'index.html', 'main.js', 'bridge.js', 'holidays.js', 'zmanim.js', 'parasha.js', 'places.js', 'ics.js', 'version.js', 'style.css', 'fonts.css', 'icon.png', 'manifest.webmanifest'];
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(C).then((c) => Promise.all(CORE.map((u) => c.add(u).catch(() => 0))))); });
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const k = r.clone(); caches.open(C).then((c) => c.put(e.request, k)); return r; } return caches.match(e.request, { ignoreSearch: true }).then((m) => m || r); }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((m) => m || caches.match('index.html'))));
});
