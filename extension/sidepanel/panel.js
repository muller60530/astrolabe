/* Panneau latéral de Radar Galactique Companion. */
(function () {
  'use strict';
  const api = globalThis.browser || chrome;
  const C = window.RadarCalc, P = window.RadarParse;
  const $ = (id) => document.getElementById(id);
  const fmt = C.fmt;
  const h = (tag, attrs, ...kids) => {
    const n = document.createElement(tag);
    for (const a in (attrs || {})) { if (a === 'class') n.className = attrs[a]; else if (a.startsWith('on')) n.addEventListener(a.slice(2), attrs[a]); else n.setAttribute(a, attrs[a]); }
    kids.flat().forEach((c) => { if (c != null) n.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c))); });
    return n;
  };
  const kv = (pairs) => h('div', { class: 'kv' }, pairs.flatMap(([k, v, hl]) => [h('span', { class: 'muted' }, k), h('span', { class: hl ? 'hl' : '' }, v)]));
  const send = (type, payload) => new Promise((res) => api.runtime.sendMessage({ type, payload }, (r) => res(r || {})));
  const apiCall = (path, opts) => new Promise((res) => api.runtime.sendMessage({ type: 'api', path, opts }, (r) => res(r || { ok: false, error: 'pas de réponse' })));

  let state = { context: null, universe: null, selectedReport: null, lastReports: [], spaceId: null, server: 'https://radargalactique.com' };

  // ------------------------------------------------------------ Onglets
  function tab(name) {
    document.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === name)));
    document.querySelectorAll('[data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== name; });
    if (name === 'targets') loadTargets();
    if (name === 'journal') renderJournal();
    // @strict-remove
    if (name === 'alerts') renderAlerts();
    // @strict-end
    api.storage.local.set({ panelTab: name });
  }
  document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => tab(b.dataset.tab)));

  // ------------------------------------------------------------ Univers et planète
  async function loadUniverse() {
    const ctx = state.context;
    $('planet').textContent = ctx && ctx.coords ? 'Planète active : ' + (ctx.planetName || '') + ' [' + ctx.coords + ']' : 'Ouvre une page du jeu pour détecter ta planète.';
    if (!ctx || !ctx.host) return;
    const r = await apiCall('/api/v1/universe?host=' + encodeURIComponent(ctx.host));
    state.universe = r.ok ? r.data : null;
    $('uni').textContent = state.universe ? state.universe.community.toUpperCase() + ' · ' + state.universe.name : ctx.host.split('.')[0];
    if (ctx.coords && !$('f-from').value) $('f-from').value = ctx.coords;
  }
  const uniSettings = () => {
    const u = state.universe;
    return u ? { galaxies: u.galaxies, systems: u.systems, donutGalaxy: u.donut_galaxy, donutSystem: u.donut_system, fleet: u.fleet_speed_war, deut: u.deut_save_factor }
      : { galaxies: 9, systems: 499, fleet: (state.context && state.context.fleetSpeedWar) || 1, deut: 1 };
  };

  // ------------------------------------------------------------ Rapport
  function renderReport() {
    const box = $('report-box');
    box.innerHTML = '';
    const r = state.selectedReport;
    if (!r) { box.appendChild(h('p', { class: 'muted' }, 'Ouvre un rapport d\'espionnage dans le jeu, ou colle son texte ci-dessous.')); return; }
    const loot = lootOf(r);
    const s = uniSettings();
    const from = state.context && C.parseCoords(state.context.coords), to = C.parseCoords(r.coords);
    let flight = '—';
    if (from && to) {
      const d = C.distance(from, to, s);
      const sp = C.shipSpeed(203, readTechs());
      const t = C.duration(d, sp, 100, s.fleet);
      flight = C.fmtDuration(t) + ' (GT, ' + fmt(C.fuel({ 203: C.transportersNeeded(loot, 203, 0) }, readTechs(), d, t, s.fleet, s.deut)) + ' deut.)';
    }
    const card = h('div', { class: 'card' },
      h('h3', {}, 'Rapport détecté'),
      h('div', {}, h('span', { class: 'coords' }, r.coords || '?'), ' ', r.player || '', r.moon ? ' · lune' : ''),
      kv([
        ['Métal', fmt(r.metal)], ['Cristal', fmt(r.crystal)], ['Deutérium', fmt(r.deuterium)],
        ['Butin (' + (r.lootPct || 50) + ' %)', fmt(lootOf(r)), true],
        ['Grands transporteurs', fmt(C.transportersNeeded(loot, 203, 0))],
        ['Petits transporteurs', fmt(C.transportersNeeded(loot, 202, 0))],
        ['Vol depuis ta planète', flight],
        ['Flotte / défense', fd(r)],
        ['Activité', r.activity != null ? r.activity + ' min' : '—']
      ]),
      ...[['Flotte', r.ships], ['Défense', r.defs]].filter(([, o]) => o && Object.keys(o).length).map(([t, o]) =>
        h('div', { class: 'small' }, h('strong', {}, t + ' : '), Object.keys(o).map((id) => C.name(id) + ' ' + fmt(o[id])).join(' · '))),
      r.tech && Object.keys(r.tech).length ? h('div', { class: 'small muted' }, 'Technologies : armes ' + (r.tech.weapons ?? '?') + ' · bouclier ' + (r.tech.shield ?? '?') + ' · protection ' + (r.tech.armor ?? '?')) : null,
      (!r.ships || !Object.keys(r.ships).length) && r.fleet !== 0 ? h('p', { class: 'small muted' }, 'Ouvre le rapport détaillé dans le jeu pour lire la flotte, la défense et les technologies.') : null);
    const actions = h('div', { class: 'row' },
      h('button', { type: 'button', class: 'primary', onclick: () => send('simulate', r) }, 'Simuler'),
      h('button', { type: 'button', onclick: async (e) => {
        const res = await send('addTarget', r);
        e.target.textContent = res.ok ? '✓ Ajoutée' : (res.error || 'Échec');
      } }, 'Ajouter aux cibles'),
      h('button', { type: 'button', onclick: async (e) => {
        const res = await apiCall('/api/v1/reports', { method: 'POST', body: { kind: 'spy', host: state.context && state.context.host, title: 'Espionnage ' + (r.coords || ''),
          public: !state.spaceId, space_id: state.spaceId || undefined, data: { coords: r.coords, player: r.player, metal: r.metal, crystal: r.crystal, deuterium: r.deuterium, activity: r.activity } } });
        if (res.ok) { navigator.clipboard && navigator.clipboard.writeText(res.data.url); e.target.textContent = '✓ Lien copié'; } else e.target.textContent = res.error || 'Échec';
      } }, 'Partager'));
    box.appendChild(card);
    box.appendChild(actions);
  }
  function renderReportList() {
    const ul = $('report-list');
    ul.innerHTML = '';
    (state.lastReports || []).slice().reverse().forEach((r) => ul.appendChild(h('li', {},
      h('span', {}, h('span', { class: 'coords' }, r.coords), ' ', r.player || '', h('span', { class: 'muted small' }, ' · ' + fmt(Math.floor((r.metal + r.crystal + r.deuterium) / 2)))),
      h('button', { type: 'button', class: 'small', onclick: () => { state.selectedReport = r; renderReport(); } }, 'Voir'))));
    if (!ul.children.length) ul.appendChild(h('li', { class: 'muted' }, 'Aucun rapport lu pour l\'instant.'));
  }

  // ------------------------------------------------------------ Tableau d'espionnage
  const SP = { age: 24, sort: 'loot', clean: false, hide: true, min: 0 };
  let spyTable = {};
  const short = (n) => (window.RadarReport ? window.RadarReport.short(n, 'fr') : fmt(n));
  const lootOf = (r) => C.plunder({ metal: r.metal || 0, crystal: r.crystal || 0, deuterium: r.deuterium || 0 }, Infinity, (r.lootPct || 50) / 100).available;
  const ago = (t) => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 60 ? m + ' min' : m < 1440 ? Math.floor(m / 60) + ' h' : Math.floor(m / 1440) + ' j'; };
  const fd = (r) => {
    const f = r.fleet === 0 ? '—' : r.fleetValue ? short(r.fleetValue) : (r.ships && Object.keys(r.ships).length ? '✓' : '?');
    const d = r.defense === 0 ? '—' : r.defValue ? short(r.defValue) : (r.defs && Object.keys(r.defs).length ? '✓' : '?');
    return f + ' / ' + d;
  };
  function currentList() {
    const host = state.context && state.context.host;
    return host && spyTable[host] ? spyTable[host] : Object.values(spyTable).flat();
  }
  async function markReport(r, patch) {
    const { spyTable: t = {} } = await api.storage.local.get('spyTable');
    const list = t[r.host] || [];
    const i = list.findIndex((x) => (x.msgId || x.coords + '|' + x.at) === (r.msgId || r.coords + '|' + r.at));
    if (i < 0) return;
    if (patch === null) list.splice(i, 1); else Object.assign(list[i], patch);
    t[r.host] = list;
    await api.storage.local.set({ spyTable: t });
  }
  function renderSpyTable() {
    const body = $('spy-body');
    body.innerHTML = '';
    const from = state.context && C.parseCoords(state.context.coords), s = uniSettings();
    let rows = currentList().map((r) => ({ r, loot: lootOf(r), dist: from && C.parseCoords(r.coords) ? C.distance(from, C.parseCoords(r.coords), s) : Infinity }));
    const total = rows.length;
    rows = rows.filter(({ r, loot }) => (!SP.age || Date.now() - (r.at || 0) <= SP.age * 3600e3)
      && (!SP.hide || !r.attacked) && !r.hidden
      && (!SP.clean || (r.fleet === 0 && r.defense === 0)) && loot >= SP.min);
    const by = { loot: (a, b) => b.loot - a.loot, age: (a, b) => (b.r.at || 0) - (a.r.at || 0), activity: (a, b) => (a.r.activity == null ? 99 : a.r.activity) - (b.r.activity == null ? 99 : b.r.activity), dist: (a, b) => a.dist - b.dist };
    rows.sort(by[SP.sort] || by.loot);
    $('spy-head').textContent = rows.length + ' rapport' + (rows.length > 1 ? 's' : '') + ' affiché' + (rows.length > 1 ? 's' : '') + ' sur ' + total
      + (rows.length ? ' · butin total ' + short(rows.reduce((x, y) => x + y.loot, 0)) : '');
    if (!rows.length) { body.appendChild(h('tr', {}, h('td', { colspan: '5', class: 'muted' }, total ? 'Aucun rapport ne passe les filtres.' : 'Ouvre tes rapports d\'espionnage dans la messagerie du jeu : ils s\'ajoutent ici.'))); return; }
    for (const { r, loot } of rows.slice(0, 150)) {
      const clean = r.fleet === 0 && r.defense === 0;
      const risky = (r.fleetValue || 0) > 0 || (r.defValue || 0) > 0 || (r.ships && Object.keys(r.ships).some((id) => +id !== 212 && +id !== 217)) || (r.defs && Object.keys(r.defs).length);
      const tr = h('tr', { class: (clean ? 'clean' : risky ? 'risky' : '') + (r.attacked ? ' attacked' : '') + (state.selectedReport && state.selectedReport.msgId === r.msgId ? ' sel' : '') },
        h('td', {}, h('span', { class: 'coords' }, r.coords + (r.moon ? ' L' : '')), h('div', { class: 'muted small' }, (r.player || '?') + (r.inactive ? ' (i)' : '') + (r.activity != null ? ' · ' + r.activity + ' min' : ''))),
        h('td', { class: 'num' }, short(loot), h('div', { class: 'muted small' }, fmt(C.transportersNeeded(loot, 203, 0)) + ' GT')),
        h('td', { class: 'num small' }, ago(r.at || Date.now())),
        h('td', { class: 'num small' }, fd(r)),
        h('td', { class: 'acts' },
          h('button', { type: 'button', class: 'icon', title: 'Simuler ce combat', 'aria-label': 'Simuler', onclick: (e) => { e.stopPropagation(); send('simulate', r); } }, '⚔'),
          h('button', { type: 'button', class: 'icon', title: r.attacked ? 'Remettre dans la liste' : 'Marquer comme attaquée', 'aria-label': 'Attaquée', onclick: (e) => { e.stopPropagation(); markReport(r, { attacked: !r.attacked }); } }, r.attacked ? '↺' : '✓'),
          h('button', { type: 'button', class: 'icon', title: 'Retirer du tableau', 'aria-label': 'Retirer', onclick: (e) => { e.stopPropagation(); markReport(r, null); } }, '✕')));
      tr.addEventListener('click', () => { state.selectedReport = r; renderReport(); renderSpyTable(); $('report-box').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); });
      body.appendChild(tr);
    }
  }
  const readSP = () => {
    SP.age = +$('sp-age').value; SP.sort = $('sp-sort').value; SP.clean = $('sp-clean').checked; SP.hide = $('sp-hide').checked;
    SP.min = window.RadarReport ? window.RadarReport.toNum($('sp-min').value || '0') : (+$('sp-min').value || 0);
    api.storage.local.set({ spyFilters: Object.assign({}, SP, { minText: $('sp-min').value }) });
    renderSpyTable();
  };
  ['sp-age', 'sp-sort', 'sp-clean', 'sp-hide'].forEach((id) => $(id).addEventListener('change', readSP));
  $('sp-min').addEventListener('input', readSP);
  $('sp-clear').addEventListener('click', async () => {
    const host = state.context && state.context.host;
    if (!host || !confirm('Vider le tableau d\'espionnage de cet univers ?')) return;
    const { spyTable: t = {} } = await api.storage.local.get('spyTable');
    delete t[host];
    await api.storage.local.set({ spyTable: t });
  });

  $('paste-go').addEventListener('click', () => {
    const r = P.spyReportFromText($('paste').value);
    if (!r) { $('paste').value = ''; $('paste').placeholder = 'Rapport non reconnu : copie tout le texte du rapport.'; return; }
    state.selectedReport = r; renderReport();
  });

  // ------------------------------------------------------------ Vol
  [202, 203, 204, 205, 206, 207, 215, 211, 213, 218, 219, 209, 210].forEach((id) => $('f-ship').appendChild(h('option', { value: id }, C.name(id))));
  $('f-ship').value = '203';
  const readTechs = () => ({ combustion: +$('f-comb').value || 0, impulse: +$('f-imp').value || 0, hyperspace: +$('f-hyp').value || 0 });
  ['f-comb', 'f-imp', 'f-hyp'].forEach((id) => $(id).addEventListener('change', () => api.storage.local.set({ techs: readTechs() })));
  $('f-go').addEventListener('click', () => {
    const a = C.parseCoords($('f-from').value), b = C.parseCoords($('f-to').value);
    const out = $('f-out'); out.innerHTML = '';
    if (!a || !b) { out.appendChild(h('p', { class: 'bad' }, 'Coordonnées attendues : G:SSS:P.')); return; }
    const s = uniSettings(), id = +$('f-ship').value, sp = C.shipSpeed(id, readTechs()), d = C.distance(a, b, s);
    const rows = [];
    for (let p = 100; p >= 10; p -= 10) {
      const t = C.duration(d, sp, p, s.fleet);
      rows.push(h('tr', {}, h('td', {}, p + ' %'), h('td', { class: 'n' }, C.fmtDuration(t)), h('td', { class: 'n' }, new Date(Date.now() + t * 1000).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }))));
    }
    out.appendChild(h('p', { class: 'muted small' }, 'Distance ' + fmt(d) + ' · vitesse ' + fmt(sp) + ' · flotte x' + s.fleet));
    out.appendChild(h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Vitesse'), h('th', { class: 'n' }, 'Durée'), h('th', { class: 'n' }, 'Arrivée'))), h('tbody', {}, rows)));
  });

  // ------------------------------------------------------------ Cibles
  async function loadTargets() {
    const box = $('targets'); box.innerHTML = '';
    if (!state.spaceId) { box.appendChild(h('p', { class: 'muted' }, 'Choisis un espace alliance dans les réglages.')); return; }
    const r = await apiCall('/api/v1/spaces/' + state.spaceId + '/targets');
    if (!r.ok) { box.appendChild(h('p', { class: 'bad' }, 'Cibles indisponibles : ' + r.error)); return; }
    $('space-name').textContent = 'Cibles partagées · ' + r.data.space.name;
    const ul = h('ul', { class: 'list' });
    r.data.targets.forEach((t) => {
      const claimed = t.claimed_by && !t.mine;
      ul.appendChild(h('li', {},
        h('div', {}, h('div', {}, h('span', { class: 'coords' }, t.coords), ' ', t.name || ''),
          h('div', { class: 'small ' + (t.mine ? 'good' : claimed ? 'warn' : 'muted') }, (t.loot ? fmt(t.loot) + ' · ' : '') + (t.mine ? 'réservée par toi' : claimed ? 'prise par ' + t.claimed_by : 'libre'))),
        claimed ? null : h('button', { type: 'button', class: 'small', onclick: async () => {
          await apiCall('/api/v1/spaces/' + state.spaceId + '/targets/' + t.id, { method: 'POST', body: { action: t.mine ? 'release' : 'claim', minutes: 90 } });
          loadTargets();
        } }, t.mine ? 'Libérer' : 'Réserver')));
    });
    if (!r.data.targets.length) ul.appendChild(h('li', { class: 'muted' }, 'Aucune cible.'));
    box.appendChild(ul);
  }
  $('t-refresh').addEventListener('click', loadTargets);

  // ------------------------------------------------------------ Journal
  async function renderJournal() {
    const { journal = [] } = await api.storage.local.get('journal');
    const since = Date.now() / 1000 - 7 * 86400;
    const recent = journal.filter((e) => e.at >= since).sort((a, b) => b.at - a.at);
    let res = 0, lost = 0;
    const n = { expedition: 0, combat: 0, debris: 0 };
    recent.forEach((e) => { const d = e.data || {}; n[e.kind] = (n[e.kind] || 0) + 1; res += (d.metal || 0) + (d.crystal || 0) + (d.deuterium || 0); lost += d.lost || 0; });
    $('j-kpi').innerHTML = '';
    [['Expéditions', n.expedition], ['Combats', n.combat], ['Recyclages', n.debris], ['Gains', C.fmt(res)], ['Pertes', C.fmt(lost)]].forEach(([k, v]) => $('j-kpi').appendChild(h('div', {}, h('span', { class: 'muted small' }, k), h('b', {}, v))));
    const labels = { resources: 'Expé : ressources', ships: 'Expé : vaisseaux', darkmatter: 'Expé : antimatière', combat: 'Expé : combat', delay: 'Expé : retard', lost: 'Expé : flotte perdue', nothing: 'Expé : rien', win: 'Combat gagné', loss: 'Combat perdu', draw: 'Combat nul', recycle: 'Recyclage' };
    const ul = $('j-list'); ul.innerHTML = '';
    recent.slice(0, 40).forEach((e) => {
      const d = e.data || {};
      const amount = (d.metal || 0) + (d.crystal || 0) + (d.deuterium || 0);
      ul.appendChild(h('li', {}, h('span', { class: 'small' }, new Date(e.at * 1000).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })),
        h('span', { class: (d.result === 'lost' || d.result === 'combat' || d.result === 'loss' || amount < 0) ? 'bad' : amount ? 'good' : 'muted' }, labels[e.kind === 'debris' ? 'recycle' : d.result] || d.result, amount ? ' ' + (amount > 0 ? '+' : '−') + fmt(Math.abs(amount)) : '', d.coords ? ' [' + d.coords + ']' : '')));
    });
  }

  function showAuto(j, on) {
    const el = $('j-auto'); if (!el) return;
    if (!on) { el.textContent = 'Envoi automatique coupé (Réglages).'; return; }
    el.textContent = !j ? 'Envoi automatique actif : rien d\'envoyé pour l\'instant.' : j.ok ? 'Envoi automatique actif : dernier envoi ' + new Date(j.at).toLocaleTimeString('fr-FR') + (j.sent ? ' (' + j.sent + ')' : '') + '.' : 'Envoi automatique : échec à ' + new Date(j.at).toLocaleTimeString('fr-FR') + ' — ' + j.error;
  }

  // ------------------------------------------------------------ Réglages
  async function loadSpaces() {
    const r = await apiCall('/api/v1/me');
    const sel = $('s-space');
    sel.innerHTML = ''; sel.appendChild(h('option', { value: '' }, 'Aucun'));
    if (!r.ok) { $('s-status').textContent = 'Non connecté : ' + r.error; $('s-status').className = 'small bad'; return; }
    $('s-status').textContent = 'Connecté en tant que ' + r.data.name + '.'; $('s-status').className = 'small good';
    r.data.spaces.forEach((s) => sel.appendChild(h('option', { value: s.id }, s.name)));
    sel.value = state.spaceId || '';
  }
  $('s-save').addEventListener('click', async () => {
    let server = $('s-server').value.trim().replace(/\/$/, '');
    if (!/^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(server)) { $('s-status').textContent = 'Adresse invalide (https obligatoire).'; return; }
    if (/^http:\/\//.test(server) && api.permissions) { await api.permissions.request({ origins: [server + '/*'] }).catch(() => false); }
    await api.storage.local.set({ server, token: $('s-token').value.trim() });
    lockAuto();
    state.server = server;
    loadSpaces(); loadUniverse();
  });
  // L'envoi automatique ne se coche qu'avec l'accord ET un jeton enregistré ; sans eux, il est décoché et rien ne part
  async function lockAuto() {
    const { token = '' } = await api.storage.local.get('token');
    const ok = $('s-consent').checked && !!token;
    $('s-auto').disabled = !ok;
    if (!ok && $('s-auto').checked) { $('s-auto').checked = false; await api.storage.local.set({ autoJournal: false }); }
    $('s-auto-why').textContent = ok ? '' : !token ? 'Enregistre d\'abord ton jeton (ci-dessus).' : 'Coche d\'abord « J\'autorise ces envois ».';
  }
  $('s-consent').addEventListener('change', async () => { await api.storage.local.set({ consent: $('s-consent').checked }); lockAuto(); });
  $('s-auto').addEventListener('change', async () => {
    await api.storage.local.set({ autoJournal: $('s-auto').checked });
    // Ce qui attend déjà part tout de suite
    if ($('s-auto').checked) { const r = await api.runtime.sendMessage({ type: 'pushJournal' }); $('j-status').textContent = r && r.ok ? (r.sent || 0) + ' entrée(s) envoyée(s).' : (r && r.error) || ''; }
  });
  $('j-push').addEventListener('click', async () => {
    $('j-status').className = 'small'; $('j-status').textContent = 'Envoi…';
    const r = await api.runtime.sendMessage({ type: 'pushJournal' });
    $('j-status').className = 'small ' + (r && r.ok ? 'good' : 'bad');
    $('j-status').textContent = r && r.ok ? (r.sent ? r.sent + ' expédition(s) envoyée(s).' : 'Rien de nouveau à envoyer.') : (r && r.error) || 'Échec de l\'envoi.';
  });
  $('s-space').addEventListener('change', () => { state.spaceId = $('s-space').value ? +$('s-space').value : null; api.storage.local.set({ spaceId: state.spaceId }); });

  // @strict-remove
  // ------------------------------------------------------------ Alertes d'attaque
  const ALERT_DEFAULTS = { alerts: true, sound: true, spy: false };
  const KIND = { hostile: 'Flotte hostile', spy: 'Espionnage', moonDestruction: 'Destruction de lune', acs: 'Attaque groupée', attack: 'Attaque' };
  const TARGET = { anomaly: 'flotte en anomalie', moon: 'lune', planet: 'planète', unknown: 'cible à vérifier' };
  async function renderAlerts() {
    const s = await api.storage.local.get(['alertSettings', 'alertLog', 'anomalies']);
    const a = Object.assign({}, ALERT_DEFAULTS, s.alertSettings || {});
    $('a-on').checked = a.alerts; $('a-sound').checked = a.sound; $('a-spy').checked = a.spy; $('a-orion').checked = !!a.orionPoll;
    const an = Object.keys(s.anomalies || {});
    $('a-anom').textContent = an.length ? an.map((c) => '[' + c + ']').join(' · ') : 'Aucune pour l\'instant : ouvre la liste des événements du jeu pendant une mission.';
    const log = (s.alertLog || []).slice().reverse();
    $('a-log').innerHTML = '';
    if (!log.length) $('a-log').appendChild(h('li', { class: 'muted' }, 'Aucune alerte.'));
    log.slice(0, 20).forEach((x) => $('a-log').appendChild(h('li', {},
      h('strong', {}, (KIND[x.kind] || 'Attaque') + ' · ' + (TARGET[x.target] || '')),
      h('div', { class: 'muted' }, [new Date(x.at).toLocaleString('fr-FR'), x.dest ? '[' + x.dest + ']' : '', x.origin ? 'depuis [' + x.origin + ']' : '', x.arrival ? 'arrivée ' + new Date(x.arrival).toLocaleTimeString('fr-FR') : ''].filter(Boolean).join(' · ')))));
  }
  ['a-on', 'a-sound', 'a-spy', 'a-orion'].forEach((id) => $(id).addEventListener('change', async () => {
    const { alertSettings = {} } = await api.storage.local.get('alertSettings');
    api.storage.local.set({ alertSettings: Object.assign({}, alertSettings, { alerts: $('a-on').checked, sound: $('a-sound').checked, spy: $('a-spy').checked, orionPoll: $('a-orion').checked }) });
  }));
  $('a-test').addEventListener('click', async () => {
    const tabs = await api.tabs.query({ url: 'https://*.ogame.gameforge.com/game/*' });
    if (!tabs.length) { $('a-test').textContent = 'Ouvre d\'abord un onglet du jeu'; setTimeout(() => { $('a-test').textContent = 'Tester l\'alerte'; }, 2000); return; }
    tabs.forEach((t) => api.tabs.sendMessage(t.id, { type: 'testAlert' }).catch(() => {}));
  });

  $('a-diag').addEventListener('click', async () => {
    const [t] = await api.tabs.query({ active: true, currentWindow: true, url: 'https://*.ogame.gameforge.com/game/*' });
    const tabs = t ? [t] : await api.tabs.query({ url: 'https://*.ogame.gameforge.com/game/*' });
    const out = $('a-diag-out');
    if (!tabs.length) { out.hidden = false; out.value = 'Ouvre d\'abord la page du jeu où tu vois l\'attaque (liste des événements, mouvements de flotte ou anomalie).'; return; }
    try {
      const d = await api.tabs.sendMessage(tabs[0].id, { type: 'diagnose' });
      out.hidden = false; out.value = JSON.stringify(d, null, 1);
      out.select();
      await navigator.clipboard.writeText(out.value).catch(() => {});
      $('a-diag').textContent = 'Copié'; setTimeout(() => { $('a-diag').textContent = 'Copier le diagnostic'; }, 1500);
    } catch (e) { out.hidden = false; out.value = 'Recharge l\'onglet du jeu (F5) puis réessaie : l\'extension n\'y est pas encore active.'; }
  });
  // @strict-end

  // ------------------------------------------------------------ Design du panneau
  function applyTheme(t) {
    document.documentElement.dataset.theme = t || 'nuit';
    document.querySelectorAll('#s-themes [data-theme]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.theme === (t || 'nuit'))));
  }
  document.querySelectorAll('#s-themes [data-theme]').forEach((b) => b.addEventListener('click', () => { applyTheme(b.dataset.theme); api.storage.local.set({ panelTheme: b.dataset.theme }); }));
  api.storage.local.get('panelTheme').then((s) => applyTheme(s && s.panelTheme));

  // ------------------------------------------------------------ État partagé
  async function init() {
    const s = await api.storage.local.get(['context', 'selectedReport', 'lastReports', 'spaceId', 'server', 'token', 'techs', 'panelTab', 'consent', 'spyTable', 'spyFilters']);
    spyTable = s.spyTable || {};
    if (s.spyFilters) { $('sp-age').value = String(s.spyFilters.age); $('sp-sort').value = s.spyFilters.sort; $('sp-clean').checked = !!s.spyFilters.clean; $('sp-hide').checked = s.spyFilters.hide !== false; $('sp-min').value = s.spyFilters.minText || ''; Object.assign(SP, s.spyFilters); }
    $('s-consent').checked = !!s.consent;
    const a = await api.storage.local.get(['autoJournal', 'journalAuto']);
    $('s-auto').checked = !!a.autoJournal; lockAuto();
    showAuto(a.journalAuto, a.autoJournal);
    $('j-site').href = (s.server || 'https://radargalactique.com').replace(/\/$/, '') + '/compte/suivi';
    Object.assign(state, { context: s.context || null, selectedReport: s.selectedReport || null, lastReports: s.lastReports || [], spaceId: s.spaceId || null });
    if (s.server) $('s-server').value = s.server;
    if (s.token) $('s-token').value = s.token;
    if (s.techs) { $('f-comb').value = s.techs.combustion; $('f-imp').value = s.techs.impulse; $('f-hyp').value = s.techs.hyperspace; }
    if (!state.selectedReport && state.lastReports.length) state.selectedReport = state.lastReports[state.lastReports.length - 1];
    renderReport(); renderReportList(); renderSpyTable(); tab(s.panelTab || 'report');
    await loadUniverse();
    renderReport();
    if (s.token) loadSpaces();
  }
  api.storage.onChanged.addListener((ch) => {
    if (ch.context) { state.context = ch.context.newValue; loadUniverse().then(() => { renderReport(); renderSpyTable(); }); }
    if (ch.spyTable) { spyTable = ch.spyTable.newValue || {}; renderSpyTable(); }
    if (ch.lastReports) { state.lastReports = ch.lastReports.newValue || []; renderReportList(); }
    if (ch.selectedReport) { state.selectedReport = ch.selectedReport.newValue; renderReport(); tab('report'); }
    if (ch.journal && !document.querySelector('[data-panel=journal]').hidden) renderJournal();
    if (ch.journalAuto || ch.autoJournal) api.storage.local.get(['autoJournal', 'journalAuto']).then((a) => showAuto(a.journalAuto, a.autoJournal));
    // @strict-remove
    if ((ch.alertLog || ch.anomalies || ch.alertSettings) && !document.querySelector('[data-panel=alerts]').hidden) renderAlerts();
    // @strict-end
  });
  init();
})();

// @strict-remove
// Version publique (lib/flavor.js) : pas d'onglet Alertes
if (globalThis.RadarFlavor && globalThis.RadarFlavor.alerts === false) {
  // L'onglet disparaît ; son contenu reste caché (jamais ouvert), pour que le reste du panneau fonctionne tel quel
  document.querySelectorAll('[data-tab="alerts"]').forEach((n) => { n.hidden = true; n.style.display = 'none'; });
}
// @strict-end
