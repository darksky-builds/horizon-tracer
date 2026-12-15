/* Sky Planner offline copy. Pages and data are fetched fresh when there's a signal and saved for when there isn't. */
const V = 'sky-2189dc465e', CORE = ['./', 'planner/', 'catalog.json', 'about.json', 'stars.json', 'spots/index.json', 'vendor/three.min.js', 'manifest.webmanifest', 'planner/manifest.webmanifest', 'icons/planner-180.png', 'icons/planner-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.indexOf('sky-') === 0 && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method === 'GET' && u.hostname === 'alasky.cds.unistra.fr') { /* pictures saved by the offline checklist */
    e.respondWith(caches.open('pics-v1').then(c => c.match(e.request.url)).then(r => r || fetch(e.request))); return;
  }
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; /* forecasts go straight to the network */
  const fixed = /\/vendor\/|\/icons\//.test(u.pathname);
  if (fixed) { e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(n => { const c = n.clone(); caches.open(V).then(x => x.put(e.request, c)); return n; }))); return; }
  const saved = () => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match(u.pathname.indexOf('/planner/') >= 0 ? 'planner/' : './') : undefined));
  const net = fetch(e.request).then(n => { if (n.ok) { const c = n.clone(); caches.open(V).then(x => x.put(e.request, c)); } return n; });
  const slow = new Promise(ok => setTimeout(ok, 4000)).then(saved).then(r => r || net); /* a weak signal in the field: after 4 s use the saved copy */
  e.respondWith(Promise.race([net, slow]).catch(() => saved().then(r => r || Response.error())));
});
