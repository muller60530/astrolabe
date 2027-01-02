/*
 * Ferrailleur dans le jeu (et sur le site, même fichier) : vendre vaisseaux et défenses au ferrailleur du jeu.
 * Chaque unité rend « taux » % de son coût, dans les mêmes ressources. On choisit la planète (flotte à quai, hangars
 * et ressources relevés sur la page Empire), ce qu'il faut obtenir, et l'outil propose les unités qui rendent le plus
 * de cette ressource pour la plus petite valeur sacrifiée, en vérifiant que les hangars suffisent.
 * Tout se calcule dans la page ; rien n'est envoyé, rien n'est vendu : la vente se fait chez le ferrailleur du jeu.
 */
(function () {
  'use strict';
  if (window.RadarScrap) return;
  const ext = globalThis.browser || globalThis.chrome;
  const api = ext && ext.storage && ext.storage.local ? ext : { storage: { local: {
    get: (keys, cb) => { const o = {}; [].concat(keys).forEach((k) => { try { const v = localStorage.getItem('radar.' + k); if (v) o[k] = JSON.parse(v); } catch (e) { /* illisible */ } }); cb(o); },
    set: (o) => { for (const k in o) { try { localStorage.setItem('radar.' + k, JSON.stringify(o[k])); } catch (e) { /* plein */ } } },
  } } };
  const host = location.host;
  const inGame = /ogame\.gameforge\.com$/.test(host);
  const C = () => globalThis.RadarCalc;
  const LOC = document.documentElement.lang || 'fr';
  const fmt = (n) => Math.round(n || 0).toLocaleString('de-DE');
  // Nombres saisis avec le séparateur de milliers du jeu (50.000.000) : champ texte reformaté à la frappe, curseur gardé
  const grp = (n) => { const v = Math.max(0, Math.floor(+n || 0)); return v ? String(v).replace(/\B(?=(\d{3})+(?!\d))/g, '.') : ''; };
  const num = (t) => +String(t == null ? '' : t).replace(/[^\d]/g, '') || 0;
  function dotted(i) {
    i.type = 'text'; i.inputMode = 'numeric'; i.autocomplete = 'off';
    if (i.value) i.value = grp(num(i.value));
    i.addEventListener('input', () => {
      const pos = i.selectionStart || 0, before = i.value.slice(0, pos).replace(/[^\d]/g, '').length;
      const f = grp(num(i.value)); if (f === i.value) return;
      i.value = f;
      let p = 0, d = 0; while (p < f.length && d < before) { if (/\d/.test(f[p])) d++; p++; }
      try { i.setSelectionRange(p, p); } catch (e) { /* champ sans sélection */ }
    });
    return i;
  }

  const short = (n) => { const a = Math.abs(n); return a >= 1e9 ? (n / 1e9).toFixed(2).replace('.', ',') + ' G' : a >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' M' : a >= 1e4 ? Math.round(n / 1e3) + ' k' : fmt(n); };
  const SHIPS = [204, 205, 206, 207, 215, 211, 213, 214, 218, 219, 202, 203, 208, 209, 210, 212, 217];
  const DEFS = [401, 402, 403, 404, 405, 406, 407, 408];
  const storeCap = (n) => 5000 * Math.floor(2.5 * Math.exp(20 * (+n || 0) / 33));
  const msu = (u) => u[1] + 1.5 * u[2] + 3 * u[3];
  const RES = [['metal', 'Métal', 1, '#b9c4cf'], ['crystal', 'Cristal', 2, '#6fb8ff'], ['deuterium', 'Deutérium', 3, '#4fd1a5']];

  // Icônes : celles du jeu (technology-icon) dans le jeu, sinon les dessins de Radar
  const ICON = { 202: 'transportersmall', 203: 'transporterlarge', 204: 'fighterlight', 205: 'fighterheavy', 206: 'cruiser', 207: 'battleship', 215: 'interceptor',
    211: 'bomber', 213: 'destroyer', 214: 'deathstar', 218: 'reaper', 219: 'explorer', 209: 'recycler', 210: 'espionageprobe', 208: 'colonyship', 212: 'solarsatellite', 217: 'resbuggy',
    401: 'rocketlauncher', 402: 'lasercannonlight', 403: 'lasercannonheavy', 404: 'gausscannon', 405: 'ioncannon', 406: 'plasmacannon', 407: 'shielddomesmall', 408: 'shielddomelarge' };
  const iconCache = {};
  function icon(id, size) {
    const k = id + '@' + size;
    if (!(k in iconCache)) {
      iconCache[k] = null;
      if (ICON[id] && inGame) {
        const t = document.createElement('technology-icon');
        t.setAttribute('regular', ''); t.setAttribute(ICON[id], '');
        t.style.cssText = 'position:absolute;left:-9999px;top:0;width:' + size + 'px;height:' + size + 'px;--var-width:' + size + ';--var-height:' + size;
        document.body.appendChild(t);
        const cs = getComputedStyle(t);
        if (cs.backgroundImage && cs.backgroundImage !== 'none') iconCache[k] = { img: cs.backgroundImage, size: cs.backgroundSize, pos: cs.backgroundPosition };
        t.remove();
      }
    }
    const c = iconCache[k];
    const sp = document.createElement('span'); sp.className = 'ic';
    sp.style.width = sp.style.height = size + 'px';
    if (c) { sp.style.backgroundImage = c.img; sp.style.backgroundSize = c.size; sp.style.backgroundPosition = c.pos; }
    else if (window.RadarShipIcons && window.RadarShipIcons.has(id)) { sp.style.backgroundImage = window.RadarShipIcons.url(id, size); sp.style.backgroundSize = '92% 92%, 100% 100%'; sp.style.backgroundPosition = 'center'; sp.style.backgroundRepeat = 'no-repeat'; }
    else sp.classList.add('none');
    return sp;
  }

  const CSS = `
  :host { all: initial; } *, *::before, *::after { box-sizing: border-box; }
  .tips { margin-bottom: 10px; padding: 10px 12px; border-radius: 10px; border: 1px solid rgba(245,181,68,.35); background: linear-gradient(180deg, rgba(245,181,68,.1), rgba(245,181,68,.03)); } .tips-h { display: flex; align-items: center; justify-content: space-between; gap: 8px; color: #ffd58a; } .tips ul { margin: 6px 0 0; padding-left: 18px; color: #c9d6e6; font-size: 12px; display: grid; gap: 3px; }
  .ov { position: fixed; inset: 0; z-index: 2147483000; background: rgba(4,8,14,.72); backdrop-filter: blur(3px); display: flex; align-items: center; justify-content: center; font: 13px/1.4 Inter, "Segoe UI", Roboto, Arial, sans-serif; color: #dfe7f2; }
  .win { width: min(1180px, 96vw); max-height: 92vh; display: grid; grid-template-rows: auto 1fr auto; background: linear-gradient(180deg, #121a28, #0b111b); border: 1px solid #2a3850; border-radius: 14px; box-shadow: 0 20px 60px rgba(0,0,0,.6), 0 0 0 1px rgba(245,181,68,.08) inset; overflow: hidden; animation: pop .18s ease-out; }
  @keyframes pop { from { transform: translateY(8px) scale(.985); opacity: 0; } to { transform: none; opacity: 1; } }
  header { display: flex; align-items: center; gap: 10px; padding: 12px 16px; border-bottom: 1px solid #1f2b3e; background: linear-gradient(90deg, rgba(245,181,68,.08), transparent 60%); flex-wrap: wrap; }
  header h2 { margin: 0; font: 700 16px/1.2 Inter, Arial, sans-serif; color: #fff; }
  .chip { display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 6px; font-size: 11px; font-weight: 700; border: 1px solid #33445e; background: #121c2b; color: #c8d4e4; }
  .sp { flex: 1; }
  .x { border: 0; background: transparent; color: #8fa3bc; font-size: 20px; cursor: pointer; padding: 0 4px; } .x:hover { color: #fff; }
  .body { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 14px; padding: 14px 16px; overflow: auto; }
  @media (max-width: 900px) { .body { grid-template-columns: 1fr; } }
  .card { background: rgba(255,255,255,.025); border: 1px solid #1f2b3e; border-radius: 12px; padding: 12px; min-width: 0; }
  h3 { margin: 0 0 8px; font: 700 13px Inter, Arial; color: #c9d6e6; }
  .grp { margin: 10px 0 6px; font-size: 10px; text-transform: uppercase; letter-spacing: .08em; color: #7b8fa8; font-weight: 700; }
  .planets { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 8px; }
  .pl { display: flex; flex-direction: column; gap: 1px; padding: 6px 10px; border-radius: 9px; border: 1px solid #22324a; background: #0d1522; color: #c8d4e4; cursor: pointer; font: inherit; text-align: left; }
  .pl b { color: #fff; font-size: 12px; } .pl small { color: #7b8fa8; font-size: 10px; }
  .pl.on { border-color: rgba(245,181,68,.7); background: linear-gradient(180deg, rgba(245,181,68,.12), #0d1522); }
  .goal { display: grid; grid-template-columns: auto 1fr auto auto; gap: 8px; align-items: center; padding: 10px; border-radius: 10px; background: #0b121c; border: 1px solid #25344a; }
  .goal label { color: #9fb0c6; font-size: 12px; }
  input, select { background: #080d15; border: 1px solid #243449; border-radius: 6px; color: #fff; font: 700 13px Inter, Arial; padding: 6px 8px; }
  .rate { display: flex; align-items: center; gap: 8px; margin: 8px 0 2px; color: #9fb0c6; font-size: 12px; flex-wrap: wrap; }
  .rate input[type=range] { flex: 1; accent-color: #f5b544; min-width: 120px; padding: 0; }
  .rate b { color: #f5b544; font-size: 14px; min-width: 42px; }
  .units { display: grid; grid-template-columns: repeat(auto-fill, minmax(165px, 1fr)); gap: 8px; }
  .u { display: grid; gap: 4px; padding: 8px 10px; border-radius: 10px; border: 1px solid #22324a; background: linear-gradient(180deg, #131d2c, #0e1622); transition: border-color .15s, box-shadow .15s; }
  .u.has { border-color: rgba(245,181,68,.6); box-shadow: 0 0 0 1px rgba(245,181,68,.15) inset; }
  .ic { display: inline-block; flex: none; border-radius: 6px; background-repeat: no-repeat; border: 1px solid #2a3a52; box-shadow: 0 2px 6px rgba(0,0,0,.4); }
  .ic.none { background: linear-gradient(135deg, #1b2a40, #0c1420); }
  .u .top { display: flex; align-items: center; gap: 8px; min-width: 0; }
  .u .nm { font-size: 11px; color: #9fb0c6; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .u.has .nm { color: #ffd58a; }
  .u .av { font-size: 10px; color: #7b8fa8; }
  .u .row { display: flex; gap: 4px; } .u input { flex: 1; min-width: 0; width: 100%; text-align: right; padding: 5px 7px; }
  .btn { border: 1px solid #2c3d57; background: #142033; color: #c8d4e4; border-radius: 6px; font: 700 11px Inter, Arial; padding: 5px 8px; cursor: pointer; flex: none; }
  .btn:hover { background: #1b2a42; color: #fff; }
  .go { border: 0; background: linear-gradient(180deg, #ffc65c, #f0a62f); color: #1a1405; font: 800 13px Inter, Arial; padding: 8px 16px; border-radius: 8px; cursor: pointer; box-shadow: 0 4px 14px rgba(245,181,68,.25); }
  .kpis { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; margin-bottom: 10px; }
  .kpi { padding: 9px 8px; border-radius: 10px; background: #0d1522; border: 1px solid #1f2b3e; text-align: center; position: relative; overflow: hidden; }
  .kpi .l { font-size: 10px; text-transform: uppercase; letter-spacing: .04em; color: #8296ae; } .kpi .v { font: 800 17px Inter, Arial; color: #fff; margin-top: 2px; white-space: nowrap; }
  .kpi .s { font-size: 10px; color: #7b8fa8; margin-top: 1px; white-space: nowrap; }
  .kpi .v.gold { color: #f5b544; } .kpi .v.bad { color: #ff9c8f; } .kpi .v.good { color: #7ee6a6; }
  .kpi i.bar { position: absolute; left: 0; bottom: 0; height: 3px; }
  .goalbar { height: 8px; border-radius: 4px; background: #1a2638; overflow: hidden; margin: 4px 0 10px; } .goalbar i { display: block; height: 100%; background: linear-gradient(90deg, #f0a62f, #ffc65c); transition: width .4s ease; }
  .store { margin-top: 10px; padding: 10px 12px; border-radius: 10px; border: 1px solid rgba(126,230,166,.3); background: rgba(126,230,166,.06); display: grid; gap: 6px; }
  .store.over { border-color: rgba(255,156,143,.45); background: rgba(255,156,143,.06); }
  .store strong { font-size: 12px; color: #fff; }
  .sl { display: grid; grid-template-columns: 110px 1fr auto; gap: 8px; align-items: center; font-size: 11px; color: #9fb0c6; }
  .sl .tr { height: 6px; border-radius: 3px; background: #1a2638; overflow: hidden; position: relative; } .sl .tr i { position: absolute; left: 0; top: 0; bottom: 0; } .sl .tr i.a { background: #4f6480; } .sl .tr i.b { background: #f5b544; }
  .sl.bad { color: #ff9c8f; } .sl.bad .tr i.b { background: #ff9c8f; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 8px; }
  th { text-align: right; font-size: 10px; text-transform: uppercase; color: #7b8fa8; padding: 4px 6px; border-bottom: 1px solid #1f2b3e; } th:first-child, td:first-child { text-align: left; }
  td { padding: 4px 6px; text-align: right; border-bottom: 1px solid rgba(31,43,62,.6); white-space: nowrap; } td .u2 { display: inline-flex; align-items: center; gap: 6px; }
  .small { font-size: 11px; color: #8296ae; }
  .empty { display: grid; place-items: center; min-height: 160px; color: #7b8fa8; border: 1px dashed #26364d; border-radius: 12px; text-align: center; padding: 16px; }
  footer { display: flex; align-items: center; gap: 10px; padding: 10px 16px; border-top: 1px solid #1f2b3e; background: #0a1019; flex-wrap: wrap; }
  footer .sum { font: 600 12px ui-monospace, Menlo, monospace; color: #9fb0c6; }
  a.btn { text-decoration: none; display: inline-flex; align-items: center; }
  .btn.send { border-color: rgba(126,230,166,.55); color: #9ff0c0; background: rgba(126,230,166,.08); font-size: 13px; padding: 8px 14px; border-radius: 8px; }

  @media (max-width: 640px) {
    .ov { align-items: stretch; }
    .win { width: 100vw; max-height: 100dvh; height: 100dvh; border-radius: 0; border: 0; }
    header { padding: 10px 12px; gap: 6px; } header h2 { font-size: 15px; width: 100%; }
    .body { padding: 10px; gap: 10px; }
    .card { padding: 10px; }
    .ships, .units { grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 6px; }
    .kpis { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
    .goal { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); } .goal input, .goal select { width: 100%; min-width: 0; } .goal label { grid-column: 1 / -1; } .goal .go { grid-column: 1 / -1; }
    .sides .side { flex: 1 1 100%; }
    .tech { gap: 6px; } .tech .tl { min-width: 0; width: 100%; } .tech input { width: 52px; }
    .res { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    footer { padding: 8px 10px; gap: 6px; } footer .sum { width: 100%; } footer .sp { display: none; }
    .go, .btn.send { flex: 1 1 auto; text-align: center; justify-content: center; }
    table { font-size: 11px; } td, th { padding: 3px 4px; }
    .sl { grid-template-columns: 80px 1fr; } .sl > span:last-child { grid-column: 1 / -1; }
  }
  `;
  const INLINE_CSS = `.ov { position: static; inset: auto; background: none; backdrop-filter: none; display: block; z-index: auto; } .win { width: 100%; max-height: none; height: auto; animation: none; } .x, .cls-btn { display: none; } .ic.none { display: none; }`;
  function el(tag, cls, txt) { const n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; }

  // Premiers pas : trois astuces à la première ouverture de l'outil, masquées d'un clic (« Compris »)
  let tipsSeen = null;
  api.storage.local.get('tipsSeen', (o) => { tipsSeen = (o && o.tipsSeen) || {}; });
  function tipsBox(key, lines, rerender) {
    if (!tipsSeen || tipsSeen[key]) return null;
    const b = el('div', 'tips');
    const head = el('div', 'tips-h'); head.append(el('b', '', '💡 Premiers pas'));
    const ok = el('button', 'btn', 'Compris'); ok.addEventListener('click', () => { tipsSeen[key] = Date.now(); api.storage.local.set({ tipsSeen }); rerender(); });
    head.append(ok); b.append(head);
    const ul = el('ul'); lines.forEach((t) => ul.append(el('li', '', t))); b.append(ul);
    return b;
  }

  let root = null, shadow = null, state = null, inlineMode = false;

  /** planets : [{coords, moon, name, units, store:{22,23,24}, res:{metal,crystal,deuterium}}] ; sans liste, elle vient de la page Empire (stockage) */
  function open(opts) {
    if (!C()) { alert('Moteur de calcul indisponible : recharge la page.'); return; }
    close();
    opts = opts || {};
    inlineMode = !!opts.inline;
    state = { planets: opts.planets || [], pi: 0, want: {}, rate: 35, need: 0, res: 'crystal', manual: false };
    root = document.createElement('div'); root.id = 'radar-scrap';
    shadow = root.attachShadow({ mode: 'open' });
    const st = document.createElement('style'); st.textContent = CSS + (inlineMode ? INLINE_CSS : ''); shadow.appendChild(st);
    if (inlineMode) { opts.inline.textContent = ''; opts.inline.appendChild(root); } else document.documentElement.appendChild(root);
    api.storage.local.get(['empire', 'scrapCfg'], (s) => {
      const cfg = ((s && s.scrapCfg) || {})[host] || {};
      state.rate = +cfg.rate || 35; state.res = cfg.res || 'crystal';
      if (!state.planets.length) state.planets = fromEmpire(((s && s.empire) || {})[host]);
      // Planète affichée dans le jeu d'abord
      const meta = (n) => (document.querySelector('meta[name="' + n + '"]') || {}).content || '';
      const cur = meta('ogame-planet-coordinates'), moon = meta('ogame-planet-type') === 'moon';
      const i = state.planets.findIndex((p) => p.coords === cur && !!p.moon === moon);
      state.pi = i >= 0 ? i : 0;
      state.manual = !state.planets.length;
      render();
    });
    if (!inlineMode) document.addEventListener('keydown', onKey);
  }
  function fromEmpire(e) {
    const list = [];
    if (!e || !e.levels) return list;
    (e.planets || []).forEach((p) => {
      [['', false], ['L', true]].forEach(([suf, moon]) => {
        const lv = e.levels[p.coords + suf]; if (!lv) return;
        const units = {}; for (const id in lv) if (((+id >= 202 && +id <= 219) || (+id >= 401 && +id <= 408)) && +lv[id] > 0) units[id] = +lv[id];
        const sn = (e.seen || {})[p.coords + suf] || {};
        list.push({ coords: p.coords, moon, name: moon ? 'Lune' : p.name || '', units, store: { 22: +lv[22] || 0, 23: +lv[23] || 0, 24: +lv[24] || 0 }, res: { metal: sn.metal || 0, crystal: sn.crystal || 0, deuterium: sn.deuterium || 0 }, at: sn.at || 0 });
      });
    });
    return list;
  }
  function onKey(e) { if (e.key === 'Escape') close(); }
  function close() { if (root) root.remove(); root = null; shadow = null; document.removeEventListener('keydown', onKey); }
  const saveCfg = () => api.storage.local.get('scrapCfg', (o) => { const all = (o && o.scrapCfg) || {}; all[host] = { rate: state.rate, res: state.res }; api.storage.local.set({ scrapCfg: all }); });

  function gains() {
    const s = state, r = s.rate / 100, U = C().UNITS;
    const g = { metal: 0, crystal: 0, deuterium: 0 }; let cost = 0, n = 0;
    for (const id in s.want) { const u = U[id]; if (!u) continue; const q = s.want[id]; g.metal += u[1] * q * r; g.crystal += u[2] * q * r; g.deuterium += u[3] * q * r; cost += msu(u) * q; n += q; }
    return { g, cost, n, msu: g.metal + 1.5 * g.crystal + 3 * g.deuterium };
  }
  /** Choix automatique : rendement de la ressource demandée par MSU sacrifié, du meilleur au moins bon, dans la limite du stock */
  function optimize() {
    const s = state, U = C().UNITS, r = s.rate / 100, p = s.planets[s.pi];
    let need = s.need;
    if (!need || !r) return;
    const give = (u) => s.res === 'msu' ? msu(u) * r : u[{ metal: 1, crystal: 2, deuterium: 3 }[s.res]] * r;
    s.want = {};
    const list = SHIPS.concat(DEFS).filter((id) => U[id] && give(U[id]) > 0 && (s.manual || (p && +p.units[id] > 0)))
      .map((id) => ({ id, g: give(U[id]), v: msu(U[id]), max: s.manual ? Infinity : +p.units[id] }))
      .sort((a, b) => b.g / b.v - a.g / a.v || a.v - b.v);
    for (const x of list) { if (need <= 0) break; const q = Math.min(x.max, Math.ceil(need / x.g)); if (q > 0 && isFinite(q)) { s.want[x.id] = q; need -= q * x.g; } }
  }

  function render() {
    const s = state, U = C().UNITS, p = s.manual ? null : s.planets[s.pi];
    const ov = el('div', 'ov'); ov.addEventListener('click', (e) => { if (!inlineMode && e.target === ov) close(); });
    const win = el('div', 'win'); ov.appendChild(win);
    const hd = el('header');
    hd.append(el('h2', '', '♻ Ferrailleur'));
    if (p) hd.append(el('span', 'chip', (p.moon ? '☾ ' : '') + '[' + p.coords + '] ' + (p.name || '')));
    hd.append(el('span', 'sp'));
    const x = el('button', 'x', '×'); x.title = 'Fermer (Échap)'; x.addEventListener('click', close); hd.append(x);

    const body = el('div', 'body');
    const left = el('div', 'card');
    left.append(el('h3', '', 'Où vendre'));
    { const tb = tipsBox('scrap', ["Choisis la planète : ce qui est à quai et ses hangars viennent de la page Empire du jeu.", "Règle le taux affiché par le ferrailleur, indique ce qu'il te faut, puis « Choisir ».", "Vérifie les hangars à droite : au-delà de leur capacité, le surplus serait perdu."], render); if (tb) left.append(tb); }
    const pls = el('div', 'planets');
    s.planets.forEach((q, i) => {
      const n = Object.values(q.units).reduce((a, b) => a + b, 0);
      const b = el('button', 'pl' + (!s.manual && i === s.pi ? ' on' : ''));
      b.append(el('b', '', (q.moon ? '☾ ' : '') + q.coords), el('small', '', (q.name || '') + ' · ' + fmt(n) + ' unités'));
      b.addEventListener('click', () => { s.pi = i; s.manual = false; s.want = {}; render(); });
      pls.append(b);
    });
    const mb = el('button', 'pl' + (s.manual ? ' on' : '')); mb.append(el('b', '', 'Saisie libre'), el('small', '', 'sans limite de stock'));
    mb.addEventListener('click', () => { s.manual = true; s.want = {}; render(); }); pls.append(mb);
    left.append(pls);
    if (!s.planets.length) left.append(el('p', 'small', 'Ouvre la page Empire du jeu une fois : la flotte, les défenses et les hangars de chaque planète seront proposés ici.'));
    // Taux et objectif
    const rt = el('div', 'rate'); rt.append(el('span', '', 'Taux du ferrailleur'));
    const rg = el('input'); rg.type = 'range'; rg.min = '10'; rg.max = '100'; rg.step = '1'; rg.value = s.rate;
    const rv = el('b', '', s.rate + ' %');
    rg.addEventListener('input', () => { s.rate = +rg.value; rv.textContent = s.rate + ' %'; results(); });
    rg.addEventListener('change', saveCfg);
    rt.append(rg, rv); left.append(rt);
    left.append(el('p', 'small', 'Le taux que le ferrailleur t\'affiche dans le jeu (il monte quand tu marchandes).'));
    const goal = el('div', 'goal');
    goal.append(el('label', '', 'Il me faut'));
    const ni = dotted(el('input')); ni.value = grp(s.need); ni.placeholder = 'ex. 50.000.000';
    ni.addEventListener('input', () => { s.need = num(ni.value); });
    const rs = el('select'); [['metal', 'de métal'], ['crystal', 'de cristal'], ['deuterium', 'de deutérium'], ['msu', 'MSU (tout)']].forEach(([v, l]) => { const o = el('option', '', l); o.value = v; if (s.res === v) o.selected = true; rs.append(o); });
    rs.addEventListener('change', () => { s.res = rs.value; saveCfg(); });
    const ob = el('button', 'go', 'Choisir'); ob.title = 'Les unités qui rendent le plus de cette ressource pour la plus petite valeur sacrifiée';
    ob.addEventListener('click', () => { optimize(); render(); });
    goal.append(ni, rs, ob); left.append(goal);
    // Unités
    const grid = (ids, title) => {
      const shown = ids.filter((id) => U[id] && (s.manual || (p && +p.units[id] > 0) || s.want[id]));
      if (!shown.length) return;
      left.append(el('div', 'grp', title));
      const g = el('div', 'units');
      shown.forEach((id) => {
        const max = s.manual || !p ? null : +p.units[id] || 0;
        const c = el('div', 'u' + (s.want[id] ? ' has' : ''));
        const top = el('div', 'top'); top.append(icon(id, 30), el('span', 'nm', U[id][0])); c.append(top);
        c.append(el('div', 'av', max != null ? 'à quai ' + fmt(max) : 'coût ' + short(msu(U[id])) + ' MSU'));
        const rw = el('div', 'row');
        const i = dotted(el('input')); i.value = grp(s.want[id]); i.placeholder = '0';
        i.addEventListener('input', () => { let n = num(i.value); if (max != null && n > max) { n = max; i.value = grp(n); } if (n) s.want[id] = n; else delete s.want[id]; c.classList.toggle('has', !!n); results(); });
        rw.append(i);
        if (max != null) { const all = el('button', 'btn', 'Tout'); all.addEventListener('click', () => { s.want[id] = max; i.value = grp(max); c.classList.add('has'); results(); }); rw.append(all); }
        const z = el('button', 'btn', '0'); z.addEventListener('click', () => { delete s.want[id]; i.value = ''; c.classList.remove('has'); results(); }); rw.append(z);
        c.append(rw); g.append(c);
      });
      left.append(g);
    };
    grid(SHIPS, 'Vaisseaux'); grid(DEFS, 'Défenses');
    if (!s.manual && p && !Object.keys(p.units).length) left.append(el('p', 'small', 'Rien à quai sur cette planète d\'après la page Empire.'));

    const right = el('div', 'card'); right.id = 'res';
    body.append(left, right);
    const ft = el('footer');
    const sum = el('span', 'sum'); ft.append(sum, el('span', 'sp'));
    const clr = el('button', 'btn', 'Tout vider'); clr.addEventListener('click', () => { s.want = {}; render(); });
    ft.append(clr);
    if (inGame) {
      // Le ferrailleur du jeu : c'est là que tu vends (page Marchand › Ferrailleur), sur la planète choisie
      const q = new URLSearchParams({ page: 'ingame', component: 'traderOverview' });
      if (p && p.id) q.set('cp', p.id);
      const go = el('a', 'btn send', 'Ouvrir le ferrailleur du jeu →'); go.href = location.origin + '/game/index.php?' + q.toString() + '#animation=false&page=traderScrap';
      go.title = 'La vente se fait chez le ferrailleur du jeu : reporte les quantités ci-contre.';
      ft.append(go);
    }
    const cls = el('button', 'btn cls-btn', 'Fermer'); cls.addEventListener('click', close); ft.append(cls);
    win.append(hd, body, ft);
    [...shadow.childNodes].forEach((n) => { if (n.tagName !== 'STYLE') n.remove(); });
    shadow.append(ov);
    function results() {
      const G = gains();
      right.textContent = '';
      right.append(el('h3', '', 'Ce que tu reçois'));
      if (!G.n) { const e = el('div', 'empty'); e.append(el('span', '', 'Indique ce qu\'il te faut puis « Choisir », ou saisis les unités à vendre.')); right.append(e); sum.textContent = ''; return; }
      const kp = el('div', 'kpis');
      RES.forEach(([k2, l, , col]) => { const d = el('div', 'kpi'); d.append(el('div', 'l', l), el('div', 'v', short(G.g[k2]))); const b = el('i', 'bar'); b.style.background = col; b.style.width = (G.msu ? Math.round(100 * G.g[k2] * [1, 1.5, 3][['metal', 'crystal', 'deuterium'].indexOf(k2)] / G.msu) : 0) + '%'; d.append(b); kp.append(d); });
      const kpi = (l, v, cls, sub) => { const d = el('div', 'kpi'); d.append(el('div', 'l', l), el('div', 'v' + (cls ? ' ' + cls : ''), v)); if (sub) d.append(el('div', 's', sub)); kp.append(d); };
      kpi('Total reçu', short(G.msu), 'gold', 'MSU');
      kpi('Valeur vendue', short(G.cost), 'bad', fmt(G.n) + ' unités');
      kpi('Récupéré', Math.round(100 * G.msu / Math.max(1, G.cost)) + ' %', '', 'de la valeur');
      right.append(kp);
      if (s.need) {
        const got = s.res === 'msu' ? G.msu : G.g[s.res];
        const pct = Math.min(100, Math.round(100 * got / s.need));
        right.append(el('div', 'small', 'Objectif : ' + short(got) + ' / ' + short(s.need) + ' ' + ({ metal: 'métal', crystal: 'cristal', deuterium: 'deutérium', msu: 'MSU' })[s.res] + ' (' + pct + ' %)' + (pct < 100 && !s.manual ? ' · stock insuffisant sur cette planète' : '')));
        const gb = el('div', 'goalbar'); const gi = el('i'); gi.style.width = pct + '%'; gb.append(gi); right.append(gb);
      }
      // Hangars
      if (p && p.store) {
        const rows = RES.map(([k2, l, , col], j) => {
          const bid = 22 + j, lvl = +p.store[bid] || 0, cap = storeCap(lvl), have = +p.res[k2] || 0, after = have + G.g[k2];
          let need = lvl; while (storeCap(need) < after && need < 40) need++;
          return { l, lvl, cap, have, after, need };
        });
        const over = rows.filter((r) => r.after > r.cap);
        const box = el('div', 'store' + (over.length ? ' over' : ''));
        box.append(el('strong', '', over.length ? '⚠ Les hangars débordent : le surplus serait perdu' : '✓ Les hangars suffisent'));
        rows.forEach((r) => {
          const line = el('div', 'sl' + (r.after > r.cap ? ' bad' : ''));
          const tr = el('div', 'tr'); const a = el('i', 'a'), b = el('i', 'b');
          const base = Math.max(r.cap, r.after) || 1;
          a.style.width = Math.min(100, 100 * r.have / base) + '%'; b.style.left = a.style.width; b.style.width = Math.min(100, 100 * (r.after - r.have) / base) + '%';
          tr.append(a, b);
          line.append(el('span', '', r.l.replace('Deutérium', 'Réservoir') + ' ' + r.lvl), tr, el('span', '', short(r.after) + ' / ' + short(r.cap) + (r.after > r.cap ? ' → niv. ' + r.need : '')));
          box.append(line);
        });
        if (p.at) box.append(el('div', 'small', 'Ressources relevées ' + new Date(p.at).toLocaleString(LOC, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) + ' (page Empire).'));
        right.append(box);
      }
      // Détail
      const t = el('table'); const h = el('tr'); ['Unité', 'Quantité', 'Métal', 'Cristal', 'Deutérium'].forEach((x2) => h.append(el('th', '', x2))); t.append(h);
      const r = s.rate / 100;
      Object.keys(s.want).sort((a, b) => s.want[b] * msu(U[b]) - s.want[a] * msu(U[a])).forEach((id) => {
        const u = U[id], q = s.want[id]; const row = el('tr'); const c = el('td'); const w = el('span', 'u2'); w.append(icon(+id, 18), u[0]); c.append(w);
        row.append(c, el('td', '', fmt(q)), el('td', '', short(u[1] * q * r)), el('td', '', short(u[2] * q * r)), el('td', '', short(u[3] * q * r))); t.append(row);
      });
      right.append(t);
      sum.textContent = fmt(G.n) + ' unités · ' + short(G.cost) + ' vendus → ' + short(G.msu) + ' MSU à ' + s.rate + ' %';
    }
    results();
  }

  window.RadarScrap = { open, close };
})();
