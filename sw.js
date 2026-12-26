// 画面の部品だけを保存する（帳簿のデータは保存しない）。通信できるときは常に最新を取りに行く。
const CACHE = 'kaikei-v1';
const SHARE = 'kaikei-share';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  // 他のアプリの「共有」で受け取った画像は、いったん保存して、撮影画面で送る。
  if (req.method === 'POST' && url.pathname.endsWith('/share')) {
    e.respondWith((async () => {
      const files = (await req.formData()).getAll('images');
      const cache = await caches.open(SHARE);
      await Promise.all(files.map((f, i) => cache.put('shared-' + Date.now() + '-' + i, new Response(f, { headers: { 'Content-Type': f.type, 'X-Modified': String(f.lastModified || Date.now()) } }))));
      return Response.redirect('capture.html?shared=1', 303);
    })());
    return;
  }
  if (req.method !== 'GET') return;
  e.respondWith(
    fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }))
  );
});
