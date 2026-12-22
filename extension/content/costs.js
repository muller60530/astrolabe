/*
 * Fiche détail d'un bâtiment, d'une recherche, d'un vaisseau ou d'une défense (pages Ressources, Installations,
 * Recherche, Chantier spatial, Défense) : un encadré Radar sous la fiche du jeu avec
 *  - le coût du niveau choisi, ou cumulé sur plusieurs niveaux (◀ ▶ pour changer le niveau visé) ;
 *  - ce qu'il y a sur la planète, ce qui manque, et dans combien de temps la production le couvre ;
 *  - le nombre de grands ou petits transporteurs pour apporter ce qui manque ;
 *  - pour les vaisseaux et défenses : le coût de la quantité tapée et le nombre maximum constructible.
 * Lecture seule : rien n'est cliqué ni envoyé au jeu.
 */
(function () {
  'use strict';
  if (window.__radarCosts || !/[?&]component=(supplies|facilities|research|shipyard|defenses|lfbuildings|lfresearch)/i.test(location.search)) return;
  window.__radarCosts = true;
  const api = globalThis.browser || chrome;
  const host = location.host;
  const st = { ui: {}, acc: {}, empire: null, target: {}, mode: 'cumul' };
  const on = (k) => st.ui[k] !== false;
  const meta = (n) => { const m = document.querySelector('meta[name="' + n + '"]'); return m ? m.content : ''; };
  const num = (t) => { const m = String(t == null ? '' : t).replace(/[.\s\u00a0\u202f,]/g, '').match(/-?\d+/); return m ? +m[0] : 0; };
  const short = (n) => (window.RadarReport ? window.RadarReport.short(n, 'fr') : Math.round(n).toLocaleString('fr-FR'));
  const full = (n) => Math.round(n).toLocaleString('fr-FR');

  // Facteur de coût par niveau (règles du jeu). Les bâtiments et recherches de formes de vie suivent une autre formule : un seul niveau.
  const FACT = { 1: 1.5, 2: 1.6, 3: 1.5, 4: 1.5, 12: 1.8, 14: 2, 15: 2, 21: 2, 22: 2, 23: 2, 24: 2, 31: 2, 33: 2, 34: 2, 36: 5, 41: 2, 42: 2, 43: 2, 44: 2,
    106: 2, 108: 2, 109: 2, 110: 2, 111: 2, 113: 2, 114: 2, 115: 2, 117: 2, 118: 2, 120: 2, 121: 2, 122: 2, 123: 2, 124: 1.75, 199: 3 };
  const CARGO = { 202: 5000, 203: 25000 };
  const RES = [['metal', 'Métal'], ['crystal', 'Cristal'], ['deuterium', 'Deutérium']];

  // ------------------------------------------------------------ Lecture de la fiche du jeu
  function detail() {
    const box = document.querySelector('#technologydetails[data-technology-id], #technologydetails_wrapper [data-technology-id]');
    if (!box) return null;
    const id = +box.getAttribute('data-technology-id');
    if (!id) return null;
    // Coût affiché par le jeu (niveau suivant, ou une unité)
    const cost = {};
    RES.forEach(([k]) => {
      const el = box.querySelector('.costs [class~="' + k + '"][data-value], .costs .' + k + ' [data-value], [class~="' + k + '"][data-value]') || box.querySelector('.costs .' + k);
      cost[k] = el ? (el.hasAttribute('data-value') ? +el.getAttribute('data-value') || 0 : num(el.textContent)) : 0;
    });
    if (!cost.metal && !cost.crystal && !cost.deuterium) return null;
    const unit = (id >= 200 && id < 300) || (id >= 400 && id < 600);
    let level = null;
    if (!unit) {
      const li = document.querySelector('li.technology[data-technology="' + id + '"] .level[data-value], li[data-technology="' + id + '"] [data-value].level');
      if (li) level = +li.getAttribute('data-value') || 0;
      else { const l = box.querySelector('.level[data-value]'); if (l) level = +l.getAttribute('data-value') || 0; }
    }
    const amtEl = box.querySelector('#build_amount, input[name="menge"], input.build_amount') || document.querySelector('#build_amount');
    const amount = unit ? Math.max(1, num(amtEl && amtEl.value) || 1) : 1;
    return { id, box, cost, unit, level: level == null ? null : level, amount, amtEl };
  }
  const have = () => { const o = {}; RES.forEach(([k]) => { const e = document.getElementById('resources_' + k); o[k] = e ? (+e.getAttribute('data-raw') || num(e.textContent)) : 0; }); return o; };
  /** Production horaire de la planète affichée, d'après les relevés Radar (page Empire ou passage sur la planète). */
  function prod() {
    const e = st.empire; if (!e || !e.seen) return null;
    const c = meta('ogame-planet-coordinates'), moon = meta('ogame-planet-type') === 'moon';
    const d = e.seen[c + (moon ? 'L' : '')];
    return d && d.prod ? d.prod : null;
  }
  function cargoOf(id) {
    const a = st.acc || {}, t = a.techV === 2 ? (a.tech || {}) : {}, lf = (a.lfShips || {})[id] || {};
    return CARGO[id] * (1 + 0.05 * (+t.hyperTech || 0) + (+lf.cargo || 0) / 100 + (a.cls === 'collector' ? 0.25 : 0));
  }

  // ------------------------------------------------------------ Calcul
  function compute(d) {
    const f = FACT[d.id];
    const next = d.level == null ? null : d.level + 1;              // niveau dont le jeu affiche le coût
    const canNav = !d.unit && next != null && !!f;
    let from = next, to = next;
    if (canNav) { to = Math.max(next, st.target[d.id] || next); from = st.mode === 'cumul' ? next : to; }
    const cost = { metal: 0, crystal: 0, deuterium: 0 };
    if (d.unit) RES.forEach(([k]) => { cost[k] = d.cost[k] * d.amount; });
    else if (!canNav) Object.assign(cost, d.cost);
    else for (let n = from; n <= to; n++) RES.forEach(([k]) => { cost[k] += d.cost[k] * Math.pow(f, n - next); });
    const h = have(), miss = {}, p = prod();
    let missTot = 0, wait = 0, waitKnown = !!p;
    RES.forEach(([k]) => {
      miss[k] = Math.max(0, cost[k] - h[k]); missTot += miss[k];
      if (miss[k] > 0) { if (p && p[k] > 0) wait = Math.max(wait, miss[k] / p[k]); else waitKnown = false; }
    });
    let maxUnits = null;
    if (d.unit) { maxUnits = Infinity; RES.forEach(([k]) => { if (d.cost[k] > 0) maxUnits = Math.min(maxUnits, Math.floor(h[k] / d.cost[k])); }); if (!isFinite(maxUnits)) maxUnits = null; }
    return { canNav, from, to, next, cost, have: h, miss, missTot, wait: missTot ? (waitKnown ? wait : null) : 0, maxUnits,
      gt: missTot ? Math.ceil(missTot / cargoOf(203)) : 0, pt: missTot ? Math.ceil(missTot / cargoOf(202)) : 0 };
  }
  const dur = (h0) => h0 == null ? '' : h0 < 1 / 60 ? 'quelques secondes' : h0 < 1 ? Math.ceil(h0 * 60) + ' min' : h0 < 48 ? Math.floor(h0) + ' h ' + String(Math.round((h0 % 1) * 60)).padStart(2, '0') : Math.round(h0 / 24 * 10) / 10 + ' j';

  // ------------------------------------------------------------ Affichage
  const CSS = `
    :host{all:initial}
    .b{max-width:520px;font:11px/1.35 Verdana,Arial,sans-serif;color:#c5cfda;background:linear-gradient(#141c26,#0d131a);border:1px solid #2b3a4a;border-top:2px solid #ff9600;border-radius:4px;margin:6px 0;padding:6px 8px;display:grid;gap:5px}
    .hd{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
    .t{color:#6f9fc8;font-weight:bold;font-size:10px;text-transform:uppercase;letter-spacing:.05em;margin-right:auto}
    button{font:inherit;color:#c5cfda;background:#1f2b38;border:1px solid #34475a;border-radius:3px;padding:1px 7px;cursor:pointer}
    button:hover{border-color:#ff9600;color:#fff}
    button.on{background:#ff9600;border-color:#ff9600;color:#111;font-weight:bold}
    .lv{color:#fff;font-weight:bold;min-width:64px;text-align:center}
    table{border-collapse:collapse;width:100%}
    th{color:#6f9fc8;font-weight:normal;font-size:10px;text-align:right;padding:1px 4px}
    th:first-child,td:first-child{text-align:left}
    td{padding:2px 4px;text-align:right;border-top:1px solid rgba(127,143,161,.13);white-space:nowrap}
    .m{color:#e2453c}.ok{color:#99cc00}.mu{color:#7f8fa1}
    tr.tot td{color:#fff;font-weight:bold}
    .ft{display:flex;gap:10px;flex-wrap:wrap;color:#9fb0c2}
    .ft b{color:#fff}`;
  let hostEl = null, lastKey = '';
  function render() {
    if (!on('costs')) { if (hostEl) { hostEl.remove(); hostEl = null; } return; }
    const d = detail();
    if (!d) { if (hostEl) { hostEl.remove(); hostEl = null; } lastKey = ''; return; }
    const r = compute(d);
    const key = JSON.stringify([d.id, d.level, d.amount, d.cost, r.have, r.from, r.to, st.mode, st.ui, !!st.empire]);
    if (key === lastKey && hostEl && hostEl.isConnected) return;
    lastKey = key;
    if (!hostEl || !hostEl.isConnected) {
      hostEl = document.createElement('div'); hostEl.id = 'radar-costs'; hostEl.attachShadow({ mode: 'open' });
      d.box.insertAdjacentElement('afterend', hostEl);
    }
    const el = (tag, attrs, ...kids) => { const n = document.createElement(tag); for (const a in attrs || {}) { if (a.startsWith('on')) n.addEventListener(a.slice(2), attrs[a]); else n.setAttribute(a, attrs[a]); } kids.flat().forEach((k) => k != null && k !== false && n.append(k.nodeType ? k : String(k))); return n; };
    const set = (t) => { st.target[d.id] = t; render(); };
    const hd = el('div', { class: 'hd' }, el('span', { class: 't' }, d.unit ? 'Coût de ' + full(d.amount) + ' unité' + (d.amount > 1 ? 's' : '') : 'Coût'));
    if (r.canNav) {
      hd.append(...[
        el('button', { title: 'Niveau précédent', onclick: () => set(Math.max(r.next, r.to - 1)) }, '◀'),
        el('span', { class: 'lv', title: 'Niveau actuel : ' + d.level }, r.from === r.to ? 'niv. ' + r.to : 'niv. ' + r.from + ' → ' + r.to),
        el('button', { title: 'Niveau suivant', onclick: () => set(r.to + 1) }, '▶'),
        el('button', { class: st.mode === 'cumul' ? 'on' : '', title: 'Additionner tous les niveaux depuis le niveau ' + r.next, onclick: () => { st.mode = 'cumul'; api.storage.local.set({ costsMode: 'cumul' }); render(); } }, 'Cumulé'),
        el('button', { class: st.mode === 'one' ? 'on' : '', title: 'Seulement le niveau visé', onclick: () => { st.mode = 'one'; api.storage.local.set({ costsMode: 'one' }); render(); } }, 'Ce niveau'),
        r.to > r.next ? el('button', { title: 'Revenir au niveau suivant', onclick: () => set(r.next) }, '↺') : null].filter(Boolean));
    } else if (d.level != null) hd.append(el('span', { class: 'lv' }, 'niv. ' + (d.level + 1)));
    const body = el('tbody');
    let tc = 0, th = 0, tm = 0;
    RES.forEach(([k, l]) => {
      if (!r.cost[k] && !r.miss[k]) return;
      tc += r.cost[k]; th += Math.min(r.have[k], r.cost[k]); tm += r.miss[k];
      body.append(el('tr', {}, el('td', {}, l), el('td', { title: full(r.cost[k]) }, short(r.cost[k])), el('td', { class: 'mu', title: full(r.have[k]) }, short(r.have[k])),
        el('td', { class: r.miss[k] ? 'm' : 'ok', title: r.miss[k] ? full(r.miss[k]) : '' }, r.miss[k] ? '−' + short(r.miss[k]) : '✓')));
    });
    body.append(el('tr', { class: 'tot' }, el('td', {}, 'Total'), el('td', { title: full(tc) + ' ressources · ' + short(tc / 1000) + ' points' }, short(tc)), el('td', {}, ''), el('td', { class: tm ? 'm' : 'ok' }, tm ? '−' + short(tm) : 'tout est là')));
    const ft = el('div', { class: 'ft' });
    if (r.missTot) {
      if (on('costs.cargo')) ft.append(el('span', { title: 'Pour apporter ce qui manque depuis une autre planète (fret avec ta technologie hyperespace, ta classe et tes bonus de formes de vie)' }, 'Pour l\'apporter : ', el('b', {}, full(r.gt) + ' GT'), ' ou ', el('b', {}, full(r.pt) + ' PT')));
      if (on('costs.time')) ft.append(r.wait != null ? el('span', { title: 'À la production actuelle de cette planète' }, 'Production seule : ', el('b', {}, dur(r.wait))) : el('span', { class: 'mu' }, st.empire ? 'Production inconnue pour cette ressource' : 'Ouvre la page Empire pour avoir le délai'));
    } else ft.append(el('span', { class: 'ok' }, d.unit ? 'Les ressources sont sur la planète.' : 'Tu peux lancer ' + (r.from === r.to ? 'ce niveau' : 'ces niveaux') + ' : les ressources sont sur la planète.'));
    if (d.unit && r.maxUnits != null) ft.append(el('span', {}, 'Constructibles maintenant : ', el('b', {}, full(r.maxUnits))));
    hostEl.shadowRoot.replaceChildren(el('style', {}, CSS),
      el('div', { class: 'b' }, hd, el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, ''), el('th', {}, 'Coût'), el('th', {}, 'Sur la planète'), el('th', {}, 'Manque'))), body), ft));
  }

  // ------------------------------------------------------------ Branchements
  let t = null;
  const soon = () => { clearTimeout(t); t = setTimeout(render, 120); };
  api.storage.local.get(['inPageUI', 'myAccount', 'empire', 'costsMode'], (s) => {
    s = s || {}; st.ui = s.inPageUI || {}; st.acc = (s.myAccount || {})[host] || {}; st.empire = (s.empire || {})[host] || null; st.mode = s.costsMode === 'one' ? 'one' : 'cumul';
    render();
  });
  api.storage.onChanged.addListener((ch) => {
    if (ch.inPageUI) st.ui = ch.inPageUI.newValue || {};
    if (ch.myAccount) st.acc = (ch.myAccount.newValue || {})[host] || {};
    if (ch.empire) st.empire = (ch.empire.newValue || {})[host] || null;
    if (ch.inPageUI || ch.myAccount || ch.empire) soon();
  });
  new MutationObserver((muts) => {
    if (muts.every((m) => hostEl && (m.target === hostEl || hostEl.contains(m.target)))) return;
    soon();
  }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['data-technology-id', 'data-raw', 'data-value'] });
  document.addEventListener('input', (e) => { if (e.target && (e.target.id === 'build_amount' || e.target.name === 'menge')) soon(); }, true);
})();
