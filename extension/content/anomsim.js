/*
 * Simulateur de mission d'anomalie dans le jeu (page Orion › Aperçu des missions).
 * Ouvert par le bouton « ⚔ N vagues » d'une mission acceptée : les vagues annoncées sont lues dans les exports API du
 * jeu (vaisseaux, défenses, technologies), ta flotte se saisit ou se reprend de la flotte déjà sur place, puis les
 * vagues cochées sont jouées à la suite, tes pertes restant d'une vague à l'autre, 20 à 100 fois.
 * Moteur : RadarCalc.simulate (le même que le simulateur du site, vérifié sur de vrais combats d'anomalie).
 * Tout se calcule dans la page ; rien n'est envoyé, rien n'est cliqué dans le jeu.
 */
(function () {
  'use strict';
  if (window.RadarAnomSim) return;
  // Dans l'extension : stockage de l'extension ; sur le site : stockage du navigateur (même fichier des deux côtés)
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
  const SHIPS = [204, 205, 206, 207, 215, 211, 213, 214, 218, 219, 202, 203, 209, 210];
  const ALIAS = {
    202: ['petit transporteur', 'small cargo', 'kleiner transporter'], 203: ['grand transporteur', 'large cargo', 'großer transporter'],
    204: ['chasseur léger', 'light fighter', 'leichter jäger'], 205: ['chasseur lourd', 'heavy fighter', 'schwerer jäger'], 206: ['croiseur', 'cruiser', 'kreuzer'],
    207: ['vaisseau de bataille', 'battleship', 'schlachtschiff'], 215: ['traqueur', 'battlecruiser', 'schlachtkreuzer'], 211: ['bombardier', 'bomber'],
    213: ['destructeur', 'destroyer', 'zerstörer'], 214: ['étoile de la mort', 'deathstar', 'todesstern'], 218: ['faucheur', 'reaper'], 219: ['éclaireur', 'pathfinder', 'pionier'],
    209: ['recycleur', 'recycler'], 210: ['sonde d\'espionnage', 'espionage probe', 'spionagesonde'],
  };
  const idOf = (name) => { const n = String(name || '').toLowerCase().trim(); for (const id in ALIAS) if (ALIAS[id].some((a) => n === a || n.startsWith(a))) return +id; return 0; };
  const uval = (id) => { const u = C().UNITS[id]; return u ? u[1] + u[2] + u[3] : 0; };
  const val = (units) => { let v = 0; for (const id in units) v += uval(id) * units[id]; return v; };
  const name = (id) => (C().UNITS[id] ? C().UNITS[id][0] : '#' + id);

  let root = null, shadow = null, state = null;

  // Icônes des vaisseaux et défenses : celles du jeu (élément technology-icon), recopiées dans la fenêtre
  const ICON = { 202: 'transportersmall', 203: 'transporterlarge', 204: 'fighterlight', 205: 'fighterheavy', 206: 'cruiser', 207: 'battleship', 215: 'interceptor',
    211: 'bomber', 213: 'destroyer', 214: 'deathstar', 218: 'reaper', 219: 'explorer', 209: 'recycler', 210: 'espionageprobe', 208: 'colonyship',
    401: 'rocketlauncher', 402: 'lasercannonlight', 403: 'lasercannonheavy', 404: 'gausscannon', 405: 'ioncannon', 406: 'plasmacannon', 407: 'shielddomesmall', 408: 'shielddomelarge' };
  const iconCache = {};
  function icon(id, size) {
    const k = id + '@' + size;
    if (!(k in iconCache)) {
      iconCache[k] = null;
      if (ICON[id]) {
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
    else if (window.RadarShipIcons && window.RadarShipIcons.has(id)) { sp.style.backgroundImage = window.RadarShipIcons.url(id, size); sp.style.backgroundSize = '92% 92%, 100% 100%'; sp.style.backgroundPosition = 'center'; sp.style.backgroundRepeat = 'no-repeat'; sp.classList.add('own'); }
    else sp.classList.add('none');
    return sp;
  }

  /** Flotte déjà sur place (lignes « Flottes » de la mission qui ne sont pas des vagues) */
  function stationed(m) {
    const out = {};
    m.querySelectorAll('.missionFleetEvents .fleetEventRow.own:not(.returning), .missionFleetEvents .fleetEventRow:not(.npc):not(.own):not(.returning):not(.flying):not(.holding)').forEach((r) => {
      r.querySelectorAll('.fleetTooltipRow').forEach((t) => {
        const id = idOf((t.querySelector('.fleetTooltipName') || {}).textContent);
        const n = +String((t.querySelector('.fleetTooltipCount') || {}).textContent || '').replace(/\D/g, '') || 0;
        if (id && n) out[id] = (out[id] || 0) + n;
      });
    });
    return out;
  }
  /** Vagues : exports API + heure d'arrivée lue sur la même ligne */
  function waves(m) {
    const out = [];
    m.querySelectorAll('.waveApiButton').forEach((b, i) => {
      const raw = b.getAttribute('data-tooltip-title') || b.getAttribute('title') || '';
      const mm = /value=(['"])([\s\S]*?)\1/.exec(raw);
      if (!mm) return;
      let o; try { o = JSON.parse(mm[2].replace(/&quot;/g, '"').replace(/&amp;/g, '&')); } catch (e) { return; }
      if (!o || !o.ships) return;
      const row = b.closest('.missionDetailsRow');
      const cells = row ? [...row.querySelectorAll('.cell')].map((c) => c.textContent.trim()) : [];
      const units = {};
      let bw = 0, bs = 0, ba = 0, tv = 0;
      const add = (list) => { if (!list) return; const ent = Array.isArray(list) ? list.map((x) => [x.id || x.type, x]) : Object.entries(list);
        for (const [id, x] of ent) { const n = +(x && typeof x === 'object' ? x.amount : x) || 0; if (!n || !C().UNITS[id]) continue; units[id] = (units[id] || 0) + n; const v = n * uval(id); if (x && typeof x === 'object') { bw += (+x.weapon || 0) * v; bs += (+x.shield || 0) * v; ba += (+x.armor || 0) * v; } tv += v; } };
      add(o.ships); add(o.defenses);
      const r = o.researches || {};
      const label = (cells.find((c) => /wave|vague|welle/i.test(c)) || ('Vague ' + (i + 1))).replace(/^wave/i, 'Vague');
      out.push({ label, eta: cells[0] || '', clock: cells[1] || '', units, on: true,
        tech: { weapons: (+r[109] || 0) + (tv ? bw / tv / 10 : 0), shield: (+r[110] || 0) + (tv ? bs / tv / 10 : 0), armor: (+r[111] || 0) + (tv ? ba / tv / 10 : 0) } });
    });
    return out;
  }

  const CSS = `
  :host { all: initial; } *, *::before, *::after { box-sizing: border-box; }
  .tips { margin-bottom: 10px; padding: 10px 12px; border-radius: 10px; border: 1px solid rgba(245,181,68,.35); background: linear-gradient(180deg, rgba(245,181,68,.1), rgba(245,181,68,.03)); } .tips-h { display: flex; align-items: center; justify-content: space-between; gap: 8px; color: #ffd58a; } .tips ul { margin: 6px 0 0; padding-left: 18px; color: #c9d6e6; font-size: 12px; display: grid; gap: 3px; }
  .ov { position: fixed; inset: 0; z-index: 2147483000; background: rgba(4,8,14,.72); backdrop-filter: blur(3px); display: flex; align-items: center; justify-content: center; font: 13px/1.4 Inter, "Segoe UI", Roboto, Arial, sans-serif; color: #dfe7f2; }
  .win { width: min(1180px, 96vw); max-height: 92vh; display: grid; grid-template-rows: auto 1fr auto; background: linear-gradient(180deg, #121a28, #0b111b); border: 1px solid #2a3850; border-radius: 14px; box-shadow: 0 20px 60px rgba(0,0,0,.6), 0 0 0 1px rgba(245,181,68,.08) inset; overflow: hidden; }
  header { display: flex; align-items: center; gap: 10px; padding: 12px 16px; border-bottom: 1px solid #1f2b3e; background: linear-gradient(90deg, rgba(245,181,68,.08), transparent 60%); flex-wrap: wrap; }
  header h2 { margin: 0; font: 700 16px/1.2 Inter, Arial, sans-serif; color: #fff; }
  .chip { display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 6px; font-size: 11px; font-weight: 700; border: 1px solid #33445e; background: #121c2b; color: #c8d4e4; }
  .chip.lvl { border-color: #4a5d7a; } .chip.gold { color: #f5b544; border-color: rgba(245,181,68,.5); background: rgba(245,181,68,.08); }
  .sp { flex: 1; }
  .seg { display: inline-flex; gap: 2px; padding: 2px; border-radius: 8px; background: #0b121c; border: 1px solid #25344a; }
  .seg button { border: 0; background: transparent; color: #9fb0c6; font: 700 12px Inter, Arial; padding: 5px 10px; border-radius: 6px; cursor: pointer; }
  .seg button.on { background: #f5b544; color: #1a1405; }
  .x { border: 0; background: transparent; color: #8fa3bc; font-size: 20px; cursor: pointer; padding: 0 4px; } .x:hover { color: #fff; }
  .body { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); gap: 14px; padding: 14px 16px; overflow: auto; }
  @media (max-width: 860px) { .body { grid-template-columns: 1fr; } }
  h3 { margin: 0 0 8px; font: 700 13px Inter, Arial; color: #c9d6e6; display: flex; align-items: center; gap: 8px; }
  .card { background: rgba(255,255,255,.025); border: 1px solid #1f2b3e; border-radius: 12px; padding: 12px; }
  .ships { display: grid; grid-template-columns: repeat(auto-fill, minmax(168px, 1fr)); gap: 8px; }
  .ship { display: grid; gap: 4px; padding: 8px 10px; border-radius: 10px; border: 1px solid #22324a; background: linear-gradient(180deg, #131d2c, #0e1622); }
  .ship.has { border-color: rgba(245,181,68,.6); box-shadow: 0 0 0 1px rgba(245,181,68,.15) inset; }
  .ic { display: inline-block; flex: none; border-radius: 6px; background-repeat: no-repeat; border: 1px solid #2a3a52; box-shadow: 0 2px 6px rgba(0,0,0,.4); }
  .ic.none { background: linear-gradient(135deg, #1b2a40, #0c1420); }
  .ship .top { display: flex; align-items: center; gap: 8px; min-width: 0; }
  .unit { display: inline-flex; align-items: center; gap: 5px; }
  .ship .nm { font-size: 11px; color: #9fb0c6; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .ship.has .nm { color: #ffd58a; }
  .ship .row { display: flex; gap: 4px; }
  .ship input { flex: 1 1 auto; width: 100%; min-width: 0; background: #080d15; border: 1px solid #243449; border-radius: 6px; color: #fff; font: 700 13px Inter, Arial; padding: 5px 7px; text-align: right; }
  .ship button { flex: none; } .ship button, .btn { border: 1px solid #2c3d57; background: #142033; color: #c8d4e4; border-radius: 6px; font: 700 11px Inter, Arial; padding: 4px 7px; cursor: pointer; }
  .ship button:hover, .btn:hover { background: #1b2a42; color: #fff; }
  .tech { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin-top: 10px; font-size: 12px; color: #9fb0c6; }
  .tech label { display: inline-flex; align-items: center; gap: 4px; } .tech input { width: 56px; background: #080d15; border: 1px solid #243449; border-radius: 6px; color: #fff; padding: 4px 6px; font: 700 12px Inter, Arial; text-align: right; }
  .st { display: flex; gap: 8px; align-items: center; margin-top: 10px; padding: 8px 10px; border: 1px dashed #2c3d57; border-radius: 10px; font-size: 12px; color: #9fb0c6; flex-wrap: wrap; }
  .kpis { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 6px; margin-bottom: 10px; }
  @media (max-width: 980px) { .kpis { grid-template-columns: repeat(3, 1fr); } }
  .kpi { padding: 8px; border-radius: 10px; background: #0d1522; border: 1px solid #1f2b3e; text-align: center; }
  .kpi .l { font-size: 10px; text-transform: uppercase; letter-spacing: .04em; color: #8296ae; } .kpi .v { font: 800 15px Inter, Arial; color: #fff; margin-top: 2px; white-space: nowrap; }
  .kpis.econ { grid-template-columns: repeat(3, minmax(0, 1fr)); } .kpi .sub { font-size: 10px; color: #7b8fa8; margin-top: 1px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .kpi .v.good { color: #7ee6a6; } .kpi .v.bad { color: #ff9c8f; } .kpi .v.gold { color: #f5b544; }
  .wv { border: 1px solid #1f2b3e; border-radius: 10px; margin-bottom: 6px; background: #0d1522; overflow: hidden; }
  .wv > .hd { display: flex; align-items: center; gap: 8px; padding: 7px 10px; cursor: pointer; }
  .wv > .hd input { accent-color: #f5b544; width: 15px; height: 15px; }
  .wv .t { font-weight: 700; color: #fff; white-space: nowrap; } .wv .eta { color: #8fa3bc; font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; } .wv .res { flex: none; margin-left: auto; font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 6px; background: #142033; color: #9fb0c6; }
  .wv .res.rok { color: #7ee6a6; background: rgba(126,230,166,.1); } .wv .res.rko { color: #ff9c8f; background: rgba(255,156,143,.1); }
  .wv .dt { display: none; padding: 0 10px 10px; } .wv.open .dt { display: block; }
  .units { display: flex; flex-wrap: wrap; gap: 5px; } .unit { padding: 3px 7px; border-radius: 6px; background: #121c2b; border: 1px solid #22324a; font-size: 11px; } .unit b { color: #fff; }
  .small { font-size: 11px; color: #8296ae; }
  svg.ch { width: 100%; height: 130px; display: block; }
  footer { display: flex; align-items: center; gap: 10px; padding: 10px 16px; border-top: 1px solid #1f2b3e; background: #0a1019; flex-wrap: wrap; }
  footer .sum { font: 600 12px ui-monospace, Menlo, monospace; color: #9fb0c6; }
  .go { border: 0; background: linear-gradient(180deg, #ffc65c, #f0a62f); color: #1a1405; font: 800 13px Inter, Arial; padding: 9px 18px; border-radius: 8px; cursor: pointer; box-shadow: 0 4px 14px rgba(245,181,68,.25); }
  .go:disabled { opacity: .6; cursor: progress; }
  .bar { height: 4px; border-radius: 2px; background: #1a2638; overflow: hidden; width: 160px; } .bar i { display: block; height: 100%; width: 0; background: #f5b544; transition: width .15s; }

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

  /** Récompenses de la mission (« Récompenses possibles » et déjà reçues), en MSU ; ressources et vaisseaux */
  function rewardsOf(box) {
    const o = { metal: 0, crystal: 0, deuterium: 0, ships: {}, msu: 0 };
    if (!box) return o;
    box.querySelectorAll('.rewardLine').forEach((l) => {
      const n = +String((l.querySelector('.rewardAmount') || {}).textContent || '').replace(/[^\d]/g, '') || 0;
      if (!n) return;
      const ic = l.querySelector('resource-icon');
      const k = ic && ['metal', 'crystal', 'deuterium'].find((x) => ic.classList.contains(x));
      if (k) o[k] += n; else { const id = idOf((l.querySelector('.rewardName') || {}).textContent); if (id) o.ships[id] = (o.ships[id] || 0) + n; }
    });
    o.msu = o.metal + 1.5 * o.crystal + 3 * o.deuterium + val(o.ships);
    return o;
  }
  function open(m, info) {
    const W = waves(m);
    if (!W.length) return;
    info = Object.assign({}, info);
    info.possible = rewardsOf(m.querySelector('.possibleRewardsList'));
    info.received = rewardsOf(m.querySelector('.rewardsCell'));
    const org = [...m.querySelectorAll('.missionFleetEvents .fleetEventRow:not(.npc) .feOrigin')].map((x) => (/(\d+:\d+:\d+)/.exec(x.textContent) || [])[1]).find(Boolean);
    const route = /\b(\d{1,2}:\d{1,3}:\d{1,2})\b/.exec((m.querySelector('.missionRoute') || {}).textContent || '');
    info.origin = (route && route[1]) || org || (document.querySelector('meta[name="ogame-planet-coordinates"]') || {}).content || '';
    openData(W, stationed(m), info);
  }
  /**
   * Ouvre le simulateur avec des vagues déjà lues : [{label, eta, clock, units, tech}] (technologies en niveaux).
   * opts.inline : élément où l'afficher dans la page (site), au lieu d'une fenêtre par-dessus le jeu.
   */
  let inlineMode = false;
  function openData(W, st0, info, opts) {
    if (!C()) { alert('Moteur de simulation indisponible : recharge la page.'); return; }
    close();
    if (!W || !W.length) return;
    W.forEach((w) => { if (w.on == null) w.on = true; });
    inlineMode = !!(opts && opts.inline);
    state = { m: null, info: info || {}, waves: W, runs: 50, fleet: {}, tech: { w: 0, s: 0, a: 0 }, st: st0 || {}, result: null };
    root = document.createElement('div'); root.id = 'radar-anomsim';
    shadow = root.attachShadow({ mode: 'open' });
    const st = document.createElement('style'); st.textContent = CSS + (inlineMode ? INLINE_CSS : ''); shadow.appendChild(st);
    if (inlineMode) { opts.inline.textContent = ''; opts.inline.appendChild(root); } else document.documentElement.appendChild(root);
    api.storage.local.get(['myAccount', 'anomSimFleet', 'empire'], (s) => {
      const t = (((s && s.myAccount) || {})[host] || {}).tech || {};
      state.drives = { combustion: +t.combustion || 0, impulse: +t.impulse || 0, hyperspace: +t.hyperspace || 0 };
      // Vaisseaux à quai sur la planète (ou la lune) de départ de la mission, relevés sur la page Empire
      const emp = ((s && s.empire) || {})[host] || {};
      const o = state.info.origin || '';
      const lvA = (emp.levels || {})[o] || {}, lvL = (emp.levels || {})[o + 'L'] || {};
      const pick = (lv) => { const u = {}; for (const id in lv) if (+id >= 202 && +id <= 219 && +id !== 212 && +id !== 217 && +lv[id] > 0) u[id] = +lv[id]; return u; };
      state.home = Object.keys(pick(lvL)).length ? { units: pick(lvL), label: 'Lune ' + o } : Object.keys(pick(lvA)).length ? { units: pick(lvA), label: o } : null;
      state.tech = opts && opts.tech ? Object.assign({}, opts.tech) : { w: (t.weapons || 0) * 10, s: (t.shield || 0) * 10, a: (t.armor || 0) * 10 };
      // Flotte vide par défaut : la flotte sur place, la dernière simulée ou celle de la planète de départ se chargent d'un clic
      state.last = ((s && s.anomSimFleet) || {})[host] || null;
      state.fleet = opts && opts.fleet && Object.keys(opts.fleet).length ? Object.assign({}, opts.fleet) : {};
      render();
    });
    if (!inlineMode) document.addEventListener('keydown', onKey);
  }
  function onKey(e) { if (e.key === 'Escape') close(); }
  // Sur le site : la fenêtre devient un bloc de la page (pas de fond assombri, pas de bouton Fermer)
  const INLINE_CSS = `.ov { position: static; inset: auto; background: none; backdrop-filter: none; display: block; z-index: auto; } .win { width: 100%; max-height: none; height: auto; } .x, .cls-btn, .site-btn, .st { display: none; } .ic.none { display: none; }`;
  function close() { if (root) root.remove(); root = null; shadow = null; document.removeEventListener('keydown', onKey); }

  function render() {
    const s = state;
    const ov = el('div', 'ov'); ov.addEventListener('click', (e) => { if (!inlineMode && e.target === ov) close(); });
    const win = el('div', 'win'); ov.appendChild(win);
    // En-tête
    const hd = el('header');
    hd.append(el('h2', '', s.info.title || 'Mission d\'anomalie'));
    if (s.info.level) hd.append(el('span', 'chip lvl', 'Niv. ' + s.info.level));
    if (s.info.stars) hd.append(el('span', 'chip gold', '★'.repeat(s.info.stars)));
    if (s.info.pvp) hd.append(el('span', 'chip', s.info.pvp));
    if (s.info.coords) hd.append(el('span', 'chip', s.info.coords));
    hd.append(el('span', 'sp'));
    hd.append(el('span', 'small', 'Simulations'));
    const seg = el('div', 'seg');
    [20, 50, 100].forEach((n) => { const b = el('button', s.runs === n ? 'on' : '', n + '×'); b.addEventListener('click', () => { s.runs = n; render(); }); seg.append(b); });
    hd.append(seg);
    const x = el('button', 'x', '×'); x.title = 'Fermer (Échap)'; x.addEventListener('click', close); hd.append(x);
    hd.querySelectorAll('.chip').forEach((c) => { if (!c.textContent.trim()) c.remove(); });
    // Corps
    const body = el('div', 'body');
    const left = el('div', 'card');
    { const tb = tipsBox('anom', ["Les vagues annoncées viennent de la mission ; coche celles à simuler.", "Remplis ta flotte à la main ou d'un clic : flotte sur place, à quai, ou dernière simulée.", "Les vagues se jouent à la suite : tes pertes restent d'une vague à l'autre, comme dans le jeu."], render); if (tb) left.append(tb); }
    left.append(el('h3', '', 'Ta flotte'));
    const grid = el('div', 'ships');
    SHIPS.forEach((id) => {
      const c = el('div', 'ship' + (s.fleet[id] ? ' has' : ''));
      const top = el('div', 'top'); top.append(icon(id, 34), el('span', 'nm', name(id))); c.append(top);
      const r = el('div', 'row');
      const i = dotted(el('input')); i.value = grp(s.fleet[id]); i.placeholder = '0';
      i.addEventListener('input', () => { const n = num(i.value); if (n) s.fleet[id] = n; else delete s.fleet[id]; c.classList.toggle('has', !!n); foot(); });
      const p = el('button', '', '+1k'); p.title = 'Ajouter 1.000'; p.addEventListener('click', () => { s.fleet[id] = (s.fleet[id] || 0) + 1000; i.value = grp(s.fleet[id]); c.classList.add('has'); foot(); });
      const z = el('button', '', '0'); z.title = 'Vider'; z.addEventListener('click', () => { delete s.fleet[id]; i.value = ''; c.classList.remove('has'); foot(); });
      r.append(i, p, z); c.append(r); grid.append(c);
    });
    left.append(grid);
    const tech = el('div', 'tech'); tech.append(el('span', '', 'Technologies de combat (%)'));
    [['w', 'Armes'], ['s', 'Bouclier'], ['a', 'Coque']].forEach(([k, l]) => { const lb = el('label', '', l + ' '); const i = el('input'); i.type = 'number'; i.step = '10'; i.value = s.tech[k]; i.addEventListener('input', () => { s.tech[k] = +i.value || 0; }); lb.append(i); tech.append(lb); });
    left.append(tech);
    const stv = val(s.st);
    const stb = el('div', 'st');
    stb.append(el('span', '', stv ? 'Flotte déjà sur place : ' + short(stv) + ' (' + fmt(Object.values(s.st).reduce((a, b) => a + b, 0)) + ' vaisseaux)' : 'Aucune flotte sur place relevée'));
    const la = el('button', 'btn', 'Charger la flotte sur place'); la.disabled = !stv; la.addEventListener('click', () => { s.fleet = Object.assign({}, s.st); render(); });
    if (s.home) { const hb = el('button', 'btn', 'Flotte à quai ' + s.home.label); hb.title = 'Vaisseaux de la planète de départ (page Empire du jeu)'; hb.addEventListener('click', () => { s.fleet = Object.assign({}, s.home.units); render(); }); stb.append(hb); }
    if (s.last && Object.keys(s.last).length) { const lb = el('button', 'btn', 'Dernière flotte simulée'); lb.addEventListener('click', () => { s.fleet = Object.assign({}, s.last); render(); }); stb.append(lb); }
    const cl = el('button', 'btn', 'Tout vider'); cl.addEventListener('click', () => { s.fleet = {}; render(); });
    stb.append(el('span', 'sp'), la, cl); left.append(stb);
    // Droite : résultats et vagues
    const right = el('div', 'card');
    const r = s.result;
    const kp = el('div', 'kpis');
    const kpi = (l, v, cls) => { const d = el('div', 'kpi'); d.append(el('div', 'l', l), el('div', 'v' + (cls ? ' ' + cls : ''), v)); kp.append(d); };
    const sel = s.waves.filter((w) => w.on);
    kpi('Vagues gagnées', r ? r.cleared.toFixed(1).replace('.0', '') + ' / ' + r.n : '— / ' + sel.length, r ? (r.cleared >= r.n - 0.01 ? 'good' : 'bad') : '');
    kpi('Pertes', r ? short(r.loss) : '—', r ? (r.loss > 0 ? 'bad' : 'good') : '');
    kpi('Survie flotte', r ? (100 - r.lossPct).toFixed(2).replace('.', ',') + ' %' : '—', r ? (r.lossPct < 0.5 ? 'good' : r.lossPct < 5 ? 'gold' : 'bad') : '');
    kpi('Sans perte', r ? r.zero + ' %' : '—', r ? (r.zero >= 80 ? 'good' : '') : '');
    kpi('Valeur ennemie', short(sel.reduce((t, w) => t + val(w.units), 0)), 'gold');
    kpi('Débris', r ? short(r.debris) : '—');
    right.append(kp);
    // Économie de la mission (dans le jeu) : récompenses annoncées, deutérium du trajet, gain net
    const pos = s.info.possible;
    if (pos && pos.msu > 0) {
      const ek = el('div', 'kpis econ');
      const ekpi = (l, v, cls, sub) => { const d = el('div', 'kpi'); d.append(el('div', 'l', l), el('div', 'v' + (cls ? ' ' + cls : ''), v)); if (sub) d.append(el('div', 'sub', sub)); ek.append(d); };
      const deut = fuelCost(s);
      const rec = s.info.received && s.info.received.msu || 0;
      ekpi('Récompenses', short(pos.msu), 'gold', rec ? short(rec) + ' déjà reçus' : 'annoncées (MSU)');
      ekpi('Deutérium', deut ? short(deut) : '—', '', deut ? 'aller-retour depuis ' + s.info.origin : 'départ inconnu');
      const net = pos.msu - (r ? r.loss : 0) - 3 * deut;
      ekpi('Gain net', (net >= 0 ? '+' : '−') + short(Math.abs(net)), net >= 0 ? 'good' : 'bad', r ? 'récompenses − pertes − deutérium' : 'lance la simulation pour les pertes');
      right.append(ek);
    }
    // Graphique des pertes par vague
    if (r) right.append(chart({ waves: r.waves.filter((w, i) => s.waves[i].on) }));
    right.append(el('h3', '', 'Vagues ennemies (' + sel.length + '/' + s.waves.length + ')'));
    const sw = el('div', 'small'); sw.style.margin = '-4px 0 8px';
    const all = el('button', 'btn', 'Toutes'); all.addEventListener('click', () => { s.waves.forEach((w) => { w.on = true; }); s.result = null; render(); });
    const none = el('button', 'btn', 'Aucune'); none.addEventListener('click', () => { s.waves.forEach((w) => { w.on = false; }); s.result = null; render(); });
    sw.append('Clique une vague pour voir sa composition · ', all, ' ', none); right.append(sw);
    s.waves.forEach((w, i) => {
      const box = el('div', 'wv');
      const h = el('div', 'hd');
      const cb = el('input'); cb.type = 'checkbox'; cb.checked = w.on; cb.addEventListener('click', (e) => e.stopPropagation()); cb.addEventListener('change', () => { w.on = cb.checked; s.result = null; render(); });
      h.append(cb, el('span', 't', w.label), el('span', 'eta', [w.eta, w.clock].filter(Boolean).join(' · ')));
      const wr = r && r.waves[i];
      h.append(el('span', 'res' + (wr ? (wr.loss > 0 ? ' rko' : ' rok') : ''), wr ? (wr.loss > 0 ? '−' + short(wr.loss) : 'Sans perte') : short(val(w.units))));
      h.addEventListener('click', () => box.classList.toggle('open'));
      const dt = el('div', 'dt');
      const un = el('div', 'units');
      Object.entries(w.units).sort((a, b) => b[1] * uval(b[0]) - a[1] * uval(a[0])).forEach(([id, n]) => { const u = el('span', 'unit'); u.title = name(id); const b = el('b', '', fmt(n)); u.append(icon(id, 20), b, ' ' + name(id)); un.append(u); });
      dt.append(un, el('div', 'small', 'Technologies ennemies : armes ' + Math.round(w.tech.weapons * 10) + ' % · bouclier ' + Math.round(w.tech.shield * 10) + ' % · coque ' + Math.round(w.tech.armor * 10) + ' %'
        + (wr && Object.keys(wr.lost).length ? ' · tu perds en moyenne ' + Object.entries(wr.lost).filter(([, v]) => v >= 0.5).map(([id, v]) => fmt(v) + ' ' + name(id)).join(', ') : '')));
      box.append(h, dt); right.append(box);
    });
    body.append(left, right);
    // Pied
    const ft = el('footer');
    const sum = el('span', 'sum'); ft.append(sum);
    const prog = el('div', 'bar'); prog.append(el('i')); prog.style.visibility = 'hidden'; ft.append(prog);
    ft.append(el('span', 'sp'));
    const site = el('button', 'btn site-btn', 'Ouvrir sur le site'); site.title = 'Le simulateur d\'anomalie de radargalactique.com, avec ces vagues';
    site.addEventListener('click', () => { const list = s.waves.filter((w) => w.on).map((w) => ({ researches: { 109: w.tech.weapons, 110: w.tech.shield, 111: w.tech.armor }, ships: Object.fromEntries(Object.entries(w.units).map(([id, n]) => [id, { amount: n }])) })); window.open((s.info.site || 'https://radargalactique.com') + '/outils/anomalie#vagues=' + encodeURIComponent(JSON.stringify(list)), '_blank', 'noopener'); });
    const cls = el('button', 'btn cls-btn', 'Fermer'); cls.addEventListener('click', close);
    const go = el('button', 'go', '▶ Simuler ' + sel.length + ' vague' + (sel.length > 1 ? 's' : '') + ' (' + s.runs + '×)'); go.disabled = !sel.length;
    go.addEventListener('click', () => run(go, prog));
    ft.append(site, cls, go);
    win.append(hd, body, ft);
    [...shadow.childNodes].forEach((n) => { if (n.tagName !== 'STYLE') n.remove(); });
    shadow.append(ov);
    function foot() { const n = Object.values(s.fleet).reduce((a, b) => a + b, 0); sum.textContent = fmt(n) + ' vaisseaux · ' + short(val(s.fleet)) + ' (valeur)'; }
    foot();
  }

  /** Deutérium du trajet (aller et retour, 100 %, vitesse de guerre de l'univers) depuis la planète de départ */
  function fuelCost(s) {
    const a = C().parseCoords(s.info.origin), b = C().parseCoords(s.info.coords);
    if (!a || !b || !Object.keys(s.fleet).length) return 0;
    const meta = (n) => (document.querySelector('meta[name="' + n + '"]') || {}).content;
    const dist = C().distance(a, b, { donutGalaxy: meta('ogame-donut-galaxy') !== '0', donutSystem: meta('ogame-donut-system') !== '0' });
    const fs = +meta('ogame-universe-speed-fleet-war') || 1;
    const sp = C().slowest(s.fleet, s.drives || {});
    if (!sp) return 0;
    const dur = C().duration(dist, sp, 100, fs);
    return 2 * C().fuel(s.fleet, s.drives || {}, dist, dur, fs);
  }

  function chart(r) {
    const W = 520, H = 130, pad = 22, n = r.waves.length;
    const max = Math.max(1, ...r.waves.map((w) => w.loss));
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('class', 'ch'); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Pertes moyennes par vague');
    const bw = Math.min(46, (W - pad * 2) / Math.max(1, n) - 8);
    r.waves.forEach((w, i) => {
      const x = pad + i * ((W - pad * 2) / Math.max(1, n)) + 4, h = w.loss > 0 ? Math.max(3, (H - 40) * w.loss / max) : 2, y = H - 20 - h;
      const rect = document.createElementNS(ns, 'rect'); rect.setAttribute('x', x); rect.setAttribute('y', y); rect.setAttribute('width', bw); rect.setAttribute('height', h); rect.setAttribute('rx', 3);
      rect.setAttribute('fill', w.loss > 0 ? '#ff9c8f' : '#7ee6a6');
      const t = document.createElementNS(ns, 'title'); t.textContent = w.label + ' : ' + (w.loss > 0 ? short(w.loss) + ' de pertes' : 'sans perte'); rect.appendChild(t);
      const lb = document.createElementNS(ns, 'text'); lb.setAttribute('x', x + bw / 2); lb.setAttribute('y', H - 6); lb.setAttribute('text-anchor', 'middle'); lb.setAttribute('fill', '#8296ae'); lb.setAttribute('font-size', '10'); lb.textContent = 'V' + (i + 1);
      const vl = document.createElementNS(ns, 'text'); vl.setAttribute('x', x + bw / 2); vl.setAttribute('y', y - 4); vl.setAttribute('text-anchor', 'middle'); vl.setAttribute('fill', '#c9d6e6'); vl.setAttribute('font-size', '10'); vl.textContent = w.loss > 0 ? short(w.loss) : '0';
      svg.append(rect, lb, vl);
    });
    return svg;
  }

  /** Joue les vagues cochées, T fois ; découpé en petites étapes pour ne jamais figer la page */
  function run(btn, prog) {
    const s = state;
    const fleet0 = Object.assign({}, s.fleet);
    if (!Object.keys(fleet0).length) { alert('Saisis ta flotte, ou charge la flotte déjà sur place.'); return; }
    const sel = s.waves.map((w, i) => ({ w, i })).filter((x) => x.w.on);
    const myTech = { weapons: s.tech.w / 10, shield: s.tech.s / 10, armor: s.tech.a / 10 };
    api.storage.local.get('anomSimFleet', (o) => { const all = (o && o.anomSimFleet) || {}; all[host] = fleet0; api.storage.local.set({ anomSimFleet: all }); });
    const T = s.runs, v0 = val(fleet0);
    const acc = { loss: 0, cleared: 0, zero: 0, debris: 0, waves: s.waves.map((w) => ({ label: w.label, loss: 0, lost: {}, n: 0 })) };
    let t = 0, fleet = null, k = 0, lossT = 0, seed = (Date.now() & 0x7fffffff) || 7;
    const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) || 1; };
    btn.disabled = true; prog.style.visibility = 'visible';
    const total = T * sel.length; let done = 0;
    const step = () => {
      const t0 = performance.now();
      while (t < T && performance.now() - t0 < 30) {
        if (k === 0) { fleet = Object.assign({}, fleet0); lossT = 0; }
        const { w, i } = sel[k];
        if (val(fleet) > 0) {
          const r = C().simulate({ attacker: { units: w.units, tech: w.tech }, defender: { units: fleet, tech: myTech }, runs: 1, seed: rnd(), defRebuild: 0 });
          const after = {}; let lw = 0;
          for (const id in fleet) { const left = Math.round(r.survivorsD[id] || 0), lost = fleet[id] - left; if (left > 0) after[id] = left; if (lost > 0) { lw += lost * uval(id); acc.waves[i].lost[id] = (acc.waves[i].lost[id] || 0) + lost; } }
          acc.waves[i].loss += lw; lossT += lw; acc.debris += r.debris.metal + r.debris.crystal;
          if (!Object.keys(r.survivorsA || {}).some((id) => r.survivorsA[id] >= 0.5)) acc.cleared++;
          fleet = after;
        }
        done++; k++;
        if (k >= sel.length) { k = 0; t++; acc.loss += lossT; if (lossT === 0) acc.zero++; }
      }
      prog.firstChild.style.width = Math.round(100 * done / total) + '%';
      if (t < T) { setTimeout(step, 0); return; }
      const res = { n: sel.length, loss: acc.loss / T, cleared: acc.cleared / T, zero: Math.round(100 * acc.zero / T), debris: acc.debris / T,
        lossPct: v0 ? 100 * acc.loss / T / v0 : 0,
        waves: acc.waves.map((w) => ({ label: w.label, loss: w.loss / T, lost: Object.fromEntries(Object.entries(w.lost).map(([id, v]) => [id, v / T])) })) };
      s.result = res; render();
    };
    setTimeout(step, 0);
  }

  window.RadarAnomSim = { open, openData };
})();
