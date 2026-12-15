/* Sky Planner offline copy. Pages and data are fetched fresh when there's a signal and saved for when there isn't. */
const V = 'sky-4f0bda202d', CORE = ['./', 'planner/', 'catalog.json', 'about.json', 'stars.json', 'spots/index.json', 'vendor/three.min.js', 'typefix.js', 'manifest.webmanifest', 'planner/manifest.webmanifest', 'icons/planner-180.png', 'icons/planner-192.png'];
/* Learn and Night Video are tabs of the same app. Their own owners can rename files, so read each page and save what it loads, without failing the rest. */
const SUB = ['learn/', 'night/', 'mysky/'];
const subFiles = async c => {
  for (const p of SUB) {
    try {
      const r = await fetch(p, { cache: 'no-cache' }); if (!r.ok) continue;
      await c.put(p, r.clone());
      const html = await r.text(), base = new URL(p, location.href);
      const refs = [...html.matchAll(/<(?:script|link)[^>]+(?:src|href)="([^"#]+)"/g)].map(m => new URL(m[1], base)).filter(u => u.origin === location.origin);
      await Promise.all(refs.map(u => c.add(u.href).catch(() => {})));
    } catch (e) {}
  }
};
/* the app page itself must save; every other file is saved on its own, so one dropped file on a weak signal doesn't cost the whole offline copy */
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.add('./').then(() => Promise.all(CORE.slice(1).map(f => c.add(f).catch(() => {})))).then(() => subFiles(c))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.indexOf('sky-') === 0 && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method === 'GET' && u.hostname === 'alasky.cds.unistra.fr') { /* pictures saved by the offline checklist */
    e.respondWith(caches.open('pics-v1').then(c => c.match(e.request.url)).then(r => r || fetch(e.request))); return;
  }
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; /* forecasts go straight to the network */
  const fixed = /\/vendor\/|\/icons\//.test(u.pathname);
  if (fixed) { e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(n => { const c = n.clone(); caches.open(V).then(x => x.put(e.request, c)); return n; }))); return; }
  const saved = () => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match(u.pathname.indexOf('/planner/') >= 0 ? 'planner/' : u.pathname.indexOf('/learn/') >= 0 ? 'learn/' : u.pathname.indexOf('/night/') >= 0 ? 'night/' : u.pathname.indexOf('/mysky/') >= 0 ? 'mysky/' : './') : undefined));
  const key = e.request.mode === 'navigate' ? u.origin + u.pathname : e.request; /* one saved copy per page, not one per link like ?red=1 */
  const net = fetch(e.request).then(n => { if (n.ok) { const c = n.clone(); caches.open(V).then(x => x.put(key, c)); } return n; });
  const slow = new Promise(ok => setTimeout(ok, 4000)).then(saved).then(r => r || net); /* a weak signal in the field: after 4 s use the saved copy */
  e.respondWith(Promise.race([net, slow]).catch(() => saved().then(r => r || Response.error())));
});
