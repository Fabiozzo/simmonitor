// SimMonitor service worker: makes the site installable as an app.
// Network first, so an online device always gets the latest version; the cache is only a fallback.
// Live sync (/ws/) and the case library (/api/) are never cached.
const CACHE = "simmonitor-v1";
const SHELL = ["/", "/manifest.webmanifest", "/icon.svg", "/icon-192.png", "/icon-512.png", "/icon-180.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/ws/")) return;
  const key = req.mode === "navigate" || url.pathname === "/" ? "/" : url.pathname;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && res.type === "basic" && !url.search) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(key, copy));
        }
        return res;
      })
      .catch(() => caches.match(key).then((r) => r || Response.error()))
  );
});
