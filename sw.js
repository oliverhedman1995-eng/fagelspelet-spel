// Offline: kärnan och allt spelet läser cachas vid första besöket. Höj V när assets byts så gamla filer rensas.
const V = 'fagel-v1', STATISK = /\/(assets|anim)\//;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || r.headers.has('range') || u.hostname.endsWith('supabase.co') || u.hostname.endsWith('google.com')) return;
  const natverk = () => fetch(r).then(s => { if (s.ok || s.type === 'opaque') { const k = s.clone(); caches.open(V).then(c => c.put(r, k)) } return s });
  // Bilder/atlaser byts sällan: cache först. Kod, data och externa bibliotek: nätet först, cache när du är offline.
  e.respondWith(u.origin === location.origin && STATISK.test(u.pathname)
    ? caches.match(r).then(h => h || natverk())
    : natverk().catch(() => caches.match(r, { ignoreSearch: r.mode === 'navigate' })));
});
