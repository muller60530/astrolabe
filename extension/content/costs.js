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
  if (window.__radarCosts || !/[?&]component=(supplies|facilities|research|shipyard|defenses|lfbuildings|lfresearch|orion)/i.test(location.search)) return;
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

  // ------------------------------------------------------------ Affichage : par-dessus l'illustration de la fiche, comme AntiGame
  const CSS = `
    :host{all:initial;display:block;position:absolute;z-index:20}
    .b{box-sizing:border-box;height:100%;overflow:auto;font:11px/1.3 Verdana,Arial,sans-serif;color:#c5cfda;background:rgba(8,12,17,.88);border-right:1px solid #2b3a4a;padding:4px 6px;display:flex;flex-direction:column;gap:3px}
    .b.min{height:auto;background:rgba(8,12,17,.75)}
    .hd{display:flex;align-items:center;gap:3px}
    .lv{color:#fff;font-weight:bold;flex:1;text-align:center;white-space:nowrap}
    button{font:inherit;font-size:10px;line-height:1;color:#c5cfda;background:#1f2b38;border:1px solid #34475a;border-radius:3px;padding:2px 5px;cursor:pointer}
    button:hover{border-color:#ff9600;color:#fff}
    button.on{background:#ff9600;border-color:#ff9600;color:#111;font-weight:bold}
    .modes{display:flex;gap:3px}.modes button{flex:1}
    .sec{color:#6f9fc8;font-weight:bold;font-size:10px;margin-top:3px;display:flex;justify-content:space-between}
    .r{display:flex;justify-content:space-between;gap:6px;padding-left:4px}
    .r span:last-child{color:#fff;text-align:right}
    .m span:last-child{color:#e2453c}
    .ok{color:#99cc00}.mu{color:#7f8fa1}
    table{border-collapse:collapse;width:100%}
    th{color:#6f9fc8;font-size:10px;font-weight:bold;text-align:right;padding:0 2px}
    td{padding:1px 2px;text-align:right;color:#fff;white-space:nowrap}
    td:first-child{text-align:left;color:#c5cfda}
    td.red{color:#e2453c}td.ok{color:#99cc00}
    tr.tot td{border-top:1px solid #34475a;font-weight:bold}
    .r{padding-left:2px}.r span:first-child{color:#6f9fc8;font-weight:bold;font-size:10px}`;
  let hostEl = null, lastKey = '', minimized = false;
  /** Illustration de la fiche (l'image à gauche) : la plus grande image ou sprite de la fiche, dans sa moitié gauche. */
  function picture(box) {
    const br = box.getBoundingClientRect();
    let best = null;
    box.querySelectorAll('img, [class*="sprite"], [class*="image"], [class*="Image"]').forEach((e) => {
      const r = e.getBoundingClientRect();
      if (r.width < 120 || r.height < 100 || r.width > 320 || r.left - br.left > br.width / 2) return;
      if (!best || r.width * r.height > best.r.width * best.r.height) best = { e, r };
    });
    return best ? best.r : { left: br.left, top: br.top, width: Math.min(200, br.width / 3), height: Math.min(215, br.height) };
  }
  function place(d) {
    if (getComputedStyle(d.box).position === 'static') d.box.style.position = 'relative';
    if (hostEl.parentNode !== d.box) d.box.appendChild(hostEl);
    const br = d.box.getBoundingClientRect(), r = picture(d.box);
    Object.assign(hostEl.style, { left: (r.left - br.left) + 'px', top: (r.top - br.top) + 'px', width: r.width + 'px', height: minimized ? 'auto' : r.height + 'px' });
  }
  function render() {
    if (!on('costs')) { if (hostEl) { hostEl.remove(); hostEl = null; } return; }
    const d = detail();
    if (!d) { if (hostEl) { hostEl.remove(); hostEl = null; } lastKey = ''; return; }
    const r = compute(d);
    const key = JSON.stringify([d.id, d.level, d.amount, d.cost, r.have, r.from, r.to, st.mode, st.ui, !!st.empire, minimized]);
    if (!hostEl || !hostEl.isConnected) { hostEl = document.createElement('div'); hostEl.id = 'radar-costs'; hostEl.attachShadow({ mode: 'open' }); lastKey = ''; }
    place(d);
    if (key === lastKey) return;
    lastKey = key;
    const el = (tag, attrs, ...kids) => { const n = document.createElement(tag); for (const a in attrs || {}) { if (a.startsWith('on')) n.addEventListener(a.slice(2), attrs[a]); else n.setAttribute(a, attrs[a]); } kids.flat(Infinity).forEach((k) => k != null && k !== false && n.append(k.nodeType ? k : String(k))); return n; };
    const set = (t) => { st.target[d.id] = t; render(); };
    const toggle = el('button', { title: minimized ? 'Afficher les coûts' : 'Replier pour voir l\'image', onclick: () => { minimized = !minimized; api.storage.local.set({ costsMin: minimized }); render(); } }, minimized ? '▾' : '▴');
    const lvTxt = d.unit ? full(d.amount) + ' unité' + (d.amount > 1 ? 's' : '') : r.from == null ? 'Coût' : r.from === r.to ? 'Niveau ' + r.to : 'Niv. ' + r.from + ' → ' + r.to;
    const hd = el('div', { class: 'hd' },
      r.canNav ? el('button', { title: 'Niveau précédent', onclick: () => set(Math.max(r.next, r.to - 1)) }, '◀') : null,
      el('span', { class: 'lv', title: d.level != null ? 'Niveau actuel : ' + d.level : '' }, lvTxt),
      r.canNav ? el('button', { title: 'Niveau suivant', onclick: () => set(r.to + 1) }, '▶') : null,
      !d.unit && on('buildlist') && r.to != null ? el('button', { title: 'Ajouter à ma liste de constructions (vue d\'ensemble) : ' + lvTxt, onclick: () => addToList(d, r) }, '＋') : null,
      toggle);
    const out = [hd];
    if (!minimized) {
      if (r.canNav && r.to > r.next) out.push(el('div', { class: 'modes' },
        el('button', { class: st.mode === 'cumul' ? 'on' : '', title: 'Tous les niveaux depuis le niveau ' + r.next, onclick: () => { st.mode = 'cumul'; api.storage.local.set({ costsMode: 'cumul' }); render(); } }, 'Cumulé'),
        el('button', { class: st.mode === 'one' ? 'on' : '', title: 'Seulement le niveau ' + r.to, onclick: () => { st.mode = 'one'; api.storage.local.set({ costsMode: 'one' }); render(); } }, 'Ce niveau'),
        el('button', { title: 'Revenir au niveau ' + r.next, onclick: () => set(r.next) }, '↺')));
      const L = { metal: 'Métal', crystal: 'Cristal', deuterium: 'Deut.' };
      const tc = r.cost.metal + r.cost.crystal + r.cost.deuterium;
      const tb = el('table', {}, el('tr', {}, el('th', {}, ''), el('th', {}, 'Coût'), el('th', {}, 'Manque')));
      RES.forEach(([k]) => { if (r.cost[k] || r.miss[k]) tb.append(el('tr', { title: L[k] + ' : coût ' + full(r.cost[k]) + ', sur la planète ' + full(r.have[k]) + (r.miss[k] ? ', manque ' + full(r.miss[k]) : '') },
        el('td', {}, L[k]), el('td', {}, short(r.cost[k])), el('td', { class: r.miss[k] ? 'red' : 'ok' }, r.miss[k] ? '−' + short(r.miss[k]) : '✓'))); });
      tb.append(el('tr', { class: 'tot', title: full(tc) + ' ressources · ' + short(tc / 1000) + ' points' }, el('td', {}, 'Total'), el('td', {}, short(tc)), el('td', { class: r.missTot ? 'red' : 'ok' }, r.missTot ? '−' + short(r.missTot) : '✓')));
      out.push(tb);
      if (r.missTot) {
        if (on('costs.cargo')) out.push(el('div', { class: 'r', title: 'Pour apporter ce qui manque : fret avec ta technologie hyperespace, ta classe et tes bonus de formes de vie' }, el('span', {}, 'Apporter'), el('span', {}, full(r.gt) + ' GT · ' + full(r.pt) + ' PT')));
        if (on('costs.time')) out.push(el('div', { class: 'r', title: 'Délai si on attend la production de cette planète (relevés Radar)' }, el('span', {}, 'Production'), el('span', {}, r.wait != null ? dur(r.wait) : el('span', { class: 'mu' }, 'inconnue'))));
      } else out.push(el('div', { class: 'ok' }, '✓ Tout est sur la planète'));
      if (d.unit && r.maxUnits != null) out.push(el('div', { class: 'r' }, el('span', {}, 'Constructibles'), el('span', {}, full(r.maxUnits))));
      // Satellites solaires : combien pour combler l'énergie manquante (production d'un satellite lue dans la fiche : « (+45) »)
      if (d.id === 212) {
        const en = document.getElementById('resources_energy');
        const energy = en ? (en.hasAttribute('data-raw') ? +en.getAttribute('data-raw') : num(en.textContent)) : null;
        const m = /\(\s*\+\s*([\d.\s\u00a0\u202f]+)\)/.exec(d.box.textContent || '');
        const per = m ? num(m[1]) : 0;
        if (energy != null && per > 0) {
          if (energy < 0) {
            const need = Math.ceil(-energy / per);
            const inp = d.amtEl;
            out.push(el('div', { class: 'r', title: 'Énergie manquante : ' + full(-energy) + ' ; un satellite produit ' + full(per) + ' ici' },
              el('span', {}, 'Énergie'), el('span', {}, el('span', { style: 'color:#e2453c' }, '−' + full(-energy)), ' → ', el('b', {}, full(need) + ' sat.'))));
            /*@strict-remove*/if (inp) out.push(el('button', { title: 'Mettre ' + full(need) + ' dans la case du jeu (tu cliques ensuite sur Construire)', onclick: () => { inp.value = String(need); ['input', 'keyup', 'change'].forEach((ev) => inp.dispatchEvent(new Event(ev, { bubbles: true }))); } }, 'Mettre ' + full(need) + ' satellites'));/*@strict-end*/
          } else out.push(el('div', { class: 'r ok', title: 'Un satellite produit ' + full(per) + ' ici' }, el('span', {}, 'Énergie'), el('span', {}, '+' + full(energy) + ' ✓')));
        }
      }
    }
    hostEl.shadowRoot.replaceChildren(el('style', {}, CSS), el('div', { class: 'b' + (minimized ? ' min' : '') }, out));
  }

  // ------------------------------------------------------------ Liste de constructions (comme les plans d'AntiGame / OGLight)
  function addToList(d, r) {
    const comp = (/[?&]component=(\w+)/.exec(location.search) || [])[1] || '';
    const name = ((d.box.querySelector('h3, .title, .technology_title') || {}).textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60)
      || (((document.querySelector('li.technology[data-technology="' + d.id + '"]') || {}).getAttribute || (() => ''))('aria-label') || '') || ('#' + d.id);
    const research = /research/.test(comp);
    const item = { id: d.id, name, comp, research, pid: meta('ogame-planet-id'), coords: meta('ogame-planet-coordinates'), moon: meta('ogame-planet-type') === 'moon',
      pname: meta('ogame-planet-name'), from: r.from, to: r.to, cost: { metal: r.cost.metal, crystal: r.cost.crystal, deuterium: r.cost.deuterium }, at: Date.now() };
    api.storage.local.get('buildList', (s) => {
      const all = (s && s.buildList) || {}, list = (all[host] || []).filter((x) => !(x.id === item.id && (research || x.pid === item.pid)));
      list.push(item); all[host] = list.slice(-60);
      api.storage.local.set({ buildList: all });
      const n = document.createElement('div'); n.className = 'radar-toast'; n.textContent = '＋ ' + name + ' (niveau ' + (r.from === r.to ? r.to : r.from + ' → ' + r.to) + ') ajouté à ta liste de constructions';
      n.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:99999;background:#11202c;color:#cfe3f2;border:1px solid #2e5b7a;padding:8px 14px;border-radius:6px;font:12px Verdana,Arial,sans-serif';
      document.body.append(n); setTimeout(() => n.remove(), 2600);
    });
  }

  // ------------------------------------------------------------ Branchements
  let t = null;
  const soon = () => { clearTimeout(t); t = setTimeout(render, 120); };
  api.storage.local.get(['inPageUI', 'myAccount', 'empire', 'costsMode', 'costsMin'], (s) => {
    s = s || {}; minimized = !!s.costsMin; st.ui = s.inPageUI || {}; st.acc = (s.myAccount || {})[host] || {}; st.empire = (s.empire || {})[host] || null; st.mode = s.costsMode === 'one' ? 'one' : 'cumul';
    render();
  });
  api.storage.onChanged.addListener((ch) => {
    if (ch.inPageUI) st.ui = ch.inPageUI.newValue || {};
    if (ch.myAccount) st.acc = (ch.myAccount.newValue || {})[host] || {};
    if (ch.empire) st.empire = (ch.empire.newValue || {})[host] || null;
    if (ch.inPageUI || ch.myAccount || ch.empire) soon();
  });
  new MutationObserver((muts) => {
    if (muts.every((m) => hostEl && (m.target === hostEl || hostEl.contains(m.target) || [...m.addedNodes, ...m.removedNodes].every((n) => n === hostEl)))) return;
    // Comptes à rebours (événements, chantier) : seulement du texte → ignoré
    if (muts.every((m) => m.type === 'characterData' ? !!(m.target.parentElement && m.target.parentElement.closest('.countdown, .countDown, #eventboxContent, #eventContent, [id^="counter"], .OGameClock, #bar'))
      : m.type === 'childList' && [...m.addedNodes, ...m.removedNodes].every((n) => n.nodeType === 3) && !!(m.target.closest && m.target.closest('.countdown, .countDown, #eventboxContent, #eventContent, [id^="counter"], .OGameClock, #bar, .timer, time')))) return;
    soon();
  }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['data-technology-id', 'data-raw', 'data-value'] });
  window.addEventListener('resize', () => { lastKey = ''; soon(); });
  document.addEventListener('input', (e) => { if (e.target && (e.target.id === 'build_amount' || e.target.name === 'menge')) soon(); }, true);
})();
