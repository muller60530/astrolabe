/*
 * Page d'envoi de flotte du jeu (component=fleetdispatch) : une barre Radar fine, au style du jeu, avec
 *  - la cible : dernier rapport d'espionnage, âge, flotte/défense, activité vue, butin selon le statut (50 / 75 / 100 %) ;
 *  - le fret : capacité des vaisseaux choisis (technologie hyperespace, classe, bonus de formes de vie par vaisseau),
 *    boutons « GT / PT / Éclaireurs pour ce butin » et « pour tout transporter » (en gardant du deutérium) ;
 *  - le vol : heure d'arrivée et de retour en clair, et la vitesse pour arriver à une heure donnée.
 * Les boutons ne font que remplir les cases du jeu (vaisseaux, vitesse) : c'est le joueur qui clique sur « Envoyer ».
 * Rien n'est envoyé au serveur du jeu.
 */
(function () {
  'use strict';
  if (window.__radarDispatch || !/[?&]component=fleetdispatch/i.test(location.search) || !window.RadarCalc) return;
  window.__radarDispatch = true;
  const api = globalThis.browser || chrome;
  const C = window.RadarCalc;
  const host = location.host;
  const st = { spyTable: [], activity: {}, acc: {}, raid: { ship: 203, margin: 10, keepDeut: 0 }, ui: {}, templates: [], empire: null, history: [] };

  // ------------------------------------------------------------ Lecture de la page
  const $ = (sel) => document.querySelector(sel);
  const meta = (n) => { const m = document.querySelector('meta[name="' + n + '"]'); return m ? m.content : ''; };
  const num = (t) => { const m = String(t || '').replace(/[.\s\u00a0\u202f]/g, '').match(/-?\d+/); return m ? +m[0] : 0; };
  /** Vaisseaux choisis et disponibles : cases li.technology[data-technology] du jeu. */
  function ships() {
    const chosen = {}, avail = {}, inputs = {};
    document.querySelectorAll('li.technology[data-technology]').forEach((li) => {
      const id = +li.getAttribute('data-technology');
      if (!(id >= 200 && id < 300)) return;
      const inp = li.querySelector('input');
      const a = li.querySelector('.amount[data-value]');
      avail[id] = a ? +a.getAttribute('data-value') || 0 : 0;
      if (inp) { inputs[id] = inp; const v = num(inp.value); if (v > 0) chosen[id] = v; }
    });
    return { chosen, avail, inputs };
  }
  function target() {
    const q = new URLSearchParams(location.search);
    const v = (id, k) => { const el = document.getElementById(id); return el && el.value ? +el.value : +q.get(k) || 0; };
    const g = v('galaxy', 'galaxy'), s = v('system', 'system'), p = v('position', 'position');
    if (!g || !s || !p) return null;
    const moonBtn = document.querySelector('#mbutton.selected, #mbutton.active, [data-type="3"].selected');
    const type = moonBtn ? 3 : +q.get('type') || 1;
    return { coords: g + ':' + s + ':' + p, moon: type === 3, debris: type === 2 };
  }
  const resOnPlanet = (k) => { const el = document.getElementById('resources_' + k); return el ? num(el.getAttribute('data-raw') || el.textContent) : 0; };
  /** « 1:02:03 h » ou « 1j 2:03:04 » → secondes. */
  const dur = (t) => { const m = String(t || '').match(/(?:(\d+)\s*[jdt]\s*)?(\d+):(\d{2}):(\d{2})/); return m ? (+(m[1] || 0)) * 86400 + (+m[2]) * 3600 + (+m[3]) * 60 + (+m[4]) : null; };
  function flight() {
    const d = document.getElementById('duration'), bar = document.getElementById('speedPercentage');
    const seconds = d ? dur(d.textContent) : null;
    const steps = bar ? [...bar.querySelectorAll('.step')] : [];
    const sel = steps.find((x) => x.classList.contains('selected'));
    const speed = sel ? +String(sel.textContent).replace(/\D/g, '') || 100 : 100;
    const c = document.getElementById('consumption');
    return { seconds, speed, steps, consumption: c ? num(c.textContent) : 0 };
  }
  // Heure du serveur : la page donne son horodatage au chargement
  const serverAt = +((document.querySelector('meta[name="ogame-timestamp"]') || {}).content || 0) * 1000;
  const skew = serverAt ? serverAt - Date.now() : 0;
  const now = () => Date.now() + skew;
  const hhmm = (t) => { const d = new Date(t); return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + (new Date(now()).toDateString() !== d.toDateString() ? ' (' + d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' }) + ')' : ''); };
  const fmt = (n) => { n = Math.round(n || 0); return n >= 1e9 ? (n / 1e9).toFixed(1).replace('.', ',') + ' G' : n >= 1e6 ? (n / 1e6).toFixed(n >= 1e8 ? 0 : 1).replace('.', ',') + ' M' : n >= 1e4 ? Math.round(n / 1e3) + ' k' : n.toLocaleString('fr-FR'); };
  const ago = (t) => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 60 ? m + ' min' : m < 1440 ? Math.floor(m / 60) + ' h' : Math.floor(m / 1440) + ' j'; };

  // ------------------------------------------------------------ Calculs
  const CARGO = { 202: 5000, 203: 25000, 204: 50, 205: 100, 206: 800, 207: 1500, 208: 7500, 209: 20000, 210: 5, 211: 500, 213: 2000, 214: 1000000, 215: 750, 218: 10000, 219: 10000 };
  function capOf(id) {
    const a = st.acc || {}, t = a.techV === 2 ? (a.tech || {}) : {}, lf = (a.lfShips || {})[id] || {};
    return (CARGO[id] || 0) * (1 + 0.05 * (+t.hyperTech || 0) + (+lf.cargo || 0) / 100 + (a.cls === 'collector' && (id === 202 || id === 203) ? 0.25 : 0));
  }
  const capacity = (fleet) => Object.keys(fleet).reduce((t, id) => t + fleet[id] * capOf(+id), 0);
  function lastSpy(coords, moon) {
    return st.spyTable.filter((r) => r.coords === coords && !!r.moon === !!moon).sort((a, b) => (b.at || 0) - (a.at || 0))[0] || null;
  }
  function lootOf(r, pct) { return C.plunder({ metal: r.metal || 0, crystal: r.crystal || 0, deuterium: r.deuterium || 0 }, Infinity, pct / 100).available; }

  // ------------------------------------------------------------ Actions (remplir les cases du jeu)
  function setShips(map, replaceAll) {
    const { inputs, avail } = ships();
    if (replaceAll) for (const id in inputs) if (!(id in map) && inputs[id].value) { inputs[id].value = ''; ['input', 'keyup', 'change'].forEach((ev) => inputs[id].dispatchEvent(new Event(ev, { bubbles: true }))); }
    for (const id in map) {
      const inp = inputs[id];
      if (!inp) continue;
      const n = Math.min(map[id], avail[id] || map[id]);
      inp.value = String(n);
      ['input', 'keyup', 'change'].forEach((ev) => inp.dispatchEvent(new Event(ev, { bubbles: true })));
    }
  }
  function clickSpeed(pct) {
    const f = flight();
    const step = f.steps.find((x) => +String(x.textContent).replace(/\D/g, '') === pct);
    if (step) step.click();
  }

  // ------------------------------------------------------------ Affichage
  const CSS = `
    :host { all: initial; display: block; margin: 6px 0; }
    * { box-sizing: border-box; font-family: Verdana, Arial, sans-serif; }
    .bar { display: grid; gap: 4px; padding: 6px 8px; background: linear-gradient(180deg, #141c26, #0d1218); border: 1px solid #243142; border-radius: 4px; color: #cfd8e2; font-size: 11px; line-height: 18px; }
    .row { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; }
    .lbl { color: #6f9fc8; font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; width: 54px; flex: none; }
    .chip { display: inline-flex; align-items: center; gap: 3px; height: 18px; padding: 0 7px; border-radius: 9px; background: rgba(13,18,24,.75); border: 1px solid #2b3a4a; white-space: nowrap; }
    .chip b { color: #fff; } .good { border-color: #6f9a1a; color: #c4ec5c; } .bad { border-color: #8f2c27; color: #ff9a92; } .amber { border-color: #9a5a00; color: #ffc266; }
    .muted { color: #7f8fa1; }
    button { height: 18px; padding: 0 8px; border-radius: 3px; border: 1px solid #7a3d00; cursor: pointer; color: #fff; font: 700 10px/16px Verdana, Arial, sans-serif;
      background: linear-gradient(180deg, #ffb54a, #d96a00); box-shadow: inset 0 1px 0 rgba(255,255,255,.4); text-shadow: 0 1px 1px rgba(0,0,0,.5); white-space: nowrap; }
    button:hover { filter: brightness(1.1); } button.ghost { background: transparent; border-color: #2b3a4a; color: #cfd8e2; text-shadow: none; box-shadow: none; }
    input { height: 18px; width: 64px; padding: 0 4px; border-radius: 3px; border: 1px solid #2b3a4a; background: #0d1218; color: #cfd8e2; font: 11px Verdana, Arial, sans-serif; }
    input[type=time] { width: 84px; }
    .sp { flex: 1; }
    .pl { display: inline-flex; gap: 1px; } .dest { font-weight: 400; } .dest.sel { border-color: #ff9600; color: #ffc266; } button[disabled] { opacity: .4; cursor: default; }`;
  const CSS2 = `
    :host { all: initial; display: block; }
    * { box-sizing: border-box; font-family: Verdana, Arial, sans-serif; }
    .grid { height: 100%; min-height: 110px; display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: 6px; padding: 5px; font-size: 10.5px; color: #c5cfda;
      background: linear-gradient(180deg, rgba(9,13,19,.96), rgba(13,19,27,.96)); }
    .box { min-height: 0; display: flex; flex-direction: column; background: rgba(255,255,255,.02); border: 1px solid #1f2b38; border-radius: 3px; }
    .hd { flex: none; display: flex; align-items: center; gap: 6px; height: 18px; padding: 0 6px; background: linear-gradient(#1b2633, #121a24); border-bottom: 1px solid #2b3a4a;
      color: #6f9fc8; font-weight: 700; }
    .hd .r { margin-left: auto; color: #7f8fa1; font-weight: 400; } .hd .r b { color: #fff; }
    .tab { cursor: pointer; color: #7f8fa1; font-weight: 700; } .tab.on { color: #ff9600; }
    .bd { flex: 1; min-height: 0; overflow: auto; padding: 3px 5px; }
    table { border-collapse: collapse; width: 100%; }
    td { padding: 1px 3px; white-space: nowrap; height: 17px; }
    td.n { text-align: right; color: #fff; } td.w { color: #ffc266; } td.ok { color: #99cc00; }
    tr.tot td { font-weight: 700; border-top: 1px solid #2b3a4a; }
    .rk::before { content: ''; display: inline-block; width: 7px; height: 7px; border-radius: 2px; margin-right: 5px; }
    .rk.metal::before { background: #b9c3cf; } .rk.crystal::before { background: #6fb8e8; } .rk.deuterium::before { background: #4fd1b5; }
    .btns { text-align: right; } .btns button { width: 18px; padding: 0; }
    .row { display: flex; align-items: center; gap: 3px; margin-top: 3px; flex-wrap: wrap; }
    .mu { color: #7f8fa1; } .warn { color: #ffc266; } .ok { color: #99cc00; }
    button { height: 15px; padding: 0 5px; border-radius: 2px; border: 1px solid #7a3d00; cursor: pointer; color: #fff; font: 700 9.5px/13px Verdana, Arial, sans-serif;
      background: linear-gradient(180deg, #ffb54a, #d96a00); text-shadow: 0 1px 1px rgba(0,0,0,.5); }
    button:hover { filter: brightness(1.12); }
    button.g { background: #1a2430; border-color: #34475a; color: #c5cfda; font-weight: 400; text-shadow: none; }
    button.g:hover { border-color: #ff9600; color: #fff; } button.g.sel { border-color: #ff9600; color: #ffc266; }
    button.z { background: linear-gradient(180deg, #d84a3a, #8f1f17); border-color: #6b1510; }
    button[disabled] { opacity: .3; cursor: default; }
    input { height: 15px; width: 46px; padding: 0 3px; border-radius: 2px; border: 1px solid #34475a; background: #0b1016; color: #fff; font: 10px Verdana, Arial, sans-serif; text-align: right; }
    .chips { display: grid; grid-template-columns: repeat(auto-fill, minmax(84px, 1fr)); gap: 3px; }
    .chip { display: flex; } .chip button:first-child { flex: 1; text-align: left; border-radius: 2px 0 0 2px; }
    .chip button.l { width: 17px; padding: 0; border-radius: 0 2px 2px 0; border-left: 0; }
    .chip .nm { color: #7f8fa1; margin-left: 3px; }`;
  let hostEl = null, sr = null, lastKey = '';
  const visible = (e) => !!(e && (e.offsetParent || e.getClientRects().length));
  /** Étape 2 du jeu (destination, mission, chargement) : la liste des vaisseaux est masquée, les cases de ressources sont visibles. */
  function step2() {
    const tech = document.querySelector('#technologies');
    const m = document.querySelector('#fleet2 input#metal, input#metal');
    return visible(m) && !visible(tech);
  }
  /** En-tête illustré de la page (« Envoi de flottes II - Lune ») : le panneau Radar s'y pose, comme AntiGame. */
  function header() {
    const p = document.querySelector('#planet');
    if (visible(p) && p.getBoundingClientRect().height >= 90) return p;
    const t = [...document.querySelectorAll('h2, h3')].find((x) => visible(x) && /envoi de flotte|fleet dispatch|flotten versenden|envío de flota/i.test(x.textContent));
    let e = t && t.parentElement;
    while (e && e !== document.body && e.getBoundingClientRect().height < 90) e = e.parentElement;
    return e && e !== document.body && e.getBoundingClientRect().height < 260 ? e : null;
  }
  function mount() {
    let anchor, mode;
    if (step2()) {
      const hd = header();
      if (hd) { anchor = hd; mode = 'over'; }
      else { anchor = document.querySelector('#fleet2') || document.querySelector('#fleetdispatchcomponent'); mode = anchor && anchor.id === 'fleet2' ? 'after' : 'append'; }
    }
    else {
      anchor = document.querySelector('#fleetdispatchcomponent #technologies, #technologies, #fleet1, #fleetdispatchcomponent');
      mode = anchor && anchor.id === 'fleetdispatchcomponent' ? 'prepend' : 'after';
    }
    if (!anchor) return false;
    if (!hostEl) { hostEl = document.createElement('div'); hostEl.id = 'radar-dispatch'; sr = hostEl.attachShadow({ mode: 'open' }); }
    const at = mode + '|' + (anchor.id || anchor.className || anchor.tagName);
    if (hostEl.isConnected && hostEl.dataset.at === at) return true;
    hostEl.removeAttribute('style');
    if (mode === 'over') {
      if (getComputedStyle(anchor).position === 'static') anchor.style.position = 'relative';
      anchor.append(hostEl); hostEl.style.cssText = 'position:absolute;inset:0;z-index:5;margin:0';
    } else if (mode === 'append') anchor.append(hostEl);
    else if (mode === 'prepend') anchor.prepend(hostEl); else anchor.after(hostEl);
    hostEl.dataset.at = at; lastKey = '';
    return true;
  }
  // ------------------------------------------------------------ Étape 2 : destination et chargement
  function setField(inp, v) { if (!inp) return; inp.value = String(v); ['input', 'keyup', 'change'].forEach((ev) => inp.dispatchEvent(new Event(ev, { bubbles: true }))); }
  function setDest(coords, moon) {
    const [g, s0, p] = coords.split(':');
    setField(document.getElementById('galaxy'), g); setField(document.getElementById('system'), s0); setField(document.getElementById('position'), p);
    const b = document.getElementById(moon ? 'mbutton' : 'pbutton');            // sélecteur planète / lune du formulaire
    if (b) b.click();
  }
  const resInput = (k) => document.querySelector('#fleet2 input#' + k) || document.querySelector('input#' + k);
  function freeCargo(cap) {
    const t = (id) => { const e = document.getElementById(id); return e ? num(e.textContent) : null; };
    const max = t('maxresources');
    return max != null && max > 0 ? max : cap;
  }
  /** Remplit les cases métal / cristal / deutérium dans l'ordre choisi, sans dépasser le fret, en gardant le deutérium du vol. */
  function load(order, cap, f) {
    const keep = +st.raid.keepDeut || 0;
    const avail = { metal: resOnPlanet('metal'), crystal: resOnPlanet('crystal'), deuterium: Math.max(0, resOnPlanet('deuterium') - keep - (f.consumption || 0)) };
    let left = freeCargo(cap);
    const put0 = {};
    order.forEach((k) => { const n = Math.max(0, Math.min(avail[k], left)); put0[k] = Math.floor(n); left -= put0[k]; });
    ['metal', 'crystal', 'deuterium'].forEach((k) => setField(resInput(k), put0[k] || 0));
  }

  const el = (tag, attrs, ...kids) => { const n = document.createElement(tag); for (const a in attrs || {}) { if (a.startsWith('on')) n.addEventListener(a.slice(2), attrs[a]); else if (attrs[a] != null) n.setAttribute(a, attrs[a]); } kids.flat().forEach((k) => k != null && k !== '' && n.append(k)); return n; };
  const put = (n, ...kids) => { kids.flat().forEach((k) => { if (k != null && k !== '' && k !== false) n.append(k); }); return n; };
  const chip = (html, cls, title) => { const c = el('span', { class: 'chip ' + (cls || ''), title: title || '' }); String(html).split(/(<b>.*?<\/b>)/).forEach((p) => { const m = /^<b>(.*)<\/b>$/.exec(p); if (m) c.append(el('b', {}, m[1])); else if (p) c.append(p); }); return c; };

  function render() {
    if (st.ui.dispatch === false) { if (hostEl) hostEl.remove(); hostEl = null; return; }
    if (!mount()) return;
    const sh = ships(), tg = target(), f = flight();
    const spy = tg && !tg.debris ? lastSpy(tg.coords, tg.moon) : null;
    const pct = spy ? (spy.lootPct || (spy.honorable ? 75 : 50)) : 50;
    const rv = ['metal', 'crystal', 'deuterium'].map((k) => (resInput(k) || {}).value);
    const key = JSON.stringify([step2(), destTab, sh.chosen, tg, spy && spy.at, f.seconds, f.speed, st.raid, st.templates, !!st.empire, st.history.length, rv, step2() ? 0 : Math.floor(now() / 1000)]);
    if (key === lastKey) return;
    lastKey = key;
    const rows = [];
    const two = step2();
    const on0 = (k) => st.ui[k] !== false;
    if (two) { renderStep2(sh, tg, f, spy, pct, on0); return; }

    // Cible
    const on = (k) => st.ui[k] !== false;
    const mine = tg && st.empire && (st.empire.planets || []).some((p) => p.coords === tg.coords);
    if (tg && !tg.debris && !mine && on('dispatch.target')) {
      const r = el('div', { class: 'row' }, el('span', { class: 'lbl' }, 'Cible'));
      if (spy) {
        const loot = lootOf(spy, pct);
        const nude = spy.fleet === 0 && spy.defense === 0;
        const log = ((st.activity[host] || {})[tg.coords + (tg.moon ? 'L' : '')] || []);
        const act = log.length ? log[log.length - 1] : null;
        put(r,
          chip((spy.player || '?') + ' · rapport ' + ago(spy.at || Date.now()), spy.at && Date.now() - spy.at > 3 * 3600e3 ? 'amber' : '', 'Dernier rapport d\'espionnage de [' + tg.coords + (tg.moon ? ' lune' : '') + ']'),
          chip('butin <b>' + fmt(loot) + '</b> (' + pct + ' %)', 'amber', 'Normale 50 % : ' + fmt(lootOf(spy, 50)) + ' · honorable 75 % : ' + fmt(lootOf(spy, 75)) + ' · bandit 100 % : ' + fmt(lootOf(spy, 100))),
          nude ? chip('à nu', 'good', 'Ni flotte ni défense') : spy.fleet == null || spy.defense == null ? chip('flotte ou défense non vue', 'amber') : chip('flotte ' + fmt(spy.fleetValue || 0) + ' · déf. ' + fmt(spy.defValue || 0), 'bad'),
          act ? chip('activité ' + (act.m ? act.m + ' min' : '*') + ' · vue il y a ' + ago(act.t), act.m ? '' : 'bad', 'Relevée en galaxie') : null,
          spy.attacked ? chip('déjà attaquée ' + (spy.attackedAt ? 'il y a ' + ago(spy.attackedAt) : ''), 'amber', 'Le butin restant peut être plus faible') : null,
          el('span', { class: 'sp' }),
          el('button', { class: 'ghost', title: 'Ouvre le simulateur avec cette cible et les vaisseaux choisis ici', onclick: () => sim(spy, sh.chosen) }, '⚔ Simuler avec cette flotte'));
      } else {
        put(r, el('span', { class: 'muted' }, 'Pas de rapport d\'espionnage pour [' + tg.coords + (tg.moon ? ' lune' : '') + '].'));
      }
      rows.push(r);
    }

    // Fret
    const cap = capacity(sh.chosen);
    const need = spy ? Math.ceil(lootOf(spy, pct) * (1 + (+st.raid.margin || 0) / 100)) : 0;
    const keep = +st.raid.keepDeut || 0;
    const all = Math.max(0, resOnPlanet('metal') + resOnPlanet('crystal') + Math.max(0, resOnPlanet('deuterium') - keep - (f.consumption || 0)));
    const fr = el('div', { class: 'row' }, el('span', { class: 'lbl' }, 'Fret'),
      chip('capacité <b>' + fmt(cap) + '</b>', need ? (cap >= need ? 'good' : 'bad') : '', 'Vaisseaux choisis, avec technologie hyperespace, classe et bonus de fret des formes de vie'),
      need ? chip((cap >= need ? '✓ ' : 'manque ' + fmt(need - cap) + ' · ') + 'butin ' + fmt(need), cap >= need ? 'good' : 'bad', 'Butin attendu avec ' + (st.raid.margin || 0) + ' % de marge') : null);
    const add = (label, id, total, title) => {
      const n = Math.ceil(total / Math.max(1, capOf(id)));
      if (!n || !(sh.avail[id] > 0)) return null;
      return el('button', { title: title + ' : ' + n.toLocaleString('fr-FR') + ' (' + (sh.avail[id] || 0).toLocaleString('fr-FR') + ' disponibles)', onclick: () => setShips({ [id]: n }) }, label + ' ' + n.toLocaleString('fr-FR'));
    };
    if (need) put(fr, el('span', { class: 'muted' }, 'pour ce butin :'), add('GT', 203, need, 'Grands transporteurs'), add('PT', 202, need, 'Petits transporteurs'), add('ÉCL', 219, need, 'Éclaireurs'));
    const keepI = el('input', { type: 'number', min: '0', step: '1000', value: keep, title: 'Deutérium à garder sur la planète' });
    keepI.addEventListener('change', () => { st.raid.keepDeut = Math.max(0, +keepI.value || 0); api.storage.local.set({ raidSettings: st.raid }); });
    put(fr, el('span', { class: 'sp' }), el('span', { class: 'muted', title: 'Ressources de la planète, moins le deutérium gardé et la consommation du vol' }, 'tout (' + fmt(all) + ') :'),
      add('GT', 203, all, 'Grands transporteurs pour tout emporter'), add('PT', 202, all, 'Petits transporteurs pour tout emporter'),
      el('span', { class: 'muted' }, 'garder'), keepI, el('span', { class: 'muted' }, 'deut.'));
    if (on('dispatch.cargo') && !two) rows.push(fr);

    // Vol
    if (f.seconds && on('dispatch.flight')) {
      const t0 = now();
      const arr = t0 + f.seconds * 1000, back = t0 + 2 * f.seconds * 1000;
      const vr = el('div', { class: 'row' }, el('span', { class: 'lbl' }, 'Vol'),
        chip('arrivée <b>' + hhmm(arr) + '</b>', '', 'Heure du serveur, en partant maintenant à ' + f.speed + ' %'),
        chip('retour <b>' + hhmm(back) + '</b>', '', 'Sans temps de stationnement ni d\'expédition'),
        f.consumption ? chip('deut. ' + fmt(f.consumption)) : null);
      // Vitesse pour arriver à une heure : durée ≈ proportionnelle à 1 / vitesse
      const ti = el('input', { type: 'time', title: 'Heure d\'arrivée souhaitée (heure du serveur)' });
      const out = el('span', { class: 'muted' });
      const sug = el('button', { class: 'ghost', hidden: '' });
      ti.addEventListener('change', () => {
        const [H, M] = ti.value.split(':').map(Number);
        if (isNaN(H)) return;
        const d = new Date(t0); d.setHours(H, M || 0, 0, 0);
        let want = d.getTime(); if (want < t0) want += 86400e3;
        const steps = f.steps.map((x) => +String(x.textContent).replace(/\D/g, '')).filter(Boolean).sort((a, b) => b - a);
        // La vitesse la plus rapide qui n'arrive pas avant l'heure voulue (les vitesses vont de la plus rapide à la plus lente)
        let best = null;
        for (const s of steps) { const at = t0 + f.seconds * (f.speed / s) * 1000; if (at >= want - 30000) { best = { s, at }; break; } }
        if (!best) { const s = Math.min(...steps); best = { s, at: t0 + f.seconds * (f.speed / s) * 1000, early: true }; }
        const late = Math.round((best.at - want) / 60000);
        out.textContent = best.early ? 'même à ' + best.s + ' %, arrivée à ' + hhmm(best.at) + ' : pars ' + Math.round((want - best.at) / 60000) + ' min plus tard'
          : best.s + ' % → arrivée ≈ ' + hhmm(best.at) + (late > 1 ? ' (' + late + ' min après l\'heure voulue)' : '');
        sug.textContent = 'Choisir ' + best.s + ' %'; sug.hidden = false;
        sug.onclick = () => clickSpeed(best.s);
      });
      put(vr, el('span', { class: 'sp' }), el('span', { class: 'muted' }, 'arriver à'), ti, out, sug);
      rows.push(vr);
    }

    // Flottes enregistrées : un clic remplit les cases ; « ＋ » enregistre la sélection actuelle
    if (on('dispatch.templates') && !two) {
      const save = (list) => api.storage.local.get('fleetTemplates', (x) => { const all = (x && x.fleetTemplates) || {}; all[host] = list; api.storage.local.set({ fleetTemplates: all }); });
      const NAMES = { 202: 'PT', 203: 'GT', 204: 'CL', 205: 'CLo', 206: 'Cr', 207: 'VB', 208: 'Colo', 209: 'Rec', 210: 'Sonde', 211: 'Bomb', 213: 'Dest', 214: 'EDLM', 215: 'Traq', 218: 'Fauch', 219: 'Écl' };
      const desc = (m) => Object.keys(m).map((id) => m[id].toLocaleString('fr-FR') + ' ' + (NAMES[id] || id)).join(' · ');
      const tr = el('div', { class: 'row' }, el('span', { class: 'lbl' }, 'Flottes'));
      st.templates.forEach((t, i) => {
        const b = el('button', { class: 'ghost', title: desc(t.ships) + ' — clic : remplir les cases ; clic droit : supprimer', onclick: () => setShips(t.ships, true) }, t.name);
        b.addEventListener('contextmenu', (e) => { e.preventDefault(); if (confirm('Supprimer la flotte « ' + t.name + ' » ?')) save(st.templates.filter((_, j) => j !== i)); });
        tr.append(b);
      });
      const n = Object.keys(sh.chosen).length;
      put(tr, n ? el('button', { title: 'Enregistrer les vaisseaux choisis : ' + desc(sh.chosen), onclick: () => {
        const name = (prompt('Nom de cette flotte (ex. Raid GT, Expé, Recyclage) :', '') || '').trim().slice(0, 30);
        if (name) save(st.templates.filter((t) => t.name !== name).concat([{ name, ships: Object.assign({}, sh.chosen) }]));
      } }, '＋ Enregistrer') : el('span', { class: 'muted' }, st.templates.length ? '' : 'Choisis des vaisseaux, puis « ＋ Enregistrer » pour les retrouver en un clic.'));
      rows.push(tr);
    }
    if (!rows.length) { sr.replaceChildren(); return; }
    sr.replaceChildren(el('style', {}, CSS), el('div', { class: 'bar' }, rows));
  }
  // Étape 2 : panneau compact (sur l'en-tête illustré) : chargement · mes planètes / dernières destinations
  let destTab = 'mine';
  function renderStep2(sh, tg, f, spy, pct, on) {
    const cap = capacity(sh.chosen), capS = freeCargo(cap);
    const keepD = +st.raid.keepDeut || 0;
    const R = ['metal', 'crystal', 'deuterium'], L = { metal: 'Métal', crystal: 'Cristal', deuterium: 'Deut.' };
    const planet = { metal: resOnPlanet('metal'), crystal: resOnPlanet('crystal'), deuterium: resOnPlanet('deuterium') };
    const avail = { metal: planet.metal, crystal: planet.crystal, deuterium: Math.max(0, planet.deuterium - keepD - (f.consumption || 0)) };
    const got = {}; R.forEach((k) => { got[k] = num((resInput(k) || {}).value); });
    const loaded = got.metal + got.crystal + got.deuterium;
    const set1 = (k, v) => setField(resInput(k), Math.max(0, Math.floor(v)));
    const cols = [];
    if (on('dispatch.load')) {
      const tb = el('table', {});
      R.forEach((k) => {
        const others = loaded - got[k];
        tb.append(el('tr', {},
          el('td', { class: 'rk ' + k }, L[k]),
          el('td', { class: 'n mu', title: 'Sur la planète' + (k === 'deuterium' ? ' (disponible après le vol et le deutérium gardé : ' + fmt(avail[k]) + ')' : '') }, fmt(planet[k])),
          el('td', { class: 'n w', title: 'Chargé' }, got[k] ? fmt(got[k]) : '—'),
          el('td', { class: 'btns' },
            el('button', { title: 'Tout le disponible (dans la limite du fret)', onclick: () => set1(k, Math.min(avail[k], capS - others)) }, '»'),
            el('button', { class: 'g', title: 'Compléter le fret restant', onclick: () => set1(k, Math.min(avail[k], got[k] + Math.max(0, capS - loaded))) }, '›'),
            el('button', { class: 'z', title: 'Mettre à 0', onclick: () => set1(k, 0) }, '0'))));
      });
      const totalAvail = avail.metal + avail.crystal + avail.deuterium, lack = totalAvail - capS;
      tb.append(el('tr', { class: 'tot' }, el('td', {}, 'Total'), el('td', { class: 'n' }, fmt(planet.metal + planet.crystal + planet.deuterium)),
        el('td', { class: 'n ' + (loaded >= capS && capS ? 'ok' : 'w') }, fmt(loaded)),
        el('td', { class: 'btns' }, el('button', { class: 'z', style: 'width:auto;padding:0 4px', title: 'Tout vider', onclick: () => R.forEach((k) => set1(k, 0)) }, 'vider'))));
      const keepI = el('input', { type: 'text', inputmode: 'numeric', value: keepD ? fmt(keepD) : '', placeholder: '0', title: 'Deutérium à laisser sur la planète, en plus de la consommation du vol (ex. 500k, 2M)' });
      keepI.addEventListener('change', () => { const m = String(keepI.value).trim().toLowerCase().replace(',', '.').match(/^([\d.]+)\s*([km]?)/); const v = m ? parseFloat(m[1]) * (m[2] === 'm' ? 1e6 : m[2] === 'k' ? 1e3 : 1) : 0; st.raid.keepDeut = Math.max(0, Math.round(v) || 0); api.storage.local.set({ raidSettings: st.raid }); });
      cols.push(el('div', { class: 'box' },
        el('div', { class: 'hd' }, 'Chargement', el('span', { class: 'r' }, 'fret ', el('b', {}, fmt(capS)), lack > 0 ? el('span', { class: 'warn', title: 'Fret manquant pour tout prendre : ' + fmt(lack) }, ' · +' + Math.ceil(lack / Math.max(1, capOf(203))).toLocaleString('fr-FR') + ' GT') : null,
          spy && on('dispatch.target') ? el('span', { title: 'Butin du dernier rapport (' + pct + ' %)' }, ' · butin ', el('b', {}, fmt(lootOf(spy, pct)))) : null)),
        el('div', { class: 'bd' }, tb,
          el('div', { class: 'row' }, el('span', { class: 'mu' }, 'Tout :'),
            el('button', { title: 'Deutérium, puis cristal, puis métal', onclick: () => load(['deuterium', 'crystal', 'metal'], cap, f) }, 'D›C›M'),
            el('button', { title: 'Cristal, puis deutérium, puis métal', onclick: () => load(['crystal', 'deuterium', 'metal'], cap, f) }, 'C›D›M'),
            el('button', { title: 'Métal, puis cristal, puis deutérium', onclick: () => load(['metal', 'crystal', 'deuterium'], cap, f) }, 'M›C›D'),
            el('span', { class: 'mu', style: 'margin-left:auto' }, 'garder'), keepI, el('span', { class: 'mu' }, 'deut.')))));
    }
    if (on('dispatch.dest')) {
      const here = meta('ogame-planet-coordinates'), hereMoon = meta('ogame-planet-type') === 'moon';
      const isTg = (c, moon) => tg && tg.coords === c && !!tg.moon === moon && !tg.debris;
      const chip = (coords, name, hasMoon, onlyMoon) => {
        const self = (m) => coords === here && hereMoon === m;
        const main = onlyMoon
          ? el('button', { class: 'g' + (isTg(coords, true) ? ' sel' : ''), disabled: self(true) ? '' : null, title: 'Lune [' + coords + '] ' + (name || ''), onclick: () => setDest(coords, true) }, coords, el('span', { class: 'nm' }, 'lune'))
          : el('button', { class: 'g' + (isTg(coords, false) ? ' sel' : ''), disabled: self(false) ? '' : null, title: (name || 'Planète') + ' [' + coords + ']', onclick: () => setDest(coords, false) }, coords);
        return el('span', { class: 'chip' }, main, !onlyMoon && hasMoon ? el('button', { class: 'g l' + (isTg(coords, true) ? ' sel' : ''), disabled: self(true) ? '' : null, title: 'Lune de ' + (name || '') + ' [' + coords + ']', onclick: () => setDest(coords, true) }, 'L') : null);
      };
      const planets = (st.empire && st.empire.planets) || [];
      const hist = (st.history || []).filter((x) => !(x.coords === here && !!x.moon === hereMoon)).slice(0, 12);
      const body = destTab === 'mine'
        ? (planets.length ? el('div', { class: 'chips' }, planets.map((p) => chip(p.coords, p.name, p.moon))) : el('span', { class: 'mu' }, 'Ouvre la page Empire du jeu pour remplir cette liste.'))
        : (hist.length ? el('div', { class: 'chips' }, hist.map((x) => chip(x.coords, x.name, false, !!x.moon))) : el('span', { class: 'mu' }, 'Tes prochaines destinations apparaîtront ici.'));
      const tab = (k, label) => el('span', { class: 'tab' + (destTab === k ? ' on' : ''), onclick: () => { destTab = k; lastKey = ''; render(); } }, label);
      cols.push(el('div', { class: 'box' }, el('div', { class: 'hd' }, tab('mine', 'Mes planètes'), el('span', { class: 'mu' }, '·'), tab('last', 'Dernières')), el('div', { class: 'bd' }, body)));
    }
    if (!cols.length) { sr.replaceChildren(); return; }
    sr.replaceChildren(el('style', {}, CSS2), el('div', { class: 'grid', style: cols.length === 1 ? 'grid-template-columns:1fr' : '' }, cols));
  }
  // Dernières destinations : notées au clic du joueur sur « Envoyer la flotte » (lecture du formulaire, rien d'autre)
  document.addEventListener('click', (e) => {
    const b = e.target && e.target.closest && e.target.closest('#sendFleet, button[type=submit], a.send, .send_all, [id*="sendFleet"]');
    if (!b || !step2()) return;
    const tg = target(); if (!tg || tg.debris) return;
    const p = ((st.empire && st.empire.planets) || []).find((x) => x.coords === tg.coords);
    const item = { coords: tg.coords, moon: !!tg.moon, name: p ? p.name : '', at: Date.now() };
    st.history = [item].concat((st.history || []).filter((x) => !(x.coords === item.coords && !!x.moon === item.moon))).slice(0, 15);
    api.storage.local.get('fleetHistory', (x) => { const all = (x && x.fleetHistory) || {}; all[host] = st.history; api.storage.local.set({ fleetHistory: all }); });
  }, true);
  function sim(spy, chosen) {
    try { api.runtime.sendMessage({ type: 'simulate', payload: Object.assign({}, spy, { el: undefined, attackerUnits: chosen }) }, () => void api.runtime.lastError); } catch (e) { /* extension rechargée */ }
  }

  // ------------------------------------------------------------ Données et suivi
  api.storage.local.get(['spyTable', 'activityLog', 'myAccount', 'raidSettings', 'inPageUI', 'fleetTemplates', 'empire', 'fleetHistory'], (s) => {
    s = s || {};
    st.history = ((s.fleetHistory || {})[host]) || [];
    st.empire = ((s.empire || {})[host]) || null;
    st.templates = ((s.fleetTemplates || {})[host]) || [];
    st.spyTable = ((s.spyTable || {})[host]) || [];
    st.activity = s.activityLog || {};
    st.acc = ((s.myAccount || {})[host]) || {};
    st.raid = Object.assign(st.raid, s.raidSettings || {});
    st.ui = s.inPageUI || {};
    lastKey = ''; render();
  });
  api.storage.onChanged.addListener((ch) => {
    if (ch.spyTable) st.spyTable = ((ch.spyTable.newValue || {})[host]) || [];
    if (ch.activityLog) st.activity = ch.activityLog.newValue || {};
    if (ch.myAccount) st.acc = ((ch.myAccount.newValue || {})[host]) || {};
    if (ch.raidSettings) st.raid = Object.assign(st.raid, ch.raidSettings.newValue || {});
    if (ch.inPageUI) st.ui = ch.inPageUI.newValue || {};
    if (ch.fleetHistory) st.history = ((ch.fleetHistory.newValue || {})[host]) || [];
    if (ch.empire) st.empire = ((ch.empire.newValue || {})[host]) || null;
    if (ch.fleetTemplates) st.templates = ((ch.fleetTemplates.newValue || {})[host]) || [];
    lastKey = '';
  });
  // La page change au fil des étapes (vaisseaux, destination, chargement) : relecture régulière, peu coûteuse
  setInterval(render, 700);
  document.addEventListener('input', () => setTimeout(render, 50), true);
  document.addEventListener('click', () => setTimeout(render, 150), true);
  render();
})();
