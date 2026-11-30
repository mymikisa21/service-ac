/* Service worker: membuat aplikasi bisa dipasang di HP dan tampilannya tetap terbuka
 * walau sinyal lemah. Data (/api) TIDAK pernah disimpan di sini: selalu diambil dari server. */
const VERSI = "service-ac-v1";
const FILE_INTI = ["/", "/index.html", "/style.css", "/app.js", "/logika.js", "/manifest.webmanifest", "/ikon-192.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSI).then((c) => c.addAll(FILE_INTI)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((nama) => Promise.all(nama.filter((n) => n !== VERSI).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

// Ambil versi terbaru dari internet dulu; kalau gagal, pakai salinan tersimpan
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/cdn-cgi/")) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok && res.type === "basic") {
          const salin = res.clone();
          caches.open(VERSI).then((c) => c.put(e.request, salin));
        }
        return res;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match("/index.html"))),
  );
});
