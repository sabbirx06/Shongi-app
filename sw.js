const cacheName = '__SHONGI_CACHE__';
const shell = __SHONGI_SHELL__;
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName)
    .then(cache => cache.addAll(shell.map(path => new Request(path, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith('shongi-') && key !== cacheName)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(() => caches.open(cacheName).then(cache => cache.match('./index.html'))));
  } else if (shell.some(path => new URL(path, self.registration.scope).pathname === url.pathname)) {
    event.respondWith(caches.open(cacheName).then(async cache => (await cache.match(event.request)) ?? fetch(event.request)));
  }
});
self.addEventListener('push', event => {
  let data;
  try { data = event.data?.json(); } catch { return; }
  if (!data || !/^[a-f0-9-]{36}$/.test(data.id) || !/^[a-f0-9-]{36}$/.test(data.parent)) return;
  event.waitUntil(self.registration.showNotification('Shongi · সঙ্গী', {
    body: 'Open Shongi to view a care alert. · সতর্কতা দেখতে সঙ্গী খুলুন।',
    icon: new URL('./images/shongi-192.png', self.registration.scope).href,
    tag: 'care-' + data.id,
    data: { hash: '#family/' + data.parent + '/' + data.id },
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const url = new URL(event.notification.data.hash, self.registration.scope);
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const client = windows.find(item => item.url.startsWith(self.registration.scope));
    if (client) {
      await client.navigate(url.href);
      return client.focus();
    }
    return self.clients.openWindow(url.href);
  })());
});
