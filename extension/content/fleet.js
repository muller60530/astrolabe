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
  const tiOn = () => UI['fleet.targetInfo'] === true;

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
    // Fret réel de chaque vaisseau (hyperespace, classe, formes de vie compris), retenu pour les calculs hors de cette page
    try {
      const cg = {};
      for (const id in G.ships) { const x = G.ships[id] || {}; const c = Math.max(+x.cargoCapacity || 0, +x.baseCargoCapacity || 0); if (c > 0) cg[id] = c; }
      // Vitesse réelle (propulsions, classe, formes de vie comprises) : sert au temps de trajet affiché sur les rapports d'espionnage
      const sp = {};
      for (const id in G.ships) { const v = +(G.ships[id] || {}).speed || 0; if (v > 0) sp[id] = v; }
      if (Object.keys(sp).length) api.storage.local.get('shipSpeed', (st) => { const all = (st && st.shipSpeed) || {}; all[location.host] = Object.assign({}, all[location.host], sp, { at: Date.now() }); api.storage.local.set({ shipSpeed: all }); });
      if (Object.keys(cg).length) api.storage.local.get('shipCargo', (st) => { const all = (st && st.shipCargo) || {}; all[location.host] = Object.assign({}, all[location.host], cg, { at: Date.now() }); api.storage.local.set({ shipCargo: all }); });
    } catch (e) { /* */ }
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

  // @strict-add // Version officielle : seule la lecture du fret et de la vitesse réels des vaisseaux (données de la page) est gardée.
  // @strict-add // Aucun panneau, aucune saisie ni aucun clic dans le formulaire d'envoi (AGENTS.md des ToolDev, §2 et §3).
  // @strict-add readPage();
  // @strict-add return;
  // @strict-remove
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

  // ------------------------------------------------------------ État du formulaire du jeu (content/page-bridge.js)
  // Le panneau ne garde rien de son côté : chaque clic agit sur le formulaire du jeu, et il affiche ce que le jeu a retenu.
  let S = null;
  // Réserve par planète (comme OGLight) : ressources et vaisseaux à laisser sur place, gardée dans le navigateur
  let RESV = {}, resEdit = false;
  // Modèles de flotte (expéditions, raids…) : vaisseaux par type ; « expé » vise la position 16 du système de la planète
  let TPL = {};
  const myTpl = () => TPL[location.host] || [];
  function saveTpl(list) { TPL = Object.assign({}, TPL, { [location.host]: list.slice(0, 6) }); api.storage.local.set({ fleetTemplates: TPL }); lastKey = ''; tick(); }
  function applyTpl(t) {
    const si = shipInputs(), r = on('fleet.reserve') ? myRes() : null, ships = {};
    for (const id in si) {
      if (!si[id].inp || si[id].inp.disabled) continue;
      const free = Math.max(0, si[id].avail - (r && r.ships ? +r.ships[id] || 0 : 0));
      ships[id] = Math.min(+t.ships[id] || 0, free);
    }
    cmd({ op: 'ships', ships });
    if (t.expe) {
      const c = (document.querySelector('meta[name="ogame-planet-coordinates"]') || {}).content || '';
      const m = /^(\d+):(\d+):\d+$/.exec(c);
      if (m) setTimeout(() => { cmd({ op: 'target', g: +m[1], s: +m[2], p: 16, type: 1 }); setTimeout(() => cmd({ op: 'mission', m: 15 }), 900); }, 250);
    }
  }
  const pidNow = () => { const m = document.querySelector('meta[name="ogame-planet-id"]'); return m ? m.getAttribute('content') : ''; };
  const myRes = () => ((RESV[location.host] || {})[pidNow()]) || null;
  function saveRes(r) {
    const all = Object.assign({}, RESV), h = Object.assign({}, all[location.host]);
    if (r && (Object.values(r.res || {}).some(Boolean) || Object.keys(r.ships || {}).length)) h[pidNow()] = r; else delete h[pidNow()];
    all[location.host] = h; RESV = all; api.storage.local.set({ fleetReserve: all }); lastKey = ''; tick();
  }
  // « Tous les vaisseaux » du jeu : on retire ensuite la réserve de chaque type
  document.addEventListener('click', (e) => {
    if (!on('fleet.reserve') || !e.target.closest || !e.target.closest('#sendall')) return;
    const r = myRes(); if (!r || !r.ships) return;
    setTimeout(() => { const si = shipInputs(); for (const id in r.ships) { const x = si[id]; if (x && x.inp && !x.inp.disabled) setVal(x.inp, Math.max(0, x.avail - r.ships[id])); } }, 80);
  }, true);
  // Étape 2, « toutes les ressources » du jeu : on retire la réserve
  document.addEventListener('click', (e) => {
    if (!on('fleet.reserve') || !e.target.closest || !e.target.closest('#allresources')) return;
    const r = myRes(); if (!r || !r.res) return;
    setTimeout(() => { for (const k of ['metal', 'crystal', 'deuterium']) { const i = document.getElementById(k), keep = +r.res[k] || 0; if (i && keep) { const v = Math.min(num(i.value), Math.max(0, resOn(k) - keep)); setVal(i, v); } } }, 80);
  }, true);
  const cmd = (o) => document.dispatchEvent(new CustomEvent('radar:fd:cmd', { detail: JSON.stringify(o) }));
  document.addEventListener('radar:fd:state', (e) => { try { S = JSON.parse(e.detail); } catch (x) { return; } tick(); });
  let lastMissions = {}, recent = [];
  api.storage.local.get('fleetRecent', (x) => { recent = (((x || {}).fleetRecent) || {})[host] || []; });
  const sendPrefs = () => cmd({ op: 'prefs', prefs: { last: lastMissions } });
  api.storage.local.get('fleetLastMission', (x) => { lastMissions = (((x || {}).fleetLastMission) || {})[host] || {}; sendPrefs(); });
  document.addEventListener('radar:fd:ready', sendPrefs);
  document.addEventListener('radar:fd:sent', (e) => {
    let d = {}; try { d = JSON.parse(e.detail); } catch (x) { return; }
    if (!d.mission || !d.cat) return;
    lastMissions[d.cat] = d.mission;
    if (d.g && d.s && d.p) {
      const k = [d.g, d.s, d.p, d.type].join(':');
      recent = [{ g: d.g, s: d.s, p: d.p, type: d.type, m: d.mission, name: d.name }].concat(recent.filter((r) => [r.g, r.s, r.p, r.type].join(':') !== k)).slice(0, 12);
      api.storage.local.get('fleetRecent', (x) => { const all = (x && x.fleetRecent) || {}; all[host] = recent; api.storage.local.set({ fleetRecent: all }); });
    }
    api.storage.local.get('fleetLastMission', (x) => { const all = (x && x.fleetLastMission) || {}; all[host] = lastMissions; api.storage.local.set({ fleetLastMission: all }); });
  });

  // Icônes de mission du jeu : image du jeu, cases de 54 px (relevé dans sa feuille de style) — disponible / choisie / impossible
  const SPRITE = 'https://gf1.geo.gfsrv.net/cdnfe/101b3d3eb9d8ce7e3107dc61c419ab.jpg';
  const SPX = { 15: 0, 14: -54, 7: -108, 4: -162, 8: -216, 3: -270, 6: -324, 5: -378, 1: -432, 9: -486, 2: -540, 16: -594 };
  const MNAME = { 15: 'Expédition', 7: 'Coloniser', 8: 'Exploiter', 3: 'Transporter', 4: 'Stationner', 6: 'Espionner', 5: 'Stationner chez un allié', 1: 'Attaquer', 2: 'Attaque groupée', 9: 'Détruire la lune', 14: 'Visiter anomalie', 16: 'Voyage' };
  const ORDER = [15, 7, 8, 3, 4, 6, 5, 1, 2, 9];
  function spriteUrl() {
    const a = document.querySelector('#missions li a');
    const bg = a && getComputedStyle(a).backgroundImage;
    const m = bg && /url\("?([^")]+101b3d[^")]*)"?\)/.exec(bg);
    return m ? m[1] : SPRITE;
  }

  // ------------------------------------------------------------ Étape 1 : le panneau
  const CSS = `
    :host { all: initial; position: absolute; inset: 0; z-index: 5; display: block; }
    * { box-sizing: border-box; font-family: Inter, "Segoe UI", system-ui, Arial, sans-serif; }
    .w { height: 100%; display: grid; grid-template-columns: 228px 1fr; gap: 10px; padding: 8px 10px; color: #b9c6d4; font-size: 11px;
      background: #0e1620; border-radius: 10px; }
    .l { display: grid; grid-auto-rows: min-content; gap: 3px; }
    .kv { display: flex; justify-content: space-between; height: 15px; align-items: center; } .kv b { color: #e8f1fa; font-weight: 600; font-variant-numeric: tabular-nums; } .kv b.red { color: #e2453c; } .kv b.ok { color: #99cc00; }
    .lb { color: #7e93a8; }
    .top { display: flex; justify-content: space-between; } .top b { color: #99cc00; font-weight: 400; } .top b.full { color: #e2453c; }
    input { height: 24px; border: 1px solid #2a3b4e; border-radius: 6px; background: #0b121a; color: #e8f1fa; font: 12px Inter, "Segoe UI", system-ui, Arial, sans-serif; text-align: center; padding: 0 4px; }
    input:focus { outline: none; border-color: #ff9600; box-shadow: 0 0 0 2px rgba(255,150,0,.25); }
    .co { display: flex; gap: 4px; align-items: center; } .co input { width: 30px; } .co input.s { width: 40px; }
    .ty { margin-left: auto; display: flex; gap: 3px; }
    .ty button { width: 22px; height: 22px; padding: 0; border-radius: 50%; }
    button { cursor: pointer; border: 1px solid #2a3b4e; border-radius: 6px; background: #152230; color: #cfdbe7; font: 600 11px Inter, "Segoe UI", system-ui, Arial, sans-serif; height: 24px; padding: 0 8px; transition: border-color .12s, background .12s, transform .08s; }
    button:hover { border-color: #ff9600; color: #fff; background: #1b2b3c; } button:active { transform: scale(.96); }
    button.on { border-color: #ff9600; color: #ffd08a; background: #2a2312; }
    .ld { display: flex; gap: 4px; }
    .ld button, .rb button { width: 26px; padding: 0; font-weight: 700; color: #fff; border: 0; }
    .o { background: linear-gradient(180deg, #ff9b2e, #d36a00); box-shadow: 0 2px 8px rgba(255,150,0,.25); } .r { background: rgba(224,82,74,.18); border: 1px solid rgba(224,82,74,.5) !important; color: #ffc0bb !important; }
    .sp { display: grid; grid-template-columns: repeat(10, 1fr); gap: 1px; }
    .sp button { height: 22px; padding: 0; font-size: 10px; border-radius: 5px; }
    .fs { display: grid; gap: 3px; margin-top: 2px; font-size: 11px; } .fs b.ok { color: #46d483; } .fs-pick { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; }
    .fs input[type=time] { width: 78px; height: 20px; padding: 0 4px; } .fs-out { display: inline-flex; align-items: center; gap: 4px; } .fs-out button { height: 20px; padding: 0 6px; font-size: 10.5px; }
    .sp button.on { background: #ff9600; border-color: #ff9600; color: #16100a; font-weight: 700; }
    .rt { display: grid; grid-template-rows: auto auto 1fr; gap: 10px; min-width: 0; }
    .mi { display: flex; gap: 3px; flex-wrap: nowrap; }
    .ic { position: relative; width: 38px; height: 38px; overflow: hidden; border-radius: 7px; cursor: pointer; flex: none; border: 1px solid transparent; }
    .ic span { position: absolute; left: 0; top: 0; width: 54px; height: 54px; transform: scale(.7037); transform-origin: 0 0; background-repeat: no-repeat; }
    .ic.sel { border-color: #ff9600; box-shadow: 0 0 6px rgba(255,150,0,.6); } .ic.off { cursor: default; opacity: .75; }
    .ic b { position: absolute; left: 1px; top: 0; font: 700 9px Verdana; color: #fff; text-shadow: 0 0 2px #000, 0 0 2px #000; }
    .mn { color: #ffc266; font-size: 10px; height: 12px; }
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
    .hint { color: #7f8fa1; font-size: 10px; }
    .resv { display: grid; gap: 4px; padding: 4px 0; border-top: 1px solid rgba(255,255,255,.08); }
    .resv input { width: 100%; flex: 1; min-width: 0; box-sizing: border-box; }
    .tpls { display: flex; flex-wrap: wrap; gap: 3px; align-items: center; padding: 3px 0; border-top: 1px solid rgba(255,255,255,.08); }
    .tpls .lb { margin-right: 4px; } .tpls select { flex: 1; min-width: 0; max-width: 130px; background: #0d1219; color: #b9c6d4; border: 1px solid #2a3442; font-size: 10px; }
    .tpls button[disabled] { opacity: .4; cursor: default; } .tpls .tpl { width: auto; padding: 0 6px; white-space: nowrap; }`;
  let hostEl = null, lastKey = '';
  function header1() { const h = $('#fleet1 #planet') || $('#fleet1 .planet-header'); return visible(h) ? h : null; }
  function el(tag, attrs, ...kids) { const n = document.createElement(tag); for (const a in attrs || {}) { if (a.startsWith('on')) n.addEventListener(a.slice(2), attrs[a]); else if (attrs[a] != null) n.setAttribute(a, attrs[a]); } kids.flat(Infinity).forEach((k) => k != null && k !== false && k !== '' && n.append(k.nodeType ? k : String(k))); return n; }
  /**
   * Fleetsave : durée à une autre vitesse, déduite de celle que le jeu calcule à la vitesse actuelle.
   * Formule du jeu : durée = (35 000 / vitesse % × √(10 × distance / vitesse max) + 10) / facteur de l'univers,
   * donc T(v) = (T0 − 10/U) × v0 / v + 10/U (à 1 ou 2 secondes près, le jeu arrondit).
   */
  const UNI_FLEET = +(document.querySelector('meta[name="ogame-universe-speed-fleet-peaceful"]') || document.querySelector('meta[name="ogame-universe-speed-fleet"]') || {}).content || 1;
  const durAt = (S, v) => { if (!S.dur || !S.speed) return 0; const c = 10 / UNI_FLEET; return Math.max(1, (S.dur - c) * S.speed / v + c); };
  const ONE_WAY = new Set([4, 7]);   // stationner, coloniser : pas de retour automatique
  const clock = (t) => { const d = new Date(t); const same = new Date().toDateString() === d.toDateString(); return (same ? '' : ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'][d.getDay()] + ' ') + d.toLocaleTimeString('fr-FR'); };
  let fsWant = '';   // heure de retour souhaitée (HH:MM), gardée pendant la page
  function fleetsaveRow(S) {
    if (!S.ships || !S.dur) return null;
    const oneWay = ONE_WAY.has(+S.mission), now = Date.now();
    const at = (v) => { const d = durAt(S, v) * 1000; return { arr: now + d, ret: now + 2 * d }; };
    const cur = at(S.speed);
    const line = el('div', { class: 'fs-now' }, el('span', { class: 'lb' }, 'Arrivée '), el('b', {}, clock(cur.arr)),
      oneWay ? el('span', { class: 'lb' }, ' · sans retour') : [el('span', { class: 'lb' }, ' · Retour '), el('b', { class: 'ok' }, clock(cur.ret))]);
    // Retour à une heure choisie : la vitesse (par pas de 10 %) qui ramène la flotte au plus près, après l'heure demandée
    const inp = el('input', { type: 'time', value: fsWant, title: 'Heure de retour souhaitée (heure de ton ordinateur)' });
    const out = el('span', { class: 'fs-out' });
    const pick = () => {
      fsWant = inp.value; out.replaceChildren();
      if (!fsWant) return;
      const [hh, mm] = fsWant.split(':').map(Number);
      let target = new Date(); target.setHours(hh, mm, 0, 0); if (target.getTime() < now + 60e3) target = new Date(target.getTime() + 86400e3);
      const key = oneWay ? 'arr' : 'ret';
      const opts = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => Object.assign({ v }, at(v))).filter((o) => o[key] >= target.getTime());
      const best = opts.sort((a, b) => a[key] - b[key])[0];
      if (!best) { out.append(el('span', { class: 'red' }, 'Trop tôt : même à 10 %, ' + (oneWay ? 'l\'arrivée' : 'le retour') + ' est à ' + clock(at(1)[key]))); return; }
      out.append(el('button', { class: 'o', title: 'Régler la vitesse à ' + best.v * 10 + ' %', onclick: () => cmd({ op: 'speed', v: best.v }) }, best.v * 10 + ' %'),
        el('span', { class: 'lb' }, ' → ' + (oneWay ? 'arrivée ' : 'retour ') + clock(best[key]) + ' (+' + hms((best[key] - target.getTime()) / 1000) + ')'));
    };
    inp.addEventListener('change', pick); inp.addEventListener('keydown', (e) => e.stopPropagation());
    if (fsWant) pick();
    return el('div', { class: 'fs' }, line, el('div', { class: 'fs-pick' }, el('span', { class: 'lb' }, oneWay ? 'Arriver vers ' : 'Revenir vers '), inp, out));
  }
  const hms = (s) => { s = Math.max(0, Math.round(s)); const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (d ? d + 'j ' : '') + String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + String(x).padStart(2, '0'); };
  const fmt = (n) => Math.round(n || 0).toLocaleString('fr-FR');
  const parseAmt = (t) => { const m = String(t).trim().toLowerCase().replace(/\s/g, '').replace(',', '.').match(/^([\d.]+)([kmg]?)$/); if (!m) return 0; const raw = m[2] ? parseFloat(m[1]) : +m[1].replace(/\./g, ''); return Math.round(raw * (m[2] === 'g' ? 1e9 : m[2] === 'm' ? 1e6 : m[2] === 'k' ? 1e3 : 1)) || 0; };
  // Joueur ciblé (comme AntiGame 13.1) : nom affiché par le jeu ou vu dans tes passages en galaxie (local) ;
  // rang, rang militaire, statut et alliance depuis Radar seulement si « fleet.targetInfo » est coché (désactivé par défaut).
  let GXS = {};
  const TI = {};
  api.storage.local.get('galaxySeen', (x) => { GXS = ((x && x.galaxySeen) || {})[host] || {}; lastKey = ''; });
  api.storage.onChanged.addListener((ch) => { if (ch.galaxySeen) { GXS = (ch.galaxySeen.newValue || {})[host] || {}; lastKey = ''; } });
  function targetInfo(t) {
    if (!t || !t.galaxy || !t.system || !t.position || +t.position > 15) return null;
    const c = t.galaxy + ':' + t.system + ':' + t.position;
    // Le jeu affiche le pseudo de la cible (« Pseudo du joueur ») après sa vérification ; sinon, tes passages en galaxie
    const shown = ((document.querySelector('#fleetdispatchcomponent .targetPlayerName, .targetPlayerName') || {}).textContent || '').trim();
    const local = (shown && !/^[-–—?]*$/.test(shown) ? shown : '') || ((GXS[t.galaxy + ':' + t.system] || {}).p || {})[t.position] || '';
    if (tiOn() && !TI[c]) {
      TI[c] = { loading: true };
      try {
        api.runtime.sendMessage({ type: 'api', path: '/api/v1/planetes-joueur?host=' + encodeURIComponent(host) + '&c=' + encodeURIComponent(c) }, (r) => {
          const p = r && r.ok && r.data && r.data.player;
          TI[c] = p ? { name: p.name, status: p.status || '', ally: p.alliance && p.alliance.tag, rank: p.scores && p.scores.total && p.scores.total.rank, mil: p.scores && p.scores.military && p.scores.military.rank, url: p.url }
            : { none: true, why: r && r.ok ? 'personne sur la carte publique' : 'Radar injoignable' };
          lastKey = ''; tick();
        });
      } catch (e) { TI[c] = { none: true, why: 'Radar injoignable' }; }
    }
    return Object.assign({ local }, TI[c] || {});
  }
  const STATUS = { i: 'inactif', I: 'inactif +28 j', v: 'vacances', b: 'banni', n: 'débutant', s: 'fort', o: 'hors-la-loi', hp: 'honorable', d: 'admin' };
  function targetRow(t, own) {
    if (own) return null;
    const x = targetInfo(t);
    if (!x) return null;
    const name = x.name || x.local;
    if (!name && !x.loading && !x.none) return null;
    const st = (x.status || '').split('').map((k) => STATUS[k]).filter(Boolean);
    const col = /[iI]/.test(x.status || '') ? '#8a96a3' : /v/.test(x.status || '') ? '#6fb8e8' : /[o]/.test(x.status || '') ? '#e2453c' : '#fff';
    const txt = name ? name + (x.ally ? ' [' + x.ally + ']' : '') : x.loading ? '…' : '—';
    const rk = x.rank ? ' n°' + x.rank + (x.mil ? ' · mil. n°' + x.mil : '') : '';
    return el('div', { class: 'kv', title: (name ? name : '') + (x.ally ? ' [' + x.ally + ']' : '') + (x.rank ? '\nClassement général : n°' + x.rank : '') + (x.mil ? '\nClassement militaire : n°' + x.mil : '') + (st.length ? '\nStatut : ' + st.join(', ') : '')
        + (x.none ? '\n' + x.why : '') + (tiOn() ? '\nSource : Radar Galactique (classements publics)' : '\nNom donné par le jeu (ou vu dans tes passages en galaxie). Rang et statut : coche « Joueur ciblé : rang, rang militaire, statut et alliance » dans Alt+R › Envoi de flotte.') },
      el('span', { class: 'lb' }, 'Joueur'), el('b', { style: 'color:' + col + ';max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, txt + rk + (st.length ? ' (' + st.join(', ') + ')' : '')));
  }

  function render1() {
    const hd = header1();
    if (!hd || !on('fleet.agr') || !S) { if (hostEl && (!hd || !on('fleet.agr'))) { hostEl.remove(); hostEl = null; } return; }
    const R = ['metal', 'crystal', 'deuterium'], L = { metal: 'Métal', crystal: 'Cristal', deuterium: 'Deutérium' }, COL = { metal: '#b9c3cf', crystal: '#6fb8e8', deuterium: '#4fd1b5' };
    const planet = { metal: resOn('metal'), crystal: resOn('crystal'), deuterium: resOn('deuterium') };
    const shipsNow = shipInputs();
    const R0 = on('fleet.reserve') ? myRes() : null;
    const key = JSON.stringify([S, planet, Object.keys(shipsNow).map((k) => shipsNow[k].n), R0, resEdit, myTpl(), COL[location.host] || '', on('fleet.target') ? targetInfo(S.target) : 0]);
    if (!hostEl || !hostEl.isConnected) {
      if (getComputedStyle(hd).position === 'static') hd.style.position = 'relative';
      hd.style.minHeight = '272px';   // place pour la réserve, les modèles et la collecte
      hostEl = document.createElement('div'); hostEl.id = 'radar-fleet'; hostEl.attachShadow({ mode: 'open' }); hd.append(hostEl); lastKey = '';
    }
    if (key === lastKey) return;
    const fa = hostEl.shadowRoot.activeElement;
    if (fa && fa.tagName === 'INPUT') return;                            // pas de redessin pendant la saisie
    lastKey = key;
    const t = S.target || {}, load = S.cargo.metal + S.cargo.crystal + S.cargo.deuterium;
    const totalRes = planet.metal + planet.crystal + planet.deuterium;
    const numIn = (k, v, cls, onch) => { const i = el('input', { type: 'text', inputmode: 'numeric', value: v, 'data-k': k, class: cls || '' }); i.addEventListener('change', () => onch(i.value)); i.addEventListener('keydown', (e) => { if (e.key === 'Enter') i.blur(); e.stopPropagation(); }); return i; };
    const tgt = (patch) => cmd(Object.assign({ op: 'target', g: t.galaxy, s: t.system, p: t.position, type: t.type }, patch));
    const ty = (n, label, title, bg) => el('button', { class: +t.type === n ? 'on' : '', title, style: 'background:' + bg, onclick: () => tgt({ type: n }) }, label);
    const own = G.planets.find((x) => x.galaxy === +t.galaxy && x.system === +t.system && x.position === +t.position && x.type === +t.type);
    const sprite = spriteUrl();

    const left = el('div', { class: 'l' },
      el('div', { class: 'top' }, el('span', {}, el('span', { class: 'lb' }, 'Flottes: '), el('b', { class: G.fleets[0] >= G.fleets[1] ? 'full' : '' }, G.fleets[0] + '/' + G.fleets[1])),
        el('span', {}, el('span', { class: 'lb' }, 'Expés: '), el('b', { class: G.expes[0] >= G.expes[1] ? 'full' : '' }, G.expes[0] + '/' + G.expes[1]))),
      el('div', { class: 'kv' }, el('span', { class: 'lb' }, 'Ressources'), el('b', {}, fmt(totalRes))),
      el('div', { class: 'kv' }, el('span', { class: 'lb' }, 'Capacité'), el('b', { class: S.cap && S.cap < totalRes ? 'red' : '' }, fmt(S.cap))),
      el('div', { class: 'kv' }, el('span', { class: 'lb' }, 'Cargaison'), el('b', { class: load ? 'ok' : '' }, fmt(load))),
      el('div', { class: 'co' },
        numIn('g', t.galaxy || '', '', (v) => tgt({ g: num(v) })), numIn('s', t.system || '', 's', (v) => tgt({ s: num(v) })), numIn('p', t.position || '', '', (v) => tgt({ p: num(v) })),
        el('span', { class: 'ty' }, ty(1, 'P', 'Planète', '#2b6a3a'), ty(3, 'L', 'Lune', '#5d6470'), ty(2, 'D', 'Champ de débris', '#6b5530'))),
      el('div', { class: 'kv' }, el('span', { class: 'lb' }, own ? (own.type === 3 ? 'Lune' : 'Planète') : 'Cible'), el('b', {}, own ? own.name : '[' + [t.galaxy, t.system, t.position].join(':') + ']')),
      on('fleet.target') ? targetRow(t, own) : null,
      el('div', { class: 'ld' },
        el('button', { class: 'o', title: 'Tout charger (comme le bouton du jeu : jusqu\'au fret plein, consommation gardée)', onclick: () => cmd({ op: 'max', k: 'all' }) }, '»'),
        el('button', { class: 'r', title: 'Tout à 0', onclick: () => cmd({ op: 'zero' }) }, '0'),
        R0 && R0.res && Object.values(R0.res).some(Boolean) ? el('button', { class: 'o', title: 'Tout charger sauf la réserve de la planète', onclick: () => { for (const k of R) cmd({ op: 'cargo', k, v: Math.max(0, planet[k] - (+R0.res[k] || 0)) }); } }, '»R') : null,
        !S.cargoOk ? el('span', { class: 'mn' }, 'choisis une mission pour charger') : null),
      on('fleet.reserve') ? reserveRow(R0, shipsNow) : null,
      on('fleet.templates') ? tplRow(shipsNow) : null,
      on('fleet.collect') ? collectRow(planet) : null,
      el('div', { class: 'sp' }, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => el('button', { class: S.speed === v ? 'on' : '', title: S.ships && S.dur ? 'Durée ' + hms(durAt(S, v)) + ' · arrivée ' + clock(Date.now() + durAt(S, v) * 1000) + (ONE_WAY.has(+S.mission) ? '' : ' · retour ' + clock(Date.now() + 2 * durAt(S, v) * 1000)) : '', onclick: () => cmd({ op: 'speed', v }) }, String(v * 10)))),
      on('fleet.save') ? fleetsaveRow(S) : null,
      el('div', { class: 'kv' }, el('span', { class: 'lb' }, 'Conso.'), el('b', { class: S.fuel > planet.deuterium ? 'red' : '' }, S.ships ? fmt(S.fuel) : '—')),
      el('div', { class: 'kv' }, el('span', { class: 'lb' }, 'Durée'), el('b', {}, S.ships && S.dur ? hms(S.dur) : '—')));

    const mis = el('div', { class: 'mi' }, ORDER.map((id, i) => {
      const ok = !!S.avail[id], sel = S.mission === id;
      const y = sel ? -54 : ok ? 0 : -108;
      return el('div', { class: 'ic' + (sel ? ' sel' : '') + (ok ? '' : ' off'), title: MNAME[id] + (ok ? '' : ' — impossible vers cette cible' + (S.ships ? '' : ' (choisis des vaisseaux)')), onclick: () => { if (ok || sel) cmd({ op: 'mission', m: id }); } },
        el('span', { style: 'background-image:url(' + sprite + ');background-position:' + SPX[id] + 'px ' + y + 'px' }), el('b', {}, String((i + 1) % 10)));
    }));
    const rs = el('div', { class: 'rs' }, R.map((k) => el('div', { class: 'rc' },
      el('div', { class: 'rh' }, el('span', { class: 'dot', style: 'background:' + COL[k] }), L[k]),
      el('div', { class: 'ra', title: 'Sur la planète' }, fmt(planet[k])),
      numIn(k, S.cargo[k] ? fmt(S.cargo[k]) : '0', '', (v) => cmd({ op: 'cargo', k, v: parseAmt(v) })),
      el('div', { class: 'rb' },
        el('button', { class: 'o', title: 'Tout le ' + L[k].toLowerCase() + ' (bouton max du jeu)', onclick: () => cmd({ op: 'max', k }) }, '»'),
        el('button', { class: 'r', title: '0', onclick: () => cmd({ op: 'cargo', k, v: 0 }) }, '0')))));
    const want = load || totalRes;
    const tr = el('div', { class: 'tr' }, [[202, 'PT'], [203, 'GT'], [219, 'ÉCL']].filter(([id]) => G.ships[id] && G.ships[id].baseCargoCapacity).map(([id, l]) => {
      const n = Math.ceil(want / G.ships[id].baseCargoCapacity), av = (shipsNow[id] || {}).avail || 0;
      return [el('button', { class: 'o', style: 'color:#fff;border:0', title: fmt(n) + ' ' + l + ' pour ' + (load ? 'la cargaison' : 'toutes les ressources') + ' — ' + fmt(av) + ' disponibles', onclick: () => setShip(id, n) }, l),
        el('b', { style: n > av ? 'color:#e2453c' : '' }, fmt(n)), el('span', { class: 'd' }, '')];
    }));
    const right = el('div', { class: 'rt' }, el('div', {}, mis, el('div', { class: 'mn' }, S.mission ? MNAME[S.mission] : !S.ships ? 'Choisis des vaisseaux' : S.self ? 'Choisis une destination : c\'est la planète de départ' : !S.ajax ? 'Vérification de la cible…' : 'Choisis une mission')), rs,
      el('div', { style: 'display:grid;grid-template-columns:1fr auto;gap:10px;align-items:end' }, tr,
        el('span', { class: 'hint' }, S.mission ? '« Continuer » : déjà réglé.' : '')));
    hostEl.shadowRoot.replaceChildren(el('style', {}, CSS), el('div', { class: 'w' }, left, right));
  }

  /** Ligne « Réserve » du panneau, et son éditeur (ressources à garder, vaisseaux choisis gardés). */
  function reserveRow(r, shipsNow) {
    const sum = r ? [['metal', 'M'], ['crystal', 'C'], ['deuterium', 'D']].filter(([k]) => r.res && r.res[k]).map(([k, l]) => fmtS(r.res[k]) + ' ' + l)
      .concat(r.ships && Object.keys(r.ships).length ? [Object.values(r.ships).reduce((a, b) => a + b, 0).toLocaleString('fr-FR') + ' vaiss.'] : []).join(' · ') : '';
    const head = el('div', { class: 'kv', title: 'Réserve de cette planète : « Tous les vaisseaux » et « toutes les ressources » du jeu la laissent sur place' },
      el('span', { class: 'lb' }, 'Réserve'), el('b', { style: 'cursor:pointer', onclick: () => { resEdit = !resEdit; lastKey = ''; tick(); } }, (sum || 'aucune') + ' ⚙'));
    if (!resEdit) return head;
    const cur = r || { res: {}, ships: {} };
    const inputs = ['metal', 'crystal', 'deuterium'].map((k) => { const i = el('input', { type: 'text', inputmode: 'numeric', value: cur.res && cur.res[k] ? fmt(cur.res[k]) : '', placeholder: { metal: 'métal', crystal: 'cristal', deuterium: 'deut.' }[k], 'data-k': k }); i.addEventListener('keydown', (e) => e.stopPropagation()); return i; });
    const res = () => Object.fromEntries(inputs.map((i) => [i.getAttribute('data-k'), parseAmt(i.value)]));
    const picked = () => { const o = {}; for (const id in shipsNow) { const n = num(shipsNow[id].inp && shipsNow[id].inp.value); if (n > 0) o[id] = n; } return o; };
    return el('div', { class: 'resv' }, head,
      el('div', { class: 'co' }, inputs),
      el('div', { class: 'ld' },
        el('button', { class: 'o', title: 'Enregistrer les ressources à garder', onclick: () => { saveRes({ res: res(), ships: cur.ships || {} }); resEdit = false; } }, 'OK'),
        el('button', { class: 'o', title: 'Les vaisseaux choisis en ce moment deviennent la réserve de vaisseaux', onclick: () => saveRes({ res: res(), ships: picked() }) }, 'Vaiss.'),
        el('button', { class: 'r', title: 'Vider la réserve de cette planète', onclick: () => { saveRes(null); resEdit = false; } }, 'Vider')));
  }
  /** Collecte guidée (comme OGLight) : choisir la planète de destination une fois ; sur chaque planète,
   *  « Préparer » choisit les transporteurs, la cible, la mission Transport et charge tout (sauf la réserve) ;
   *  le joueur envoie lui-même, puis « Suivante ▸ » ouvre l'envoi de flotte de la planète suivante. */
  let COL = {};
  function collectRow(planet) {
    const dest = COL[location.host] || '';
    const key = (x) => [x.galaxy, x.system, x.position, x.type].join(':');
    const sel = el('select', { title: 'Planète qui reçoit la collecte' }, el('option', { value: '' }, 'Collecte vers…'),
      (G.planets || []).map((x) => el('option', Object.assign({ value: key(x) }, key(x) === dest ? { selected: 'selected' } : {}), (x.type === 3 ? '☾ ' : '') + x.name + ' [' + [x.galaxy, x.system, x.position].join(':') + ']')));
    sel.addEventListener('change', () => { COL = Object.assign({}, COL, { [location.host]: sel.value }); api.storage.local.set({ collectDest: COL }); lastKey = ''; tick(); });
    sel.addEventListener('keydown', (e) => e.stopPropagation());
    const cur = G.current ? key(G.current) : '';
    const prep = el('button', { class: 'o', title: 'Transporteurs, cible, mission Transport et tout le chargement (réserve gardée). Tu envoies toi-même.', onclick: () => prepareCollect(dest, planet) }, 'Préparer');
    if (!dest || dest === cur) prep.setAttribute('disabled', 'disabled');
    const next = el('button', { class: 'r', title: 'Envoi de flotte de la planète suivante de la liste', onclick: nextPlanet }, 'Suivante ▸');
    return el('div', { class: 'tpls' }, sel, prep, next, dest && dest === cur ? el('span', { class: 'mn' }, 'planète de destination') : null);
  }
  function prepareCollect(dest, planet) {
    const [g, sy, po, ty] = dest.split(':').map(Number);
    const r = on('fleet.reserve') ? myRes() : null;
    const keep = (k) => (r && r.res ? +r.res[k] || 0 : 0);
    let need = ['metal', 'crystal', 'deuterium'].reduce((a, k) => a + Math.max(0, planet[k] - keep(k)), 0);
    const si = shipInputs(), ships = {};
    const pref = UI['collect.ship'] === '202' ? [202, 203, 219] : [203, 202, 219];
    for (const id of pref) {
      const x = si[id], cap = G.ships[id] && +G.ships[id].baseCargoCapacity;
      if (!x || !cap || need <= 0) continue;
      const free = Math.max(0, x.avail - (r && r.ships ? +r.ships[id] || 0 : 0));
      const n = Math.min(free, Math.ceil(need * 1.03 / cap));      // 3 % de marge pour le carburant
      if (n > 0) { ships[id] = n; need -= n * cap; }
    }
    if (!Object.keys(ships).length) return;
    cmd({ op: 'ships', ships });
    setTimeout(() => cmd({ op: 'target', g, s: sy, p: po, type: ty }), 250);
    setTimeout(() => cmd({ op: 'mission', m: 3 }), 1100);
    setTimeout(() => cmd({ op: 'max', k: 'all' }), 1600);
    setTimeout(() => { if (r && r.res) for (const k of ['metal', 'crystal', 'deuterium']) if (keep(k) && S && S.cargo[k] > planet[k] - keep(k)) cmd({ op: 'cargo', k, v: Math.max(0, planet[k] - keep(k)) }); }, 2100);
  }
  function nextPlanet() {
    const list = [...document.querySelectorAll('#planetList .smallplanet')];
    const i = list.findIndex((n) => n.classList.contains('hightlightPlanet') || n.classList.contains('hightlightMoon'));
    const nx = list[(i + 1) % list.length];
    const id = nx && (/planet-(\d+)/.exec(nx.id) || [])[1];
    if (id) location.href = location.pathname + '?page=ingame&component=fleetdispatch&cp=' + id;
  }

  /** Modèles : un bouton par modèle (clic = choisir ces vaisseaux ; expé = cible :16 et mission Expédition), « + » enregistre la sélection. */
  function tplRow(shipsNow) {
    const picked = () => { const o = {}; for (const id in shipsNow) { const n = num(shipsNow[id].inp && shipsNow[id].inp.value); if (n > 0) o[id] = n; } return o; };
    const list = myTpl();
    const btns = list.map((t, i) => {
      const b = el('button', { class: 'o tpl', title: (t.expe ? 'Expédition : vaisseaux + cible [système:16] + mission Expédition' : 'Choisir ces vaisseaux') + '\n' +
        Object.keys(t.ships).map((id) => (G.ships[id] && G.ships[id].name ? G.ships[id].name : id) + ' : ' + t.ships[id].toLocaleString('fr-FR')).join('\n') + '\nClic droit : supprimer', onclick: () => applyTpl(t) }, (t.expe ? '🌌 ' : '') + t.name);
      b.addEventListener('contextmenu', (e) => { e.preventDefault(); const l = list.slice(); l.splice(i, 1); saveTpl(l); });
      return b;
    });
    const add = (expe) => el('button', { class: 'r', title: expe ? 'Enregistrer les vaisseaux choisis comme modèle d\'expédition' : 'Enregistrer les vaisseaux choisis comme modèle', onclick: () => {
      const sh = picked(); if (!Object.keys(sh).length || list.length >= 6) return;
      saveTpl(list.concat([{ name: expe ? 'Expé ' + (list.filter((x) => x.expe).length + 1) : 'Flotte ' + (list.filter((x) => !x.expe).length + 1), ships: sh, expe }]));
    } }, expe ? '+🌌' : '+');
    return el('div', { class: 'tpls' }, el('span', { class: 'lb' }, 'Modèles'), btns, list.length < 6 ? [add(true), add(false)] : null);
  }
  const fmtS = (n) => n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace('.', ',') + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'k' : String(n);

  // Touches 1 à 0 : missions dans l'ordre d'AntiGame (Expédition, Coloniser, Exploiter, Transporter, Stationner, Espionner, Stationner chez un allié, Attaquer, Attaque groupée, Détruire)
  const KEYS = [15, 7, 8, 3, 4, 6, 5, 1, 2, 9];
  document.addEventListener('keydown', (e) => {
    if (!step2() || !on('fleet.keys') || e.ctrlKey || e.altKey || e.metaKey) return;
    const t = e.composedPath ? e.composedPath()[0] : e.target; if (t && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName))) return;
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


  // ------------------------------------------------------------ Raccourcis (copie du bloc d'AntiGame, F40 / FL2)
  // À gauche « Cibles » : derniers vols, une ligne chacun (coordonnées, genre, mission, vitesse).
  // À droite « Mes planètes » : une ligne par planète — clic sur les coordonnées ou le nom = la planète,
  // sur la lune = la lune, sur l'icône de débris = son champ de débris. Un en-tête replie le bloc.
  const TYCOL = { 1: '#7cbf4a', 2: '#b98a45', 3: '#aab3bd' };
  function shortcuts() {
    let box = document.getElementById('radar-fleet-short');
    const foot = $('#fleet1 #buttonz .content > .footer');
    if (step2() || !on('fleet.short') || !foot || !S) { if (box) box.remove(); return; }
    const t = S.target || {}, cur = [t.galaxy, t.system, t.position, t.type].join(':');
    const folded = UI['fleet.shortFold'] === true;
    const key = JSON.stringify([cur, recent, G.planets.length, folded]);
    if (box && box.dataset.k === key && box.nextElementSibling === foot) return;
    if (!box) { box = document.createElement('div'); box.id = 'radar-fleet-short'; }
    if (box.nextElementSibling !== foot) foot.before(box);
    box.dataset.k = key; box.classList.toggle('fold', folded);
    const mk = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
    const go = (g, s2, p, type) => (e) => { e.preventDefault(); e.stopPropagation(); cmd({ op: 'target', g, s: s2, p, type }); };
    const isCur = (g, s2, p, type) => [g, s2, p, type].join(':') === cur;
    const dot = (type) => { const d = mk('i', 'rfs-dot'); d.style.background = TYCOL[type] || TYCOL[1]; if (type === 2) d.style.borderRadius = '2px'; return d; };
    const sprite = spriteUrl();
    const misIcon = (m) => { const w = mk('i', 'rfs-mi'); if (SPX[m] != null) { const sp = mk('i'); sp.style.backgroundImage = 'url(' + sprite + ')'; sp.style.backgroundPosition = SPX[m] + 'px 0'; w.append(sp); } w.title = MNAME[m] || ''; return w; };

    const left = mk('td', 'rfs-t'); left.append(mk('span', 'rfs-h', 'Cibles'));
    const n = +(UI['fleet.shortN'] || 8);
    if (!recent.length) left.append(mk('span', 'rfs-empty', 'Tes destinations apparaîtront ici après tes envois.'));
    recent.slice(0, n).forEach((r) => {
      const a = mk('a', 'rfs-row' + (isCur(r.g, r.s, r.p, r.type || 1) ? ' on' : ''));
      a.href = '#'; a.title = (MNAME[r.m] || '') + (r.name ? ' — ' + r.name : '');
      a.addEventListener('click', go(r.g, r.s, r.p, r.type || 1));
      a.append(mk('span', 'rfs-co', r.g + ':' + r.s + ':' + r.p), dot(r.type || 1), misIcon(r.m), mk('span', 'rfs-nm', r.name || ''));
      left.append(a);
    });

    const right = mk('td', 'rfs-o'); right.append(mk('span', 'rfs-h', 'Mes planètes'));
    const imgs = {};
    document.querySelectorAll('#planetList .smallplanet').forEach((sp) => {
      const k = ((sp.querySelector('.planet-koords') || {}).textContent || '').replace(/[[\]\s]/g, '');
      const mi = sp.querySelector('.moonlink img'); if (k && mi) imgs[k] = mi.getAttribute('src');
    });
    const cp = G.current || {};
    G.planets.filter((x) => x.type === 1).forEach((x) => {
      const c = x.galaxy + ':' + x.system + ':' + x.position, moon = G.planets.find((y) => y.type === 3 && y.galaxy === x.galaxy && y.system === x.system && y.position === x.position);
      const row = mk('div', 'rfs-pl' + (x.galaxy === cp.galaxy && x.system === cp.system && x.position === cp.position ? ' here' : ''));
      const pa = mk('a', 'rfs-p' + (isCur(x.galaxy, x.system, x.position, 1) ? ' on' : '')); pa.href = '#'; pa.title = 'Planète ' + x.name;
      pa.addEventListener('click', go(x.galaxy, x.system, x.position, 1));
      pa.append(mk('span', 'rfs-co', c), mk('span', 'rfs-nm', x.name));
      const ma = mk('a', 'rfs-m' + (moon && isCur(x.galaxy, x.system, x.position, 3) ? ' on' : ''));
      if (moon) {
        ma.href = '#'; ma.title = 'Lune ' + moon.name; ma.addEventListener('click', go(x.galaxy, x.system, x.position, 3));
        if (imgs[c]) { const im = mk('img'); im.src = imgs[c]; im.width = 16; im.height = 16; ma.append(im); } else ma.append(dot(3));
        ma.append(mk('span', 'rfs-nm', moon.name));
      }
      const da = mk('a', 'rfs-d' + (isCur(x.galaxy, x.system, x.position, 2) ? ' on' : '')); da.href = '#'; da.title = 'Champ de débris [' + c + ']';
      da.addEventListener('click', go(x.galaxy, x.system, x.position, 2)); da.append(dot(2));
      row.append(pa, ma, da); right.append(row);
    });

    const head = mk('div', 'rfs-head'); head.title = folded ? 'Déplier les raccourcis' : 'Replier les raccourcis';
    head.append(mk('span', 'rfs-arrow', folded ? '▸' : '▾'));
    head.addEventListener('click', () => { UI['fleet.shortFold'] = !folded; api.storage.local.set({ inPageUI: UI }); });
    const tb = mk('table', 'rfs-tb'), tr = mk('tr'); tr.append(left, mk('td', 'rfs-sp'), right); tb.append(tr);
    box.replaceChildren(head, tb);
  }

  // Vaisseaux restants sur les images (AntiGame F02) : vert = il en reste, rouge = plus que disponible
  function remaining() {
    if (!on('fleet.remain')) return;
    const s = shipInputs();
    for (const id in s) {
      const li = document.querySelector('#technologies li.technology[data-technology="' + id + '"]'); if (!li) continue;
      let r = li.querySelector('.radar-remain');
      if (!s[id].n) { if (r) r.remove(); continue; }
      if (!r) { r = document.createElement('span'); r.className = 'radar-remain'; (li.querySelector('.icon') || li).append(r); }
      const left = s[id].avail - s[id].n;
      r.textContent = left >= 0 ? fmt(left) : '−' + fmt(-left); r.classList.toggle('neg', left < 0);
      r.title = left >= 0 ? 'Restent sur la planète' : 'Plus que disponible';
    }
  }

  // Flèches dans les champs de vaisseaux et de destination (AntiGame u301) : ±1, Maj ±10, Ctrl ±100, Maj+Ctrl ±1000
  document.addEventListener('keydown', (e) => {
    if (!on('fleet.arrows') || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    const path = e.composedPath ? e.composedPath() : [e.target], inp = path[0];
    if (!inp || inp.tagName !== 'INPUT') return;
    const ship = inp.closest && inp.closest('#technologies li.technology'), coord = /^(galaxy|system|position)$/.test(inp.id || '') ? inp : null;
    const inPanel = hostEl && path.includes(hostEl) && /^[gsp]$/.test(inp.getAttribute('data-k') || '');
    if (!ship && !coord && !inPanel) return;
    const step = (e.shiftKey ? 10 : 1) * (e.ctrlKey || e.metaKey ? 100 : 1) * (e.key === 'ArrowUp' ? 1 : -1);
    let v = Math.max(0, num(inp.value) + step);
    if (ship) { const a = ship.querySelector('.amount[data-value]'); if (a) v = Math.min(v, +a.getAttribute('data-value') || 0); setVal(inp, v); }
    else { v = Math.max(1, v); inp.value = String(v); inp.dispatchEvent(new Event('change')); if (coord) fire(inp); }
    e.preventDefault();
  }, true);

  // ------------------------------------------------------------ Boucle
  function tick() {
    if (!G.ships || !Object.keys(G.ships).length) readPage();
    if (step2()) { if (hostEl) { hostEl.remove(); hostEl = null; } numberMissions(); }
    else render1();
    try { shortcuts(); remaining(); } catch (e) { /* jamais gêner la page */ }
  }
  api.storage.local.get(['inPageUI', 'fleetReserve', 'fleetTemplates', 'collectDest'], (s) => { UI = (s && s.inPageUI) || {}; RESV = (s && s.fleetReserve) || {}; TPL = (s && s.fleetTemplates) || {}; COL = (s && s.collectDest) || {}; readPage(); tick(); });
  api.storage.onChanged.addListener((ch) => { if (ch.fleetReserve) { RESV = ch.fleetReserve.newValue || {}; lastKey = ''; } if (ch.fleetTemplates) { TPL = ch.fleetTemplates.newValue || {}; lastKey = ''; tick(); } if (ch.inPageUI) { UI = ch.inPageUI.newValue || {}; lastKey = ''; } if (ch.inPageUI || ch.fleetReserve) tick(); });
  document.addEventListener('input', (e) => { if (e.target && e.target.closest && e.target.closest('#technologies')) setTimeout(tick, 60); }, true);
  setInterval(tick, 1000);
  // Touches 1 à 0 aussi à l'étape 1 (hors saisie) : la mission est choisie dans le jeu
  document.addEventListener('keydown', (e) => {
    if (step2() || !on('fleet.keys') || !S || e.ctrlKey || e.altKey || e.metaKey) return;
    const tt = e.composedPath ? e.composedPath()[0] : e.target; if (tt && (tt.isContentEditable || /^(input|textarea|select)$/i.test(tt.tagName))) return;
    const d = '1234567890'.indexOf(e.key); if (d < 0) return;
    const id = ORDER[d]; if (S.avail[id]) { cmd({ op: 'mission', m: id }); e.preventDefault(); }
  });
  // @strict-end
})();
