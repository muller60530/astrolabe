/*
 * Service worker de Radar Galactique.
 * - Appli installable et utilisable hors ligne : pages vues récemment, feuilles de style, scripts et icônes gardés en cache.
 * - Alertes : reçoit un signal push sans contenu, puis lit les dernières alertes de l'utilisateur.
 */
const VERSION = 'rg-v2';
const CORE = ['/hors-ligne.html', '/assets/img/icon-192.png', '/assets/img/icon.svg', '/manifest.webmanifest'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) { if (k !== VERSION) await caches.delete(k); }
    await self.clients.claim();
  })());
});

/** Garde au plus 120 réponses en cache (les plus anciennes partent d'abord). */
async function trim(c) {
  const keys = await c.keys();
  for (let i = 0; i < keys.length - 120; i++) {
    if (!CORE.includes(new URL(keys[i].url).pathname)) await c.delete(keys[i]);
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // Comptes, connexion, administration : jamais en cache.
  if (/^\/(compte|connexion|deconnexion|admin|espaces)|^\/api\/v1\/me/.test(url.pathname)) return;

  // Fichiers versionnés (?v=…) : le cache d'abord, ils ne changent jamais sous le même nom.
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(caches.open(VERSION).then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) c.put(req, res.clone());
      return res;
    }));
    return;
  }

  // Pages et données : le réseau d'abord (toujours à jour), la dernière version gardée si on est hors ligne.
  event.respondWith((async () => {
    const c = await caches.open(VERSION);
    try {
      const res = await fetch(req);
      if (res.ok && (req.mode === 'navigate' || url.pathname.startsWith('/api/v1/') || url.pathname === '/i18n.js')) {
        await c.put(req, res.clone());
        trim(c);
      }
      return res;
    } catch (e) {
      const hit = await c.match(req);
      if (hit) return hit;
      if (req.mode === 'navigate') return (await c.match('/hors-ligne.html')) || Response.error();
      return Response.error();
    }
  })());
});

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
    await self.registration.showNotification(title, { body, icon: '/assets/img/icon-192.png', badge: '/assets/img/icon-192.png', data: { url }, tag: 'radar-alert', renotify: true });
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/';
  const target = new URL(url, self.location.origin);
  event.waitUntil(clients.openWindow(target.origin === self.location.origin ? target.href : '/'));
});
