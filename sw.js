const CACHE_PREFIX = 'exercise-guide-';
const CACHE_NAME = CACHE_PREFIX + 'v5';
const urlsToCache = [
  './',
  './index.html',
  './manifest.json'
];
// 電波が弱い時は、この時間だけ待って手元の控えで開く
const NETWORK_WAIT_MS = 3000;

// インストール時に控えを取り、待たずに新しい版へ替わる
self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME)
      // reload: ブラウザに残った古い写しを使わず、必ず取り直す
      .then((cache) => cache.addAll(urlsToCache.map((url) => new Request(url, { cache: 'reload' }))))
  );
});

// 古い控えを削除（種目や灯りの記録はlocalStorageにあり、ここでは触れない）
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(
        names
          .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      ))
      .then(() => self.clients.claim())
  );
});

// 画面そのもの: まず最新を取りにいき、取れなければ控えで開く
async function openPage(event) {
  const cache = await caches.open(CACHE_NAME);
  const fromNetwork = fetch(event.request.url, { cache: 'no-cache' }).then(async (response) => {
    if (!response.ok) throw new Error('HTTP ' + response.status);
    await cache.put('./index.html', response.clone());
    return response;
  });
  // 控えで開いた後も、届いた最新は次のために控えておく
  event.waitUntil(fromNetwork.catch(() => {}));

  const saved = await cache.match('./index.html');
  if (!saved) return fromNetwork;
  const timeout = new Promise((resolve) => setTimeout(() => resolve(saved), NETWORK_WAIT_MS));
  return Promise.race([fromNetwork.catch(() => saved), timeout]);
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  if (event.request.mode === 'navigate') {
    event.respondWith(openPage(event));
    return;
  }
  // 画像などは控えを先に使う（オフライン対応）
  event.respondWith(
    caches.open(CACHE_NAME)
      .then((cache) => cache.match(event.request))
      .then((saved) => saved || fetch(event.request))
  );
});
