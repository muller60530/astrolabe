/* Radar Galactique — interface des outils. Les calculs sont dans calc.js (RadarCalc). */
(function () {
  'use strict';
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
  const STORE = 'radar.tools.' + tool;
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
    if (p.has('r')) { const [m, c, d] = p.get('r').split(','); if (k('metal')) k('metal').value = m || 0; if (k('crystal')) k('crystal').value = c || 0; if (k('deut')) k('deut').value = d || 0; }
    ['from', 'to', 'home'].forEach((x) => { if (p.has(x) && k(x)) k(x).value = p.get(x); });
  }
  if (uniSel && k('top') && !num('top')) k('top').value = uni().top || 0;
  if (uniSel && k('top')) uniSel.addEventListener('change', () => { k('top').value = uni().top || 0; });

  const reset = form.querySelector('[data-reset]');
  if (reset) reset.addEventListener('click', () => { form.querySelectorAll('[data-unit]').forEach((i) => { i.value = ''; }); out.hidden = true; save(); });

  const run = {};

  // ---------------------------------------------------------------- Simulateur
  run.sim = () => {
    const U = uni();
    const A = units('a'), D = Object.assign(units('d'));
    if (!C.unitCount(A)) { show(h('p', { class: 'bad' }, 'Ajoute au moins une unité à l\'attaquant.')); return; }
    if (C.unitCount(A) + C.unitCount(D) > 600000) { show(h('p', { class: 'bad' }, 'Plus de 600 000 unités : réduis la flotte ou le nombre de simulations.')); return; }
    const t0 = performance.now();
    const r = C.simulate({
      attacker: { units: A, tech: { weapons: num('a-weapons'), shield: num('a-shield'), armor: num('a-armor') } },
      defender: { units: D, tech: { weapons: num('d-weapons'), shield: num('d-shield'), armor: num('d-armor') } },
      runs: num('runs', 20), debrisFactor: U.df, debrisFactorDef: U.dfd, defRebuild: num('rebuild', 70) / 100
    });
    // Butin : fret des survivants de l'attaquant
    const surv = {}; for (const id in r.survivorsA) surv[id] = Math.floor(r.survivorsA[id]);
    const cap = C.cargo(surv, num('a-hyper'));
    const loot = r.winPct.attacker > 0 ? C.plunder({ metal: num('metal'), crystal: num('crystal'), deuterium: num('deut') }, cap, num('ratio', 50) / 100) : { total: 0, metal: 0, crystal: 0, deuterium: 0 };
    const dist = 1; // la consommation dépend du trajet : voir l'outil Temps de vol
    const profit = loot.total * (r.winPct.attacker / 100) + (r.debris.metal + r.debris.crystal) - r.costA.total;
    const rowsA = Object.keys(A).map((id) => [C.name(id), fmt(A[id]), fmt(r.lossA[id] || 0)]);
    const rowsD = Object.keys(D).map((id) => [C.name(id), fmt(D[id]), fmt(r.lossD[id] || 0)]);
    try { localStorage.setItem('radar.lastSim', JSON.stringify({ A, D, r, loot, at: Date.now() })); } catch (e) {}
    show(
      h('div', { class: 'grid' },
        h('div', { class: 'kpi' }, h('span', { class: 'label' }, 'Victoire attaquant'), h('span', { class: 'value' }, r.winPct.attacker + ' %')),
        h('div', { class: 'kpi' }, h('span', { class: 'label' }, 'Victoire défenseur'), h('span', { class: 'value' }, r.winPct.defender + ' %')),
        h('div', { class: 'kpi' }, h('span', { class: 'label' }, 'Égalité'), h('span', { class: 'value' }, r.winPct.draw + ' %')),
        h('div', { class: 'kpi' }, h('span', { class: 'label' }, 'Tours en moyenne'), h('span', { class: 'value' }, r.rounds.toFixed(1)))),
      h('div', { class: 'side-by-side', style: 'margin-top:16px' },
        h('div', {}, h('h3', {}, 'Pertes de l\'attaquant'), table(['Unité', 'Engagées', 'Perdues (moy.)'], rowsA),
          h('p', { class: 'muted small' }, 'Coût des pertes : ' + fmt(r.costA.total) + ' (' + fmt(r.costA.metal) + ' M, ' + fmt(r.costA.crystal) + ' C, ' + fmt(r.costA.deuterium) + ' D)')),
        h('div', {}, h('h3', {}, 'Pertes du défenseur'), rowsD.length ? table(['Unité', 'Présentes', 'Perdues (moy.)'], rowsD) : h('p', { class: 'muted' }, 'Aucune unité.'),
          h('p', { class: 'muted small' }, 'Coût des pertes : ' + fmt(r.costD.total) + '. Défenses reconstruites à ' + num('rebuild', 70) + ' %.'))),
      h('div', { class: 'grid', style: 'margin-top:16px' },
        h('div', { class: 'kpi' }, h('span', { class: 'label' }, 'Champ de débris'), h('span', { class: 'value' }, fmt(r.debris.metal + r.debris.crystal)), h('span', { class: 'sub' }, fmt(r.debris.metal) + ' M · ' + fmt(r.debris.crystal) + ' C')),
        h('div', { class: 'kpi' }, h('span', { class: 'label' }, 'Recycleurs'), h('span', { class: 'value' }, fmt(r.recyclers))),
        h('div', { class: 'kpi' }, h('span', { class: 'label' }, 'Chance de lune'), h('span', { class: 'value' }, r.moonChance + ' %')),
        h('div', { class: 'kpi' }, h('span', { class: 'label' }, 'Butin si victoire'), h('span', { class: 'value' }, fmt(loot.total)), h('span', { class: 'sub' }, 'fret ' + fmt(cap))),
        h('div', { class: 'kpi' }, h('span', { class: 'label' }, 'Bilan estimé'), h('span', { class: 'value ' + (profit >= 0 ? 'good' : 'bad') }, (profit >= 0 ? '+' : '') + fmt(profit)), h('span', { class: 'sub' }, 'hors deutérium du trajet'))),
      h('p', { class: 'muted small' }, r.runs + ' simulations en ' + Math.round(performance.now() - t0) + ' ms. Le jeu tire ses cibles au hasard : le résultat réel peut s\'écarter de la moyenne.'),
      h('div', { class: 'row' }, h('a', { class: 'btn', href: '/outils/convertisseur' + (U.id ? '?u=' + U.id : '') }, 'Mettre en forme pour Discord'))
    );
    void dist;
  };

  // ---------------------------------------------------------------- Temps de vol
  run.flight = () => {
    const U = uni();
    const a = C.parseCoords(str('from')), b = C.parseCoords(str('to'));
    if (!a || !b) { show(h('p', { class: 'bad' }, 'Coordonnées attendues : G:SSS:P.')); return; }
    const fleet = units('f');
    const techs = { combustion: num('combustion'), impulse: num('impulse'), hyperspace: num('hyperspace'), classBonus: num('classBonus') / 100 };
    if (!C.unitCount(fleet)) fleet[202] = 1;
    const speed = C.slowest(fleet, techs);
    const d = C.distance(a, b, U);
    const fs = str('mission') === 'peace' ? U.fleetPeace : U.fleet;
    const now = Date.now();
    const rows = [];
    for (let p = 100; p >= 10; p -= 10) {
      const t = C.duration(d, speed, p, fs);
      const f = C.fuel(fleet, techs, d, t, fs, U.deut);
      const arr = new Date(now + t * 1000), back = new Date(now + 2 * t * 1000);
      rows.push([p + ' %', C.fmtDuration(t), fmt(f), arr.toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit' }), back.toLocaleString(LOC, { weekday: 'short', hour: '2-digit', minute: '2-digit' })]);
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
      return [r.name, Math.round(r.share * 100) + ' %', fmt(r.metal), fmt(r.crystal), fmt(r.deuterium), (owed >= 0 ? '+' : '−') + fmt(Math.abs(owed))];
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
        T('Victoire attaquant') + ' : ' + sim.r.winPct.attacker + ' %',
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
    const U = uni();
    const home = C.parseCoords(str('home'));
    if (!U.id) { show(h('p', { class: 'bad' }, 'Choisis un univers suivi.')); return; }
    if (!home) { show(h('p', { class: 'bad' }, 'Planète de référence attendue : G:SSS:P.')); return; }
    const wanted = str('positions').split(/[,; ]+/).map(Number).filter((p) => p >= 1 && p <= 15);
    show(h('p', { class: 'muted' }, 'Chargement de la galaxie…'));
    const r = await fetch('/api/v1/u/' + U.id + '/galaxy/' + home[0], { headers: { Accept: 'application/json' } });
    if (!r.ok) { show(h('p', { class: 'bad' }, 'Galaxie indisponible.')); return; }
    const d = await r.json();
    const busy = new Set(d.planets.map((p) => p.s + ':' + p.p));
    const range = num('range', 20), rows = [];
    for (let off = -range; off <= range; off++) {
      let s = home[1] + off;
      if (s < 1) s += U.systems; if (s > U.systems) s -= U.systems;
      for (const p of wanted) {
        if (busy.has(s + ':' + p)) continue;
        const info = C.POSITIONS[p];
        rows.push([home[0] + ':' + s + ':' + p, Math.abs(off) + ' syst.', info[0] + ' à ' + info[1], info[2] + ' à ' + info[3] + ' °C', C.fmtDuration(C.duration(C.distance(home, [home[0], s, p], U), C.shipSpeed(202, {}), 100, U.fleetPeace))]);
      }
    }
    rows.sort((x, y) => parseInt(x[1], 10) - parseInt(y[1], 10));
    show(h('p', {}, rows.length + ' positions libres.'), table(['Coordonnées', 'Distance (systèmes)', 'Champs (indicatif)', 'Température max (indicatif)', 'Vol petit transporteur'], rows.slice(0, 150)));
  };

  // ---------------------------------------------------------------- Lune
  run.moon = () => {
    const size = num('size', 8000), rips = Math.max(1, num('rips', 1));
    const r = C.moonDestruction(size, rips);
    const rows = [1, 2, 3, 5, 10, 20, 50].map((n) => { const x = C.moonDestruction(size, n); return [n + ' étoile(s)', x.destroy.toFixed(1) + ' %', x.loss.toFixed(1) + ' %', (100 - x.destroy).toFixed(1) + ' %']; });
    show(h('div', { class: 'grid' },
      h('div', { class: 'kpi' }, h('span', { class: 'label' }, 'Destruction de la lune'), h('span', { class: 'value' }, r.destroy.toFixed(1) + ' %')),
      h('div', { class: 'kpi' }, h('span', { class: 'label' }, 'Perte des étoiles'), h('span', { class: 'value bad' }, r.loss.toFixed(1) + ' %'))),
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
