/*
 * Radar Galactique — amortissement : quelles améliorations rapportent le plus vite.
 * Mines (par planète), technologie plasma (tout l'empire) et nouvelle colonie (astrophysique + colonisation + mines).
 * Formules du jeu : production 30/20/10 × N × 1,1^N, bonus de position, plasma (1 / 0,66 / 0,33 % par niveau),
 * Collecteur +25 %, officiers, formes de vie saisies en pourcentage ; énergie comptée en satellites solaires.
 * Rien n'est envoyé au serveur ; les réglages restent dans le navigateur.
 */
(function () {
  'use strict';
  const root = document.querySelector('[data-amort]');
  if (!root) return;
  const T = window.T || ((x) => x);
  const LOC = document.documentElement.lang || 'fr';
  const fmt = (n) => Math.round(n || 0).toLocaleString(LOC);
  const short = (n) => { const a = Math.abs(n); return a >= 1e9 ? (n / 1e9).toFixed(2) + ' G' : a >= 1e6 ? (n / 1e6).toFixed(1) + ' M' : a >= 1e4 ? Math.round(n / 1e3) + ' k' : fmt(n); };
  const $ = (s) => root.querySelector(s);
  const k = (n) => root.querySelector('[data-k="' + n + '"]');
  const num = (n, d) => { const v = parseFloat(k(n) && k(n).value); return isNaN(v) ? (d || 0) : v; };
  const STORE = 'radar.amort.v1';
  const uniSel = root.querySelector('[data-uni]');
  const eco = () => { const o = uniSel && uniSel.selectedOptions[0]; return o ? (+o.dataset.eco || 1) : 1; };

  // Bonus de position (production de la mine)
  const POS_M = { 6: 0.17, 7: 0.23, 8: 0.35, 9: 0.23, 10: 0.17 };
  const POS_C = { 1: 0.4, 2: 0.3, 3: 0.2 };
  const grow = (n) => n * Math.pow(1.1, n);
  const cost = {
    metal: (l) => [60 * Math.pow(1.5, l - 1), 15 * Math.pow(1.5, l - 1), 0],
    crystal: (l) => [48 * Math.pow(1.6, l - 1), 24 * Math.pow(1.6, l - 1), 0],
    deut: (l) => [225 * Math.pow(1.5, l - 1), 75 * Math.pow(1.5, l - 1), 0],
    plasma: (l) => [2000 * Math.pow(2, l - 1), 4000 * Math.pow(2, l - 1), 1000 * Math.pow(2, l - 1)],
    astro: (l) => [4000 * Math.pow(1.75, l - 1), 8000 * Math.pow(1.75, l - 1), 4000 * Math.pow(1.75, l - 1)],
  };
  const SAT = [0, 2000, 500];
  const COLONY = [10000, 20000, 10000];

  function params() {
    let r = (k('rate').value || '3:2:1').split(':').map(Number);
    if (k('rate').value === 'custom') r = [num('rM', 3), num('rC', 2), num('rD', 1)];
    const staff = k('staff').value;
    const common = (k('cls').value === 'collector' ? 0.25 : 0) + (staff === 'geo' ? 0.1 : staff === 'all' ? 0.12 : 0);
    const temp = num('temp', 20);
    return {
      planets: Math.max(1, Math.round(num('planets', 1))), pos: Math.round(num('pos', 8)), temp,
      astro: Math.round(num('astro')), plasma: Math.round(num('plasma')),
      metal: Math.round(num('metal')), crystal: Math.round(num('crystal')), deut: Math.round(num('deut')),
      energy: k('energy').value, common, lf: [num('lfM') / 100, num('lfC') / 100, num('lfD') / 100],
      // Valeur d'une unité en MSU (métal = 1)
      w: [1, r[0] / r[1], r[0] / r[2]], speed: eco(),
      satE: Math.max(1, Math.floor((temp + 140) / 6) * (k('cls').value === 'collector' ? 1.1 : 1)),
    };
  }
  const msu = (p, c) => c[0] * p.w[0] + c[1] * p.w[1] + c[2] * p.w[2];

  // Production horaire d'une planète (métal, cristal, deut) pour des niveaux donnés
  function prodPlanet(p, lv) {
    const m = 30 * grow(lv.metal) * p.speed, c = 20 * grow(lv.crystal) * p.speed;
    const d = 10 * grow(lv.deut) * (1.44 - 0.004 * p.temp) * p.speed;
    const bm = 1 + (POS_M[p.pos] || 0) + lv.plasma * 0.01 + p.common + p.lf[0];
    const bc = 1 + (POS_C[p.pos] || 0) + lv.plasma * 0.0066 + p.common + p.lf[1];
    const bd = 1 + lv.plasma * 0.0033 + p.common + p.lf[2];
    return [m * bm + 30 * p.speed, c * bc + 15 * p.speed, Math.max(0, d * bd)];
  }
  const energyUse = (lv) => 10 * grow(lv.metal) + 10 * grow(lv.crystal) + 20 * grow(lv.deut);
  const energyCost = (p, de) => (p.energy === 'sat' && de > 0 ? Math.ceil(de / p.satE) : 0);

  // Toutes les options à partir d'un état ; gain en MSU par heure
  function options(p, s) {
    const out = [];
    const base = prodPlanet(p, s);
    const mine = (key, label) => {
      const l = s[key] + 1;
      const nx = Object.assign({}, s, { [key]: l });
      const gain = msu(p, prodPlanet(p, nx)) - msu(p, base);
      const sats = energyCost(p, energyUse(nx) - energyUse(s));
      const c = cost[key](l).map((v, i) => v + sats * SAT[i]);
      out.push({ key, label: label + ' ' + l + ' (' + T('une planète') + ')', cost: msu(p, c), gain, sats, apply: (st) => { st[key] = l; } });
    };
    mine('metal', T('Mine de métal'));
    mine('crystal', T('Mine de cristal'));
    mine('deut', T('Synthétiseur de deutérium'));
    // Plasma : tout l'empire
    const pl = s.plasma + 1;
    const gp = (msu(p, prodPlanet(p, Object.assign({}, s, { plasma: pl }))) - msu(p, base)) * s.planets;
    out.push({ key: 'plasma', label: T('Technologie plasma') + ' ' + pl + ' (' + T('tout l\'empire') + ')', cost: msu(p, cost.plasma(pl)), gain: gp, apply: (st) => { st.plasma = pl; } });
    // Nouvelle colonie : astrophysique manquante + vaisseau + mines au niveau moyen
    const maxPl = (a) => 1 + Math.ceil(a / 2);
    if (s.planets < 15) {
      let a = s.astro, ca = 0;
      while (maxPl(a) <= s.planets && a < 40) { a++; ca += msu(p, cost.astro(a)); }
      const mines = ['metal', 'crystal', 'deut'].reduce((t, key) => { let x = 0; for (let l = 1; l <= s[key]; l++) x += msu(p, cost[key](l)); return t + x; }, 0);
      const sats = energyCost(p, energyUse(s));
      const c = ca + msu(p, COLONY) + mines + msu(p, SAT.map((v) => v * sats));
      out.push({ key: 'colony', label: T('Nouvelle colonie') + (a > s.astro ? ' (' + T('astrophysique') + ' ' + a + ')' : ''), cost: c, gain: msu(p, base),
        apply: (st) => { st.astro = a; st.planets += 1; } });
    }
    out.forEach((o) => { o.roi = o.gain > 0 ? o.cost / o.gain : Infinity; });
    return out.sort((x, y) => x.roi - y.roi);
  }

  const dur = (h) => {
    if (!isFinite(h)) return '—';
    const d = h / 24;
    return d >= 365 ? (d / 365).toFixed(1) + ' ' + T('ans') : d >= 1 ? (d < 10 ? d.toFixed(1) : Math.round(d)) + ' ' + T('j') : Math.max(1, Math.round(h)) + ' h';
  };
  const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };

  function render() {
    const p = params();
    const s = { metal: p.metal, crystal: p.crystal, deut: p.deut, plasma: p.plasma, astro: p.astro, planets: p.planets };
    const opts = options(p, s);
    const tb = $('[data-best]'); tb.textContent = '';
    opts.forEach((o, i) => {
      const tr = el('tr', i === 0 ? 'amort-top' : '');
      const th = el('th', '', o.label); th.scope = 'row';
      if (o.sats) th.appendChild(el('span', 'muted small', ' · +' + fmt(o.sats) + ' ' + T('satellites')));
      tr.append(th, el('td', 'num', short(o.cost)), el('td', 'num', short(o.gain * 24)), el('td', 'num', dur(o.roi)));
      tb.appendChild(tr);
    });
    const prod = prodPlanet(p, s);
    $('[data-sum]').textContent = T('Production de l\'empire') + ' : ' + short(msu(p, prod) * 24 * p.planets) + ' MSU / ' + T('jour') + ' · ×' + p.speed;
    // Plan : on prend la meilleure option, on l'applique, on recommence
    const plan = $('[data-plan]'); plan.textContent = '';
    const st = Object.assign({}, s);
    let total = 0;
    for (let i = 0; i < 20; i++) {
      const best = options(p, st)[0];
      if (!best || !isFinite(best.roi)) break;
      total += best.cost;
      const li = el('li', '', best.label);
      li.appendChild(el('span', 'muted small', ' · ' + short(best.cost) + ' MSU · ' + T('amorti en') + ' ' + dur(best.roi)));
      plan.appendChild(li);
      best.apply(st);
    }
    if (plan.children.length) plan.appendChild(el('p', 'muted small', T('Coût total du plan') + ' : ' + short(total) + ' MSU'));
    save();
  }

  function save() {
    const o = {};
    root.querySelectorAll('[data-k]').forEach((i) => { o[i.dataset.k] = i.value; });
    if (uniSel) o.uni = uniSel.value;
    try { localStorage.setItem(STORE, JSON.stringify(o)); } catch (e) { /* stockage indisponible */ }
  }
  function load() {
    let o = null;
    try { o = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) { o = null; }
    if (!o) return;
    root.querySelectorAll('[data-k]').forEach((i) => { if (o[i.dataset.k] != null) i.value = o[i.dataset.k]; });
    if (uniSel && o.uni != null && !uniSel.querySelector('option[selected]')) uniSel.value = o.uni;
  }
  load();
  // Empire transmis par l'extension (#empire=…) : planètes, niveaux moyens des mines, plasma, astrophysique, température, classe
  try {
    const h = new URLSearchParams(location.hash.slice(1)).get('empire');
    if (h) {
      const d = JSON.parse(h);
      ['planets', 'metal', 'crystal', 'deut', 'pos', 'temp', 'plasma', 'astro'].forEach((x) => { if (d[x] != null && !isNaN(d[x]) && k(x)) k(x).value = String(d[x]); });
      if (d.cls != null && k('cls')) k('cls').value = d.cls;
      history.replaceState(null, '', location.pathname + location.search);
    }
  } catch (e) { /* lien illisible */ }
  const custom = () => { $('[data-custom]').hidden = k('rate').value !== 'custom'; };
  custom();
  root.addEventListener('input', () => { custom(); render(); });
  root.addEventListener('change', () => { custom(); render(); });
  render();
})();
