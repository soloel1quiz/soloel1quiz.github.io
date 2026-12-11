/* Service worker: la web funciona sin conexión una vez abierta.
   Retos (datos/retos.json): primero la red, y si no hay, la copia guardada. Resto: primero la copia. */
const CACHE = "soloel1-72ceacde87";
const BASE = ["./", "index.html", "estilos.css", "app.js", "manifest.webmanifest",
  "fuentes/Poppins-Bold.ttf", "icono-192.png", "icono-512.png", "datos/retos.json",
  "sonidos/acierto.mp3", "sonidos/fallo.mp3", "sonidos/tic.mp3", "sonidos/final.mp3"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(BASE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  const guarda = r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(k => k.put(e.request, c)); } return r; };
  if (url.pathname.endsWith("/datos/retos.json") || url.pathname.endsWith(".js") || url.pathname.endsWith(".css") || url.pathname.endsWith("/")) {
    e.respondWith(fetch(e.request).then(guarda).catch(() => caches.match(e.request, { ignoreSearch: true })));
  } else {
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(guarda)));
  }
});
