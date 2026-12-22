/*
 * Interface de Radar Galactique dans les pages du jeu (sans ouvrir le panneau de l'extension) :
 *  - un bouton « Radar » en bas à droite, qui ouvre un tiroir de réglages et de personnalisation (rien d'autre) ;
 *  - les outils dans les pages du jeu : tableau d'espionnage et bilan des expéditions dans la messagerie,
 *    ressources des planètes dans la vue d'ensemble, changements et balayage dans la galaxie.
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
  /* Fiche joueur */
  .card-back { position: fixed; inset: 0; z-index: 2147483002; background: rgba(0,0,0,.55); display: flex; align-items: center; justify-content: center; padding: 16px; }
  .pcard { width: min(720px, 100%); max-height: 88vh; overflow: auto; background: var(--bg); border: 1px solid var(--line); border-top: 3px solid var(--amber); border-radius: 14px; box-shadow: 0 20px 60px rgba(0,0,0,.6); }
  .pc-head { display: flex; justify-content: space-between; gap: 12px; padding: 14px 16px; border-bottom: 1px solid var(--line); position: sticky; top: 0; background: var(--bg); }
  .pc-head h2 { margin: 0; font-size: 18px; } .pc-head .tag { color: var(--amber); font-weight: 700; margin-right: 6px; }
  .pc-body { padding: 12px 16px 16px; display: grid; gap: 12px; }
  .pc-kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
  .pc-kpis div { background: var(--card); border: 1px solid var(--line); border-radius: 10px; padding: 8px 10px; display: grid; }
  .pc-kpis b { font-size: 16px; } .pc-kpis span { font-size: 11px; color: var(--muted); }
  .up { color: var(--good); } .down { color: var(--bad); }
  .act { display: inline-block; min-width: 46px; text-align: center; padding: 1px 6px; border-radius: 6px; font-size: 11px; font-weight: 700; }
  .act.hot { background: rgba(248,113,113,.18); color: var(--bad); } .act.warm { background: rgba(245,181,68,.18); color: var(--amber); } .act.cold { background: rgba(154,164,189,.12); color: var(--muted); }
  .pc-ev { display: grid; gap: 4px; font-size: 12px; }
  a.btnlike { display: inline-block; text-decoration: none; color: var(--ink); background: var(--card); border: 1px solid var(--line); border-radius: 8px; padding: 5px 9px; }
  a.btnlike.primary { background: var(--amber); color: #1a1405; border-color: var(--amber); font-weight: 700; }
  @media (max-width: 600px) { .pc-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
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
          h('div', { class: 'muted small' }, h('a', { href: '#', title: 'Fiche du joueur', style: 'color:inherit', onclick: (e) => { e.preventDefault(); e.stopPropagation(); openCard(r.coords); } }, (r.player || '?')), (r.inactive ? ' (i)' : '') + (r.activity != null ? ' · ' + r.activity + ' min' : ''))),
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
  function accountBox() {
    const me = (state.account || {})[host] || { tech: {} };
    const t = me.tech || {};
    const CL = { general: 'Général', collector: 'Collecteur', discoverer: 'Explorateur' };
    const link = (c, l) => h('a', { class: 'btnlike', href: location.origin + '/game/index.php?page=ingame&component=' + c }, l);
    const v = (x) => x == null ? h('span', { class: 'muted' }, '?') : String(x);
    const row = (l, x) => h('tr', {}, h('td', {}, l), h('td', { class: 'num' }, v(x)));
    const ships = me.lfShips || null;
    const N = { 202: 'Petit transporteur', 203: 'Grand transporteur', 204: 'Chasseur léger', 205: 'Chasseur lourd', 206: 'Croiseur', 207: 'Vaisseau de bataille', 208: 'Colonisateur', 209: 'Recycleur', 210: 'Sonde', 211: 'Bombardier', 213: 'Destructeur', 214: 'Étoile de la mort', 215: 'Traqueur', 218: 'Faucheur', 219: 'Éclaireur' };
    const pc = (x) => x ? (x > 0 ? '+' : '') + String(x).replace('.', ',') + ' %' : '—';
    return h('div', { style: 'display:grid;gap:10px' },
      h('div', { class: 'small' }, 'Lu automatiquement quand tu passes sur les pages du jeu. Rien à saisir.'),
      h('div', { style: 'display:grid;gap:6px' },
        h('strong', {}, 'Classe : ' + (CL[me.cls] || '?')),
        h('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:8px' }, h('strong', {}, 'Recherches'),
          h('span', { class: 'small muted' }, me.techAt ? 'lues ' + rel(me.techAt) : 'pas encore lues'), link('research', me.techAt ? 'Relire' : 'Ouvrir Recherche')),
        h('table', {}, h('tbody', {}, row('Technologie armes', t.weapons), row('Technologie bouclier', t.shield), row('Protection des vaisseaux', t.armor),
          row('Réacteur à combustion', t.combustion), row('Réacteur à impulsion', t.impulse), row('Propulsion hyperespace', t.hyperspace), row('Technologie hyperespace', t.hyperTech), row('Astrophysique', t.astrophysics)))),
      h('div', { style: 'display:grid;gap:6px;border-top:1px solid var(--line);padding-top:10px' },
        h('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:8px' }, h('strong', {}, 'Bonus de formes de vie'),
          h('span', { class: 'small muted' }, me.lfAt ? 'lus ' + rel(me.lfAt) : 'pas encore lus'), link('lfbonuses', me.lfAt ? 'Relire' : 'Ouvrir les bonus')),
        ships ? h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Vaisseau'), h('th', {}, 'Armes'), h('th', {}, 'Bouclier'), h('th', {}, 'Coque'), h('th', {}, 'Fret'))),
          h('tbody', {}, Object.keys(ships).sort().map((id) => h('tr', {}, h('td', { class: 'small' }, N[id] || id), h('td', { class: 'num small' }, pc(ships[id].weapons)), h('td', { class: 'num small' }, pc(ships[id].shield)), h('td', { class: 'num small' }, pc(ships[id].armor)), h('td', { class: 'num small' }, pc(ships[id].cargo))))))
          : h('p', { class: 'small muted' }, 'Ouvre une fois la page « Bonus de forme de vie » du jeu (menu des formes de vie) : les bonus de chaque vaisseau sont lus.')),
      h('p', { class: 'small muted' }, 'Tout ceci part avec chaque ⚔ Simuler. Les valeurs se mettent à jour à chaque passage sur ces pages.'));
  }

  // Intégrations dans les pages du jeu (chacune peut être coupée)
  const VIEWS = [
    ['inline', 'Messagerie · tableau d\'espionnage au-dessus des rapports'],
    ['expe', 'Messagerie · bilan des expéditions au-dessus des messages d\'expédition'],
    ['empire', 'Vue d\'ensemble · ressources de toutes tes planètes'],
    ['galaxy', 'Galaxie · changements depuis la carte publique et balayage guidé'],
    ['recall', 'Liste des événements · bouton « Rappeler » sur tes missions d\'anomalie'],
    ['combat', 'Rapports de combat · verdict, Convertir, Recycler'],
    ['spybar', 'Rapports d\'espionnage · butin, Attaquer, Simuler']
  ];
  const viewOn = (k) => state.ui[k] !== false;
  function uiTab() {
    const chk = (label, k) => { const i = h('input', { type: 'checkbox' }); i.checked = viewOn(k); i.addEventListener('change', () => { state.ui = Object.assign({}, state.ui, { [k]: i.checked }); api.storage.local.set({ inPageUI: state.ui }); }); return h('label', { class: 'row' }, i, label); };
    const cmp = h('input', { type: 'checkbox' }); cmp.checked = !!state.mapCompare;
    cmp.addEventListener('change', () => api.storage.local.set({ mapCompare: cmp.checked }));
    return h('div', { style: 'display:grid;gap:10px' },
      h('strong', {}, 'Dans les pages du jeu'),
      h('div', { style: 'display:grid;gap:6px' }, VIEWS.map(([k, l]) => chk(l, k))),
      h('label', { class: 'row' }, cmp, 'Comparer la galaxie avec la carte publique (une demande au site par galaxie et par 6 h)'),
      h('div', { style: 'border-top:1px solid var(--line);padding-top:10px' }, raidSettings()),
      h('div', { style: 'border-top:1px solid var(--line);padding-top:10px' }, chk('Bouton « Radar » en bas à droite (sinon Alt + R)', 'launcher')),
      h('p', { class: 'small muted' }, 'Ce tiroir ne contient que les réglages. Les outils apparaissent dans les pages du jeu : messagerie, vue d\'ensemble, galaxie, liste des événements.'));
  }
  function designTab() {
    const themes = [['nuit', 'Nuit'], ['classique', 'Classique'], ['neon', 'Néon'], ['empire', 'Empire'], ['clair', 'Clair']];
    return h('div', { style: 'display:grid;gap:10px' },
      h('div', { class: 'small muted' }, 'Couleurs des encadrés Radar dans le jeu, du tiroir et de la fiche joueur'),
      h('div', { style: 'display:flex;flex-wrap:wrap;gap:6px' },
        themes.map(([k, l]) => h('button', { class: state.theme === k ? 'primary' : '', onclick: () => api.storage.local.set({ panelTheme: k }) }, l))),
      h('label', { class: 'row' }, (() => { const i = h('input', { type: 'checkbox' }); i.checked = state.ui.compact === true; i.addEventListener('change', () => { state.ui = Object.assign({}, state.ui, { compact: i.checked }); api.storage.local.set({ inPageUI: state.ui }); }); return i; })(), 'Encadrés repliés par défaut dans les pages du jeu'));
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


  // ------------------------------------------------------------ Changements depuis la carte publique
  function diffTab() {
    const on = h('input', { type: 'checkbox' }); on.checked = !!state.mapCompare;
    on.addEventListener('change', () => api.storage.local.set({ mapCompare: on.checked }));
    const list = (state.mapDiffs || {})[host] || [];
    const K = { gone: ['partie', 'down'], new: ['nouvelle', 'up'], changed: ['autre joueur', ''] };
    const g = h('input', { type: 'number', min: '1', max: '50', value: (meta('ogame-planet-coordinates') || '1').split(':')[0], style: 'width:60px' });
    const a = h('input', { type: 'number', min: '1', max: '999', value: '1', style: 'width:70px' });
    const b = h('input', { type: 'number', min: '1', max: '999', value: '499', style: 'width:70px' });
    return h('div', { style: 'display:grid;gap:10px' },
      h('label', { class: 'row' }, on, 'Comparer la galaxie avec la carte publique'),
      h('p', { class: 'small muted' }, 'Quand tu parcours la galaxie, chaque position est comparée à la dernière carte publique du jeu : planète partie (déménagée ou détruite), nouvelle, ou passée à un autre joueur. L\'extension demande au site la carte de la galaxie affichée (une fois toutes les 6 h) ; rien d\'autre n\'est envoyé.'),
      h('div', { style: 'border-top:1px solid var(--line);padding-top:10px;display:grid;gap:6px' },
        h('strong', {}, 'Balayage guidé'),
        h('div', { class: 'filters' }, 'Galaxie', g, 'systèmes', a, 'à', b,
          h('button', { class: 'primary', onclick: async () => {
            const G = +g.value || 1, A = Math.max(1, +a.value || 1), B = Math.max(A, +b.value || A);
            const lst = []; for (let x = A; x <= B; x++) lst.push(G + ':' + x);
            if (!state.mapCompare) await api.storage.local.set({ mapCompare: true });
            await api.storage.local.set({ hunt: { host, mode: 'scan', player: '', known: [], found: [], list: lst, idx: 0, max: 0, at: Date.now() } });
            location.href = location.origin + '/game/index.php?page=ingame&component=galaxy&galaxy=' + G + '&system=' + A;
          } }, 'Commencer')),
        h('p', { class: 'small muted' }, 'Un bandeau en bas de la galaxie suit ta progression. Appuie sur N (ou clique sur « Système suivant ») pour passer au système suivant : c\'est toi qui charges chaque page, l\'extension ne parcourt rien toute seule.')),
      h('div', { style: 'border-top:1px solid var(--line);padding-top:10px' },
        h('div', { style: 'display:flex;justify-content:space-between;align-items:center' }, h('strong', {}, list.length + ' changement' + (list.length > 1 ? 's' : '') + ' repéré' + (list.length > 1 ? 's' : '')),
          list.length ? h('button', { onclick: () => { const all = Object.assign({}, state.mapDiffs); delete all[host]; api.storage.local.set({ mapDiffs: all }); } }, 'Vider') : null),
        list.length ? h('table', {}, h('tbody', {}, list.slice(0, 200).map((x) => {
          const [G, S] = x.coords.split(':');
          return h('tr', {},
            h('td', {}, h('a', { class: 'coords', href: location.origin + '/game/index.php?page=ingame&component=galaxy&galaxy=' + G + '&system=' + S }, x.coords)),
            h('td', {}, h('span', { class: K[x.kind][1] }, K[x.kind][0])),
            h('td', { class: 'small' }, x.kind === 'gone' ? x.before + ' n\'y est plus' : x.kind === 'new' ? x.after + ' (absent de la carte)' : x.before + ' → ' + x.after),
            h('td', { class: 'num small muted' }, ago(x.t)));
        }))) : h('p', { class: 'small muted' }, 'Rien pour l\'instant : active la comparaison et parcours la galaxie.')));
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


  // ------------------------------------------------------------ Fiche joueur (clic sur le rond à côté d'un pseudo)
  const EV = { planet_new: 'Nouvelle planète', planet_relocated: 'Planète déplacée', planet_destroyed: 'Planète disparue', moon_new: 'Nouvelle lune', moon_destroyed: 'Lune détruite',
    alliance_join: 'Entrée dans une alliance', alliance_leave: 'Départ d\'une alliance', name_change: 'Changement de pseudo', fleet_loss: 'Perte de flotte', rank_milestone: 'Palier de classement',
    player_new: 'Arrivée dans l\'univers', status_change: 'Changement de statut' };
  const STATUS = { v: 'mode vacances', i: 'inactif', I: 'inactif depuis longtemps', b: 'banni', o: 'hors-la-loi', a: 'admin' };
  const rel = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'à l\'instant' : m < 60 ? 'il y a ' + m + ' min' : m < 1440 ? 'il y a ' + Math.floor(m / 60) + ' h' : 'il y a ' + Math.floor(m / 1440) + ' j'; };
  function activityOf(log) {
    if (!log || !log.length) return null;
    const last = log[log.length - 1];
    const ago = last.m ? last.m * 60000 : 0;       // « * » = actif dans les 15 dernières minutes
    return { at: last.t - ago, seen: last.t, star: !last.m };
  }
  let cardEl = null;
  async function openCard(coords) {
    if (cardEl) cardEl.remove();
    cardEl = h('div', { class: 'card-back', onclick: (e) => { if (e.target === cardEl) { cardEl.remove(); cardEl = null; } } }, h('div', { class: 'pcard' }, h('div', { class: 'pc-body' }, h('p', { class: 'muted' }, 'Chargement de la fiche…'))));
    wrap.appendChild(cardEl);
    const res = await ask({ type: 'api', path: '/api/v1/planetes-joueur?host=' + encodeURIComponent(host) + '&c=' + encodeURIComponent(coords) });
    const st = await api.storage.local.get(['activityLog', 'spyTable', 'galaxySeen']);
    const pc = cardEl && cardEl.firstChild;
    if (!pc) return;
    if (!res.ok || !res.data || !res.data.player) {
      pc.replaceChildren(h('div', { class: 'pc-body' }, h('p', {}, res.ok ? 'Pas de joueur à ces coordonnées sur la carte publique (planète trop récente ?).' : 'Univers non suivi par Radar Galactique, ou site injoignable.'),
        h('div', {}, h('button', { onclick: () => { cardEl.remove(); cardEl = null; } }, 'Fermer'))));
      return;
    }
    const d = res.data, P = d.player;
    const logs = ((st.activityLog || {})[host]) || {};
    const spies = ((st.spyTable || {})[host]) || [];
    const lastSpy = (c) => spies.filter((x) => x.coords === c).sort((a, b) => (b.at || 0) - (a.at || 0))[0];
    // Planètes vues en galaxie mais absentes de la carte publique
    const extra = [];
    for (const k in ((st.galaxySeen || {})[host] || {})) { const sys = st.galaxySeen[host][k]; for (const pos in sys.p) if (sys.p[pos].toLowerCase() === P.name.toLowerCase() && !d.planets.some((x) => x.coords === k + ':' + pos)) extra.push({ coords: k + ':' + pos, name: '(vue en galaxie)', moon: false }); }
    // Planètes de la carte publique que tu as revues après sa date : toujours là, ou partie (sans doute déménagée)
    const mapAt = d.map_at ? new Date(d.map_at).getTime() : 0;
    const seenSys = ((st.galaxySeen || {})[host]) || {};
    const fate = (c) => {
      const [g, sy, pos] = c.split(':');
      const v = seenSys[g + ':' + sy];
      if (!v || v.t < mapAt) return null;
      const who = v.p[pos];
      if (who && who.toLowerCase() === P.name.toLowerCase()) return { ok: true, t: v.t };
      return { gone: true, t: v.t, other: who || null };
    };
    d.planets.forEach((p) => { p.fate = fate(p.coords); });
    const moved = (d.events || []).filter((e) => e.type === 'planet_relocated' || e.type === 'planet_destroyed');
    const planets = d.planets.concat(extra);
    const sc = P.scores || {};
    const k = (label, o) => h('div', {}, h('span', {}, label), h('b', {}, o && o.points != null ? short(o.points) : '—'),
      h('span', {}, (o && o.rank ? 'rang ' + fmt(o.rank) : '') + (o && o.delta_24h ? ' · ' : ''), o && o.delta_24h ? h('span', { class: o.delta_24h > 0 ? 'up' : 'down' }, (o.delta_24h > 0 ? '+' : '') + short(o.delta_24h) + ' / 24 h') : ''));
    const actCell = (c) => {
      const a = activityOf(logs[c]);
      if (!a) return h('span', { class: 'muted small' }, '—');
      const m = (Date.now() - a.at) / 60000;
      return h('span', { class: 'act ' + (m < 20 ? 'hot' : m < 120 ? 'warm' : 'cold'), title: 'Relevé dans la galaxie ' + rel(a.seen) + (a.star ? ' : « * » (actif dans les 15 min)' : '') }, a.star ? '*' : '', ' ', rel(a.at).replace('il y a ', ''));
    };
    const body = h('tbody');
    for (const p of planets) {
      const sp = lastSpy(p.coords);
      const loot = sp ? lootOf(sp) : 0;
      const [g, sy] = p.coords.split(':');
      const gone = p.fate && p.fate.gone;
      body.appendChild(h('tr', { class: gone ? 'attacked' : '' },
        h('td', {}, gone ? h('div', { class: 'small down' }, '⚠ partie : ' + (p.fate.other ? 'occupée par ' + p.fate.other : 'position vide') + ' (vue ' + rel(p.fate.t) + ')') : null,
          h('a', { class: 'coords', href: location.origin + '/game/index.php?page=ingame&component=galaxy&galaxy=' + g + '&system=' + sy, title: 'Ouvrir ce système' }, p.coords), h('div', { class: 'muted small' }, p.name + (p.moon ? ' · lune' + (p.moon_size ? ' ' + fmt(p.moon_size) + ' km' : '') : ''))),
        h('td', {}, actCell(p.coords), p.moon ? h('div', { class: 'small muted' }, 'lune : ', actCell(p.coords + 'L')) : null),
        h('td', { class: 'num' }, sp ? [short(loot), h('div', { class: 'muted small' }, rel(sp.at) + (sp.fleet === 0 && sp.defense === 0 ? ' · à nu' : ''))] : h('span', { class: 'muted small' }, 'pas de rapport')),
        h('td', { class: 'acts' }, sp && window.RadarRaid ? h('button', { class: 'go', title: window.RadarRaid.label(sp), onclick: () => attack(sp) }, '🚀') : null, sp ? h('button', { title: 'Simuler', onclick: () => send('simulate', sp) }, '⚔') : null)));
    }
    const spyAstro = spies.filter((x) => x.player && x.player.toLowerCase() === P.name.toLowerCase() && x.tech && x.tech.astrophysics != null).sort((a, b) => b.at - a.at)[0];
    const max = spyAstro ? maxPlanets(spyAstro.tech.astrophysics) : null;
    const missing = max != null ? Math.max(0, max - (planets.length - d.planets.filter((p) => p.fate && p.fate.gone).length)) : null;
    const status = String(P.status || '').split('').map((c) => STATUS[c]).filter(Boolean).join(', ');
    pc.replaceChildren(
      h('div', { class: 'pc-head' },
        h('div', {}, h('h2', {}, P.alliance ? h('span', { class: 'tag' }, '[' + P.alliance.tag + ']') : '', P.name),
          h('div', { class: 'small muted' }, [status, P.last_progress ? 'points en hausse ' + rel(new Date(P.last_progress).getTime()) : 'points stables depuis 7 jours', d.map_at ? 'carte du ' + new Date(d.map_at).toLocaleDateString('fr-FR') : ''].filter(Boolean).join(' · '))),
        h('button', { title: 'Fermer (Échap)', onclick: () => { cardEl.remove(); cardEl = null; } }, '✕')),
      h('div', { class: 'pc-body' },
        h('div', { class: 'pc-kpis' }, k('Total', sc.total), k('Économie', sc.economy), k('Recherche', sc.research), k('Militaire', sc.military)),
        (() => {
          const goneList = d.planets.filter((p) => p.fate && p.fate.gone);
          if (!goneList.length && !moved.length) return null;
          return h('div', { class: 'small', style: 'border:1px solid var(--bad);border-radius:10px;padding:8px 10px;background:rgba(248,113,113,.08)' },
            goneList.length ? h('div', {}, h('strong', { class: 'down' }, goneList.length + ' planète' + (goneList.length > 1 ? 's' : '') + ' disparue' + (goneList.length > 1 ? 's' : '') + ' depuis la carte publique'),
              ' : ' + goneList.map((p) => '[' + p.coords + ']').join(' '), h('div', { class: 'muted' }, 'Sans doute déménagée' + (goneList.length > 1 ? 's' : '') + ' (ou détruite' + (goneList.length > 1 ? 's' : '') + '). La nouvelle position apparaîtra à la prochaine carte, ou dans tes passages en galaxie.')) : null,
            moved.length ? h('div', {}, h('strong', {}, 'Déménagements connus : '), moved.map((e) => (e.type === 'planet_destroyed' ? 'disparue ' : '') + (e.data && e.data.from ? '[' + e.data.from + '] → ' : '') + (e.data && (e.data.to || e.data.coords) ? '[' + (e.data.to || e.data.coords) + ']' : '') + ' le ' + new Date(e.at).toLocaleDateString('fr-FR')).join(' · ')) : null);
        })(),
        h('div', {}, h('strong', {}, (planets.length - d.planets.filter((p) => p.fate && p.fate.gone).length) + ' planète' + (planets.length > 1 ? 's' : '')), max != null ? h('span', { class: missing ? 'down' : 'up' }, ' · astrophysique ' + spyAstro.tech.astrophysics + ' → ' + max + ' possibles' + (missing ? ', ' + missing + ' manquante' + (missing > 1 ? 's' : '') : '')) : h('span', { class: 'muted small' }, ' · astrophysique inconnue (ouvre un rapport détaillé)')),
        h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Planète'), h('th', {}, 'Activité vue'), h('th', {}, 'Dernier espionnage'), h('th', {}))), body),
        missing ? h('div', {}, h('button', { class: 'primary', onclick: () => startHunt({ coords }, Object.assign({}, d, { seen: extra.map((x) => x.coords), name: P.name }), max) }, 'Rechercher les planètes manquantes')) : null,
        d.events && d.events.length ? h('div', {}, h('strong', {}, 'Derniers événements'), h('div', { class: 'pc-ev' }, d.events.map((e) => h('div', {}, h('span', { class: 'muted' }, new Date(e.at).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) + ' · '),
          (EV[e.type] || e.type) + (e.data && e.data.from ? ' [' + e.data.from + '] →' : '') + (e.data && (e.data.to || e.data.coords) ? ' [' + (e.data.to || e.data.coords) + ']' : '') + (e.data && e.data.points ? ' · ' + short(e.data.points) + ' pts' : '') + (e.data && e.data.top ? ' · top ' + e.data.top : ''))))) : null,
        h('p', { class: 'small muted' }, 'L\'activité est celle que tu as vue en parcourant la galaxie (« * » = actif dans les 15 minutes). Les points et événements viennent des données publiques du jeu, relevées par Radar Galactique.'),
        h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, h('a', { class: 'btnlike primary', href: P.url, target: '_blank', rel: 'noopener' }, 'Fiche complète sur Radar Galactique'))));
  }
  window.RadarPlayerCard = openCard;
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && cardEl) { cardEl.remove(); cardEl = null; } });

  // ------------------------------------------------------------ Bouton et tiroir
  const hostEl = h('div', { id: 'radar-galactique-ui' });
  const root = hostEl.attachShadow({ mode: 'open' });
  root.appendChild(h('style', {}, CSS));
  const wrap = h('div', { class: 't' });
  root.appendChild(wrap);
  let open = false, tab = 'ui';
  const launch = h('button', { class: 'launch', title: 'Radar Galactique (Alt + R)', onclick: () => { open = !open; renderAll(); } });
  const drawer = h('aside', { class: 'drawer', 'aria-label': 'Radar Galactique' });
  wrap.append(launch, drawer);
  document.documentElement.appendChild(hostEl);
  document.addEventListener('keydown', (e) => { if (e.altKey && (e.key === 'r' || e.key === 'R')) { open = !open; renderAll(); e.preventDefault(); } if (e.key === 'Escape' && open) { open = false; renderAll(); } });

  function renderDrawer() {
    launch.textContent = '⚙ Radar';
    launch.style.display = state.ui.launcher === false && !open ? 'none' : '';
    drawer.classList.toggle('open', open);
    if (!open) return;
    drawer.textContent = '';
    if (!['ui', 'alerts', 'account', 'design'].includes(tab)) tab = 'ui';
    const tabBtn = (k, l) => h('button', { 'aria-selected': String(tab === k), onclick: () => { tab = k; renderAll(); } }, l);
    drawer.append(
      h('div', { class: 'dh' }, h('strong', {}, 'Radar ', h('span', {}, 'Galactique'), h('span', { class: 'muted small', style: 'color:var(--muted);font-weight:400' }, ' · réglages')), h('button', { title: 'Fermer (Échap)', onclick: () => { open = false; renderAll(); } }, '✕')),
      h('div', { class: 'tabs' }, tabBtn('ui', 'Général'), tabBtn('alerts', 'Alertes'), tabBtn('account', 'Mon compte'), tabBtn('design', 'Design')),
      h('div', { class: 'db' }, tab === 'alerts' ? alertsTab() : tab === 'account' ? accountBox() : tab === 'design' ? designTab() : uiTab()));
  }

  // ------------------------------------------------------------ Encadrés dans les pages du jeu
  const boxes = {};          // id → { host, open }
  const comp = () => { const m = /[?&]component=([a-z]+)/i.exec(location.search) || /[?&]page=([a-z]+)/i.exec(location.search); return m ? m[1].toLowerCase() : ''; };
  /** Un encadré repliable, isolé du style du jeu, placé avant (ou dans) l'élément donné. */
  function box(id, anchor, mode, title, right, body) {
    let b = boxes[id];
    if (!anchor) { if (b && b.host) { b.host.remove(); b.host = null; } return; }
    if (!b) b = boxes[id] = { host: null, open: state.ui.compact !== true };
    const placed = b.host && b.host.isConnected && (mode === 'prepend' ? b.host.parentElement === anchor : mode === 'after' ? b.host.previousElementSibling === anchor : b.host.nextElementSibling === anchor);
    if (!placed) {
      if (b.host) b.host.remove();
      b.host = h('div', { id: 'radar-' + id });
      b.host.attachShadow({ mode: 'open' });
      if (mode === 'prepend') anchor.prepend(b.host); else if (mode === 'after') anchor.after(b.host); else anchor.parentElement.insertBefore(b.host, anchor);
    }
    const det = h('details', { class: 'inline' });
    det.open = b.open;
    det.addEventListener('toggle', () => { b.open = det.open; });
    det.append(h('summary', {}, h('strong', {}, 'Radar ', h('span', {}, '· ' + title)), h('span', { class: 'muted small' }, right || '')), h('div', { class: 'ib' }, body()));
    b.host.shadowRoot.replaceChildren(h('style', {}, CSS), h('div', { class: 't', 'data-theme': state.theme }, det));
  }
  function renderViews() {
    // Messagerie, onglet Espionnage : tableau des cibles
    const sp = viewOn('inline') && window.RadarParse ? window.RadarParse.spyReportsInPage() : [];
    const msg = sp.length && sp[0].el && sp[0].el.closest('[data-msg-id]');
    const { list: l } = rows();
    box('inline', msg && msg.parentElement, 'before', 'tableau d\'espionnage', l.length + ' cible' + (l.length > 1 ? 's' : '') + ' · butin ' + short(l.reduce((x, y) => x + y.loot, 0)),
      () => [filtersBar(), table(30), importBox()]);
    // Messagerie, expéditions : bilan
    const P = window.RadarParse;
    const ex = viewOn('expe') && P && [...document.querySelectorAll('[data-msg-id]')].find((el) => P.expeditionFromText(el.innerText || el.textContent || ''));
    box('expe', ex && ex.parentElement, 'before', 'bilan des expéditions', '', () => expeTab());
    // Vue d'ensemble : empire
    const ov = viewOn('empire') && comp() === 'overview' && document.querySelector('#overviewcomponent, #inhalt, #middle .content, #middle');
    box('empire', ov, 'prepend', 'mes planètes', '', () => empireTab());
    // Galaxie : changements et balayage
    const gx = viewOn('galaxy') && comp() === 'galaxy' && document.querySelector('#galaxyContent, #galaxytable, .galaxyTable');
    const nd = ((state.mapDiffs || {})[host] || []).length;
    box('galaxy', gx, 'after', 'changements dans la galaxie', state.mapCompare ? nd + ' changement' + (nd > 1 ? 's' : '') + ' repéré' + (nd > 1 ? 's' : '') : 'comparaison désactivée', () => diffTab());
  }

  let t = null;
  function renderAll() { wrap.dataset.theme = state.theme; renderDrawer(); renderViews(); }
  const later = () => { clearTimeout(t); t = setTimeout(renderAll, 250); };
  api.storage.local.get(['spyTable', 'spyFilters', 'alertSettings', 'panelTheme', 'inPageUI', 'empire', 'journal', 'fleetReminders', 'myAccount', 'mapCompare', 'mapDiffs'], (s) => {
    s = s || {};
    state.mapCompare = !!s.mapCompare; state.mapDiffs = s.mapDiffs || {};
    state.account = s.myAccount || {};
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
    if (ch.myAccount) state.account = ch.myAccount.newValue || {};
    if (ch.mapCompare) state.mapCompare = !!ch.mapCompare.newValue;
    if (ch.mapDiffs) state.mapDiffs = ch.mapDiffs.newValue || {};
    if (ch.journal) state.journal = ch.journal.newValue || [];
    if (ch.fleetReminders) state.reminders = Object.assign(state.reminders, ch.fleetReminders.newValue || {});
    later();
  });
  // La messagerie se charge par morceaux : on replace le tableau quand des rapports apparaissent.
  new MutationObserver((muts) => { if (muts.some((m) => [...m.addedNodes].some((n) => n.nodeType === 1 && !/^radar-/.test(n.id || '') && (n.matches('[data-msg-id], .radar-bar, #galaxyContent, .galaxyRow, #overviewcomponent') || (n.querySelector && n.querySelector('[data-msg-id], .galaxyRow')))))) later(); })
    .observe(document.body, { childList: true, subtree: true });
})();
