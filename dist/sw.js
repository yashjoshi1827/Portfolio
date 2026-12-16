const CACHE='yash-review-daily-3';
const ASSETS=[
 "./",
 "./app.js",
 "./cloud-config.js",
 "./cloud.js",
 "./config.js",
 "./daily.css",
 "./daily.js",
 "./data.js",
 "./drive.js",
 "./filing.js",
 "./github.js",
 "./icon-192.png",
 "./icon-512.png",
 "./index.html",
 "./manifest.webmanifest",
 "./mobile-open.js",
 "./portfolio-redirect.js",
 "./published-content.json",
 "./quest-assets/dm-sans.woff2",
 "./quest-assets/space-mono.woff2",
 "./quest-model.js",
 "./studio-sync.js",
 "./studio.css",
 "./style.css",
 "./sync-core.js",
 "./tool-routes.js",
 "./unit-pdf.js",
 "./vendor/pdf-lib.js",
 "./vendor/supabase.js",
 "./vibrant.css"
];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('yash-review-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin||!ASSETS.some(p=>new URL(p,self.location).pathname===u.pathname))return;e.respondWith(fetch(e.request).then(r=>{if(r.ok&&r.type!=='opaqueredirect'){const copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy));}return r;}).catch(()=>caches.match(e.request)));});
