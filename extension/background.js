/*
 * Service worker de l'extension : état partagé, appels à l'API Radar Galactique, synchronisation du journal.
 * Aucune requête n'est envoyée aux serveurs d'OGame.
 */
const DEFAULTS = { server: 'https://radargalactique.com', token: '', spaceId: null };
const api = globalThis.browser || chrome;

async function settings() {
  const s = await api.storage.local.get(['server', 'token', 'spaceId']);
  return Object.assign({}, DEFAULTS, s);
}

async function call(path, opts) {
  const s = await settings();
  const headers = { Accept: 'application/json' };
  if (s.token) headers.Authorization = 'Bearer ' + s.token;
  if (opts && opts.body) headers['Content-Type'] = 'application/json';
  const r = await fetch(s.server.replace(/\/$/, '') + path, { method: (opts && opts.method) || 'GET', headers, body: opts && opts.body ? JSON.stringify(opts.body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || ('HTTP ' + r.status));
  return data;
}

async function pushJournal() {
  const { journalQueue = [] } = await api.storage.local.get('journalQueue');
  const s = await settings();
  if (!journalQueue.length || !s.token) return;
  try {
    await call('/api/v1/me/journal', { method: 'POST', body: { entries: journalQueue.slice(0, 500) } });
    await api.storage.local.set({ journalQueue: journalQueue.slice(500) });
  } catch (e) { /* nouvel essai à la prochaine alarme */ }
}

if (api.sidePanel && api.sidePanel.setPanelBehavior) {
  api.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
}
api.alarms.create('journal-sync', { periodInMinutes: 15 });
api.alarms.onAlarm.addListener((a) => { if (a.name === 'journal-sync') pushJournal(); });

api.runtime.onMessage.addListener((msg, sender, reply) => {
  (async () => {
    switch (msg.type) {
      case 'context':
        await api.storage.local.set({ context: msg.payload, contextAt: Date.now() });
        break;
      case 'reports':
        await api.storage.local.set({ lastReports: msg.payload.slice(-20) });
        break;
      case 'showReport':
        await api.storage.local.set({ selectedReport: msg.payload, panelTab: 'report' });
        if (api.sidePanel && sender.tab) api.sidePanel.open({ tabId: sender.tab.id }).catch(() => {});
        break;
      case 'simulate': {
        const s = await settings();
        const r = msg.payload;
        const url = s.server.replace(/\/$/, '') + '/outils/simulateur#d=&r=' + [r.metal, r.crystal, r.deuterium].join(',');
        api.tabs.create({ url });
        break;
      }
      case 'addTarget': {
        const s = await settings();
        if (!s.token || !s.spaceId) { reply({ ok: false, error: 'Choisis un espace dans les réglages du panneau.' }); return; }
        const r = msg.payload;
        await call('/api/v1/spaces/' + s.spaceId + '/targets', { method: 'POST', body: {
          coords: r.coords, moon: !!r.moon, name: r.player, loot: Math.floor((r.metal + r.crystal + r.deuterium) / 2),
          report: { metal: r.metal, crystal: r.crystal, deuterium: r.deuterium, fleet: r.fleet, defense: r.defense, player: r.player, activity: r.activity },
          spied_at: Math.floor(Date.now() / 1000) } });
        break;
      }
      case 'journal': {
        const { journal = [], journalQueue = [] } = await api.storage.local.get(['journal', 'journalQueue']);
        const known = new Set(journal.map((e) => e.id));
        const fresh = msg.payload.filter((e) => !known.has(e.id));
        if (fresh.length) {
          await api.storage.local.set({ journal: journal.concat(fresh).slice(-2000), journalQueue: journalQueue.concat(fresh).slice(-2000) });
          pushJournal();
        }
        break;
      }
      case 'api':
        reply(await call(msg.path, msg.opts).then((d) => ({ ok: true, data: d })).catch((e) => ({ ok: false, error: e.message })));
        return;
    }
    reply({ ok: true });
  })().catch((e) => reply({ ok: false, error: e.message }));
  return true;
});
