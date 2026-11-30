// Kıyı Atlası – çevrimdışı önbellek
const SURUM = "kiyi-atlasi-v76";
const KABUK = SURUM + "-kabuk", KARO = SURUM + "-karo", VERI = SURUM + "-veri", MEDYA = "kiyi-medya-1"; // MEDYA sürümden bağımsız: güncellemede silinmez
const CEKIRDEK = ["./", "./index.html", "./ayar.js?v=11", "./veri.js?v=2", "./tr-veri.js?v=27", "./turkiye.js?v=44", "./ekler.js?v=13", "./paylasim.js?v=43", "./gizlilik.html", "./kosullar.html", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png",
  "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js", "https://cdn.jsdelivr.net/npm/leaflet-rotate@0.6.2/dist/leaflet-rotate.js"];
const KARO_LIMIT = 2500;

self.addEventListener("install", e => {
  e.waitUntil(caches.open(KABUK).then(c => Promise.allSettled(CEKIRDEK.map(u => c.add(u)))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => !k.startsWith(SURUM) && k !== MEDYA).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

async function karoKirp() {
  const c = await caches.open(KARO), ks = await c.keys();
  if (ks.length > KARO_LIMIT) for (const k of ks.slice(0, ks.length - KARO_LIMIT)) await c.delete(k);
}
let medyaZ = 0;
async function medyaKirp() { // en çok 150 fotoğraf tut
  if (Date.now() - medyaZ < 60000) return; medyaZ = Date.now();
  const c = await caches.open(MEDYA), ks = await c.keys(); if (ks.length > 150) for (const k of ks.slice(0, ks.length - 150)) await c.delete(k);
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
  // Paylaşılan fotoğraflar benzersiz adlı ve değişmez: bir kez indir, sonra telefondan göster (Supabase veri kotasını korur). Videolar önbelleğe alınmaz.
  if (/supabase\.co$/.test(u.hostname) && u.pathname.includes("/storage/v1/object/public/") && !/\.(mov|mp4|webm|m4v)$/i.test(u.pathname)) { e.respondWith(onceOnbellek(req, MEDYA, false).then(r => { medyaKirp(); return r; })); return; }
  if (/supabase\.co$/.test(u.hostname)) return;          // canlı akış ve giriş: hiç önbellekleme
  if (/open-meteo\.com$/.test(u.hostname)) { e.respondWith(onceAg(req, VERI)); return; }
  if (/emodnet-bathymetry\.eu$/.test(u.hostname)) { e.respondWith(onceAgKaro(req)); return; }
  if (/arcgisonline\.com$|tiles\.maps\.eox\.at$|openfreemap\.org$/.test(u.hostname)) { e.respondWith(onceOnbellek(req, KARO, true)); return; }
  e.respondWith(eskiyiVerYenile(req, KABUK));
});

// --- Telefon bildirimleri (web push): uygulama kapalıyken de ekrana düşer ---
self.addEventListener("push", e => {
  let v = {}; try { v = e.data ? e.data.json() : {}; } catch (x) { v = { govde: e.data && e.data.text() }; }
  const baslik = v.baslik || "Kıyı Atlası";
  e.waitUntil(self.registration.showNotification(baslik, {
    body: v.govde || "", icon: "icon-192.png", badge: "icon-192.png", tag: v.etiket || "kiyi", renotify: true,
    silent: false, vibrate: [120, 60, 120], data: { url: v.url || "#" }, timestamp: Date.now()
  }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const hedef = new URL("./" + (e.notification.data && e.notification.data.url || ""), self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(l => {
    for (const c of l) if (c.url.startsWith(self.registration.scope)) { return c.focus().then(w => (w || c).navigate ? (w || c).navigate(hedef).catch(() => {}) : null); }
    return self.clients.openWindow(hedef);
  }));
});
