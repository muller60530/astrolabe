/*
 * Service worker de l'extension : état partagé et appels à l'API Radar Galactique.
 * Aucune requête n'est envoyée aux serveurs d'OGame. Rien ne part vers Radar Galactique sans
 * l'accord explicite du joueur (réglages). Exception choisie par le joueur : « Envoi automatique du journal »
 * (coupé par défaut) — les rapports de combat, recyclage et expédition qu'il affiche dans ses messages partent
 * vers son compte Radar Galactique avec son jeton, sans clic.
 */
const DEFAULTS = { server: 'https://radargalactique.com', token: '', spaceId: null, consent: false, autoJournal: false };
const api = globalThis.browser || chrome;
// Navigateurs à prise en charge partielle (Orion sur iPhone/iPad/Mac) : alarmes ou notifications absentes → équivalents inertes,
// pour que l'appel à une API manquante n'arrête pas tout le service de fond
try {
  const noop = () => {}, done = () => Promise.resolve();
  if (!api.alarms) api.alarms = { create: noop, clear: done, get: done, onAlarm: { addListener: noop } };
  if (!api.notifications) api.notifications = { create: noop, clear: noop, onClicked: { addListener: noop } };
} catch (e) { /* objet de l'API non modifiable */ }

async function settings() {
  const s = await api.storage.local.get(['server', 'token', 'spaceId', 'consent', 'autoJournal']);
  return Object.assign({}, DEFAULTS, s);
}

// Toutes les requêtes passent par l'OGame Request Guard (fichier de l'équipe ToolDev, livré tel quel, lib/ogame-request-guard.js).
// Ici, seulement le site Radar Galactique (fetchExternal) ; aucune requête vers les serveurs d'OGame depuis le service worker.
if (typeof importScripts === 'function' && !globalThis.OGameRequestGuard) {
  try { importScripts('lib/ogame-request-guard.js'); } catch (e) { console.error('[Radar] guard', e); }
}
const SITE = 'https://radargalactique.com';
const guardReady = new Promise((resolve) => {
  (globalThis.OGameRequestGuardReady ??= []).push((G) => resolve(G.create({
    tool: 'Radar Galactique Companion (background)',
    game: [],
    external: [{ origin: SITE, reason: 'API Radar Galactique : lecture des fiches et cibles, et envois que le joueur a activés (accord et jeton requis)' }],
  })));
});
async function siteFetch(url, init) {
  const guard = await guardReady;
  return guard.fetchExternal(url, init);
}

/** Relais d'une alerte d'attaque vers les canaux du compte sur le site (option « relay », active par défaut avec un jeton). */
async function relayAlert(a, repeat) {
  try {
    if (!a || ['spy', 'df', 'anomPlanet'].includes(a.kind)) return;
    const { alertSettings } = await api.storage.local.get('alertSettings');
    if (alertSettings && alertSettings.relay === false) return;
    const s = await settings();
    if (!s.token) return;
    const label = a.label || ({ hostile: 'Flotte hostile en approche', moonDestruction: 'Destruction de lune en approche', acs: 'Attaque groupée en approche' }[a.kind] || 'Attaque en approche');
    const details = a.details || [a.dest ? '[' + a.dest + ']' + (a.destName ? ' ' + a.destName : '') : '', a.arrival ? 'arrivée ' + new Date(a.arrival).toLocaleTimeString('fr-FR') : '', a.origin ? 'depuis [' + a.origin + ']' : ''].filter(Boolean).join(' · ');
    const r = await call('/api/v1/me/attack-relay', { method: 'POST', body: { host: a.host || '', key: a.key || '', label, details, arrival: a.arrival || 0, repeat: !!repeat } });
    await api.storage.local.set({ relayState: { at: Date.now(), sent: r && r.sent || 0, errors: r && r.errors || [] } });
  } catch (e) {
    await api.storage.local.set({ relayState: { at: Date.now(), sent: 0, errors: [String(e && e.message || e)] } });
  }
}

async function call(path, opts) {
  const s = await settings();
  const headers = { Accept: 'application/json' };
  if (s.token) headers.Authorization = 'Bearer ' + s.token;
  if (opts && opts.body) headers['Content-Type'] = 'application/json';
  const r = await siteFetch(SITE + path, { method: (opts && opts.method) || 'GET', headers, body: opts && opts.body ? JSON.stringify(opts.body) : undefined });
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
  // Données complètes au-delà de 60 ko (gros combats d'anomalie à vagues) : le serveur ne les garde pas, on ne les envoie pas
  const prep = (e) => { if (e.raw && JSON.stringify(e.raw).length > 60000) { const x = Object.assign({}, e); delete x.raw; return x; } return e; };
  // Lots de 25 rapports au plus et d'environ 1,2 Mo au plus (le serveur refuse au-delà de 2 Mo)
  let rest = journalQueue.map(prep);
  while (rest.length) {
    let size = 0, k = 0;
    while (k < rest.length && k < 25) { const l = JSON.stringify(rest[k]).length; if (k > 0 && size + l > 1200000) break; size += l; k++; }
    let batch = rest.slice(0, k);
    try {
      await call('/api/v1/me/journal', { method: 'POST', body: { entries: batch } });
    } catch (err) {
      // Lot trop lourd malgré tout : renvoyé sans les données complètes plutôt que de bloquer toute la file
      if (!/413|too large/i.test(String(err.message || err))) throw err;
      batch = batch.map((e) => { const x = Object.assign({}, e); delete x.raw; return x; });
      await call('/api/v1/me/journal', { method: 'POST', body: { entries: batch } });
    }
    sent += batch.length;
    rest = rest.slice(k);
    // Identifiants envoyés : icône « envoyé » sur chaque message du jeu (5 000 derniers)
    const { journalSent = [] } = await api.storage.local.get('journalSent');
    await api.storage.local.set({ journalQueue: rest, journalSent: journalSent.concat(batch.map((e) => e.id)).slice(-5000) });
  }
  return sent;
}

if (api.sidePanel && api.sidePanel.setPanelBehavior) {
  api.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
}
// Ancienne synchronisation automatique (versions < 1.1) : supprimée.
// @strict-remove
if (api.alarms) api.alarms.clear('journal-sync').catch(() => {});
// @strict-end

// Mise à jour : si l'utilisateur l'a demandé (« updateCheck », coupé par défaut), une fois par jour la version
// disponible est lue sur le site (simple lecture, aucune donnée envoyée). L'extension ne se met pas à jour seule :
// elle affiche « Mise à jour » et le lien de téléchargement.
const newer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 4; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
// Nouvelle version installée : l'ancien résultat de vérification ne vaut plus rien
if (api.runtime.onInstalled) api.runtime.onInstalled.addListener(() => { api.storage.local.remove('updateAvail').catch(() => {}); });
async function checkUpdate(force) {
  const { updateCheck, updateAvail } = await api.storage.local.get(['updateCheck', 'updateAvail']);
  const publicBuild = globalThis.RadarFlavor && globalThis.RadarFlavor.alerts === false;
  // Version publique : vérification seulement si l'utilisateur l'a activée (règle ToolDev) ; version complète : active sauf refus
  if (!force && (publicBuild ? !updateCheck : updateCheck === false)) return null;
  const installed = api.runtime.getManifest().version;
  // Résultat gardé 20 h, mais jamais celui d'une autre version : après une mise à jour, la bannière « 1.66.6 disponible » restait
  if (!force && updateAvail && updateAvail.current === installed && Date.now() - (updateAvail.checked || 0) < (publicBuild ? 20 : 1) * 3600e3) return updateAvail;
  const s = await settings();
  // La version complète (avec alertes) suit son propre canal ; la version publique celui de la page Extension
  const canal = globalThis.RadarFlavor && globalThis.RadarFlavor.alerts === false ? '' : '?canal=complete';
  const r = await siteFetch(SITE + '/extension/version' + canal, { headers: { Accept: 'application/json' } });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const d = await r.json();
  const mine = api.runtime.getManifest().version;
  const flavor = (globalThis.RadarFlavor && globalThis.RadarFlavor.name) || 'full';
  const info = { checked: Date.now(), current: mine, latest: d.version, newer: newer(d.version, mine), notes: d.notes || '', page: SITE + (d.page || '/extension'), flavor };
  await api.storage.local.set({ updateAvail: info });
  return info;
}
// @strict-remove
/**
 * Anomalies Orion vues sans planète devant elles : toutes les 10 minutes, la carte en ligne (alimentée par tous les joueurs
 * équipés de l'extension) dit si une planète y est apparue depuis. Version complète, avec un jeton ; seules les positions partent.
 */
async function anomWatch() {
  const { alertSettings = {}, anomalyDir = {} } = await api.storage.local.get(['alertSettings', 'anomalyDir']);
  if (alertSettings.alerts === false || alertSettings.anomPlanet === false) return;
  const s = await settings();
  if (!/^rg_[a-f0-9]{48}$/.test(s.token || '')) { await api.storage.local.set({ anomWatchState: { at: Date.now(), error: 'jeton non réglé (Compte en ligne)' } }); return; }
  const now = Date.now();
  let changed = false, nWatch = 0, nFound = 0;
  for (const host of Object.keys(anomalyDir)) {
    if (host.includes('|')) continue;
    const dir = anomalyDir[host] || {};
    const inScope = (k) => (!dir[k].exp || dir[k].exp > now) && (dir[k].mission || 0) > now;   // seulement les missions de ton compte
    const watch = Object.keys(dir).filter((k) => inScope(k) && dir[k].free && dir[k].freeAt && !dir[k].alertedAt);
    // Pas encore établies (scanner, missions, anciennes) : la carte en ligne donne un premier état
    const unknown = Object.keys(dir).filter((k) => inScope(k) && dir[k].free === undefined);
    nWatch += watch.length;
    if (!watch.length && !unknown.length) continue;
    let r;
    try { r = await call('/api/v1/me/occupied', { method: 'POST', body: { host, coords: watch.concat(unknown).slice(0, 300) } }); } catch (e) { continue; }
    const occ = (r && r.occupied) || {};
    unknown.forEach((k) => { dir[k].free = !occ[k]; dir[k].freeAt = occ[k] ? null : now; if (!occ[k]) nWatch++; changed = true; });
    for (const [k, o] of Object.entries(occ)) {
      const a = dir[k];
      if (unknown.includes(k)) continue;
      if (!a || !a.free || !(o.since > a.freeAt - 60e3)) continue;   // planète déjà là avant qu'on voie l'anomalie libre : carte en retard
      a.free = false; a.alertedAt = now; a.who = o.player || ''; changed = true; nFound++;
      const info = { kind: 'anomPlanet', at: now + Math.random(), host, dest: k, lvl: a.lvl || 0, destName: (o.player ? o.player + (o.tag ? ' [' + o.tag + ']' : '') : 'un joueur') + (o.name ? ' · ' + o.name : '') };
      const { alertLog = [] } = await api.storage.local.get('alertLog');
      await api.storage.local.set({ alertLog: alertLog.concat([info]).slice(-50) });
      if (api.notifications) api.notifications.create('rg-' + info.at, { type: 'basic', iconUrl: 'icons/icon.png', priority: 1,
        title: '🪐 Planète apparue devant une anomalie' + (info.lvl ? ' niv. ' + info.lvl : ''), message: '[' + k + '] ' + info.destName + '\nL\'anomalie n\'est plus libre.' });
    }
  }
  if (changed) await api.storage.local.set({ anomalyDir });
  await api.storage.local.set({ anomWatchState: { at: now, watched: nWatch, found: nFound } });
}
if (api.alarms) {
  api.alarms.create('anom-watch', { delayInMinutes: 2, periodInMinutes: 10 });
  api.alarms.onAlarm.addListener((a) => { if (a.name === 'anom-watch') anomWatch().catch(() => {}); });
  // Réveil des relectures en arrière-plan (missions Orion, anomalies libres). Chrome ralentit les minuteries d'un onglet
  // caché ou d'une fenêtre recouverte (au plus une par minute, parfois bien moins) et peut endormir l'onglet :
  // une relecture réglée toutes les 3 min pouvait attendre 10 min ou plus. L'alarme de l'extension, elle, passe chaque minute.
  api.alarms.create('bg-tick', { delayInMinutes: 1, periodInMinutes: 1 });
  api.alarms.onAlarm.addListener(async (a) => {
    if (a.name !== 'bg-tick' || !api.tabs) return;
    const { alertSettings } = await api.storage.local.get('alertSettings');
    const S = alertSettings || {};
    const { dfWatch } = await api.storage.local.get('dfWatch');
    const hasDF = S.dfWatch !== false && Object.values(dfWatch || {}).some((o) => o && Object.keys(o).length);
    if (S.alerts === false || (!S.orionPoll && !S.anomPoll && !hasDF)) return;
    let tabs = [];
    try { tabs = await api.tabs.query({ url: 'https://*.ogame.gameforge.com/game/*' }); } catch (e) { return; }
    const seen = new Set();
    for (const t of tabs) {
      let h = ''; try { h = new URL(t.url).host; } catch (e) { continue; }
      // Onglet du jeu qui surveille : Chrome ne doit pas le décharger pour gagner de la mémoire
      if (t.autoDiscardable !== false) api.tabs.update(t.id, { autoDiscardable: false }).catch(() => {});
      if (seen.has(h)) continue;   // un seul onglet par univers (le verrou partagé fait le reste)
      seen.add(h);
      api.tabs.sendMessage(t.id, { type: 'bgTick' }).catch(() => {});
    }
  });
}
// @strict-end
// @strict-remove
if (api.alarms) {
  api.alarms.create('update-check', { delayInMinutes: 1, periodInMinutes: 60 });
  api.alarms.onAlarm.addListener((a) => { if (a.name === 'update-check') checkUpdate(false).catch(() => {}); });
}
// @strict-end
// @strict-add // Sans minuteur : la vérification (si l'utilisateur l'a demandée) se fait au plus une fois par jour, quand une page du jeu s'ouvre.
// @strict-add const updateTick = () => checkUpdate(false).catch(() => {});

// @strict-remove
// Rappels de flotte : l'alarme du navigateur déclenche la notification.
if (api.alarms) {
  api.alarms.onAlarm.addListener(async (alarm) => {
    if (!alarm.name.startsWith('fleet|')) return;
    const { fleetTimers = {}, fleetReminders = { before: 1 } } = await api.storage.local.get(['fleetTimers', 'fleetReminders']);
    const f = fleetTimers[alarm.name];
    if (!f || !api.notifications) return;
    const mins = Math.max(0, Math.round((f.arrival - Date.now()) / 60000));
    api.notifications.create('rg-' + alarm.name, {
      type: 'basic', iconUrl: 'icons/icon.png', priority: 1,
      title: (f.returning ? '🛬 Retour de flotte' : '🚀 Arrivée de flotte') + (mins ? ' dans ' + mins + ' min' : ''),
      message: [f.title, f.returning ? (f.origin ? 'vers [' + f.origin + ']' : '') : (f.dest ? 'sur [' + f.dest + ']' : ''), new Date(f.arrival).toLocaleTimeString('fr-FR')].filter(Boolean).join(' · ')
    });
    tabsForAlert.set('rg-' + alarm.name, f.tabId);
    delete fleetTimers[alarm.name];
    await api.storage.local.set({ fleetTimers });
  });
}

// Clic sur la notification : on ramène l'onglet du jeu au premier plan.
const tabsForAlert = new Map();
if (api.notifications && api.notifications.onClicked) {
  api.notifications.onClicked.addListener((id) => {
    const tabId = tabsForAlert.get(id);
    if (tabId != null) api.tabs.update(tabId, { active: true }).then((t) => api.windows && api.windows.update(t.windowId, { focused: true })).catch(() => {});
    api.notifications.clear(id);
    // Clic sur une notification d'alerte = « Vu » : le rappel sonore s'arrête
    if (String(id).startsWith('rg-')) api.storage.local.remove(['alertRing', 'alertRingAt']);
  });
}

// @strict-end
api.runtime.onMessage.addListener((msg, sender, reply) => {
  (async () => {
    switch (msg.type) {
      case 'context':
        await api.storage.local.set({ context: msg.payload, contextAt: Date.now() });
        // @strict-add updateTick();
        break;
      case 'reports': {
        // Tableau d'espionnage : un rapport par message, par univers, en gardant les marques du joueur.
        const host = (sender.tab && new URL(sender.tab.url).host) || 'inconnu';
        const { spyTable = {} } = await api.storage.local.get('spyTable');
        const list = spyTable[host] || [];
        const byId = new Map(list.map((r) => [r.msgId || r.coords + '|' + r.at, r]));
        for (const r of msg.payload) {
          const k = r.msgId || r.coords + '|' + r.at;
          const old = byId.get(k);
          // Le rapport détaillé complète celui de la liste (unités, technologies) sans perdre les marques.
          byId.set(k, Object.assign({}, old || {}, r, old ? { attacked: old.attacked, hidden: old.hidden, note: old.note } : {}, { host }));
        }
        spyTable[host] = [...byId.values()].sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 300);
        await api.storage.local.set({ spyTable, lastReports: msg.payload.slice(-20) });
        break;
      }
      case 'deleteReports': {
        // Rapports supprimés par le joueur dans la messagerie du jeu : les cibles correspondantes disparaissent aussi.
        const host = (sender.tab && new URL(sender.tab.url).host) || '';
        const { spyTable = {} } = await api.storage.local.get('spyTable');
        const list = spyTable[host] || [];
        const ids = new Set((msg.payload.ids || []).map(String));
        spyTable[host] = msg.payload.all ? list.filter((r) => String(r.msgId || '').startsWith('colle:')) : list.filter((r) => !ids.has(String(r.msgId)));
        if (spyTable[host].length !== list.length) await api.storage.local.set({ spyTable });
        break;
      }
      case 'markAttacked': {
        const host = (sender.tab && new URL(sender.tab.url).host) || '';
        const { spyTable = {} } = await api.storage.local.get('spyTable');
        const r = (spyTable[host] || []).find((x) => (msg.payload.msgId && x.msgId === msg.payload.msgId) || (x.coords === msg.payload.coords && x.at === msg.payload.at));
        if (r) { r.attacked = true; r.attackedAt = Date.now(); await api.storage.local.set({ spyTable }); }
        break;
      }
      // @strict-remove
      case 'fleetTimers': {
        // Rappels locaux à l'arrivée des flottes (comme OG-E) : planifiés dans le navigateur, rien n'est envoyé.
        const { fleetReminders = { on: true, before: 1, returnsOnly: true } } = await api.storage.local.get('fleetReminders');
        if (!fleetReminders.on || !api.alarms) break;
        const { fleetTimers = {} } = await api.storage.local.get('fleetTimers');
        for (const f of msg.payload.fleets) {
          if (fleetReminders.returnsOnly && !f.returning) continue;
          const id = 'fleet|' + msg.payload.host + '|' + f.id;
          const when = f.arrival - (+fleetReminders.before || 0) * 60000;
          if (when < Date.now() + 5000) continue;
          if (!fleetTimers[id] || fleetTimers[id].arrival !== f.arrival) {
            fleetTimers[id] = Object.assign({}, f, { host: msg.payload.host, tabId: sender.tab ? sender.tab.id : null });
            api.alarms.create(id, { when });
          }
        }
        for (const k in fleetTimers) if (fleetTimers[k].arrival < Date.now() - 3600e3) delete fleetTimers[k];
        await api.storage.local.set({ fleetTimers });
        break;
      }
      // @strict-end
      case 'showReport':
        await api.storage.local.set({ selectedReport: msg.payload, panelTab: 'report' });
        if (api.sidePanel && sender.tab) api.sidePanel.open({ tabId: sender.tab.id }).catch(() => {});
        break;
      case 'convertCombat': {
        const s = await settings();
        api.tabs.create({ url: s.server.replace(/\/$/, '') + '/outils/convertisseur#cr=' + String(msg.payload && msg.payload.hash || '').replace(/[^A-Za-z0-9_-]/g, '') });
        return { ok: true };
      }
      case 'simulate': {
        const s = await settings();
        const r = msg.payload;
        const enc = (o) => Object.keys(o || {}).filter((id) => o[id] > 0).map((id) => id + ':' + o[id]).join(',');
        const t = r.tech || {};
        const q = new URLSearchParams({ d: enc(Object.assign({}, r.ships || {}, r.defs || {})), r: [r.metal, r.crystal, r.deuterium].join(','),
          td: [t.weapons || 0, t.shield || 0, t.armor || 0].join(','), to: r.coords || '', dn: r.player || '', lp: r.lootPct || '' });
        // Vaisseaux choisis sur la page d'envoi de flotte : ils deviennent la flotte de l'attaquant
        if (r.attackerUnits && Object.keys(r.attackerUnits).length) q.set('a', enc(r.attackerUnits));
        // Mon compte (lu dans le jeu) : technologies, classe, réacteurs, bonus de formes de vie saisis dans le tiroir, planète de départ
        const host = r.host || (sender.tab && new URL(sender.tab.url).host);
        const { myAccount = {}, context = {} } = await api.storage.local.get(['myAccount', 'context']);
        const me = myAccount[host];
        if (me && me.techV !== 2) me.tech = {};   // niveaux lus par la version 1.12 (parfois faux) : ignorés
        if (me) {
          const mt = me.tech || {};
          if (mt.weapons != null) q.set('ta', [mt.weapons, mt.shield || 0, mt.armor || 0].join(','));
          if (me.cls) q.set('tc', me.cls);
          if (mt.combustion != null) q.set('tdrv', [mt.combustion || 0, mt.impulse || 0, mt.hyperspace || 0].join(','));
          if (mt.hyperTech != null) q.set('th', mt.hyperTech);
          if (me.lfShips && Object.keys(me.lfShips).length) {
            // Bonus lus dans le jeu, vaisseau par vaisseau
            q.set('tbs', Object.keys(me.lfShips).map((id) => { const b = me.lfShips[id]; return id + ':' + [b.weapons || 0, b.shield || 0, b.armor || 0, b.cargo || 0].join('/'); }).join(';'));
          } else if (me.lf) q.set('tb', [me.lf.weapons || 0, me.lf.shield || 0, me.lf.armor || 0, me.lf.cargo || 0].join(','));
        }
        if (context && context.host === host && context.coords) q.set('from', context.coords);
        const url = s.server.replace(/\/$/, '') + '/outils/simulateur#' + q.toString();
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
      // Partage d'alliance (options « anom.share » et « nospy.share », coupées par défaut) : espace choisi, jeton et accord requis
      case 'spaceAnoms':
      case 'spaceNoSpy': {
        const s = await settings();
        const { inPageUI: ui = {} } = await api.storage.local.get('inPageUI');
        const opt = msg.type === 'spaceAnoms' ? 'anom.share' : 'nospy.share';
        if (ui[opt] !== true) { reply({ ok: false, error: 'off' }); return; }
        if (!s.consent || !/^rg_[a-f0-9]{48}$/.test(s.token || '') || !s.spaceId) { reply({ ok: false, error: 'Relie l\'extension au site et choisis un espace d\'alliance (panneau Radar › en ligne).' }); return; }
        const path = '/api/v1/spaces/' + s.spaceId + (msg.type === 'spaceAnoms' ? '/anomalies' : '/nospy');
        try {
          const data = msg.payload ? await call(path, { method: 'POST', body: msg.payload }) : await call(path);
          if (msg.type === 'spaceAnoms' && data.anomalies) await api.storage.local.set({ anomalyShared: { at: Date.now(), space: s.spaceId, list: data.anomalies } });
          if (msg.type === 'spaceNoSpy' && data.players) await api.storage.local.set({ noSpyShared: { at: Date.now(), space: s.spaceId, players: data.players } });
          reply({ ok: true, data });
        } catch (e) { reply({ ok: false, error: String(e.message || e) }); }
        return;
      }
      // @strict-remove
      case 'anomWatchNow': {
        try { await anomWatch(); const { anomWatchState } = await api.storage.local.get('anomWatchState'); reply({ ok: true, state: anomWatchState || null }); } catch (e) { reply({ ok: false, error: String(e.message || e) }); }
        return;
      }
      // @strict-end
            case 'reloadSelf': {
        // « Appliquer la mise à jour » : relit les fichiers du dossier de l'extension (version installée non empaquetée),
        // après que le joueur y a décompressé la nouvelle version. Clic du joueur seulement.
        reply({ ok: true });
        setTimeout(() => api.runtime.reload(), 150);
        return;
      }
            case 'checkUpdate': {
        try { reply({ ok: true, data: await checkUpdate(true) }); } catch (e) { reply({ ok: false, error: String(e.message || e) }); }
        return;
      }
      // Tableau de bord (synthèse Alt + C) : le résumé du suivi de cet univers, lu sur le site (jeton et accord requis)
      case 'dashboard': {
        const s = await settings();
        if (!s.consent || !s.token) { reply({ ok: false, need: true }); return; }
        try { reply({ ok: true, data: await call('/api/v1/me/dashboard?host=' + encodeURIComponent(String(msg.host || ''))) }); } catch (e) { reply({ ok: false, error: String(e.message || e) }); }
        return;
      }
      // Simulations de combat enregistrées sur le site (clic du joueur ; jeton et accord requis)
      case 'sims': {
        const s = await settings();
        if (!s.consent || !s.token) { reply({ ok: false, need: true }); return; }
        const p = msg.payload || {};
        try { reply({ ok: true, data: await call('/api/v1/me/sims', p.save || p.delete || p.share ? { method: 'POST', body: p.save || (p.delete ? { delete: p.delete } : { share: p.share }) } : undefined) }); } catch (e) { reply({ ok: false, error: String(e.message || e) }); }
        return;
      }
      case 'journal': {
        const { journal = [], journalQueue = [] } = await api.storage.local.get(['journal', 'journalQueue']);
        // Déjà connu mais envoyé sans les données complètes (versions < 1.33) : renvoyé une fois avec elles
        const known = new Map(journal.map((e) => [e.id, e]));
        const fresh = msg.payload.filter((e) => !known.has(e.id) || (e.raw && !known.get(e.id).hasRaw));
        if (fresh.length) {
          // Gardé dans le navigateur (sans les données complètes, trop lourdes) ; envoyé par le bouton du panneau,
          // ou tout de suite si l'envoi automatique est activé. La file d'envoi garde les données complètes.
          const ids = new Set(fresh.map((e) => e.id));
          const light = fresh.map((e) => { const x = Object.assign({}, e, { hasRaw: !!e.raw }); delete x.raw; return x; });
          await api.storage.local.set({ journal: journal.filter((e) => !ids.has(e.id)).concat(light).slice(-2000), journalQueue: journalQueue.filter((e) => !ids.has(e.id)).concat(fresh).slice(-600) });
        }
        // Envoi : nouveaux rapports, ou nouvel essai de ce qui reste en file après un échec (ex. HTTP 502 pendant une mise à jour du site)
        const { journalQueue: q2 = [], journalAuto: ja = {} } = await api.storage.local.get(['journalQueue', 'journalAuto']);
        const retry = q2.length && ja.ok === false && Date.now() - (ja.at || 0) > 45e3;
        if (fresh.length || retry) {
          const st = await settings();
          if (st.consent === true && st.autoJournal === true && /^rg_[a-f0-9]{48}$/.test(st.token || '')) {
            pushJournal().then((n) => api.storage.local.set({ journalAuto: { at: Date.now(), sent: n, ok: true } }))
              .catch((e) => {
                api.storage.local.set({ journalAuto: { at: Date.now(), ok: false, error: String(e.message || e) } });
                // Serveur momentanément indisponible : un nouvel essai dans une minute
/*@strict-remove*/if (/HTTP 5\d\d|Failed to fetch|NetworkError/.test(String(e.message || e))) setTimeout(() => pushJournal().then((n) => api.storage.local.set({ journalAuto: { at: Date.now(), sent: n, ok: true } })).catch(() => {}), 60e3);/*@strict-end*/
              });
          }
        }
        break;
      }
      case 'galaxySystem': {
        // Système vu en galaxie → carte du site : accord, option « gxSync » et jeton requis ; un même système au plus
        // une fois par 10 min s'il n'a pas changé.
        const st = await settings();
        const { gxSync = false, gxSent = {} } = await api.storage.local.get(['gxSync', 'gxSent']);
        if (!(st.consent === true && gxSync === true && /^rg_[a-f0-9]{48}$/.test(st.token || ''))) break;
        const p = msg.payload || {};
        const key = p.host + ':' + p.g + ':' + p.s, sig = JSON.stringify([p.positions, p.empty]);
        const last = gxSent[key];
        if (last && last.sig === sig && Date.now() - last.at < 10 * 60e3) break;
        gxSent[key] = { sig, at: Date.now() };
        const keys = Object.keys(gxSent); if (keys.length > 3000) keys.sort((a, b) => gxSent[a].at - gxSent[b].at).slice(0, 1000).forEach((k) => delete gxSent[k]);
        await api.storage.local.set({ gxSent });
        call('/api/v1/me/galaxy', { method: 'POST', body: p })
          .then((r) => api.storage.local.get('gxSyncState').then((x) => { const c = (x.gxSyncState || {}); api.storage.local.set({ gxSyncState: { at: Date.now(), ok: true, systems: (c.systems || 0) + 1, last: p.g + ':' + p.s } }); }))
          .catch((e) => { delete gxSent[key]; api.storage.local.set({ gxSent, gxSyncState: { at: Date.now(), ok: false, error: String(e.message || e) } }); });
        break;
      }
      case 'galaxyRef': {
        // Un clic sur « Référencer » dans le panneau : ce système seulement, avec l'accord d'envoi et un jeton
        const st = await settings();
        if (st.consent !== true) { reply({ ok: false, error: 'Active d\'abord l\'envoi vers Radar Galactique dans les réglages.' }); return; }
        if (!/^rg_[a-f0-9]{48}$/.test(st.token || '')) { reply({ ok: false, error: 'Enregistre ton jeton Radar Galactique dans les réglages.' }); return; }
        reply(await call('/api/v1/me/galaxy', { method: 'POST', body: msg.payload || {} }).then((d) => ({ ok: true, data: d })).catch((e) => ({ ok: false, error: e.message })));
        return;
      }
      case 'embedLink': {
        // Lien à usage unique vers le suivi du compte, ouvert dans la fenêtre « Stats » par-dessus le jeu (clic du joueur)
        const st = await settings();
        if (!/^rg_[a-f0-9]{48}$/.test(st.token || '')) { reply({ ok: false, error: 'token' }); return; }
        reply(await call('/api/v1/me/embed', { method: 'POST', body: msg.payload || {} }).then((d) => ({ ok: true, url: d.url })).catch((e) => ({ ok: false, error: e.message })));
        return;
      }
            case 'myPlanets': {
        // Position de mes planètes pour la carte : seulement avec l'accord, le réglage et un jeton ; au plus une fois
        // par 6 h, ou tout de suite si la liste a changé (nouvelle colonie, déménagement, lune).
        const st = await settings();
        const { planetsSync = false, planetsSent = {} } = await api.storage.local.get(['planetsSync', 'planetsSent']);
        if (!(st.consent === true && planetsSync === true && /^rg_[a-f0-9]{48}$/.test(st.token || ''))) break;
        const p = msg.payload || {};
        const sig = JSON.stringify(p.planets || []);
        const last = planetsSent[p.host] || {};
        if (last.sig === sig && Date.now() - (last.at || 0) < 6 * 3600e3) break;
        planetsSent[p.host] = { sig, at: Date.now() };
        await api.storage.local.set({ planetsSent });
        call('/api/v1/me/planets', { method: 'POST', body: p })
          .then((r) => api.storage.local.set({ planetsSyncState: { at: Date.now(), ok: true, stored: r.stored, note: r.note || '' } }))
          .catch((e) => { planetsSent[p.host] = {}; api.storage.local.set({ planetsSent, planetsSyncState: { at: Date.now(), ok: false, error: String(e.message || e) } }); });
        break;
      }
      case 'infoCompte': {
        // Répartition des points (InfoCompte) : avec l'accord, le réglage et un jeton ; au plus une fois par heure,
        // et seulement si les chiffres ont bougé.
        const st = await settings();
        const { icSync = false, icSent = {} } = await api.storage.local.get(['icSync', 'icSent']);
        if (!(st.consent === true && icSync === true && /^rg_[a-f0-9]{48}$/.test(st.token || ''))) break;
        const p = msg.payload || {};
        const sig = JSON.stringify([Math.round(p.total), p.tot && Object.values(p.tot).map(Math.round)]);
        const last = icSent[p.host] || {};
        if (last.sig === sig || Date.now() - (last.at || 0) < 3600e3) break;
        icSent[p.host] = { sig, at: Date.now() };
        await api.storage.local.set({ icSent });
        call('/api/v1/me/infocompte', { method: 'POST', body: p })
          .then(() => api.storage.local.set({ icSyncState: { at: Date.now(), ok: true } }))
          .catch((e) => { icSent[p.host] = {}; api.storage.local.set({ icSent, icSyncState: { at: Date.now(), ok: false, error: String(e.message || e) } }); });
        break;
      }
      // @strict-remove
      case 'alertRepeat': {
        const a = msg.payload || {};
        relayAlert(Object.assign({ host: sender && sender.tab && sender.tab.url ? new URL(sender.tab.url).host : '' }, a), true);
        api.notifications.create('rg-ring', { type: 'basic', iconUrl: 'icons/icon.png', priority: 2, requireInteraction: true,
          title: '⚠ ' + (a.label || 'Attaque en approche') + ' (rappel)', message: (a.details || '') + '\nClique pour arrêter le rappel.' });
        tabsForAlert.set('rg-ring', sender && sender.tab ? sender.tab.id : null);
        reply({ ok: true });
        break;
      }
      case 'attackAlert': {
        if (globalThis.RadarFlavor && globalThis.RadarFlavor.alerts === false) break;   // version publique : pas d'alertes
        // Reste dans le navigateur : notification système et historique local, rien n'est envoyé.
        const a = msg.payload;
        relayAlert(a, false);
        const { alertLog = [] } = await api.storage.local.get('alertLog');
        await api.storage.local.set({ alertLog: alertLog.concat([a]).slice(-50) });
        if (api.notifications) {
          if (a.kind === 'df') {
            api.notifications.create('rg-' + a.at, { type: 'basic', iconUrl: 'icons/icon.png', priority: 1,
              title: '♻ Champ de débris surveillé ' + ({ gone: 'disparu', down: 'en baisse', new: 'apparu', up: 'en hausse' }[a.df] || 'modifié'),
              message: '[' + a.dest + '] ' + (a.destName || '') });
            tabsForAlert.set('rg-' + a.at, sender && sender.tab ? sender.tab.id : null);
            break;
          }
          if (a.kind === 'anomPlanet') {
            api.notifications.create('rg-' + a.at, { type: 'basic', iconUrl: 'icons/icon.png', priority: 1,
              title: '🪐 Planète apparue devant une anomalie' + (a.lvl ? ' niv. ' + a.lvl : ''),
              message: '[' + a.dest + '] ' + (a.destName || '') + '\nL\'anomalie n\'est plus libre.' });
            tabsForAlert.set('rg-' + a.at, sender && sender.tab ? sender.tab.id : null);
            break;
          }
          const what = { hostile: 'Flotte hostile', spy: 'Espionnage', moonDestruction: 'Destruction de lune', acs: 'Attaque groupée' }[a.kind] || 'Attaque';
          const on = { anomaly: ' sur ta flotte en anomalie', moon: ' sur ta lune', planet: ' sur ta planète' }[a.target] || '';
          const mins = a.arrival ? Math.max(0, Math.round((a.arrival - Date.now()) / 60000)) : null;
          api.notifications.create('rg-' + a.at, {
            type: 'basic', iconUrl: 'icons/icon.png', priority: 2, requireInteraction: a.kind !== 'spy',
            title: '⚠ ' + what + ' en approche' + on,
            message: [a.dest ? '[' + a.dest + ']' + (a.destName ? ' ' + a.destName : '') : 'Regarde la liste des événements du jeu.',
              a.arrival ? 'Arrivée ' + new Date(a.arrival).toLocaleTimeString('fr-FR') + ' (dans ' + mins + ' min)' : '',
              a.origin ? 'Depuis [' + a.origin + ']' : ''].filter(Boolean).join('\n')
          });
          tabsForAlert.set('rg-' + a.at, sender.tab ? sender.tab.id : null);
        }
        break;
      }
      // @strict-end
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
