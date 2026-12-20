// Service worker: приложение открывается мгновенно и даже без сети (показывает последнюю версию интерфейса).
// ДАННЫЕ (/api) он не трогает — они всегда идут напрямую на сервер, чтобы не показать устаревшее.
// Чтобы выпустить обновление, ничего менять не нужно: файлы интерфейса имеют хэш в имени,
// а index.html всегда берётся из сети (если она есть).
const CACHE = 'studentos-shell-v1';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', 'manifest.webmanifest', 'icons/icon-192.png'])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  // Открытие приложения: сначала сеть (свежая версия), если сети нет — сохранённая.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('./', copy));
          return res;
        })
        .catch(() => caches.match('./')),
    );
    return;
  }

  // Остальные файлы (скрипты, стили, иконки, шрифты с нашего адреса): из кэша, при промахе — сеть и запоминаем.
  event.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
