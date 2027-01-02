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
  const fmt = (n) => Math.round(n || 0).toLocaleString(LOC);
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
    else if (window.RadarShipIcons && window.RadarShipIcons.has(id)) { sp.style.backgroundImage = window.RadarShipIcons.url(id); sp.style.backgroundSize = '100% 100%'; }
    else sp.classList.add('none');
    return sp;
  }

  const CSS = `
  :host { all: initial; } *, *::before, *::after { box-sizing: border-box; }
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
  `;
  const INLINE_CSS = `.ov { position: static; inset: auto; background: none; backdrop-filter: none; display: block; z-index: auto; } .win { width: 100%; max-height: none; animation: none; } .x, .cls-btn, .site-btn { display: none; } .ic.none { display: none; }`;

  function el(tag, cls, txt) { const n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; }

  let root = null, shadow = null, state = null, inlineMode = false;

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
    state = {
      info: { title: r.player ? 'Attaque sur ' + r.player : 'Simulateur de combat', coords: r.coords || '', moon: !!r.moon, site: opts.site },
      runs: 50, tab: 'att', result: null, rebuild: 70, debrisPct: +opts.debrisPct || 30, defDebris: +opts.defDebris || 0,
      att: { units: Object.assign({}, r.attackerUnits || (r.attacker && r.attacker.units) || {}), tech: { w: 0, s: 0, a: 0 } },
      def: { units: Object.assign({}, r.ships || {}, r.defs || {}, (r.defender && r.defender.units) || {}), tech: { w: Math.round((+dt.weapons || 0) * 10), s: Math.round((+dt.shield || 0) * 10), a: Math.round((+dt.armor || 0) * 10) } },
      res: { metal: +r.metal || 0, crystal: +r.crystal || 0, deuterium: +r.deuterium || 0 }, loot: +r.lootPct || 50, hyper: 0,
    };
    root = document.createElement('div'); root.id = 'radar-combatsim';
    shadow = root.attachShadow({ mode: 'open' });
    const st = document.createElement('style'); st.textContent = CSS + (inlineMode ? INLINE_CSS : ''); shadow.appendChild(st);
    if (inlineMode) { opts.inline.textContent = ''; opts.inline.appendChild(root); } else document.documentElement.appendChild(root);
    api.storage.local.get(['myAccount', 'combatSimFleet'], (s) => {
      const me = ((s && s.myAccount) || {})[host] || {};
      const t = me.techV === 2 || !('techV' in me) ? (me.tech || {}) : {};
      const at = r.attacker && r.attacker.tech;
      state.att.tech = at ? { w: Math.round((+at.weapons || 0) * 10), s: Math.round((+at.shield || 0) * 10), a: Math.round((+at.armor || 0) * 10) }
        : { w: Math.round((+t.weapons || 0) * 10 + (me.lf && +me.lf.weapons || 0)), s: Math.round((+t.shield || 0) * 10 + (me.lf && +me.lf.shield || 0)), a: Math.round((+t.armor || 0) * 10 + (me.lf && +me.lf.armor || 0)) };
      state.hyper = +t.hyperTech || 0;
      if (!Object.keys(state.att.units).length) state.att.units = Object.assign({}, ((s && s.combatSimFleet) || {})[host] || {});
      if (!Object.keys(state.att.units).length) state.tab = 'att';
      render();
      if (Object.keys(state.att.units).length && Object.keys(state.def.units).length && !opts.noAuto) run();
    });
    if (!inlineMode) document.addEventListener('keydown', onKey);
  }
  function onKey(e) { if (e.key === 'Escape') close(); }
  function close() { if (root) root.remove(); root = null; shadow = null; document.removeEventListener('keydown', onKey); }

  let goBtn = null, progBar = null;
  function render() {
    const s = state;
    const ov = el('div', 'ov'); ov.addEventListener('click', (e) => { if (!inlineMode && e.target === ov) close(); });
    const win = el('div', 'win'); ov.appendChild(win);
    const hd = el('header');
    hd.append(el('h2', '', s.info.title));
    if (s.info.coords) hd.append(el('span', 'chip', s.info.coords + (s.info.moon ? ' ☾' : '')));
    if (s.res.metal + s.res.crystal + s.res.deuterium) hd.append(el('span', 'chip gold', 'Ressources ' + short(s.res.metal + s.res.crystal + s.res.deuterium)));
    hd.append(el('span', 'sp'), el('span', 'small', 'Simulations'));
    const seg = el('div', 'seg');
    [20, 50, 200].forEach((n) => { const b = el('button', s.runs === n ? 'on' : '', n + '×'); b.addEventListener('click', () => { s.runs = n; render(); }); seg.append(b); });
    hd.append(seg);
    const x = el('button', 'x', '×'); x.title = 'Fermer (Échap)'; x.addEventListener('click', close); hd.append(x);

    const body = el('div', 'body');
    // Gauche : les deux camps
    const left = el('div', 'card' + (s.tab === 'def' ? ' defside' : ''));
    const sides = el('div', 'sides');
    [['att', 'Attaquant', 'toi'], ['def', 'Défenseur', s.info.coords || 'la cible']].forEach(([k, l, sub]) => {
      const side = s[k];
      const b = el('button', 'side ' + k + (s.tab === k ? ' on' : ''));
      b.append(el('span', 'dot'));
      const tx = el('span'); tx.append(el('b', '', l + ' · ' + sub), el('small', '', fmt(cnt(side.units)) + ' unités · ' + short(val(side.units))));
      b.append(tx); b.addEventListener('click', () => { s.tab = k; render(); }); sides.append(b);
    });
    left.append(sides);
    const side = s[s.tab];
    const grid = (ids, title) => {
      left.append(el('div', 'grp', title));
      const g = el('div', 'ships');
      ids.forEach((id) => {
        const c = el('div', 'ship' + (side.units[id] ? ' has' : ''));
        const top = el('div', 'top'); top.append(icon(id, 32), el('span', 'nm', name(id))); c.append(top);
        const rw = el('div', 'row');
        const i = el('input'); i.type = 'number'; i.min = '0'; i.value = side.units[id] || ''; i.placeholder = '0'; i.inputMode = 'numeric';
        i.addEventListener('input', () => { const n = Math.max(0, Math.floor(+i.value || 0)); if (n) side.units[id] = n; else delete side.units[id]; c.classList.toggle('has', !!n); foot(); });
        const step = id >= 400 || id === 212 ? 100 : 1000;
        const p = el('button', '', '+' + (step >= 1000 ? step / 1000 + 'k' : step)); p.title = 'Ajouter ' + fmt(step);
        p.addEventListener('click', () => { side.units[id] = (side.units[id] || 0) + step; i.value = side.units[id]; c.classList.add('has'); foot(); });
        const z = el('button', '', '0'); z.title = 'Vider'; z.addEventListener('click', () => { delete side.units[id]; i.value = ''; c.classList.remove('has'); foot(); });
        rw.append(i, p, z); c.append(rw); g.append(c);
      });
      left.append(g);
    };
    grid(SHIPS, 'Vaisseaux');
    if (s.tab === 'def') grid(DEFS, 'Défenses');
    const tech = el('div', 'tech'); tech.append(el('span', '', 'Technologies de combat (%)'));
    [['w', 'Armes'], ['s', 'Bouclier'], ['a', 'Coque']].forEach(([k, l]) => { const lb = el('label', '', l + ' '); const i = el('input'); i.type = 'number'; i.step = '10'; i.min = '0'; i.value = side.tech[k]; i.addEventListener('input', () => { side.tech[k] = +i.value || 0; }); lb.append(i); tech.append(lb); });
    const clr = el('button', 'btn', 'Tout vider'); clr.addEventListener('click', () => { side.units = {}; s.result = null; render(); });
    tech.append(el('span', 'sp'), clr);
    left.append(tech);
    if (s.tab === 'def') {
      const rs = el('div', 'res');
      [['metal', 'Métal'], ['crystal', 'Cristal'], ['deuterium', 'Deutérium']].forEach(([k, l]) => { const lb = el('label', '', l); const i = el('input'); i.type = 'number'; i.min = '0'; i.value = s.res[k] || ''; i.addEventListener('input', () => { s.res[k] = Math.max(0, +i.value || 0); }); lb.append(i); rs.append(lb); });
      const lb = el('label', '', 'Pillable (%)'); const i = el('input'); i.type = 'number'; i.min = '0'; i.max = '100'; i.value = s.loot; i.addEventListener('input', () => { s.loot = Math.max(0, Math.min(100, +i.value || 0)); }); lb.append(i); rs.append(lb);
      left.append(rs);
    }
    // Droite : résultats
    const right = el('div', 'card');
    const r = s.result;
    if (!r) {
      const e = el('div', 'empty');
      const tx = el('div'); tx.append(el('b', '', 'Prêt à simuler'), el('span', '', !cnt(s.att.units) ? 'Saisis ta flotte dans l\'onglet Attaquant.' : !cnt(s.def.units) ? 'La cible n\'a ni flotte ni défense : le butin est sans combat.' : 'Lance la simulation pour voir les chances, les pertes et le gain.'));
      e.append(tx); right.append(e);
    } else {
      const kp = el('div', 'kpis');
      const kpi = (l, v, cls, sub) => { const d = el('div', 'kpi'); d.append(el('div', 'l', l), el('div', 'v' + (cls ? ' ' + cls : ''), v)); if (sub) d.append(el('div', 's', sub)); kp.append(d); };
      kpi('Victoire', r.winPct.attacker + ' %', r.winPct.attacker >= 90 ? 'good' : r.winPct.attacker >= 50 ? 'gold' : 'bad', r.rounds.toFixed(1).replace('.', ',') + ' tours en moyenne');
      kpi('Tes pertes', short(r.costA), r.costA > 0 ? 'bad' : 'good', 'de ' + short(r.rangeA.min) + ' à ' + short(r.rangeA.max));
      kpi('Pertes ennemies', short(r.costD), 'gold', 'de ' + short(r.rangeD.min) + ' à ' + short(r.rangeD.max));
      kpi('Débris', short(r.debris), '', fmt(r.recyclers) + ' recycleurs');
      kpi('Butin', short(r.loot.total), r.loot.total ? 'gold' : '', r.loot.total < r.loot.available ? 'fret insuffisant : ' + short(r.loot.available) + ' à prendre' : 'sur ' + short(r.loot.available) + ' pillables');
      const net = r.loot.total + r.debris - r.costA;
      kpi('Gain net', (net >= 0 ? '+' : '−') + short(Math.abs(net)), net >= 0 ? 'good' : 'bad', 'butin + débris − tes pertes');
      right.append(kp);
      const wb = el('div', 'wbar');
      [['a', r.winPct.attacker], ['n', r.winPct.draw], ['d', r.winPct.defender]].forEach(([k, p]) => { const i = el('i', k, p >= 8 ? p + ' %' : ''); i.style.width = p + '%'; wb.append(i); });
      const lg = el('div', 'legend'); lg.append(el('span', 'a', 'Attaquant ' + r.winPct.attacker + ' %'), el('span', 'n', 'Nul ' + r.winPct.draw + ' %'), el('span', 'd', 'Défenseur ' + r.winPct.defender + ' %'));
      right.append(wb, lg);
      const table = (title, color, start, lost, min, max) => {
        const ids = Object.keys(start).filter((id) => start[id] > 0).sort((a, b) => start[b] * uval(b) - start[a] * uval(a));
        if (!ids.length) return;
        const h = el('div', 'tblh'); const d = el('span', 'dot'); d.style.background = color; h.append(d, title); right.append(h);
        const t = el('table'); const tr = el('tr'); ['Unité', 'Avant', 'Perdus', 'Min – max', 'Restent'].forEach((x) => tr.append(el('th', '', x))); t.append(tr);
        ids.forEach((id) => {
          const row = el('tr'); const c = el('td'); const u = el('span', 'u'); u.append(icon(id, 18), name(id)); c.append(u);
          const l = lost[id] || 0;
          row.append(c, el('td', '', fmt(start[id])), el('td', l >= 0.5 ? 'l' : 'm', l >= 0.5 ? fmt(l) : '0'), el('td', 'm', fmt(min[id] || 0) + ' – ' + fmt(max[id] || 0)), el('td', '', fmt(start[id] - l)));
          t.append(row);
        });
        right.append(t);
      };
      table('Attaquant', '#f5b544', r.startA, r.lossA, r.minA, r.maxA);
      table('Défenseur', '#6fb6ff', r.startD, r.lossD, r.minD, r.maxD);
      const nt = el('div', 'notes');
      const note = (html) => { const n = el('div', 'note'); n.append(...html); nt.append(n); };
      note(['Chance de lune ', el('b', '', r.moon + ' %')]);
      const need = r.loot.available ? Math.ceil(r.loot.available / Math.max(1, C().cargo({ 203: 1 }, s.hyper))) : 0;
      note(['Pour tout piller : ', el('b', '', fmt(need) + ' grands transporteurs')]);
      right.append(nt);
      right.append(el('p', 'small', 'Défenses reconstruites à ' + s.rebuild + ' % · débris ' + s.debrisPct + ' % des vaisseaux' + (s.defDebris ? ', ' + s.defDebris + ' % des défenses' : '') + ' · ' + r.runs + ' combats simulés.'));
    }
    body.append(left, right);
    const ft = el('footer');
    const sum = el('span', 'sum'); ft.append(sum);
    progBar = el('div', 'bar'); progBar.append(el('i')); progBar.style.visibility = 'hidden'; ft.append(progBar);
    ft.append(el('span', 'sp'));
    const swap = el('button', 'btn', '⇄ Inverser'); swap.title = 'Échanger attaquant et défenseur'; swap.addEventListener('click', () => { const a = s.att; s.att = s.def; s.def = a; s.result = null; render(); });
    const site = el('button', 'btn site-btn', 'Ouvrir sur le site'); site.title = 'Le simulateur de combat de radargalactique.com, avec ces flottes';
    site.addEventListener('click', () => {
      const enc = (o) => Object.keys(o).filter((id) => o[id] > 0).map((id) => id + ':' + o[id]).join(',');
      const q = new URLSearchParams({ a: enc(s.att.units), d: enc(s.def.units), r: [s.res.metal, s.res.crystal, s.res.deuterium].join(','), ta: [s.att.tech.w / 10, s.att.tech.s / 10, s.att.tech.a / 10].join(','), td: [s.def.tech.w / 10, s.def.tech.s / 10, s.def.tech.a / 10].join(','), to: s.info.coords, lp: s.loot });
      window.open((s.info.site || 'https://radargalactique.com') + '/outils/simulateur#' + q.toString(), '_blank', 'noopener');
    });
    const cls = el('button', 'btn cls-btn', 'Fermer'); cls.addEventListener('click', close);
    goBtn = el('button', 'go', '▶ Simuler (' + s.runs + '×)');
    goBtn.addEventListener('click', run);
    ft.append(swap, site, cls, goBtn);
    win.append(hd, body, ft);
    [...shadow.childNodes].forEach((n) => { if (n.tagName !== 'STYLE') n.remove(); });
    shadow.append(ov);
    function foot() { sum.textContent = fmt(cnt(s.att.units)) + ' contre ' + fmt(cnt(s.def.units)) + ' · ' + short(val(s.att.units)) + ' vs ' + short(val(s.def.units)); }
    foot();
  }

  /** Simule par paquets de 10 combats, pour montrer l'avancement sans figer la page */
  function run() {
    const s = state;
    if (!cnt(s.att.units)) { s.tab = 'att'; render(); return; }
    api.storage.local.get('combatSimFleet', (o) => { const all = (o && o.combatSimFleet) || {}; all[host] = s.att.units; api.storage.local.set({ combatSimFleet: all }); });
    const tp = (t) => ({ weapons: t.w / 10, shield: t.s / 10, armor: t.a / 10 });
    const total = s.runs; let done = 0;
    const acc = { wins: { attacker: 0, defender: 0, draw: 0 }, rounds: 0, lossA: {}, lossD: {}, minA: {}, maxA: {}, minD: {}, maxD: {}, debris: 0, costA: [], costD: [] };
    const merge = (o, src, n) => { for (const id in src) o[id] = (o[id] || 0) + src[id] * n; };
    const mm = (min, max, smin, smax) => { for (const id in smin) { min[id] = min[id] == null ? smin[id] : Math.min(min[id], smin[id]); max[id] = max[id] == null ? smax[id] : Math.max(max[id], smax[id]); } };
    if (goBtn) goBtn.disabled = true; if (progBar) progBar.style.visibility = 'visible';
    let seed = (Date.now() & 0x7fffffff) || 7;
    const step = () => {
      const n = Math.min(10, total - done);
      const r = C().simulate({ attacker: { units: s.att.units, tech: tp(s.att.tech) }, defender: { units: cnt(s.def.units) ? s.def.units : {}, tech: tp(s.def.tech) }, runs: n, seed: seed += 7919,
        debrisFactor: s.debrisPct / 100, debrisFactorDef: s.defDebris / 100, defRebuild: s.rebuild / 100 });
      for (const k in acc.wins) acc.wins[k] += r.wins[k];
      acc.rounds += r.rounds * n; merge(acc.lossA, r.lossA, n); merge(acc.lossD, r.lossD, n);
      mm(acc.minA, acc.maxA, r.minA, r.maxA); mm(acc.minD, acc.maxD, r.minD, r.maxD);
      acc.debris += (r.debris.metal + r.debris.crystal) * n;
      acc.costA.push(r.costRangeA.min, r.costRangeA.max); acc.costD.push(r.costRangeD.min, r.costRangeD.max);
      done += n;
      if (progBar) progBar.firstChild.style.width = Math.round(100 * done / total) + '%';
      if (done < total) { setTimeout(step, 0); return; }
      const avg = (o) => { const x = {}; for (const k in o) x[k] = o[k] / total; return x; };
      const lossA = avg(acc.lossA), lossD = avg(acc.lossD);
      const cost = (l) => { let c = 0; for (const id in l) c += l[id] * uval(id); return c; };
      // Butin : fret des vaisseaux qui reviennent, en moyenne
      const back = {}; for (const id in s.att.units) back[id] = Math.max(0, s.att.units[id] - (lossA[id] || 0));
      const win = acc.wins.attacker / total;
      const lootFull = C().plunder(s.res, C().cargo(back, s.hyper), s.loot / 100);
      const debris = acc.debris / total;
      s.result = { runs: total, winPct: { attacker: Math.round(100 * acc.wins.attacker / total), defender: Math.round(100 * acc.wins.defender / total), draw: Math.round(100 * acc.wins.draw / total) },
        rounds: acc.rounds / total, lossA, lossD, minA: acc.minA, maxA: acc.maxA, minD: acc.minD, maxD: acc.maxD,
        startA: Object.assign({}, s.att.units), startD: Object.assign({}, s.def.units),
        costA: cost(lossA), costD: cost(lossD), rangeA: { min: Math.min(...acc.costA), max: Math.max(...acc.costA) }, rangeD: { min: Math.min(...acc.costD), max: Math.max(...acc.costD) },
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
