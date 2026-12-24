// Part of the site's service worker: alerts for LvTS when a visitor asks for a person.
// The alert has no words in it (workers/loma/src/push.ts), so what it says is here.
self.addEventListener('push', (event) => {
  event.waitUntil(self.registration.showNotification('Loma: someone needs a person', {
    body: 'A visitor is waiting on the LvTS website. Tap to open the desk.',
    tag: 'loma-desk', renotify: true, icon: 'pwa-192.png', badge: 'pwa-192.png',
  }));
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const desk = new URL('loma-desk/', self.registration.scope).href;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((all) => {
    const open = all.find((c) => c.url.startsWith(desk));
    return open ? open.focus() : self.clients.openWindow(desk);
  }));
});
