/* 앱 서랍 — 서비스워커
 * - 범위는 /hub/ 뿐이라 다른 앱의 동작에는 끼어들지 않습니다.
 * - BUILD 값은 GitHub Actions 배포 때 커밋 해시로 자동 교체됩니다 (.github/workflows/pages.yml).
 * - 전략: 네트워크 우선(항상 최신) → 실패하거나 느리면 캐시(오프라인).
 * - 목록에 보이는 다른 앱의 아이콘은 저장해 두고 오프라인에서도 보여 줍니다.
 */
const BUILD = '__BUILD__';
const CACHE = 'hub-' + BUILD;
const ICONS = 'hub-icons';
const CORE = [
  './', './index.html', './style.css', './apps.js', './app.js', './drag.js', './select.js', './check.js', './sync.js',
  './manifest.webmanifest', './privacy.html',
  './icons/icon-192.png', './icons/icon-512.png', './icons/favicon-32.png', './icons/apple-touch-icon.png'
];
const NETWORK_TIMEOUT = 4000;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(CORE.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      // 같은 github.io 주소의 다른 앱 캐시는 건드리지 않도록 'hub-' 만 정리
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('hub-') && k !== CACHE && k !== ICONS).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function networkFirst(request) {
  return new Promise((resolve) => {
    let settled = false;
    const fromCache = () =>
      caches.open(CACHE).then((c) => c.match(request, { ignoreSearch: true }));

    const timer = setTimeout(() => {
      fromCache().then((hit) => { if (hit && !settled) { settled = true; resolve(hit); } });
    }, NETWORK_TIMEOUT);

    /* 뒤에 붙은 값(공유로 받은 주소 등)은 서버로 보내지도, 저장하지도 않아요 */
    const bare = request.url.split('?')[0];
    fetch(bare, { cache: 'no-cache' })
      .then((res) => {
        clearTimeout(timer);
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(bare, copy)).catch(() => {});
        }
        if (!settled) { settled = true; resolve(res); }
      })
      .catch(() => {
        clearTimeout(timer);
        if (settled) return;
        fromCache().then((hit) => { settled = true; resolve(hit || Response.error()); });
      });
  });
}

/* 아이콘: 저장본을 바로 보여 주고 뒤에서 새로 받아 둡니다 */
function iconCache(event) {
  return caches.open(ICONS).then((c) => c.match(event.request).then((hit) => {
    const fresh = fetch(event.request).then((res) => {
      if (res.ok) c.put(event.request, res.clone()).catch(() => {});
      return res;
    });
    if (hit) { event.waitUntil(fresh.catch(() => {})); return hit; }
    return fresh;
  }));
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.href.startsWith(self.registration.scope)) event.respondWith(networkFirst(req));
  else if (req.destination === 'image') event.respondWith(iconCache(event));
});
