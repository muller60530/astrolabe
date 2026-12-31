/*
 * Galaxie : un clic sur le pseudo d'un joueur affiche, en bas à gauche (comme AntiGame), le bloc de ses planètes et lunes
 * d'après la carte publique du site. Le clic du jeu n'est pas bloqué (son infobulle s'ouvre comme d'habitude).
 * Un clic sur une planète du bloc ouvre ce système dans la galaxie (navigation normale du jeu). Rien n'est envoyé au jeu.
 */
(function () {
  'use strict';
  if (window.__radarGxPlayer || !/[?&]component=galaxy/i.test(location.search)) return;
  window.__radarGxPlayer = true;
  const api = globalThis.browser || chrome;
  const host = location.host;
  let UI = {};
  const on = (k) => UI[k] !== false;
  api.storage.local.get('inPageUI', (s) => { UI = (s && s.inPageUI) || {}; });
  api.storage.onChanged.addListener((ch) => { if (ch.inPageUI) { UI = ch.inPageUI.newValue || {}; if (!on('gx.planets') && hostEl) { hostEl.remove(); hostEl = null; } } });
  const ask = (msg) => new Promise((res) => { try { api.runtime.sendMessage(msg, (r) => { void api.runtime.lastError; res(r || { ok: false }); }); } catch (e) { res({ ok: false }); } });
  const num = (t) => { const m = String(t || '').match(/\d+/); return m ? +m[0] : 0; };
  const cur = () => ({ g: +((document.getElementById('galaxy_input') || {}).value || 0), s: +((document.getElementById('system_input') || {}).value || 0) });
  const sysUrl = (g, s) => location.origin + '/game/index.php?page=ingame&component=galaxy&galaxy=' + g + '&system=' + s;

  const CSS = `
    :host { all: initial; display: block; margin: 6px 0 0; }
    .mk { display: flex; align-items: center; gap: 4px; padding: 4px 6px; border-top: 1px solid rgba(255,255,255,.08); }
    .mkl { flex: 1; font-size: 10px; color: #8b9bb0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .mkb { width: 12px; height: 12px; padding: 0; border: 1px solid rgba(0,0,0,.4); border-radius: 50%; cursor: pointer; }
    .mkb.on { outline: 2px solid #fff; outline-offset: 1px; }
    .mkb.none { background: transparent; border: 0; color: #8b9bb0; font-size: 10px; width: auto; height: auto; line-height: 1; }
    :host(.float) { position: fixed; left: 10px; bottom: 10px; z-index: 9000; }
    * { box-sizing: border-box; font-family: Verdana, Arial, sans-serif; }
    .b { width: 100%; min-width: 172px; background: #0d131b; border: 1px solid #2b3a4a; border-radius: 4px; box-shadow: 0 6px 18px rgba(0,0,0,.6); color: #c5cfda; font-size: 11px; overflow: hidden; }
    .hd { display: flex; align-items: center; gap: 6px; padding: 4px 6px; background: linear-gradient(#1b2633, #121a24); border-bottom: 1px solid #2b3a4a; }
    .hd b { flex: 1; color: #fff; text-align: center; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .x { cursor: pointer; color: #c5cfda; background: #1a2430; border: 1px solid #34475a; border-radius: 3px; width: 18px; height: 18px; line-height: 15px; text-align: center; padding: 0; font: 12px Verdana; }
    .x:hover { border-color: #ff9600; color: #fff; }
    .card { cursor: pointer; color: #6f9fc8; font-size: 10px; }
    .card:hover { color: #ff9600; }
    .l { max-height: 320px; overflow: auto; padding: 2px 0; }
    .r { display: grid; grid-template-columns: 52px minmax(0, 1fr) 26px 14px 14px; gap: 3px; align-items: center; padding: 1px 4px 1px 6px; }
    .r:hover { background: #1a2430; } .r.here { background: rgba(255,150,0,.12); }
    a.go { display: contents; color: #c5cfda; text-decoration: none; }
    .r .c { color: #6f9fc8; } .r.here .c { color: #ff9600; } .r:hover .n { color: #fff; }
    .r .n { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .t { font-size: 10px; text-align: right; white-space: nowrap; } .t.hot { color: #ff6a5f; font-weight: 700; } .t.warm { color: #ffc266; } .t.cold { color: #5d6b7a; }
    a.sp { display: block; width: 14px; height: 14px; border-radius: 3px; text-decoration: none; text-align: center; line-height: 14px; font-size: 9px; color: #fff; }
    a.sp:hover { outline: 1px solid #ff9600; }
    a.sp.p { background: #2b6a3a; } a.sp.m { background: radial-gradient(circle at 35% 35%, #e6e6e6, #6d6d6d); color: #111; }
    .nm { width: 14px; }
    .ft { padding: 3px 6px; border-top: 1px solid #1f2b38; color: #7f8fa1; font-size: 10px; }
    .refbox { padding: 6px; display: grid; gap: 6px; }
    .ref-msg { color: #9fb0c2; font-size: 10.5px; line-height: 1.35; }
    button.ref { cursor: pointer; padding: 4px 6px; border-radius: 4px; border: 1px solid #ff9600; background: linear-gradient(180deg, #3a2a10, #22180a); color: #ffb347; font: 700 10.5px Verdana, Arial, sans-serif; }
    button.ref:hover:not(:disabled) { background: #4a3412; color: #fff; }
    button.ref:disabled { opacity: .6; cursor: default; }
    .r.home .c { color: #f4c542; font-weight: 700; } .r.home.here .c { color: #ffb347; }
    .pm { display: inline-block; margin-right: 3px; padding: 0 3px; border-radius: 3px; background: #f4c542; color: #1b1f2a; font-size: 8.5px; font-weight: 700; line-height: 12px; vertical-align: 1px; }
    .r.gone .c, .r.gone .n { text-decoration: line-through; text-decoration-color: rgba(255,111,100,.8); color: #7d8a97; }
    .gn { display: inline-block; margin-left: 3px; padding: 0 3px; border-radius: 3px; background: #7a2f2a; color: #ffd6d2; font-size: 8.5px; font-weight: 700; line-height: 12px; vertical-align: 1px; text-decoration: none; }
    .nw { display: inline-block; margin-left: 3px; padding: 0 3px; border-radius: 3px; background: #2f8f5b; color: #fff; font-size: 8.5px; font-weight: 700; line-height: 12px; vertical-align: 1px; }
    a.sp.m.fresh { box-shadow: 0 0 0 1px #2f8f5b, 0 0 6px #2f8f5b; }
    .upd { display: flex; align-items: center; gap: 6px; padding: 4px 6px; border-top: 1px solid #1f2b38; font-size: 10px; color: #8fd3a8; }
    .upd button.ref { padding: 2px 6px; font-size: 10px; }
    .ft .home { color: #f4c542; font-weight: 700; }
    .scan { padding: 3px 6px; border-top: 1px solid #1f2b38; color: #8fb8d8; font-size: 10px; }
    .scan.done { color: #9fb0c2; }
    .scan button.ref { padding: 0 5px; font-size: 10px; margin-left: 2px; }`;
  let hostEl = null, current = null;

  function el(tag, attrs, ...kids) { const n = document.createElement(tag); for (const a in attrs || {}) { if (a.startsWith('on')) n.addEventListener(a.slice(2), attrs[a]); else if (attrs[a] != null) n.setAttribute(a, attrs[a]); } kids.flat().forEach((k) => k != null && k !== '' && n.append(k)); return n; }
  function close() { if (hostEl) hostEl.remove(); hostEl = null; current = null; try { sessionStorage.removeItem('radarGxPlayer'); } catch (e) { /* */ } }
  function draw(title, list, foot, coords) {
    if (!hostEl || !hostEl.isConnected) {
      hostEl = hostEl || document.createElement('div'); hostEl.id = 'radar-gx-player'; if (!hostEl.shadowRoot) hostEl.attachShadow({ mode: 'open' });
      // Comme AntiGame : sous le menu de gauche du jeu, à sa largeur ; sinon en bas à gauche de l'écran
      const menu = document.querySelector('#links #menuTable, #menuTable');
      if (menu) { hostEl.classList.remove('float'); hostEl.style.width = menu.getBoundingClientRect().width + 'px'; menu.after(hostEl); }
      else { hostEl.classList.add('float'); hostEl.style.width = '172px'; document.body.appendChild(hostEl); }
    }
    const c = cur();
    hostEl.shadowRoot.replaceChildren(el('style', {}, CSS), el('div', { class: 'b' },
      el('div', { class: 'hd' },
        typeof window.RadarPlayerCard === 'function' && coords ? el('span', { class: 'card', title: 'Fiche complète du joueur (scores, activité, espionnage)', onclick: () => window.RadarPlayerCard(coords) }, '▤') : null,
        el('b', { title: title }, title), el('button', { class: 'x', title: 'Fermer', onclick: close }, '×')),
      list, foot ? el('div', { class: 'ft' }, foot) : null));
    void c;
  }
  /** Option « carte du site » active (accord, jeton, envoi des systèmes vus) : plus besoin de demander pour mettre la carte à jour. */
  const autoRef = () => new Promise((res) => api.storage.local.get(['consent', 'token', 'gxSync'], (x) => res(!!(x && x.consent === true && x.gxSync === true && /^rg_[a-f0-9]{48}$/.test(x.token || '')))));
  /** Planètes du joueur dans le système affiché, lues dans la galaxie (positions, lunes) : plus récentes que la carte publique. */
  function liveOf(gameId, name) {
    const snap = typeof window.RadarGxSnapshot === 'function' ? window.RadarGxSnapshot() : null;
    if (!snap) return { snap: null, rows: [] };
    const same = (a, b) => String(a || '').toLowerCase().replace(/\s+/g, '') === String(b || '').toLowerCase().replace(/\s+/g, '');
    return { snap, rows: snap.positions.filter((p) => (gameId && p.playerId === gameId) || (!gameId && name && same(p.playerName, name))).map((p) => ({ coords: snap.g + ':' + snap.s + ':' + p.p, name: p.name, moon: !!p.moonId })) };
  }
  async function reference(snap) { return snap ? ask({ type: 'galaxyRef', payload: snap }) : { ok: false, error: 'Système pas encore chargé : réessaie dans un instant.' }; }

  async function show(coords, shownName, again) {
    if (!on('gx.planets')) return;
    current = coords;
    try { sessionStorage.setItem('radarGxPlayer', JSON.stringify({ coords, name: shownName || '' })); } catch (e) { /* */ }
    draw(shownName || '…', el('div', { class: 'l' }, el('div', { class: 'ft' }, 'Chargement…')), null, coords);
    const r = await ask({ type: 'api', path: '/api/v1/planetes-joueur?host=' + encodeURIComponent(host) + '&c=' + encodeURIComponent(coords) });
    if (current !== coords) return;
    if (!r.ok || !r.data || !r.data.player) {
      if (!r.ok) { draw(shownName || coords, el('div', { class: 'l' }), 'Univers non suivi par Radar Galactique.', null); return; }
      // Planète trop récente pour la carte publique : un clic l'envoie au site depuis la galaxie affichée, puis la fiche se recharge
      if (!again && await autoRef()) {
        // Référencement activé : on met la carte à jour sans redemander, puis la fiche se recharge
        const res = await reference(liveOf(0, shownName).snap);
        if (current !== coords) return;
        if (res.ok) { show(coords, shownName, true); return; }
      }
      const msgEl = el('div', { class: 'ref-msg' }, 'Pas encore sur la carte publique (planète ou joueur trop récent).');
      const btn = el('button', { class: 'ref', type: 'button', title: 'Envoie à Radar Galactique les planètes de ce système (positions, joueurs, lunes)' }, 'Référencer sur Radar Galactique');
      btn.addEventListener('click', async () => {
        const snap = typeof window.RadarGxSnapshot === 'function' ? window.RadarGxSnapshot() : null;
        if (!snap) { msgEl.textContent = 'Système pas encore chargé : réessaie dans un instant.'; return; }
        btn.disabled = true; btn.textContent = 'Envoi…';
        const res = await ask({ type: 'galaxyRef', payload: snap });
        if (current !== coords) return;
        if (!res.ok) { btn.disabled = false; btn.textContent = 'Référencer sur Radar Galactique'; msgEl.textContent = res.error || 'Envoi refusé.'; return; }
        show(coords, shownName, true);
      });
      draw(shownName || coords, el('div', { class: 'l refbox' }, msgEl, btn), null, null);
      return;
    }
    const P = r.data.player, c = cur();
    const base = (r.data.planets || []).map((p) => Object.assign({}, p));
    const live = liveOf(+P.game_id || 0, P.name);
    let fresh = 0;
    live.rows.forEach((lp) => {
      const k = base.find((p) => p.coords === lp.coords);
      if (!k) { base.push(Object.assign(lp, { fresh: 'planet' })); fresh++; }
      else if (lp.moon && !k.moon) { k.moon = true; k.freshMoon = true; fresh++; }
    });
    // Planète de la carte publique dans le système affiché, mais plus à lui en galaxie (détruite, abandonnée, déménagée) : marquée disparue
    let gone = 0;
    if (live.snap) {
      const atPos = new Map(live.snap.positions.map((x) => [live.snap.g + ':' + live.snap.s + ':' + x.p, x]));
      base.forEach((p) => {
        const [g0, s0] = p.coords.split(':').map(Number);
        if (g0 !== live.snap.g || s0 !== live.snap.s || live.rows.some((lp) => lp.coords === p.coords)) return;
        p.gone = true; gone++;
        const still = atPos.get(p.coords);
        p.moon = !!(still && still.moonId) || (!still && p.moon);   // la lune peut rester après la destruction de la planète
      });
    }
    const planets = base.slice().sort((a, b) => {
      const A = a.coords.split(':').map(Number), B = b.coords.split(':').map(Number);
      return A[0] - B[0] || A[1] - B[1] || A[2] - B[2];
    });
    const st = await new Promise((res) => api.storage.local.get(['activityLog', 'raidSettings'], (x) => res(x || {})));
    if (current !== coords) return;
    const logs = ((st.activityLog || {})[host]) || {};
    const probes = Math.max(0, +((st.raidSettings || {}).probes) || 0) || gameProbes() || 0;
    const spyUrl = (c0, moon) => { const [g, sy, pos] = c0.split(':'); return location.origin + '/game/index.php?' + new URLSearchParams({ page: 'ingame', component: 'fleetdispatch', galaxy: g, system: sy, position: pos, type: moon ? 3 : 1, mission: 6, am210: probes || 1 }).toString(); };
    const list = el('div', { class: 'l' }, planets.map((p) => {
      const [g, s] = p.coords.split(':').map(Number);
      const here = g === c.g && s === c.s;
      const lg = logs[p.coords], last = lg && lg.length ? lg[lg.length - 1] : null;
      const at = last ? last.t - (last.m ? last.m * 60000 : 0) : 0;
      const t = el('span', { class: 't', 'data-at': at || '', 'data-seen': last ? last.t : '' });
      return el('div', { class: 'r' + (here ? ' here' : '') + (p.home ? ' home' : '') + (p.gone ? ' gone' : ''), 'data-c': p.coords },
        el('a', { class: 'go', href: sysUrl(g, s), 'data-g': g, 'data-s': s, onclick: goSystem, title: (p.home ? 'Planète mère · ' : '') + (p.name || '') + ' [' + p.coords + ']' + (p.fresh ? ' · vue maintenant en galaxie, pas encore sur la carte publique' : '') + (p.gone ? ' · plus en galaxie : planète détruite, abandonnée ou déménagée' : '') + (here ? ' · système affiché' : ' · ouvrir ce système') },
          el('span', { class: 'c' }, p.coords),
          el('span', { class: 'n' }, p.home ? el('span', { class: 'pm' }, 'PM') : null, p.name || '', p.fresh ? el('span', { class: 'nw' }, 'new') : null, p.gone ? el('span', { class: 'gn' }, 'disparue') : null)),
        t,
        p.gone ? el('span', { class: 'nm' }) : spyBtn('sp p', p.coords, false, probes, 'Espionner la planète (' + probeLabel(probes) + ')', '👁', spyUrl),
        p.moon ? spyBtn('sp m' + (p.freshMoon ? ' fresh' : ''), p.coords, true, probes, (p.freshMoon ? 'Nouvelle lune vue en galaxie · ' : '') + 'Espionner la lune' + (p.moon_size ? ' (' + p.moon_size.toLocaleString('fr-FR') + ' km)' : '') + ' (' + probeLabel(probes) + ')', '', spyUrl) : el('span', { class: 'nm' }));
    }));
    timers(list);
    // Marques de couleur (joueur, alliance) : comme les listes colorées d'AntiGame
    if (window.RadarMarks && P.game_id) {
      list.append(window.RadarMarks.palette('p', P.game_id, 'Joueur'));
      if (P.alliance && P.alliance.tag) list.append(window.RadarMarks.palette('a', P.alliance.tag, '[' + P.alliance.tag + ']'));
    }
    fresh += gone;
    if (fresh) {
      const box = el('div', { class: 'upd' });
      list.append(box);
      if (await autoRef()) {
        // Référencement activé : la galaxie affichée part vers la carte en ligne sans redemander
        box.textContent = fresh > 1 ? fresh + ' changements vus en galaxie · carte en ligne mise à jour…' : 'Changement vu en galaxie · carte en ligne mise à jour…';
        reference(live.snap).then((res) => { box.textContent = res.ok ? 'Carte en ligne mise à jour.' : 'Carte en ligne : ' + (res.error || 'envoi refusé.'); });
      } else {
        const msg = el('span', {}, (fresh > 1 ? fresh + ' changements' : 'Changement') + ' vu en galaxie');
        const b = el('button', { class: 'ref', type: 'button', title: 'Envoie le système affiché à Radar Galactique (planètes, joueurs, lunes)' }, 'Mettre à jour la carte');
        b.addEventListener('click', async () => { b.disabled = true; const res = await reference(live.snap); msg.textContent = res.ok ? 'Carte en ligne mise à jour.' : (res.error || 'Envoi refusé.'); b.remove(); });
        box.append(msg, b);
      }
    }
    const alive = planets.filter((p) => !p.gone);
    const moons = alive.filter((p) => p.moon).length, home = alive.find((p) => p.home);
    const foot = el('span', {}, home ? el('span', { class: 'home', title: 'Planète mère' + (home.name ? ' · ' + home.name : '') }, 'PM ' + home.coords + ' · ') : null,
      alive.length + ' planète' + (alive.length > 1 ? 's' : '') + (gone ? ' (' + gone + ' disparue' + (gone > 1 ? 's' : '') + ')' : '') + (moons ? ' · ' + moons + ' lune' + (moons > 1 ? 's' : '') : '') + (r.data.map_at ? ' · carte du ' + new Date(r.data.map_at).toLocaleDateString('fr-FR') : ''));
    draw(P.name || shownName, list, foot, coords);
    // @strict-remove
    if (on('gx.scanOpen')) scan(coords, alive, list, foot, P, probes, spyUrl);
    // @strict-end
  }

  // @strict-remove
  /**
   * Relevé en arrière-plan (version complète, option « gx.scanOpen ») : à l'ouverture de la fiche, chaque système où le joueur
   * a une planète connue est relu auprès du jeu (même requête que l'affichage d'un système, une par système, espacées),
   * pour l'activité de chaque planète et lune, la présence des lunes et les planètes disparues. Les systèmes relus partent
   * vers la carte en ligne si l'envoi de la galaxie est activé, et l'activité rejoint l'historique local.
   */
  const gxFetch = (g, s) => new Promise((resolve) => {
    const id = 'p' + Date.now() + Math.random();
    const onData = (ev) => { let d = {}; try { d = JSON.parse(ev.detail); } catch (x) { return; } if (d.id !== id) return; document.removeEventListener('radar:gx:data', onData); clearTimeout(tm); resolve(d); };
    const tm = setTimeout(() => { document.removeEventListener('radar:gx:data', onData); resolve({ ok: false, error: 'pas de réponse' }); }, 15000);
    document.addEventListener('radar:gx:data', onData);
    document.dispatchEvent(new CustomEvent('radar:gx:fetch', { detail: JSON.stringify({ id, g, s }) }));
  });
  let scanSeq = 0;
  async function scan(coords, alive, list, foot, P, probes, spyUrl) {
    const seq = ++scanSeq;
    const systems = [...new Set(alive.map((p) => p.coords.split(':').slice(0, 2).join(':')))];
    if (!systems.length) return;
    const prog = el('div', { class: 'scan' }, 'Relevé de l\'activité… 0 / ' + systems.length);
    list.append(prog);
    const actLog = [], errs = [];
    let active = 0, moonsNew = 0, moonsGone = 0, gone = 0, unknownAct = 0, sample = '';
    for (let i = 0; i < systems.length; i++) {
      if (seq !== scanSeq || current !== coords || !list.isConnected) return;
      const [g, s] = systems[i].split(':').map(Number);
      const r = await gxFetch(g, s);
      if (seq !== scanSeq || current !== coords || !list.isConnected) return;
      prog.textContent = 'Relevé de l\'activité… ' + (i + 1) + ' / ' + systems.length;
      if (!r.ok) { errs.push(systems[i] + ' : ' + (r.error || 'erreur')); continue; }
      if (r.sample) sample = r.sample;
      const byPos = new Map(r.positions.map((x) => [x.p, x]));
      alive.filter((p) => p.coords.startsWith(systems[i] + ':')).forEach((p) => {
        const row = list.querySelector('.r[data-c="' + p.coords + '"]');
        if (!row) return;
        const x = byPos.get(+p.coords.split(':')[2]);
        // Planète plus à lui : détruite, abandonnée ou déménagée
        if (!x || !x.planet || (P.game_id && x.playerId && +x.playerId !== +P.game_id)) {
          row.classList.add('gone'); gone++;
          const n = row.querySelector('.n'); if (n && !n.querySelector('.gn')) n.append(el('span', { class: 'gn' }, 'disparue'));
          return;
        }
        // Lune : ajoutée ou retirée selon la galaxie
        const mBtn = row.querySelector('a.sp.m'), slot = row.lastElementChild;
        if (x.moonId && !mBtn) { slot.replaceWith(spyBtn('sp m fresh', p.coords, true, probes, 'Lune vue au relevé · espionner la lune (' + probeLabel(probes) + ')', '', spyUrl)); moonsNew++; }
        else if (!x.moonId && mBtn) { mBtn.replaceWith(el('span', { class: 'nm', title: 'Plus de lune au relevé' })); moonsGone++; }
        // Activité : la plus récente entre planète et lune
        const t = row.querySelector('.t');
        const pa = x.act, ma = x.moonAct;
        if (pa == null && ma == null) { unknownAct++; return; }
        const vals = [pa, ma].filter((v) => v != null && v >= 0);
        const now = Date.now();
        if (vals.length) {
          const best = Math.min(...vals);
          t.dataset.at = String(now - best * 60000); t.dataset.seen = String(now); t.dataset.star = best === 0 ? '1' : '';
          t.dataset.moon = ma != null && ma >= 0 && (pa == null || pa < 0 || ma < pa) ? '1' : '';
          delete t.dataset.none;
          if (best < 15) active++;
          actLog.push([p.coords, best]);
          if (ma != null && ma >= 0) actLog.push([p.coords + ':L', ma]);
        } else {
          const at = +t.dataset.at;
          if (!at || now - at < 3600e3) { t.dataset.at = ''; t.dataset.none = String(now); }
        }
      });
      const positions = r.positions.filter((x) => x.planet).map((x) => ({ p: x.p, planetId: x.planetId, playerId: x.playerId, playerName: x.playerName, name: x.name, moonId: x.moonId, moonChecked: true }));
      const empty = []; for (let q = 1; q <= 15; q++) if (!positions.some((x) => x.p === q)) empty.push(q);
      if (r.positions.length) ask({ type: 'galaxySystem', payload: { host, g, s, positions, empty } });
      timers(list);
      if (i < systems.length - 1) await new Promise((res) => setTimeout(res, 700 + Math.random() * 600));
    }
    // Historique d'activité local (comme l'affichage de la galaxie)
    if (actLog.length) {
      const st = await new Promise((res) => api.storage.local.get('activityLog', (x) => res(x || {})));
      const all = st.activityLog || {}, log = all[host] = all[host] || {};
      actLog.forEach(([c, m]) => { if (c.endsWith(':L')) return; const l = log[c] = log[c] || []; const last = l[l.length - 1]; if (!last || Date.now() - last.t > 5 * 60000) { l.push({ t: Date.now(), m }); if (l.length > 50) l.shift(); } });
      api.storage.local.set({ activityLog: all });
    }
    if (seq !== scanSeq || !list.isConnected) return;
    const bits = ['Relevé à ' + new Date().toLocaleTimeString('fr-FR').slice(0, 5)];
    bits.push(active ? active + ' active' + (active > 1 ? 's' : '') + ' (< 15 min)' : 'aucune activité récente');
    if (moonsNew) bits.push(moonsNew + ' lune' + (moonsNew > 1 ? 's' : '') + ' en plus');
    if (moonsGone) bits.push(moonsGone + ' lune' + (moonsGone > 1 ? 's' : '') + ' en moins');
    if (gone) bits.push(gone + ' planète' + (gone > 1 ? 's' : '') + ' disparue' + (gone > 1 ? 's' : ''));
    prog.textContent = bits.join(' · ');
    prog.className = 'scan done';
    const tip = [];
    if (unknownAct) tip.push('Activité non lue pour ' + unknownAct + ' planète(s) : le jeu ne l\'a pas renvoyée' + (sample ? ' (champs : ' + sample + ')' : ''));
    if (errs.length) tip.push('Systèmes non relus : ' + errs.join(' · '));
    if (tip.length) { prog.title = tip.join('\n'); prog.textContent += ' · ⚠'; }
    const again = el('button', { class: 'ref', type: 'button', title: 'Relire tous les systèmes de ce joueur' }, '↻');
    again.addEventListener('click', () => { prog.remove(); scan(coords, alive.filter((p) => !list.querySelector('.r.gone[data-c="' + p.coords + '"]')), list, foot, P, probes, spyUrl); });
    prog.append(' ', again);
  }
  // @strict-end

  /**
   * 👁 : un clic envoie les sondes tout de suite, par la fonction d'espionnage du jeu (comme l'icône de la galaxie) ;
   * si la page n'a pas cette fonction, on ouvre la page d'envoi préremplie.
   */
  let spySeq = 0;
  /** Sondes réglées dans les options du jeu (variable spionageAmount de la page Galaxie), lue dans ses scripts. */
  function gameProbes() {
    for (const sc of document.scripts) { const m = /spionageAmount\s*=\s*(\d+)/.exec(sc.textContent || ''); if (m) return +m[1]; }
    return 0;
  }
  const probeLabel = (n) => n ? n + ' sonde' + (n > 1 ? 's' : '') : 'sondes du réglage du jeu';
  /** Nombre au moment du clic : réglage Radar s'il est rempli, sinon celui du jeu (0 = laisser le jeu décider). */
  const probesNow = () => new Promise((res) => api.storage.local.get('raidSettings', (x) => res(Math.max(0, +(((x || {}).raidSettings || {}).probes) || 0) || gameProbes() || 0)));
  function spyBtn(cls, coords, moon, probes, title, label, spyUrl) {
    // @strict-remove
    const a = el('a', { class: cls, href: spyUrl(coords, moon), title: title + (on('gx.spyDirect') ? ' — envoi direct' : ' — page d\'envoi préremplie') }, label);
    // @strict-end
    // @strict-add const a = el('a', { class: cls, href: spyUrl(coords, moon), title: title + ' — page d\'envoi préremplie' }, label);
    // @strict-remove
    a.addEventListener('click', (e) => {
      if (!on('gx.spyDirect')) return;
      e.preventDefault();
      const [g, s, p] = coords.split(':').map(Number), id = ++spySeq;
      probesNow().then((count) => {
      const done = (ev) => {
        let r = {}; try { r = JSON.parse(ev.detail); } catch (x) { /* */ }
        if (r.id !== id) return;
        document.removeEventListener('radar:spy:done', done);
        if (!r.ok) { location.href = a.href; return; }
        a.style.outline = '1px solid #99cc00'; setTimeout(() => { a.style.outline = ''; }, 1500);
      };
      document.addEventListener('radar:spy:done', done);
      document.dispatchEvent(new CustomEvent('radar:spy', { detail: { g, s, p, type: moon ? 3 : 1, count, id } }));
      });
    });
    // @strict-end
    return a;
  }
  /** Temps écoulé depuis la dernière activité vue en galaxie, mis à jour chaque minute. */
  function timers(root) {
    const upd = () => root.querySelectorAll('.t').forEach((e) => {
      const at = +e.dataset.at;
      if (!at && +e.dataset.none) { e.textContent = '>1 h'; e.className = 't cold'; e.title = 'Aucune activité depuis plus d\'1 h (relevé à ' + new Date(+e.dataset.none).toLocaleTimeString('fr-FR') + ')'; return; }
      if (!at) { e.textContent = ''; e.className = 't'; e.title = 'Pas d\'activité relevée en galaxie'; return; }
      const m = Math.max(0, Math.floor((Date.now() - at) / 60000));
      e.textContent = m < 60 ? m + ' min' : m < 1440 ? Math.floor(m / 60) + ' h' : Math.floor(m / 1440) + ' j';
      e.className = 't ' + (m < 15 ? 'hot' : m < 60 ? 'warm' : 'cold');
      if (m < 15 && +e.dataset.star) e.textContent = '*';
      e.title = (+e.dataset.star && m < 15 ? 'Active il y a moins de 15 min' : 'Dernière activité il y a ' + e.textContent) + (e.dataset.moon ? ' (sur la lune)' : '') + ' (relevée en galaxie le ' + new Date(+e.dataset.seen).toLocaleString('fr-FR') + ')';
    });
    upd();
    clearInterval(timers.iv); timers.iv = setInterval(() => { if (root.isConnected) upd(); else clearInterval(timers.iv); }, 30000);
  }
  // Clic sur une planète de la liste : le jeu charge le système dans la vue actuelle (pas de rechargement de page,
  // le panneau reste ouvert) ; Ctrl/⌘/Maj/clic du milieu gardent le lien normal (nouvel onglet).
  function goSystem(e) {
    // @strict-add return;   // version officielle : le lien s'ouvre normalement
    const a = e.currentTarget;
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || !document.getElementById('galaxy_input')) return;
    e.preventDefault();
    const g = +a.dataset.g, s = +a.dataset.s;
    document.dispatchEvent(new CustomEvent('radar:gx:nav', { detail: JSON.stringify({ op: 'goto', g, s }) }));
    const box = a.closest('.l');
    if (box) box.querySelectorAll('.r').forEach((r) => { const x = r.querySelector('a.go[data-g]'); r.classList.toggle('here', !!x && +x.dataset.g === g && +x.dataset.s === s); });
  }

  // Tous les liens de l'extension vers un système (panneaux, puces, fiches, y compris en shadow DOM) : sur la page Galaxie,
  // le système est chargé sur place par le jeu au lieu de recharger la page.
  document.addEventListener('click', (e) => {
    // @strict-add return;   // version officielle : le lien s'ouvre normalement
    if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || !document.getElementById('galaxy_input')) return;
    const path = e.composedPath ? e.composedPath() : [e.target];
    const a = path.find((n) => n && n.tagName === 'A' && n.href);
    if (!a || a.target === '_blank') return;
    const radar = path.some((n) => n && n.nodeType === 1 && ((n.id || '').indexOf('radar') === 0 || /(^|\s|-)radar/.test(typeof n.className === 'string' ? n.className : '')));
    if (!radar) return;
    let u; try { u = new URL(a.href, location.href); } catch (x) { return; }
    if (u.origin !== location.origin || u.searchParams.get('component') !== 'galaxy') return;
    const g = +u.searchParams.get('galaxy'), s = +u.searchParams.get('system');
    if (!g || !s) return;
    e.preventDefault();
    document.dispatchEvent(new CustomEvent('radar:gx:nav', { detail: JSON.stringify({ op: 'goto', g, s }) }));
  });

  // Clic sur le pseudo dans une ligne de la galaxie (le jeu garde son propre comportement)
  document.addEventListener('click', (e) => {
    const cell = e.target && e.target.closest && e.target.closest('.cellPlayerName, .playername');
    if (!cell) return;
    const row = cell.closest('.galaxyRow, tr.row, .row');
    if (!row) return;
    const pos = num((row.querySelector('.cellPosition, .position') || {}).textContent);
    const c = cur();
    if (!pos || !c.g || !c.s) return;
    const abbr = cell.querySelector('[class*="status_abbr"], .playerName');
    const name = (abbr ? abbr.textContent : cell.textContent || '').trim().split(/\s{2,}|\n/)[0].slice(0, 30);
    if (!name) return;
    show(c.g + ':' + c.s + ':' + pos, name);
  }, true);
  // Le bloc reste ouvert quand on change de système (la page se recharge)
  try { const k = JSON.parse(sessionStorage.getItem('radarGxPlayer') || 'null'); if (k && k.coords) setTimeout(() => { if (on('gx.planets')) show(k.coords, k.name); }, 300); } catch (e) { /* */ }
  // Le système affiché change : on remet en évidence les planètes de ce système
  let lastSys = '';
  setTimeout(() => { const c = cur(); lastSys = c.g + ':' + c.s; }, 0);
  // (sans recharger la liste : seule la ligne « système affiché » change, comme dans AntiGame)
  const markHere = () => {
    if (!hostEl || !hostEl.shadowRoot) return;
    const c = cur();
    hostEl.shadowRoot.querySelectorAll('.r').forEach((r) => {
      const a = r.querySelector('a.go[data-g]'); if (!a) return;
      const here = +a.dataset.g === c.g && +a.dataset.s === c.s;
      r.classList.toggle('here', here);
      a.title = a.title.replace(/ · (système affiché|ouvrir ce système)$/, '') + (here ? ' · système affiché' : ' · ouvrir ce système');
    });
  };
  setInterval(() => { const c = cur(), k = c.g + ':' + c.s; if (k !== lastSys) { lastSys = k; markHere(); } }, 400);
})();
