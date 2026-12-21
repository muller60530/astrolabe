/* Service worker : reçoit un signal push sans contenu, puis lit les dernières alertes de l'utilisateur. */
self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    let title = 'Radar Galactique', body = 'Nouvelle alerte sur ta liste de surveillance.', url = '/compte';
    try {
      const r = await fetch('/api/v1/me/notifications', { credentials: 'include', headers: { Accept: 'application/json' } });
      if (r.ok) {
        const d = await r.json();
        const n = (d.notifications || [])[0];
        if (n) { title = n.title; body = n.text; url = n.url; }
      }
    } catch (e) { /* hors ligne : message générique */ }
    await self.registration.showNotification(title, { body, icon: '/assets/img/icon.svg', data: { url }, tag: 'radar-alert', renotify: true });
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/';
  const target = new URL(url, self.location.origin);
  event.waitUntil(clients.openWindow(target.origin === self.location.origin ? target.href : '/'));
});
