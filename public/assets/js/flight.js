/*
 * Radar Galactique — calculateur de temps de vol.
 * Tout se recalcule à la saisie : vitesses de 100 % à 10 % (5 % pour le Général), arrivée et retour en direct,
 * départ pour arriver à une heure, fleetsave (cibles et vitesses qui reviennent à l'heure voulue), rappel.
 * Formules du jeu : propulsions, bonus de classe, d'alliance et de formes de vie additionnés, vitesse des flottes
 * de l'univers selon la mission, consommation de deutérium de l'univers. Rien n'est envoyé au serveur.
 */
(function () {
  'use strict';
  const C = window.RadarCalc;
  const root = document.querySelector('[data-flight]');
  if (!C || !root) return;
  const T = window.T || ((x) => x);
  const LOC = document.documentElement.lang || 'fr';
  const fmt = (n) => Math.round(n || 0).toLocaleString(LOC);
  const h = (tag, attrs, ...kids) => {
    const n = document.createElement(tag);
    for (const a in (attrs || {})) { if (a.startsWith('on')) n.addEventListener(a.slice(2), attrs[a]); else if (attrs[a] != null && attrs[a] !== false) n.setAttribute(a, attrs[a] === true ? '' : attrs[a]); }
    kids.flat().forEach((c) => c != null && c !== false && n.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c));
    return n;
  };
  const $ = (s) => root.querySelector(s);
  const k = (name) => root.querySelector('[data-k="' + name + '"]');
  const num = (name, def) => { const el = k(name); const v = el ? parseFloat(el.value) : NaN; return isNaN(v) ? (def || 0) : v; };
  const str = (name) => { const el = k(name); return el ? el.value.trim() : ''; };
  const STORE = 'radar.flight.v1';
  const SHIPS = [202, 203, 219, 204, 205, 206, 207, 215, 211, 213, 218, 214, 209, 208, 210];
  const CARGO = [202, 203];
  const COMBAT = [204, 205, 206, 207, 215, 211, 213, 218, 219];   // + recycleur pour le Général ; pas l'étoile de la mort

  // ------------------------------------------------------------ Univers
  const uniSel = root.querySelector('[data-uni]');
  const uni = () => {
    const o = uniSel ? uniSel.selectedOptions[0] : null;
    const d = o ? o.dataset : {};
    return { id: uniSel ? uniSel.value : '', war: +d.fleet || 1, peace: +(d.fleetPeace || d.fleet) || 1, hold: +(d.fleetHold || d.fleetPeace || d.fleet) || 1,
      galaxies: +d.gal || 9, systems: +d.sys || 499, donutGalaxy: d.dg !== '0', donutSystem: d.ds !== '0', deut: d.deut != null && d.deut !== '' ? +d.deut : 1 };
  };

  // ------------------------------------------------------------ Vaisseaux
  const grid = $('[data-ships]');
  SHIPS.forEach((id) => grid.appendChild(h('label', {}, T(C.name(id)), h('input', { type: 'number', min: '0', step: '1', 'data-ship': id, inputmode: 'numeric', placeholder: '0' }))));
  const fleet = () => {
    const o = {};
    root.querySelectorAll('[data-ship]').forEach((i) => { const v = parseInt(String(i.value).replace(/\D/g, ''), 10); if (v > 0) o[i.dataset.ship] = v; });
    return o;
  };

  // ------------------------------------------------------------ Formules
  const P = () => ({
    comb: num('combustion'), imp: num('impulse'), hyp: num('hyperspace'), hyperTech: num('hypertech'),
    cls: str('cls'), clsPct: num('clsPct', 100) / 100, genFuel: num('genFuel', 25) / 100, ally: str('ally'),
    lfSpeed: num('lfSpeed') / 100, lfCargo: num('lfCargo') / 100, lfFuel: num('lfFuel') / 100, force: num('forceSpeed')
  });
  /** Propulsion utilisée et vitesse de base (avec les changements de propulsion du jeu). */
  function drive(id, p) {
    const base = C.UNITS[id][6];
    switch (+id) {
      case 202: return p.imp >= 5 ? ['imp', 10000] : ['comb', base];
      case 209: return p.hyp >= 15 ? ['hyp', 6000] : p.imp >= 17 ? ['imp', 4000] : ['comb', base];
      case 211: return p.hyp >= 8 ? ['hyp', 5000] : ['imp', base];
      case 203: case 204: case 210: return ['comb', base];
      case 205: case 206: case 208: return ['imp', base];
      default: return ['hyp', base];
    }
  }
  const DRIVE = { comb: 0.1, imp: 0.2, hyp: 0.3 };
  function speedOf(id, p) {
    const [d, base] = drive(id, p);
    const lvl = d === 'comb' ? p.comb : d === 'imp' ? p.imp : p.hyp;
    let bonus = lvl * DRIVE[d] + p.lfSpeed;
    if (p.cls === 'collector' && CARGO.includes(+id)) bonus += 1 * p.clsPct;
    if (p.cls === 'general' && (COMBAT.includes(+id) || +id === 209)) bonus += 1 * p.clsPct;
    if (p.ally === 'trader' && CARGO.includes(+id)) bonus += 0.1;
    if (p.ally === 'warrior' && +id !== 210) bonus += 0.1;
    return Math.floor(base * (1 + bonus));
  }
  function fuelBase(id, p) {
    if (+id === 202 && p.imp >= 5) return 20;
    if (+id === 209 && p.hyp >= 15) return 900;
    if (+id === 209 && p.imp >= 17) return 600;
    return C.UNITS[id][7];
  }
  function cargoOf(f, p) {
    let c = 0;
    for (const id in f) {
      let m = 1 + 0.05 * p.hyperTech + p.lfCargo;
      if (p.cls === 'collector' && CARGO.includes(+id)) m += 0.25 * p.clsPct;
      if (p.cls === 'general' && (+id === 209 || +id === 219)) m += 0.2 * p.clsPct;
      c += C.UNITS[id][8] * m * f[id];
    }
    return Math.floor(c);
  }
  const dist = (a, b, U) => C.distance(a, b, U);
  const missionFactor = (U) => ({ war: U.war, peace: U.peace, hold: U.hold })[str('mission')] || U.war;
  /** Durée en secondes (formule du jeu, arrondie). */
  const durOf = (d, v, pct, fs) => Math.round((10 + 35000 / (pct / 10) * Math.sqrt(10 * d / Math.max(1, v))) / Math.max(1, fs));
  function fuelOf(f, p, d, dur, fs, U) {
    let total = 0;
    for (const id in f) {
      const sv = 35000 / Math.max(1, dur * fs - 10) * Math.sqrt(d * 10 / Math.max(1, speedOf(id, p)));
      total += fuelBase(id, p) * f[id] * d / 35000 * Math.pow(sv / 10 + 1, 2);
    }
    let mult = U.deut * (1 - p.lfFuel);
    if (p.cls === 'general') mult *= 1 - p.genFuel;
    return Math.round(total * mult) + 1;
  }
  const steps = (p) => { const a = [], st = p.cls === 'general' ? 5 : 10; for (let s = 100; s >= st; s -= st) a.push(s); return a; };

  // ------------------------------------------------------------ Heures
  const pad = (n) => String(n).padStart(2, '0');
  const toLocalInput = (ms) => { const d = new Date(ms); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()); };
  const fromInput = (name) => { const v = str(name); if (!v) return 0; const t = new Date(v).getTime(); return isNaN(t) ? 0 : t; };
  const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
  const clock = (ms, ref) => {
    const d = new Date(ms);
    const t = pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
    return sameDay(ms, ref || Date.now()) ? t : d.toLocaleDateString(LOC, { weekday: 'short', day: 'numeric' }) + ' ' + t;
  };
  const fmtDur = (s) => {
    s = Math.max(0, Math.round(s));
    const d = Math.floor(s / 86400), hh = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
    return (d ? d + T('j') + ' ' : '') + (d || hh ? hh + 'h ' : '') + pad(m) + 'm ' + pad(sec) + 's';
  };
  const until = (ms) => { const s = Math.round((ms - Date.now()) / 1000); return s < 0 ? T('passé de') + ' ' + fmtDur(-s) : T('dans') + ' ' + fmtDur(s); };
  const departAt = () => fromInput('depart') || Date.now();
  const liveDepart = () => !fromInput('depart');

  // ------------------------------------------------------------ Calcul principal
  let ctx = null;
  function compute() {
    const U = uni(), p = P();
    const a = C.parseCoords(str('from')), b = C.parseCoords(str('to'));
    k('from').classList.toggle('bad', !a); k('to').classList.toggle('bad', !b);
    let f = fleet();
    const empty = !Object.keys(f).length;
    if (empty) f = { 202: 1 };
    let v = Infinity, slowId = 0;
    for (const id in f) { const s = speedOf(id, p); if (s < v) { v = s; slowId = +id; } }
    if (p.force > 0) v = p.force;
    const fs = missionFactor(U);
    const d = a && b ? dist(a, b, U) : 0;
    ctx = { U, p, a, b, f, empty, v, slowId, fs, d, cargo: cargoOf(f, p) };
    return ctx;
  }
  const flightAt = (pct, d) => { const t = durOf(d == null ? ctx.d : d, ctx.v, pct, ctx.fs); return { pct, t, fuel: fuelOf(ctx.f, ctx.p, d == null ? ctx.d : d, t, ctx.fs, ctx.U) }; };

  // ------------------------------------------------------------ Rendus
  const table = (head, rows, cls) => h('div', { class: 'table-wrap' }, h('table', { class: 'fly-table ' + (cls || '') },
    h('thead', {}, h('tr', {}, head.map((x, i) => h('th', { class: i ? 'n' : '' }, x)))),
    h('tbody', {}, rows)));

  function drawSide() {
    const c = ctx, U = c.U;
    $('[data-route]').textContent = c.a && c.b ? str('from') + ' → ' + str('to') : '';
    $('[data-dist]').textContent = c.a && c.b ? T('Distance') + ' ' + fmt(c.d) + ' · ' + T('vitesse des flottes') + ' ×' + c.fs : T('Coordonnées attendues : G:SSS:P (position 16 pour une expédition).');
    $('[data-fleetsum]').textContent = (c.empty ? T('Aucun vaisseau saisi : calcul pour 1 petit transporteur.') + ' ' : '')
      + T('Vitesse') + ' ' + fmt(c.v) + (c.p.force > 0 ? ' (' + T('imposée') + ')' : ' (' + T(C.name(c.slowId)) + ')') + ' · ' + T('fret') + ' ' + fmt(c.cargo);
    $('[data-unisum]').textContent = T('Flottes') + ' : ' + T('guerre') + ' ×' + U.war + ' · ' + T('paix') + ' ×' + U.peace + ' · ' + T('stationnement') + ' ×' + U.hold
      + ' · ' + T('deutérium') + ' ×' + String(U.deut).replace('.', ',') + ' · ' + U.galaxies + ' ' + T('galaxies') + ', ' + U.systems + ' ' + T('systèmes') + (U.donutGalaxy || U.donutSystem ? ' · ' + T('circulaire') : '');
    // Vitesse de chaque vaisseau (le plus lent en surbrillance)
    const box = $('[data-shipspeeds]');
    box.replaceChildren(...SHIPS.map((id) => h('div', { class: 'fly-sp' + (c.f[id] ? ' on' : '') + (id === c.slowId && c.p.force <= 0 ? ' slow' : '') },
      h('span', {}, T(C.name(id))), h('b', {}, fmt(speedOf(id, c.p))))));
    root.querySelectorAll('[data-show]').forEach((el) => { el.hidden = !el.dataset.show.split(' ').includes(c.p.cls); });
  }

  let chosen = 100;
  function drawSpeeds() {
    const c = ctx, panel = $('[data-fpanel="speeds"]');
    if (!c.a || !c.b) { panel.replaceChildren(h('p', { class: 'bad' }, T('Coordonnées attendues : G:SSS:P (position 16 pour une expédition).'))); return; }
    const dep = departAt(), now = Date.now();
    const rows = steps(c.p).map((pct) => {
      const r = flightAt(pct);
      const arr = dep + r.t * 1000, back = dep + 2 * r.t * 1000;
      return h('tr', { class: pct === chosen ? 'sel' : '', 'data-pct': pct, tabindex: '0', title: T('Choisir cette vitesse pour les autres onglets') },
        h('td', {}, h('b', {}, pct + ' %')), h('td', { class: 'n' }, fmtDur(r.t)), h('td', { class: 'n' }, clock(arr, now)), h('td', { class: 'n' }, clock(back, now)),
        h('td', { class: 'n' }, fmt(r.fuel)), h('td', { class: 'n ' + (c.cargo - r.fuel < 0 ? 'bad' : '') }, fmt(c.cargo - r.fuel)));
    });
    panel.replaceChildren(
      h('p', { class: 'small muted' }, liveDepart() ? T('Départ maintenant : les heures avancent en direct.') : T('Départ le') + ' ' + clock(dep, now) + '.'),
      table([T('Vitesse'), T('Aller'), T('Arrivée'), T('Retour'), T('Deutérium'), T('Fret restant')], rows, 'pick'));
  }

  function drawArrive() {
    const c = ctx, out = $('[data-out-arrive]');
    if (!c.a || !c.b) { out.replaceChildren(); return; }
    const want = fromInput('wantArr');
    if (!want) { out.replaceChildren(h('p', { class: 'small muted' }, T('Indique l\'heure d\'arrivée voulue (attaque groupée, défense, interception) : chaque vitesse donne l\'heure de départ à respecter.'))); return; }
    const now = Date.now();
    const list = steps(c.p).map((pct) => { const r = flightAt(pct); return Object.assign(r, { dep: want - r.t * 1000 }); });
    const best = list.filter((r) => r.dep >= now).sort((x, y) => x.dep - y.dep)[0];
    const last = list[0];   // 100 % : le départ le plus tardif
    out.replaceChildren(
      best ? h('p', { class: 'fly-hint' }, T('Le moins cher encore possible') + ' : ' + T('départ à') + ' ', h('b', {}, clock(best.dep, now)), ' (' + until(best.dep) + ') ' + T('à') + ' ' + best.pct + ' % · ' + fmt(best.fuel) + ' ' + T('deutérium'))
        : h('p', { class: 'bad' }, T('Trop tard : même à 100 % la flotte arriverait après l\'heure voulue.')),
      best && last.dep >= now && last.pct !== best.pct ? h('p', { class: 'small muted' }, T('Dernier départ possible') + ' : ' + clock(last.dep, now) + ' (' + until(last.dep) + ') ' + T('à') + ' 100 %') : null,
      table([T('Vitesse'), T('Aller'), T('Départ à'), T('Compte à rebours'), T('Deutérium')], list.map((r) => h('tr', { class: r.dep < now ? 'gone' : (best && r.pct === best.pct ? 'sel' : '') },
        h('td', {}, h('b', {}, r.pct + ' %')), h('td', { class: 'n' }, fmtDur(r.t)), h('td', { class: 'n' }, clock(r.dep, now)),
        h('td', { class: 'n ' + (r.dep < now ? 'bad' : '') }, until(r.dep)), h('td', { class: 'n' }, fmt(r.fuel))))));
  }

  /** Fleetsave : toutes les cibles (lune/débris, positions, systèmes, galaxies) et vitesses dont le retour tombe dans la tolérance. */
  function drawSave() {
    const c = ctx, out = $('[data-out-save]');
    if (!c.a) { out.replaceChildren(); return; }
    const want = fromInput('wantRet');
    if (!want) { out.replaceChildren(h('p', { class: 'small muted' }, T('Indique l\'heure à laquelle ta flotte doit être rentrée : Radar cherche les cibles et les vitesses qui la ramènent à cette heure, le moins cher d\'abord.'))); return; }
    const dep = departAt(), tol = Math.max(0, num('tol', 5)) * 60000, scope = str('scope'), U = c.U, a = c.a;
    const cands = [];
    const add = (label, d) => steps(c.p).forEach((pct) => {
      const t = durOf(d, c.v, pct, c.fs), ret = dep + 2 * t * 1000;
      if (Math.abs(ret - want) <= tol) cands.push({ label, d, pct, t, ret, err: ret - want });
    });
    add(T('Lune ou champ de débris') + ' (' + a.join(':') + ')', 5);
    for (let pos = 1; pos <= 16; pos++) if (pos !== a[2]) add(a[0] + ':' + a[1] + ':' + pos, 1000 + 5 * Math.abs(pos - a[2]));
    if (scope !== 'pos') {
      const half = U.donutSystem ? Math.floor(U.systems / 2) : U.systems - 1;
      for (let ds = 1; ds <= half; ds++) {
        const s1 = a[1] - ds, s2 = a[1] + ds;
        const w = (s) => U.donutSystem ? ((s - 1 + U.systems) % U.systems) + 1 : s;
        const opts = [s1, s2].filter((s) => U.donutSystem || (s >= 1 && s <= U.systems)).map(w);
        if (opts.length) add([...new Set(opts)].map((s) => a[0] + ':' + s).join(' / '), 2700 + 95 * ds);
      }
    }
    if (scope === 'all') {
      const half = U.donutGalaxy ? Math.floor(U.galaxies / 2) : U.galaxies - 1;
      for (let dg = 1; dg <= half; dg++) {
        const w = (g) => U.donutGalaxy ? ((g - 1 + U.galaxies) % U.galaxies) + 1 : g;
        const opts = [a[0] - dg, a[0] + dg].filter((g) => U.donutGalaxy || (g >= 1 && g <= U.galaxies)).map(w);
        if (opts.length) add(T('galaxie') + ' ' + [...new Set(opts)].join(' / '), 20000 * dg);
      }
    }
    cands.forEach((x) => { x.fuel = fuelOf(c.f, c.p, x.d, x.t, c.fs, U); });
    cands.sort((x, y) => x.fuel - y.fuel || Math.abs(x.err) - Math.abs(y.err));
    const shown = cands.slice(0, 40), now = Date.now();
    if (!shown.length) { out.replaceChildren(h('p', { class: 'bad' }, T('Aucune cible ne ramène la flotte dans la tolérance : élargis-la ou change l\'heure voulue.'))); return; }
    out.replaceChildren(
      h('p', { class: 'small muted' }, fmt(cands.length) + ' ' + T('possibilités') + (cands.length > shown.length ? ', ' + T('les 40 moins chères') : '') + ' · ' + T('départ') + ' ' + clock(dep, now) + ' · ' + T('vitesse des flottes de la mission choisie') + ' ×' + c.fs),
      table([T('Cible'), T('Vitesse'), T('Aller'), T('Retour'), T('Décalage'), T('Deutérium'), ''], shown.map((x) => h('tr', {},
        h('td', {}, x.label), h('td', { class: 'n' }, h('b', {}, x.pct + ' %')), h('td', { class: 'n' }, fmtDur(x.t)), h('td', { class: 'n' }, clock(x.ret, now)),
        h('td', { class: 'n' }, (x.err >= 0 ? '+' : '−') + fmtDur(Math.abs(x.err) / 1000)), h('td', { class: 'n' }, fmt(x.fuel)),
        h('td', { class: 'n' }, h('button', { type: 'button', class: 'mini', onclick: () => aim(x) }, T('Viser')))))));
  }
  function aim(x) {
    const m = /^(\d+):(\d+)(?::(\d+))?/.exec(x.label.replace(/^[^\d]*/, ''));
    if (x.d === 5) k('to').value = ctx.a.join(':');
    else if (m) k('to').value = m[3] ? m[0] : m[1] + ':' + m[2] + ':' + ctx.a[2];
    else { const g = (/(\d+)/.exec(x.label) || [])[1]; if (g) k('to').value = g + ':' + ctx.a[1] + ':' + ctx.a[2]; }
    chosen = x.pct; tab('speeds'); update();
  }

  function drawRecall() {
    const c = ctx, out = $('[data-out-recall]');
    if (!c.a || !c.b) { out.replaceChildren(); return; }
    const dep = departAt(), r = flightAt(chosen), arr = dep + r.t * 1000, now = Date.now();
    const lines = [h('p', { class: 'small muted' }, T('Vol à') + ' ' + chosen + ' % ' + T('(choisis la vitesse dans l\'onglet Vitesses)') + ' · ' + T('départ') + ' ' + clock(dep, now) + ' · ' + T('arrivée') + ' ' + clock(arr, now))];
    const at = fromInput('recallAt'), want = fromInput('recallRet');
    if (at) {
      if (at <= dep) lines.push(h('p', { class: 'bad' }, T('Le rappel doit être après le départ.')));
      else if (at >= arr) lines.push(h('p', { class: 'bad' }, T('La flotte est déjà arrivée à cette heure : plus de rappel possible pendant l\'aller.')));
      else lines.push(h('p', { class: 'fly-hint' }, T('Rappelée à') + ' ' + clock(at, now) + ' → ' + T('de retour à') + ' ', h('b', {}, clock(at + (at - dep), now)), ' (' + until(at + (at - dep)) + ')'));
    }
    if (want) {
      const rc = dep + (want - dep) / 2;
      if (want <= dep) lines.push(h('p', { class: 'bad' }, T('Le retour voulu doit être après le départ.')));
      else if (rc >= arr) lines.push(h('p', { class: 'bad' }, T('Trop loin : il faudrait rappeler après l\'arrivée. Retour normal à') + ' ' + clock(dep + 2 * r.t * 1000, now) + '.'));
      else lines.push(h('p', { class: 'fly-hint' }, T('Pour revenir à') + ' ' + clock(want, now) + ', ' + T('rappelle à') + ' ', h('b', {}, clock(rc, now)), ' (' + until(rc) + ')'));
    }
    if (!at && !want) lines.push(h('p', { class: 'small muted' }, T('Une flotte rappelée met pour revenir le temps déjà passé en vol. Indique l\'heure du rappel, ou l\'heure de retour voulue.')));
    out.replaceChildren(...lines);
  }

  // ------------------------------------------------------------ Onglets, sauvegarde, partage
  let cur = 'speeds';
  function tab(name) {
    cur = name;
    root.querySelectorAll('[data-ftab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.ftab === name)));
    root.querySelectorAll('[data-fpanel]').forEach((p) => { p.hidden = p.dataset.fpanel !== name; });
    draw();
  }
  root.querySelectorAll('[data-ftab]').forEach((b) => b.addEventListener('click', () => tab(b.dataset.ftab)));
  $('[data-fpanel="speeds"]').addEventListener('click', (e) => { const tr = e.target.closest('tr[data-pct]'); if (tr) { chosen = +tr.dataset.pct; draw(); } });
  $('[data-fpanel="speeds"]').addEventListener('keydown', (e) => { const tr = e.target.closest('tr[data-pct]'); if (tr && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); chosen = +tr.dataset.pct; draw(); } });

  function draw() {
    drawSide();
    if (cur === 'speeds') drawSpeeds(); else if (cur === 'arrive') drawArrive(); else if (cur === 'save') drawSave(); else drawRecall();
  }
  function state() {
    const o = { ships: fleet(), chosen };
    root.querySelectorAll('[data-k]').forEach((el) => { o[el.dataset.k] = el.value; });
    if (uniSel) o.uni = uniSel.value;
    return o;
  }
  function apply(o) {
    if (!o) return;
    root.querySelectorAll('[data-k]').forEach((el) => { if (o[el.dataset.k] != null) el.value = o[el.dataset.k]; });
    root.querySelectorAll('[data-ship]').forEach((i) => { i.value = o.ships && o.ships[i.dataset.ship] ? o.ships[i.dataset.ship] : ''; });
    if (o.chosen) chosen = +o.chosen || 100;
  }
  const save = () => { try { const s = state(); ['depart', 'wantArr', 'wantRet', 'recallAt', 'recallRet'].forEach((x) => { delete s[x]; }); localStorage.setItem(STORE, JSON.stringify(s)); } catch (e) {} };
  let pending = 0;
  function update() { compute(); draw(); clearTimeout(pending); pending = setTimeout(save, 300); }

  try {
    const s = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (s) { const keepUni = uniSel && uniSel.value; apply(s); if (uniSel && !keepUni && s.uni != null) uniSel.value = s.uni; }
  } catch (e) {}
  // Lien partagé ou envoyé par l'extension : #from=1:2:3&to=1:4:5&f=202:10,203:5&m=war
  if (location.hash.length > 1) {
    const q = new URLSearchParams(location.hash.slice(1));
    if (q.get('s')) { try { apply(JSON.parse(decodeURIComponent(escape(atob(q.get('s')))))); } catch (e) {} }
    if (q.get('from')) k('from').value = q.get('from');
    if (q.get('to')) k('to').value = q.get('to');
    if (q.get('m') && ['war', 'peace', 'hold'].includes(q.get('m'))) k('mission').value = q.get('m');
    if (q.get('f')) { root.querySelectorAll('[data-ship]').forEach((i) => { i.value = ''; }); q.get('f').split(',').forEach((pr) => { const [id, n] = pr.split(':'); const el = root.querySelector('[data-ship="' + id + '"]'); if (el) el.value = n; }); }
  }

  root.addEventListener('input', (e) => { if (e.target.matches('input, select')) update(); });
  root.addEventListener('change', (e) => { if (e.target.matches('select, input[type="datetime-local"]')) update(); });
  $('[data-act="swap"]').addEventListener('click', () => { const x = k('from').value; k('from').value = k('to').value; k('to').value = x; update(); });
  $('[data-act="clear"]').addEventListener('click', () => { root.querySelectorAll('[data-ship]').forEach((i) => { i.value = ''; }); update(); });
  $('[data-act="share"]').addEventListener('click', (e) => {
    const url = location.origin + location.pathname + location.search + '#s=' + btoa(unescape(encodeURIComponent(JSON.stringify(state()))));
    history.replaceState(null, '', url);
    const b = e.currentTarget, was = b.textContent;
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => { b.textContent = T('Lien copié'); setTimeout(() => { b.textContent = was; }, 1400); });
  });
  // Préremplit les heures voulues avec « maintenant + 1 h » au premier clic sur un champ vide
  root.querySelectorAll('input[type="datetime-local"]').forEach((el) => el.addEventListener('focus', () => {
    if (el.value || el.dataset.k === 'depart') return;
    // Valeur de départ utile : arrivée possible à 100 %, retour normal, rappel à mi-chemin (+ marge), arrondie à la minute
    const t = ctx && ctx.a && ctx.b ? flightAt(100).t * 1000 : 3600e3, dep = departAt();
    const at = { wantArr: dep + t + 15 * 60e3, wantRet: dep + 2 * t + 30 * 60e3, recallAt: dep + t / 2, recallRet: dep + t }[el.dataset.k] || Date.now() + 3600e3;
    el.value = toLocalInput(Math.ceil(at / 60000) * 60000);
  }));

  // Horloge et heures en direct (départ « maintenant »)
  const clk = $('[data-clock]');
  clk.textContent = '🕒 ' + clock(Date.now());
  setInterval(() => {
    clk.textContent = '🕒 ' + clock(Date.now());
    // L'onglet fleetsave n'est pas redessiné chaque seconde (ses boutons « Viser » resteraient insaisissables)
    if (cur === 'save') { drawSide(); return; }
    if (liveDepart() || cur === 'arrive' || cur === 'recall') draw();
  }, 1000);
  update();
})();
