/* Hold Timer service worker: cache everything, serve offline, refresh in the background when online. */
const CACHE = "holdtimer-v1";
const CORE = ["./", "./index.html", "./manifest.webmanifest", "./icon-180.png", "./icon-512.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
async function digest(buf){ const h = await crypto.subtle.digest("SHA-1", buf); return Array.from(new Uint8Array(h)).map(b => b.toString(16).padStart(2, "0")).join(""); }
async function tell(msg){ (await self.clients.matchAll()).forEach(c => c.postMessage(msg)); }
async function refresh(req){
  try{
    const res = await fetch(req, {cache:"no-store"});
    if(!res || !res.ok) return;
    const cache = await caches.open(CACHE), old = await cache.match(req);
    const nb = await res.clone().arrayBuffer();
    if(old){ const ob = await old.arrayBuffer(); if(nb.byteLength === ob.byteLength && await digest(nb) === await digest(ob)){ tell({type:"current"}); return; } }
    await cache.put(req, res); tell({type: old ? "updated" : "ready"});
  }catch(err){ /* offline: keep the cached copy */ }
}
self.addEventListener("fetch", e => {
  const req = e.request; if(req.method !== "GET") return;
  const url = new URL(req.url); if(url.origin !== location.origin) return;
  e.respondWith((async () => {
    const hit = await caches.match(req, {ignoreSearch:true});
    if(hit){ e.waitUntil(refresh(req)); return hit; }
    try{ const res = await fetch(req); if(res.ok){ (await caches.open(CACHE)).put(req, res.clone()); } return res; }
    catch(err){ return (await caches.match("./index.html")) || Response.error(); }
  })());
});
self.addEventListener("message", e => { if(e.data === "check") refresh(new Request("./index.html")); });
