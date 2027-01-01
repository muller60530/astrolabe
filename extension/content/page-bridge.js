// @strict-remove
/*
 * Pont vers la page du jeu (monde « MAIN ») : seule l'action d'espionnage est relayée.
 * Au clic du joueur sur 👁 dans un encadré Radar, Radar demande ici au jeu d'envoyer ses sondes avec sa propre fonction
 * sendShipsWithPopup(6, …) — celle de l'icône d'espionnage de la galaxie : un clic, un envoi, le message du jeu s'affiche.
 * Aucune autre mission n'est acceptée. Rien n'est envoyé sans clic du joueur.
 */
// @strict-end
// @strict-add /*
// @strict-add  * Pont vers la page du jeu (monde « MAIN ») : lit des variables que le jeu met dans sa page et, sur la page d'envoi
// @strict-add  * de flotte, applique les choix du joueur (cible, mission, vitesse, chargement) par les fonctions du formulaire du jeu.
// @strict-add  * Aucune flotte n'est envoyée : « Envoyer » reste le clic du joueur. Aucune requête n'est faite au serveur du jeu.
// @strict-add  */
(function () {
  'use strict';
  try { document.documentElement.setAttribute('data-radar-bridge', '1'); } catch (e) { /* page sans racine */ }
  // @strict-remove
  if (window.__radarBridge) return;
  window.__radarBridge = true;
  document.addEventListener('radar:spy', (e) => {
    const d = e.detail || {};
    const n = (x, lo, hi) => { x = +x; return Number.isInteger(x) && x >= lo && x <= hi ? x : null; };
    // Nombre de sondes : celui de Radar s'il est réglé, sinon celui des options du jeu (spionageAmount, page Galaxie)
    const game = n(window.spionageAmount, 1, 9999);
    const g = n(d.g, 1, 50), s = n(d.s, 1, 999), p = n(d.p, 1, 17), t = n(d.type, 1, 3), c = n(d.count, 1, 9999) || game || 1;
    const ok = g && s && p && (t === 1 || t === 3) && typeof window.sendShipsWithPopup === 'function' && !!window.miniFleetLink;
    if (ok) window.sendShipsWithPopup(6, g, s, p, t, c);
    document.dispatchEvent(new CustomEvent('radar:spy:done', { detail: JSON.stringify({ ok: !!ok, id: d.id, count: c }) }));
  });
  // @strict-end
})();

// @strict-remove
// Recyclage au clic du joueur sur « ♻ Recycler » d'un rapport de combat : mission 8 vers le champ de débris (type 2),
// par la fonction du jeu (comme « Exploiter » dans la bulle d'un champ de débris en galaxie). Aucune autre mission.
document.addEventListener('radar:recycle', (e) => {
  const d = e.detail || {};
  const n = (x, lo, hi) => { x = +x; return Number.isInteger(x) && x >= lo && x <= hi ? x : null; };
  const g = n(d.g, 1, 50), s = n(d.s, 1, 999), p = n(d.p, 1, 17), c = n(d.count, 1, 10000000);
  const ok = !!(g && s && p && c && typeof window.sendShipsWithPopup === 'function' && window.miniFleetLink);
  if (ok) window.sendShipsWithPopup(8, g, s, p, 2, c);
  document.dispatchEvent(new CustomEvent('radar:recycle:done', { detail: JSON.stringify({ ok, id: d.id }) }));
});
// @strict-end

// Envois rapides (sondes, recycleurs : icônes du jeu ou boutons Radar) : le jeu répond par JSON (« miniFleet »).
// On met à jour le compteur d'emplacements de la galaxie (#slotUsed / #slotValue) et les sondes / recycleurs restants,
// et on prévient les scripts de Radar ; le compteur passe en rouge quand tous les emplacements sont pris.
(function () {
  if (window.__radarMiniFleet) return;
  window.__radarMiniFleet = true;
  const setTxt = (sel, v) => { const el = document.querySelector(sel); if (el && v != null && Number.isFinite(+v)) el.textContent = String(v); };
  const markFull = () => {
    const u = document.querySelector('#slotUsed'), v = document.querySelector('#slotValue');
    if (!u || !v) return;
    const full = +u.textContent.replace(/\D/g, '') >= +v.textContent.replace(/\D/g, '') && +v.textContent.replace(/\D/g, '') > 0;
    const box = u.closest('#slots') || u.parentElement || u;
    box.style.color = full ? '#ff4d4d' : ''; box.style.fontWeight = full ? '700' : '';
    if (full) box.title = 'Tous les emplacements de flotte sont pris'; else box.removeAttribute('title');
  };
  function onMini(text) {
    let j; try { j = JSON.parse(text); } catch (x) { return; }
    const r = j && (j.response || j);
    if (!r) return;
    const ok = r.success === true || r.type === 1 || r.status === 'success';
    const used = r.slots != null ? +r.slots : r.usedSlots != null ? +r.usedSlots : null;
    if (used != null && Number.isFinite(used)) setTxt('#slotUsed', used);
    else if (ok) { const u = document.querySelector('#slotUsed'); if (u) u.textContent = String((+u.textContent.replace(/\D/g, '') || 0) + 1); }
    if (r.probes != null) setTxt('#probeValue', r.probes);
    if (r.recyclers != null) setTxt('#recyclerValue', r.recyclers);
    if (r.missiles != null) setTxt('#missileValue', r.missiles);
    markFull();
    // @strict-remove
    // Boîte des missions en haut de page (« 11 Missions… Suivant… ») et liste des événements : par les fonctions du jeu
    if (ok) setTimeout(() => {
      try { if (typeof window.getAjaxEventbox === 'function') window.getAjaxEventbox(); } catch (x) { /* */ }
      try { if (typeof window.refreshFleetEvents === 'function') window.refreshFleetEvents(true); } catch (x) { /* */ }
    }, 500);
    // @strict-end
    const u = document.querySelector('#slotUsed'), v = document.querySelector('#slotValue');
    document.dispatchEvent(new CustomEvent('radar:slots', { detail: JSON.stringify({ ok, used: u ? +u.textContent.replace(/\D/g, '') : used, total: v ? +v.textContent.replace(/\D/g, '') : null }) }));
  }
  const open = XMLHttpRequest.prototype.open, send = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (m, url) { this.__radarUrl = String(url || ''); return open.apply(this, arguments); };
  // @strict-remove
  // Requête de la galaxie faite par le jeu lui-même : on retient sa forme (adresse, paramètres) pour la relecture des anomalies
  const learnGx = (url, body) => {
    try {
      // Diagnostic : les dernières requêtes du jeu qui parlent de galaxie (adresse et noms des paramètres seulement)
      if (/galaxy/i.test(url)) {
        const keys = typeof body === 'string' ? body.split('&').map((x) => x.split('=')[0]).join(',') : body ? Object.prototype.toString.call(body).slice(8, -1) : '';
        const seen = JSON.parse(localStorage.getItem('radarGxSeen') || '[]');
        seen.unshift(String(url).replace(/^https?:\/\/[^/]+/, '').replace(/token=[a-f0-9]+/i, 'token=…').slice(0, 140) + (keys ? ' [' + keys.slice(0, 60) + ']' : ''));
        localStorage.setItem('radarGxSeen', JSON.stringify([...new Set(seen)].slice(0, 4)));
      }
      if (!/component=galaxy/i.test(url) || !/action=/i.test(url)) return;
      const b = typeof body === 'string' ? body : body instanceof URLSearchParams ? body.toString() : body instanceof FormData ? new URLSearchParams([...body].filter(([, v]) => typeof v === 'string')).toString() : '';
      if (!/galaxy=\d/.test(b + url) || !/system=\d/.test(b + url)) return;
      localStorage.setItem('radarGxTpl', JSON.stringify({ url: new URL(url, location.href).href.replace(location.origin, ''), body: b, at: Date.now() }));
    } catch (x) { /* */ }
  };
  // @strict-end
  XMLHttpRequest.prototype.send = function (body) {
    if (/minifleet/i.test(this.__radarUrl || '')) this.addEventListener('load', () => { try { onMini(this.responseText); } catch (x) { /* */ } });
    // @strict-remove
    if (!this.__radarOwn) learnGx(this.__radarUrl || '', body);
    // @strict-end
    return send.apply(this, arguments);
  };
  // Même chose si la page passe par fetch() (galaxie récente)
  if (typeof window.fetch === 'function') {
    const f0 = window.fetch;
    window.fetch = function (input, init) {
      const url = String(input && input.url ? input.url : input || '');
      // @strict-remove
      if (!(init && init.__radarOwn)) learnGx(url, init && init.body);
      // @strict-end
      const pr = f0.apply(this, arguments);
      if (/minifleet/i.test(url)) pr.then((res) => res.clone().text()).then(onMini).catch(() => {});
      return pr;
    };
  }
  // Le système affiché change : on recolore le compteur
  new MutationObserver(() => markFull()).observe(document.documentElement, { childList: true, subtree: true });
})();

// @strict-remove
// Galaxie : système précédent / suivant / réafficher, par les fonctions du jeu (touches A, D, Espace, Entrée)
document.addEventListener('radar:gx:nav', (e) => {
  let d = {}; try { d = JSON.parse(e.detail); } catch (x) { return; }
  if ((d.op === 'ArrowLeft' || d.op === 'ArrowRight') && typeof window.submitOnKey === 'function') window.submitOnKey(d.op);
  else if (d.op === 'submit' && typeof window.submitForm === 'function') window.submitForm();
  // Aller à un système : comme si le joueur tapait galaxie / système puis « Afficher » (chargement du jeu, sans recharger la page)
  else if (d.op === 'goto' && +d.g > 0 && +d.s > 0) {
    const gIn = document.getElementById('galaxy_input'), sIn = document.getElementById('system_input');
    if (!gIn || !sIn || typeof window.submitForm !== 'function') { location.href = location.origin + '/game/index.php?page=ingame&component=galaxy&galaxy=' + (+d.g) + '&system=' + (+d.s); return; }
    gIn.value = String(+d.g); sIn.value = String(+d.s);
    window.submitForm();
  }
});
// @strict-end

// @strict-remove
// Surveillance des missions d'anomalie (option du joueur) : la liste des missions n'est pas dans la page Orion brute,
// le jeu la charge par sa requête fetchMissions (comme au clic sur l'onglet Missions). Elle est faite ici, dans la page,
// avec le jeton du jeu, et le nouveau jeton rendu par le jeu remplace l'ancien : la page reste utilisable.
document.addEventListener('radar:orion:fetch', async (e) => {
  let id = ''; try { id = JSON.parse(e.detail).id; } catch (x) { /* */ }
  const done = (o) => document.dispatchEvent(new CustomEvent('radar:orion:data', { detail: JSON.stringify(Object.assign({ id }, o)) }));
  try {
    // Jeton du jeu : celui de la page ; à défaut, celui d'une page Orion chargée pour l'occasion
    let tok = typeof window.token === 'string' ? window.token : '';
    if (!tok) {
      const pg = await (await fetch(location.origin + '/game/index.php?page=ingame&component=orion', { credentials: 'include' })).text();
      tok = (/var\s+token\s*=\s*"([a-f0-9]+)"/.exec(pg) || [])[1] || '';
      if (!tok) { done({ ok: false, error: 'jeton du jeu introuvable (session expirée ?)' }); return; }
    }
    const r = await fetch(location.origin + '/game/index.php?page=ingame&component=orion&ajax=1&action=fetchMissions', {
      method: 'POST', credentials: 'include',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'X-Requested-With': 'XMLHttpRequest' },
      body: new URLSearchParams({ tab: 'missions', token: tok }).toString()
    });
    const txt = await r.text();
    let j = null; try { j = JSON.parse(txt); } catch (x) { done({ ok: false, error: 'réponse illisible (HTTP ' + r.status + ', ' + txt.length + ' car.)' }); return; }
    if (j && typeof j.newAjaxToken === 'string' && j.newAjaxToken) window.token = j.newAjaxToken;
    const html = j && j.content && typeof j.content.orion === 'string' ? j.content.orion : '';
    done({ ok: !!html, html, error: html ? '' : 'réponse sans missions' });
  } catch (x) { done({ ok: false, error: String(x && x.message || x) }); }
});
// @strict-end

// @strict-remove
// Contenu d'un système de la galaxie, demandé au jeu comme quand on l'affiche (surveillance des anomalies libres, version complète)
document.addEventListener('radar:gx:fetch', async (e) => {
  let q = {}; try { q = JSON.parse(e.detail); } catch (x) { /* */ }
  const done = (o) => document.dispatchEvent(new CustomEvent('radar:gx:data', { detail: JSON.stringify(Object.assign({ id: q.id }, o)) }));
  try {
    // Jeton du jeu : celui de la page ; à défaut, celui d'une page de la galaxie chargée pour l'occasion
    let tok = typeof window.token === 'string' ? window.token : '';
    if (!tok) {
      const pg = await (await fetch(location.origin + '/game/index.php?page=ingame&component=galaxy', { credentials: 'include' })).text();
      tok = (/var\s+token\s*=\s*["']([a-f0-9]+)["']/.exec(pg) || [])[1] || '';
    }
    // Forme de la requête apprise quand le jeu a lui-même chargé un système (sinon, forme par défaut)
    let tpl = null; try { tpl = JSON.parse(localStorage.getItem('radarGxTpl') || 'null'); } catch (x) { /* */ }
    const ask = async (t) => {
      let url = tpl && tpl.url ? tpl.url : '/game/index.php?page=ingame&component=galaxy&action=fetchGalaxyContent&ajax=1&asJson=1';
      const body = new URLSearchParams(tpl && tpl.body ? tpl.body : '');
      const setP = (k, v) => { if (new RegExp('[?&]' + k + '=').test(url)) url = url.replace(new RegExp('([?&]' + k + '=)[^&]*'), '$1' + v); else body.set(k, v); };
      setP('galaxy', String(q.g)); setP('system', String(q.s));
      if (t && (body.has('token') || !tpl)) body.set('token', t);
      const r = await fetch(location.origin + url, {
        method: 'POST', credentials: 'include', __radarOwn: true,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'X-Requested-With': 'XMLHttpRequest' }, body: body.toString()
      });
      const txt = await r.text();
      let jj = null; try { jj = JSON.parse(txt); } catch (x) { return { bad: 'réponse illisible (HTTP ' + r.status + ', ' + txt.slice(0, 60).replace(/\s+/g, ' ') + ')' }; }
      if (jj && typeof jj.newAjaxToken === 'string' && jj.newAjaxToken) window.token = jj.newAjaxToken;
      return { j: jj };
    };
    let a1 = await ask(tok);
    if (a1.bad) { done({ ok: false, error: a1.bad }); return; }
    // Jeton refusé : le jeu en renvoie un neuf, on réessaie une fois avec lui
    if (a1.j && a1.j.newAjaxToken && a1.j.newAjaxToken !== tok && !JSON.stringify(a1.j).includes('"position"')) {
      const a2 = await ask(a1.j.newAjaxToken);
      if (!a2.bad) a1 = a2;
    }
    const j = a1.j;
    // Lignes du système : un tableau d'objets avec une position (galaxyContent), où qu'il soit dans la réponse
    // Lignes du système : tableau OU objet indexé dont les éléments ont une position (ou des planètes), où qu'il soit
    const isRow = (x) => x && typeof x === 'object' && ('position' in x || 'planets' in x || 'planet' in x);
    const find = (o, d) => {
      if (!o || typeof o !== 'object' || d > 6) return null;
      const vals = Array.isArray(o) ? o : Object.values(o);
      if (vals.length >= 3 && vals.filter(isRow).length >= Math.min(3, vals.length)) return vals.filter(isRow);
      for (const v of vals) { const f = find(v, d + 1); if (f) return f; }
      return null;
    };
    const rows = find(j, 0);
    if (!rows) {
      // Pour le diagnostic : forme de la réponse (clés, sans valeurs)
      const shape = (o, d) => !o || typeof o !== 'object' || d > 2 ? typeof o : Array.isArray(o) ? '[' + o.length + ':' + shape(o[0], d + 1) + ']' : '{' + Object.keys(o).slice(0, 8).map((k) => k + ':' + shape(o[k], d + 1)).join(',') + '}';
      const st = j && typeof j.status === 'string' ? ' · statut « ' + j.status.slice(0, 40) + ' »' + (j.message || j.errorMsg ? ' ' + String(j.message || j.errorMsg).slice(0, 80) : '') : '';
      let seenTxt = ''; try { const sn = JSON.parse(localStorage.getItem('radarGxSeen') || '[]'); seenTxt = sn.length ? ' · requêtes galaxie vues : ' + sn.join(' | ') : ' · aucune requête galaxie vue'; } catch (x) { /* */ }
      done({ ok: false, error: (tpl ? '' : 'ouvre une fois la galaxie pour que Radar apprenne la requête du jeu · ') + 'système introuvable dans la réponse' + st + ' · forme ' + shape(j, 0).slice(0, 120) + (tpl ? ' · requête apprise : ' + tpl.url.slice(0, 120) : seenTxt) });
      return;
    }
    const out = [];
    const actOf = (x) => {
      if (!x || typeof x !== 'object') return null;
      const a = x.activity != null ? x.activity : x.activityInfo != null ? x.activityInfo : null;
      if (a == null) return null;
      if (typeof a !== 'object') { const v = +a; return v > 0 ? (v <= 15 ? 0 : v) : -1; }
      const show = a.showActivity != null ? a.showActivity : a.show != null ? a.show : a.type;
      const idle = +(a.idleTime != null ? a.idleTime : a.minutes != null ? a.minutes : a.time) || 0;
      if (!show || show === 'false' || +show === 0) return -1;
      if (+show === 15 || /15|star|\*/.test(String(show)) && !idle) return 0;
      return idle > 0 ? idle : 0;
    };
    let sample = '';
    // Ressources d'un champ de débris, quelle que soit la forme (metal: 12 ou metal: { amount: 12 }, ou resources: {...})
    const resOf = (d) => {
      const o = { m: 0, c: 0, d: 0 };
      const v = (x) => x == null ? 0 : typeof x === 'object' ? +(x.amount != null ? x.amount : x.value != null ? x.value : 0) || 0 : +x || 0;
      const walk = (x, depth) => {
        if (!x || typeof x !== 'object' || depth > 3) return;
        for (const k in x) {
          if (/^metal$/i.test(k)) o.m = Math.max(o.m, v(x[k])); else if (/^crystal$/i.test(k)) o.c = Math.max(o.c, v(x[k])); else if (/^deuterium$/i.test(k)) o.d = Math.max(o.d, v(x[k]));
          else if (typeof x[k] === 'object') walk(x[k], depth + 1);
        }
      };
      walk(d, 0);
      return o;
    };
    const debris = [];
    rows.forEach((row) => {
      const p = +(row.position ?? (row.planet && row.planet.position) ?? (Array.isArray(row.planets) && row.planets[0] && row.planets[0].position));
      const list = Array.isArray(row.planets) ? row.planets : row.planets && typeof row.planets === 'object' ? Object.values(row.planets) : [];
      const df = list.find((x) => x && +x.planetType === 2) || row.debris || row.debrisField || null;
      if (df && p >= 1 && p <= 16) { const r0 = resOf(df); if (r0.m + r0.c + r0.d > 0) debris.push(Object.assign({ p }, r0)); }
      if (!(p >= 1 && p <= 15)) return;
      const pl = list.find((x) => x && +x.planetType === 1);
      const mo = list.find((x) => x && +x.planetType === 3);
      const destroyed = !!(pl && (pl.isDestroyed || /destroy|détrui|zerstör|destrui/i.test(String(pl.planetName || ''))));
      const player = row.player || {};
      out.push({ p, planet: !!pl && !destroyed && !!+(player.playerId || pl.playerId || 0), planetId: pl ? +pl.planetId || 0 : 0, playerId: +(player.playerId || (pl && pl.playerId) || 0) || 0,
        playerName: String(player.playerName || '').slice(0, 40), name: pl ? String(pl.planetName || '').slice(0, 40) : '', moonId: mo && !mo.isDestroyed ? +mo.planetId || null : null,
        act: actOf(pl), moonAct: mo && !mo.isDestroyed ? actOf(mo) : null,
        moonSize: mo && !mo.isDestroyed ? +(mo.size || mo.diameter || mo.planetSize || 0) || 0 : 0 });
      if (!sample && pl) sample = Object.keys(pl).slice(0, 14).join(',');
    });
    // Champ d'expédition (position 16) parfois hors des lignes : cherché à la racine de la réponse
    if (!debris.some((x) => x.p === 16)) {
      const exp = (function findExp(o, d) { if (!o || typeof o !== 'object' || d > 4) return null; for (const k in o) { if (/expedition|position16|debris16/i.test(k) && o[k] && typeof o[k] === 'object') return o[k]; const f = findExp(o[k], d + 1); if (f) return f; } return null; })(j, 0);
      if (exp) { const r0 = resOf(exp); if (r0.m + r0.c + r0.d > 0) debris.push(Object.assign({ p: 16 }, r0)); }
    }
    done({ ok: true, positions: out, debris, sample });
  } catch (x) { done({ ok: false, error: String(x && x.message || x) }); }
});
// @strict-end

// Le nombre de sondes du jeu, pour l'afficher dans les infobulles Radar
document.addEventListener('radar:spy:count', () => {
  const v = +window.spionageAmount;
  document.dispatchEvent(new CustomEvent('radar:spy:count:done', { detail: JSON.stringify({ count: Number.isInteger(v) && v > 0 ? v : 0 }) }));
});

// @strict-remove
/*
 * Page d'envoi de flotte, façon AntiGame : le panneau Radar agit directement sur le formulaire du jeu
 * (fleetDispatcher) — cible, mission, vitesse, chargement — par les fonctions du jeu, comme les clics du joueur,
 * et affiche ce que le jeu en a retenu. Rien n'est envoyé : « Envoyer la flotte » reste le clic du joueur.
 * À l'envoi, la mission utilisée est notée pour être proposée la fois suivante vers ce genre de cible.
 */
(function () {
  'use strict';
  if (window.__radarFleetBridge || !/[?&]component=fleetdispatch/i.test(location.search)) return;
  const FD = window.FleetDispatcher;
  if (typeof FD !== 'function') return;
  window.__radarFleetBridge = true;
  const fd = () => window.fleetDispatcher;
  const $ = window.jQuery;
  const tell = (name, o) => document.dispatchEvent(new CustomEvent(name, { detail: JSON.stringify(o) }));
  const MISSIONS = [15, 7, 8, 3, 4, 6, 5, 1, 2, 9, 14, 16];
  let prefs = { last: {} }, ajaxDone = false, autoDone = '';
  let want = null;                 // chargement demandé par le joueur à l'étape 1 (le jeu le remet à 0 au passage à l'étape 2)

  function state() {
    const d = fd(); if (!d) return null;
    const avail = {};
    MISSIONS.forEach((m) => { try { avail[m] = !!d.isMissionAvailable(m); } catch (e) { avail[m] = false; } });
    const num = (f) => { try { const v = f(); return isFinite(v) ? v : 0; } catch (e) { return 0; } };
    return {
      page: d.currentPage, mission: d.mission || 0, speed: +d.speedPercent || 10, avail, ajax: ajaxDone,
      target: Object.assign({}, d.targetPlanet), cargo: { metal: d.cargoMetal || 0, crystal: d.cargoCrystal || 0, deuterium: d.cargoDeuterium || 0 },
      cap: num(() => d.getCargoCapacity()), free: num(() => d.getFreeCargoSpace()), fuel: num(() => d.getConsumption()), dur: num(() => d.getDuration()),
      ships: num(() => d.getTotalNumberOfShipsSelected()),
      self: !!(d.currentPlanet && d.targetPlanet && +d.currentPlanet.galaxy === +d.targetPlanet.galaxy && +d.currentPlanet.system === +d.targetPlanet.system && +d.currentPlanet.position === +d.targetPlanet.position && +d.currentPlanet.type === +d.targetPlanet.type), cargoOk: (() => { try { return !!d.isCargoAllowed(); } catch (e) { return false; } })()
    };
  }
  let tmr = null;
  const push = () => { clearTimeout(tmr); tmr = setTimeout(() => { const st = state(); if (st) tell('radar:fd:state', st); }, 40); };

  // Mission proposée : la dernière utilisée vers ce genre de cible, si le joueur n'en a pas choisi et si elle est possible
  function catOf(t, d) {
    if (+t.position === 16) return 'expe';
    if (+t.type === 2) return 'debris';
    const own = (d.planets || []).some((x) => +x.galaxy === +t.galaxy && +x.system === +t.system && +x.position === +t.position && +x.type === +t.type);
    return own ? (+t.type === 3 ? 'ownMoon' : 'own') : 'other';
  }
  window.__radarFleetDebug = () => ({ prefs, ajaxDone, autoDone, want });
  // Mission choisie d'office quand le joueur n'en a pas choisi, avec les règles d'AntiGame (F51-F54, X26-X27),
  // puis la dernière mission utilisée vers ce genre de cible. Seulement si le jeu dit la mission possible.
  const COMBAT = [204, 205, 206, 207, 211, 213, 214, 215, 218];
  let userPicked = /[?&]mission=[1-9]/.test(location.search);
  // Type de cible (planète / lune / débris) choisi par le joueur, ou déjà basculé une fois par Radar : on n'y touche plus
  let typeLocked = /[?&]type=[1-3]/.test(location.search);
  const forcedOnce = new Set();
  function proposal(d) {
    const t = d.targetPlanet || {}, ships = d.shipsToSend || [];
    const total = ships.reduce((a, x) => a + (+x.number || 0), 0);
    const only = (id) => total > 0 && ships.every((x) => +x.id === id);
    const cat = catOf(t, d), own = cat === 'own' || cat === 'ownMoon';
    if (+t.position === 16) return { m: 15 };
    if (only(210)) return { m: own ? 4 : total === 1 ? 1 : 6 };
    // Que des recycleurs : vers ses propres planètes ou lunes, c'est un transfert (stationner / transporter), jamais le champ de débris.
    // Vers une autre cible, le champ de débris est proposé une seule fois (le joueur peut revenir à planète ou lune).
    if (only(209)) return own ? { m: prefs.last[cat] || 4 } : +t.type === 2 ? { m: 8 } : { m: 8, type: typeLocked ? 0 : 2 };
    if (+t.type === 2) return { m: 8 };
    if (own) return { m: prefs.last[cat] || 4 };
    const combat = ships.some((x) => COMBAT.includes(+x.id) && +x.number > 0);
    return { m: prefs.last.other || (combat ? 1 : 3) };
  }
  function autoMission() {
    const d = fd(); if (!d || !ajaxDone || userPicked || !d.hasShipsSelected || !d.hasShipsSelected()) return;
    const t = d.targetPlanet || {}, key = [t.galaxy, t.system, t.position, t.type, JSON.stringify(d.shipsToSend)].join(':');
    if (autoDone === key) return;
    autoDone = key;
    const p = proposal(d);
    const coordKey = [t.galaxy, t.system, t.position].join(':');
    if (p.type && +t.type !== p.type && !forcedOnce.has(coordKey)) {           // que des recycleurs vers une autre cible : champ de débris, une seule fois (le jeu revérifie)
      forcedOnce.add(coordKey);
      d.targetPlanet.type = p.type; d.refreshTarget && d.refreshTarget(); ajaxDone = false; autoDone = '';
      d.updateTarget(false); if (!d.loading) d.fetchTargetPlayerData();
      return;
    }
    if (p.m && d.isMissionAvailable(p.m) && d.mission !== p.m) d.selectMission(p.m);
  }
  const wrap = (name, after) => {
    const orig = FD.prototype[name]; if (typeof orig !== 'function') return;
    FD.prototype[name] = function () { const r = orig.apply(this, arguments); try { after.call(this, arguments); } catch (e) { /* le jeu passe avant */ } return r; };
  };
  /** Remet le chargement demandé si le jeu l'a remis à 0 (passage à l'étape 2, nouvelle vérification de cible). */
  function keepCargo() {
    const d = fd(); if (!d || !want || !d.isCargoAllowed()) return;
    const now = (d.cargoMetal || 0) + (d.cargoCrystal || 0) + (d.cargoDeuterium || 0);
    if (now) return;
    if (want.all) { d.selectMaxAll(); d.refresh(); return; }
    [['metal', 'updateMetal'], ['crystal', 'updateCrystal'], ['deuterium', 'updateDeuterium']].forEach(([k, fn]) => { if (want[k]) { $('#' + k).val(want[k]); d[fn](); } });
    d.refresh();
  }
  // Vaisseaux changés à l'étape 1 : le jeu ne recalcule les missions possibles qu'au changement de cible ou à l'étape 2.
  // On lui demande la même vérification que quand le joueur tape des coordonnées (une seule, après la dernière saisie).
  let shipTmr = null, lastShips = '';
  function recheck() {
    const d = fd(); if (!d || d.currentPage !== 'fleet1' || !d.hasShipsSelected()) return;
    const sig = JSON.stringify(d.shipsToSend) + JSON.stringify(d.targetPlanet);
    if (sig === lastShips) return;
    lastShips = sig; ajaxDone = false;
    d.updateTarget(false);                 // le jeu ne vérifie la cible qu'à l'étape 2 : on lance sa vérification ici
    if (!d.loading) d.fetchTargetPlayerData();
  }
  ['selectShip', 'selectShips', 'resetShips', 'selectMaxShips', 'selectAllShips', 'selectStandardFleet', 'selectExpeditionFleet'].forEach((n) => wrap(n, () => { clearTimeout(shipTmr); shipTmr = setTimeout(recheck, 700); }));
  wrap('refreshDataAfterAjax', function () { ajaxDone = true; setTimeout(() => { autoMission(); keepCargo(); push(); }, 0); });
  wrap('refresh', push);
  // Nouvelle vérification de la cible : on attend sa réponse avant de proposer une mission
  wrap('fetchTargetPlayerData', function () { ajaxDone = false; });
  // Clic du joueur sur une icône de mission du jeu : son choix l'emporte
  document.addEventListener('click', (e) => {
    if (!e.isTrusted || !e.target || !e.target.closest) return;
    if (e.target.closest('#missions li a')) userPicked = true;
    if (e.target.closest('#pbutton, #mbutton, #dbutton, #abutton, .planet_type, [data-type]')) typeLocked = true;
  }, true);
  wrap('switchToPage', function (a) { if (a[0] === 'fleet2') setTimeout(() => { autoMission(); keepCargo(); push(); }, 0); else push(); });
  const sub = FD.prototype.submitFleet2;
  FD.prototype.submitFleet2 = function () {
    try { const t = this.targetPlanet || {}; if (this.mission) tell('radar:fd:sent', { mission: this.mission, cat: catOf(t, this), g: +t.galaxy, s: +t.system, p: +t.position, type: +t.type, name: t.name || '' }); } catch (e) { /* */ }
    return sub.apply(this, arguments);
  };

  // Commandes du panneau Radar (clics du joueur)
  document.addEventListener('radar:fd:cmd', (e) => {
    let c = {}; try { c = JSON.parse(e.detail); } catch (x) { return; }
    if (c.op === 'prefs') { prefs = Object.assign({ last: {} }, c.prefs || {}); setTimeout(() => { autoMission(); push(); }, 0); return; }
    const d = fd(); if (!d) return;
    const int = (x, lo, hi) => { x = Math.floor(+x); return isFinite(x) ? Math.min(hi, Math.max(lo, x)) : lo; };
    try {
      if (c.op === 'target') {
        $('#galaxy').val(int(c.g, 1, 99)); $('#system').val(int(c.s, 1, 999)); $('#position').val(int(c.p, 1, 17));
        if ([1, 2, 3].includes(+c.type)) d.targetPlanet.type = +c.type;
        autoDone = ''; ajaxDone = false;
        d.updateTarget(); d.refresh();
        clearTimeout(shipTmr); shipTmr = setTimeout(recheck, 600);
      }
      if (c.op === 'mission') {
        const m = +c.m;
        userPicked = true;
        if (m === d.mission) { d.mission = 0; d.refresh(); }
        else if (d.isMissionAvailable(m)) d.selectMission(m);
      }
      if (c.op === 'speed') {
        const v = int(c.v, 1, 10), bar = $ && $('#speedPercentage').data('percentageBarInstance');
        if (bar) bar.setValue(v); else { d.setFleetPercent(v); d.refresh(); }
      }
      if (c.op === 'cargo') {
        const fn = { metal: 'updateMetal', crystal: 'updateCrystal', deuterium: 'updateDeuterium' }[c.k];
        if (fn) { const v = Math.max(0, Math.floor(+c.v || 0)); want = Object.assign({}, want && !want.all ? want : {}, { [c.k]: v }); $('#' + c.k).val(v); d[fn](); d.refresh(); }
      }
      if (c.op === 'max') want = c.k === 'all' ? { all: true } : Object.assign({}, want && !want.all ? want : {}, { [c.k]: 1e15 });
      if (c.op === 'max') { const fn = { metal: 'selectMaxMetal', crystal: 'selectMaxCrystal', deuterium: 'selectMaxDeuterium', all: 'selectMaxAll' }[c.k]; if (fn && d[fn]) { d[fn](); d.refresh(); } }
      if (c.op === 'zero') { want = null; d.resetCargo(); d.refresh(); }
      if (c.op === 'ships') { for (const id in c.ships) d.selectShip(+id, int(c.ships[id], 0, 1e9)); d.refresh(); if (d.refreshFleet1) d.refreshFleet1(); }
    } catch (x) { /* le jeu passe avant */ }
    push();
  });
  tell('radar:fd:ready', {});
  push();
})();
// @strict-end
