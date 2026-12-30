/* Radar Galactique — interface des outils. Les calculs sont dans calc.js (RadarCalc). */
(function () {
  'use strict';
  const U = (k) => (window.RGNum ? window.RGNum.u(k) : ({ G: '\u00a0Md', M: '\u00a0M', k: '\u00a0k', pct: '\u202f%' })[k]);
  const LOC = document.documentElement.lang || 'fr';
  const C = window.RadarCalc;
  const form = document.querySelector('[data-tool]');
  if (!C || !form) return;
  const tool = form.dataset.tool;
  const out = form.querySelector('[data-out]');
  const k = (name) => form.querySelector('[data-k="' + name + '"]');
  const num = (name, d) => { const el = k(name); const v = el ? parseFloat(el.value) : NaN; return isNaN(v) ? (d || 0) : v; };
  const str = (name) => { const el = k(name); return el ? el.value.trim() : ''; };
  const fmt = C.fmt;
  const h = (tag, attrs, ...kids) => {
    const n = document.createElement(tag);
    for (const a in (attrs || {})) { if (a === 'class') n.className = attrs[a]; else n.setAttribute(a, attrs[a]); }
    kids.flat().forEach((c) => n.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c));
    return n;
  };
  const table = (head, rows) => h('div', { class: 'table-wrap' }, h('table', { class: 't' },
    h('thead', {}, h('tr', {}, head.map((t, i) => h('th', { scope: 'col', class: i ? 'num' : '' }, t)))),
    h('tbody', {}, rows.map((r) => h('tr', {}, r.map((c, i) => i ? h('td', { class: 'num' }, c) : h('th', { scope: 'row' }, c)))))));
  const show = (...nodes) => { out.innerHTML = ''; nodes.forEach((n) => out.appendChild(n)); out.hidden = false; out.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); };
  form.addEventListener('submit', (e) => e.preventDefault());

  // Réglages de l'univers choisi
  const uniSel = form.querySelector('[data-uni]');
  const uni = () => {
    const o = uniSel ? uniSel.selectedOptions[0] : null;
    const d = o ? o.dataset : {};
    return { id: uniSel ? uniSel.value : '', fleet: +d.fleet || 1, fleetPeace: +(d.fleetPeace || d.fleet) || 1, eco: +d.eco || 1,
      galaxies: +d.gal || 9, systems: +d.sys || 499, donutGalaxy: d.dg !== '0', donutSystem: d.ds !== '0',
      df: d.df != null ? +d.df : 0.3, dfd: +d.dfd || 0, deut: d.deut != null ? +d.deut : 1, top: +d.top || 0 };
  };

  // Grilles d'unités
  const STORE = 'radar.tools.v2.' + tool;
  form.querySelectorAll('[data-units]').forEach((grid) => {
    const ids = grid.dataset.units === 'def' ? C.DEF_IDS : C.SHIP_IDS.concat(grid.dataset.side === 'd' ? [212, 217] : []);
    ids.forEach((id) => {
      const lab = h('label', {}, C.name(id), h('input', { type: 'number', min: '0', step: '1', 'data-unit': id, 'data-side': grid.dataset.side, inputmode: 'numeric' }));
      grid.appendChild(lab);
    });
  });
  const units = (side) => {
    const o = {};
    form.querySelectorAll('[data-unit][data-side="' + side + '"]').forEach((i) => { const v = parseInt(i.value, 10); if (v > 0) o[i.dataset.unit] = (o[i.dataset.unit] || 0) + v; });
    return o;
  };

  // Mémorise la saisie entre deux visites, et lit les données transmises par l'extension (#a=204:10,206:5&d=401:20&r=m,c,d)
  const save = () => { try { const v = {}; form.querySelectorAll('input,select,textarea').forEach((i, n) => { if (i.type !== 'button') v[n] = i.value; }); localStorage.setItem(STORE, JSON.stringify(v)); } catch (e) {} };
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (saved) form.querySelectorAll('input,select,textarea').forEach((i, n) => { if (saved[n] != null && !(i.matches('[data-uni]') && i.value)) i.value = saved[n]; });
  } catch (e) {}
  if (location.hash.length > 1) {
    const p = new URLSearchParams(location.hash.slice(1));
    const fill = (side, s) => (s || '').split(',').forEach((pair) => { const [id, n] = pair.split(':'); const el = form.querySelector('[data-unit="' + id + '"][data-side="' + side + '"]'); if (el) el.value = n; });
    if (p.has('a')) { form.querySelectorAll('[data-unit]').forEach((i) => { i.value = ''; }); fill('a', p.get('a')); fill('d', p.get('d')); }
    const lv = (pre, v) => { const [w, sh, ar] = String(v || '').split(','); if (k(pre + '-weapons')) { k(pre + '-weapons').value = w || 0; k(pre + '-shield').value = sh || 0; k(pre + '-armor').value = ar || 0; } };
    if (p.has('ta')) lv('a', p.get('ta'));
    if (p.has('td')) lv('d', p.get('td'));
    if (p.has('r')) { const [m, c, d] = p.get('r').split(','); if (k('metal')) k('metal').value = m || 0; if (k('crystal')) k('crystal').value = c || 0; if (k('deut')) k('deut').value = d || 0; }
    ['from', 'to', 'home'].forEach((x) => { if (p.has(x) && k(x)) k(x).value = p.get(x); });
    if (p.get('dn') && k('d-name')) k('d-name').value = p.get('dn');
    if (p.get('lp') && k('ratio')) k('ratio').value = p.get('lp');
  }
  if (uniSel && k('top') && !num('top')) k('top').value = uni().top || 0;
  if (uniSel && k('top')) uniSel.addEventListener('change', () => { k('top').value = uni().top || 0; });

  const reset = form.querySelector('[data-reset]');
  if (reset) reset.addEventListener('click', () => { form.querySelectorAll('[data-unit]').forEach((i) => { i.value = ''; }); out.hidden = true; save(); });

  const run = {};

  // ---------------------------------------------------------------- Simulateur
  const SCRIPT = document.currentScript || document.querySelector('script[data-worker]');
  const WORKER_URL = SCRIPT && SCRIPT.dataset.worker, CALC_URL = SCRIPT && SCRIPT.dataset.calc;
  let worker = null;
  /** Lance la simulation hors de la page ; sans Worker disponible, la fait sur place. */
  const simulateAsync = (opts, onProgress) => new Promise((resolve, reject) => {
    if (!window.Worker || !WORKER_URL) { resolve(C.simulate(opts)); return; }
    if (worker) worker.terminate();
    worker = new Worker(WORKER_URL);
    worker.onmessage = (e) => {
      if (e.data.progress != null) onProgress(e.data.progress);
      else if (e.data.error) { reject(new Error(e.data.error)); worker.terminate(); worker = null; }
      else { resolve(e.data.result); worker.terminate(); worker = null; }
    };
    worker.onerror = (e) => { worker = null; try { resolve(C.simulate(opts)); } catch (x) { reject(x); } e.preventDefault(); };
    worker.postMessage({ calcUrl: new URL(CALC_URL, location.href).href, opts });
  });
  const tech = (pre) => ({ weapons: num(pre + '-weapons'), shield: num(pre + '-shield'), armor: num(pre + '-armor') });
  const kpi = (label, value, sub, cls) => h('div', { class: 'kpi' }, h('span', { class: 'label' }, label), h('span', { class: 'value' + (cls ? ' ' + cls : '') }, value), sub ? h('span', { class: 'sub' }, sub) : h('span'));
  const short = (n) => window.RadarReport ? window.RadarReport.short(n, (LOC || 'fr').slice(0, 2)) : fmt(n);

  run.sim = async () => {
    const UNI = uni();
    const A = units('a'), D = units('d');
    if (!C.unitCount(A)) { show(h('p', { class: 'bad' }, 'Ajoute au moins une unité à l\'attaquant.')); return; }
    const runs = Math.max(1, Math.min(1000, num('runs', 100)));
    const size = C.unitCount(A) + C.unitCount(D);
    if (size > 3000000) { show(h('p', { class: 'bad' }, 'Plus de 3 millions d\'unités : réduis la flotte.')); return; }
    const bar = h('div', { class: 'sim-progress' }, h('span', { style: 'width:0%' }));
    show(h('p', { class: 'muted' }, 'Simulation en cours…'), bar);
    const t0 = performance.now();
    const r = await simulateAsync({
      attacker: { units: A, tech: tech('a') }, defender: { units: D, tech: tech('d') },
      runs, seed: (Date.now() & 0x7fffffff) || 1, debrisFactor: UNI.df, debrisFactorDef: UNI.dfd, defRebuild: num('rebuild', 70) / 100
    }, (p) => { bar.firstChild.style.width = Math.round(p * 100) + '%'; });
    const ms = Math.round(performance.now() - t0);

    // Butin : fret des survivants, et ce qu'il manquerait pour tout emporter
    const surv = {}; for (const id in r.survivorsA) surv[id] = Math.floor(r.survivorsA[id]);
    const cap = C.cargo(surv, num('a-hyper'));
    const res = { metal: num('metal'), crystal: num('crystal'), deuterium: num('deut') };
    const ratio = num('ratio', 50) / 100;
    const loot = C.plunder(res, cap, ratio);
    const full = C.plunder(res, 1e18, ratio);
    const missing = Math.max(0, full.total - loot.total);
    const pWin = r.winPct.attacker / 100;

    // Trajet facultatif : deutérium aller-retour
    let fuel = 0, flight = null;
    const from = C.parseCoords(str('from')), to = C.parseCoords(str('to'));
    if (from && to) {
      const drives = { combustion: num('combustion'), impulse: num('impulse'), hyperspace: num('hyperspace') };
      const d = C.distance(from, to, UNI), sp = C.slowest(A, drives), pct = num('speed', 100);
      const dur = C.duration(d, sp, pct, UNI.fleet);
      fuel = 2 * C.fuel(A, drives, d, dur, UNI.fleet, UNI.deut);
      flight = C.fmtDuration(dur);
    }
    const debrisTotal = r.debris.metal + r.debris.crystal;
    const profit = loot.total * pWin + debrisTotal - r.costA.total - fuel;

    const rowsFor = (start, loss, min, max) => Object.keys(start).map((id) => {
      const lost = loss[id] || 0;
      return [C.name(id), fmt(start[id]), fmt(lost), min[id] === max[id] ? fmt(min[id] || 0) : fmt(min[id] || 0) + ' – ' + fmt(max[id] || 0), fmt(start[id] - lost)];
    });
    const head = ['Unité', 'Engagées', 'Perdues (moy.)', 'Perdues (min – max)', 'Restantes (moy.)'];
    const odds = h('div', { class: 'sim-odds', role: 'img', 'aria-label': 'Attaquant ' + r.winPct.attacker + ' %, égalité ' + r.winPct.draw + ' %, défenseur ' + r.winPct.defender + U('pct') },
      ...[['a', r.winPct.attacker, 'Attaquant'], ['n', r.winPct.draw, 'Égalité'], ['d', r.winPct.defender, 'Défenseur']].filter((x) => x[1] > 0)
        .map(([c, v, l]) => h('span', { class: 'o-' + c, style: 'flex:' + v }, v >= 30 ? l + ' ' + v + U('pct') : v + U('pct'))));
    const hist = h('div', { class: 'sim-hist', 'aria-label': 'Nombre de tours' }, ...r.roundHist.slice(1).map((n, i) => h('div', { class: 'hb' },
      h('span', { class: 'bar', style: 'height:' + Math.max(n ? 4 : 0, Math.round(100 * n / runs)) + '%' }), h('span', { class: 'lb' }, String(i + 1)))));
    const verdict = r.winPct.attacker >= 90 ? ['good', 'Attaque sûre'] : r.winPct.attacker >= 50 ? ['warn', 'Attaque risquée'] : ['bad', 'Attaque déconseillée'];

    try {
      localStorage.setItem('radar.lastSim', JSON.stringify({ A, D, r: { winPct: r.winPct, rounds: r.rounds, lossA: r.lossA, lossD: r.lossD, debris: r.debris, moonChance: r.moonChance },
        loot: { metal: Math.round(loot.metal * pWin), crystal: Math.round(loot.crystal * pWin), deuterium: Math.round(loot.deuterium * pWin) },
        techA: tech('a'), techD: tech('d'), names: { a: str('a-name'), d: str('d-name') }, coords: { a: str('from'), d: str('to') }, at: Date.now() }));
    } catch (e) {}

    show(
      h('div', { class: 'sim-head' }, h('span', { class: 'pill ' + verdict[0] }, verdict[1]), h('span', { class: 'muted small' }, r.runs + ' combats simulés en ' + ms + ' ms · ' + r.rounds.toFixed(1) + ' tours en moyenne')),
      odds,
      h('div', { class: 'grid', style: 'margin-top:14px' },
        kpi('Pertes attaquant', short(r.costA.total), short(r.costRangeA.p10) + ' à ' + short(r.costRangeA.p90) + ' dans 8 cas sur 10'),
        kpi('Pertes défenseur', short(r.costD.total), 'défenses reconstruites à ' + num('rebuild', 70) + U('pct')),
        kpi('Champ de débris', short(debrisTotal), fmt(r.recyclers) + ' recycleurs · ' + fmt(Math.ceil(debrisTotal / 10000)) + ' éclaireurs'),
        kpi('Chance de lune', r.moonChance + U('pct'), r.moonChance >= 20 ? 'maximum atteint' : ''),
        kpi('Butin si victoire', short(loot.total), missing > 0 ? 'il manque ' + fmt(C.transportersNeeded(missing, 203, num('a-hyper'))) + ' grands transporteurs pour tout prendre' : 'fret suffisant (' + short(cap) + ')', missing > 0 ? 'warn' : ''),
        kpi('Bilan estimé', (profit >= 0 ? '+' : '−') + short(Math.abs(profit)), fuel ? 'trajet ' + short(fuel) + ' de deutérium (' + flight + ' aller)' : 'sans le deutérium du trajet', profit >= 0 ? 'good' : 'bad')),
      h('div', { class: 'side-by-side', style: 'margin-top:16px' },
        h('div', {}, h('h3', {}, 'Attaquant'), table(head, rowsFor(A, r.lossA, r.minA, r.maxA))),
        h('div', {}, h('h3', {}, 'Défenseur'), Object.keys(D).length ? table(head, rowsFor(D, r.lossD, r.minD, r.maxD)) : h('p', { class: 'muted' }, 'Aucune unité : pillage sans combat.'))),
      h('h3', { style: 'margin-top:16px' }, 'Durée des combats'), hist,
      h('p', { class: 'muted small' }, 'Le jeu tire ses cibles au hasard : chaque combat réel peut s\'écarter de la moyenne. Le bilan compte le butin pondéré par la chance de victoire et tout le champ de débris recyclé.'),
      h('div', { class: 'row' }, h('a', { class: 'btn primary', href: '/outils/convertisseur?depuis=simulateur' + (UNI.id ? '&u=' + UNI.id : '') }, 'Mettre en forme pour Discord ou un forum'))
    );
  };

  // Rapport d'espionnage → défenseur
  const spyBtn = form.querySelector('[data-spy]');
  if (spyBtn && window.RadarReport) spyBtn.addEventListener('click', () => {
    const S = window.RadarReport.parseSpy(str('spy'));
    const outEl = form.querySelector('[data-spy-out]');
    if (!S.found) { outEl.textContent = 'Rien de reconnu dans ce texte.'; outEl.className = 'small bad'; return; }
    form.querySelectorAll('[data-unit][data-side="d"]').forEach((i) => { i.value = S.units[i.dataset.unit] || ''; });
    k('metal').value = S.resources.metal; k('crystal').value = S.resources.crystal; k('deut').value = S.resources.deuterium;
    if (S.tech.weapons != null) k('d-weapons').value = S.tech.weapons;
    if (S.tech.shield != null) k('d-shield').value = S.tech.shield;
    if (S.tech.armor != null) k('d-armor').value = S.tech.armor;
    if (S.name) k('d-name').value = S.name;
    if (S.coords) k('to').value = S.coords;
    const n = Object.keys(S.units).length;
    outEl.className = 'small good';
    outEl.textContent = 'Lu : ' + n + ' type' + (n > 1 ? 's' : '') + ' d\'unités, ' + short(S.resources.metal + S.resources.crystal + S.resources.deuterium) + ' de ressources' + (Object.keys(S.tech).length ? ', technologies' : '') + '.';
    save();
  });
  // Échanger les camps (seuls les vaisseaux passent côté attaquant)
  const swap = form.querySelector('[data-swap]');
  if (swap) swap.addEventListener('click', () => {
    const a = units('a'), d = units('d');
    form.querySelectorAll('[data-unit]').forEach((i) => { i.value = ''; });
    const put = (side, o) => { for (const id in o) { const el = form.querySelector('[data-unit="' + id + '"][data-side="' + side + '"]'); if (el) el.value = o[id]; } };
    put('a', d); put('d', a);
    ['weapons', 'shield', 'armor', 'name'].forEach((t) => { const x = k('a-' + t).value; k('a-' + t).value = k('d-' + t).value; k('d-' + t).value = x; });
    save();
  });
  // Lien partageable : la simulation complète tient dans l'adresse
  const share = form.querySelector('[data-share]');
  if (share) share.addEventListener('click', () => {
    const enc = (o) => Object.keys(o).map((id) => id + ':' + o[id]).join(',');
    const t = (pre) => [num(pre + '-weapons'), num(pre + '-shield'), num(pre + '-armor')].join(',');
    const q = new URLSearchParams({ a: enc(units('a')), d: enc(units('d')), ta: t('a'), td: t('d'), r: [num('metal'), num('crystal'), num('deut')].join(',') });
    const url = location.origin + location.pathname + location.search + '#' + q.toString();
    history.replaceState(null, '', url);
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => { share.textContent = 'Lien copié'; setTimeout(() => { share.textContent = 'Copier le lien'; }, 1400); });
  });

  // ---------------------------------------------------------------- Temps de vol
  run.flight = () => {
    const UNI = uni();
    const a = C.parseCoords(str('from')), b = C.parseCoords(str('to'));
    if (!a || !b) { show(h('p', { class: 'bad' }, 'Coordonnées attendues : G:SSS:P.')); return; }
    const fleet = units('f');
    const techs = { combustion: num('combustion'), impulse: num('impulse'), hyperspace: num('hyperspace'), classBonus: num('classBonus') / 100 };
    if (!C.unitCount(fleet)) fleet[202] = 1;
    const speed = C.slowest(fleet, techs);
    const d = C.distance(a, b, UNI);
    const fs = str('mission') === 'peace' ? UNI.fleetPeace : UNI.fleet;
    const now = Date.now();
    const rows = [];
    for (let p = 100; p >= 10; p -= 10) {
      const t = C.duration(d, speed, p, fs);
      const f = C.fuel(fleet, techs, d, t, fs, UNI.deut);
      const arr = new Date(now + t * 1000), back = new Date(now + 2 * t * 1000);
      rows.push([p + U('pct'), C.fmtDuration(t), fmt(f), arr.toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit' }), back.toLocaleString(LOC, { weekday: 'short', hour: '2-digit', minute: '2-digit' })]);
    }
    show(h('p', {}, 'Distance ' + fmt(d) + ' · vitesse du plus lent ' + fmt(speed) + ' · flotte x' + fs + ' · fret ' + fmt(C.cargo(fleet, num('hyperspace')))),
      table(['Vitesse', 'Durée', 'Deutérium (aller)', 'Arrivée si départ maintenant', 'Retour'], rows));
  };

  // ---------------------------------------------------------------- Butin
  run.loot = () => {
    let res = { metal: num('metal'), crystal: num('crystal'), deuterium: num('deut') };
    const ratio = parseFloat(str('ratio')) || 0.5, hyper = num('hyper');
    const rows = [];
    for (let w = 1; w <= num('waves', 3); w++) {
      const total = Math.floor((res.metal + res.crystal + res.deuterium) * ratio);
      const p = C.plunder(res, total, ratio);
      rows.push(['Vague ' + w, fmt(p.total), fmt(C.transportersNeeded(p.total, 202, hyper)), fmt(C.transportersNeeded(p.total, 203, hyper)), fmt(C.transportersNeeded(p.total, 219, hyper))]);
      res = { metal: res.metal - p.metal, crystal: res.crystal - p.crystal, deuterium: res.deuterium - p.deuterium };
    }
    show(table(['', 'Butin', 'Petits transporteurs', 'Grands transporteurs', 'Éclaireurs'], rows),
      h('p', { class: 'muted small' }, 'Chaque vague prend la part pillable de ce qui reste (production entre deux vagues non comptée).'));
  };

  // ---------------------------------------------------------------- Partage
  const people = form.querySelector('[data-people]');
  const addPerson = (name) => {
    people.appendChild(h('div', { class: 'fields', 'data-person': '' },
      h('label', { class: 'field' }, 'Nom', h('input', { type: 'text', 'data-p': 'name', value: name || '', maxlength: '40' })),
      h('label', { class: 'field' }, 'Valeur engagée', h('input', { type: 'number', 'data-p': 'weight', min: '0', value: '0' })),
      h('label', { class: 'field' }, 'Deutérium dépensé', h('input', { type: 'number', 'data-p': 'fuel', min: '0', value: '0' })),
      h('label', { class: 'field' }, 'Ressources rapportées', h('input', { type: 'number', 'data-p': 'collected', min: '0', value: '0' }))));
  };
  if (people) {
    addPerson('Joueur 1'); addPerson('Joueur 2');
    form.querySelector('[data-add]').addEventListener('click', () => addPerson('Joueur ' + (people.children.length + 1)));
  }
  run.split = () => {
    const list = Array.from(people.querySelectorAll('[data-person]')).map((p) => {
      const v = (n) => p.querySelector('[data-p="' + n + '"]').value;
      return { name: v('name') || '?', weight: +v('weight') || 0, fuel: +v('fuel') || 0, collected: +v('collected') || 0 };
    });
    const res = C.split({ metal: num('metal'), crystal: num('crystal'), deuterium: num('deut') }, list, str('mode'));
    show(table(['Participant', 'Part', 'Métal', 'Cristal', 'Deutérium', 'Doit recevoir (+) ou donner (−)'], res.map((r, i) => {
      const owed = r.metal + r.crystal + r.deuterium - (list[i].collected || 0);
      return [r.name, Math.round(r.share * 100) + U('pct'), fmt(r.metal), fmt(r.crystal), fmt(r.deuterium), (owed >= 0 ? '+' : '−') + fmt(Math.abs(owed))];
    })));
  };

  // ---------------------------------------------------------------- Convertisseur
  run.convert = () => {
    let sim = null;
    const T = window.T || ((x) => x);
    try { sim = JSON.parse(localStorage.getItem('radar.lastSim') || 'null'); } catch (e) {}
    const f = str('format'), att = str('attacker') || T('Attaquant'), def = str('defender') || T('Défenseur'), coords = str('coords');
    const b = (s) => f === 'discord' ? '**' + s + '**' : f === 'bbcode' ? '[b]' + s + '[/b]' : s;
    const lines = [b(T('Combat') + ' ' + att + ' — ' + def) + (coords ? ' [' + coords + ']' : '')];
    if (sim) {
      const list = (u, loss) => Object.keys(u).map((id) => '  ' + T(C.name(id)) + ' : ' + fmt(u[id]) + ' (−' + fmt(loss[id] || 0) + ')').join('\n');
      lines.push('', b(att), list(sim.A, sim.r.lossA), '', b(def), list(sim.D, sim.r.lossD) || '  —', '',
        T('Victoire attaquant') + ' : ' + sim.r.winPct.attacker + U('pct'),
        T('Pertes de l\'attaquant') + ' : ' + fmt(sim.r.costA.total) + ' · ' + T('Pertes du défenseur') + ' : ' + fmt(sim.r.costD.total),
        T('Champ de débris') + ' : ' + fmt(sim.r.debris.metal) + ' ' + T('Métal') + ', ' + fmt(sim.r.debris.crystal) + ' ' + T('Cristal') + ' (' + T('Chance de lune') + ' ' + sim.r.moonChance + ' %)',
        T('Butin') + ' : ' + fmt(sim.loot.total));
    }
    if (str('notes')) lines.push('', str('notes'));
    lines.push('', f === 'bbcode' ? '[i]Radar Galactique · radargalactique.com[/i]' : '— Radar Galactique · radargalactique.com');
    let text = lines.join('\n');
    if (f === 'discord') text = text.replace(/^ {2}/gm, '• ');
    show(h('pre', { class: 'out', 'data-text': '' }, text), sim ? h('span') : h('p', { class: 'muted small' }, 'Aucun combat simulé sur ce navigateur : lance d\'abord le simulateur pour un détail complet.'));
  };
  const copyBtn = form.querySelector('[data-copy-out]');
  if (copyBtn) copyBtn.addEventListener('click', () => { const pre = out.querySelector('[data-text]'); if (pre && navigator.clipboard) navigator.clipboard.writeText(pre.textContent).then(() => { copyBtn.textContent = 'Copié'; setTimeout(() => { copyBtn.textContent = 'Copier'; }, 1200); }); });

  // ---------------------------------------------------------------- Position
  run.position = async () => {
    const UNI = uni();
    const home = C.parseCoords(str('home'));
    if (!UNI.id) { show(h('p', { class: 'bad' }, 'Choisis un univers suivi.')); return; }
    if (!home) { show(h('p', { class: 'bad' }, 'Planète de référence attendue : G:SSS:P.')); return; }
    const wanted = str('positions').split(/[,; ]+/).map(Number).filter((p) => p >= 1 && p <= 15);
    show(h('p', { class: 'muted' }, 'Chargement de la galaxie…'));
    const r = await fetch('/api/v1/u/' + UNI.id + '/galaxy/' + home[0], { headers: { Accept: 'application/json' } });
    if (!r.ok) { show(h('p', { class: 'bad' }, 'Galaxie indisponible.')); return; }
    const d = await r.json();
    const busy = new Set(d.planets.map((p) => p.s + ':' + p.p));
    const range = num('range', 20), rows = [];
    for (let off = -range; off <= range; off++) {
      let s = home[1] + off;
      if (s < 1) s += UNI.systems; if (s > UNI.systems) s -= UNI.systems;
      for (const p of wanted) {
        if (busy.has(s + ':' + p)) continue;
        const info = C.POSITIONS[p];
        rows.push([home[0] + ':' + s + ':' + p, Math.abs(off) + ' syst.', info[0] + ' à ' + info[1], info[2] + ' à ' + info[3] + ' °C', C.fmtDuration(C.duration(C.distance(home, [home[0], s, p], UNI), C.shipSpeed(202, {}), 100, UNI.fleetPeace))]);
      }
    }
    rows.sort((x, y) => parseInt(x[1], 10) - parseInt(y[1], 10));
    show(h('p', {}, rows.length + ' positions libres.'), table(['Coordonnées', 'Distance (systèmes)', 'Champs (indicatif)', 'Température max (indicatif)', 'Vol petit transporteur'], rows.slice(0, 150)));
  };

  // ---------------------------------------------------------------- Lune
  run.moon = () => {
    const size = num('size', 8000), rips = Math.max(1, num('rips', 1));
    const r = C.moonDestruction(size, rips);
    const rows = [1, 2, 3, 5, 10, 20, 50].map((n) => { const x = C.moonDestruction(size, n); return [n + ' étoile(s)', x.destroy.toFixed(1) + U('pct'), x.loss.toFixed(1) + U('pct'), (100 - x.destroy).toFixed(1) + U('pct')]; });
    show(h('div', { class: 'grid' },
      h('div', { class: 'kpi' }, h('span', { class: 'label' }, 'Destruction de la lune'), h('span', { class: 'value' }, r.destroy.toFixed(1) + U('pct'))),
      h('div', { class: 'kpi' }, h('span', { class: 'label' }, 'Perte des étoiles'), h('span', { class: 'value bad' }, r.loss.toFixed(1) + U('pct')))),
      h('h3', { style: 'margin-top:16px' }, 'Selon le nombre d\'étoiles de la mort'),
      table(['Flotte', 'Lune détruite', 'Étoiles perdues', 'Lune intacte'], rows),
      h('p', { class: 'muted small' }, 'La perte des étoiles ne dépend que du diamètre de la lune. Les deux tirages sont indépendants.'));
  };

  // ---------------------------------------------------------------- Expédition
  run.expedition = () => {
    const fleet = units('f');
    const cap = C.cargo(fleet, num('hyper'));
    const base = C.expeditionCap(num('top')) * (num('mult', 1) || 1);
    const pathfinder = (fleet[219] || 0) > 0;
    const max = base * (pathfinder ? 2 : 1);
    show(h('div', { class: 'grid' },
      h('div', { class: 'kpi' }, h('span', { class: 'label' }, 'Plafond de base'), h('span', { class: 'value' }, fmt(base))),
      h('div', { class: 'kpi' }, h('span', { class: 'label' }, 'Avec éclaireur'), h('span', { class: 'value' }, pathfinder ? fmt(max) : '—'), h('span', { class: 'sub' }, pathfinder ? 'éclaireur présent : x2' : 'aucun éclaireur')),
      h('div', { class: 'kpi' }, h('span', { class: 'label' }, 'Fret de la flotte'), h('span', { class: 'value' }, fmt(cap))),
      h('div', { class: 'kpi' }, h('span', { class: 'label' }, 'Gain max. rapporté'), h('span', { class: 'value ' + (cap < max ? 'warn' : 'good') }, fmt(Math.min(cap, max))), h('span', { class: 'sub' }, cap < max ? 'fret insuffisant' : 'fret suffisant'))));
  };

  form.querySelector('[data-run]').addEventListener('click', () => { save(); Promise.resolve(run[tool]()).catch((e) => show(h('p', { class: 'bad' }, 'Erreur : ' + e.message))); });
  form.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); form.querySelector('[data-run]').click(); } });
})();
