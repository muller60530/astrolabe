/*
 * Page d'envoi de flotte, sur le modèle d'AntiGame :
 *  - étape 1 : un panneau à la place de l'en-tête illustré (« Envoi de flottes I ») où l'on règle tout : coordonnées et type
 *    de cible, mission, ressources à charger, vitesse. Il affiche les flottes et expéditions en cours, les ressources,
 *    la capacité, la cargaison, la consommation et la durée, et les PT / GT nécessaires ;
 *  - étape 2 : ces réglages sont reportés dans le formulaire du jeu (coordonnées, type, mission, ressources, vitesse) ;
 *    les touches 1 à 0 choisissent la mission. Il ne reste qu'à cliquer sur « Envoyer la flotte » (jamais cliqué par Radar).
 * Les chiffres viennent des données que le jeu met dans la page (shipsData : fret et vitesse réels de chaque vaisseau,
 * bonus compris ; facteurs de vitesse de l'univers ; planètes du compte). Aucune requête n'est faite au jeu.
 */
(function () {
  'use strict';
  if (window.__radarFleet || !/[?&]component=fleetdispatch/i.test(location.search) || !window.RadarCalc) return;
  window.__radarFleet = true;
  const api = globalThis.browser || chrome;
  const C = window.RadarCalc;
  const host = location.host;
  let UI = {};
  const on = (k) => UI[k] !== false;

  // ------------------------------------------------------------ Données de la page (scripts du jeu)
  function pageVar(name) {
    for (const sc of document.scripts) {
      const t = sc.textContent; if (!t) continue;
      const m = new RegExp('(?:^|[\\s;{])' + name + '\\s*=\\s*').exec(t);
      if (!m) continue;
      let i = m.index + m[0].length;
      const c0 = t[i];
      if (c0 === '{' || c0 === '[') {
        let depth = 0, str = null, j = i;
        for (; j < t.length; j++) {
          const ch = t[j];
          if (str) { if (ch === '\\') j++; else if (ch === str) str = null; continue; }
          if (ch === '"' || ch === "'") str = ch;
          else if (ch === '{' || ch === '[') depth++;
          else if (ch === '}' || ch === ']') { depth--; if (!depth) break; }
        }
        try { return JSON.parse(t.slice(i, j + 1)); } catch (e) { return null; }
      }
      const v = /^([^;\n]+)/.exec(t.slice(i));
      if (!v) continue;
      const raw = v[1].trim();
      if (/^-?\d+(\.\d+)?$/.test(raw)) return +raw;
      if (raw === 'true' || raw === 'false') return raw === 'true';
      if (/^".*"$/.test(raw)) { try { return JSON.parse(raw); } catch (e) { return raw.slice(1, -1); } }
      return raw;
    }
    return null;
  }
  const G = {};
  function readPage() {
    G.ships = pageVar('shipsData') || {};
    G.planets = pageVar('planets') || [];
    G.current = pageVar('currentPlanet') || null;
    G.target = pageVar('targetPlanet') || null;
    G.fleets = [pageVar('fleetCount'), pageVar('maxFleetCount')];
    G.expes = [pageVar('expeditionCount'), pageVar('maxExpeditionCount')];
    G.speedPeace = +pageVar('SPEEDFAKTOR_FLEET_PEACEFUL') || 1;
    G.speedWar = +pageVar('SPEEDFAKTOR_FLEET_WAR') || G.speedPeace;
    G.speedHold = +pageVar('SPEEDFAKTOR_FLEET_HOLDING') || G.speedPeace;
    G.uni = { galaxies: +pageVar('MAX_GALAXY') || 9, systems: +pageVar('MAX_SYSTEM') || 499, donutGalaxy: pageVar('DONUT_GALAXY') !== 0, donutSystem: pageVar('DONUT_SYSTEM') !== 0 };
    G.deutFactor = +pageVar('FLEET_DEUTERIUM_SAVE_FACTOR') || 1;
    G.mission0 = +pageVar('mission') || 0;
  }

  // ------------------------------------------------------------ Lecture et écriture du formulaire du jeu
  const $ = (s) => document.querySelector(s);
  const visible = (e) => !!(e && e.getClientRects().length);
  const num = (t) => +String(t == null ? '' : t).replace(/[^\d]/g, '') || 0;
  const step2 = () => visible($('#fleet2')) && !visible($('#fleet1'));
  const resOn = (k) => { const e = document.getElementById('resources_' + k); return e ? (+e.getAttribute('data-raw') || num(e.textContent)) : 0; };
  function shipInputs() {
    const o = {};
    document.querySelectorAll('#technologies li.technology[data-technology]').forEach((li) => {
      const id = +li.getAttribute('data-technology'), inp = li.querySelector('input'), a = li.querySelector('.amount[data-value]');
      o[id] = { inp, avail: a ? +a.getAttribute('data-value') || 0 : 0, n: inp ? num(inp.value) : 0 };
    });
    return o;
  }
  function fire(inp) { ['input', 'keyup', 'change'].forEach((ev) => inp.dispatchEvent(new Event(ev, { bubbles: true }))); }
  function setVal(inp, v) { if (!inp) return; inp.value = String(v); fire(inp); }
  function setShip(id, n) { const s = shipInputs()[id]; if (!s || !s.inp || s.inp.disabled) return; setVal(s.inp, Math.min(n, s.avail)); }

  // ------------------------------------------------------------ Réglages préparés (gardés pour l'onglet et la planète)
  const MISSIONS = [[3, 'Transporter', '#d8b400'], [1, 'Attaquer', '#d8453a'], [4, 'Stationner', '#38a95a'], [8, 'Exploiter', '#3c8ed8'], [15, 'Expédition', '#8c5bd8'], [6, 'Espionner', '#7f8fa1'], [7, 'Coloniser', '#3fb5a8'], [5, 'Stat. allié', '#38a95a']];
  const WAR = new Set([1, 2, 6, 9]);
  const PKEY = () => 'radarFleet:' + host + ':' + (G.current ? [G.current.galaxy, G.current.system, G.current.position, G.current.type].join(':') : '');
  let P = null;
  function loadPlan() {
    try { P = JSON.parse(sessionStorage.getItem(PKEY()) || 'null'); } catch (e) { P = null; }
    const q = new URLSearchParams(location.search);
    if (!P || q.get('galaxy')) {
      const t = G.target || G.current || {};
      P = { g: +q.get('galaxy') || t.galaxy || 0, s: +q.get('system') || t.system || 0, p: +q.get('position') || t.position || 0, type: +q.get('type') || t.type || 1,
        mission: +q.get('mission') || G.mission0 || 0, res: { metal: 0, crystal: 0, deuterium: 0 }, speed: 100, missionByUser: !!+q.get('mission') };
    }
  }
  const save = () => { try { sessionStorage.setItem(PKEY(), JSON.stringify(P)); } catch (e) { /* */ } };

  // ------------------------------------------------------------ Calculs (formules du jeu, données du jeu)
  // Durée : vérifiée sur un vol réel (60 000 de distance, PT à 57 000, 100 %, facteur 4 → 47 min 21 s, comme le jeu).
  const flightTime = (dist, speed, pct, factor) => Math.round((10 + 3500 * (100 / Math.max(5, pct)) * Math.sqrt(10 * dist / Math.max(1, speed))) / Math.max(0.01, factor));
  function fleetCalc() {
    const S = shipInputs(), chosen = {};
    for (const id in S) if (S[id].n > 0) chosen[id] = S[id].n;
    let cap = 0, speed = Infinity;
    for (const id in chosen) { const d = G.ships[id]; if (!d) continue; cap += (d.baseCargoCapacity || 0) * chosen[id]; speed = Math.min(speed, d.speed || Infinity); }
    if (!isFinite(speed)) speed = 0;
    const from = G.current ? [G.current.galaxy, G.current.system, G.current.position] : null;
    const to = P.g && P.s && P.p ? [P.g, P.s, P.p] : null;
    const sameBody = from && to && from.join() === to.join() && (G.current.type || 1) === P.type;
    const dist = from && to && !sameBody ? C.distance(from, to, G.uni) : 0;
    const factor = P.mission === 5 ? G.speedHold : WAR.has(P.mission) ? G.speedWar : G.speedPeace;
    const dur = speed && dist ? flightTime(dist, speed, P.speed, factor) : 0;
    let fuel = 0;
    if (dur) {
      for (const id in chosen) {
        const d = G.ships[id]; if (!d || !d.speed) continue;
        const sv = 35000 / Math.max(1, dur * factor - 10) * Math.sqrt(dist * 10 / d.speed);
        fuel += (d.fuelConsumption || 0) * chosen[id] * dist / 35000 * Math.pow(sv / 10 + 1, 2);
      }
      fuel = Math.round(fuel * G.deutFactor);
    }
    const durFor = (id) => { const d = G.ships[id]; return d && dist ? flightTime(dist, d.speed, P.speed, factor) : 0; };
    return { S, chosen, cap, speed, dist, dur, fuel, factor, durFor };
  }
  const hms = (s) => { s = Math.max(0, Math.round(s)); const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (d ? d + 'j ' : '') + String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + String(x).padStart(2, '0'); };
  const fmt = (n) => Math.round(n || 0).toLocaleString('fr-FR');
  const parseAmt = (t) => { const m = String(t).trim().toLowerCase().replace(/\s/g, '').replace(',', '.').match(/^([\d.]+)([kmg]?)$/); if (!m) return 0; const raw = m[2] ? parseFloat(m[1]) : +m[1].replace(/\./g, ''); return Math.round(raw * (m[2] === 'g' ? 1e9 : m[2] === 'm' ? 1e6 : m[2] === 'k' ? 1e3 : 1)) || 0; };

  /** Coordonnées et type de cible reportés dans le formulaire du jeu dès l'étape 1 (le jeu vérifie la cible comme si on les tapait). */
  let lastSync = '';
  function syncTarget() {
    if (!(P.g && P.s && P.p)) return;
    const k = [P.g, P.s, P.p, P.type].join(':');
    if (k === lastSync) return;
    lastSync = k;
    const g = $('#galaxy'), s = $('#system'), p = $('#position');
    if (!g || !s || !p) return;
    if (+g.value !== P.g) setVal(g, P.g);
    if (+s.value !== P.s) setVal(s, P.s);
    if (+p.value !== P.p) setVal(p, P.p);
    const tb = $(P.type === 3 ? '#mbutton' : P.type === 2 ? '#dbutton' : '#pbutton');
    if (tb && !/selected/.test(tb.className)) tb.click();
  }
  // ------------------------------------------------------------ Étape 1 : le panneau
  const CSS = `
    :host { all: initial; position: absolute; inset: 0; z-index: 5; display: block; }
    * { box-sizing: border-box; font-family: Verdana, Arial, sans-serif; }
    .w { height: 100%; display: grid; grid-template-columns: 228px 1fr; gap: 10px; padding: 8px 10px; color: #b9c6d4; font-size: 11px;
      background: linear-gradient(180deg, #0e151d 0%, #0a1017 100%); }
    .l { display: grid; grid-auto-rows: min-content; gap: 3px; }
    .kv { display: flex; justify-content: space-between; height: 15px; align-items: center; } .kv b { color: #fff; font-weight: 400; } .kv b.red { color: #e2453c; } .kv b.ok { color: #99cc00; }
    .lb { color: #6f9fc8; }
    .top { display: flex; justify-content: space-between; } .top b { color: #99cc00; font-weight: 400; } .top b.full { color: #e2453c; }
    input { height: 20px; border: 1px solid #3a4c5e; border-radius: 3px; background: #c9d3dd; color: #0b1016; font: 11px Verdana, Arial, sans-serif; text-align: center; padding: 0 3px; }
    input:focus { outline: 1px solid #ff9600; background: #fff; }
    .co { display: flex; gap: 4px; align-items: center; } .co input { width: 30px; } .co input.s { width: 40px; }
    .ty { margin-left: auto; display: flex; gap: 3px; }
    .ty button { width: 22px; height: 22px; padding: 0; border-radius: 50%; }
    button { cursor: pointer; border: 1px solid #34475a; border-radius: 3px; background: #1a2430; color: #b9c6d4; font: 11px Verdana, Arial, sans-serif; height: 20px; padding: 0 6px; }
    button:hover { border-color: #ff9600; color: #fff; }
    button.on { border-color: #ff9600; color: #fff; background: #3a2a10; }
    .ld { display: flex; gap: 4px; }
    .ld button, .rb button { width: 26px; padding: 0; font-weight: 700; color: #fff; border: 0; }
    .o { background: linear-gradient(#ff9b2e, #c75d00); } .r { background: linear-gradient(#d84a3a, #8f1f17); }
    .sp { display: grid; grid-template-columns: repeat(10, 1fr); gap: 1px; }
    .sp button { height: 18px; padding: 0; font-size: 10px; border-radius: 2px; }
    .sp button.on { background: #ff9600; color: #111; font-weight: 700; }
    .rt { display: grid; grid-template-rows: auto auto 1fr; gap: 10px; min-width: 0; }
    .mi { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; }
    .mi button { height: 24px; padding: 0 4px; border-width: 1px 1px 3px; font-size: 10px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .mi button.on { color: #fff; background: #26323f; }
    .rs { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
    .rc { display: grid; grid-template-rows: 14px 14px 20px 16px; gap: 2px; min-width: 0; }
    .rh { white-space: nowrap; overflow: hidden; }
    .ra { text-align: right; color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .dot { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 5px; vertical-align: -1px; }
    .rc input { width: 100%; text-align: right; }
    .rb { display: flex; gap: 3px; justify-content: flex-end; } .rb button { width: 22px; height: 16px; font-size: 10px; }
    .tr { display: grid; grid-template-columns: 42px 90px 70px; gap: 4px 10px; align-items: center; align-content: start; }
    .tr button { width: 42px; font-weight: 700; } .tr b { color: #fff; font-weight: 400; text-align: right; } .tr .d { color: #7f8fa1; text-align: right; }
    .hint { color: #7f8fa1; font-size: 10px; }`;
  let hostEl = null, lastKey = '';
  function header1() { const h = $('#fleet1 #planet') || $('#fleet1 .planet-header'); return visible(h) ? h : null; }
  function el(tag, attrs, ...kids) { const n = document.createElement(tag); for (const a in attrs || {}) { if (a.startsWith('on')) n.addEventListener(a.slice(2), attrs[a]); else if (attrs[a] != null) n.setAttribute(a, attrs[a]); } kids.flat(Infinity).forEach((k) => k != null && k !== false && k !== '' && n.append(k.nodeType ? k : String(k))); return n; }
  function render1() {
    const hd = header1();
    if (!hd || !on('fleet.agr')) { if (hostEl) hostEl.remove(); hostEl = null; return; }
    const F = fleetCalc();
    const R = ['metal', 'crystal', 'deuterium'], L = { metal: 'Métal', crystal: 'Cristal', deuterium: 'Deutérium' }, COL = { metal: '#b9c3cf', crystal: '#6fb8e8', deuterium: '#4fd1b5' };
    const planet = { metal: resOn('metal'), crystal: resOn('crystal'), deuterium: resOn('deuterium') };
    const deutAvail = Math.max(0, planet.deuterium - F.fuel);
    const load = R.reduce((t, k) => t + (+P.res[k] || 0), 0);
    const key = JSON.stringify([P, F.chosen, planet, F.cap, F.dur, F.fuel]);
    if (!hostEl || !hostEl.isConnected) {
      if (getComputedStyle(hd).position === 'static') hd.style.position = 'relative';
      hd.style.minHeight = '214px';
      hostEl = document.createElement('div'); hostEl.id = 'radar-fleet'; hostEl.attachShadow({ mode: 'open' }); hd.append(hostEl); lastKey = '';
    }
    if (key === lastKey) return;
    const fa = hostEl.shadowRoot.activeElement;
    if (fa && fa.tagName === 'INPUT') return;                            // pas de redessin pendant la saisie
    lastKey = key;
    const act = hostEl.shadowRoot.activeElement && hostEl.shadowRoot.activeElement.dataset.k;
    const upd = () => { defaultMission(); save(); syncTarget(); postPlan(); render1(); };
    const totalRes = planet.metal + planet.crystal + planet.deuterium;
    const setRes = (k, v) => { P.res[k] = Math.max(0, Math.floor(v)); upd(); };
    const avail = (k) => k === 'deuterium' ? deutAvail : planet[k];
    const fillOrder = (keep) => {                                        // » tout (métal, cristal, deutérium) ; › compléter le reste du fret
      let left = F.cap ? F.cap - (keep ? load : 0) : Infinity;
      R.forEach((k) => { const base = keep ? (+P.res[k] || 0) : 0; const n = Math.max(0, Math.min(avail(k) - base, left)); P.res[k] = Math.floor(base + n); left -= n; });
      upd();
    };
    const numIn = (k, v, w, cls, onch) => { const i = el('input', { type: 'text', inputmode: 'numeric', value: v, 'data-k': k, class: cls || '', style: w ? 'width:' + w + 'px' : null }); i.addEventListener('change', () => onch(i.value)); i.addEventListener('keydown', (e) => { if (e.key === 'Enter') i.blur(); e.stopPropagation(); }); return i; };
    const ty = (t, label, title, bg) => el('button', { class: P.type === t ? 'on' : '', title, style: 'background:' + bg, onclick: () => { P.type = t; upd(); } }, label);
    const isOwn = G.planets.find((x) => x.galaxy === P.g && x.system === P.s && x.position === P.p && x.type === P.type);

    const left = el('div', { class: 'l' },
      el('div', { class: 'top' }, el('span', {}, el('span', { class: 'lb' }, 'Flottes: '), el('b', { class: G.fleets[0] >= G.fleets[1] ? 'full' : '' }, G.fleets[0] + '/' + G.fleets[1])),
        el('span', {}, el('span', { class: 'lb' }, 'Expés: '), el('b', { class: G.expes[0] >= G.expes[1] ? 'full' : '' }, G.expes[0] + '/' + G.expes[1]))),
      el('div', { class: 'kv' }, el('span', { class: 'lb' }, 'Ressources'), el('b', {}, fmt(totalRes))),
      el('div', { class: 'kv' }, el('span', { class: 'lb' }, 'Capacité'), el('b', { class: F.cap && F.cap < totalRes ? 'red' : '' }, fmt(F.cap))),
      el('div', { class: 'kv' }, el('span', { class: 'lb' }, 'Cargaison'), el('b', { class: load > F.cap ? 'red' : load ? 'ok' : '' }, fmt(load))),
      el('div', { class: 'co' },
        numIn('g', P.g || '', 0, '', (v) => { P.g = num(v); upd(); }), numIn('s', P.s || '', 0, 's', (v) => { P.s = num(v); upd(); }), numIn('p', P.p || '', 0, '', (v) => { P.p = num(v); upd(); }),
        el('span', { class: 'ty' }, ty(1, 'P', 'Planète', '#2b6a3a'), ty(3, 'L', 'Lune', '#5d6470'), ty(2, 'D', 'Champ de débris', '#6b5530'))),
      el('div', { class: 'kv' }, el('span', { class: 'lb' }, isOwn ? (isOwn.type === 3 ? 'Lune' : 'Planète') : 'Cible'), el('b', {}, isOwn ? isOwn.name : P.g ? '[' + P.g + ':' + P.s + ':' + P.p + ']' : '—')),
      el('div', { class: 'ld' },
        el('button', { class: 'o', title: 'Charger tout (métal, cristal, deutérium) jusqu\'au fret plein, consommation du vol gardée', onclick: () => fillOrder(false) }, '»'),
        el('button', { class: 'o', title: 'Compléter le fret restant', onclick: () => fillOrder(true) }, '›'),
        el('button', { class: 'r', title: 'Tout à 0', onclick: () => { P.res = { metal: 0, crystal: 0, deuterium: 0 }; upd(); } }, '0')),
      el('div', { class: 'sp' }, [10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((v) => el('button', { class: P.speed === v ? 'on' : '', onclick: () => { P.speed = v; upd(); } }, String(v)))),
      el('div', { class: 'kv' }, el('span', { class: 'lb' }, 'Conso.'), el('b', { class: F.fuel > planet.deuterium ? 'red' : '' }, F.dur ? fmt(F.fuel) : '—')),
      el('div', { class: 'kv' }, el('span', { class: 'lb' }, 'Durée'), el('b', {}, F.dur ? hms(F.dur) : '—')));

    const mis = el('div', { class: 'mi' }, MISSIONS.map(([id, l, c]) => el('button', { class: P.mission === id ? 'on' : '', title: P.mission === id && P.missionAuto ? 'Proposée : ta dernière mission vers ce genre de cible' : null, style: 'border-bottom-color:' + c, onclick: () => { P.mission = P.mission === id ? 0 : id; P.missionByUser = true; P.missionAuto = false; upd(); } }, l)));
    const rs = el('div', { class: 'rs' }, R.map((k) => el('div', { class: 'rc' },
      el('div', { class: 'rh' }, el('span', { class: 'dot', style: 'background:' + COL[k] }), L[k]),
      el('div', { class: 'ra', title: 'Sur la planète' + (k === 'deuterium' ? ' (disponible après la consommation du vol : ' + fmt(deutAvail) + ')' : '') }, fmt(planet[k])),
      numIn(k, P.res[k] ? fmt(P.res[k]) : '0', 0, '', (v) => setRes(k, parseAmt(v))),
      el('div', { class: 'rb' },
        el('button', { class: 'o', title: 'Tout le ' + L[k].toLowerCase() + ' (dans la limite du fret)', onclick: () => setRes(k, Math.min(avail(k), F.cap ? F.cap - (load - (+P.res[k] || 0)) : avail(k))) }, '»'),
        el('button', { class: 'r', title: '0', onclick: () => setRes(k, 0) }, '0')))));
    const want = load || totalRes;
    const tr = el('div', { class: 'tr' }, [[202, 'PT'], [203, 'GT'], [219, 'ÉCL']].filter(([id]) => G.ships[id] && G.ships[id].baseCargoCapacity).map(([id, l]) => {
      const n = Math.ceil(want / G.ships[id].baseCargoCapacity);
      const av = (F.S[id] || {}).avail || 0;
      return [el('button', { class: 'o', style: 'color:#fff;border:0', title: n.toLocaleString('fr-FR') + ' ' + l + ' pour ' + (load ? 'la cargaison' : 'toutes les ressources') + ' — ' + av.toLocaleString('fr-FR') + ' disponibles', onclick: () => setShip(id, n) }, l),
        el('b', { style: n > av ? 'color:#e2453c' : '' }, fmt(n)), el('span', { class: 'd' }, F.dist ? hms(F.durFor(id)) : '')];
    }));
    const right = el('div', { class: 'rt' }, mis, rs, el('div', { style: 'display:grid;grid-template-columns:1fr auto;gap:10px;align-items:end' }, tr,
      el('span', { class: 'hint' }, P.g && P.mission ? '« Continuer » : tout sera rempli à l\'étape 2.' : '')));
    hostEl.shadowRoot.replaceChildren(el('style', {}, CSS), el('div', { class: 'w' }, left, right));
    if (act) { const i = hostEl.shadowRoot.querySelector('[data-k="' + act + '"]'); if (i) i.focus(); }
  }

  // ------------------------------------------------------------ Étape 2 : report dans le formulaire du jeu
  // ------------------------------------------------------------ Étape 2 : par les fonctions du jeu (content/page-bridge.js)
  // Le panneau transmet ses réglages au pont ; le pont les applique avec selectMission, la barre de vitesse et updateMetal…
  // une fois la cible vérifiée par le jeu. La mission utilisée à l'envoi est retenue par genre de cible.
  let lastPlanSent = '';
  function postPlan() {
    if (!P || !on('fleet.agr')) return;
    const msg = JSON.stringify({ mission: P.mission || 0, speed: P.speed || 100, res: P.res });
    if (msg === lastPlanSent) return;
    lastPlanSent = msg;
    document.dispatchEvent(new CustomEvent('radar:fd:plan', { detail: msg }));
  }
  document.addEventListener('radar:fd:ready', () => { lastPlanSent = ''; postPlan(); });
  let note = '';
  document.addEventListener('radar:fd:note', (e) => { let d = {}; try { d = JSON.parse(e.detail); } catch (x) { /* */ } if (d.ok === false) { note = 'Mission « ' + ((MISSIONS.find((m) => m[0] === d.mission) || [0, d.mission])[1]) + ' » impossible vers cette cible.'; showNote(); } });
  function showNote() {
    let n = document.getElementById('radar-fleet-note');
    if (!note) { if (n) n.remove(); return; }
    const anchor = $('#missions'); if (!anchor) return;
    if (!n) { n = document.createElement('div'); n.id = 'radar-fleet-note'; n.style.cssText = 'color:#ffc266;font:11px Verdana,Arial,sans-serif;text-align:center;margin:4px 0'; anchor.after(n); }
    n.textContent = note;
  }
  // Mission retenue par genre de cible : tes planètes / tes lunes, champ de débris, expédition (position 16), autre joueur ou case vide
  const cat = (g, s0, p, type) => p === 16 ? 'expe' : type === 2 ? 'debris' : G.planets.some((x) => x.galaxy === g && x.system === s0 && x.position === p && x.type === type) ? (type === 3 ? 'ownMoon' : 'own') : 'other';
  let lastMissions = {};
  api.storage.local.get('fleetLastMission', (x) => { lastMissions = (((x || {}).fleetLastMission) || {})[host] || {}; defaultMission(); });
  document.addEventListener('radar:fd:sent', (e) => {
    let d = {}; try { d = JSON.parse(e.detail); } catch (x) { return; }
    const t = d.target || {};
    if (!d.mission || !t.galaxy) return;
    lastMissions[cat(+t.galaxy, +t.system, +t.position, +t.type)] = d.mission;
    api.storage.local.get('fleetLastMission', (x) => { const all = (x && x.fleetLastMission) || {}; all[host] = lastMissions; api.storage.local.set({ fleetLastMission: all }); });
    try { sessionStorage.removeItem(PKEY()); } catch (x) { /* */ }
  });
  /** Sans mission choisie : celle utilisée la dernière fois vers ce genre de cible (Radar le note quand tu envoies). */
  function defaultMission() {
    if (!P || P.missionByUser || !(P.g && P.s && P.p)) return;
    const m = lastMissions[cat(P.g, P.s, P.p, P.type)] || 0;
    if (m && P.mission !== m) { P.mission = m; P.missionAuto = true; save(); lastKey = ''; }
  }
  // Touches 1 à 0 : missions dans l'ordre d'AntiGame (Expédition, Coloniser, Exploiter, Transporter, Stationner, Espionner, Stationner chez un allié, Attaquer, Attaque groupée, Détruire)
  const KEYS = [15, 7, 8, 3, 4, 6, 5, 1, 2, 9];
  document.addEventListener('keydown', (e) => {
    if (!step2() || !on('fleet.keys') || e.ctrlKey || e.altKey || e.metaKey) return;
    const t = e.target; if (t && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName))) return;
    const d = '1234567890'.indexOf(e.key); if (d < 0) return;
    const li = $('#missions #button' + KEYS[d]);
    if (li && !li.classList.contains('off')) { const a = $('#missionButton' + KEYS[d]); if (a) { a.click(); e.preventDefault(); } }
  });
  function numberMissions() {
    if (!on('fleet.keys')) return;
    KEYS.forEach((id, i) => {
      const li = $('#missions #button' + id);
      if (li && !li.querySelector('.radar-key')) { const k = document.createElement('span'); k.className = 'radar-key'; k.textContent = String((i + 1) % 10); k.style.cssText = 'position:absolute;top:-13px;left:0;right:0;text-align:center;color:#9fb0c2;font:10px Verdana;pointer-events:none'; if (getComputedStyle(li).position === 'static') li.style.position = 'relative'; li.append(k); }
    });
  }

  // ------------------------------------------------------------ Boucle
  function tick() {
    if (!G.ships || !Object.keys(G.ships).length) readPage();
    if (!P) loadPlan();
    postPlan();
    if (step2()) { if (hostEl) { hostEl.remove(); hostEl = null; } numberMissions(); showNote(); }
    else { note = ''; render1(); }
  }
  api.storage.local.get('inPageUI', (s) => { UI = (s && s.inPageUI) || {}; readPage(); loadPlan(); tick(); });
  api.storage.onChanged.addListener((ch) => { if (ch.inPageUI) { UI = ch.inPageUI.newValue || {}; lastKey = ''; tick(); } });
  document.addEventListener('input', (e) => { if (e.target && e.target.closest && e.target.closest('#technologies')) setTimeout(tick, 30); }, true);
  document.addEventListener('click', () => setTimeout(tick, 120), true);
  setInterval(tick, 1000);
})();
