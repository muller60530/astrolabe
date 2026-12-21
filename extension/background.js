/*
 * Service worker de l'extension : état partagé et appels à l'API Radar Galactique.
 * Aucune requête n'est envoyée aux serveurs d'OGame. Rien ne part vers Radar Galactique sans
 * l'accord explicite du joueur (réglages) ET une action de sa part (bouton) : pas d'envoi en arrière-plan.
 */
const DEFAULTS = { server: 'https://radargalactique.com', token: '', spaceId: null, consent: false };
const api = globalThis.browser || chrome;

async function settings() {
  const s = await api.storage.local.get(['server', 'token', 'spaceId', 'consent']);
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

/** Envoi du journal, uniquement quand le joueur clique sur « Envoyer mon journal ». */
async function pushJournal() {
  const { journalQueue = [] } = await api.storage.local.get('journalQueue');
  const s = await settings();
  if (!s.consent) throw new Error('Active d\'abord l\'envoi vers Radar Galactique dans les réglages.');
  if (!s.token) throw new Error('Ajoute ton jeton dans les réglages.');
  let sent = 0;
  for (let rest = journalQueue; rest.length; rest = rest.slice(500)) {
    await call('/api/v1/me/journal', { method: 'POST', body: { entries: rest.slice(0, 500) } });
    sent += Math.min(500, rest.length);
    await api.storage.local.set({ journalQueue: rest.slice(500) });
  }
  return sent;
}

if (api.sidePanel && api.sidePanel.setPanelBehavior) {
  api.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
}
// Ancienne synchronisation automatique (versions < 1.1) : supprimée.
if (api.alarms) api.alarms.clear('journal-sync').catch(() => {});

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
        if (!s.consent) { reply({ ok: false, error: 'Active d\'abord l\'envoi vers Radar Galactique dans les réglages.' }); return; }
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
          // Gardé dans le navigateur ; envoyé seulement par le bouton du panneau.
          await api.storage.local.set({ journal: journal.concat(fresh).slice(-2000), journalQueue: journalQueue.concat(fresh).slice(-2000) });
        }
        break;
      }
      case 'pushJournal':
        reply(await pushJournal().then((n) => ({ ok: true, sent: n })).catch((e) => ({ ok: false, error: e.message })));
        return;
      case 'api': {
        // Partage d'un rapport lu dans le jeu : soumis au même accord que les autres envois.
        const carriesGameData = msg.opts && msg.opts.method === 'POST' && /\/reports$|\/targets$/.test(msg.path);
        if (carriesGameData && !(await settings()).consent) { reply({ ok: false, error: 'Active d\'abord l\'envoi vers Radar Galactique dans les réglages.' }); return; }
        reply(await call(msg.path, msg.opts).then((d) => ({ ok: true, data: d })).catch((e) => ({ ok: false, error: e.message })));
        return;
      }
    }
    reply({ ok: true });
  })().catch((e) => reply({ ok: false, error: e.message }));
  return true;
});
