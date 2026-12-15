/* Retired. Sky Planner's own offline saving now covers Learn, since Learn is one of its tabs.
   This stub clears the old Learn-only cache and removes itself. It has no fetch handler. */
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k.indexOf('learn-') === 0; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.registration.unregister(); }));
});
