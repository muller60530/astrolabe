/*
 * Simulateur de combat dans le jeu (et sur le site, même fichier).
 * Ouvert par « ⚔ Simuler » d'un rapport d'espionnage : le défenseur (vaisseaux, défenses, technologies, ressources)
 * vient du rapport, l'attaquant de ton compte (technologies lues dans le jeu) et de la dernière flotte simulée.
 * Résultats : chances de victoire, pertes moyennes et extrêmes de chaque camp, débris, lune, butin et gain net.
 * Moteur : RadarCalc.simulate, le même que le simulateur du site. Tout se calcule dans la page ; rien n'est envoyé.
 */
(function () {
  'use strict';
  if (window.RadarCombatSim) return;
  const ext = globalThis.browser || globalThis.chrome;
  const api = ext && ext.storage && ext.storage.local ? ext : { storage: { local: {
    get: (keys, cb) => { const o = {}; [].concat(keys).forEach((k) => { try { const v = localStorage.getItem('radar.' + k); if (v) o[k] = JSON.parse(v); } catch (e) { /* illisible */ } }); cb(o); },
    set: (o) => { for (const k in o) { try { localStorage.setItem('radar.' + k, JSON.stringify(o[k])); } catch (e) { /* plein */ } } },
  } } };
  const host = location.host;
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
  const SHIPS = [204, 205, 206, 207, 215, 211, 213, 214, 218, 219, 202, 203, 209, 210, 208];
  const DEFS = [401, 402, 403, 404, 405, 406, 407, 408, 212, 217];
  const uval = (id) => { const u = C().UNITS[id]; return u ? u[1] + u[2] + u[3] : 0; };
  const val = (units) => { let v = 0; for (const id in units) v += uval(id) * units[id]; return v; };
  const cnt = (units) => Object.values(units).reduce((a, b) => a + b, 0);
  const name = (id) => (C().UNITS[id] ? C().UNITS[id][0] : '#' + id);

  // Icônes : celles du jeu (élément technology-icon) quand elles existent, sinon les dessins de Radar
  const ICON = { 202: 'transportersmall', 203: 'transporterlarge', 204: 'fighterlight', 205: 'fighterheavy', 206: 'cruiser', 207: 'battleship', 215: 'interceptor',
    211: 'bomber', 213: 'destroyer', 214: 'deathstar', 218: 'reaper', 219: 'explorer', 209: 'recycler', 210: 'espionageprobe', 208: 'colonyship', 212: 'solarsatellite', 217: 'resbuggy',
    401: 'rocketlauncher', 402: 'lasercannonlight', 403: 'lasercannonheavy', 404: 'gausscannon', 405: 'ioncannon', 406: 'plasmacannon', 407: 'shielddomesmall', 408: 'shielddomelarge' };
  const iconCache = {};
  function icon(id, size) {
    const k = id + '@' + size;
    if (!(k in iconCache)) {
      iconCache[k] = null;
      if (ICON[id] && /ogame\.gameforge\.com$/.test(host)) {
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
  .win { width: min(1220px, 96vw); max-height: 92vh; display: grid; grid-template-rows: auto 1fr auto; background: linear-gradient(180deg, #121a28, #0b111b); border: 1px solid #2a3850; border-radius: 14px; box-shadow: 0 20px 60px rgba(0,0,0,.6), 0 0 0 1px rgba(245,181,68,.08) inset; overflow: hidden; animation: pop .18s ease-out; }
  @keyframes pop { from { transform: translateY(8px) scale(.985); opacity: 0; } to { transform: none; opacity: 1; } }
  header { display: flex; align-items: center; gap: 10px; padding: 12px 16px; border-bottom: 1px solid #1f2b3e; background: linear-gradient(90deg, rgba(245,181,68,.08), transparent 60%); flex-wrap: wrap; }
  header h2 { margin: 0; font: 700 16px/1.2 Inter, Arial, sans-serif; color: #fff; }
  .chip { display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 6px; font-size: 11px; font-weight: 700; border: 1px solid #33445e; background: #121c2b; color: #c8d4e4; }
  .chip.gold { color: #f5b544; border-color: rgba(245,181,68,.5); background: rgba(245,181,68,.08); }
  .sp { flex: 1; }
  .seg { display: inline-flex; gap: 2px; padding: 2px; border-radius: 8px; background: #0b121c; border: 1px solid #25344a; }
  .seg button { border: 0; background: transparent; color: #9fb0c6; font: 700 12px Inter, Arial; padding: 5px 10px; border-radius: 6px; cursor: pointer; }
  .seg button.on { background: #f5b544; color: #1a1405; }
  .x { border: 0; background: transparent; color: #8fa3bc; font-size: 20px; cursor: pointer; padding: 0 4px; } .x:hover { color: #fff; }
  .body { display: grid; grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr); gap: 14px; padding: 14px 16px; overflow: auto; }
  @media (max-width: 900px) { .body { grid-template-columns: 1fr; } }
  h3 { margin: 0 0 8px; font: 700 13px Inter, Arial; color: #c9d6e6; display: flex; align-items: center; gap: 8px; }
  .card { background: rgba(255,255,255,.025); border: 1px solid #1f2b3e; border-radius: 12px; padding: 12px; min-width: 0; }
  .sides { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-bottom: 10px; }
  .side { display: flex; align-items: center; gap: 10px; padding: 9px 12px; border-radius: 10px; border: 1px solid #22324a; background: #0d1522; cursor: pointer; text-align: left; color: #c8d4e4; font: inherit; }
  .side .dot { width: 10px; height: 10px; border-radius: 50%; flex: none; }
  .side.att .dot { background: #f5b544; box-shadow: 0 0 10px rgba(245,181,68,.6); } .side.def .dot { background: #6fb6ff; box-shadow: 0 0 10px rgba(111,182,255,.6); }
  .side b { display: block; color: #fff; font-size: 13px; } .side small { color: #8296ae; font-size: 11px; }
  .side.on { border-color: rgba(245,181,68,.7); background: linear-gradient(180deg, rgba(245,181,68,.1), #0d1522); } .side.def.on { border-color: rgba(111,182,255,.7); background: linear-gradient(180deg, rgba(111,182,255,.1), #0d1522); }
  .grp { margin: 8px 0 6px; font-size: 10px; text-transform: uppercase; letter-spacing: .08em; color: #7b8fa8; font-weight: 700; }
  .ships { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 8px; }
  .ship { display: grid; gap: 4px; padding: 8px 10px; border-radius: 10px; border: 1px solid #22324a; background: linear-gradient(180deg, #131d2c, #0e1622); transition: border-color .15s, box-shadow .15s; }
  .ship.has { border-color: rgba(245,181,68,.6); box-shadow: 0 0 0 1px rgba(245,181,68,.15) inset; }
  .defside .ship.has { border-color: rgba(111,182,255,.6); box-shadow: 0 0 0 1px rgba(111,182,255,.15) inset; }
  .ic { display: inline-block; flex: none; border-radius: 6px; background-repeat: no-repeat; border: 1px solid #2a3a52; box-shadow: 0 2px 6px rgba(0,0,0,.4); }
  .ic.none { background: linear-gradient(135deg, #1b2a40, #0c1420); }
  .ship .top { display: flex; align-items: center; gap: 8px; min-width: 0; }
  .ship .nm { font-size: 11px; color: #9fb0c6; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .ship.has .nm { color: #ffd58a; } .defside .ship.has .nm { color: #a9d3ff; }
  .ship .row { display: flex; gap: 4px; }
  .ship input { flex: 1 1 auto; width: 100%; min-width: 0; background: #080d15; border: 1px solid #243449; border-radius: 6px; color: #fff; font: 700 13px Inter, Arial; padding: 5px 7px; text-align: right; }
  .ship button, .btn { border: 1px solid #2c3d57; background: #142033; color: #c8d4e4; border-radius: 6px; font: 700 11px Inter, Arial; padding: 4px 7px; cursor: pointer; flex: none; }
  .ship button:hover, .btn:hover { background: #1b2a42; color: #fff; } .btn:disabled { opacity: .5; cursor: default; }
  .tech { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin-top: 10px; font-size: 12px; color: #9fb0c6; }
  .tech label { display: inline-flex; align-items: center; gap: 4px; } .tech input { width: 60px; background: #080d15; border: 1px solid #243449; border-radius: 6px; color: #fff; padding: 4px 6px; font: 700 12px Inter, Arial; text-align: right; }
  .res { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; margin-top: 10px; }
  .res label { display: grid; gap: 3px; font-size: 11px; color: #8296ae; } .res input { width: 100%; background: #080d15; border: 1px solid #243449; border-radius: 6px; color: #fff; padding: 5px 7px; font: 700 12px Inter, Arial; text-align: right; }
  .kpis { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; margin-bottom: 10px; }
  .kpi { padding: 9px 8px; border-radius: 10px; background: #0d1522; border: 1px solid #1f2b3e; text-align: center; }
  .kpi .l { font-size: 10px; text-transform: uppercase; letter-spacing: .04em; color: #8296ae; } .kpi .v { font: 800 16px Inter, Arial; color: #fff; margin-top: 2px; white-space: nowrap; }
  .kpi .s { font-size: 10px; color: #7b8fa8; margin-top: 1px; white-space: nowrap; }
  .kpi .v.good { color: #7ee6a6; } .kpi .v.bad { color: #ff9c8f; } .kpi .v.gold { color: #f5b544; }
  .wbar { display: flex; height: 26px; border-radius: 8px; overflow: hidden; border: 1px solid #1f2b3e; margin-bottom: 4px; background: #0d1522; }
  .wbar i { display: flex; align-items: center; justify-content: center; font: 800 11px Inter, Arial; color: #0b111b; font-style: normal; white-space: nowrap; overflow: hidden; transition: width .4s ease; }
  .wbar .a { background: linear-gradient(180deg, #ffc65c, #f0a62f); } .wbar .d { background: linear-gradient(180deg, #8cc8ff, #4f9ee8); } .wbar .n { background: #3a4a62; color: #dfe7f2; }
  .legend { display: flex; gap: 12px; font-size: 11px; color: #8296ae; margin-bottom: 10px; flex-wrap: wrap; } .legend span::before { content: ''; display: inline-block; width: 8px; height: 8px; border-radius: 2px; margin-right: 5px; vertical-align: middle; }
  .legend .a::before { background: #f5b544; } .legend .n::before { background: #3a4a62; } .legend .d::before { background: #6fb6ff; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th { text-align: right; font-size: 10px; text-transform: uppercase; letter-spacing: .04em; color: #7b8fa8; font-weight: 700; padding: 4px 6px; border-bottom: 1px solid #1f2b3e; }
  th:first-child, td:first-child { text-align: left; }
  td { padding: 4px 6px; text-align: right; border-bottom: 1px solid rgba(31,43,62,.6); white-space: nowrap; }
  td .u { display: inline-flex; align-items: center; gap: 6px; } td.l { color: #ff9c8f; font-weight: 700; } td.m { color: #7b8fa8; }
  .tblh { display: flex; align-items: center; gap: 8px; margin: 12px 0 4px; font: 700 12px Inter, Arial; } .tblh .dot { width: 8px; height: 8px; border-radius: 50%; }
  .notes { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; margin-top: 10px; }
  .note { padding: 8px 10px; border-radius: 10px; background: #0d1522; border: 1px solid #1f2b3e; font-size: 12px; color: #9fb0c6; } .note b { color: #fff; }
  .small { font-size: 11px; color: #8296ae; }
  .empty { display: grid; place-items: center; min-height: 220px; text-align: center; color: #7b8fa8; border: 1px dashed #26364d; border-radius: 12px; padding: 20px; }
  .empty b { display: block; color: #c9d6e6; font-size: 14px; margin-bottom: 4px; }
  footer { display: flex; align-items: center; gap: 10px; padding: 10px 16px; border-top: 1px solid #1f2b3e; background: #0a1019; flex-wrap: wrap; }
  footer .sum { font: 600 12px ui-monospace, Menlo, monospace; color: #9fb0c6; }
  .go { border: 0; background: linear-gradient(180deg, #ffc65c, #f0a62f); color: #1a1405; font: 800 13px Inter, Arial; padding: 9px 18px; border-radius: 8px; cursor: pointer; box-shadow: 0 4px 14px rgba(245,181,68,.25); }
  .go:disabled { opacity: .6; cursor: progress; }
  .bar { height: 4px; border-radius: 2px; background: #1a2638; overflow: hidden; width: 160px; } .bar i { display: block; height: 100%; width: 0; background: #f5b544; transition: width .15s; }
  .side.add { justify-content: center; color: #f5b544; border-style: dashed; font-weight: 700; }
  .sides { display: flex; flex-wrap: wrap; } .sides .side { flex: 1 1 180px; }
  .tools { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; margin: 2px 0 4px; }
  .tech .tl { min-width: 150px; color: #c9d6e6; font-weight: 700; }
  .tech select { background: #080d15; border: 1px solid #243449; border-radius: 6px; color: #fff; padding: 4px 6px; font: 700 12px Inter, Arial; }
  .lfok { display: inline-flex; align-items: center; gap: 6px; color: #7ee6a6; } .lfok input { accent-color: #7ee6a6; width: auto; }
  .apibox { display: grid; gap: 6px; margin: 4px 0 8px; } .apibox textarea { width: 100%; background: #080d15; border: 1px solid #243449; border-radius: 8px; color: #dfe7f2; padding: 7px 9px; font: 12px ui-monospace, Menlo, monospace; resize: vertical; }
  .apirow { display: flex; gap: 8px; align-items: center; }
  .btn.on { border-color: rgba(245,181,68,.6); color: #ffd58a; }
  .btn.send { text-decoration: none; display: inline-flex; align-items: center; border-color: rgba(126,230,166,.55); color: #9ff0c0; background: rgba(126,230,166,.08); padding: 6px 12px; }
  .btn.send.off { opacity: .45; cursor: not-allowed; pointer-events: auto; }
  .btn.send { font-size: 13px; padding: 8px 14px; border-radius: 8px; }
  .btn.send:hover { background: rgba(126,230,166,.16); color: #fff; }
  .msg { margin-bottom: 8px; padding: 7px 10px; border-radius: 8px; background: rgba(245,181,68,.08); border: 1px solid rgba(245,181,68,.3); color: #ffd58a; font-size: 12px; }
  .saved { margin-bottom: 10px; padding: 10px; border-radius: 10px; border: 1px solid #26364d; background: #0b121c; max-height: 220px; overflow: auto; }
  .sv { display: flex; gap: 6px; align-items: center; margin-top: 4px; } .sv-n { flex: 1; display: flex; justify-content: space-between; gap: 8px; text-align: left; background: #111b29; border: 1px solid #22324a; border-radius: 8px; padding: 6px 9px; color: #dfe7f2; cursor: pointer; font: inherit; }
  .sv-n:hover { border-color: rgba(245,181,68,.5); } .sv-n small { color: #7b8fa8; white-space: nowrap; }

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
  const INLINE_CSS = `.ov { position: static; inset: auto; background: none; backdrop-filter: none; display: block; z-index: auto; } .win { width: 100%; max-height: none; height: auto; animation: none; } .x, .cls-btn, .site-btn { display: none; } .ic.none { display: none; }`;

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
  const CLS = [['', 'Sans classe'], ['collector', 'Collecteur'], ['general', 'Général'], ['discoverer', 'Explorateur']];
  const metaOf = (n) => (document.querySelector('meta[name="' + n + '"]') || {}).content || '';
  const inGame = /ogame\.gameforge\.com$/.test(host);
  const blank = (name) => ({ name, units: {}, tech: { w: 0, s: 0, a: 0 }, cls: '', lf: { w: 0, s: 0, a: 0 }, perShip: null, useLf: true });

  /**
   * r : rapport d'espionnage de l'extension ({ships, defs, tech:{weapons,shield,armor}, metal, crystal, deuterium, lootPct, coords, player, moon})
   * ou objet libre {attacker:{units, tech}, defender:{units, tech}}. opts.inline : bloc de la page (site).
   */
  function open(r, opts) {
    if (!C()) { alert('Moteur de simulation indisponible : recharge la page.'); return; }
    close();
    r = r || {};
    opts = opts || {};
    inlineMode = !!opts.inline;
    const dt = r.defender && r.defender.tech || r.tech || {};
    const def = blank(r.player || 'Défenseur');
    def.units = Object.assign({}, r.ships || {}, r.defs || {}, (r.defender && r.defender.units) || {});
    def.tech = { w: Math.round((+dt.weapons || 0) * 10), s: Math.round((+dt.shield || 0) * 10), a: Math.round((+dt.armor || 0) * 10) };
    def.cls = r.cls || (r.defender && r.defender.cls) || '';
    state = {
      info: { title: r.player ? 'Attaque sur ' + r.player : 'Simulateur de combat', coords: r.coords || '', moon: !!r.moon, site: opts.site },
      runs: 50, tab: 0, result: null, rebuild: 70, debrisPct: +opts.debrisPct || 30, defDebris: +opts.defDebris || 0,
      atts: [blank('Toi')], def, res: { metal: +r.metal || 0, crystal: +r.crystal || 0, deuterium: +r.deuterium || 0 }, loot: +r.lootPct || 50, hyper: 0,
      planet: { coords: metaOf('ogame-planet-coordinates'), moon: metaOf('ogame-planet-type') === 'moon', units: {} }, saved: null, savedOpen: false, msg: '',
    };
    root = document.createElement('div'); root.id = 'radar-combatsim';
    shadow = root.attachShadow({ mode: 'open' });
    const st = document.createElement('style'); st.textContent = CSS + (inlineMode ? INLINE_CSS : ''); shadow.appendChild(st);
    if (inlineMode) { opts.inline.textContent = ''; opts.inline.appendChild(root); } else document.documentElement.appendChild(root);
    api.storage.local.get(['myAccount', 'combatSimFleet', 'empire'], (s) => {
      const me = ((s && s.myAccount) || {})[host] || {};
      const emp = ((s && s.empire) || {})[host] || {};
      const lv = (id) => { for (const k in (emp.levels || {})) if (emp.levels[k][id] != null) return +emp.levels[k][id]; return null; };
      const t = me.techV === 2 ? (me.tech || {}) : {};
      const level = (k, id) => (t[k] != null ? +t[k] : lv(id) || 0);
      const A = state.atts[0];
      const at = r.attacker && r.attacker.tech;
      A.tech = at ? { w: Math.round((+at.weapons || 0) * 10), s: Math.round((+at.shield || 0) * 10), a: Math.round((+at.armor || 0) * 10) }
        : { w: level('weapons', 109) * 10, s: level('shield', 110) * 10, a: level('armor', 111) * 10 };
      A.cls = me.cls || { 1: 'collector', 2: 'general', 3: 'discoverer' }[metaOf('ogame-player-characterclass-id')] || '';
      if (me.lfShips && Object.keys(me.lfShips).length) A.perShip = me.lfShips;
      else if (me.lf) A.lf = { w: +me.lf.weapons || 0, s: +me.lf.shield || 0, a: +me.lf.armor || 0 };
      state.hyper = t.hyperTech != null ? +t.hyperTech : lv(114) || 0;
      // Flotte de la planète ou de la lune où le simulateur est ouvert (page Empire du jeu)
      const pl = state.planet;
      const here = (emp.levels || {})[pl.coords + (pl.moon ? 'L' : '')] || {};
      for (const id in here) if (+id >= 202 && +id <= 219 && +id !== 212 && +id !== 217 && +here[id] > 0) pl.units[id] = +here[id];
      A.units = Object.assign({}, r.attackerUnits || (r.attacker && r.attacker.units) || (Object.keys(pl.units).length ? pl.units : ((s && s.combatSimFleet) || {})[host]) || {});
      // Simulation reprise (lien du site, simulation enregistrée ou partagée)
      if (opts.snap) { loadSnap(opts.snap, true); if (opts.sharedBy) { state.msg = 'Simulation partagée par ' + opts.sharedBy + '.'; state.shared = true; } }
      render();
      if (opts.autoSave) setTimeout(() => saveNow(), 50);
      if (cnt(state.atts[0].units) && cnt(state.def.units) && !opts.noAuto) run();
    });
    if (!inlineMode) document.addEventListener('keydown', onKey);
  }
  function onKey(e) { if (e.key === 'Escape') close(); }
  function close() { if (root) root.remove(); root = null; shadow = null; document.removeEventListener('keydown', onKey); }

  /** Simulations enregistrées sur le site : par l'extension (jeton), ou directement sur le site (session) */
  function simsCall(payload) {
    const ext2 = globalThis.browser || globalThis.chrome;
    if (ext2 && ext2.runtime && ext2.runtime.id) return new Promise((ok) => { try { ext2.runtime.sendMessage({ type: 'sims', payload }, (r) => ok(r || { ok: false, error: 'sans réponse' })); } catch (e) { ok({ ok: false, error: String(e) }); } });
    const csrf = (document.querySelector('input[name=_csrf]') || {}).value || '';
    const post = payload.save || payload.delete || payload.share;
    return fetch('/api/v1/me/sims', { method: post ? 'POST' : 'GET', credentials: 'same-origin', headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, body: post ? JSON.stringify(payload.save || (payload.delete ? { delete: payload.delete } : { share: payload.share })) : undefined })
      .then((r) => r.json().then((d) => (r.ok ? { ok: true, data: d } : { ok: false, need: r.status === 401, error: d.error || 'HTTP ' + r.status }))).catch((e) => ({ ok: false, error: String(e) }));
  }
  const snapshot = () => { const s = state; return { v: 1, info: Object.assign({}, s.info, { site: undefined, host: s.info.host || host }), atts: s.atts, def: s.def, res: s.res, loot: s.loot, runs: s.runs, rebuild: s.rebuild, debrisPct: s.debrisPct, defDebris: s.defDebris }; };
  function loadSnap(d, quiet) {
    const s = state, site = s.info.site;
    ['info', 'atts', 'def', 'res', 'loot', 'runs', 'rebuild', 'debrisPct', 'defDebris'].forEach((k) => { if (d[k] != null) s[k] = JSON.parse(JSON.stringify(d[k])); });
    s.info.site = site; s.tab = 0; s.result = null; s.savedOpen = false;
    if (!quiet) render();
  }
  // Simulation dans l'adresse du site (#sim=…) : JSON en base64 (URL), accents compris
  const b64 = (o) => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  function siteUrl(extra) { return (state.info.site || (inGame ? 'https://radargalactique.com' : location.origin)) + '/outils/simulateur#sim=' + b64(snapshot()) + (extra || ''); }
  /** Enregistre sur le compte du site : par le jeton de l'extension, par la session sur le site ; sinon le site s'ouvre et enregistre avec ton compte */
  async function saveNow() {
    const s = state;
    const name = prompt('Nom de la simulation', s.info.title + (s.info.coords ? ' [' + s.info.coords + ']' : ''));
    if (name == null) return null;
    const r = await simsCall({ save: { name, host: s.info.host || host, data: snapshot() } });
    if (r.ok) { s.saved = r.data.sims; s.lastSaved = (r.data.sims[0] || {}).id; s.msg = '✓ Simulation enregistrée sur ton compte.'; render(); return s.lastSaved; }
    if (r.need && inGame) { window.open(siteUrl('&enregistrer=1'), '_blank', 'noopener'); s.msg = 'Le site s\'ouvre avec ta simulation : elle y est enregistrée sur ton compte (connecte-toi si besoin).'; render(); return null; }
    s.msg = r.need ? needMsg : 'Enregistrement impossible : ' + r.error; render(); return null;
  }
  const needMsg = inlineMode ? 'Connecte-toi au site pour enregistrer tes simulations.' : 'Ajoute ton jeton et coche « J\'autorise ces envois » dans les réglages pour enregistrer tes simulations sur le site.';

  /** Blocs JSON d'un texte collé (un export API du jeu peut être entouré d'autre texte) */
  function jsonObjects(text) {
    const out = []; let depth = 0, start = -1, inStr = false, esc = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
      if (c === '"') inStr = true;
      else if (c === '{') { if (depth++ === 0) start = i; }
      else if (c === '}' && depth > 0 && --depth === 0) { try { out.push(JSON.parse(text.slice(start, i + 1))); } catch (e) { /* bloc illisible */ } }
    }
    return out;
  }
  /**
   * Colle l'API d'un camp : export JSON du jeu (bouton API d'une flotte, d'une mission ou d'un rapport : vaisseaux, défenses,
   * recherches et bonus par vaisseau) ou clé d'un rapport d'espionnage (sr-…), lue par le site. Remplit flotte et technologies.
   */
  async function applyApi(side, text, isDef) {
    const s = state;
    const key = (/\b(sr-[a-z]{2}-\d+-[0-9a-f]{20,})\b/i.exec(text) || [])[1];
    if (key) {
      const path = '/api/v1/cles-rapport?cles=' + encodeURIComponent(key);
      const ext2 = globalThis.browser || globalThis.chrome;
      const r = ext2 && ext2.runtime && ext2.runtime.id
        ? await new Promise((ok) => { try { ext2.runtime.sendMessage({ type: 'api', path }, (x) => ok(x || { ok: false, error: 'sans réponse' })); } catch (e) { ok({ ok: false, error: String(e) }); } })
        : await fetch(path, { headers: { Accept: 'application/json' } }).then((x) => x.json().then((d) => (x.ok ? { ok: true, data: d } : { ok: false, error: d.error || 'HTTP ' + x.status }))).catch((e) => ({ ok: false, error: String(e) }));
      const it = r.ok && r.data && (r.data.items || [])[0];
      const sp = it && it.kind === 'spy' && it.spy;
      if (!sp) return r.ok ? 'Clé lue, mais ce n\'est pas un rapport d\'espionnage' + (r.data && r.data.errors && r.data.errors[key] ? ' : ' + r.data.errors[key] : '.') : 'Clé illisible : ' + r.error;
      side.units = {}; for (const id in sp.units) if (+sp.units[id] > 0 && C().UNITS[id]) side.units[id] = +sp.units[id];
      const t = sp.tech || {};
      side.tech = { w: (+t.weapons || 0) * 10, s: (+t.shield || 0) * 10, a: (+t.armor || 0) * 10 };
      side.cls = { 1: 'collector', 2: 'general', 3: 'discoverer' }[sp.class] || side.cls;
      if (sp.name) side.name = sp.name;
      if (isDef) { s.res = Object.assign({}, sp.resources); s.loot = +sp.lootPercentage || s.loot; if (sp.coords) { s.info.coords = sp.coords; s.info.moon = !!sp.moon; s.info.title = 'Attaque sur ' + (sp.name || sp.coords); } }
      return '✓ Rapport de ' + (sp.name || 'la cible') + ' : ' + fmt(cnt(side.units)) + ' unités.';
    }
    const objs = jsonObjects(text).filter((o) => o && (o.ships || o.defenses || o.defense || o.researches));
    if (!objs.length) return 'Rien de reconnu : colle l\'export API (texte JSON) ou une clé de rapport d\'espionnage sr-….';
    const units = {}; let bw = 0, bs = 0, ba = 0, tv = 0, r0 = {};
    objs.forEach((o) => {
      [o.ships, o.defenses, o.defense].forEach((list) => {
        if (!list) return;
        const ent = Array.isArray(list) ? list.map((x) => [x.id || x.type || x.technologyId, x]) : Object.entries(list);
        for (const [id, x] of ent) {
          const n = +(x && typeof x === 'object' ? x.amount : x) || 0;
          if (!n || !C().UNITS[id]) continue;
          units[id] = (units[id] || 0) + n;
          const v = n * uval(id);
          if (x && typeof x === 'object') { bw += (+x.weapon || 0) * v; bs += (+x.shield || 0) * v; ba += (+x.armor || 0) * v; }
          tv += v;
        }
      });
      if (o.researches) r0 = o.researches;
    });
    side.units = units;
    // Technologies en % : niveau × 10, plus le bonus moyen par vaisseau donné par l'export (armes, bouclier, coque)
    side.tech = { w: Math.round((+r0[109] || 0) * 10 + (tv ? bw / tv : 0)), s: Math.round((+r0[110] || 0) * 10 + (tv ? bs / tv : 0)), a: Math.round((+r0[111] || 0) * 10 + (tv ? ba / tv : 0)) };
    if (tv && (bw || bs || ba)) { side.perShip = null; side.lf = { w: 0, s: 0, a: 0 }; }
    return '✓ ' + fmt(cnt(units)) + ' unités et technologies reprises de l\'export API.';
  }

  let goBtn = null, progBar = null;
  function render() {
    const s = state;
    const ov = el('div', 'ov'); ov.addEventListener('click', (e) => { if (!inlineMode && e.target === ov) close(); });
    const win = el('div', 'win'); ov.appendChild(win);
    const hd = el('header');
    hd.append(el('h2', '', s.info.title));
    if (s.info.coords) hd.append(el('span', 'chip', s.info.coords + (s.info.moon ? ' ☾' : '')));
    if (s.res.metal + s.res.crystal + s.res.deuterium) hd.append(el('span', 'chip gold', 'Ressources ' + short(s.res.metal + s.res.crystal + s.res.deuterium)));
    hd.append(el('span', 'sp'));
    const sv = el('button', 'btn', '💾 Enregistrer'); sv.title = 'Enregistrer cette simulation sur le site (retrouvée dans l\'extension et sur le site)';
    sv.addEventListener('click', () => saveNow());
    const sh = el('button', 'btn', '🔗 Partager'); sh.title = 'Enregistrer et copier un lien court vers cette simulation, à donner à ton alliance (lisible sans compte)';
    sh.addEventListener('click', async () => {
      const id = s.lastSaved || await saveNow();
      if (!id) return;
      const r = await simsCall({ share: id });
      if (!r.ok) { s.msg = 'Partage impossible : ' + (r.error || ''); render(); return; }
      try { await navigator.clipboard.writeText(r.data.url); s.msg = '✓ Lien copié : ' + r.data.url; } catch (e) { s.msg = 'Lien de partage : ' + r.data.url; }
      render();
    });
    const ld = el('button', 'btn' + (s.savedOpen ? ' on' : ''), '📂 Mes simulations');
    ld.addEventListener('click', async () => { s.savedOpen = !s.savedOpen; if (s.savedOpen && !s.saved) { const r = await simsCall({}); s.saved = r.ok ? r.data.sims : []; s.msg = r.ok ? '' : r.need ? needMsg : 'Liste indisponible : ' + r.error; } render(); });
    hd.append(sv, sh, ld, el('span', 'small', 'Simulations'));
    const seg = el('div', 'seg');
    [20, 50, 200].forEach((n) => { const b = el('button', s.runs === n ? 'on' : '', n + '×'); b.addEventListener('click', () => { s.runs = n; render(); }); seg.append(b); });
    hd.append(seg);
    const x = el('button', 'x', '×'); x.title = 'Fermer (Échap)'; x.addEventListener('click', close); hd.append(x);

    const body = el('div', 'body');
    const isDef = s.tab === 'd';
    const left = el('div', 'card' + (isDef ? ' defside' : ''));
    if (s.msg) { const m = el('div', 'msg', s.msg); left.append(m); }
    { const tb = tipsBox('combat', ["La cible vient du rapport d'espionnage ; ta flotte, de la planète où tu ouvres le simulateur.", "« ＋ Attaquant » ajoute un allié : colle son export API (ou une clé sr-…) pour remplir sa flotte.", "« 🚀 Envoyer la flotte » ouvre la page d'envoi du jeu déjà remplie ; « 🔗 Partager » donne un lien à ton alliance."], render); if (tb) left.append(tb); }
    if (s.savedOpen) {
      const box = el('div', 'saved');
      box.append(el('div', 'grp', 'Simulations enregistrées'));
      if (!s.saved || !s.saved.length) box.append(el('p', 'small', s.saved ? 'Aucune simulation enregistrée.' : 'Chargement…'));
      (s.saved || []).forEach((x2) => {
        const row = el('div', 'sv');
        const op = el('button', 'sv-n'); op.append(el('b', '', x2.name), el('small', '', new Date(x2.at * 1000).toLocaleString(LOC, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) + (x2.host && x2.host !== host ? ' · ' + x2.host.split('.')[0] : '')));
        op.addEventListener('click', () => loadSnap(x2.data));
        const del = el('button', 'btn', '✕'); del.title = 'Supprimer';
        del.addEventListener('click', async () => { if (!confirm('Supprimer « ' + x2.name + ' » ?')) return; const r = await simsCall({ delete: x2.id }); if (r.ok) s.saved = r.data.sims; render(); });
        row.append(op, del); box.append(row);
      });
      left.append(box);
    }
    // Camps : attaquants (jusqu'à 4) et défenseur
    const sides = el('div', 'sides');
    s.atts.forEach((p, i) => {
      const b = el('button', 'side att' + (s.tab === i ? ' on' : ''));
      b.append(el('span', 'dot'));
      const tx = el('span'); tx.append(el('b', '', (s.atts.length > 1 ? 'Attaquant ' + (i + 1) : 'Attaquant') + (i === 0 && !s.shared ? ' · toi' : p.name && p.name !== 'Allié' && p.name !== 'Toi' ? ' · ' + p.name : '')), el('small', '', fmt(cnt(p.units)) + ' unités · ' + short(val(p.units))));
      b.append(tx); b.addEventListener('click', () => { s.tab = i; s.apiMsg = ''; render(); }); sides.append(b);
    });
    if (s.atts.length < 4) { const add = el('button', 'side add', '＋ Attaquant'); add.title = 'Ajouter un attaquant (attaque groupée)'; add.addEventListener('click', () => { s.atts.push(blank('Allié')); s.tab = s.atts.length - 1; s.result = null; s.apiOpen = true; s.apiMsg = ''; render(); }); sides.append(add); }
    const db = el('button', 'side def' + (isDef ? ' on' : ''));
    db.append(el('span', 'dot')); const dtx = el('span'); dtx.append(el('b', '', 'Défenseur · ' + (s.info.coords || 'la cible')), el('small', '', fmt(cnt(s.def.units)) + ' unités · ' + short(val(s.def.units)))); db.append(dtx);
    db.addEventListener('click', () => { s.tab = 'd'; s.apiMsg = ''; render(); }); sides.append(db);
    left.append(sides);
    const side = isDef ? s.def : s.atts[s.tab] || s.atts[0];
    // Outils du camp
    const tools = el('div', 'tools');
    if (!isDef && s.tab === 0 && cnt(s.planet.units)) {
      const pb = el('button', 'btn', (s.planet.moon ? '☾ Flotte de la lune ' : '🪐 Flotte de la planète ') + s.planet.coords + ' (' + fmt(cnt(s.planet.units)) + ')');
      pb.title = 'Vaisseaux à quai sur la planète ou la lune affichée (relevés sur la page Empire du jeu)';
      pb.addEventListener('click', () => { side.units = Object.assign({}, s.planet.units); s.result = null; render(); }); tools.append(pb);
    }
    if (!isDef && s.tab > 0) { const rm = el('button', 'btn', '✕ Retirer cet attaquant'); rm.addEventListener('click', () => { s.atts.splice(s.tab, 1); s.tab = 0; s.result = null; render(); }); tools.append(rm); }
    const apiB = el('button', 'btn' + (s.apiOpen ? ' on' : ''), '⌨ Coller l\'API'); apiB.title = 'Export API du jeu (flotte, mission, rapport) ou clé d\'un rapport d\'espionnage sr-… : remplit la flotte et les technologies de ce camp';
    apiB.addEventListener('click', () => { s.apiOpen = !s.apiOpen; s.apiMsg = ''; render(); });
    const clr = el('button', 'btn', 'Tout vider'); clr.addEventListener('click', () => { side.units = {}; s.result = null; render(); }); tools.append(el('span', 'sp'), apiB, clr);
    left.append(tools);
    if (s.apiOpen) {
      const box = el('div', 'apibox');
      const ta = el('textarea'); ta.rows = 3; ta.spellcheck = false; ta.placeholder = isDef ? 'Clé sr-fr-… du rapport d\'espionnage, ou export API {"researches":{…},"ships":{…},"defenses":{…}}' : 'Export API de la flotte de ce joueur : {"researches":{"109":…},"ships":{"215":{"amount":…}}}';
      const ok = el('button', 'btn', 'Appliquer');
      const out = el('span', 'small', s.apiMsg || '');
      ok.addEventListener('click', async () => { ok.disabled = true; out.textContent = 'Lecture…'; s.apiMsg = await applyApi(side, ta.value, isDef); s.result = null; if (/^✓/.test(s.apiMsg)) s.apiOpen = false; render(); });
      ta.addEventListener('paste', () => setTimeout(() => ok.click(), 0));
      box.append(ta, el('div', 'apirow')); box.lastChild.append(ok, out);
      left.append(box);
      setTimeout(() => ta.focus(), 0);
    } else if (s.apiMsg) left.append(el('div', 'msg', s.apiMsg));
    const grid = (ids, title) => {
      left.append(el('div', 'grp', title));
      const g = el('div', 'ships');
      ids.forEach((id) => {
        const c = el('div', 'ship' + (side.units[id] ? ' has' : ''));
        const top = el('div', 'top'); top.append(icon(id, 32), el('span', 'nm', name(id))); c.append(top);
        const rw = el('div', 'row');
        const i = dotted(el('input')); i.value = grp(side.units[id]); i.placeholder = '0';
        i.addEventListener('input', () => { const n = num(i.value); if (n) side.units[id] = n; else delete side.units[id]; c.classList.toggle('has', !!n); foot(); });
        const step = id >= 400 || id === 212 ? 100 : 1000;
        const p = el('button', '', '+' + (step >= 1000 ? step / 1000 + 'k' : step)); p.title = 'Ajouter ' + fmt(step);
        p.addEventListener('click', () => { side.units[id] = (side.units[id] || 0) + step; i.value = grp(side.units[id]); c.classList.add('has'); foot(); });
        const z = el('button', '', '0'); z.title = 'Vider'; z.addEventListener('click', () => { delete side.units[id]; i.value = ''; c.classList.remove('has'); foot(); });
        rw.append(i, p, z); c.append(rw); g.append(c);
      });
      left.append(g);
    };
    grid(SHIPS, 'Vaisseaux');
    if (isDef) grid(DEFS, 'Défenses');
    // Technologies, classe et bonus des formes de vie
    const tech = el('div', 'tech'); tech.append(el('span', 'tl', 'Technologies (%)'));
    const numIn = (obj, k, l, step) => { const lb = el('label', '', l + ' '); const i = el('input'); i.type = 'number'; i.step = String(step || 10); i.min = '0'; i.value = obj[k]; i.addEventListener('input', () => { obj[k] = +i.value || 0; s.result = null; }); lb.append(i); return lb; };
    tech.append(numIn(side.tech, 'w', 'Armes'), numIn(side.tech, 's', 'Bouclier'), numIn(side.tech, 'a', 'Coque'));
    const cl = el('select'); CLS.forEach(([v, l]) => { const o = el('option', '', l); o.value = v; if (side.cls === v) o.selected = true; cl.append(o); });
    cl.addEventListener('change', () => { side.cls = cl.value; s.result = null; });
    const cll = el('label', '', 'Classe '); cll.append(cl); tech.append(cll);
    left.append(tech);
    const lfr = el('div', 'tech'); lfr.append(el('span', 'tl', 'Bonus formes de vie (%)'));
    if (side.perShip) {
      const ck = el('input'); ck.type = 'checkbox'; ck.checked = side.useLf !== false; ck.addEventListener('change', () => { side.useLf = ck.checked; s.result = null; });
      const lb = el('label', 'lfok'); lb.append(ck, ' Bonus par vaisseau lus dans le jeu');
      const ex = side.perShip[215] || side.perShip[207] || Object.values(side.perShip)[0] || {};
      lb.title = 'Exemple : armes +' + (+ex.weapons || 0) + ' %, bouclier +' + (+ex.shield || 0) + ' %, coque +' + (+ex.armor || 0) + ' % (page des bonus des formes de vie)';
      lfr.append(lb);
    } else lfr.append(numIn(side.lf, 'w', 'Armes', 0.1), numIn(side.lf, 's', 'Bouclier', 0.1), numIn(side.lf, 'a', 'Coque', 0.1));
    left.append(lfr);
    if (isDef) {
      const rs = el('div', 'res');
      [['metal', 'Métal'], ['crystal', 'Cristal'], ['deuterium', 'Deutérium']].forEach(([k, l]) => { const lb = el('label', '', l); const i = dotted(el('input')); i.value = grp(s.res[k]); i.addEventListener('input', () => { s.res[k] = num(i.value); }); lb.append(i); rs.append(lb); });
      const lb = el('label', '', 'Pillable (%)'); const i = el('input'); i.type = 'number'; i.min = '0'; i.max = '100'; i.value = s.loot; i.addEventListener('input', () => { s.loot = Math.max(0, Math.min(100, +i.value || 0)); }); lb.append(i); rs.append(lb);
      left.append(rs);
    }
    // Résultats
    const right = el('div', 'card');
    const r = s.result;
    if (!r) {
      const e = el('div', 'empty');
      const tx = el('div'); tx.append(el('b', '', 'Prêt à simuler'), el('span', '', !cnt(s.atts[0].units) ? 'Saisis ta flotte dans l\'onglet Attaquant.' : !cnt(s.def.units) ? 'La cible n\'a ni flotte ni défense : le butin est sans combat.' : 'Lance la simulation pour voir les chances, les pertes et le gain.'));
      e.append(tx); right.append(e);
    } else {
      const kp = el('div', 'kpis');
      const kpi = (l, v, cls, sub) => { const d = el('div', 'kpi'); d.append(el('div', 'l', l), el('div', 'v' + (cls ? ' ' + cls : ''), v)); if (sub) d.append(el('div', 's', sub)); kp.append(d); };
      kpi('Victoire', r.winPct.attacker + ' %', r.winPct.attacker >= 90 ? 'good' : r.winPct.attacker >= 50 ? 'gold' : 'bad', r.rounds.toFixed(1).replace('.', ',') + ' tours en moyenne');
      kpi(s.atts.length > 1 ? 'Pertes des attaquants' : 'Tes pertes', short(r.costA), r.costA > 0 ? 'bad' : 'good', 'de ' + short(r.rangeA.min) + ' à ' + short(r.rangeA.max));
      kpi('Pertes ennemies', short(r.costD), 'gold', 'de ' + short(r.rangeD.min) + ' à ' + short(r.rangeD.max));
      kpi('Débris', short(r.debris), '', fmt(r.recyclers) + ' recycleurs');
      kpi('Butin', short(r.loot.total), r.loot.total ? 'gold' : '', r.loot.total < r.loot.available * r.winPct.attacker / 100 - 1 ? 'fret insuffisant : ' + short(r.loot.available) + ' à prendre' : 'sur ' + short(r.loot.available) + ' pillables');
      const net = r.loot.total + r.debris - r.costA;
      kpi('Gain net', (net >= 0 ? '+' : '−') + short(Math.abs(net)), net >= 0 ? 'good' : 'bad', 'butin + débris − pertes');
      right.append(kp);
      const wb = el('div', 'wbar');
      [['a', r.winPct.attacker], ['n', r.winPct.draw], ['d', r.winPct.defender]].forEach(([k, p]) => { const i = el('i', k, p >= 8 ? p + ' %' : ''); i.style.width = p + '%'; wb.append(i); });
      const lg = el('div', 'legend'); lg.append(el('span', 'a', 'Attaquant ' + r.winPct.attacker + ' %'), el('span', 'n', 'Nul ' + r.winPct.draw + ' %'), el('span', 'd', 'Défenseur ' + r.winPct.defender + ' %'));
      right.append(wb, lg);
      const table = (title, color, start, lost, min, max, extra) => {
        const ids = Object.keys(start).filter((id) => start[id] > 0).sort((a, b) => start[b] * uval(b) - start[a] * uval(a));
        if (!ids.length) return;
        const h = el('div', 'tblh'); const d = el('span', 'dot'); d.style.background = color; h.append(d, title); if (extra) h.append(el('span', 'small', extra)); right.append(h);
        const t = el('table'); const tr = el('tr'); ['Unité', 'Avant', 'Perdus', 'Min – max', 'Restent'].forEach((x2) => tr.append(el('th', '', x2))); t.append(tr);
        ids.forEach((id) => {
          const row = el('tr'); const c = el('td'); const u = el('span', 'u'); u.append(icon(id, 18), name(id)); c.append(u);
          const l = lost[id] || 0;
          row.append(c, el('td', '', fmt(start[id])), el('td', l >= 0.5 ? 'l' : 'm', l >= 0.5 ? fmt(l) : '0'), el('td', 'm', fmt(min[id] || 0) + ' – ' + fmt(max[id] || 0)), el('td', '', fmt(start[id] - l)));
          t.append(row);
        });
        right.append(t);
      };
      r.atts.forEach((p, i) => table(r.atts.length > 1 ? 'Attaquant ' + (i + 1) + (i === 0 ? ' · toi' : '') : 'Attaquant', '#f5b544', p.start, p.loss, p.min, p.max, p.cls ? ' · ' + (CLS.find((c) => c[0] === p.cls) || ['', ''])[1] : ''));
      table('Défenseur', '#6fb6ff', r.def.start, r.def.loss, r.def.min, r.def.max);
      const nt = el('div', 'notes');
      const note = (parts) => { const n = el('div', 'note'); n.append(...parts); nt.append(n); };
      note(['Chance de lune ', el('b', '', r.moon + ' %')]);
      const need = r.loot.available ? Math.ceil(r.loot.available / Math.max(1, cargoOf({ 203: 1 }, s.atts[0]))) : 0;
      note(['Pour tout piller : ', el('b', '', fmt(need) + ' grands transporteurs')]);
      right.append(nt);
      right.append(el('p', 'small', 'Défenses reconstruites à ' + s.rebuild + ' % · débris ' + s.debrisPct + ' % des vaisseaux' + (s.defDebris ? ', ' + s.defDebris + ' % des défenses' : '') + ' · ' + r.runs + ' combats simulés.'));
    }
    body.append(left, right);
    const ft = el('footer');
    const sum = el('span', 'sum'); ft.append(sum);
    progBar = el('div', 'bar'); progBar.append(el('i')); progBar.style.visibility = 'hidden'; ft.append(progBar);
    ft.append(el('span', 'sp'));
    const swap = el('button', 'btn', '⇄ Inverser'); swap.title = 'Échanger ton camp (attaquant 1) et le défenseur'; swap.addEventListener('click', () => { const a = s.atts[0]; s.atts[0] = s.def; s.def = a; s.result = null; render(); });
    const site = el('button', 'btn site-btn', 'Ouvrir sur le site'); site.title = 'Ouvre cette simulation sur radargalactique.com (attaquants, défenseur, technologies, classes et bonus)';
    site.addEventListener('click', () => window.open(siteUrl(), '_blank', 'noopener'));
    // Envoyer la flotte : page d'envoi du jeu, préremplie avec la flotte de l'attaquant 1 (c'est toi qui cliques sur « Envoyer »)
    const cs = C().parseCoords(s.info.coords);
    const mine = Object.entries(s.atts[0].units).filter(([id, n]) => n > 0 && +id >= 202 && +id <= 219 && +id !== 212 && +id !== 217);
    let sendEl = null;
    if (inGame) {
      sendEl = el('a', 'btn send', '🚀 Envoyer la flotte');
      if (cs && mine.length) {
        const q = new URLSearchParams({ page: 'ingame', component: 'fleetdispatch', galaxy: cs[0], system: cs[1], position: cs[2], type: s.info.moon ? 3 : 1, mission: 1 });
        mine.forEach(([id, n]) => q.set('am' + id, n));
        sendEl.href = location.origin + '/game/index.php?' + q.toString();
        sendEl.title = 'Ouvre la page d\'envoi du jeu vers ' + s.info.coords + ' avec ta flotte de la simulation (' + fmt(cnt(Object.fromEntries(mine))) + ' vaisseaux). Tu vérifies et tu cliques toi-même sur « Envoyer la flotte ».';
      } else {
        sendEl.classList.add('off'); sendEl.setAttribute('aria-disabled', 'true');
        sendEl.title = !cs ? 'Coordonnées de la cible inconnues : ouvre le simulateur depuis un rapport d\'espionnage.' : 'Ajoute des vaisseaux à ta flotte (attaquant 1).';
      }
    }
    const cls = el('button', 'btn cls-btn', 'Fermer'); cls.addEventListener('click', close);
    goBtn = el('button', 'go', '▶ Simuler (' + s.runs + '×)');
    goBtn.addEventListener('click', run);
    ft.append(swap, site, cls);
    if (sendEl) ft.append(sendEl);
    ft.append(goBtn);
    win.append(hd, body, ft);
    [...shadow.childNodes].forEach((n) => { if (n.tagName !== 'STYLE') n.remove(); });
    shadow.append(ov);
    function foot() { const ua = s.atts.reduce((t, p) => t + cnt(p.units), 0), va = s.atts.reduce((t, p) => t + val(p.units), 0); sum.textContent = fmt(ua) + ' contre ' + fmt(cnt(s.def.units)) + ' · ' + short(va) + ' vs ' + short(val(s.def.units)); }
    foot();
  }

  /** Fret d'une flotte : hyperespace (+5 %/niveau), Collecteur (+25 % sur les transporteurs), bonus de fret des formes de vie */
  function cargoOf(units, p) {
    const U = C().UNITS; let c = 0;
    for (const id in units) {
      const u = U[id]; if (!u) continue;
      const lf = p && p.perShip && p.useLf !== false && p.perShip[id] ? +p.perShip[id].cargo || 0 : 0;
      c += (+units[id] || 0) * u[8] * (1 + 0.05 * (state.hyper || 0) + lf / 100 + (p && p.cls === 'collector' && (+id === 202 || +id === 203) ? 0.25 : 0));
    }
    return Math.floor(c);
  }

  /** Simule par paquets de 10 combats, pour montrer l'avancement sans figer la page */
  function run() {
    const s = state;
    const A = s.atts.filter((p) => cnt(p.units));
    if (!A.length) { s.tab = 0; render(); return; }
    api.storage.local.get('combatSimFleet', (o) => { const all = (o && o.combatSimFleet) || {}; all[host] = s.atts[0].units; api.storage.local.set({ combatSimFleet: all }); });
    const part = (p) => ({ units: p.units, cls: p.cls, tech: { weapons: p.tech.w / 10, shield: p.tech.s / 10, armor: p.tech.a / 10 },
      bonus: p.perShip && p.useLf !== false ? { perShip: p.perShip } : { ships: { weapons: p.lf.w, shield: p.lf.s, armor: p.lf.a }, defense: { weapons: p.lf.w, shield: p.lf.s, armor: p.lf.a } } });
    const total = s.runs; let done = 0;
    const acc = { wins: { attacker: 0, defender: 0, draw: 0 }, rounds: 0, debris: 0, costA: [], costD: [],
      atts: A.map(() => ({ loss: {}, min: {}, max: {} })), def: { loss: {}, min: {}, max: {} } };
    const fold = (o, p, n) => { for (const id in p.loss) o.loss[id] = (o.loss[id] || 0) + p.loss[id] * n; for (const id in p.min) { o.min[id] = o.min[id] == null ? p.min[id] : Math.min(o.min[id], p.min[id]); o.max[id] = o.max[id] == null ? p.max[id] : Math.max(o.max[id], p.max[id]); } };
    if (goBtn) goBtn.disabled = true; if (progBar) progBar.style.visibility = 'visible';
    let seed = (Date.now() & 0x7fffffff) || 7;
    const step = () => {
      const n = Math.min(10, total - done);
      const r = C().simulateMulti({ attackers: A.map(part), defenders: [part(s.def)], runs: n, seed: seed += 7919,
        debrisFactor: s.debrisPct / 100, debrisFactorDef: s.defDebris / 100, defRebuild: s.rebuild / 100 });
      for (const k in acc.wins) acc.wins[k] += r.wins[k];
      acc.rounds += r.rounds * n;
      r.attackers.forEach((p, i) => fold(acc.atts[i], p, n)); fold(acc.def, r.defenders[0], n);
      acc.debris += (r.debris.metal + r.debris.crystal + r.debris.deuterium) * n;
      acc.costA.push(r.costRangeA.min, r.costRangeA.max); acc.costD.push(r.costRangeD.min, r.costRangeD.max);
      done += n;
      if (progBar) progBar.firstChild.style.width = Math.round(100 * done / total) + '%';
      if (done < total) { setTimeout(step, 0); return; }
      const avg = (o) => { const x2 = {}; for (const k in o) x2[k] = o[k] / total; return x2; };
      const cost = (l) => { let c = 0; for (const id in l) c += l[id] * uval(id); return c; };
      const atts = A.map((p, i) => ({ start: Object.assign({}, p.units), loss: avg(acc.atts[i].loss), min: acc.atts[i].min, max: acc.atts[i].max, cls: p.cls }));
      const def = { start: Object.assign({}, s.def.units), loss: avg(acc.def.loss), min: acc.def.min, max: acc.def.max };
      // Butin : fret des vaisseaux qui reviennent (tous les attaquants), en moyenne, pondéré par les chances de victoire
      let cap = 0;
      atts.forEach((p, i) => { const back = {}; for (const id in p.start) back[id] = Math.max(0, p.start[id] - (p.loss[id] || 0)); cap += cargoOf(back, A[i]); });
      const win = acc.wins.attacker / total;
      const lootFull = C().plunder(s.res, cap, s.loot / 100);
      const debris = acc.debris / total;
      s.result = { runs: total, winPct: { attacker: Math.round(100 * acc.wins.attacker / total), defender: Math.round(100 * acc.wins.defender / total), draw: Math.round(100 * acc.wins.draw / total) },
        rounds: acc.rounds / total, atts, def, costA: atts.reduce((t, p) => t + cost(p.loss), 0), costD: cost(def.loss),
        rangeA: { min: Math.min(...acc.costA), max: Math.max(...acc.costA) }, rangeD: { min: Math.min(...acc.costD), max: Math.max(...acc.costD) },
        debris, recyclers: Math.ceil(debris / 20000), moon: Math.min(20, Math.floor(debris / 100000)),
        loot: { total: Math.round(lootFull.total * win), available: lootFull.available } };
      render();
    };
    setTimeout(step, 0);
  }

  /** « ⚔ Simuler » : dans le jeu (réglage « sim.ingame », activé par défaut), sinon le simulateur du site dans un onglet */
  function simulate(r) {
    const clean = Object.assign({}, r, { el: undefined });
    const ext2 = globalThis.browser || globalThis.chrome;
    if (!ext2 || !ext2.runtime || !ext2.storage) { open(clean); return; }
    ext2.storage.local.get(['inPageUI', 'server'], (o) => {
      const ui = (o && o.inPageUI) || {};
      const site = o && o.server ? String(o.server).replace(/\/$/, '') : undefined;
      if (ui['sim.ingame'] === false) { try { ext2.runtime.sendMessage({ type: 'simulate', payload: clean }, () => void ext2.runtime.lastError); } catch (e) { /* extension rechargée */ } return; }
      open(clean, { site });
    });
  }

  window.RadarCombatSim = { open, close, simulate };
})();
