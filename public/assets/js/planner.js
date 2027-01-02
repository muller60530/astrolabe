/*
 * Radar Galactique — planificateur de coûts : un panier de bâtiments et de recherches, le total niveau par niveau,
 * et le temps qu'il faut pour réunir les ressources avec sa production. Coût d'un niveau N : base × facteur^(N-1).
 * Le panier reste dans le navigateur ; rien n'est envoyé au serveur.
 */
(function () {
  'use strict';
  const root = document.querySelector('[data-planner]');
  if (!root) return;
  const T = window.T || ((x) => x);
  const LOC = document.documentElement.lang || 'fr';
  const fmt = (n) => Math.round(n || 0).toLocaleString(LOC);
  const short = (n) => { const a = Math.abs(n); return a >= 1e9 ? (n / 1e9).toFixed(2) + ' G' : a >= 1e6 ? (n / 1e6).toFixed(1) + ' M' : a >= 1e4 ? Math.round(n / 1e3) + ' k' : fmt(n); };
  const $ = (s) => root.querySelector(s);
  const k = (n) => root.querySelector('[data-k="' + n + '"]');
  const num = (n) => { const v = parseFloat(k(n) && k(n).value); return isNaN(v) ? 0 : v; };
  const STORE = 'radar.planner.v1';

  // [libellé, métal, cristal, deutérium, facteur, recherche ?]
  const ITEMS = {
    1: ['Mine de métal', 60, 15, 0, 1.5], 2: ['Mine de cristal', 48, 24, 0, 1.6], 3: ['Synthétiseur de deutérium', 225, 75, 0, 1.5],
    4: ['Centrale électrique solaire', 75, 30, 0, 1.5], 12: ['Centrale électrique de fusion', 900, 360, 180, 1.8],
    14: ['Usine de robots', 400, 120, 200, 2], 15: ['Usine de nanites', 1000000, 500000, 100000, 2], 21: ['Chantier spatial', 400, 200, 100, 2],
    22: ['Hangar de métal', 1000, 0, 0, 2], 23: ['Hangar de cristal', 1000, 500, 0, 2], 24: ['Réservoir de deutérium', 1000, 1000, 0, 2],
    31: ['Laboratoire de recherche', 200, 400, 200, 2], 33: ['Terraformeur', 0, 50000, 100000, 2], 34: ['Dépôt de ravitaillement', 20000, 40000, 0, 2],
    36: ['Dock spatial', 200, 0, 50, 5], 44: ['Silo de missiles', 20000, 20000, 1000, 2],
    41: ['Base lunaire', 20000, 40000, 20000, 2], 42: ['Phalange de capteur', 20000, 40000, 20000, 2], 43: ['Porte de saut spatial', 2000000, 4000000, 2000000, 2],
    106: ['Technologie Espionnage', 200, 1000, 200, 2, 1], 108: ['Technologie Ordinateur', 0, 400, 600, 2, 1], 109: ['Technologie Armes', 800, 200, 0, 2, 1],
    110: ['Technologie Bouclier', 200, 600, 0, 2, 1], 111: ['Technologie Protection des vaisseaux', 1000, 0, 0, 2, 1], 113: ['Technologie Énergie', 0, 800, 400, 2, 1],
    114: ['Technologie Hyperespace', 0, 4000, 2000, 2, 1], 115: ['Réacteur à combustion', 400, 0, 600, 2, 1], 117: ['Réacteur à impulsion', 2000, 4000, 600, 2, 1],
    118: ['Propulsion hyperespace', 10000, 20000, 6000, 2, 1], 120: ['Technologie Laser', 200, 100, 0, 2, 1], 121: ['Technologie Ions', 1000, 300, 100, 2, 1],
    122: ['Technologie Plasma', 2000, 4000, 1000, 2, 1], 123: ['Réseau de recherche intergalactique', 240000, 400000, 160000, 2, 1], 124: ['Astrophysique', 4000, 8000, 4000, 1.75, 1],
  };
  const GROUPS = [['Bâtiments', [1, 2, 3, 4, 12, 14, 15, 21, 22, 23, 24, 31, 33, 34, 36, 44]], ['Lune', [41, 42, 43]], ['Recherches', [106, 108, 109, 110, 111, 113, 114, 115, 117, 118, 120, 121, 122, 123, 124]]];
  const sel = k('item');
  GROUPS.forEach(([g, ids]) => {
    const og = document.createElement('optgroup'); og.label = T(g);
    ids.forEach((id) => og.appendChild(new Option(T(ITEMS[id][0]), String(id))));
    sel.appendChild(og);
  });

  // Coût des niveaux from+1 … to
  function costOf(id, from, to) {
    const it = ITEMS[id]; const out = [0, 0, 0];
    for (let l = from + 1; l <= to; l++) for (let r = 0; r < 3; r++) out[r] += Math.floor(it[r + 1] * Math.pow(it[4], l - 1));
    return out;
  }
  let cart = [];
  const rate = () => { const r = (k('rate').value || '3:2:1').split(':').map(Number); return [1, r[0] / r[1], r[0] / r[2]]; };
  const msu = (c) => { const w = rate(); return c[0] * w[0] + c[1] * w[1] + c[2] * w[2]; };

  function add(times) {
    const id = +sel.value, from = Math.max(0, Math.round(num('from'))), to = Math.round(num('to'));
    if (!ITEMS[id] || to <= from) { k('to').focus(); return; }
    const n = ITEMS[id][5] ? 1 : Math.max(1, Math.round(times));
    cart.push({ id, from, to, n });
    k('from').value = String(to); k('to').value = String(to + 1);
    render();
  }
  const dur = (d) => !isFinite(d) ? T('jamais (production nulle)') : d <= 0 ? T('tout de suite') : d < 1 ? Math.ceil(d * 24) + ' h' : (d < 10 ? d.toFixed(1) : Math.round(d)) + ' ' + T('j');
  const td = (txt, cls) => { const c = document.createElement('td'); c.className = cls || 'num'; c.textContent = txt; return c; };

  function render() {
    const tb = $('[data-cart]'); tb.textContent = '';
    const tot = [0, 0, 0];
    cart.forEach((x, i) => {
      const c = costOf(x.id, x.from, x.to).map((v) => v * x.n);
      c.forEach((v, r) => { tot[r] += v; });
      const tr = document.createElement('tr');
      const th = document.createElement('th'); th.scope = 'row';
      th.textContent = T(ITEMS[x.id][0]) + ' ' + (x.to - x.from > 1 ? (x.from + 1) + '→' + x.to : x.to) + (x.n > 1 ? ' × ' + x.n + ' ' + T('planètes') : '');
      const rm = document.createElement('button'); rm.type = 'button'; rm.className = 'btn ghost small'; rm.textContent = '✕'; rm.title = T('Retirer');
      rm.setAttribute('aria-label', T('Retirer') + ' ' + th.textContent);
      rm.addEventListener('click', () => { cart.splice(i, 1); render(); });
      const last = document.createElement('td'); last.appendChild(rm);
      tr.append(th, td(short(c[0])), td(short(c[1])), td(short(c[2])), td(short(msu(c)), 'num hide-sm'), last);
      tb.appendChild(tr);
    });
    const tf = $('[data-total]'); tf.textContent = '';
    if (cart.length) {
      const tr = document.createElement('tr'); const th = document.createElement('th'); th.scope = 'row'; th.textContent = T('Total');
      tr.append(th, td(fmt(tot[0])), td(fmt(tot[1])), td(fmt(tot[2])), td(short(msu(tot)), 'num hide-sm'), document.createElement('td'));
      tf.appendChild(tr);
    }
    $('[data-empty]').hidden = cart.length > 0;
    // Temps pour réunir : la ressource la plus lente décide
    const prod = [num('pM'), num('pC'), num('pD')], have = [num('hM'), num('hC'), num('hD')];
    const need = tot.map((v, r) => Math.max(0, v - have[r]));
    const eta = $('[data-eta]');
    if (!cart.length) eta.textContent = '';
    else if (!prod.some((p) => p > 0)) eta.textContent = T('Saisis ta production par jour pour savoir quand tout sera réuni.');
    else {
      const days = need.map((v, r) => (v <= 0 ? 0 : prod[r] > 0 ? v / prod[r] : Infinity));
      const worst = Math.max(...days), wi = days.indexOf(worst);
      const names = [T('métal'), T('cristal'), T('deutérium')];
      eta.textContent = T('Tout réuni dans') + ' ' + dur(worst) + (worst > 0 && isFinite(worst) ? ' · ' + T('le plus long') + ' : ' + names[wi]
        + ' (' + T('manque') + ' ' + short(need[wi]) + ')' : '')
        + (isFinite(worst) && worst > 0 ? ' · ' + new Date(Date.now() + worst * 86400000).toLocaleString(LOC, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
    }
    save();
  }
  function save() {
    const o = { cart };
    root.querySelectorAll('[data-k]').forEach((i) => { o[i.dataset.k] = i.value; });
    try { localStorage.setItem(STORE, JSON.stringify(o)); } catch (e) { /* stockage indisponible */ }
  }
  try {
    const o = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (o) { cart = Array.isArray(o.cart) ? o.cart.filter((x) => ITEMS[x.id]) : []; root.querySelectorAll('[data-k]').forEach((i) => { if (o[i.dataset.k] != null) i.value = o[i.dataset.k]; }); }
  } catch (e) { cart = []; }
  // Empire transmis par l'extension : planètes et production par jour
  try {
    const h = new URLSearchParams(location.hash.slice(1)).get('empire');
    if (h) {
      const d = JSON.parse(h);
      ['planets', 'pM', 'pC', 'pD'].forEach((x) => { if (d[x] != null && !isNaN(d[x]) && k(x)) k(x).value = String(d[x]); });
      history.replaceState(null, '', location.pathname + location.search);
    }
  } catch (e) { /* lien illisible */ }
  $('[data-add]').addEventListener('click', () => add(num('times')));
  $('[data-add-all]').addEventListener('click', () => add(num('planets')));
  $('[data-clear]').addEventListener('click', () => { cart = []; render(); });
  root.querySelectorAll('.plan-prod [data-k]').forEach((i) => i.addEventListener('input', render));
  render();
})();
