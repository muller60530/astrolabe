/* Radar Galactique — page du convertisseur de rapports de combat (lecture : report.js, coûts : calc.js). */
(function () {
  'use strict';
  const U = (k) => (window.RGNum ? window.RGNum.u(k) : ({ G: '\u00a0Md', M: '\u00a0M', k: '\u00a0k', pct: '\u202f%' })[k]);
  const R = window.RadarReport, C = window.RadarCalc;
  const root = document.querySelector('[data-converter]');
  if (!R || !C || !root) return;
  const T = window.T || ((x) => x);
  const $ = (k) => root.querySelector('[data-cv="' + k + '"]');
  const STORE = 'radar.convert.v2';
  const h = (tag, attrs, ...kids) => {
    const n = document.createElement(tag);
    for (const a in (attrs || {})) { if (a === 'class') n.className = attrs[a]; else if (a.startsWith('on')) n.addEventListener(a.slice(2), attrs[a]); else n.setAttribute(a, attrs[a]); }
    kids.flat().forEach((c) => c != null && n.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c));
    return n;
  };

  let B = null;          // bataille en cours (modifiable)
  // Rapports associés au combat : recyclages des deux camps, missiles, raids suivants
  const LINKS = { recA: [], recD: [], mis: [], raid: [] };
  let fmt = 'image';
  let skin = 'nuit';
  let harvests = [];   // rapports de recyclage lus avec leur clé
  let apiKey = null;   // clé du combat, gardée avec le partage
  let host = null;
  const text = $('text');
  const pageLang = (document.documentElement.lang || 'fr').slice(0, 2);
  const langSel = root.querySelector('[data-o="lang"]');
  if (R.LANGS.includes(pageLang)) langSel.value = pageLang;

  // ------------------------------------------------------------ Options
  const opt = () => {
    const o = {};
    root.querySelectorAll('[data-o]').forEach((el) => { o[el.dataset.o] = el.type === 'checkbox' ? el.checked : el.value; });
    const u = root.querySelector('[data-uni]');
    const d = u && u.selectedOptions[0] ? u.selectedOptions[0].dataset : {};
    o.debrisFactor = d.df != null ? +d.df : 0.3;
    o.uni = { galaxies: +d.gal || 9, systems: +d.sys || 499, donutGalaxy: d.dg !== '0', donutSystem: d.ds !== '0', fleetSpeed: +d.fleet || 1, deutFactor: d.deut != null ? +d.deut : 1 };
    o.debrisFactorDef = +d.dfd || 0;
    o.fuel = +o.fuel || 0;
    o.notes = (o.notes || '').trim();
    o.skin = skin;
    o.hyperTech = +o.hyperTech || 0;
    o.cargoBonus = { 209: +o.cargoRec || 0, 218: +o.cargoReap || 0 };
    return o;
  };

  // ------------------------------------------------------------ Panneau de vérification
  const ALL = R.SHIPS.concat(R.DEFS);
  function unitRow(p, id) {
    const startI = h('input', { type: 'number', min: '0', value: p.start[id] || 0, inputmode: 'numeric', 'aria-label': T('Au début') });
    const endI = h('input', { type: 'number', min: '0', value: p.end ? (p.end[id] != null ? p.end[id] : p.start[id]) : p.start[id], inputmode: 'numeric', 'aria-label': T('À la fin') });
    const row = h('tr', {},
      h('th', { scope: 'row' }, T(R.unitName(id, 'fr'))),
      h('td', {}, startI), h('td', {}, endI),
      h('td', {}, h('button', { type: 'button', class: 'icon-x', 'aria-label': T('Retirer'), onclick: () => { delete p.start[id]; if (p.end) delete p.end[id]; drawEdit(); update(); } }, '×')));
    startI.addEventListener('input', () => { p.start[id] = +startI.value || 0; update(); });
    endI.addEventListener('input', () => { p.end = p.end || Object.assign({}, p.start); p.end[id] = +endI.value || 0; update(); });
    return row;
  }
  function sideCard(p) {
    const field = (label, val, set, attrs) => { const i = h('input', Object.assign({ type: 'text', value: val || '' }, attrs || {})); i.addEventListener('input', () => { set(i.value); update(); }); return h('label', { class: 'field' }, T(label), i); };
    const tech = (k, label) => field(label, p.tech[k] != null ? p.tech[k] : '', (v) => { p.tech[k] = v === '' ? null : +v; }, { type: 'number', min: '0', max: '400', inputmode: 'numeric' });
    const add = h('select', { 'aria-label': T('Ajouter une unité') }, h('option', { value: '' }, '+ ' + T('Ajouter une unité')),
      ALL.filter((id) => !(id in p.start)).map((id) => h('option', { value: id }, T(R.unitName(id, 'fr')))));
    add.addEventListener('change', () => { if (add.value) { p.start[add.value] = 0; if (p.end) p.end[add.value] = 0; drawEdit(); update(); } });
    const ids = ALL.filter((id) => id in p.start);
    return h('div', { class: 'cv-side ' + p.role },
      h('div', { class: 'cv-side-head' }, h('strong', {}, T(p.role === 'attacker' ? 'Attaquant' : 'Défenseur')),
        h('button', { type: 'button', class: 'icon-x', 'aria-label': T('Retirer ce participant'), onclick: () => { B.participants.splice(B.participants.indexOf(p), 1); drawEdit(); update(); } }, '×')),
      h('div', { class: 'fields' },
        field('Pseudo', p.name, (v) => { p.name = v; }, { maxlength: '40' }),
        field('Alliance', p.tag, (v) => { p.tag = v; }, { maxlength: '8' }),
        field('Coordonnées', p.coords, (v) => { p.coords = v; }, { maxlength: '12', placeholder: '1:234:5' })),
      h('div', { class: 'fields cv-tech' }, tech('weapons', 'Armes (%)'), tech('shields', 'Boucliers (%)'), tech('armour', 'Coque (%)')),
      h('div', { class: 'table-wrap' }, h('table', { class: 't cv-units' },
        h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, T('Unité')), h('th', { scope: 'col' }, T('Au début')), h('th', { scope: 'col' }, T('À la fin')), h('th', {}))),
        h('tbody', {}, ids.map((id) => unitRow(p, id))))),
      add);
  }
  // Unités corrigées à la main : la valeur des pertes donnée par le jeu ne vaut plus, on recalcule.
  $('sides').addEventListener('input', (e) => { if (B && B.lostValue && e.target && e.target.type === 'number') delete B.lostValue; }, true);
  function drawEdit() {
    const box = $('sides');
    box.innerHTML = '';
    ['attacker', 'defender'].forEach((role) => {
      const col = h('div', { class: 'cv-col' });
      B.participants.filter((p) => p.role === role).forEach((p) => col.appendChild(sideCard(p)));
      col.appendChild(h('button', { type: 'button', class: 'cv-add', onclick: () => { B.participants.push({ role, name: '', tag: '', coords: '', tech: {}, start: {}, end: {} }); drawEdit(); update(); } },
        '+ ' + T(role === 'attacker' ? 'Ajouter un attaquant' : 'Ajouter un défenseur')));
      box.appendChild(col);
    });
    root.querySelectorAll('[data-b]').forEach((el) => {
      const path = el.dataset.b.split('.');
      let v = B;
      for (const k of path) v = v == null ? null : v[k];
      if (el.type === 'checkbox') el.checked = !!v;
      else el.value = v == null || (v === 0 && path.length === 2) ? '' : v;
    });
  }
  root.querySelectorAll('[data-b]').forEach((el) => {
    el.addEventListener(el.tagName === 'SELECT' || el.type === 'checkbox' ? 'change' : 'input', () => {
      if (!B) return;
      const path = el.dataset.b.split('.');
      const val = el.type === 'checkbox' ? el.checked : el.value === '' ? null : el.tagName === 'SELECT' ? el.value : +el.value;
      if (path.length === 2) {
        B[path[0]] = B[path[0]] || { metal: 0, crystal: 0, deuterium: 0 };
        B[path[0]][path[1]] = val || 0;
        if (path[0] === 'debris' && !B.debris.metal && !B.debris.crystal && !B.debris.deuterium) B.debris = null;
      } else B[path[0]] = val;
      update();
    });
  });

  // ------------------------------------------------------------ Designs
  const skinsBox = $('skins');
  function drawSkins() {
    skinsBox.innerHTML = '';
    for (const k in R.SKINS) {
      const S = R.SKINS[k];
      const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(k === skin), class: 'cv-skin', title: S.label,
        style: (S.thumb ? 'background:url(' + S.thumb + ') right center/cover,' + S.bg[1] : 'background:linear-gradient(135deg,' + S.bg[0] + ',' + S.bg[1] + ')') + ';color:' + S.ink },
        h('span', { class: 'pv', 'aria-hidden': 'true' },
          h('i', { style: 'background:' + S.accent + ';width:46%' }),
          h('i', { style: 'background:' + S.att + ';width:72%' }),
          h('i', { style: 'background:' + S.def + ';width:58%' }),
          h('i', { style: 'background:' + S.ink + ';opacity:.35;width:34%' })),
        h('span', { class: 'nm' }, T(S.label)));
      b.addEventListener('click', () => { skin = k; drawSkins(); if (fmt === 'text' || fmt === 'discord') { fmt = 'image'; root.querySelectorAll('[data-fmt]').forEach((x) => x.setAttribute('aria-selected', String(x.dataset.fmt === 'image'))); } update(); });
      skinsBox.appendChild(b);
    }
  }
  drawSkins();
  // Onglets du panneau latéral : Bilan, Réglages, Partager
  root.querySelectorAll('[data-tab]').forEach((t) => t.addEventListener('click', () => {
    root.querySelectorAll('[data-tab]').forEach((x) => x.setAttribute('aria-selected', String(x === t)));
    root.querySelectorAll('.cv3-pane').forEach((p) => p.classList.toggle('is-on', p.dataset.pane === t.dataset.tab));
  }));

  // ------------------------------------------------------------ Sortie
  // ------------------------------------------------------------ Récapitulatif (à droite de l'aperçu)
  function drawRecap(M) {
    const S = M.S, box = $('recap'), sh = (n) => R.short(n, 'fr');
    const row = (label, value, sub, cls) => h('div', { class: 'cv2-k' + (cls ? ' ' + cls : '') }, h('span', {}, T(label)), h('b', {}, value), sub ? h('small', {}, sub) : null);
    const win = { attacker: 'Victoire de l\'attaquant', defender: 'Victoire du défenseur', draw: 'Match nul' }[S.winner] || 'Issue inconnue';
    box.replaceChildren(...[
      h('div', { class: 'cv2-result ' + (S.winner || '') }, T(win)),
      row('Pertes attaquant / défenseur', sh(S.A.cost.total) + ' / ' + sh(S.D.cost.total)),
      S.lootTotal ? row('Butin pris (' + S.lootPct + ' %)', sh(S.lootTotal), [S.loot.metal ? sh(S.loot.metal) + ' métal' : '', S.loot.crystal ? sh(S.loot.crystal) + ' cristal' : '', S.loot.deuterium ? sh(S.loot.deuterium) + ' deut.' : ''].filter(Boolean).join(' · ')) : null,
      S.lootAt ? h('div', { class: 'cv2-k cv2-tri' }, h('span', {}, T('Butin selon la cible')),
        h('div', {}, [[50, 'normale'], [75, 'honorable'], [100, 'bandit']].map(([q, l]) => h('div', { class: q === S.lootPct ? 'on' : '' }, h('b', {}, sh(S.lootAt[q])), h('small', {}, q + ' % · ' + T(l)))))) : null,
      S.debrisTotal ? row('Champ de débris', sh(S.debrisTotal), [S.debris.metal ? sh(S.debris.metal) + ' métal' : '', S.debris.crystal ? sh(S.debris.crystal) + ' cristal' : '', S.debris.deuterium ? sh(S.debris.deuterium) + ' deut.' : ''].filter(Boolean).join(' · ')) : null,
      S.reapers ? row('Faucheurs (' + S.reapers.count.toLocaleString(document.documentElement.lang || 'fr') + ') récoltent', (S.reapers.estimated ? '≈ ' : '') + sh(S.reapers.harvest),
        S.reapers.estimated ? 'jusqu\'à 30 % du champ, fret ' + sh(S.reapers.cap) : 'donné par le jeu', 'good') : null,
      S.debrisTotal ? row(S.reapers ? 'Reste à recycler' : 'À recycler', S.recyclers.toLocaleString(document.documentElement.lang || 'fr') + ' recycleurs', sh(S.debrisLeft) + ' · ' + sh(S.recCap) + ' par recycleur') : null,
      (S.moonChance || M.B.moonCreated) ? row('Lune', S.moonChance + U('pct'), M.B.moonCreated ? 'une lune s\'est formée' : '') : null,
      row('Bilan attaquant / défenseur', (S.gainA >= 0 ? '+' : '−') + sh(Math.abs(S.gainA)) + ' / ' + (S.gainD >= 0 ? '+' : '−') + sh(Math.abs(S.gainD)))].filter(Boolean));
    box.hidden = false;
  }

  let timer = 0;
  function update() { clearTimeout(timer); timer = setTimeout(render, 120); save(); }
  function render() {
    if (!B || !B.participants.length) { ['edit', 'opts', 'out', 'save', 'recap', 'tabs', 'links'].forEach((k) => { $(k).hidden = true; }); $('empty').hidden = false; root.classList.remove('has-report'); return; }
    $('empty').hidden = true; root.classList.add('has-report'); if (document.activeElement !== text) text.style.height = '';
    const o = opt();
    B.harvests = harvests.map((x) => Object.assign({ side: 'attacker' }, x))
      .concat(LINKS.recA.filter((x) => x.data).map((x) => Object.assign({}, x.data, { side: 'attacker' })))
      .concat(LINKS.recD.filter((x) => x.data).map((x) => Object.assign({}, x.data, { side: 'defender' })));
    B.missiles = LINKS.mis.filter((x) => x.data).map((x) => x.data);
    B.raids = LINKS.raid.filter((x) => x.data).map((x) => x.data);
    const tp = $('tplprev'); if (tp) tp.textContent = o.titleTpl ? '' : '';
    const M = R.model(B, o);
    drawRecap(M);
    if (tp) tp.textContent = o.titleTpl ? T('Aperçu') + ' : ' + M.title : '';
    const nL = LINKS.recA.length + LINKS.recD.length + LINKS.mis.length + LINKS.raid.length, nb = $('links-n');
    if (nb) { nb.hidden = !nL; nb.textContent = nL; }
    const pre = $('pre'), img = $('img'), count = $('count');
    $('download').hidden = fmt !== 'image';
    pre.hidden = fmt === 'image'; img.hidden = fmt !== 'image';
    if (fmt === 'image') { R.drawCard($('canvas'), M, o); count.textContent = ''; }
    else {
      const s = fmt === 'discord' ? R.toDiscord(M, o) : fmt === 'bbcode' ? R.toBBCode(M, o) : R.toText(M, o);
      pre.textContent = s;
      count.textContent = s.length + ' ' + T('caractères') + (fmt === 'discord' && s.length > 2000 ? ' · ' + T('au-delà de 2 000, Discord coupe le message : choisis l\'image') : '');
      count.classList.toggle('bad', fmt === 'discord' && s.length > 2000);
    }
    // Rejouer dans le simulateur : flottes de départ et technologies (pourcentage / 10 = niveau)
    const pick = (role) => { const o2 = {}; B.participants.filter((p) => p.role === role).forEach((p) => { for (const id in p.start) o2[id] = (o2[id] || 0) + (+p.start[id] || 0); }); return Object.keys(o2).filter((id) => o2[id] > 0).map((id) => id + ':' + o2[id]).join(','); };
    const tech = (role) => { const p = B.participants.find((x) => x.role === role); return p ? [p.tech.weapons, p.tech.shields, p.tech.armour].map((x) => x == null ? 0 : +(x / 10).toFixed(1)).join(',') : ''; };
    const uni = root.querySelector('[data-uni]');
    $('to-sim').href = '/outils/simulateur' + (uni && uni.value ? '?u=' + uni.value : '') + '#' + new URLSearchParams({ a: pick('attacker'), d: pick('defender'), ta: tech('attacker'), td: tech('defender') }).toString();
    ['edit', 'opts', 'out', 'save', 'tabs', 'links'].forEach((k) => { $(k).hidden = false; });
    if (!$('title').dataset.touched) $('title').value = M.title;
  }

  root.querySelectorAll('[data-fmt]').forEach((b) => b.addEventListener('click', () => {
    fmt = b.dataset.fmt;
    root.querySelectorAll('[data-fmt]').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    render(); save();
  }));
  root.querySelectorAll('[data-o], [data-uni]').forEach((el) => el.addEventListener(el.tagName === 'SELECT' || el.type === 'checkbox' ? 'change' : 'input', update));

  const flash = (btn, msg) => { const old = btn.textContent; btn.textContent = msg; setTimeout(() => { btn.textContent = old; }, 1400); };
  $('copy').addEventListener('click', async () => {
    const btn = $('copy');
    try {
      if (fmt === 'image') {
        const blob = await new Promise((ok) => $('canvas').toBlob(ok, 'image/png'));
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      } else await navigator.clipboard.writeText($('pre').textContent);
      flash(btn, T('Copié'));
    } catch (e) {
      if (fmt === 'image') $('download').click(); else { const r = document.createRange(); r.selectNodeContents($('pre')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); flash(btn, T('Sélectionné : Ctrl+C')); }
    }
  });
  $('download').addEventListener('click', () => {
    const a = document.createElement('a');
    a.download = 'combat-radar-galactique.png';
    a.href = $('canvas').toDataURL('image/png');
    a.click();
  });

  // ------------------------------------------------------------ Lecture
  function showWarnings(list) {
    const w = $('warnings');
    w.innerHTML = '';
    [...new Set(list)].forEach((x) => w.appendChild(h('p', {}, T(x))));
    w.hidden = !list.length;
  }
  const KEY_RX = /\b(cr|sr|rr|mr)-[a-z]{2,3}-\d{1,4}-[a-f0-9]{40}\b/gi;
  const API_ERR = {
    no_access: 'La lecture des clés API n\'est pas encore ouverte : Radar Galactique attend l\'autorisation de Gameforge. En attendant, colle le texte du rapport.',
    not_found: 'Clé inconnue ou rapport expiré : ', bad_key: 'Clé mal recopiée : ', unreachable: 'Le serveur du jeu ne répond pas, réessaie dans un instant : '
  };
  async function readKeys(keys, rest) {
    showWarnings(['Lecture des clés…']);
    let j;
    try {
      const r = await fetch('/api/v1/cles-rapport?cles=' + encodeURIComponent(keys.join(',')), { headers: { Accept: 'application/json' } });
      j = await r.json();
    } catch (e) { showWarnings([API_ERR.unreachable]); return; }
    const warn = [];
    for (const k in (j.errors || {})) {
      const code = j.errors[k];
      warn.push(code === 'no_access' ? API_ERR.no_access : (API_ERR[code] || 'Erreur de l\'API (' + code + ') : ') + k.slice(0, 14) + '…');
    }
    const combat = (j.items || []).find((x) => x.kind === 'combat');
    harvests = (j.items || []).filter((x) => x.kind === 'harvest').map((x) => x.harvest);
    if (combat) { B = combat.battle; apiKey = combat.key; host = combat.host; }
    else if (rest) { B = R.parse(rest); warn.push(...B.warnings); }
    else if (!B) { B = null; }
    if ((j.items || []).some((x) => x.kind === 'spy')) warn.push('Clé d\'espionnage : colle-la plutôt dans le simulateur.');
    showWarnings([...new Set(warn)]);
    if (B) drawEdit();
    render(); save();
  }
  function grow() { if (root.classList.contains('has-report') && document.activeElement !== text) { text.style.height = ''; return; } text.style.height = 'auto'; text.style.height = Math.min(150, text.scrollHeight + 2) + 'px'; }
  function read() {
    grow();
    const s = text.value.trim();
    apiKey = null; host = null;
    if (!s) { B = null; harvests = []; showWarnings([]); render(); save(); return; }
    const keys = s.match(KEY_RX) || [];
    if (keys.length) {
      const rest = s.replace(KEY_RX, '').trim();
      readKeys([...new Set(keys.map((k) => k.toLowerCase()))], rest.length > 40 ? rest : '');
      return;
    }
    harvests = [];
    B = R.parse(s);
    showWarnings(B.warnings);
    drawEdit(); render(); save();
  }
  let readTimer = 0;
  text.addEventListener('input', () => { clearTimeout(readTimer); readTimer = setTimeout(read, 250); });

  const EXAMPLE = [
    'Les flottes suivantes se sont affrontées le 21.12.2026 20:15:03 :', '',
    'Attaquant [LAD] Ara [2:488:7]', 'Armes: 230% Bouclier: 220% Coque: 230%',
    'Type Faucheur Traqueur Grand transporteur', 'Nombre 1.200 3.000 2.500', '',
    'Défenseur MobyTerra [2:490:8]', 'Armes: 210% Bouclier: 200% Coque: 210%',
    'Type Vaisseau de bataille Lanceur de missiles Canon de Gauss Lanceur de plasma Grand bouclier', 'Nombre 800 12.000 150 40 1', '',
    'Type Faucheur Traqueur Grand transporteur', 'Nombre 1.188 (-12) 2.961 (-39) 2.500', '',
    'Type Vaisseau de bataille Lanceur de missiles Canon de Gauss Lanceur de plasma Grand bouclier', 'Nombre 0 (-800) 0 (-12.000) 0 (-150) 0 (-40) 0 (-1)', '',
    'L\'attaquant a gagné la bataille ! Il capture 4.250.000 de métal, 2.100.000 de cristal et 980.000 de deutérium.',
    'Un champ de débris contenant 16.500.000 unités de métal et 6.200.000 unités de cristal se forme dans l\'orbite de cette planète.',
    'La probabilité de création d\'une lune est de 20 %.',
    '8.400 Lanceur de missiles ont pu être réparés.'
  ].join('\n');
  root.querySelector('[data-cv="example"]').addEventListener('click', () => { text.value = EXAMPLE; read(); });
  root.querySelector('[data-cv="example2"]').addEventListener('click', () => { text.value = EXAMPLE; read(); });
  root.querySelector('[data-cv="paste"]').addEventListener('click', async () => {
    try { const t = await navigator.clipboard.readText(); if (t) { text.value = t; read(); } } catch (e) { text.focus(); showWarnings([T('Le navigateur refuse la lecture du presse-papiers : colle avec Ctrl+V dans le champ.')]); }
  });
  const togAll = (v) => { root.querySelectorAll('.cv3-tg input').forEach((el) => { el.checked = el.dataset.o === 'showBalance' ? true : v; }); update(); };
  root.querySelector('[data-cv="all"]').addEventListener('click', () => togAll(true));
  root.querySelector('[data-cv="none"]').addEventListener('click', () => togAll(false));
  // Champ qui grandit avec son contenu (une clé tient sur une ligne, un rapport complet s'étend)
  text.addEventListener('input', grow);
  root.querySelector('[data-cv="clear"]').addEventListener('click', () => { text.value = ''; read(); text.focus(); });
  let lastSim = null;
  try { lastSim = JSON.parse(localStorage.getItem('radar.lastSim') || 'null'); } catch (e) {}
  const simBtn = root.querySelector('[data-cv="from-sim"]');
  if (lastSim && lastSim.A) {
    simBtn.hidden = false;
    simBtn.addEventListener('click', () => { text.value = ''; B = R.fromSim(lastSim); showWarnings([]); drawEdit(); render(); save(); });
  }

  // ------------------------------------------------------------ Rapports associés (clés de recyclage, missiles, raids suivants)
  const DEF_IDS = { 401: 1, 402: 1, 403: 1, 404: 1, 405: 1, 406: 1, 407: 1, 408: 1 };
  /** Rapport de missiles : lecture tolérante (missiles envoyés, défenses détruites → valeur perdue par le défenseur). */
  function parseMissile(raw) {
    let sent = 0, defLoss = 0; const lost = {};
    (function walk(x, k) {
      if (Array.isArray(x)) { x.forEach((y) => walk(y, k)); return; }
      if (!x || typeof x !== 'object') { if (typeof x === 'number' && /missile/i.test(k || '') && /(sent|launch|count|fired|amount)/i.test(k || '') && !sent) sent = x; return; }
      const id = +(x.defense_type || x.defence_type || x.type || x.techId || x.id || 0);
      const n = +(x.destroyed || x.lost || x.count_destroyed || x.units_destroyed || 0);
      if (DEF_IDS[id] && n > 0) lost[id] = (lost[id] || 0) + n;
      for (const kk in x) walk(x[kk], kk);
    })(raw, '');
    for (const id in lost) { const u = C.UNITS[id]; if (u) defLoss += lost[id] * (u[1] + u[2] + u[3]); }
    return { sent, defLoss, lost };
  }
  function drawLinks() {
    root.querySelectorAll('[data-link]').forEach((box) => {
      const k = box.dataset.link, ul = box.querySelector('ul');
      ul.replaceChildren(...LINKS[k].map((x, i) => h('li', { class: x.err ? 'err' : x.data ? 'ok' : 'wait' },
        h('span', {}, x.label || (x.key ? x.key.slice(0, 18) + '…' : T('texte collé'))), x.err ? h('small', {}, x.err) : x.sub ? h('small', {}, x.sub) : null,
        h('button', { type: 'button', 'aria-label': T('Retirer'), onclick: () => { LINKS[k].splice(i, 1); drawLinks(); update(); } }, '×'))));
    });
  }
  async function addLinks(k, txt) {
    txt = String(txt || '').trim(); if (!txt) return;
    const keys = [...new Set((txt.match(KEY_RX) || []).map((x) => x.toLowerCase()))];
    if (!keys.length) {
      if (k !== 'raid') { LINKS[k].push({ err: T('aucune clé reconnue') }); drawLinks(); return; }
      const b = R.parse(txt);
      LINKS.raid.push(b.participants.length ? { data: b, label: T('Raid (texte)'), sub: R.short(R.model(b, opt()).S.lootTotal, 'fr') + ' ' + T('de butin') } : { err: T('rapport illisible') });
      drawLinks(); update(); return;
    }
    const items = keys.filter((key) => !LINKS[k].some((x) => x.key === key)).map((key) => ({ key }));
    LINKS[k].push(...items); drawLinks();
    let j = {};
    try { const r = await fetch('/api/v1/cles-rapport?cles=' + encodeURIComponent(items.map((x) => x.key).join(',')), { headers: { Accept: 'application/json' } }); j = await r.json(); }
    catch (e) { items.forEach((x) => { x.err = T('serveur injoignable'); }); drawLinks(); return; }
    for (const x of items) {
      const code = (j.errors || {})[x.key];
      const it = (j.items || []).find((y) => y.key === x.key);
      if (code) { x.err = code === 'no_access' ? T('lecture des clés pas encore ouverte') : code === 'not_found' ? T('clé inconnue ou expirée') : T('erreur') + ' ' + code; continue; }
      if (!it) { x.err = T('rien reçu'); continue; }
      if ((k === 'recA' || k === 'recD') && it.kind === 'harvest') { x.data = it.harvest; x.label = T('Recyclage') + ' ' + (it.harvest.coords || ''); x.sub = R.short((+it.harvest.metal || 0) + (+it.harvest.crystal || 0) + (+it.harvest.deuterium || 0), 'fr') + ' · ' + (it.harvest.recyclers || 0) + ' ' + T('recycleurs'); }
      else if (k === 'mis' && it.kind === 'missile') { x.data = parseMissile(it.raw); x.label = T('Missiles'); x.sub = x.data.sent + ' ' + T('missiles') + ' · ' + R.short(x.data.defLoss, 'fr') + ' ' + T('détruit'); }
      else if (k === 'raid' && it.kind === 'combat') { x.data = it.battle; x.label = T('Raid') + ' ' + (it.battle.coords || ''); x.sub = R.short(R.model(it.battle, opt()).S.lootTotal, 'fr') + ' ' + T('de butin'); }
      else x.err = T('ce n\'est pas le bon type de rapport');
    }
    drawLinks(); update();
  }
  root.querySelectorAll('[data-link] input, [data-link] textarea').forEach((inp) => {
    const k = inp.closest('[data-link]').dataset.link;
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); addLinks(k, inp.value); inp.value = ''; } });
    // Un collage s'ajoute tout seul (clé ou rapport complet)
    inp.addEventListener('paste', () => setTimeout(() => { KEY_RX.lastIndex = 0; if (KEY_RX.test(inp.value) || (k === 'raid' && inp.value.length > 80)) { addLinks(k, inp.value); inp.value = ''; } KEY_RX.lastIndex = 0; }, 0));
  });
  // Titre : modèles et légende
  root.querySelectorAll('[data-tpl]').forEach((b) => b.addEventListener('click', () => { const el = root.querySelector('[data-o="titleTpl"]'); el.value = b.dataset.tpl; $('title').dataset.touched = ''; update(); }));
  $('legend-btn').addEventListener('click', () => { const l = $('legend'); l.hidden = !l.hidden; $('legend-btn').setAttribute('aria-expanded', String(!l.hidden)); });

  // ------------------------------------------------------------ Enregistrer et partager
  const MINE = 'radar.convert.mine';
  const mine = () => { try { return JSON.parse(localStorage.getItem(MINE) || '[]'); } catch (e) { return []; } };
  const setMine = (l) => { try { localStorage.setItem(MINE, JSON.stringify(l.slice(0, 50))); } catch (e) {} };
  $('title').addEventListener('input', () => { $('title').dataset.touched = '1'; });
  /** Copie de la bataille telle qu'affichée : les éléments masqués ne quittent pas le navigateur. */
  function sanitized(o) {
    const c = JSON.parse(JSON.stringify(B));
    const n = { attacker: 0, defender: 0 };
    c.participants.forEach((p) => {
      n[p.role]++;
      if (o.anonymize) { p.name = (p.role === 'attacker' ? 'Attaquant' : 'Défenseur') + (n[p.role] > 1 ? ' ' + n[p.role] : ''); p.tag = ''; }
      if (o.hideCoords) p.coords = '';
      if (o.hideTech) p.tech = {};
    });
    if (o.hideCoords) delete c.coords;
    delete c.warnings;
    c.harvests = B.harvests || harvests;
    return c;
  }
  function drawMine() {
    const box = $('mine'), list = mine();
    box.innerHTML = '';
    if (!list.length) return;
    box.appendChild(h('h3', {}, T('Mes combats enregistrés sur ce navigateur')));
    box.appendChild(h('ul', { class: 'cv-mine' }, list.map((x) => h('li', {},
      h('a', { href: x.url, target: '_blank', rel: 'noopener' }, x.title || x.id),
      h('span', { class: 'muted small' }, new Date(x.at).toLocaleDateString(document.documentElement.lang || 'fr')),
      h('button', { type: 'button', onclick: (e) => { navigator.clipboard && navigator.clipboard.writeText(x.url); flash(e.target, T('Copié')); } }, T('Copier le lien')),
      h('button', { type: 'button', class: 'danger', onclick: async () => {
        if (!(await (window.RadarConfirm ? window.RadarConfirm(T('Supprimer ce combat ? Le lien ne marchera plus.'), { ok: T('Supprimer') }) : Promise.resolve(confirm(T('Supprimer ce combat ? Le lien ne marchera plus.')))))) return;
        const r = await fetch('/api/v1/combats/' + encodeURIComponent(x.id) + '/supprimer', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ token: x.token }) });
        if (r.ok || r.status === 404) { setMine(mine().filter((y) => y.id !== x.id)); drawMine(); }
      } }, T('Supprimer'))))));
  }
  drawMine();
  $('share').addEventListener('click', async () => {
    if (!B) return;
    const btn = $('share'), out = $('share-out');
    const o = opt();
    btn.disabled = true; out.className = 'small muted'; out.textContent = T('Enregistrement…');
    const clean = sanitized(o);
    // Aperçu pour Discord et les réseaux : l'image du design choisi
    const cv = document.createElement('canvas');
    R.drawCard(cv, R.model(clean, o), o);
    const uni = root.querySelector('[data-uni]');
    const csrfEl = document.querySelector('input[name=_csrf]');
    try {
      const r = await fetch('/api/v1/combats', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': csrfEl ? csrfEl.value : '' },
        body: JSON.stringify({ battle: clean, harvests: clean.harvests || [], opts: { lang: o.lang, skin, layout: o.layout, showBalance: o.showBalance, recycler: o.recycler, fuel: o.fuel, notes: o.notes, debrisFactor: o.debrisFactor, debrisFactorDef: o.debrisFactorDef, hyperTech: o.hyperTech, cargoBonus: o.cargoBonus, cargoRec: o.cargoRec, cargoReap: o.cargoReap, hideCoords: o.hideCoords, hideTech: o.hideTech, anonymize: o.anonymize, advanced: o.advanced, showMoon: o.showMoon, showTags: o.showTags, merge: o.merge, hideTime: o.hideTime, titleTpl: o.titleTpl, autoFuel: o.autoFuel, speedPct: o.speedPct, combustion: o.combustion, impulse: o.impulse, hyperdrive: o.hyperdrive, uni: o.uni },
          skin, title: $('title').value, public: $('public').value === '1', image: cv.toDataURL('image/png'), api_key: apiKey, host, universe_id: uni && uni.value ? +uni.value : null }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || r.status);
      setMine([{ id: j.id, url: j.url, token: j.token, title: $('title').value, at: Date.now() }].concat(mine()));
      lastShared = j.id;
      drawMine();
      out.className = 'small good';
      out.innerHTML = '';
      out.appendChild(h('a', { href: j.url, target: '_blank', rel: 'noopener' }, j.url));
      if (navigator.share && /Mobi|Android/i.test(navigator.userAgent)) navigator.share({ title: $('title').value, url: j.url }).catch(() => {});
      else if (navigator.clipboard) { navigator.clipboard.writeText(j.url).catch(() => {}); out.appendChild(h('span', { class: 'muted' }, ' · ' + T('lien copié'))); }
    } catch (e) {
      out.className = 'small bad';
      out.textContent = String(e.message) === 'rate_limited' ? T('Trop d\'enregistrements d\'affilée : réessaie dans quelques minutes.') : T('Échec de l\'enregistrement.');
    } finally { btn.disabled = false; }
  });

  // Publication dans un salon Discord par le bot du site (enregistre d'abord le lien si besoin)
  let lastShared = null;
  const dpub = $('dpub');
  if (dpub) dpub.addEventListener('click', async () => {
    const out = $('dpub-out');
    if (!lastShared) { $('share').click(); for (let i = 0; i < 40 && !lastShared; i++) await new Promise((r) => setTimeout(r, 250)); }
    if (!lastShared) { out.className = 'small bad'; out.textContent = T('Enregistre d\'abord le rapport.'); return; }
    dpub.disabled = true; out.className = 'small muted'; out.textContent = T('Publication…');
    const M = R.model(sanitized(opt()), opt());
    const lines = [M.t.att + ' : ' + R.short(M.S.A.cost.total, 'fr') + ' ' + T('de pertes'), M.t.def + ' : ' + R.short(M.S.D.cost.total, 'fr') + ' ' + T('de pertes'),
      M.t.debris + ' : ' + R.short(M.S.debrisTotal, 'fr') + (M.S.lootTotal ? ' · ' + M.t.loot + ' : ' + R.short(M.S.lootTotal, 'fr') : ''),
      M.t.balance + ' : ' + M.t.att + ' ' + (M.S.gainA >= 0 ? '+' : '−') + R.short(Math.abs(M.S.gainA), 'fr') + ' · ' + M.t.def + ' ' + (M.S.gainD >= 0 ? '+' : '−') + R.short(Math.abs(M.S.gainD), 'fr')];
    const csrfEl = document.querySelector('input[name=_csrf]');
    try {
      const r = await fetch('/api/v1/discord/publier', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': csrfEl ? csrfEl.value : '' },
        body: JSON.stringify({ id: lastShared, channel: +$('dchan').value, text: lines.join('\n') }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.message || j.error || r.status);
      out.className = 'small good'; out.textContent = T('Publié sur Discord.');
    } catch (e) { out.className = 'small bad'; out.textContent = T('Discord a refusé : ') + e.message; }
    finally { dpub.disabled = false; }
  });

  // ------------------------------------------------------------ Mémoire du navigateur
  function save() {
    try {
      const o = {}; root.querySelectorAll('[data-o]').forEach((el) => { o[el.dataset.o] = el.type === 'checkbox' ? el.checked : el.value; });
      localStorage.setItem(STORE, JSON.stringify({ text: text.value, fmt, skin, o, B: text.value.trim() ? null : B, links: LINKS }));
    } catch (e) {}
  }
  try {
    const s = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (s) {
      for (const k in (s.o || {})) { const el = root.querySelector('[data-o="' + k + '"]'); if (el) { if (el.type === 'checkbox') el.checked = s.o[k]; else el.value = s.o[k]; } }
      if (s.skin && R.SKINS[s.skin]) { skin = s.skin; drawSkins(); }
      if (s.links) for (const k in LINKS) LINKS[k] = (s.links[k] || []).filter((x) => x.data); drawLinks();
      if (s.fmt) { fmt = s.fmt; root.querySelectorAll('[data-fmt]').forEach((x) => x.setAttribute('aria-selected', String(x.dataset.fmt === fmt))); }
      if (s.text) { text.value = s.text; read(); } else if (s.B) { B = s.B; drawEdit(); render(); }
    }
  } catch (e) {}
  if (/[?&]depuis=simulateur/.test(location.search) && lastSim && lastSim.A) simBtn.click();
  try {
    const shared = JSON.parse(sessionStorage.getItem('radar.convert.open') || 'null');
    if (shared && shared.battle) {
      sessionStorage.removeItem('radar.convert.open');
      text.value = ''; B = shared.battle; harvests = shared.harvests || [];
      if (shared.opts) for (const k in shared.opts) { const el = root.querySelector('[data-o="' + k + '"]'); if (el) { if (el.type === 'checkbox') el.checked = !!shared.opts[k]; else el.value = shared.opts[k]; } }
      if (shared.opts && R.SKINS[shared.opts.skin]) { skin = shared.opts.skin; drawSkins(); }
      showWarnings([]); drawEdit(); render();
    }
  } catch (e) {}
  // Depuis l'extension : « Convertir » sous un rapport de combat du jeu. Les données restent dans l'adresse (#cr=…), jamais envoyées au serveur.
  try {
    const m = /[#&]cr=([A-Za-z0-9_-]+)/.exec(location.hash);
    if (m) {
      const b64 = m[1].replace(/-/g, '+').replace(/_/g, '/');
      const json = decodeURIComponent(escape(atob(b64 + '==='.slice((b64.length + 3) % 4))));
      const d = JSON.parse(json);
      B = R.fromRaw(d.fleets, d.result, { coords: d.coords, date: d.date, key: d.key, me: d.me || null });
      const acc = d.acc || {};
      const setO = (k, v) => { const el = root.querySelector('[data-o="' + k + '"]'); if (el && v != null && v !== '') el.value = v; };
      setO('hyperTech', acc.hyperTech); setO('cargoRec', acc.cargoRec); setO('cargoReap', acc.cargoReap);
      text.value = ''; harvests = [];
      history.replaceState(null, '', location.pathname + location.search);
      showWarnings(B.warnings); drawEdit(); render(); save();
    }
  } catch (e) { showWarnings(['Les données du rapport n\'ont pas pu être lues.']); }
})();
