// Kıyı Atlası – çevrimdışı önbellek
const SURUM = "kiyi-atlasi-v32";
const KABUK = SURUM + "-kabuk", KARO = SURUM + "-karo", VERI = SURUM + "-veri";
const CEKIRDEK = ["./", "./index.html", "./ayar.js?v=11", "./veri.js", "./tr-veri.js?v=27", "./turkiye.js?v=32", "./paylasim.js?v=30", "./gizlilik.html", "./kosullar.html", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png",
  "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js", "https://cdn.jsdelivr.net/npm/leaflet-rotate@0.6.2/dist/leaflet-rotate.js"];
const KARO_LIMIT = 2500;

self.addEventListener("install", e => {
  e.waitUntil(caches.open(KABUK).then(c => Promise.allSettled(CEKIRDEK.map(u => c.add(u)))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => !k.startsWith(SURUM)).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

async function karoKirp() {
  const c = await caches.open(KARO), ks = await c.keys();
  if (ks.length > KARO_LIMIT) for (const k of ks.slice(0, ks.length - KARO_LIMIT)) await c.delete(k);
}
async function onceAg(req, cacheAdi) {           // canlı veri: önce ağ, yoksa son kayıt
  const c = await caches.open(cacheAdi);
  try { const r = await fetch(req); if (r.ok) c.put(req, r.clone()); return r; }
  catch (e) { const h = await c.match(req, {ignoreSearch: false}); if (h) return h; throw e; }
}
async function onceOnbellek(req, cacheAdi, kirp) { // harita karoları: önce önbellek
  const c = await caches.open(cacheAdi), h = await c.match(req);
  if (h) return h;
  const r = await fetch(req);
  if (r.ok || r.type === "opaque") { c.put(req, r.clone()); if (kirp && Math.random() < 0.05) karoKirp(); }
  return r;
}
async function onceAgKaro(req) {               // derinlik: önce ağ (hatalı yanıt önbelleğe takılmasın), çevrimdışıysa önbellek
  const c = await caches.open(KARO);
  try { const r = await fetch(req); if (r.ok || r.type === "opaque") c.put(req, r.clone()); return r; }
  catch (e) { const h = await c.match(req); if (h) return h; throw e; }
}
async function eskiyiVerYenile(req, cacheAdi) {
  const c = await caches.open(cacheAdi), h = await c.match(req);
  const ag = fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => h);
  return h || ag;
}

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const u = new URL(req.url);
  if (req.mode === "navigate") { e.respondWith(onceAg(new Request(req.url, {cache: "no-cache", credentials: "same-origin"}), KABUK).catch(() => caches.match("./index.html"))); return; }
  if (/supabase\.co$/.test(u.hostname)) return;          // canlı akış ve giriş: hiç önbellekleme
  if (/open-meteo\.com$/.test(u.hostname)) { e.respondWith(onceAg(req, VERI)); return; }
  if (/emodnet-bathymetry\.eu$/.test(u.hostname)) { e.respondWith(onceAgKaro(req)); return; }
  if (/arcgisonline\.com$|tile\.openstreetmap\.org$/.test(u.hostname)) { e.respondWith(onceOnbellek(req, KARO, true)); return; }
  e.respondWith(eskiyiVerYenile(req, KABUK));
});
