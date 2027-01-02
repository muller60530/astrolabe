/*
 * Fonctions inspirées des modules tolérés (OGLight, OGame Infinity, AGR, OG-E), en lecture seule :
 *  - Galaxie : les planètes du tableau d'espionnage sont signalées (butin, âge, attaquée) et l'activité vue est notée.
 *  - Empire : ressources de chaque planète, relevées quand tu ouvres une page du jeu sur cette planète.
 *  - Retours de flotte : rappel à l'arrivée de tes flottes, à partir de la liste des événements affichée.
 * Rien n'est demandé au jeu, rien n'est cliqué, rien n'est envoyé à Radar Galactique.
 */
(function () {
  'use strict';
  if (window.__radarFeatures || !window.RadarCalc) return;
  window.__radarFeatures = true;
  const api = globalThis.browser || chrome;
  const host = location.host;
  const page = new URLSearchParams(location.search);
  const component = page.get('component') || page.get('page') || '';
  const meta = (n) => { const el = document.querySelector('meta[name="' + n + '"]'); return el ? el.getAttribute('content') : null; };
  const num = (s) => parseInt(String(s || '').replace(/[^\d-]/g, ''), 10) || 0;
  const short = (n) => (window.RadarReport ? window.RadarReport.short(n, 'fr') : String(n));
  const send = (type, payload) => { try { api.runtime.sendMessage({ type, payload }, () => void api.runtime.lastError); } catch (e) {} };

  // ------------------------------------------------------------ Empire : planètes et ressources
  function readEmpire() {
    const planets = [...document.querySelectorAll('#planetList .smallplanet')].map((el) => {
      const coords = ((el.querySelector('.planet-koords') || {}).textContent || '').replace(/[[\]\s]/g, '');
      return { id: (el.id || '').replace(/\D/g, ''), name: ((el.querySelector('.planet-name') || {}).textContent || '').trim(), coords, moon: !!el.querySelector('.moonlink') };
    }).filter((p) => /^\d+:\d+:\d+$/.test(p.coords));
    if (!planets.length) return;
    // Pour la carte du site (réglage « planetsSync », coupé par défaut) : identifiants du jeu, noms, lunes
    const mine = [...document.querySelectorAll('#planetList .smallplanet')].map((el) => {
      const c = ((el.querySelector('.planet-koords') || {}).textContent || '').replace(/[[\]\s]/g, '').split(':').map(Number);
      const ml = el.querySelector('.moonlink');
      const moonId = ml ? (/[?&]cp=(\d+)/.exec(ml.getAttribute('data-link') || ml.getAttribute('href') || '') || [])[1] : null;
      const moonName = ml ? ((/<b>([^<[]+)/.exec(ml.getAttribute('data-tooltip-title') || '') || [])[1] || (ml.querySelector('img') || {}).alt || '').trim() : null;
      return { id: (el.id || '').replace(/\D/g, ''), name: ((el.querySelector('.planet-name') || {}).textContent || '').trim(), g: c[0], s: c[1], p: c[2], moonId: moonId || null, moonName };
    }).filter((x) => x.id && x.g && x.s && x.p);
    if (mine.length) send('myPlanets', { host, pid: meta('ogame-player-id'), planets: mine });
    const res = (k) => { const el = document.getElementById('resources_' + k); return el ? num(el.getAttribute('data-raw') || el.textContent) : null; };
    const current = { coords: meta('ogame-planet-coordinates'), type: meta('ogame-planet-type') || 'planet', metal: res('metal'), crystal: res('crystal'), deuterium: res('deuterium'), energy: res('energy'), at: Date.now() };
    api.storage.local.get('empire', (s) => {
      const all = (s && s.empire) || {};
      const e = all[host] || { planets: [], seen: {} };
      e.planets = planets;
      e.player = meta('ogame-player-name');
      if (current.coords && current.metal != null) e.seen[current.coords + (current.type === 'moon' ? 'L' : '')] = current;
      all[host] = e;
      api.storage.local.set({ empire: all });
    });
  }

  // Réglages fins (tiroir Radar) : une clé par élément, activé sauf si false
  let UI = {};
  api.storage.local.get('inPageUI', (st) => { UI = (st && st.inPageUI) || {}; });
  api.storage.onChanged.addListener((ch) => { if (ch.inPageUI) { UI = ch.inPageUI.newValue || {}; lastGx = { key: '', sig: '' }; if (document.querySelector('#galaxy_input')) decorateGalaxy(); } });
  const on = (k) => UI[k] !== false;

  // ------------------------------------------------------------ Galaxie : cibles signalées, activité notée
  const CHIP_CSS = `
    :host { all: initial; display: inline-flex; align-items: center; gap: 4px; margin-left: 5px; vertical-align: middle; }
    .who { all: unset; box-sizing: border-box; width: 16px; height: 16px; border-radius: 50%; cursor: pointer; border: 1.5px solid #4ea3ff;
      background: radial-gradient(circle, #6cb4ff 0 2.5px, transparent 3px), #0b121a; opacity: .9; transition: box-shadow .15s, transform .15s; }
    .who:hover { opacity: 1; box-shadow: 0 0 0 3px rgba(78,163,255,.3); transform: scale(1.08); }
    .chip { all: unset; box-sizing: border-box; display: inline-flex; align-items: center; padding: 0 7px; height: 18px; border-radius: 6px; font: 700 10px/1 Inter, "Segoe UI", system-ui, Arial, sans-serif;
      white-space: nowrap; background: rgba(255,179,71,.12); border: 1px solid rgba(255,179,71,.45); color: #ffc56b; cursor: default; transition: filter .15s; }
    .chip[href] { cursor: pointer; } .chip[href]:hover { filter: brightness(1.25); }
    .chip.clean { border-color: rgba(70,212,131,.5); color: #7fe0a3; background: rgba(70,212,131,.12); }
    .chip.risky { border-color: rgba(224,82,74,.55); color: #f08a82; background: rgba(224,82,74,.12); }
    .chip.done { border-color: #36495e; color: #8ea2b6; background: transparent; text-decoration: line-through; }
    .chip[hidden] { display: none; }`;
  let galaxyTimer = null;
  let lastGx = { key: '', sig: '' };
  function decorateGalaxy() {
    const gIn = document.querySelector('#galaxy_input, input[name="galaxy"]'), sIn = document.querySelector('#system_input, input[name="system"]');
    const g = gIn && +gIn.value, s = sIn && +sIn.value;
    if (!g || !s) return;
    // Les champs changent avant les lignes : tant que les lignes sont celles du système précédent, on attend
    const sig = [...document.querySelectorAll('.galaxyRow, #galaxytable tr.row, #galaxyContent .row')].map((r) => (r.textContent || '').replace(/\s+/g, ' ').trim()).join('|');
    const key = g + ':' + s;
    if (key !== lastGx.key && sig === lastGx.sig && lastGx.key) return;
    lastGx = { key, sig };
    api.storage.local.get(['spyTable', 'activityLog'], (st) => {
      const spies = ((st && st.spyTable) || {})[host] || [];
      const byCoords = {};
      spies.forEach((r) => { if (!byCoords[r.coords] || (byCoords[r.coords].at || 0) < (r.at || 0)) byCoords[r.coords] = r; });
      const act = (st && st.activityLog) || {};
      const log = act[host] || {};
      let changed = false;
      document.querySelectorAll('.galaxyRow, #galaxytable tr.row, #galaxyContent .row').forEach((row) => {
        const posEl = row.querySelector('.cellPosition, .position');
        const pos = posEl ? num(posEl.textContent) : 0;
        if (!pos) return;
        const coords = g + ':' + s + ':' + pos;
        // Activité affichée par le jeu (« * » ou minutes) : notée localement, pour l'historique de la cible.
        const a = row.querySelector('.activity');
        if (a) {
          const minutes = /minute15|activity15/.test(a.className) || (a.textContent || '').trim() === '' ? 0 : num(a.textContent);
          const l = log[coords] = log[coords] || [];
          const last = l[l.length - 1];
          if (!last || Date.now() - last.t > 10 * 60000) { l.push({ t: Date.now(), m: minutes }); if (l.length > 50) l.shift(); changed = true; }
        }
        // Pastille et bouton de fiche dans un Shadow DOM : le style du jeu ne peut pas les modifier.
        const nameCell = row.querySelector('.cellPlayerName, .playername');
        if (!nameCell || !nameCell.textContent.trim()) return;
        let hostEl = nameCell.querySelector('.radar-gx-host');
        if (!hostEl) {
          hostEl = document.createElement('span');
          hostEl.className = 'radar-gx-host';
          const sr = hostEl.attachShadow({ mode: 'open' });
          sr.innerHTML = '<style>' + CHIP_CSS + '</style><button class="who" type="button" title="Fiche Radar : planètes, activité, espionnages"></button><a class="chip" hidden></a>';
          sr.querySelector('.who').addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (window.RadarPlayerCard) window.RadarPlayerCard(hostEl.dataset.coords); });
          nameCell.appendChild(hostEl);
        }
        hostEl.dataset.coords = coords;
        hostEl.shadowRoot.querySelector('.who').hidden = !on('gx.who');
        hostEl.style.display = !on('gx.who') && !on('gx.chip') ? 'none' : '';
        const chip = hostEl.shadowRoot.querySelector('.chip');
        if (!on('gx.chip')) { chip.hidden = true; return; }
        const r = byCoords[coords];
        if (!r) { chip.hidden = true; return; }
        const loot = RadarCalc.plunder({ metal: r.metal || 0, crystal: r.crystal || 0, deuterium: r.deuterium || 0 }, Infinity, (r.lootPct || 50) / 100).available;
        const clean = r.fleet === 0 && r.defense === 0;
        const ageMin = Math.round((Date.now() - (r.at || 0)) / 60000);
        chip.hidden = false;
        chip.className = 'chip ' + (r.attacked ? 'done' : clean ? 'clean' : 'risky');
        chip.textContent = short(loot);
        chip.title = 'Radar : butin ' + short(loot) + ' (rapport de ' + (ageMin < 60 ? ageMin + ' min' : ageMin < 1440 ? Math.floor(ageMin / 60) + ' h' : Math.floor(ageMin / 1440) + ' j') + ')'
          + (clean ? ' · sans flotte ni défense' : '') + (r.attacked ? ' · déjà attaquée' : '') + (window.RadarRaid && !r.attacked ? ' · clic : ' + window.RadarRaid.label(r).replace('🚀 ', '') + ' (page d\'envoi préremplie)' : '');
        if (window.RadarRaid && !r.attacked) { chip.href = window.RadarRaid.url(r) || '#'; chip.target = '_top'; } else chip.removeAttribute('href');
      });
      if (changed) { act[host] = log; api.storage.local.set({ activityLog: act }); }
    });
    try { debrisCells(g, s); ranks(); observeSystem(g, s); } catch (e) { /* jamais gêner la galaxie */ }
    recordSystem(g, s);
    try { recordAnomalies(g, s); } catch (e) { /* jamais gêner la galaxie */ }
    try { markNoSpy(); } catch (e) { /* */ }
  }

  // ------------------------------------------------------------ Champs de débris (AntiGame G45 : G46 image / G47 nombre / G48 nombre court)
  // Le jeu met le contenu du champ dans l'infobulle cachée de la case (.debris-content : métal, cristal, deutérium).
  // Nombre : métal / cristal / deutérium à la place de l'icône, comme AntiGame. Surligné au-delà du seuil réglé.
  // @strict-remove
  // Clic (réglage gx.recycleDirect) : recycleurs envoyés par la fonction d'envoi du jeu, au nombre qu'il indique.
  // @strict-end
  const fullN = (n) => Math.round(n).toLocaleString('fr-FR');
  const shortN = (n) => n >= 1e9 ? (n / 1e9).toFixed(n >= 1e10 ? 0 : 1).replace('.', ',') + ' G' : n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace('.', ',') + ' M' : n >= 1e3 ? Math.round(n / 1e3) + ' k' : String(n);
  // Fret réel d'un recycleur, déduit du nombre de recycleurs que le jeu affiche pour un champ :
  // besoin = arrondi supérieur (champ / fret) ⇒ champ / besoin ≤ fret < champ / (besoin − 1). Les bornes se resserrent à chaque champ vu.
  let recCapT = null, recLo = 0, recHi = Infinity;
  function recCapSeen(lo, hi) {
    recLo = Math.max(recLo, lo); recHi = Math.min(recHi, hi);
    clearTimeout(recCapT);
    recCapT = setTimeout(() => {
      api.storage.local.get('recyclerCap', (st) => {
        const all = (st && st.recyclerCap) || {};
        // v2 : valeurs apprises avant l'exclusion des débris d'expédition (éclaireurs) ignorées
        const o = (all[host] && all[host].v === 2) ? all[host] : {};
        let L = Math.max(o.lo || 0, recLo), H = Math.min(o.hi || Infinity, recHi);
        if (L > H || Date.now() - (o.at || 0) > 7 * 864e5) { L = recLo; H = recHi; }   // technologie ou classe changée : on repart de ce champ
        recLo = 0; recHi = Infinity;
        if (L === o.lo && H === o.hi) return;
        all[host] = { lo: L, hi: H === Infinity ? null : H, at: Date.now(), v: 2 };
        api.storage.local.set({ recyclerCap: all });
      });
    }, 1500);
  }
  // Champs vus en galaxie avec le nombre de recycleurs donné par le jeu : repris tel quel par le rapport de combat du même champ
  let dsT = null; const dsBuf = {};
  function debrisSeen(coords, total, rec) {
    dsBuf[coords] = { t: total, r: rec, at: Date.now() };
    clearTimeout(dsT);
    dsT = setTimeout(() => {
      api.storage.local.get('debrisSeen', (st) => {
        const all = (st && st.debrisSeen) || {}, o = Object.assign(all[host] || {}, dsBuf);
        Object.keys(dsBuf).forEach((k) => delete dsBuf[k]);
        const keys = Object.keys(o).sort((a, b) => o[b].at - o[a].at).slice(0, 400), out = {};
        keys.forEach((k) => { if (Date.now() - o[k].at < 2 * 864e5) out[k] = o[k]; });
        all[host] = out; api.storage.local.set({ debrisSeen: all });
      });
    }, 1500);
  }
  // @strict-remove
  // Surveillance d'un champ de débris (version complète) : ◎ dans la case, clic = ajouter / retirer de la liste « dfWatch »
  let dfList = {};
  api.storage.local.get('dfWatch', (st) => { dfList = ((st && st.dfWatch) || {})[host] || {}; });
  api.storage.onChanged.addListener((ch) => { if (ch.dfWatch) { dfList = (ch.dfWatch.newValue || {})[host] || {}; document.querySelectorAll('.radar-dfw').forEach((b) => { b.classList.toggle('on', !!dfList[b.dataset.c]); b.textContent = dfList[b.dataset.c] ? '◉' : '◎'; }); } });
  function dfWatchBtn(cell, g, s, pos, vals) {
    if (!g || !s || !pos) return;
    const c = g + ':' + s + ':' + pos;
    let b = cell.querySelector('.radar-dfw');
    if (!b) {
      b = document.createElement('span'); b.className = 'radar-dfw'; b.dataset.c = c;
      b.addEventListener('click', (e) => {
        e.preventDefault(); e.stopPropagation();
        api.storage.local.get('dfWatch', (st) => {
          const all = (st && st.dfWatch) || {}, mine = all[host] = all[host] || {};
          if (mine[c]) delete mine[c];
          else { const v = b._vals || [0, 0, 0]; mine[c] = { m: v[0] || 0, c: v[1] || 0, d: v[2] || 0, t: Date.now(), added: Date.now() }; }
          api.storage.local.set({ dfWatch: all });
        });
      });
      cell.appendChild(b);
    }
    b._vals = vals;
    b.classList.toggle('on', !!dfList[c]);
    b.textContent = dfList[c] ? '◉' : '◎';
    b.title = dfList[c] ? 'Radar : champ surveillé (alerte s\'il disparaît, baisse ou grossit) · clic pour arrêter' : 'Radar : surveiller ce champ de débris (alerte s\'il disparaît, baisse ou grossit)';
  }
  // @strict-end
  function debrisCells(g, s) {
    const mode = UI['gx.debris'] || 'num', min = +(UI['gx.debrisMin'] == null ? 100000 : UI['gx.debrisMin']);
    document.querySelectorAll('#galaxyContent .galaxyRow .cellDebris, .galaxyRow .cellDebris').forEach((cell) => {
      const icon = cell.querySelector('.microdebris.tooltipRel') || cell.querySelector('.microdebris');
      const old = cell.querySelector('.radar-debris');
      const vals = [...cell.querySelectorAll('.debris-content')].map((li) => num((li.textContent || '').split(':').pop()));
      const total = vals.reduce((a, b) => a + b, 0);
      const recEl = cell.querySelector('.debris-recyclers');
      const rec = num(((recEl || {}).textContent || '').split(':').pop());
      // Position 16 (débris d'expédition) : le jeu compte des éclaireurs, pas des recycleurs : ignorée pour le fret
      const row = cell.closest('.galaxyRow'), pos = row ? num((row.id || '').replace(/\D/g, '')) || num((row.querySelector('.cellPosition') || {}).textContent) : 0;
      const pathf = pos === 16 || /éclaireur|pathfinder|pfadfinder|explorador/i.test((recEl || {}).textContent || '');
      if (rec > 0 && total > 0 && !pathf) {
        recCapSeen(total / rec, rec > 1 ? total / (rec - 1) : Infinity);
        if (g && s && pos) debrisSeen(g + ':' + s + ':' + pos, total, rec);
      }
      const sig = mode + '|' + min + '|' + vals.join(',');
      cell.classList.toggle('radar-debris-wide', mode === 'num' || mode === 'short');
      if (!icon || !total || mode === 'off') { if (old) old.remove(); if (icon) { icon.classList.remove('radar-debris-num'); icon.style.removeProperty('--rdsz'); } cell.classList.remove('radar-debris-hi'); return; }
      const hi = min > 0 && total >= min;
      cell.classList.toggle('radar-debris-hi', hi);
      if (mode === 'img') {
        if (old) old.remove(); icon.classList.remove('radar-debris-num');
        const v = Math.min(30, Math.max(14, 2 + 3 * String(total).length));   // même règle qu'AntiGame
        icon.style.setProperty('--rdsz', v + 'px'); icon.classList.add('radar-debris-img');
      } else {
        icon.classList.remove('radar-debris-img'); icon.style.removeProperty('--rdsz');
        icon.classList.add('radar-debris-num');
        if (!old || old.dataset.s !== sig) {
          const d = old || document.createElement('div'); d.className = 'radar-debris'; d.dataset.s = sig;
          const f = mode === 'short' ? shortN : fullN;
          d.replaceChildren(...vals.map((v, i) => (i < 2 || v > 0) ? Object.assign(document.createElement('span'), { className: 'rd' + i, textContent: f(v) }) : null).filter(Boolean));
          if (!old) icon.prepend(d);
        }
      }
      icon.title = '';
      // @strict-remove
      dfWatchBtn(cell, g, s, pos, vals);
      // @strict-end
      cell.dataset.radarRec = rec; cell.dataset.radarCoords = g + ':' + s + ':' + num(((cell.closest('.galaxyRow') || {}).querySelector ? (cell.closest('.galaxyRow').querySelector('.cellPosition') || {}).textContent : '') || '');
      // @strict-remove
      if (!cell.__radarClick) {
        cell.__radarClick = true;
        cell.addEventListener('click', (e) => {
          if (!on('gx.recycleDirect')) return;
          const c = (cell.dataset.radarCoords || '').split(':').map(Number), n = +cell.dataset.radarRec || 0;
          if (!n || !c[2] || e.target.closest('.htmlTooltip')) return;
          e.preventDefault(); e.stopPropagation();
          const id = 'gx' + Date.now();
          const done = (ev) => {
            let d = {}; try { d = JSON.parse(ev.detail); } catch (x) { return; } if (d.id !== id) return; document.removeEventListener('radar:recycle:done', done);
            cell.classList.add(d.ok ? 'radar-debris-sent' : 'radar-debris-fail'); setTimeout(() => cell.classList.remove('radar-debris-sent', 'radar-debris-fail'), 2500);
            if (d.ok && window.RadarFx) window.RadarFx.launch(cell, 'recycler', Math.ceil(n / 10));
          };
          document.addEventListener('radar:recycle:done', done);
          document.dispatchEvent(new CustomEvent('radar:recycle', { detail: { g: c[0], s: c[1], p: c[2], count: n, id } }));
        }, true);
      }
      // @strict-end
    });
  }

  // ------------------------------------------------------------ Rangs (AntiGame G43 joueurs, G44 alliances : rang/membres)
  // Lus dans les infobulles du jeu (.rank, .members) ; ajoutés juste après le nom, lien vers le classement.
  function ranks() {
    document.querySelectorAll('#galaxyContent .galaxyRow').forEach((row) => {
      [['.cellPlayerName', 'gx.rankPlayer', false], ['.cellAlliance', 'gx.rankAlly', true]].forEach(([sel, opt, ally]) => {
        const cell = row.querySelector(sel); if (!cell) return;
        let tag = cell.querySelector(':scope > .radar-rank, :scope .radar-rank');
        const a = cell.querySelector('.htmlTooltip .ListLinks .rank a');
        if (!on(opt) || !a) { if (tag) tag.remove(); return; }
        const r = num(a.textContent), mem = ally ? num(((cell.querySelector('.htmlTooltip .ListLinks .members') || {}).textContent || '').split(':').pop()) : 0;
        const txt = (r >= 10000 ? Math.floor(r / 1000) + ' k' : String(r)) + (ally && mem ? '/' + mem : '');
        if (tag && tag.textContent === txt) return;
        if (!tag) { tag = document.createElement('a'); tag.className = 'radar-rank'; cell.append(tag); }
        tag.textContent = txt; tag.href = a.getAttribute('href') || '#';
        tag.title = ally ? 'Rang de l\'alliance / membres' : 'Rang du joueur';
      });
    });
  }

  // ------------------------------------------------------------ Touches de la galaxie (AntiGame g409 / U33)
  // A système précédent, D suivant, Entrée réaffiche, Espace continue dans le dernier sens (fonctions du jeu, par le pont).
  let gxDir = 'ArrowRight';
  document.addEventListener('keydown', (e) => {
    if (!document.querySelector('#galaxy_input') || !on('gx.keys') || e.ctrlKey || e.altKey || e.metaKey) return;
    const t = e.composedPath ? e.composedPath()[0] : e.target;
    if (t && (t.isContentEditable || /^(textarea|select)$/i.test(t.tagName) || (t.tagName === 'INPUT' && !/^(galaxy_input|system_input)$/.test(t.id)))) return;
    const k = e.key.toLowerCase();
    let op = null;
    if (k === 'a' && t.tagName !== 'INPUT') { op = 'ArrowLeft'; gxDir = op; }
    else if (k === 'd' && t.tagName !== 'INPUT') { op = 'ArrowRight'; gxDir = op; }
    else if (k === ' ' && t.tagName !== 'INPUT' && on('gx.space')) op = gxDir;
    else if (k === 'enter') op = 'submit';
    if (!op) return;
    e.preventDefault(); e.stopPropagation();
    // @strict-remove
    document.dispatchEvent(new CustomEvent('radar:gx:nav', { detail: JSON.stringify({ op }) }));
    // @strict-end
    // @strict-add // Version officielle : une touche = une page de la galaxie, ouverte comme un lien (aucun formulaire du jeu rempli)
    // @strict-add const g = +document.querySelector('#galaxy_input').value || 1, sIn = document.querySelector('#system_input'), s0 = +(sIn && sIn.value) || 1;
    // @strict-add const s = op === 'ArrowLeft' ? (s0 > 1 ? s0 - 1 : 499) : op === 'ArrowRight' ? (s0 < 499 ? s0 + 1 : 1) : s0;
    // @strict-add location.href = location.origin + '/game/index.php?page=ingame&component=galaxy&galaxy=' + g + '&system=' + s;
  }, true);

  // ------------------------------------------------------------ Carte du site : système vu (option « gxSync », coupée par défaut)
  // Planètes, joueurs (identifiants du jeu), lunes et positions vides du système affiché ; envoyé par le service worker
  // seulement avec l'accord, l'option et un jeton (voir background.js).
  function observeSystem(g, s, now) {
    const rows = [...document.querySelectorAll('#galaxyContent .galaxyRow[id^="galaxyRow"]')];
    if (rows.length < 15) return;
    const me = meta('ogame-player-id');
    const positions = [], empty = [];
    rows.forEach((row) => {
      const pos = num(row.id); if (!pos || pos > 15) return;
      const mp = row.querySelector('.cellPlanet .microplanet[data-planet-id]');
      // « Planète détruite » : image et lune parfois encore là, mais plus de joueur → position libre pour la carte (planète supprimée)
      const nmTxt = ((row.querySelector('.cellPlanetName') || {}).textContent || '').trim();
      const destroyed = /détruite|destroyed|zerstört|destruid|distrutt|zniszcz/i.test(nmTxt) && !row.querySelector('.cellPlayerName span.playerName, .cellPlayerName .ownPlayerRow');
      if (!mp || destroyed) { if (destroyed || !row.querySelector('.cellPlanet *')) empty.push(pos); return; }
      const pl = row.querySelector('.cellPlayerName span.playerName[rel^="player"]');
      const playerId = pl ? num(pl.getAttribute('rel')) : (row.querySelector('.cellPlayerName .ownPlayerRow') ? +me : 0);
      const nm = row.querySelector('.cellPlanetName span') || row.querySelector('.cellPlanetName');
      const moon = row.querySelector('.cellMoon .micromoon[data-moon-id]');
      positions.push({ p: pos, planetId: +mp.getAttribute('data-planet-id'), playerId, playerName: pl ? cleanName(pl.textContent) : '', name: nm ? [...nm.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim() : '',
        moonId: moon && !moon.classList.contains('moon_c') ? +moon.getAttribute('data-moon-id') : null, moonChecked: true });
    });
    if (positions.length + empty.length < 15) return;   // système pas encore complet à l'écran
    // Le jeu vide les lignes puis les remplit : on n'envoie qu'un système affiché, chargement fini et stable 1,5 s
    const ld = document.getElementById('galaxyLoading');
    if (ld && ld.offsetParent !== null) return;
    // Demande du panneau « Référencer » : le système affiché, tout de suite, sans attendre l'option
    if (now) return { host, g, s, positions, empty };
    const key = g + ':' + s + '|' + JSON.stringify([positions, empty]);
    clearTimeout(observeSystem.t);
    observeSystem.t = setTimeout(() => {
      const gIn = document.querySelector('#galaxy_input'), sIn = document.querySelector('#system_input');
      if (!gIn || +gIn.value !== g || +sIn.value !== s || observeSystem.k === key) return;
      observeSystem.k = key;
      send('galaxySystem', { host, g, s, positions, empty });
    }, 1500);
  }

  /** Système affiché, lu à la demande (panneau des planètes : « Référencer sur la carte »). */
  window.RadarGxSnapshot = () => {
    const gIn = document.querySelector('#galaxy_input'), sIn = document.querySelector('#system_input');
    return gIn && sIn ? observeSystem(+gIn.value, +sIn.value, true) || null : null;
  };

  /** « LeGitan (i) 416 » → « LeGitan » ; garde « … » si le jeu a coupé le pseudo. */
  function cleanName(t) {
    t = String(t || '').split(/\s(?:Place|Rang|Rank|Platz|Puesto|Classement)\b/i)[0];
    const w = t.trim().split(/\s+/);
    for (let k = 1; k <= w.length / 2; k++) if (w.slice(0, k).join(' ') === w.slice(k, 2 * k).join(' ')) { t = w.slice(0, k).join(' '); break; }
    return String(t || '').replace(/[\u00a0\u200b\u2009\u202f]/g, ' ').replace(/\s+/g, ' ').replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+\d+\s*$/, '').replace(/\.{3}$/, '…').trim();
  }
  /** Même joueur ? Insensible à la casse et aux espaces ; un nom coupé (« … ») vaut s'il est le début de l'autre. */
  function sameName(a, b) {
    const k = (x) => String(x || '').toLowerCase().replace(/\s+/g, '');
    const ca = /…$/.test(a), cb = /…$/.test(b);
    const A = k(a).replace(/…$/, ''), B = k(b).replace(/…$/, '');
    if (!A || !B) return false;
    if (A === B) return true;
    if (ca && B.startsWith(A)) return true;
    if (cb && A.startsWith(B)) return true;
    return false;
  }

  /**
   * Répertoire des anomalies Orion : chaque système affiché dans la galaxie (par toi) est relu,
   * et ses anomalies gardées dans le navigateur (niveau, PvE / PvP, étoiles, disparition).
   * Aucune page n'est chargée par l'extension, rien n'est envoyé : c'est le relevé de ce que tu as vu.
   */
  function despawnSecs(txt) {
    const t = String(txt || '').replace(/^[^:]*:\s*(?=\d)/, '').trim();
    if (!t) return null;
    const u = [...t.matchAll(/(\d+)\s*(j|d|h|m(?!s)|min|s)\b/gi)];
    if (u.length) return u.reduce((a, [, n, k]) => a + +n * ({ j: 86400, d: 86400, h: 3600, m: 60, min: 60, s: 1 }[k.toLowerCase()] || 0), 0);
    const c = t.match(/\d+(?::\d+)+/);
    if (c) return c[0].split(':').reduce((a, n) => a * 60 + +n, 0);
    return null;
  }
  function recordAnomalies(g, s) {
    if (!on('gx.anomalies')) return;
    const found = {};
    document.querySelectorAll('#galaxyContent .galaxyRow, .galaxyRow').forEach((row) => {
      const cell = row.querySelector('.cellAnomaly');
      const m = cell && cell.querySelector('.microanomaly, [data-anomaly-id]');
      if (!m) return;
      const posEl = row.querySelector('.cellPosition, .position');
      const pos = posEl ? num(posEl.textContent) : 0;
      if (!pos) return;
      const tip = cell.querySelector('.anomalyTooltip') || document.getElementById('anomaly' + pos);
      const q = (sel) => { const n = tip && tip.querySelector(sel); return n ? n.textContent.trim() : ''; };
      const lvlEl = cell.querySelector('.anomalyLevel');
      const lvl = lvlEl ? num(lvlEl.textContent) : num(q('.anomalyTooltipLevel'));
      const lc = lvlEl && (/anomalyLevel_(\w+)/.exec(lvlEl.className) || [])[1];
      const secs = despawnSecs(q('.anomalyDespawn'));
      // Planète devant l'anomalie ? (une planète détruite ne compte pas)
      const nmTxt = ((row.querySelector('.cellPlanetName') || {}).textContent || '').trim();
      const hasPlanet = !!row.querySelector('.cellPlanet .microplanet[data-planet-id]') && !/détruite|destroyed|zerstört|destruid|distrutt/i.test(nmTxt);
      const pl = row.querySelector('.cellPlayerName span.playerName, .cellPlayerName .ownPlayerRow');
      found[g + ':' + s + ':' + pos] = {
        free: !hasPlanet, who: hasPlanet && pl ? cleanName(pl.textContent) : '', pname: hasPlanet ? nmTxt.slice(0, 30) : '',
        t: Date.now(), lvl, lc: lc || '', pvp: !!cell.querySelector('.anomalyPvp'),
        stars: (q('.anomalyStars').match(/★/g) || []).length, name: q('.spaceObjectName').slice(0, 40),
        exp: secs != null ? Date.now() + secs * 1000 : null,
        act: (() => { const a = cell.querySelector('.activity'); return a ? (a.textContent.trim() || '*') : ''; })()
      };
    });
    api.storage.local.get('anomalyDir', (st) => {
      const all = (st && st.anomalyDir) || {};
      const mine = Object.assign({}, all[host]);
      const now = Date.now(), pre = g + ':' + s + ':';
      for (const k in mine) {
        if ((k.startsWith(pre) && !found[k]) || (mine[k].exp && mine[k].exp < now) || now - mine[k].t > 7 * 86400e3) delete mine[k];
      }
      for (const k in found) {
        const was = mine[k];
        // Anomalie vue sans planète devant elle, une planète y est apparue : alerte (version complète)
        if (was && was.free && !found[k].free && (was.mission || 0) > now) {
          // @strict-remove
          document.dispatchEvent(new CustomEvent('radar:anomPlanet', { detail: JSON.stringify({ coords: k, who: found[k].who, pname: found[k].pname, lvl: found[k].lvl }) }));
          // @strict-end
        }
        // On garde depuis quand elle est libre : l'alerte venue de la carte en ligne ne compte qu'une planète arrivée après
        found[k].freeAt = found[k].free ? ((was && was.free && was.freeAt) || now) : null;
        if (was && was.alertedAt && !found[k].free) found[k].alertedAt = was.alertedAt;
        if (was && was.mission) found[k].mission = was.mission;   // garder le lien avec la mission en cours
        mine[k] = found[k];
      }
      // Systèmes vides : on retient qu'ils ont été vus, pour la couverture du balayage
      const seen = Object.assign({}, all[host + '|seen']); seen[g + ':' + s] = now;
      const sk = Object.keys(seen); if (sk.length > 6000) sk.sort((a, b) => seen[a] - seen[b]).slice(0, sk.length - 6000).forEach((k) => delete seen[k]);
      all[host] = mine; all[host + '|seen'] = seen;
      api.storage.local.set({ anomalyDir: all });
    });
    // Partage avec l'espace d'alliance (option « anom.share », coupée par défaut) : envoi groupé toutes les 20 s au plus
    if (UI['anom.share'] === true) {
      Object.assign(shareQ.anomalies, found);
      if (!Object.keys(found).length) shareQ.empty.add(g + ':' + s);
      clearTimeout(shareQ.t);
      shareQ.t = setTimeout(() => {
        const payload = { anomalies: shareQ.anomalies, emptySystems: [...shareQ.empty] };
        shareQ.anomalies = {}; shareQ.empty = new Set();
        send('spaceAnoms', payload);
      }, 20000);
    }
  }
  const shareQ = { anomalies: {}, empty: new Set(), t: 0 };
  // ------------------------------------------------------------ Phalange de capteur (42) des lunes : niveau lu sur la page Installations
  (function readPhalanx() {
    if (page.get('component') !== 'facilities' || meta('ogame-planet-type') !== 'moon') return;
    const el = document.querySelector('li.technology[data-technology="42"] .level[data-value], li[data-technology="42"] [data-value].level');
    const c = meta('ogame-planet-coordinates');
    if (!el || !/^\d+:\d+:\d+$/.test(c || '')) return;
    const lv = +el.getAttribute('data-value') || 0;
    api.storage.local.get('phalanxLv', (st) => { const all = (st && st.phalanxLv) || {}; all[host] = Object.assign({}, all[host], { [c]: lv }); api.storage.local.set({ phalanxLv: all }); });
  })();

  // ------------------------------------------------------------ « Ne pas sonder » (liste perso + liste de l'espace d'alliance)
  // Les joueurs de la liste sont signalés dans la galaxie ; un clic sur la sonde du jeu demande confirmation.
  let noSpy = {};
  const loadNoSpy = (st) => {
    const mine = ((st.noSpy || {})[host]) || {};
    const shared = UI['nospy.share'] === true && st.noSpyShared ? st.noSpyShared.players || {} : {};
    noSpy = Object.assign({}, shared, mine);
  };
  api.storage.local.get(['noSpy', 'noSpyShared'], (st) => loadNoSpy(st || {}));
  api.storage.onChanged.addListener((ch) => { if (ch.noSpy || ch.noSpyShared || ch.inPageUI) api.storage.local.get(['noSpy', 'noSpyShared'], (st) => { loadNoSpy(st || {}); markNoSpy(); }); });
  const noSpyOf = (id, name) => noSpy[String(id)] || (name && Object.values(noSpy).find((x) => (x.name || '').toLowerCase() === String(name).toLowerCase())) || null;
  function markNoSpy() {
    document.querySelectorAll('#galaxyContent .galaxyRow').forEach((row) => {
      const pl = row.querySelector('.cellPlayerName span.playerName[rel^="player"]');
      const id = pl ? num(pl.getAttribute('rel')) : 0;
      const ns = id ? noSpyOf(id, pl.textContent.trim()) : null;
      row.classList.toggle('radar-nospy', !!ns);
      let b = row.querySelector('.radar-nospy-tag');
      if (ns && !b && pl) { b = document.createElement('span'); b.className = 'radar-nospy-tag'; b.textContent = 'ne pas sonder'; pl.after(b); }
      if (b) { if (!ns) b.remove(); else b.title = 'Dans la liste « Ne pas sonder »' + (ns.reason ? ' : ' + ns.reason : '') + (ns.by ? ' (ajouté par ' + ns.by + ')' : ''); }
    });
  }
  // Sonde du jeu sur un joueur de la liste : confirmation (le joueur garde la main)
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('.sendProbe, a.espionage');
    if (!a) return;
    const row = a.closest('.galaxyRow'); if (!row || !row.classList.contains('radar-nospy')) return;
    const pl = row.querySelector('.cellPlayerName span.playerName[rel^="player"]');
    const ns = pl ? noSpyOf(num(pl.getAttribute('rel')), pl.textContent.trim()) : null;
    if (ns && !window.confirm((pl.textContent.trim() || 'Ce joueur') + ' est dans ta liste « Ne pas sonder »' + (ns.reason ? ' (' + ns.reason + ')' : '') + '.\nSonder quand même ?')) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  (() => { const st = document.createElement('style'); st.textContent = '.radar-nospy-tag{display:inline-block;margin-left:5px;padding:0 5px;border-radius:8px;background:rgba(226,69,60,.18);color:#ff8f86;font:700 9px/14px Arial,sans-serif;text-transform:uppercase;vertical-align:middle}.galaxyRow.radar-nospy .sendProbe{opacity:.35;filter:grayscale(1)}'; (document.head || document.documentElement).appendChild(st); })();


  /** Système parcouru : qui occupe quelle position (pour retrouver les planètes absentes de la carte publique). */
  function recordSystem(g, s) {
    const occupants = {};
    document.querySelectorAll('.galaxyRow, #galaxytable tr.row, #galaxyContent .row').forEach((row) => {
      const posEl = row.querySelector('.cellPosition, .position');
      const pos = posEl ? num(posEl.textContent) : 0;
      const nameEl = row.querySelector('.cellPlayerName .playerName, .cellPlayerName > span:first-child, .cellPlayerName, .playername');
      if (!pos || !nameEl) return;
      // Nom affiché : le jeu y colle le statut « (i) », le rang, et coupe les pseudos longs (« ONIV EST U... »).
      // Le pseudo complet est souvent dans l'infobulle : on la préfère quand elle commence comme le nom affiché.
      // Le pseudo affiché : la balise du nom (status_abbr_…) ou le premier texte visible ; jamais le texte des infobulles cachées
      const abbr = nameEl.querySelector('[class*="status_abbr"], .playerName, a.tooltipRel > span, span.playername');
      const firstText = [...nameEl.childNodes].find((n) => (n.nodeType === 3 && n.textContent.trim()) || (n.nodeType === 1 && n.offsetParent !== null && n.textContent.trim() && !/htmlTooltip|radar-/.test(n.className || '') && !/^tooltip/.test(n.className || '')));
      const ownText = (el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ').trim() || el.textContent;
      const shown = cleanName(abbr ? ownText(abbr) : firstText ? (firstText.nodeType === 1 ? ownText(firstText) : firstText.textContent) : nameEl.textContent || '');
      const name = shown;
      if (name) occupants[pos] = name.slice(0, 40);
    });
    api.storage.local.get(['galaxySeen', 'hunt'], (st) => {
      const all = (st && st.galaxySeen) || {};
      const seen = all[host] = all[host] || {};
      seen[g + ':' + s] = { t: Date.now(), p: occupants };
      const keys = Object.keys(seen);
      if (keys.length > 4000) keys.sort((a, b) => seen[a].t - seen[b].t).slice(0, keys.length - 4000).forEach((k) => delete seen[k]);
      api.storage.local.set({ galaxySeen: all });
      huntStep(st && st.hunt, g, s, occupants);
      compareMap(g, s, occupants);
    });
  }

  /**
   * Comparaison avec la carte publique (si activée) : planètes parties, nouvelles ou changées de propriétaire depuis la carte.
   * Une seule demande au site par galaxie et par 6 h (la carte entière de la galaxie), gardée dans le navigateur.
   */
  const ask = (msg) => new Promise((res) => { try { api.runtime.sendMessage(msg, (r) => { void api.runtime.lastError; res(r || { ok: false }); }); } catch (e) { res({ ok: false }); } });
  async function mapOf(g) {
    const st = await api.storage.local.get(['mapCompare', 'mapCache']);
    if (!st.mapCompare) return null;
    const cache = st.mapCache || {};
    const key = host + '|' + g;
    if (cache[key] && Date.now() - cache[key].at < 6 * 3600e3) return cache[key];
    let uid = cache[host + '|uid'];
    if (!uid) { const u = await ask({ type: 'api', path: '/api/v1/universe?host=' + encodeURIComponent(host) }); if (!u.ok) return null; uid = u.data.id; cache[host + '|uid'] = uid; }
    const r = await ask({ type: 'api', path: '/api/v1/u/' + uid + '/galaxy/' + g });
    if (!r.ok) return null;
    const bySys = {};
    (r.data.planets || []).forEach((p) => { (bySys[p.s] = bySys[p.s] || {})[p.p] = p.player; });
    const u = await ask({ type: 'api', path: '/api/v1/planetes-joueur?host=' + encodeURIComponent(host) + '&c=0:0:0' });
    cache[key] = { at: Date.now(), sys: bySys, mapAt: u.ok && u.data && u.data.map_at ? new Date(u.data.map_at).getTime() : null };
    await api.storage.local.set({ mapCache: cache });
    return cache[key];
  }
  async function compareMap(g, s, occupants) {
    const m = await mapOf(g);
    if (!m) return;
    const before = m.sys[s] || {};
    const diffs = [];
    for (let pos = 1; pos <= 15; pos++) {
      const was = before[pos], now = occupants[pos] && cleanName(occupants[pos]);
      if (was && !now) diffs.push({ pos, kind: 'gone', before: was });
      else if (!was && now) diffs.push({ pos, kind: 'new', after: now });
      else if (was && now && !sameName(was, now)) diffs.push({ pos, kind: 'changed', before: was, after: now });
    }
    // Marques dans la galaxie
    document.querySelectorAll('.galaxyRow, #galaxytable tr.row, #galaxyContent .row').forEach((row) => {
      if (!on('gx.marks')) { const m0 = row.querySelector('.radar-diff'); if (m0) m0.remove(); return; }
      const posEl = row.querySelector('.cellPosition, .position');
      const pos = posEl ? num(posEl.textContent) : 0;
      const d = diffs.find((x) => x.pos === pos);
      let mark = row.querySelector('.radar-diff');
      if (!d) { if (mark) mark.remove(); return; }
      if (!mark) {
        mark = document.createElement('span');
        mark.className = 'radar-diff';
        const sr = mark.attachShadow({ mode: 'open' });
        sr.innerHTML = '<style>:host{all:initial;display:inline-block;margin-left:4px;vertical-align:middle}span{display:inline-block;width:14px;height:14px;border-radius:50%;font:700 9px/14px Verdana,Arial,sans-serif;text-align:center;cursor:help;border:1px solid}'
          + '.gone{color:#ffb3ac;border-color:#e2453c;background:#3d1110}.new{color:#c4ec5c;border-color:#99cc00;background:#273d0b}.changed{color:#ffc266;border-color:#ff9600;background:#3a2400}</style><span></span>';
        (row.querySelector('.cellPlayerName, .playername') || row.querySelector('.cellPlanetName, .planetname') || row).appendChild(mark);
      }
      const sp = mark.shadowRoot.querySelector('span');
      sp.className = d.kind;
      sp.textContent = d.kind === 'gone' ? '✕' : d.kind === 'new' ? '+' : '⇄';
      sp.title = 'Radar · ' + (d.kind === 'gone' ? 'sur la carte publique, cette position était à ' + d.before + ' : planète déménagée ou détruite depuis.'
        : d.kind === 'new' ? 'planète absente de la carte publique : colonisée ou déménagée ici depuis.'
        : 'sur la carte publique, cette planète était à ' + d.before + ' ; elle est maintenant à ' + d.after + '.');
    });
    const st = await api.storage.local.get('mapDiffs');
    const all = st.mapDiffs || {};
    // Ce système vient d'être revu : ses anciennes marques qui ne tiennent plus (fausses alertes comprises) s'effacent
    const sysKey = g + ':' + s + ':';
    const before0 = (all[host] || []).length;
    const list = all[host] = (all[host] || []).filter((x) => !x.coords.startsWith(sysKey) || diffs.some((d) => sysKey + d.pos === x.coords));
    if (!diffs.length) { if (list.length !== before0) await api.storage.local.set({ mapDiffs: all }); return; }
    for (const d of diffs) {
      const c = g + ':' + s + ':' + d.pos;
      const i = list.findIndex((x) => x.coords === c);
      const item = { coords: c, kind: d.kind, before: d.before || null, after: d.after || null, t: Date.now() };
      if (i >= 0) list[i] = item; else list.unshift(item);
    }
    all[host] = list.slice(0, 800);
    await api.storage.local.set({ mapDiffs: all });
  }

  let huntNext = null;
  // Touche N : système suivant du balayage (c'est le joueur qui appuie ; une page par appui)
  document.addEventListener('keydown', (e) => {
    if (!huntNext || e.ctrlKey || e.metaKey || e.altKey || (e.key !== 'n' && e.key !== 'N')) return;
    // composedPath : la vraie cible, même dans les champs de Radar (Shadow DOM), sinon taper « n » dans un champ changeait de système
    const t = e.composedPath ? e.composedPath()[0] : e.target;
    if (t && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName))) return;
    e.preventDefault();
    goSystem(huntNext);
  });
  /**
   * Ouvre un système par l'adresse de la page Galaxie du jeu. On ne clique sur aucun bouton du jeu :
   * la page contient aussi des boutons d'action (Expédition…), qu'un clic de l'extension ne doit jamais toucher.
   */
  function goSystem(url) {
    if (url && /component=galaxy&galaxy=\d+&system=\d+$/.test(url)) location.href = url;
  }

  /** Recherche guidée : bandeau « système n sur N », planète trouvée, lien vers le système suivant (c'est toi qui cliques). */
  function huntStep(hunt, g, s, occupants) {
    let bar = document.getElementById('radar-hunt');
    if (!hunt || hunt.host !== host || hunt.done) { if (bar) bar.remove(); return; }
    const key = g + ':' + s;
    const idx = hunt.list.indexOf(key);
    if (idx >= 0) hunt.idx = Math.max(hunt.idx || 0, idx + 1);
    const target = (hunt.player || '').toLowerCase();
    for (const pos in occupants) {
      if (!target) break;
      const c = key + ':' + pos;
      if (sameName(occupants[pos], hunt.player) && !hunt.known.includes(c) && !hunt.found.includes(c)) hunt.found.push(c);
    }
    api.storage.local.set({ hunt });
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'radar-hunt';
      bar.attachShadow({ mode: 'open' });
      document.body.appendChild(bar);
    }
    const host2 = bar;
    bar = bar.shadowRoot;
    bar.innerHTML = '<style>:host{all:initial;position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:2147482000}'
      + '.b{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;max-width:min(92vw,820px);padding:10px 14px;border-radius:12px;background:#0B1020;border:1px solid #F5B544;color:#E8ECF6;font:13px/1.4 Inter,Arial,sans-serif;box-shadow:0 8px 28px rgba(0,0,0,.5)}'
      + 'strong{color:#F5B544}a{background:#F5B544;color:#1A1405;padding:5px 10px;border-radius:8px;font-weight:700;text-decoration:none}'
      + 'button{background:transparent;color:#9AA4BD;border:1px solid #243052;border-radius:8px;padding:4px 10px;cursor:pointer;font:inherit}</style><div class="b"></div>';
    bar = bar.querySelector('.b');
    const next = hunt.list[hunt.idx || 0];
    const missing = hunt.mode === 'scan' ? 0 : Math.max(0, hunt.max - hunt.known.length - hunt.found.length);
    const scan = hunt.mode === 'scan';
    const strong = document.createElement('strong');
    strong.textContent = scan ? (hunt.player ? 'Activité de ' + hunt.player : 'Balayage de la galaxie ' + hunt.list[0].split(':')[0]) : 'Recherche des planètes de ' + hunt.player;
    const info = document.createElement('span');
    info.textContent = ' · système ' + Math.min(hunt.idx || 0, hunt.list.length) + ' / ' + hunt.list.length
      + (scan ? ' · touche N : système suivant' : (hunt.found.length ? ' · trouvée' + (hunt.found.length > 1 ? 's' : '') + ' : ' + hunt.found.map((c) => '[' + c + ']').join(' ') : '')
      + (missing ? ' · encore ' + missing + ' à trouver' : ' · toutes trouvées 🎯'));
    bar.append(strong, info);
    huntNext = next && (scan || missing) ? location.origin + '/game/index.php?page=ingame&component=galaxy&galaxy=' + next.split(':')[0] + '&system=' + next.split(':')[1] : null;
    if (next && (scan || missing)) {
      const a = document.createElement('a');
      const [ng, ns] = next.split(':');
      a.href = location.origin + '/game/index.php?page=ingame&component=galaxy&galaxy=' + ng + '&system=' + ns;
      a.textContent = 'Système suivant [' + next + '] →';
      a.addEventListener('click', (ev) => { ev.preventDefault(); goSystem(a.href); });
      bar.appendChild(a);
    }
    if (scan && !next) {
      info.textContent = ' · terminé : ' + hunt.list.length + ' système' + (hunt.list.length > 1 ? 's' : '') + ' relevé' + (hunt.list.length > 1 ? 's' : '');
      if (hunt.back && window.RadarPlayerCard) {
        const back = document.createElement('a');
        back.href = '#'; back.textContent = 'Voir la fiche à jour';
        back.addEventListener('click', (ev) => { ev.preventDefault(); api.storage.local.remove('hunt'); huntNext = null; host2.remove(); window.RadarPlayerCard(hunt.back); });
        bar.appendChild(back);
      }
    }
    const stop = document.createElement('button');
    stop.type = 'button'; stop.textContent = scan && !next ? 'Fermer' : 'Arrêter';
    stop.addEventListener('click', () => { api.storage.local.remove('hunt'); huntNext = null; host2.remove(); });
    bar.appendChild(stop);
  }

  // ------------------------------------------------------------ Retours de flotte : rappels
  function readReturns() {
    const out = [];
    document.querySelectorAll('tr.eventFleet').forEach((tr) => {
      const cd = tr.querySelector('td.countDown');
      if (!cd || cd.classList.contains('hostile')) return;
      const arrival = (+tr.getAttribute('data-arrival-time') || 0) * 1000;
      if (!arrival || arrival < Date.now()) return;
      const returning = tr.getAttribute('data-return-flight') === 'true';
      const mission = tr.getAttribute('data-mission-type');
      const icon = tr.querySelector('td.missionFleet img');
      const coords = (el) => { const m = el && /(\d+:\d+:\d+)/.exec(el.textContent || ''); return m ? m[1] : null; };
      out.push({ id: tr.id || String(arrival), arrival, returning, mission, title: icon ? (icon.getAttribute('title') || '').split('|')[0].trim() : '',
        origin: coords(tr.querySelector('td.coordsOrigin')), dest: coords(tr.querySelector('td.destCoords')) });
    });
    // N'envoie que si la liste a changé (la page bouge souvent).
    const sig = out.map((f) => f.id + '@' + f.arrival).join(',');
    // @strict-remove
    if (out.length && sig !== readReturns.last) { readReturns.last = sig; send('fleetTimers', { host, fleets: out }); }
    // @strict-end
  }

  // ------------------------------------------------------------ Mon compte : classe (toutes les pages) et recherches (page Recherche)
  function readAccount() {
    const clsEl = document.querySelector('#characterclass .characterclass, #characterclassbox .characterclass, .characterclass.sprite');
    const c = clsEl ? clsEl.className : '';
    const cls = /warrior/.test(c) ? 'general' : /miner/.test(c) ? 'collector' : /explorer/.test(c) ? 'discoverer' : null;
    // Niveau d'une recherche : la case de la page Recherche (li.technology) et son niveau (.level[data-value]) uniquement.
    // Ailleurs dans la page, d'autres éléments portent le même data-technology ou un data-value (maximum, coût…).
    const lv = (id) => {
      const li = document.querySelector('li.technology[data-technology="' + id + '"]');
      const el = li && li.querySelector('.level[data-value]');
      if (!el) return null;
      const v = parseInt(el.getAttribute('data-value'), 10);
      return Number.isFinite(v) && v >= 0 && v < 100 ? v : null;
    };
    // Niveaux : seulement sur la page Recherche (ailleurs, [data-technology] désigne des vaisseaux ou des bâtiments)
    const onResearch = /^research$/i.test(component) || !!document.querySelector('li.technology[data-technology="109"], li.technology[data-technology="124"]');
    const tech = onResearch ? { weapons: lv(109), shield: lv(110), armor: lv(111), combustion: lv(115), impulse: lv(117), hyperspace: lv(118), hyperTech: lv(114), astrophysics: lv(124) } : {};
    const found = Object.keys(tech).filter((k) => tech[k] != null);
    const lf = readLfBonuses();
    if (!cls && !found.length && !lf) return;
    const sig = JSON.stringify([cls, tech, lf]);
    if (sig === lastAccount) return;
    lastAccount = sig;
    api.storage.local.get('myAccount', (st) => {
      const all = (st && st.myAccount) || {};
      const me = all[host] = all[host] || { tech: {} };
      me.tech = me.tech || {};
      if (cls) me.cls = cls;
      if (found.length) { me.tech = me.techV === 2 ? Object.assign({}, me.tech) : {}; found.forEach((k) => { me.tech[k] = tech[k]; }); me.techAt = Date.now(); me.techV = 2; }
      if (lf) { me.lfShips = lf; me.lfAt = Date.now(); }
      api.storage.local.set({ myAccount: all });
    });
  }
  let lastAccount = '';
  /**
   * Page « Bonus de forme de vie » (component=lfbonuses) : une ligne par vaisseau (data-toggable = id du vaisseau),
   * six cases dans l'ordre du jeu : structure, bouclier, attaque, vitesse, fret, carburant. « - » = aucun bonus.
   * → { id: { weapons, shield, armor, cargo, speed } } ou null si la page n'est pas affichée.
   */
  function readLfBonuses() {
    const root = document.querySelector('#lfbonusescomponent');
    if (!root) return null;
    const pct = (t) => { const m = /(-?\d+(?:[.,]\d+)?)\s*%/.exec(String(t || '').replace(/\s+/g, ' ')); return m ? +m[1].replace(',', '.') : 0; };
    const out = {};
    root.querySelectorAll('inner-bonus-item-heading[data-toggable]').forEach((hd) => {
      const id = String(hd.getAttribute('data-toggable') || '');
      if (!/^2\d\d$/.test(id)) return;
      const c = [...hd.querySelectorAll('bonus-item')].map((x) => pct(x.textContent));
      if (c.length >= 5) out[id] = { armor: c[0], shield: c[1], weapons: c[2], speed: c[3], cargo: c[4] };
    });
    return Object.keys(out).length ? out : null;
  }


  // ------------------------------------------------------------ Page Empire du jeu (page=standalone&component=empire)
  // Le jeu écrit toutes les planètes dans un script : createImperiumHtml("#mainWrapper", "#loading", {"planets":[…]}, …).
  // On lit ce texte (rien n'est exécuté, rien n'est demandé au jeu) : stocks, production horaire, niveaux, vaisseaux, recherches.
  function imperiumData() {
    for (const sc of document.querySelectorAll('script')) {
      const t = sc.textContent || '';
      const k = t.search(/createImperiumHtml\([^{)]*\{"planets":/);
      if (k < 0) continue;
      const a = t.indexOf('{"planets":', k);
      let depth = 0, str = false, end = -1;
      for (let i = a; i < t.length; i++) {
        const c = t[i];
        if (str) { if (c === '\\') i++; else if (c === '"') str = false; continue; }
        if (c === '"') str = true; else if (c === '{') depth++; else if (c === '}' && --depth === 0) { end = i; break; }
      }
      if (end < 0) continue;
      try { const d = JSON.parse(t.slice(a, end + 1)); if (d && Array.isArray(d.planets)) return d; } catch (e) { /* suivant */ }
    }
    return null;
  }
  function readImperium() {
    if (!/^empire$/i.test(component)) return;
    const d = imperiumData();
    if (!d || !d.planets.length) return;
    const n = (v) => (Number.isFinite(+v) ? +v : null);
    const planets = [], seen = {}, levels = {};
    let research = null;
    for (const p of d.planets) {
      const coords = String(p.coordinates || '').replace(/[[\]\s]/g, '');
      if (!/^\d+:\d+:\d+$/.test(coords)) continue;
      const moon = +p.type === 3;
      const key = coords + (moon ? 'L' : '');
      const h = (p.production && p.production.hourly) || {};
      seen[key] = { coords, type: moon ? 'moon' : 'planet', metal: n(p.metal), crystal: n(p.crystal), deuterium: n(p.deuterium),
        prod: { metal: n(h[0]) || 0, crystal: n(h[1]) || 0, deuterium: n(h[2]) || 0 }, at: Date.now(), src: 'empire',
        // Température maximale (« 13 °C à 53 °C ») : production de deutérium et des satellites
        tmax: (() => { const t = String(p.temperature || p.temperatureText || '').match(/-?\d+/g); return t && t.length ? +t[t.length - 1] : null; })() };
      const lv = {};
      for (const k in p) if (/^\d+$/.test(k) && n(p[k]) != null) lv[k] = n(p[k]);
      levels[key] = lv;
      if (!research && lv[109] != null) research = lv;
      if (moon) { const pl = planets.find((x) => x.coords === coords); if (pl) pl.moon = true; else planets.push({ id: '', name: '', coords, moon: true, moonName: p.name }); }
      else { const pl = planets.find((x) => x.coords === coords); if (pl) Object.assign(pl, { id: String(p.id), name: p.name }); else planets.push({ id: String(p.id), name: p.name || '', coords, moon: false }); }
    }
    if (!planets.length) return;
    api.storage.local.get(['empire', 'myAccount'], (st) => {
      const all = (st && st.empire) || {};
      const e = all[host] || { planets: [], seen: {} };
      // La page Empire montre soit les planètes, soit les lunes : chaque vue remplace seulement ce qu'elle montre.
      const moonView = Object.keys(levels).length && Object.keys(levels).every((k) => /L$/.test(k));
      const keep = (k) => moonView ? !/L$/.test(k) : /L$/.test(k);
      const oldLv = e.levels || {};
      e.levels = Object.assign({}, ...Object.keys(oldLv).filter(keep).map((k) => ({ [k]: oldLv[k] })), levels);
      if (moonView) {
        // Vue des lunes : les planètes connues restent, on note leur lune
        const known = (e.planets || []).slice();
        planets.forEach((m) => { const p = known.find((x) => x.coords === m.coords); if (p) p.moon = true; else known.push(m); });
        e.planets = known; e.moonsAt = Date.now();
      } else {
        // Vue des planètes : la liste fait foi ; les lunes déjà relevées sont gardées
        const moonsKnown = new Set(Object.keys(e.levels).filter((k) => /L$/.test(k)).map((k) => k.slice(0, -1)));
        planets.forEach((p) => { if (moonsKnown.has(p.coords)) p.moon = true; });
        e.planets = planets; e.planetsAt = Date.now();
      }
      e.seen = Object.assign({}, e.seen, seen); e.imperiumAt = Date.now();
      all[host] = e;
      const set = { empire: all };
      if (research) {
        const acc = (st && st.myAccount) || {};
        const me = acc[host] = acc[host] || { tech: {} };
        me.tech = Object.assign(me.techV === 2 ? me.tech || {} : {}, { weapons: research[109], shield: research[110], armor: research[111], combustion: research[115], impulse: research[117], hyperspace: research[118], hyperTech: research[114], astrophysics: research[124] });
        me.techAt = Date.now(); me.techV = 2;
        set.myAccount = acc;
      }
      api.storage.local.set(set);
      const nP = e.planets.filter((x) => e.levels[x.coords]).length, nL = Object.keys(e.levels).filter((k) => /L$/.test(k)).length;
      if (on('empire.toast')) toast('Radar · ' + (moonView ? 'lunes' : 'planètes') + ' relevées · en tout ' + nP + ' planète' + (nP > 1 ? 's' : '') + ' et ' + nL + ' lune' + (nL > 1 ? 's' : '')
        + (moonView && !nP ? ' · ouvre aussi la vue des planètes' : !moonView && !nL && e.planets.some((x) => x.moon) ? ' · ouvre aussi la vue des lunes' : '') + (research ? ' · recherches à jour' : ''));
    });
  }
  function toast(text) {
    const d = document.createElement('div');
    const sr = d.attachShadow({ mode: 'open' });
    sr.innerHTML = '<style>:host{all:initial;position:fixed;top:12px;right:12px;z-index:2147483000}div{font:700 11px/1.4 Verdana,Arial,sans-serif;color:#d9f59b;background:#16210a;border:1px solid #99cc00;border-radius:4px;padding:6px 10px;box-shadow:0 4px 14px rgba(0,0,0,.5)}</style><div></div>';
    sr.querySelector('div').textContent = text;
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 5000);
  }

  // ------------------------------------------------------------ Démarrage et suivi des changements de page
  readEmpire();
  readImperium();
  readAccount();
  const isGalaxy = /galaxy/i.test(component) || !!document.querySelector('#galaxy_input');
  let timer = null;
  new MutationObserver((muts) => {
    // Comptes à rebours du jeu (événements, horloge) : seul du texte change chaque seconde → ignoré
    if (muts.every((m) => [...m.addedNodes, ...m.removedNodes].every((n) => n.nodeType === 3 || (n.nodeType === 1 && /^radar/.test(String(n.className || '') + (n.id || '')))))) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      readReturns();
      readAccount();
      if (isGalaxy || document.querySelector('#galaxy_input')) { clearTimeout(galaxyTimer); galaxyTimer = setTimeout(decorateGalaxy, 150); }
    }, 400);
  }).observe(document.body, { childList: true, subtree: true });
  readReturns();
  if (isGalaxy) decorateGalaxy();
  api.storage.onChanged.addListener((ch) => { if (ch.spyTable && (isGalaxy || document.querySelector('#galaxy_input'))) decorateGalaxy(); });
})();
