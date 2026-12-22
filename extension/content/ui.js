/*
 * Interface de Radar Galactique dans les pages du jeu (sans ouvrir le panneau de l'extension) :
 *  - un bouton « Radar » en bas à droite de toutes les pages, qui ouvre un tiroir (espionnage, alertes) ;
 *  - le tableau d'espionnage en haut de la messagerie quand des rapports d'espionnage y sont affichés.
 * Tout est dans un Shadow DOM : le style du jeu et le nôtre ne se mélangent pas.
 * Lecture seule : aucun clic n'est fait dans le jeu, aucune requête ne lui est envoyée.
 */
(function () {
  'use strict';
  if (window.__radarUI || !window.RadarCalc) return;
  window.__radarUI = true;
  const api = globalThis.browser || chrome;
  const C = window.RadarCalc, R = window.RadarReport;
  const host = location.host;
  const send = (type, payload) => { try { api.runtime.sendMessage({ type, payload }, () => void api.runtime.lastError); } catch (e) {} };
  const ask = (msg) => new Promise((res) => { try { api.runtime.sendMessage(msg, (r) => { void api.runtime.lastError; res(r || { ok: false }); }); } catch (e) { res({ ok: false }); } });
  const planetInfo = {};   // coords → résultat de la vérification des planètes
  const fmt = (n) => Math.round(n || 0).toLocaleString('fr-FR');
  const short = (n) => (R ? R.short(n, 'fr') : fmt(n));
  const h = (tag, attrs, ...kids) => {
    const n = document.createElement(tag);
    for (const a in (attrs || {})) { if (a.startsWith('on')) n.addEventListener(a.slice(2), attrs[a]); else if (attrs[a] != null) n.setAttribute(a, attrs[a]); }
    kids.flat().forEach((c) => c != null && n.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c));
    return n;
  };
  const meta = (n) => { const el = document.querySelector('meta[name="' + n + '"]'); return el ? el.getAttribute('content') : null; };

  let state = { spyTable: {}, filters: { age: 0, sort: 'loot', clean: false, hide: true, min: 0, minText: '' }, alertSettings: { alerts: true, sound: true, spy: false }, theme: 'nuit', ui: { launcher: true, inline: true }, empire: {}, journal: [], reminders: { on: true, before: 1, returnsOnly: true } };

  // ------------------------------------------------------------ Style (isolé)
  const CSS = `
  :host { all: initial; }
  * { box-sizing: border-box; font-family: Inter, "Segoe UI", system-ui, sans-serif; }
  .t { --bg:#0B1020; --card:#121A30; --line:#1F2947; --ink:#E8ECF6; --muted:#9AA4BD; --amber:#F5B544; --good:#34d399; --bad:#f87171; color: var(--ink); font-size: 13px; line-height: 1.4; }
  .t[data-theme="neon"] { --bg:#07000f; --card:#140726; --line:#2a1146; --ink:#f6f0ff; --muted:#a596d0; --amber:#00f0ff; --good:#39ff88; --bad:#ff4d9d; }
  .t[data-theme="classique"] { --bg:#0c1117; --card:#17212b; --line:#24323f; --ink:#d8e3ec; --muted:#7f97a9; --amber:#ff9b00; --good:#8fd14f; --bad:#e8664f; }
  .t[data-theme="empire"] { --bg:#120604; --card:#24100c; --line:#3a1c15; --ink:#fbeee0; --muted:#b4937c; --amber:#e8b04a; --good:#a3e35f; --bad:#ff6a4a; }
  .t[data-theme="clair"] { --bg:#f4f6fb; --card:#ffffff; --line:#e2e6ef; --ink:#111827; --muted:#5b6475; --amber:#b45309; --good:#047857; --bad:#b91c1c; }
  button, select, input { font: inherit; color: var(--ink); background: var(--card); border: 1px solid var(--line); border-radius: 8px; padding: 5px 9px; }
  button { cursor: pointer; } button:hover { border-color: var(--amber); }
  button.primary { background: var(--amber); color: #1a1405; border-color: var(--amber); font-weight: 700; }
  input[type=checkbox] { width: 15px; height: 15px; padding: 0; accent-color: var(--amber); vertical-align: -2px; }
  .muted { color: var(--muted); } .small { font-size: 12px; }
  .coords { color: var(--amber); font-weight: 700; cursor: pointer; }
  /* Bouton flottant */
  .launch { position: fixed; right: 16px; bottom: 16px; z-index: 2147483000; display: flex; align-items: center; gap: 6px; padding: 9px 14px; border-radius: 999px;
    background: var(--bg); border: 1px solid var(--amber); color: var(--ink); font-weight: 700; box-shadow: 0 6px 24px rgba(0,0,0,.45); }
  .launch .dot { min-width: 20px; height: 20px; border-radius: 10px; background: var(--amber); color: #1a1405; font-size: 12px; display: inline-flex; align-items: center; justify-content: center; padding: 0 5px; }
  /* Tiroir */
  .drawer { position: fixed; top: 0; right: 0; bottom: 0; width: min(440px, 96vw); z-index: 2147483001; background: var(--bg); border-left: 1px solid var(--line);
    box-shadow: -10px 0 40px rgba(0,0,0,.5); display: flex; flex-direction: column; transform: translateX(105%); transition: transform .18s ease; }
  .drawer.open { transform: none; }
  .dh { display: flex; align-items: center; justify-content: space-between; padding: 12px 14px; border-bottom: 1px solid var(--line); }
  .dh strong { font-size: 15px; } .dh strong span { color: var(--amber); }
  .tabs { display: flex; gap: 4px; padding: 8px 10px 0; border-bottom: 1px solid var(--line); }
  .tabs button { border: 0; border-bottom: 2px solid transparent; border-radius: 0; background: none; padding: 6px 10px; color: var(--muted); }
  .tabs button[aria-selected=true] { color: var(--amber); border-bottom-color: var(--amber); }
  .db { overflow: auto; padding: 12px 14px; display: grid; gap: 10px; align-content: start; flex: 1; }
  /* Tableau */
  .filters { display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: center; }
  .filters select { flex: 1 1 120px; } .filters input[type=text] { width: 90px; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: .04em; color: var(--muted); padding: 4px; border-bottom: 1px solid var(--line); font-weight: 600; }
  td { padding: 6px 4px; border-bottom: 1px solid var(--line); vertical-align: top; }
  td.num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  tr.clean td:first-child { box-shadow: inset 3px 0 0 var(--good); } tr.risky td:first-child { box-shadow: inset 3px 0 0 var(--bad); }
  tr.attacked { opacity: .45; }
  td.acts { white-space: nowrap; text-align: right; } td.acts button { width: 28px; height: 28px; padding: 0; margin-left: 2px; }
  td.acts button.go { background: var(--amber); border-color: var(--amber); }
  .inline { margin: 8px 0 12px; border: 1px solid var(--line); border-radius: 12px; background: var(--bg); overflow: hidden; }
  .inline summary { list-style: none; cursor: pointer; padding: 10px 14px; display: flex; justify-content: space-between; align-items: center; gap: 10px; }
  .inline summary::-webkit-details-marker { display: none; }
  .inline summary strong span { color: var(--amber); }
  .inline .ib { padding: 0 14px 12px; display: grid; gap: 8px; }
  .detail { border: 1px solid var(--line); border-radius: 10px; padding: 10px; background: var(--card); display: grid; gap: 4px; }
  label.row { display: flex; gap: 8px; align-items: center; }
  `;

  // ------------------------------------------------------------ Données
  const key = (r) => r.msgId || r.coords + '|' + r.at;
  const lootOf = (r) => C.plunder({ metal: r.metal || 0, crystal: r.crystal || 0, deuterium: r.deuterium || 0 }, Infinity, (r.lootPct || 50) / 100).available;
  const ago = (t) => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 60 ? m + ' min' : m < 1440 ? Math.floor(m / 60) + ' h' : Math.floor(m / 1440) + ' j'; };
  const hasShips = (r) => r.ships && Object.keys(r.ships).some((id) => +id !== 212 && +id !== 217);
  const fd = (r) => (r.fleet === 0 ? '—' : r.fleetValue ? short(r.fleetValue) : hasShips(r) ? '✓' : '?') + ' / ' + (r.defense === 0 ? '—' : r.defValue ? short(r.defValue) : (r.defs && Object.keys(r.defs).length ? '✓' : '?'));
  async function patch(r, change) {
    const { spyTable: t = {} } = await api.storage.local.get('spyTable');
    const list = t[r.host || host] || [];
    const i = list.findIndex((x) => key(x) === key(r));
    if (i < 0) return;
    if (change === null) list.splice(i, 1); else Object.assign(list[i], change);
    t[r.host || host] = list;
    await api.storage.local.set({ spyTable: t });
  }
  function rows() {
    const F = state.filters;
    const from = C.parseCoords(meta('ogame-planet-coordinates') || '');
    const uni = { galaxies: 9, systems: 499, fleet: +(meta('ogame-universe-speed-fleet-war') || meta('ogame-universe-speed-fleet') || 1), deut: 1 };
    let list = (state.spyTable[host] || []).map((r) => ({ r, loot: lootOf(r), dist: from && C.parseCoords(r.coords) ? C.distance(from, C.parseCoords(r.coords), uni) : Infinity }));
    const total = list.length;
    list = list.filter(({ r, loot }) => (!F.age || Date.now() - (r.at || 0) <= F.age * 3600e3) && (!F.hide || !r.attacked) && !r.hidden
      && (!F.clean || (r.fleet === 0 && r.defense === 0)) && loot >= (F.min || 0));
    const by = { loot: (a, b) => b.loot - a.loot, age: (a, b) => (b.r.at || 0) - (a.r.at || 0), activity: (a, b) => (a.r.activity == null ? 99 : a.r.activity) - (b.r.activity == null ? 99 : b.r.activity), dist: (a, b) => a.dist - b.dist };
    list.sort(by[F.sort] || by.loot);
    return { list, total };
  }
  const setFilters = (patchF) => { state.filters = Object.assign({}, state.filters, patchF); api.storage.local.set({ spyFilters: state.filters }); };

  // ------------------------------------------------------------ Composants
  let selected = null;
  function filtersBar() {
    const F = state.filters;
    const sel = (opts, val, on) => { const s = h('select', {}, opts.map(([v, l]) => { const o = h('option', { value: v }, l); if (String(v) === String(val)) o.selected = true; return o; })); s.addEventListener('change', () => on(s.value)); return s; };
    const chk = (label, val, on) => { const i = h('input', { type: 'checkbox' }); i.checked = !!val; i.addEventListener('change', () => on(i.checked)); return h('label', { class: 'row small' }, i, label); };
    const min = h('input', { type: 'text', inputmode: 'numeric', placeholder: 'butin min', value: F.minText || '' });
    min.addEventListener('change', () => setFilters({ minText: min.value, min: R ? R.toNum(min.value || '0') : +min.value || 0 }));
    return h('div', { class: 'filters' },
      sel([[1, '< 1 h'], [6, '< 6 h'], [24, '< 24 h'], [0, 'Tous']], F.age, (v) => setFilters({ age: +v })),
      sel([['loot', 'Butin'], ['age', 'Récents'], ['activity', 'Activité'], ['dist', 'Distance']], F.sort, (v) => setFilters({ sort: v })),
      min, chk('Sans flotte ni défense', F.clean, (v) => setFilters({ clean: v })), chk('Masquer les attaqués', F.hide, (v) => setFilters({ hide: v })));
  }
  function table(limit) {
    const { list, total } = rows();
    const body = h('tbody');
    if (!list.length) body.appendChild(h('tr', {}, h('td', { colspan: '5', class: 'muted' }, total ? h('span', {}, 'Aucun rapport ne passe les filtres. ', h('button', { onclick: () => setFilters({ age: 0, clean: false, min: 0, minText: '' }) }, 'Tout afficher')) : 'Ouvre tes rapports d\'espionnage dans la messagerie : ils s\'ajoutent ici.')));
    for (const { r, loot } of list.slice(0, limit || 100)) {
      const clean = r.fleet === 0 && r.defense === 0;
      const risky = (r.fleetValue || 0) > 0 || (r.defValue || 0) > 0 || hasShips(r) || (r.defs && Object.keys(r.defs).length);
      const tr = h('tr', { class: (clean ? 'clean' : risky ? 'risky' : '') + (r.attacked ? ' attacked' : '') },
        h('td', {}, h('span', { class: 'coords', title: 'Copier les coordonnées', onclick: (e) => { e.stopPropagation(); navigator.clipboard && navigator.clipboard.writeText(r.coords); } }, r.coords + (r.moon ? ' L' : '')),
          h('div', { class: 'muted small' }, (r.player || '?') + (r.inactive ? ' (i)' : '') + (r.activity != null ? ' · ' + r.activity + ' min' : ''))),
        h('td', { class: 'num' }, short(loot), h('div', { class: 'muted small' }, fmt(C.transportersNeeded(loot, 203, 0)) + ' GT · ' + fmt(C.transportersNeeded(loot, 202, 0)) + ' PT')),
        h('td', { class: 'num small' }, ago(r.at || Date.now())),
        h('td', { class: 'num small' }, fd(r)),
        h('td', { class: 'acts' },
          window.RadarRaid ? h('button', { class: 'go', title: window.RadarRaid.label(r) + ' (page d\'envoi du jeu préremplie ; tu cliques sur « Envoyer »)', onclick: (e) => { e.stopPropagation(); attack(r); } }, '🚀') : null,
          h('button', { title: 'Simuler ce combat (ouvre le simulateur prérempli)', onclick: (e) => { e.stopPropagation(); send('simulate', r); } }, '⚔'),
          h('button', { title: r.attacked ? 'Remettre dans la liste' : 'Marquer comme attaquée', onclick: (e) => { e.stopPropagation(); patch(r, { attacked: !r.attacked }); } }, r.attacked ? '↺' : '✓'),
          h('button', { title: 'Retirer du tableau', onclick: (e) => { e.stopPropagation(); patch(r, null); } }, '✕')));
      tr.addEventListener('click', () => { selected = key(r) === selected ? null : key(r); renderAll(); });
      body.appendChild(tr);
      if (selected === key(r)) body.appendChild(h('tr', {}, h('td', { colspan: '5' }, detail(r))));
    }
    const sum = list.reduce((x, y) => x + y.loot, 0);
    return h('div', {},
      h('div', { class: 'muted small' }, list.length + ' / ' + total + ' rapports · butin total ' + short(sum)),
      h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Cible'), h('th', {}, 'Butin'), h('th', {}, 'Âge'), h('th', {}, 'F / D'), h('th', {}))), body));
  }
  function detail(r) {
    const line = (label, o) => o && Object.keys(o).length ? h('div', { class: 'small' }, h('strong', {}, label + ' : '), Object.keys(o).map((id) => C.name(id) + ' ' + fmt(o[id])).join(' · ')) : null;
    return h('div', { class: 'detail' },
      h('div', { class: 'small' }, 'Métal ' + short(r.metal) + ' · Cristal ' + short(r.crystal) + ' · Deutérium ' + short(r.deuterium) + ' · butin ' + (r.lootPct || 50) + ' %'),
      line('Flotte', r.ships), line('Défense', r.defs),
      r.tech && Object.keys(r.tech).length ? h('div', { class: 'small muted' }, 'Armes ' + (r.tech.weapons ?? '?') + ' · bouclier ' + (r.tech.shield ?? '?') + ' · protection ' + (r.tech.armor ?? '?')) : null,
      !hasShips(r) && r.fleet !== 0 ? h('div', { class: 'small muted' }, 'Ouvre le rapport détaillé pour lire la flotte, la défense et les technologies.') : null,
      planetsBox(r),
      h('div', { style: 'display:flex;flex-wrap:wrap;gap:6px' },
        window.RadarRaid ? h('button', { class: 'primary', onclick: () => attack(r) }, window.RadarRaid.label(r)) : null,
        h('button', { onclick: () => send('simulate', r) }, '⚔ Simuler'), h('button', { onclick: () => send('addTarget', r) }, 'Ajouter aux cibles d\'alliance')));
  }
  /** Ouvre la page d'envoi de flotte du jeu préremplie et marque la cible comme attaquée (dans le tableau seulement). */
  function attack(r) {
    const url = window.RadarRaid && window.RadarRaid.url(r);
    if (!url) return;
    patch(r, { attacked: true, attackedAt: Date.now() }).finally(() => { location.href = url; });
  }
  function alertsTab() {
    const S = state.alertSettings;
    const chk = (label, k) => { const i = h('input', { type: 'checkbox' }); i.checked = !!S[k]; i.addEventListener('change', () => { state.alertSettings = Object.assign({}, S, { [k]: i.checked }); api.storage.local.set({ alertSettings: state.alertSettings }); }); return h('label', { class: 'row' }, i, label); };
    return h('div', { style: 'display:grid;gap:8px' },
      chk('Me prévenir d\'une attaque', 'alerts'), chk('Avec un son', 'sound'), chk('Aussi pour les espionnages', 'spy'),
      h('p', { class: 'small muted' }, 'L\'alerte lit l\'indicateur d\'attaque et la liste des événements affichés par le jeu. Rien n\'est envoyé, aucune flotte ne bouge.'),
      h('div', {}, h('button', { onclick: () => window.postMessage({ radar: 'testAlert' }, location.origin) }, 'Tester l\'alerte')),
      remindersBox());
  }
  function raidSettings() {
    const RS = (window.RadarRaid && window.RadarRaid.settings) || { ship: 203, margin: 10, hyper: 0 };
    const save = (k, v) => { const n = Object.assign({}, RS, { [k]: v }); api.storage.local.set({ raidSettings: n }); };
    const ship = h('select', {}, [[203, 'Grand transporteur'], [202, 'Petit transporteur'], [219, 'Éclaireur']].map(([v, l]) => { const o = h('option', { value: v }, l); if (+RS.ship === v) o.selected = true; return o; }));
    ship.addEventListener('change', () => save('ship', +ship.value));
    const margin = h('input', { type: 'number', min: '0', max: '100', value: RS.margin, style: 'width:70px' });
    margin.addEventListener('change', () => save('margin', +margin.value || 0));
    const hyper = h('input', { type: 'number', min: '0', max: '40', value: RS.hyper, style: 'width:70px' });
    hyper.addEventListener('change', () => save('hyper', +hyper.value || 0));
    return h('div', { style: 'display:grid;gap:6px' },
      h('div', { class: 'small muted' }, 'Raid prérempli (bouton 🚀)'),
      h('label', { class: 'row small' }, 'Vaisseau de pillage', ship),
      h('label', { class: 'row small' }, 'Marge en plus (%)', margin, 'Hyperespace', hyper),
      h('p', { class: 'small muted' }, 'Le bouton ouvre la page d\'envoi de flotte du jeu avec la cible, la mission « Attaquer » et les transporteurs. Tu vérifies, tu choisis la vitesse et c\'est toi qui cliques sur « Envoyer ».'));
  }
  function uiTab() {
    const themes = [['nuit', 'Nuit'], ['classique', 'Classique'], ['neon', 'Néon'], ['empire', 'Empire'], ['clair', 'Clair']];
    const chk = (label, k) => { const i = h('input', { type: 'checkbox' }); i.checked = state.ui[k] !== false; i.addEventListener('change', () => { state.ui = Object.assign({}, state.ui, { [k]: i.checked }); api.storage.local.set({ inPageUI: state.ui }); }); return h('label', { class: 'row' }, i, label); };
    return h('div', { style: 'display:grid;gap:10px' },
      h('div', {}, h('div', { class: 'small muted' }, 'Design'), h('div', { style: 'display:flex;flex-wrap:wrap;gap:6px;margin-top:6px' },
        themes.map(([k, l]) => h('button', { class: state.theme === k ? 'primary' : '', onclick: () => api.storage.local.set({ panelTheme: k }) }, l)))),
      raidSettings(),
      chk('Tableau d\'espionnage en haut de la messagerie', 'inline'),
      chk('Bouton « Radar » sur toutes les pages', 'launcher'),
      h('p', { class: 'small muted' }, 'Raccourci : Alt + R ouvre ou ferme ce tiroir. Les autres outils (temps de vol, cibles d\'alliance, journal) sont dans le panneau de l\'extension.'));
  }



  // ------------------------------------------------------------ Planètes manquantes (astrophysique)
  const maxPlanets = (astro) => astro == null ? null : Math.ceil(astro / 2) + 1;
  function planetsBox(r) {
    const astro = r.tech && r.tech.astrophysics != null ? r.tech.astrophysics : null;
    const info = planetInfo[r.coords];
    const box = h('div', { class: 'small', style: 'border-top:1px solid var(--line);padding-top:6px;display:grid;gap:4px' });
    const max = maxPlanets(astro);
    box.appendChild(h('div', {}, h('strong', {}, 'Planètes : '),
      astro == null ? 'astrophysique inconnue (ouvre le rapport détaillé : elle est dans la recherche)' : 'astrophysique ' + astro + ' → jusqu\'à ' + max + ' planètes (plus avec la classe Explorateur)'));
    if (!info) {
      box.appendChild(h('div', {}, h('button', { onclick: (e) => { e.stopPropagation(); checkPlanets(r); } }, 'Vérifier les planètes du joueur'),
        h('span', { class: 'muted' }, ' compare avec la carte publique du jeu')));
      return box;
    }
    if (info.loading) { box.appendChild(h('div', { class: 'muted' }, 'Recherche…')); return box; }
    if (info.error) { box.appendChild(h('div', { class: 'muted' }, info.error)); return box; }
    const seenElsewhere = info.seen.filter((c) => !info.planets.some((p) => p.coords === c));
    const known = info.planets.length + seenElsewhere.length;
    const missing = max != null ? Math.max(0, max - known) : null;
    box.appendChild(h('div', {}, info.planets.length + ' sur la carte publique' + (info.map_at ? ' du ' + new Date(info.map_at).toLocaleDateString('fr-FR') : '')
      + (seenElsewhere.length ? ' + ' + seenElsewhere.length + ' vue' + (seenElsewhere.length > 1 ? 's' : '') + ' en galaxie par toi' : '')
      + (missing != null ? ' → ' : ''), missing != null ? h('strong', { style: 'color:' + (missing ? 'var(--bad)' : 'var(--good)') }, missing ? missing + ' manquante' + (missing > 1 ? 's' : '') : 'aucune manquante') : ''));
    box.appendChild(h('div', { class: 'muted' }, info.planets.map((p) => p.coords + (p.moon ? ' L' : '')).concat(seenElsewhere.map((c) => c + ' (vue)')).join(' · ')));
    if (missing) box.appendChild(h('div', {}, h('button', { class: 'primary', onclick: (e) => { e.stopPropagation(); startHunt(r, info, max); } }, 'Recherche rapide en galaxie'),
      h('span', { class: 'muted' }, ' ouvre un par un les systèmes autour de ses planètes')));
    return box;
  }
  async function checkPlanets(r) {
    planetInfo[r.coords] = { loading: true }; renderAll();
    const res = await ask({ type: 'api', path: '/api/v1/planetes-joueur?host=' + encodeURIComponent(host) + '&c=' + encodeURIComponent(r.coords) });
    if (!res.ok || !res.data || !res.data.player) { planetInfo[r.coords] = { error: res.ok ? 'Joueur introuvable sur la carte publique (planète trop récente ?).' : 'Univers non suivi par Radar Galactique, ou site injoignable.' }; renderAll(); return; }
    const d = res.data;
    // Planètes de ce joueur vues dans tes passages en galaxie
    const { galaxySeen = {} } = await api.storage.local.get('galaxySeen');
    const seen = [];
    const name = (r.player || d.player.name).toLowerCase();
    for (const k in galaxySeen[host] || {}) { const sys = galaxySeen[host][k]; for (const pos in sys.p) if (sys.p[pos].toLowerCase() === name) seen.push(k + ':' + pos); }
    planetInfo[r.coords] = Object.assign({}, d, { seen, name: d.player.name });
    renderAll();
  }
  async function startHunt(r, info, max) {
    const { galaxySeen = {} } = await api.storage.local.get('galaxySeen');
    const seenHere = galaxySeen[host] || {};
    const mapAt = info.map_at ? new Date(info.map_at).getTime() : 0;
    const u = info.universe || {};
    const systems = u.systems || 499, donut = u.donut_system !== false;
    const known = info.planets.map((p) => p.coords).concat(info.seen);
    // Systèmes à voir : autour de chaque planète connue (les colonies sont souvent proches), les plus proches d'abord.
    const cand = new Map();
    for (const c of known) {
      const [g, s0] = c.split(':').map(Number);
      for (let d = 0; d <= 6; d++) for (const sgn of d ? [-1, 1] : [1]) {
        let s1 = s0 + sgn * d;
        if (s1 < 1 || s1 > systems) { if (!donut) continue; s1 = ((s1 - 1 + systems) % systems) + 1; }
        const k = g + ':' + s1;
        const v = seenHere[k];
        if (v && v.t > mapAt) continue;          // déjà vu depuis la carte publique
        if (!cand.has(k) || cand.get(k) > d) cand.set(k, d);
      }
    }
    const list = [...cand.entries()].sort((a, b) => a[1] - b[1]).map(([k]) => k).slice(0, 60);
    if (!list.length) { planetInfo[r.coords] = Object.assign({}, info, { error: 'Tous les systèmes voisins ont déjà été vus depuis la carte publique.' }); renderAll(); return; }
    await api.storage.local.set({ hunt: { host, player: info.name, known, found: [], list, idx: 0, max, at: Date.now() } });
    const [g, s1] = list[0].split(':');
    location.href = location.origin + '/game/index.php?page=ingame&component=galaxy&galaxy=' + g + '&system=' + s1;
  }

  // ------------------------------------------------------------ Import des rapports déjà présents
  function importBox() {
    const ta = h('textarea', { rows: '4', placeholder: 'Dans la messagerie, onglet Espionnage : sélectionne tout (Ctrl+A), copie (Ctrl+C) et colle ici. Recommence page par page.', style: 'width:100%;min-height:80px' });
    const out = h('span', { class: 'small muted' });
    return h('details', {}, h('summary', { class: 'small', style: 'cursor:pointer' }, 'Importer des rapports déjà reçus'),
      h('div', { style: 'display:grid;gap:6px;margin-top:6px' }, ta,
        h('div', {}, h('button', { onclick: () => {
          const list = window.RadarParse ? window.RadarParse.spyReportsFromBulkText(ta.value) : [];
          if (!list.length) { out.textContent = 'Aucun rapport d\'espionnage reconnu dans ce texte.'; return; }
          send('reports', list);
          out.textContent = list.length + ' rapport' + (list.length > 1 ? 's' : '') + ' ajouté' + (list.length > 1 ? 's' : '') + '.';
          ta.value = '';
        } }, 'Importer'), ' ', out),
        h('p', { class: 'small muted' }, 'Les rapports que tu ouvres ou fais défiler dans la messagerie s\'ajoutent tout seuls ; cet import sert pour les anciens, d\'un coup.')));
  }

  // ------------------------------------------------------------ Empire
  function empireTab() {
    const e = state.empire[host];
    if (!e || !e.planets.length) return h('p', { class: 'muted' }, 'Ouvre une page du jeu : la liste de tes planètes est lue dans la colonne de droite du jeu.');
    const tot = { metal: 0, crystal: 0, deuterium: 0 };
    const body = h('tbody');
    const row = (label, coords, d, moon) => {
      if (d) { tot.metal += d.metal || 0; tot.crystal += d.crystal || 0; tot.deuterium += d.deuterium || 0; }
      return h('tr', {},
        h('td', {}, h('span', { class: 'coords' }, coords + (moon ? ' L' : '')), h('div', { class: 'muted small' }, label)),
        h('td', { class: 'num' }, d ? short(d.metal) : '—'), h('td', { class: 'num' }, d ? short(d.crystal) : '—'), h('td', { class: 'num' }, d ? short(d.deuterium) : '—'),
        h('td', { class: 'num small muted' }, d ? ago(d.at) : 'jamais vue'));
    };
    for (const p of e.planets) {
      body.appendChild(row(p.name, p.coords, e.seen[p.coords], false));
      if (p.moon) body.appendChild(row('Lune', p.coords, e.seen[p.coords + 'L'], true));
    }
    return h('div', { style: 'display:grid;gap:8px' },
      h('div', { class: 'small' }, h('strong', {}, short(tot.metal + tot.crystal + tot.deuterium)), ' de ressources à quai · métal ' + short(tot.metal) + ' · cristal ' + short(tot.crystal) + ' · deutérium ' + short(tot.deuterium)),
      h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Planète'), h('th', {}, 'Métal'), h('th', {}, 'Cristal'), h('th', {}, 'Deut.'), h('th', {}, 'Vu'))), body),
      h('p', { class: 'small muted' }, 'Les ressources d\'une planète sont relevées quand tu ouvres une page du jeu sur elle. « Vu » indique depuis quand.'));
  }

  // ------------------------------------------------------------ Expéditions
  function expeTab() {
    const days = state.expeDays || 7;
    const since = Date.now() - days * 86400e3;
    const list = state.journal.filter((x) => x.host === host && x.at * 1000 >= since);
    const by = {}; const res = { metal: 0, crystal: 0, deuterium: 0, darkmatter: 0 };
    list.forEach((x) => { by[x.data.result] = (by[x.data.result] || 0) + 1; for (const k in res) res[k] += x.data[k] || 0; });
    const L = { resources: 'Ressources', darkmatter: 'Antimatière', ships: 'Vaisseaux', combat: 'Combat', delay: 'Retard', lost: 'Flotte perdue', nothing: 'Rien' };
    const sel = h('select', {}, [[1, '24 h'], [7, '7 jours'], [30, '30 jours']].map(([v, l]) => { const o = h('option', { value: v }, l); if (v === days) o.selected = true; return o; }));
    sel.addEventListener('change', () => { state.expeDays = +sel.value; renderAll(); });
    const max = Math.max(1, ...Object.values(by));
    return h('div', { style: 'display:grid;gap:8px' },
      h('div', { class: 'filters' }, sel, h('span', { class: 'small muted' }, list.length + ' expédition' + (list.length > 1 ? 's' : '') + ' lue' + (list.length > 1 ? 's' : ''))),
      list.length ? h('div', { class: 'small' }, h('strong', {}, short(res.metal + res.crystal + res.deuterium)), ' rapportés · métal ' + short(res.metal) + ' · cristal ' + short(res.crystal) + ' · deutérium ' + short(res.deuterium) + (res.darkmatter ? ' · antimatière ' + short(res.darkmatter) : '')) : null,
      h('div', { style: 'display:grid;gap:4px' }, Object.keys(L).filter((k) => by[k]).map((k) => h('div', { style: 'display:grid;grid-template-columns:110px 1fr 70px;gap:8px;align-items:center' },
        h('span', { class: 'small' }, L[k]), h('span', { style: 'height:10px;border-radius:5px;background:var(--amber);width:' + Math.round(100 * by[k] / max) + '%' }),
        h('span', { class: 'small num' }, by[k] + ' · ' + Math.round(100 * by[k] / list.length) + ' %')))),
      h('p', { class: 'small muted' }, 'Le journal se remplit quand tu ouvres tes messages d\'expédition. Il reste dans ton navigateur.'));
  }

  // ------------------------------------------------------------ Rappels de flotte
  function remindersBox() {
    const R0 = state.reminders;
    const save = (k, v) => api.storage.local.set({ fleetReminders: Object.assign({}, R0, { [k]: v }) });
    const on = h('input', { type: 'checkbox' }); on.checked = R0.on !== false; on.addEventListener('change', () => save('on', on.checked));
    const all = h('input', { type: 'checkbox' }); all.checked = R0.returnsOnly === false; all.addEventListener('change', () => save('returnsOnly', !all.checked));
    const before = h('input', { type: 'number', min: '0', max: '30', value: R0.before ?? 1, style: 'width:60px' }); before.addEventListener('change', () => save('before', +before.value || 0));
    return h('div', { style: 'display:grid;gap:6px;border-top:1px solid var(--line);padding-top:10px' },
      h('strong', {}, 'Rappels de flotte'),
      h('label', { class: 'row' }, on, 'Me prévenir du retour de mes flottes'),
      h('label', { class: 'row' }, all, 'Aussi à l\'arrivée des flottes à l\'aller'),
      h('label', { class: 'row small' }, 'Prévenir', before, 'minute(s) avant'),
      h('p', { class: 'small muted' }, 'Les rappels sont pris dans la liste des événements quand elle est affichée, puis déclenchés par ton navigateur, même si l\'onglet du jeu est fermé.'));
  }

  // ------------------------------------------------------------ Bouton et tiroir
  const hostEl = h('div', { id: 'radar-galactique-ui' });
  const root = hostEl.attachShadow({ mode: 'open' });
  root.appendChild(h('style', {}, CSS));
  const wrap = h('div', { class: 't' });
  root.appendChild(wrap);
  let open = false, tab = 'spy';
  const launch = h('button', { class: 'launch', title: 'Radar Galactique (Alt + R)', onclick: () => { open = !open; renderAll(); } });
  const drawer = h('aside', { class: 'drawer', 'aria-label': 'Radar Galactique' });
  wrap.append(launch, drawer);
  document.documentElement.appendChild(hostEl);
  document.addEventListener('keydown', (e) => { if (e.altKey && (e.key === 'r' || e.key === 'R')) { open = !open; renderAll(); e.preventDefault(); } if (e.key === 'Escape' && open) { open = false; renderAll(); } });

  function renderDrawer() {
    const fresh = rows().list.filter(({ r }) => r.fleet === 0 && r.defense === 0).length;
    launch.textContent = '';
    launch.append(h('span', {}, '📡 Radar'), fresh ? h('span', { class: 'dot', title: fresh + ' cible(s) sans flotte ni défense' }, String(fresh)) : '');
    launch.style.display = state.ui.launcher === false && !open ? 'none' : '';
    drawer.classList.toggle('open', open);
    if (!open) return;
    drawer.textContent = '';
    const tabBtn = (k, l) => h('button', { 'aria-selected': String(tab === k), onclick: () => { tab = k; renderAll(); } }, l);
    drawer.append(
      h('div', { class: 'dh' }, h('strong', {}, 'Radar ', h('span', {}, 'Galactique')), h('button', { title: 'Fermer (Échap)', onclick: () => { open = false; renderAll(); } }, '✕')),
      h('div', { class: 'tabs' }, tabBtn('spy', 'Espionnage'), tabBtn('empire', 'Empire'), tabBtn('expe', 'Expéditions'), tabBtn('alerts', 'Alertes'), tabBtn('ui', 'Réglages')),
      h('div', { class: 'db' }, tab === 'spy' ? [filtersBar(), table(150), importBox()] : tab === 'empire' ? empireTab() : tab === 'expe' ? expeTab() : tab === 'alerts' ? alertsTab() : uiTab()));
  }

  // ------------------------------------------------------------ Tableau dans la messagerie
  let inlineHost = null, inlineOpen = true;
  function renderInline() {
    const first = document.querySelector('[data-msg-id] .radar-bar');
    const msg = first && first.closest('[data-msg-id]');
    if (state.ui.inline === false || !msg) { if (inlineHost) { inlineHost.remove(); inlineHost = null; } return; }
    const list = msg.parentElement;
    if (!inlineHost || !inlineHost.isConnected || inlineHost.nextElementSibling !== list) {
      if (inlineHost) inlineHost.remove();
      inlineHost = h('div', { id: 'radar-inline' });
      inlineHost.attachShadow({ mode: 'open' });
      list.parentElement.insertBefore(inlineHost, list);
    }
    const sr = inlineHost.shadowRoot;
    sr.textContent = '';
    const det = h('details', { class: 'inline' });
    det.open = inlineOpen;
    det.addEventListener('toggle', () => { inlineOpen = det.open; });
    const { list: l } = rows();
    det.append(h('summary', {}, h('strong', {}, 'Radar ', h('span', {}, 'Galactique'), ' · tableau d\'espionnage'), h('span', { class: 'muted small' }, l.length + ' cible' + (l.length > 1 ? 's' : '') + ' · butin ' + short(l.reduce((x, y) => x + y.loot, 0)))),
      h('div', { class: 'ib' }, filtersBar(), table(30)));
    sr.append(h('style', {}, CSS), h('div', { class: 't', 'data-theme': state.theme }, det));
  }

  let t = null;
  function renderAll() { wrap.dataset.theme = state.theme; renderDrawer(); renderInline(); }
  const later = () => { clearTimeout(t); t = setTimeout(renderAll, 250); };
  api.storage.local.get(['spyTable', 'spyFilters', 'alertSettings', 'panelTheme', 'inPageUI', 'empire', 'journal', 'fleetReminders'], (s) => {
    s = s || {};
    // Fusion : une donnée arrivée entre-temps par onChanged ne doit pas être écrasée par une lecture plus ancienne.
    state.empire = Object.assign({}, s.empire || {}, state.empire); state.journal = s.journal || state.journal;
    if (s.fleetReminders) state.reminders = Object.assign(state.reminders, s.fleetReminders);
    state.spyTable = Object.assign({}, s.spyTable || {}, state.spyTable);
    if (s.spyFilters) state.filters = Object.assign(state.filters, s.spyFilters);
    if (s.alertSettings) state.alertSettings = Object.assign(state.alertSettings, s.alertSettings);
    state.theme = s.panelTheme || 'nuit';
    if (s.inPageUI) state.ui = Object.assign(state.ui, s.inPageUI);
    renderAll();
  });
  api.storage.onChanged.addListener((ch) => {
    if (ch.spyTable) state.spyTable = ch.spyTable.newValue || {};
    if (ch.spyFilters) state.filters = Object.assign(state.filters, ch.spyFilters.newValue || {});
    if (ch.alertSettings) state.alertSettings = Object.assign(state.alertSettings, ch.alertSettings.newValue || {});
    if (ch.panelTheme) state.theme = ch.panelTheme.newValue || 'nuit';
    if (ch.inPageUI) state.ui = Object.assign(state.ui, ch.inPageUI.newValue || {});
    if (ch.raidSettings) setTimeout(later, 50);
    if (ch.empire) state.empire = ch.empire.newValue || {};
    if (ch.journal) state.journal = ch.journal.newValue || [];
    if (ch.fleetReminders) state.reminders = Object.assign(state.reminders, ch.fleetReminders.newValue || {});
    if (!open && !ch.spyTable && !ch.spyFilters) return;
    later();
  });
  // La messagerie se charge par morceaux : on replace le tableau quand des rapports apparaissent.
  new MutationObserver((muts) => { if (muts.some((m) => [...m.addedNodes].some((n) => n.nodeType === 1 && n.id !== 'radar-inline' && (n.matches('[data-msg-id], .radar-bar') || (n.querySelector && n.querySelector('[data-msg-id]')))))) later(); })
    .observe(document.body, { childList: true, subtree: true });
})();
