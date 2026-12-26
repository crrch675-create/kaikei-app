// 撮影画面: 共有で受け取った画像を、撮影したときと同じ処理で送る。
(async function () {
  if (location.search.indexOf('shared=1') === -1) return;
  history.replaceState(null, '', location.pathname);
  const cache = await caches.open('kaikei-share');
  const keys = await cache.keys();
  const files = [];
  for (const key of keys) {
    const res = await cache.match(key);
    const blob = await res.blob();
    files.push(new File([blob], 'shared.jpg', { type: blob.type, lastModified: Number(res.headers.get('X-Modified')) }));
    await cache.delete(key); // 再読み込みで二重に送らないよう、先に消す
  }
  if (files.length) handle(files, 'receipt');
})();
