/*
 * Radar Galactique — simulateur de mission d'anomalie (Orion), vague après vague. La page prépare les réglages,
 * le calcul tourne dans anomaly-worker.js pour ne pas figer l'écran. Réglages gardés dans le navigateur.
 */
(function () {
  'use strict';
  const root = document.querySelector('[data-anom]');
  const C = window.RadarCalc;
  if (!root || !C) return;
  const T = window.T || ((x) => x);
  const LOC = document.documentElement.lang || 'fr';
  const fmt = (n) => Math.round(n || 0).toLocaleString(LOC);
  const short = (n) => { const a = Math.abs(n); return a >= 1e9 ? (n / 1e9).toFixed(2) + ' G' : a >= 1e6 ? (n / 1e6).toFixed(1) + ' M' : a >= 1e4 ? Math.round(n / 1e3) + ' k' : fmt(n); };
  const $ = (s) => root.querySelector(s);
  const k = (n) => root.querySelector('[data-k="' + n + '"]');
  const num = (n) => { const v = parseFloat(k(n) && k(n).value); return isNaN(v) ? 0 : v; };
  const STORE = 'radar.anomaly.v1';
  const SHIPS = [204, 205, 206, 207, 215, 211, 213, 218, 219, 214, 202, 203, 209];
  // Force habituelle d'une vague (médiane observée), en % de la flotte envoyée
  const MISSIONS = [
    ['Rencontre d\'extraterrestres', 2.9], ['Rencontre mineure d\'extraterrestres', 1.8], ['Rencontre intermédiaire d\'extraterrestres', 2.0],
    ['Rencontre intermédiaire de pirates', 2.4], ['Escadron de chasseurs', 1.9], ['Patrouille de chasseurs', 7.1], ['Anomalie', 3.0],
    ['Ressource : métal', 1.8], ['Ressource : cristal', 1.7], ['Ressource : deutérium', 1.1], ['Épave égarée', 1.9], ['Sauvetage', 3.0],
    ['Sauvetage de forme de vie', 2.1], ['Défense', 4.6], ['Mission chaotique', 8.2], ['Planque de pirates', 3.8],
  ];
  // Formations ennemies observées (part de la valeur de la vague par vaisseau) et leur fréquence
  const ARCH = [
    { n: 31, mix: { 202: 0.0031, 204: 0.0412, 205: 0.078, 206: 0.1104, 207: 0.126, 213: 0.1619, 215: 0.2603, 218: 0.2191 } },
    { n: 26, mix: { 202: 0.0088, 204: 0.0681, 205: 0.1859, 206: 0.2615, 207: 0.1385, 211: 0.01, 213: 0.1377, 215: 0.1895 } },
    { n: 22, mix: { 204: 0.6887, 206: 0.3113 } },
    { n: 20, mix: { 204: 0.1085, 205: 0.1355, 206: 0.2012, 207: 0.1445, 213: 0.0961, 215: 0.193, 218: 0.1212 } },
    { n: 17, mix: { 202: 0.2584, 204: 0.7416 } },
    { n: 17, mix: { 204: 0.1219, 205: 0.0642, 206: 0.1796, 207: 0.1188, 215: 0.1767, 218: 0.3387 } },
    { n: 15, mix: { 204: 0.118, 206: 0.286, 213: 0.1236, 215: 0.4159, 219: 0.0566 } },
    { n: 15, mix: { 205: 1 } },
    { n: 14, mix: { 204: 0.1191, 206: 0.2981, 207: 0.1906, 209: 0.1193, 215: 0.2729 } },
    { n: 14, mix: { 204: 0.111, 205: 0.2586, 206: 0.4162, 213: 0.2143 } },
    { n: 13, mix: { 204: 0.0972, 206: 0.4408, 207: 0.4621 } },
    { n: 12, mix: { 202: 0.0826, 204: 0.1636, 205: 0.4363, 206: 0.3175 } },
    { n: 11, mix: { 204: 0.1309, 205: 0.2118, 206: 0.316, 207: 0.1419, 215: 0.1994 } },
    { n: 10, mix: { 202: 0.0773, 203: 0.0737, 204: 0.1269, 205: 0.3307, 206: 0.3914 } },
    { n: 9, mix: { 204: 0.151, 205: 0.2897, 206: 0.2673, 207: 0.292 } },
    { n: 9, mix: { 204: 0.3164, 205: 0.4353, 214: 0.2484 } },
    { n: 9, mix: { 204: 1 } },
    { n: 6, mix: { 202: 0.1183, 204: 0.339, 205: 0.5427 } },
    { n: 4, mix: { 204: 0.1737, 206: 0.2355, 207: 0.2581, 213: 0.1077, 214: 0.1543, 215: 0.0708 } },
    { n: 3, mix: { 202: 0.0038, 204: 0.0727, 206: 0.1979, 207: 0.1234, 213: 0.1092, 214: 0.0657, 215: 0.18, 218: 0.2473 } },
    { n: 3, mix: { 214: 1 } },
  ];

  // Noms des vaisseaux et défenses dans les langues du jeu (pour lire la composition collée)
  const ALIAS = {
    202: ['petit transporteur', 'small cargo', 'kleiner transporter', 'nave pequeña de carga'], 203: ['grand transporteur', 'large cargo', 'großer transporter', 'nave grande de carga'],
    204: ['chasseur léger', 'light fighter', 'leichter jäger', 'cazador ligero'], 205: ['chasseur lourd', 'heavy fighter', 'schwerer jäger', 'cazador pesado'],
    206: ['croiseur', 'cruiser', 'kreuzer', 'crucero'], 207: ['vaisseau de bataille', 'battleship', 'schlachtschiff', 'nave de batalla'],
    215: ['traqueur', 'battlecruiser', 'schlachtkreuzer', 'acorazado'], 211: ['bombardier', 'bomber', 'bombardero'], 213: ['destructeur', 'destroyer', 'zerstörer', 'destructor'],
    214: ['étoile de la mort', 'deathstar', 'death star', 'todesstern', 'estrella de la muerte'], 218: ['faucheur', 'reaper', 'segador'], 219: ['éclaireur', 'pathfinder', 'pionier', 'explorador'],
    209: ['recycleur', 'recycler', 'reciclador'], 210: ['sonde d\'espionnage', 'espionage probe', 'spionagesonde', 'sonda de espionaje'], 208: ['vaisseau de colonisation', 'colony ship', 'kolonieschiff', 'colonizador'],
    401: ['lanceur de missiles', 'rocket launcher', 'raketenwerfer', 'lanzamisiles'], 402: ['artillerie laser légère', 'light laser', 'leichtes lasergeschütz', 'láser pequeño'],
    403: ['artillerie laser lourde', 'heavy laser', 'schweres lasergeschütz', 'láser grande'], 404: ['canon de gauss', 'gauss cannon', 'gaußkanone', 'cañón gauss'],
    405: ['artillerie à ions', 'ion cannon', 'ionengeschütz', 'cañón iónico'], 406: ['lanceur de plasma', 'plasma turret', 'plasmawerfer', 'cañón de plasma'],
    407: ['petit bouclier', 'small shield dome', 'kleine schildkuppel', 'cúpula pequeña de protección'], 408: ['grand bouclier', 'large shield dome', 'große schildkuppel', 'cúpula grande de protección'],
  };
  const NAMES = [];
  for (const id in ALIAS) ALIAS[id].forEach((a) => NAMES.push([a, +id]));
  NAMES.sort((x, y) => y[0].length - x[0].length);   // le nom le plus long d'abord
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const NAME_RX = new RegExp('(' + NAMES.map((n) => esc(n[0])).join('|') + ')\\s*[:x×]?\\s*([0-9][0-9.,\\s\u00a0\u202f]*)', 'gi');
  /** Objets JSON successifs dans un texte (export « API » du simulateur du jeu), lus en comptant les accolades. */
  function jsonObjects(text) {
    const out = [];
    let depth = 0, start = -1, inStr = false, escp = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (inStr) { if (escp) escp = false; else if (c === '\\') escp = true; else if (c === '"') inStr = false; continue; }
      if (c === '"') inStr = true;
      else if (c === '{') { if (depth++ === 0) start = i; }
      else if (c === '}' && depth > 0 && --depth === 0) { try { out.push(JSON.parse(text.slice(start, i + 1))); } catch (e) { /* bloc illisible */ } }
    }
    return out;
  }
  /** Un export API → {units, tech} : vaisseaux et défenses, technologies (niveaux) + bonus par vaisseau ramenés en niveaux. */
  function fromApi(o) {
    const units = {};
    let bw = 0, bs = 0, ba = 0, tv = 0;
    const addList = (list) => {
      if (!list) return;
      const entries = Array.isArray(list) ? list.map((x) => [x.id || x.type || x.technologyId, x]) : Object.entries(list);
      for (const [id, x] of entries) {
        const n = +(x && typeof x === 'object' ? x.amount : x) || 0;
        if (!n || !C.UNITS[id]) continue;
        units[id] = (units[id] || 0) + n;
        const v = n * (C.UNITS[id][1] + C.UNITS[id][2] + C.UNITS[id][3]);
        if (x && typeof x === 'object') { bw += (+x.weapon || 0) * v; bs += (+x.shield || 0) * v; ba += (+x.armor || 0) * v; }
        tv += v;
      }
    };
    addList(o.ships); addList(o.defenses);
    const r = o.researches || {};
    const tech = { weapons: (+r[109] || 0) + (tv ? bw / tv / 10 : 0), shield: (+r[110] || 0) + (tv ? bs / tv / 10 : 0), armor: (+r[111] || 0) + (tv ? ba / tv / 10 : 0) };
    return { units, tech };
  }
  /** Texte collé → liste de vagues. Exports API du jeu (un objet JSON par vague, avec leurs technologies),
   *  ou texte : une vague commence à « Vague N » / « Wave N » / « Welle N » / « Oleada N ». */
  function parseWaves(text) {
    if (/\{\s*"/.test(text || '')) {
      const api = jsonObjects(String(text)).filter((o) => o && (o.ships || o.defenses)).map(fromApi).filter((x) => Object.keys(x.units).length);
      if (api.length) return api.map((x) => Object.assign(x.units, { _tech: x.tech }));
    }
    const parts = String(text || '').split(/(?:vague|wave|welle|oleada)\s*\d+/i);
    const waves = [];
    for (const p of parts) {
      const w = {};
      let m;
      NAME_RX.lastIndex = 0;
      while ((m = NAME_RX.exec(p))) {
        const hit = NAMES.find((n) => n[0] === m[1].toLowerCase());
        const n = parseInt(m[2].replace(/[^0-9]/g, ''), 10) || 0;
        if (hit && n > 0) w[hit[1]] = (w[hit[1]] || 0) + n;
      }
      if (Object.keys(w).length) waves.push(w);
    }
    return waves;
  }
  const modeSync = () => {
    const known = k('mode').value === 'known';
    root.querySelectorAll('[data-known]').forEach((x) => { x.hidden = !known; });
    root.querySelectorAll('[data-est]').forEach((x) => { x.hidden = known; });
    root.querySelectorAll('[data-mode]').forEach((b) => { b.classList.toggle('on', b.dataset.mode === k('mode').value); b.setAttribute('aria-pressed', String(b.dataset.mode === k('mode').value)); });
    const note = $('[data-etech-note]');
    if (note) note.textContent = known ? T('(utilisées seulement pour un collage en texte : les exports API donnent les leurs)') : '';
    // Vagues connues : le simulateur du jeu remplace le formulaire (flotte, résultats)
    const fc = $('[data-fleet-card]'); if (fc) fc.hidden = known;
    $('[data-out]').hidden = known || !$('[data-kpis]').children.length;
    const lay = root.querySelector('.anom-layout'); if (lay) lay.classList.toggle('one', known);
    if (known) openInline(); else { const box = $('[data-inline-sim]'); if (box) { box.hidden = true; box.textContent = ''; } }
  };
  let inlineKey = '';
  function openInline() {
    const box = $('[data-inline-sim]');
    if (!box || !window.RadarAnomSim || !window.RadarAnomSim.openData) return;
    const w = parseWaves(k('paste').value);
    if (!w.length) { box.hidden = true; box.textContent = ''; inlineKey = ''; return; }
    const key = JSON.stringify(w) + '|' + JSON.stringify(w.map((x) => x._tech || null));
    if (key === inlineKey && box.children.length) { box.hidden = false; return; }
    inlineKey = key;
    const et = { weapons: num('ew') / 10, shield: num('es') / 10, armor: num('ea') / 10 };
    const W = w.map((x, i) => { const units = Object.assign({}, x); delete units._tech; return { label: T('Vague') + ' ' + (i + 1), eta: '', clock: '', units, tech: x._tech || et }; });
    box.hidden = false;
    window.RadarAnomSim.openData(W, {}, { title: T('Mission d\'anomalie'), coords: '' }, { inline: box, fleet: fleet(), tech: { w: num('mw'), s: num('ms'), a: num('ma') } });
  }
  root.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { k('mode').value = b.dataset.mode; modeSync(); save(); }));
  const apiT = $('[data-api-toggle]'), apiB = $('[data-api-box]');
  if (apiT && apiB) apiT.addEventListener('click', () => { apiB.hidden = !apiB.hidden; apiT.setAttribute('aria-expanded', String(!apiB.hidden)); if (!apiB.hidden) apiB.querySelector('textarea').focus(); });
  const showParsed = () => {
    const w = parseWaves(k('paste').value);
    const p = $('[data-parsed]');
    p.className = 'anom-parsed' + (k('paste').value.trim() ? (w.length ? ' ok' : ' ko') : '');
    // Exports API : chaque vague porte ses technologies, le bloc des technologies ennemies ne sert plus
    const et = $('[data-etech]'); if (et) et.hidden = k('mode').value === 'known' && w.length > 0 && w.every((x) => x._tech);
    p.textContent = k('paste').value.trim() ? (w.length ? '✓ ' + w.length + ' ' + T('vague(s) lue(s)') + ' · ' + w.map((x, i) => T('V') + (i + 1) + ' ' + short(Object.entries(x).filter(([id]) => id !== '_tech').reduce((t, [id, n]) => t + (C.UNITS[id] ? (C.UNITS[id][1] + C.UNITS[id][2] + C.UNITS[id][3]) * n : 0), 0))).join(' · ') : T('Aucune vague reconnue : colle les exports API ou le texte de la mission.')) : '';
    return w;
  };

  const box = $('[data-ships]');
  SHIPS.forEach((id) => {
    const l = document.createElement('label'); l.className = 'anom-ship';
    const n = document.createElement('span'); n.textContent = T(C.UNITS[id][0]);
    const i = document.createElement('input'); i.type = 'number'; i.min = '0'; i.step = '1'; i.dataset.ship = String(id); i.placeholder = '0'; i.inputMode = 'numeric';
    const sync = () => l.classList.toggle('has', (+i.value || 0) > 0);
    i.addEventListener('input', sync); l._sync = sync;
    l.append(n, i); box.appendChild(l);
  });
  const syncShips = () => box.querySelectorAll('.anom-ship').forEach((l) => l._sync && l._sync());
  const ms = k('mission');
  MISSIONS.forEach(([name, r]) => ms.add(new Option(T(name) + ' · ' + String(r).replace('.', ',') + ' %', String(r))));
  ms.addEventListener('change', () => { k('ratio').value = ms.value; save(); });

  function fleet() { const o = {}; root.querySelectorAll('[data-ship]').forEach((i) => { const n = Math.floor(+i.value || 0); if (n > 0) o[i.dataset.ship] = n; }); return o; }
  function save() {
    const o = { ships: fleet() };
    root.querySelectorAll('[data-k]').forEach((i) => { o[i.dataset.k] = i.value; });
    try { localStorage.setItem(STORE, JSON.stringify(o)); } catch (e) { /* stockage indisponible */ }
  }
  try {
    const o = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (o) {
      root.querySelectorAll('[data-k]').forEach((i) => { if (o[i.dataset.k] != null) i.value = o[i.dataset.k]; });
      root.querySelectorAll('[data-ship]').forEach((i) => { i.value = o.ships && o.ships[i.dataset.ship] ? o.ships[i.dataset.ship] : ''; });
    }
  } catch (e) { /* réglages illisibles */ }
  if (!Object.keys(fleet()).length) root.querySelector('[data-ship="215"]').value = '100000';
  modeSync(); showParsed();
  // Export API de ta propre flotte : vaisseaux et pourcentages (niveau × 10 + bonus)
  const myApi = $('[data-myapi]');
  if (myApi) myApi.addEventListener('input', () => {
    const o = jsonObjects(myApi.value).find((x) => x && x.ships);
    const out = $('[data-myapi-out]');
    if (!o) { out.textContent = myApi.value.trim() ? T('Export API non reconnu.') : ''; return; }
    const x = fromApi(o);
    root.querySelectorAll('[data-ship]').forEach((i) => { i.value = x.units[i.dataset.ship] || ''; });
    syncShips();
    k('mw').value = String(Math.round(x.tech.weapons * 10)); k('ms').value = String(Math.round(x.tech.shield * 10)); k('ma').value = String(Math.round(x.tech.armor * 10));
    out.textContent = T('Flotte et technologies remplies.'); save();
  });
  syncShips();
  let pasteT = 0;
  k('paste').addEventListener('input', () => { showParsed(); clearTimeout(pasteT); pasteT = setTimeout(() => { if (k('mode').value === 'known') openInline(); }, 350); });
  // Vagues reçues de l'extension : le bloc de collage est replié en une ligne (« Modifier » le rouvre)
  function extFold(w) {
    const card = k('paste').closest('.anom-card'), bar = $('[data-extbar]');
    if (!card || !bar || !w || !w.length) return;
    card.classList.add('from-ext'); bar.hidden = false;
    $('[data-extsum]').textContent = w.length + ' ' + T('vague(s) reprise(s) de la mission dans le jeu');
    $('[data-extedit]').addEventListener('click', () => { card.classList.remove('from-ext'); bar.hidden = true; k('paste').focus(); }, { once: true });
  }
  // Composition transmise par l'extension : #vagues=<JSON [{id: n}, …]>
  try {
    const h = new URLSearchParams(location.hash.slice(1)).get('vagues');
    if (h) {
      const w = JSON.parse(h);
      if (Array.isArray(w) && w.length && w[0] && w[0].ships) {
        // Exports API transmis par l'extension : un bloc JSON par vague
        k('mode').value = 'known';
        k('paste').value = w.map((o) => JSON.stringify(o)).join('\n\n');
        modeSync(); const pw = showParsed(); save();
        extFold(pw);
      } else if (Array.isArray(w) && w.length) {
        k('mode').value = 'known';
        k('paste').value = w.map((x, i) => T('Vague') + ' ' + (i + 1) + '\n' + Object.entries(x).map(([id, n]) => (C.UNITS[id] ? C.UNITS[id][0] : id) + ' ' + n).join('\n')).join('\n');
        modeSync(); showParsed();
      }
    }
  } catch (e) { /* lien illisible */ }
  root.addEventListener('change', save);

  let worker = null;
  const tp = (w, s, a) => ({ weapons: w / 10, shield: s / 10, armor: a / 10 });
  const unitsLine = (u) => Object.entries(u).filter(([, v]) => v >= 0.5).sort((a, b) => b[1] - a[1]).map(([id, v]) => fmt(v) + ' ' + T(C.UNITS[id][0])).join(', ');
  $('[data-run]').addEventListener('click', () => {
    const f = fleet();
    if (!Object.keys(f).length) { $('[data-status]').textContent = T('Saisis ta flotte.'); return; }
    const known = k('mode').value === 'known' ? showParsed() : null;
    if (known && !known.length) { $('[data-status]').textContent = T('Colle la composition des vagues, ou choisis « Estimées ».'); return; }
    if (worker) worker.terminate();
    worker = new Worker(root.dataset.worker);
    $('[data-status]').textContent = T('Calcul en cours…');
    $('[data-run]').disabled = true;
    worker.onmessage = (e) => {
      $('[data-run]').disabled = false;
      if (e.data.error) { $('[data-status]').textContent = e.data.error; return; }
      $('[data-status]').textContent = '';
      show(e.data.result, f);
    };
    worker.postMessage({ calcUrl: new URL(root.dataset.calc, location.href).href, opts: {
      fleet: f, myTech: tp(num('mw'), num('ms'), num('ma')), enemyTech: tp(num('ew'), num('es'), num('ea')),
      ratio: num('ratio'), waves: Math.max(1, Math.min(20, Math.round(num('waves')))), trials: Math.round(num('trials')) || 30,
      archetypes: ARCH, known, seed: Date.now() & 0x7fffffff } });
  });

  function show(r, f) {
    $('[data-out]').hidden = false;
    const pct = r.v0 ? r.avgLoss / r.v0 * 100 : 0;
    const kp = $('[data-kpis]'); kp.textContent = '';
    const card = (l, v, s, cls) => { const d = document.createElement('div'); const a = document.createElement('span'); a.className = 'l'; a.textContent = l; const b = document.createElement('span'); b.className = 'v' + (cls ? ' ' + cls : ''); b.textContent = v; d.append(a, b); if (s) { const c = document.createElement('span'); c.className = 's muted'; c.textContent = s; d.appendChild(c); } kp.appendChild(d); };
    card(T('Pertes moyennes'), short(r.avgLoss), pct.toFixed(2).replace('.', ',') + ' % ' + T('de la flotte'), r.avgLoss > 0 ? 'bad' : 'good');
    card(T('Mission sans aucune perte'), r.zeroPct + ' %', T('des missions simulées'), r.zeroPct >= 80 ? 'good' : '');
    card(T('Au pire'), short(r.worst), T('9 fois sur 10 sous') + ' ' + short(r.p90));
    card(T('Vague ennemie'), short(r.wave), T('flotte envoyée') + ' ' + short(r.v0));
    card(T('Débris par mission'), short(r.debris), T('métal et cristal'));
    if (r.wipedPct) card(T('Flotte détruite'), r.wipedPct + ' %', T('avant la dernière vague'), 'bad');
    const tb = $('[data-waves]'); tb.textContent = '';
    r.waves.forEach((w, i) => {
      const tr = document.createElement('tr');
      const th = document.createElement('th'); th.scope = 'row'; th.textContent = String(i + 1);
      const td = (t, c) => { const x = document.createElement('td'); x.className = c || 'num'; x.textContent = t; return x; };
      tr.append(th, td(short(w.enemy)), td(w.loss ? short(w.loss) : '0', 'num ' + (w.loss ? 'bad' : 'good')), td(w.zeroPct + ' %'), td(unitsLine(w.lossUnits) || '—', 'small'));
      tb.appendChild(tr);
    });
    const left = unitsLine(r.final);
    $('[data-final]').textContent = T('Flotte au retour (moyenne)') + ' : ' + (left || T('rien')) + ' · ' + r.trials + ' ' + T('missions simulées');
  }
})();
