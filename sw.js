// Lets the reader open without internet, and keeps it up to date (from the visual learner).
// Network first: every visit with a connection gets the newest files, so an update arrives
// the next time the app is opened (nothing here needs a file list or a version number).
// Each file fetched is kept as a copy for the next visit without a connection.
// Files are always checked with the site (no-cache), so right after an update the browser
// never mixes new files with older ones it kept for a few minutes.

const CACHE = 'message-reader';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', 'index.html'])).then(() => self.skipWaiting()));
});

// Clear the copies kept by the older offline helper (it kept one per version).
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('message-reader-')).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  // Downloads (the Android install file) go straight to the network, never the app page.
  if (url.pathname.endsWith('.apk')) return;
  const nav = req.mode === 'navigate';
  e.respondWith(
    (nav ? fetch(req) : fetch(req, { cache: 'no-cache' }))
      .then((res) => {
        if (res.ok && res.type === 'basic') {
          const copy = res.clone();
          // The app page is kept under one name, whatever was added to its address.
          caches.open(CACHE).then((c) => c.put(nav ? './' : req, copy));
        }
        return res;
      })
      .catch(() => (nav ? caches.match('./') : caches.match(req))
        .then((hit) => hit || Response.error()))
  );
});
