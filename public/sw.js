// SimMonitor service worker: makes the site installable as an app.
// Network first, so an online device always gets the latest version; the cache is only a fallback.
// Live sync (/ws/) and the case library (/api/) are never cached.
const CACHE = "simtact-shell-2.33";
const SHELL = [
  "/", "/manifest.webmanifest", "/icon.svg", "/icon-192.png", "/icon-512.png", "/icon-180.png",
  "/command-center.css", "/diagnostic-reports.css", "/debriefing-panel.css", "/debriefing-review.css", "/logbook.css",
  "/physiology-core.js", "/resuscitation-core.js", "/pharmacology-core.js", "/respiratory-core.js",
  "/cardiopulmonary-core.js", "/metabolism-core.js", "/disease-core.js", "/scenario-core.js",
  "/scenario-examples.js", "/device-telemetry.js", "/monitor-preview.js", "/therapy-panel.js",
  "/disease-panel.js", "/scenario-panel.js", "/diagnostic-reports.js", "/event-core.js",
  "/debriefing-panel.js", "/debriefing-data.js", "/debriefing-share.js", "/command-center.js", "/logbook.js",
  "/ecg-report.js", "/exam-workspace.js", "/regia-measurements.js",
];
const SHELL_PATHS=new Set(SHELL);

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter(k=>k!==CACHE&&/^(simmonitor-v|simtact-shell-)/.test(k))
      .map(k=>caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  const key=url.pathname==="/index.html" ? "/" : url.pathname;
  if (!SHELL_PATHS.has(key)||(url.search&&key!=="/")) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && res.type === "basic" && !url.search) {
          const copy = res.clone();
          e.waitUntil(caches.open(CACHE).then(c=>c.put(key,copy)).catch(()=>{}));
        }
        return res;
      })
      .catch(() => caches.match(key).then((r) => r || Response.error()))
  );
});
