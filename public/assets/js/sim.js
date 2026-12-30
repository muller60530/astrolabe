/*
 * Radar Galactique — simulateur de combat complet (calc.js : moteur, report.js : lecture des rapports).
 * Attaques groupées (jusqu'à 5 attaquants et 5 défenseurs), technologies et bonus de formes de vie par participant,
 * classe, trajet et consommation, pillage, débris, vagues successives, lien de partage.
 * Le calcul tourne dans un Worker : la page ne se fige pas, même avec des millions d'unités.
 */
(function () {
  'use strict';
  const U = (k) => (window.RGNum ? window.RGNum.u(k) : ({ G: '\u00a0Md', M: '\u00a0M', k: '\u00a0k', pct: '\u202f%' })[k]);
  const C = window.RadarCalc, R = window.RadarReport;
  const root = document.querySelector('[data-simulator]');
  if (!C || !root) return;
  const T = window.T || ((x) => x);
  const SCRIPT = document.currentScript || document.querySelector('script[data-worker]');
  const fmt = (n) => Math.round(n || 0).toLocaleString(document.documentElement.lang || 'fr');
  const short = (n) => (R ? R.short(n, (document.documentElement.lang || 'fr').slice(0, 2)) : fmt(n));
  const h = (tag, attrs, ...kids) => {
    const n = document.createElement(tag);
    for (const a in (attrs || {})) { if (a.startsWith('on')) n.addEventListener(a.slice(2), attrs[a]); else if (attrs[a] != null && attrs[a] !== false) n.setAttribute(a, attrs[a] === true ? '' : attrs[a]); }
    kids.flat().forEach((c) => c != null && c !== false && n.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c));
    return n;
  };
  const STORE = 'radar.sim.v3';
  const ATT_SHIPS = C.SHIP_IDS;
  const DEF_SHIPS = C.SHIP_IDS.concat([212, 217]);
  const CARGO_SHIPS = [202, 203];
  const blankP = (role, i) => ({ name: '', coords: '', cls: '', speed: 100, tech: { weapons: 0, shield: 0, armor: 0, combustion: 0, impulse: 0, hyperspace: 0, hyperTech: 0 },
    bonus: { ships: { weapons: 0, shield: 0, armor: 0, cargo: 0 }, defense: { weapons: 0, shield: 0, armor: 0 } }, units: {} });
  let S = { attackers: [blankP('a', 0)], defenders: [blankP('d', 0)], res: { metal: 0, crystal: 0, deuterium: 0 }, set: { runs: 100, plunder: 50, df: '', dfd: '', rebuild: 70, debrisDeut: false, rapidfire: true, attRecycle: true, generalBonus: true }, wave: 1 };
  let tabA = 0, tabD = 0, last = null;

  // ------------------------------------------------------------ Univers
  const uniSel = root.querySelector('[data-uni]');
  const uni = () => {
    const d = uniSel && uniSel.selectedOptions[0] ? uniSel.selectedOptions[0].dataset : {};
    return { id: uniSel ? uniSel.value : '', fleet: +d.fleet || 1, galaxies: +d.gal || 9, systems: +d.sys || 499, donutGalaxy: d.dg !== '0', donutSystem: d.ds !== '0',
      df: d.df != null ? +d.df : 0.3, dfd: +d.dfd || 0, deut: d.deut != null ? +d.deut : 1 };
  };

  // ------------------------------------------------------------ Participants
  const num = (v) => { const x = R ? R.toNum(String(v == null ? '' : v)) : parseFloat(v); return isFinite(x) ? x : 0; };
  function field(label, get, set, attrs) {
    const i = h('input', Object.assign({ type: 'number', min: '0', step: 'any', value: get() || '' }, attrs || {}));
    i.addEventListener('input', () => { set(i.type === 'number' ? (i.value === '' ? 0 : +i.value) : i.value); save(); });
    return h('label', { class: 'field' }, T(label), i);
  }
  function unitGrid(p, ids) {
    return h('div', { class: 'unit-grid' }, ids.map((id) => {
      const i = h('input', { type: 'text', inputmode: 'numeric', value: p.units[id] ? fmt(p.units[id]) : '', 'aria-label': T(C.name(id)) });
      i.addEventListener('change', () => { const v = Math.max(0, Math.floor(num(i.value))); if (v) p.units[id] = v; else delete p.units[id]; i.value = v ? fmt(v) : ''; save(); summary(); });
      return h('label', {}, T(C.name(id)), i);
    }));
  }
  function participantForm(role, idx) {
    const P = S[role][idx], isAtt = role === 'attackers', isPlanet = !isAtt && idx === 0;
    const cls = h('select', {}, [['', 'Aucune'], ['collector', 'Collecteur'], ['general', 'Général'], ['discoverer', 'Explorateur']].map(([v, l]) => { const o = h('option', { value: v }, T(l)); if (P.cls === v) o.selected = true; return o; }));
    cls.addEventListener('change', () => { P.cls = cls.value; save(); });
    const box = h('div', { class: 'stack' },
      h('div', { class: 'fields' },
        h('label', { class: 'field' }, T('Pseudo'), (() => { const i = h('input', { type: 'text', maxlength: '40', value: P.name }); i.addEventListener('input', () => { P.name = i.value; save(); }); return i; })()),
        h('label', { class: 'field' }, T(isAtt ? 'Départ' : (isPlanet ? 'Planète visée' : 'Coordonnées')), (() => { const i = h('input', { type: 'text', maxlength: '12', placeholder: '1:234:5', value: P.coords }); i.addEventListener('input', () => { P.coords = i.value; save(); }); return i; })()),
        h('label', { class: 'field' }, T('Classe'), cls)),
      h('div', { class: 'fields' },
        field('Armes', () => P.tech.weapons, (v) => { P.tech.weapons = v; }, { max: '60' }),
        field('Bouclier', () => P.tech.shield, (v) => { P.tech.shield = v; }, { max: '60' }),
        field('Protection', () => P.tech.armor, (v) => { P.tech.armor = v; }, { max: '60' }),
        isAtt ? field('Technologie hyperespace (fret)', () => P.tech.hyperTech, (v) => { P.tech.hyperTech = v; }, { max: '40' }) : null),
      h('details', { class: 'sim2-more' }, h('summary', {}, T('Bonus de formes de vie et trajet')),
        h('div', { class: 'fields' },
          field('Vaisseaux : armes (%)', () => P.bonus.ships.weapons, (v) => { P.bonus.ships.weapons = v; }),
          field('Vaisseaux : bouclier (%)', () => P.bonus.ships.shield, (v) => { P.bonus.ships.shield = v; }),
          field('Vaisseaux : coque (%)', () => P.bonus.ships.armor, (v) => { P.bonus.ships.armor = v; }),
          isAtt ? field('Fret (%)', () => P.bonus.ships.cargo, (v) => { P.bonus.ships.cargo = v; }) : null,
          isPlanet ? field('Défense : armes (%)', () => P.bonus.defense.weapons, (v) => { P.bonus.defense.weapons = v; }) : null,
          isPlanet ? field('Défense : bouclier (%)', () => P.bonus.defense.shield, (v) => { P.bonus.defense.shield = v; }) : null,
          isPlanet ? field('Défense : coque (%)', () => P.bonus.defense.armor, (v) => { P.bonus.defense.armor = v; }) : null),
        isAtt ? h('div', { class: 'fields' },
          field('Combustion', () => P.tech.combustion, (v) => { P.tech.combustion = v; }, { max: '40' }),
          field('Impulsion', () => P.tech.impulse, (v) => { P.tech.impulse = v; }, { max: '40' }),
          field('Propulsion hyperespace', () => P.tech.hyperspace, (v) => { P.tech.hyperspace = v; }, { max: '40' }),
          field('Vitesse (%)', () => P.speed, (v) => { P.speed = Math.min(100, Math.max(5, Math.round(v / 5) * 5 || 100)); }, { min: '5', max: '100', step: '5' })) : null,
        P.bonus.perShip ? h('p', { class: 'small' }, T('Bonus lus dans le jeu, vaisseau par vaisseau : ils remplacent les champs ci-dessus pour les vaisseaux concernés.'), ' ',
          h('button', { type: 'button', onclick: () => { P.bonus.perShip = null; draw(); save(); } }, T('Ne pas les utiliser'))) : null,
        h('p', { class: 'small muted' }, T('Les technologies sont des niveaux. Un bonus de formes de vie s\'ajoute en pourcentage : 230 % dans un rapport = niveau 23, ou niveau 20 + 30 %.'))),
      isPlanet ? h('div', { class: 'fields' },
        field('Métal', () => S.res.metal, (v) => { S.res.metal = v; }, { step: '1' }),
        field('Cristal', () => S.res.crystal, (v) => { S.res.crystal = v; }, { step: '1' }),
        field('Deutérium', () => S.res.deuterium, (v) => { S.res.deuterium = v; }, { step: '1' })) : null,
      h('h3', {}, T('Flotte')), unitGrid(P, isAtt ? ATT_SHIPS : DEF_SHIPS),
      isPlanet ? [h('h3', {}, T('Défense')), unitGrid(P, C.DEF_IDS)] : null,
      h('div', { class: 'row' },
        h('button', { type: 'button', onclick: () => { P.units = {}; draw(); save(); } }, T('Vider les unités')),
        S[role].length > 1 ? h('button', { type: 'button', onclick: () => { S[role].splice(idx, 1); if (isAtt) tabA = 0; else tabD = 0; draw(); save(); } }, T('Retirer ce participant')) : null));
    return box;
  }
  function sideBox(role) {
    const isAtt = role === 'attackers', list = S[role], cur = isAtt ? tabA : tabD;
    const tabs = h('div', { class: 'seg-tabs sim2-tabs', role: 'tablist' },
      list.map((p, i) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(i === cur), onclick: () => { if (isAtt) tabA = i; else tabD = i; draw(); } },
        (isAtt ? 'A' : 'D') + (i + 1) + (p.name ? ' · ' + p.name.slice(0, 12) : ''))),
      list.length < 5 ? h('button', { type: 'button', title: T(isAtt ? 'Ajouter un attaquant (attaque groupée)' : 'Ajouter un défenseur (défense groupée)'), onclick: () => { list.push(blankP(role, list.length)); if (isAtt) tabA = list.length - 1; else tabD = list.length - 1; draw(); save(); } }, '+') : null);
    return [h('div', { class: 'sim2-head' }, h('h2', {}, T(isAtt ? 'Attaquants' : 'Défenseurs')), h('span', { class: 'small muted', 'data-sum': role })), tabs, participantForm(role, cur)];
  }
  function summary() {
    for (const role of ['attackers', 'defenders']) {
      const el = root.querySelector('[data-sum="' + role + '"]');
      if (!el) continue;
      let n = 0, v = 0;
      S[role].forEach((p) => { for (const id in p.units) { n += p.units[id]; const u = C.UNITS[id]; v += p.units[id] * (u[1] + u[2] + u[3]); } });
      el.textContent = fmt(n) + ' ' + T('unités') + ' · ' + short(v);
    }
  }
  function draw() {
    root.querySelector('[data-side="attackers"]').replaceChildren(...sideBox('attackers'));
    root.querySelector('[data-side="defenders"]').replaceChildren(...sideBox('defenders'));
    root.querySelectorAll('[data-set]').forEach((el) => { const k = el.dataset.set; if (el.type === 'checkbox') el.checked = !!S.set[k]; else el.value = S.set[k] ?? ''; });
    root.querySelector('[data-wave-label]').textContent = S.wave > 1 ? T('Vague') + ' ' + S.wave : '';
    summary();
  }
  root.querySelectorAll('[data-set]').forEach((el) => el.addEventListener(el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input', () => {
    S.set[el.dataset.set] = el.type === 'checkbox' ? el.checked : el.tagName === 'SELECT' ? +el.value : el.value; save();
  }));

  // ------------------------------------------------------------ Mémoire et liens
  const b64 = { enc: (o) => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
    dec: (s) => JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))))) };
  function save() { try { localStorage.setItem(STORE, JSON.stringify(S)); } catch (e) {} }
  function fix(o) {
    const base = blankP();
    const merge = (p) => Object.assign(blankP(), p, { tech: Object.assign({}, base.tech, p.tech || {}), bonus: { ships: Object.assign({}, base.bonus.ships, (p.bonus || {}).ships || {}), defense: Object.assign({}, base.bonus.defense, (p.bonus || {}).defense || {}), perShip: (p.bonus || {}).perShip || null }, units: Object.assign({}, p.units || {}) });
    o.attackers = (o.attackers || [base]).slice(0, 5).map(merge); o.defenders = (o.defenders || [base]).slice(0, 5).map(merge);
    o.res = Object.assign({ metal: 0, crystal: 0, deuterium: 0 }, o.res || {}); o.set = Object.assign({}, S.set, o.set || {}); o.wave = o.wave || 1;
    return o;
  }
  function load() {
    const p = new URLSearchParams(location.hash.slice(1));
    if (p.get('s')) { try { S = fix(b64.dec(p.get('s'))); return; } catch (e) {} }
    try { const x = JSON.parse(localStorage.getItem(STORE) || 'null'); if (x) S = fix(x); } catch (e) {}
    // Anciens liens (extension, convertisseur) : a=, d=, ta=, td=, r=, to=, dn=, lp=, from=
    if ([...p.keys()].length) {
      const units = (v) => { const o = {}; String(v || '').split(',').forEach((x) => { const [id, n] = x.split(':'); if (+n > 0 && C.UNITS[id]) o[id] = +n; }); return o; };
      const tech = (v) => { const [w, s, a] = String(v || '').split(',').map(Number); return { weapons: w || 0, shield: s || 0, armor: a || 0 }; };
      if (p.has('a')) { S.attackers = [blankP()]; S.attackers[0].units = units(p.get('a')); }
      if (p.has('d')) { S.defenders = [blankP()]; S.defenders[0].units = units(p.get('d')); }
      if (p.has('ta')) Object.assign(S.attackers[0].tech, tech(p.get('ta')));
      if (p.has('td')) Object.assign(S.defenders[0].tech, tech(p.get('td')));
      if (p.has('r')) { const [m, c, d] = p.get('r').split(',').map(Number); S.res = { metal: m || 0, crystal: c || 0, deuterium: d || 0 }; }
      if (p.get('to')) S.defenders[0].coords = p.get('to');
      if (p.get('from')) S.attackers[0].coords = p.get('from');
      if (p.get('dn')) S.defenders[0].name = p.get('dn');
      // Compte du joueur lu par l'extension : classe, réacteurs, coordonnées de départ, bonus de formes de vie
      if (p.get('tc')) S.attackers[0].cls = ['collector', 'general', 'discoverer'].includes(p.get('tc')) ? p.get('tc') : '';
      if (p.get('tdrv')) { const [c, i, hy] = p.get('tdrv').split(',').map(Number); Object.assign(S.attackers[0].tech, { combustion: c || 0, impulse: i || 0, hyperspace: hy || 0 }); }
      if (p.get('th')) S.attackers[0].tech.hyperTech = +p.get('th') || 0;
      if (p.get('tb')) { const [w, sh, ar, cg] = p.get('tb').split(',').map(Number); Object.assign(S.attackers[0].bonus.ships, { weapons: w || 0, shield: sh || 0, armor: ar || 0, cargo: cg || 0 }); }
      // Bonus par vaisseau lus sur la page des bonus de formes de vie : « id:armes/bouclier/coque/fret;… »
      if (p.get('tbs')) {
        const ps = {};
        p.get('tbs').split(';').forEach((x) => { const [id, v] = x.split(':'); if (!/^2\d\d$/.test(id || '') || !v) return; const [w, sh, ar, cg] = v.split('/').map(Number); ps[id] = { weapons: w || 0, shield: sh || 0, armor: ar || 0, cargo: cg || 0 }; });
        if (Object.keys(ps).length) S.attackers[0].bonus.perShip = ps;
      }
      if (p.get('dc')) S.defenders[0].cls = ['collector', 'general', 'discoverer'].includes(p.get('dc')) ? p.get('dc') : '';
      if (p.get('lp')) S.set.plunder = [50, 75, 100].includes(+p.get('lp')) ? +p.get('lp') : 50;
      S.wave = 1;
      history.replaceState(null, '', location.pathname + location.search);
    }
  }

  // ------------------------------------------------------------ Calcul
  let worker = null, cancelRun = null;
  const runAsync = (opts, onProgress) => new Promise((resolve, reject) => {
    cancelRun = () => { if (worker) { worker.terminate(); worker = null; } reject(new Error('annulé')); };
    const url = SCRIPT && SCRIPT.dataset.worker;
    if (!window.Worker || !url) { resolve(C.simulateMulti(opts)); return; }
    if (worker) worker.terminate();
    worker = new Worker(url);
    worker.onmessage = (e) => {
      if (e.data.progress != null) onProgress(e.data.progress);
      else if (e.data.error) { reject(new Error(e.data.error)); worker.terminate(); worker = null; }
      else { resolve(e.data.result); worker.terminate(); worker = null; }
    };
    worker.onerror = (e) => { worker = null; e.preventDefault(); try { resolve(C.simulateMulti(opts)); } catch (x) { reject(x); } };
    worker.postMessage({ calcUrl: new URL(SCRIPT.dataset.calc, location.href).href, opts });
  });
  const cargoOf = (p) => {
    let c = 0;
    for (const id in p.units) {
      const u = C.UNITS[id];
      if (!u || u[9] !== 'ship') continue;
      const mult = 1 + 0.05 * (p.tech.hyperTech || 0) + ((p.bonus.perShip && p.bonus.perShip[id] ? p.bonus.perShip[id].cargo : p.bonus.ships.cargo) || 0) / 100 + (p.cls === 'collector' && CARGO_SHIPS.includes(+id) ? 0.25 : 0);
      c += u[8] * mult * p.units[id];
    }
    return Math.floor(c);
  };
  const out = root.querySelector('[data-out]');
  const kpi = (label, value, sub, cls) => h('div', { class: 'kpi' }, h('span', { class: 'label' }, T(label)), h('span', { class: 'value' + (cls ? ' ' + cls : '') }, value), sub ? h('span', { class: 'sub' }, sub) : h('span'));

  async function run() {
    const units = (list) => list.reduce((n, p) => n + C.unitCount(p.units), 0);
    if (!units(S.attackers)) { out.hidden = false; out.replaceChildren(h('p', { class: 'bad' }, T('Ajoute au moins une unité à un attaquant.'))); return; }
    const UNI = uni();
    const total = units(S.attackers) + units(S.defenders);
    // Environ 0,27 µs par unité et par simulation : on garde le calcul sous ~15 s.
    const asked = Math.max(1, Math.min(1000, +S.set.runs || 100));
    const runs = Math.max(3, Math.min(asked, Math.floor(15000 / Math.max(1, total * 2.7e-4))));
    // Écran de chargement plein page : animation, pourcentage, combats simulés, temps écoulé, Annuler
    const pctEl = h('span', { class: 'sim-load-pct' }, '0 %'), done = h('span', {}, '0'), clock = h('span', {}, '0,0 s');
    const fill = h('i', { style: 'width:0%' });
    const cancel = h('button', { type: 'button', class: 'sim-load-x' }, T('Annuler'));
    const ov = h('div', { class: 'sim-load', role: 'dialog', 'aria-modal': 'true', 'aria-label': T('Simulation en cours') },
      h('div', { class: 'sim-load-card' },
        h('div', { class: 'sim-load-orbit', 'aria-hidden': 'true' }, h('span', { class: 'o1' }), h('span', { class: 'o2' }), h('span', { class: 'core' })),
        h('p', { class: 'sim-load-t' }, T('Simulation en cours')), pctEl,
        h('div', { class: 'sim-load-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100' }, fill),
        h('p', { class: 'sim-load-s' }, done, ' / ' + fmt(runs) + ' ' + T('combats') + ' · ' + fmt(total) + ' ' + T('unités') + ' · ', clock),
        runs < asked ? h('p', { class: 'sim-load-n' }, fmt(runs) + ' ' + T('simulations au lieu de') + ' ' + fmt(asked) + ', ' + T('vu la taille des flottes')) : null,
        cancel));
    document.body.appendChild(ov); document.body.classList.add('sim-busy');
    const goBtn = root.querySelector('[data-act="run"]'); if (goBtn) goBtn.disabled = true;
    cancel.focus();
    const t0 = performance.now();
    const tick = setInterval(() => { clock.textContent = ((performance.now() - t0) / 1000).toFixed(1).replace('.', ',') + ' s'; }, 100);
    const close = () => { clearInterval(tick); ov.remove(); document.body.classList.remove('sim-busy'); if (goBtn) goBtn.disabled = false; };
    cancel.addEventListener('click', () => { if (cancelRun) cancelRun(); });
    ov.addEventListener('keydown', (e) => { if (e.key === 'Escape' && cancelRun) cancelRun(); });
    const pct = (v, def) => v === '' || v == null ? def : +v / 100;
    const r = await runAsync({
      attackers: S.attackers.map((p) => ({ units: p.units, tech: p.tech, bonus: p.bonus, cls: p.cls })),
      defenders: S.defenders.map((p) => ({ units: p.units, tech: p.tech, bonus: p.bonus, cls: p.cls })),
      generalLevels: S.set.generalBonus === false ? 0 : 2,
      runs, seed: (Date.now() & 0x7fffffff) || 1, debrisFactor: pct(S.set.df, UNI.df), debrisFactorDef: pct(S.set.dfd, UNI.dfd),
      debrisDeut: !!S.set.debrisDeut, defRebuild: (+S.set.rebuild || 0) / 100, rapidfire: S.set.rapidfire !== false
    }, (p) => { const v = Math.round(p * 100); fill.style.width = v + '%'; pctEl.textContent = v + U('pct'); done.textContent = fmt(Math.round(p * runs)); ov.querySelector('[role="progressbar"]').setAttribute('aria-valuenow', v); })
      .catch((e) => { close(); if (e && e.message !== 'annulé') { out.hidden = false; out.replaceChildren(h('p', { class: 'bad' }, T('La simulation a échoué :') + ' ' + e.message)); } return null; });
    if (!r) return;
    close();
    r.ms = Math.round(performance.now() - t0);
    last = r;
    render(r, UNI);
  }

  function render(r, UNI) {
    const pWin = r.winPct.attacker / 100;
    // Pillage : fret des survivants de chaque attaquant
    const survUnits = (i) => { const o = {}; for (const id in r.attackers[i].surv) o[id] = Math.floor(r.attackers[i].surv[id]); return o; };
    const caps = S.attackers.map((p, i) => cargoOf(Object.assign({}, p, { units: survUnits(i) })));
    const capTotal = caps.reduce((x, y) => x + y, 0);
    const ratio = (+S.set.plunder || 50) / 100;
    const loot = C.plunder(S.res, capTotal, ratio), possible = C.plunder(S.res, 1e18, ratio);
    const debrisTotal = r.debris.metal + r.debris.crystal + r.debris.deuterium;
    // Recycleurs : fret réel de l'attaquant A1 (technologie hyperespace + bonus de fret des formes de vie), comme le jeu
    const A1 = S.attackers[0], recBonus = (A1.bonus.perShip && A1.bonus.perShip[209] ? A1.bonus.perShip[209].cargo : A1.bonus.ships.cargo) || 0;
    const recCap = 20000 * (1 + 0.05 * (A1.tech.hyperTech || 0) + recBonus / 100);
    const recN = debrisTotal > 0 ? Math.ceil(debrisTotal / recCap - 1e-9) : 0;
    // Trajet de chaque attaquant vers D1
    const target = C.parseCoords(S.defenders[0].coords || '');
    const trips = S.attackers.map((p) => {
      const from = C.parseCoords(p.coords || '');
      if (!from || !target || !C.unitCount(p.units)) return null;
      const drives = { combustion: p.tech.combustion, impulse: p.tech.impulse, hyperspace: p.tech.hyperspace };
      const d = C.distance(from, target, UNI), sp = C.slowest(p.units, drives);
      const dur = C.duration(d, sp, p.speed || 100, UNI.fleet);
      return { dur, fuel: 2 * C.fuel(p.units, drives, d, dur, UNI.fleet, UNI.deut) };
    });
    // Bilan de chaque attaquant : sa part du butin (selon son fret), sa part des débris (selon ses pertes évitées : à parts égales), moins pertes et trajet
    const nA = S.attackers.filter((p) => C.unitCount(p.units)).length || 1;
    const gains = S.attackers.map((p, i) => {
      const share = capTotal ? caps[i] / capTotal : 1 / nA;
      return loot.total * pWin * share + (S.set.attRecycle ? debrisTotal * pWin / nA : 0) - r.attackers[i].cost.total - (trips[i] ? trips[i].fuel : 0);
    });
    const gainD = -loot.total * pWin - r.defenders.reduce((x, p) => x + p.cost.total, 0) + (S.set.attRecycle ? debrisTotal * (1 - pWin) : debrisTotal);
    const verdict = r.winPct.attacker >= 90 ? ['good', 'Attaque sûre'] : r.winPct.attacker >= 50 ? ['warn', 'Attaque risquée'] : ['bad', 'Attaque déconseillée'];
    const odds = h('div', { class: 'sim-odds', role: 'img', 'aria-label': T('Attaquants') + ' ' + r.winPct.attacker + ' %, ' + T('égalité') + ' ' + r.winPct.draw + ' %, ' + T('défenseurs') + ' ' + r.winPct.defender + U('pct') },
      ...[['a', r.winPct.attacker, 'Attaquants'], ['n', r.winPct.draw, 'Égalité'], ['d', r.winPct.defender, 'Défenseurs']].filter((x) => x[1] > 0)
        .map(([c, v, l]) => h('span', { class: 'o-' + c, style: 'flex:' + v }, v >= 30 ? T(l) + ' ' + v + U('pct') : v + U('pct'))));
    const resRow = (o) => short(o.metal) + ' · ' + short(o.crystal) + ' · ' + short(o.deuterium);
    const pTable = (label, P, R0, start) => {
      const rows = Object.keys(start).map((id) => [T(C.name(id)), fmt(start[id]), fmt(Math.round(R0.loss[id] || 0)), R0.min[id] === R0.max[id] ? fmt(R0.min[id] || 0) : fmt(R0.min[id] || 0) + ' – ' + fmt(R0.max[id] || 0), fmt(Math.round(R0.surv[id] || 0))]);
      return h('div', { class: 'sim2-res' }, h('h3', {}, label + (P.name ? ' · ' + P.name : '')),
        rows.length ? h('div', { class: 'table-wrap' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['Unité', 'Engagées', 'Perdues', 'Min – max', 'Restantes'].map((x) => h('th', {}, T(x))))),
          h('tbody', {}, rows.map((row) => h('tr', {}, row.map((c, k) => h(k ? 'td' : 'th', k ? { class: 'num' } : { scope: 'row' }, c))))))) : h('p', { class: 'muted small' }, T('Aucune unité.')),
        h('p', { class: 'small' }, T('Pertes') + ' : ' + short(R0.cost.total) + ' (' + resRow(R0.cost) + ')'));
    };
    // ---- Tableaux de résultats compacts (comme le simulateur de référence) : ressource par ligne, total en bas
    const RES = [['metal', 'Métal'], ['crystal', 'Cristal'], ['deuterium', 'Deutérium']];
    const sgn = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + fmt(Math.round(Math.abs(v)));
    const cls = (v) => v > 0 ? 'good' : v < 0 ? 'bad' : 'muted';
    const card = (title, head, rows, foot, extra) => h('section', { class: 'sim4-t' }, h('h3', {}, T(title)),
      h('table', {}, head ? h('thead', {}, h('tr', {}, head.map((x, k) => h('th', k ? { class: 'n' } : {}, T(x))))) : null,
        h('tbody', {}, rows), foot ? h('tfoot', {}, foot) : null), extra || null);
    const resCell = (k, label) => h('th', { scope: 'row' }, h('i', { class: 'rd rd-' + k, 'aria-hidden': 'true' }), T(label));
    const fuelA = trips.reduce((x, t) => x + (t ? t.fuel : 0), 0);
    const lossA = { metal: 0, crystal: 0, deuterium: 0 }, lossD = { metal: 0, crystal: 0, deuterium: 0 };
    r.attackers.forEach((p) => RES.forEach(([k]) => { lossA[k] += p.cost[k] || 0; }));
    r.defenders.forEach((p) => RES.forEach(([k]) => { lossD[k] += p.cost[k] || 0; }));
    const profA = {}, profD = {};
    RES.forEach(([k]) => {
      profA[k] = (loot[k] || 0) * pWin + (S.set.attRecycle ? (r.debris[k] || 0) * pWin : 0) - lossA[k] - (k === 'deuterium' ? fuelA : 0);
      profD[k] = -(loot[k] || 0) * pWin - lossD[k] + (S.set.attRecycle ? (r.debris[k] || 0) * (1 - pWin) : (r.debris[k] || 0));
    });
    const tot = (o) => RES.reduce((x, [k]) => x + (o[k] || 0), 0);
    function rtables() {
      const issue = card('Issue', null, [
        h('tr', {}, h('th', { scope: 'row' }, T('Victoire des attaquants')), h('td', { class: 'n ' + (r.winPct.attacker >= 50 ? 'good' : '') }, r.winPct.attacker + U('pct'))),
        h('tr', {}, h('th', { scope: 'row' }, T('Victoire des défenseurs')), h('td', { class: 'n ' + (r.winPct.defender >= 50 ? 'bad' : '') }, r.winPct.defender + U('pct'))),
        h('tr', {}, h('th', { scope: 'row' }, T('Égalité')), h('td', { class: 'n' }, r.winPct.draw + U('pct'))),
        h('tr', {}, h('th', { scope: 'row' }, T('Tours (moyenne)')), h('td', { class: 'n' }, r.rounds.toFixed(1).replace('.', ','))),
        h('tr', {}, h('th', { scope: 'row' }, T('Pertes attaquants, 8 cas sur 10')), h('td', { class: 'n' }, short(r.costRangeA.p10) + ' – ' + short(r.costRangeA.p90)))]);
      const debris = card('Débris restants', null, [
        ...RES.map(([k, l]) => h('tr', {}, resCell(k, l), h('td', { class: 'n' }, fmt(Math.round(r.debris[k] || 0))))),
        h('tr', { class: 'sum' }, h('th', { scope: 'row' }, '='), h('td', { class: 'n' }, fmt(Math.round(debrisTotal)))),
        h('tr', {}, h('th', { scope: 'row' }, T('Recycleurs')), h('td', { class: 'n strong' }, fmt(recN) + ' ', h('small', { class: 'muted' }, '(' + short(recCap) + ' ' + T('chacun') + ')'))),
        h('tr', {}, h('th', { scope: 'row' }, T('Chance de lune')), h('td', { class: 'n ' + (r.moonChance >= 20 ? 'good' : '') }, r.moonChance + U('pct')))]);
      const lp = (title, L, P) => card(title, ['', 'Pertes', 'Profit'], RES.map(([k, l]) => h('tr', {}, resCell(k, l), h('td', { class: 'n bad' }, L[k] ? '−' + fmt(Math.round(L[k])) : '0'), h('td', { class: 'n ' + cls(P[k]) }, sgn(P[k])))),
        h('tr', { class: 'sum' }, h('th', { scope: 'row' }, '='), h('td', { class: 'n bad' }, tot(L) ? '−' + fmt(Math.round(tot(L))) : '0'), h('td', { class: 'n strong ' + cls(tot(P)) }, sgn(tot(P)))));
      const plunder = card('Pillage', ['', 'Capturé', 'Possible'], RES.map(([k, l]) => h('tr', {}, resCell(k, l), h('td', { class: 'n' }, fmt(Math.round((loot[k] || 0) * pWin))), h('td', { class: 'n muted' }, fmt(Math.round(possible[k] || 0))))),
        h('tr', { class: 'sum' }, h('th', { scope: 'row' }, '='), h('td', { class: 'n strong' }, fmt(Math.round(loot.total * pWin))), h('td', { class: 'n muted' }, fmt(Math.round(possible.total)))),
        h('p', { class: 'sim4-note' }, T('Fret des survivants') + ' : ' + short(capTotal) + (pWin > 0 && loot.total < possible.total ? ' · ' + T('il manque') + ' ' + fmt(C.transportersNeeded(possible.total - loot.total, 203, S.attackers[0].tech.hyperTech || 0)) + ' ' + T('grands transporteurs') : '') + (pWin < 1 ? ' · ' + T('capturé pondéré par la chance de victoire') : '')));
      const per = card('Bilan par attaquant', ['', 'Fret', 'Bilan'], S.attackers.map((p, i) => C.unitCount(p.units) ? h('tr', {}, h('th', { scope: 'row' }, 'A' + (i + 1) + (p.name ? ' · ' + p.name : '')), h('td', { class: 'n' }, short(caps[i])), h('td', { class: 'n strong ' + cls(gains[i]) }, (gains[i] >= 0 ? '+' : '−') + short(Math.abs(gains[i])))) : null).filter(Boolean),
        h('tr', { class: 'sum' }, h('th', { scope: 'row' }, T('Défenseur')), h('td', {}), h('td', { class: 'n strong ' + cls(gainD) }, (gainD >= 0 ? '+' : '−') + short(Math.abs(gainD)))),
        h('p', { class: 'sim4-note' }, trips.map((t, i) => t ? 'A' + (i + 1) + ' : ' + C.fmtDuration(t.dur) + ' ' + T('aller') + ', ' + short(t.fuel) + ' ' + T('de deutérium') : null).filter(Boolean).join(' · ') || T('Trajet : indique les coordonnées des deux camps.')));
      return h('div', { class: 'sim4-grid' }, issue, debris, lp('Attaquants', lossA, profA), lp('Défenseurs', lossD, profD), plunder, per);
    }
    const hist = h('div', { class: 'sim-hist' }, ...r.roundHist.slice(1).map((n, i) => h('div', { class: 'hb' }, h('span', { class: 'bar', style: 'height:' + Math.max(n ? 4 : 0, Math.round(100 * n / r.runs)) + '%' }), h('span', { class: 'lb' }, String(i + 1)))));
    out.hidden = false;
    out.replaceChildren(...[
      h('div', { class: 'sim-head' }, h('span', { class: 'pill ' + verdict[0] }, T(verdict[1])), h('span', { class: 'muted small' }, r.runs + ' ' + T('combats simulés en') + ' ' + r.ms + ' ms · ' + r.rounds.toFixed(1) + ' ' + T('tours en moyenne') + (S.wave > 1 ? ' · ' + T('vague') + ' ' + S.wave : ''))),
      odds,
      rtables(),
      h('div', { class: 'sim3-tables' },
        h('div', {}, S.attackers.map((p, i) => pTable('A' + (i + 1), p, r.attackers[i], p.units))),
        h('div', {}, S.defenders.map((p, i) => pTable('D' + (i + 1), p, r.defenders[i], p.units)))),
      h('h3', {}, T('Durée des combats')), hist,
      h('p', { class: 'muted small' }, T('Le jeu tire ses cibles au hasard : chaque combat réel peut s\'écarter de la moyenne. Le bilan d\'un attaquant compte sa part du butin (selon son fret) pondérée par la chance de victoire, sa part des débris si les attaquants recyclent, ses pertes et son trajet.')),
      h('div', { class: 'row' }, h('a', { class: 'btn primary', href: '/outils/convertisseur?depuis=simulateur' + (UNI.id ? '&u=' + UNI.id : '') }, T('Mettre en forme pour Discord ou un forum')))].filter(Boolean));
    out.scrollIntoView({ behavior: 'smooth', block: 'start' });
    root.querySelector('[data-act="wave"]').hidden = false;
    // Pour le convertisseur : même format qu'avant (A1 + D1 regroupés)
    const sum = (list, key) => { const o = {}; list.forEach((p) => { for (const id in p[key]) o[id] = (o[id] || 0) + p[key][id]; }); return o; };
    try {
      localStorage.setItem('radar.lastSim', JSON.stringify({ A: sum(S.attackers, 'units'), D: sum(S.defenders, 'units'),
        r: { winPct: r.winPct, rounds: r.rounds, lossA: sum(r.attackers, 'loss'), lossD: sum(r.defenders, 'loss'), debris: r.debris, moonChance: r.moonChance },
        loot: { metal: Math.round(loot.metal * pWin), crystal: Math.round(loot.crystal * pWin), deuterium: Math.round(loot.deuterium * pWin) },
        techA: S.attackers[0].tech, techD: S.defenders[0].tech, names: { a: S.attackers[0].name, d: S.defenders[0].name }, coords: { a: S.attackers[0].coords, d: S.defenders[0].coords }, at: Date.now() }));
    } catch (e) {}
  }

  // ------------------------------------------------------------ Actions
  root.querySelector('[data-act="run"]').addEventListener('click', run);
  root.querySelector('[data-act="wave"]').addEventListener('click', () => {
    if (!last) return;
    // Vague suivante : le défenseur garde ses survivants (défenses reconstruites comprises), ses ressources perdent le butin.
    S.defenders.forEach((p, i) => { const o = {}; for (const id in last.defenders[i].surv) { const n = Math.round(last.defenders[i].surv[id]); if (n > 0) o[id] = n; } p.units = o; });
    const caps = S.attackers.map((p, i) => { const o = {}; for (const id in last.attackers[i].surv) o[id] = Math.floor(last.attackers[i].surv[id]); return cargoOf(Object.assign({}, p, { units: o })); }).reduce((x, y) => x + y, 0);
    const loot = C.plunder(S.res, caps, (+S.set.plunder || 50) / 100);
    if (last.winPct.attacker >= 50) S.res = { metal: S.res.metal - loot.metal, crystal: S.res.crystal - loot.crystal, deuterium: S.res.deuterium - loot.deuterium };
    S.wave++; save(); draw(); run();
  });
  root.querySelector('[data-act="swap"]').addEventListener('click', () => {
    const a = S.attackers[0], d = S.defenders[0];
    const ships = (u) => { const o = {}; for (const id in u) if (C.UNITS[id] && C.UNITS[id][9] === 'ship' && ATT_SHIPS.includes(+id)) o[id] = u[id]; return o; };
    const na = Object.assign(blankP(), d, { units: ships(d.units) }), nd = Object.assign(blankP(), a);
    S.attackers[0] = na; S.defenders[0] = nd; save(); draw();
  });
  root.querySelector('[data-act="share"]').addEventListener('click', (e) => {
    const url = location.origin + location.pathname + location.search + '#s=' + b64.enc(S);
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => { e.target.textContent = T('Lien copié'); setTimeout(() => { e.target.textContent = T('Copier le lien'); }, 1500); });
  });
  root.querySelector('[data-act="reset"]').addEventListener('click', async () => {
    if (!(await (window.RadarConfirm ? window.RadarConfirm(T('Tout effacer ?'), { ok: T('Tout effacer') }) : Promise.resolve(confirm(T('Tout effacer ?')))))) return;
    S = fix({ attackers: [blankP()], defenders: [blankP()], set: S.set }); S.wave = 1; last = null; out.hidden = true; root.querySelector('[data-act="wave"]').hidden = true; save(); draw();
  });
  // Rapport d'espionnage → D1
  root.querySelector('[data-spy-read]').addEventListener('click', () => {
    const o = root.querySelector('[data-spy-out]');
    const sp = R ? R.parseSpy(root.querySelector('[data-spy-text]').value) : { found: 0 };
    if (!sp.found) { o.textContent = T('Rien de reconnu dans ce texte.'); o.className = 'small bad'; return; }
    const D = S.defenders[0];
    D.units = Object.assign({}, sp.units);
    if (sp.name) D.name = sp.name;
    if (sp.coords) D.coords = sp.coords;
    ['weapons', 'shield', 'armor'].forEach((k) => { if (sp.tech[k] != null) D.tech[k] = sp.tech[k]; });
    S.res = Object.assign({}, sp.resources); S.wave = 1;
    o.className = 'small good'; o.textContent = T('Défenseur D1 rempli.');
    tabD = 0; save(); draw();
  });

  load();
  draw();
  if (!S.defenders[0].tech.weapons && !S.defenders[0].tech.shield && C.unitCount(S.defenders[0].units)) {
    out.hidden = false;
    out.replaceChildren(h('p', { class: 'small warn' }, T('Technologies du défenseur à 0 : le rapport d\'espionnage ne les montrait pas. Indique-les avant de simuler, sinon le résultat sera trop optimiste.')));
  }
})();
