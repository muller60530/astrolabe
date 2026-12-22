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

  // ------------------------------------------------------------ Galaxie : cibles signalées, activité notée
  let galaxyTimer = null;
  function decorateGalaxy() {
    const gIn = document.querySelector('#galaxy_input, input[name="galaxy"]'), sIn = document.querySelector('#system_input, input[name="system"]');
    const g = gIn && +gIn.value, s = sIn && +sIn.value;
    if (!g || !s) return;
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
        // Bouton « fiche Radar » à côté du pseudo (le clic sur le pseudo garde le menu du jeu)
        const nameCell = row.querySelector('.cellPlayerName, .playername');
        if (nameCell && nameCell.textContent.trim() && !row.querySelector('.radar-who')) {
          const who = document.createElement('button');
          who.type = 'button'; who.className = 'radar-who'; who.title = 'Fiche Radar : planètes, activité, espionnages';
          who.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (window.RadarPlayerCard) window.RadarPlayerCard(coords); });
          nameCell.appendChild(who);
        }
        const r = byCoords[coords];
        let badge = row.querySelector('.radar-gx');
        if (!r) { if (badge) badge.remove(); const g0 = row.querySelector('.radar-gx-go'); if (g0) g0.remove(); return; }
        const loot = RadarCalc.plunder({ metal: r.metal || 0, crystal: r.crystal || 0, deuterium: r.deuterium || 0 }, Infinity, (r.lootPct || 50) / 100).available;
        const clean = r.fleet === 0 && r.defense === 0;
        const ageMin = Math.round((Date.now() - (r.at || 0)) / 60000);
        if (!badge) {
          badge = document.createElement('a');
          (row.querySelector('.cellPlayerName, .playername') || row).appendChild(badge);
        }
        badge.className = 'radar-gx' + (r.attacked ? ' done' : clean ? ' clean' : ' risky');
        badge.textContent = short(loot);
        badge.title = 'Radar : butin ' + short(loot) + ' (rapport de ' + (ageMin < 60 ? ageMin + ' min' : ageMin < 1440 ? Math.floor(ageMin / 60) + ' h' : Math.floor(ageMin / 1440) + ' j') + ')'
          + (clean ? ' · sans flotte ni défense' : '') + (r.attacked ? ' · déjà attaquée' : '') + (window.RadarRaid && !r.attacked ? ' · clic : ' + window.RadarRaid.label(r).replace('🚀 ', '') + ' (page d\'envoi préremplie)' : '');
        if (window.RadarRaid && !r.attacked) badge.href = window.RadarRaid.url(r) || '#'; else badge.removeAttribute('href');
        const oldGo = row.querySelector('.radar-gx-go');
        if (oldGo) oldGo.remove();
      });
      if (changed) { act[host] = log; api.storage.local.set({ activityLog: act }); }
    });
    recordSystem(g, s);
  }

  /** Système parcouru : qui occupe quelle position (pour retrouver les planètes absentes de la carte publique). */
  function recordSystem(g, s) {
    const occupants = {};
    document.querySelectorAll('.galaxyRow, #galaxytable tr.row, #galaxyContent .row').forEach((row) => {
      const posEl = row.querySelector('.cellPosition, .position');
      const pos = posEl ? num(posEl.textContent) : 0;
      const nameEl = row.querySelector('.cellPlayerName .playerName, .cellPlayerName > span:first-child, .cellPlayerName, .playername');
      if (!pos || !nameEl) return;
      const name = (nameEl.childNodes[0] && nameEl.childNodes[0].nodeType === 3 ? nameEl.childNodes[0].textContent : nameEl.textContent || '')
        .replace(/\s+/g, ' ').replace(/\(.*$/, '').trim();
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
    });
  }

  /** Recherche guidée : bandeau « système n sur N », planète trouvée, lien vers le système suivant (c'est toi qui cliques). */
  function huntStep(hunt, g, s, occupants) {
    let bar = document.getElementById('radar-hunt');
    if (!hunt || hunt.host !== host || hunt.done) { if (bar) bar.remove(); return; }
    const key = g + ':' + s;
    const idx = hunt.list.indexOf(key);
    if (idx >= 0) hunt.idx = Math.max(hunt.idx || 0, idx + 1);
    const target = hunt.player.toLowerCase();
    for (const pos in occupants) {
      const c = key + ':' + pos;
      if (occupants[pos].toLowerCase() === target && !hunt.known.includes(c) && !hunt.found.includes(c)) hunt.found.push(c);
    }
    api.storage.local.set({ hunt });
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'radar-hunt';
      document.body.appendChild(bar);
    }
    bar.textContent = '';
    const next = hunt.list[hunt.idx || 0];
    const missing = Math.max(0, hunt.max - hunt.known.length - hunt.found.length);
    const strong = document.createElement('strong');
    strong.textContent = 'Recherche des planètes de ' + hunt.player;
    const info = document.createElement('span');
    info.textContent = ' · système ' + Math.min(hunt.idx || 0, hunt.list.length) + ' / ' + hunt.list.length
      + (hunt.found.length ? ' · trouvée' + (hunt.found.length > 1 ? 's' : '') + ' : ' + hunt.found.map((c) => '[' + c + ']').join(' ') : '')
      + (missing ? ' · encore ' + missing + ' à trouver' : ' · toutes trouvées 🎯');
    bar.append(strong, info);
    if (next && missing) {
      const a = document.createElement('a');
      const [ng, ns] = next.split(':');
      a.href = location.origin + '/game/index.php?page=ingame&component=galaxy&galaxy=' + ng + '&system=' + ns;
      a.textContent = 'Système suivant [' + next + '] →';
      bar.appendChild(a);
    }
    const stop = document.createElement('button');
    stop.type = 'button'; stop.textContent = 'Arrêter';
    stop.addEventListener('click', () => { api.storage.local.remove('hunt'); bar.remove(); });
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
    if (out.length && sig !== readReturns.last) { readReturns.last = sig; send('fleetTimers', { host, fleets: out }); }
  }

  // ------------------------------------------------------------ Mon compte : classe (toutes les pages) et recherches (page Recherche)
  function readAccount() {
    const clsEl = document.querySelector('#characterclass .characterclass, #characterclassbox .characterclass, .characterclass.sprite');
    const c = clsEl ? clsEl.className : '';
    const cls = /warrior/.test(c) ? 'general' : /miner/.test(c) ? 'collector' : /explorer/.test(c) ? 'discoverer' : null;
    const lv = (id) => {
      const li = document.querySelector('[data-technology="' + id + '"]');
      if (!li) return null;
      const el = li.querySelector('.level[data-value], [data-value]');
      const v = el ? el.getAttribute('data-value') : (li.querySelector('.level') || {}).textContent;
      return v == null ? null : num(v);
    };
    const tech = { weapons: lv(109), shield: lv(110), armor: lv(111), combustion: lv(115), impulse: lv(117), hyperspace: lv(118), hyperTech: lv(114), astrophysics: lv(124) };
    const found = Object.keys(tech).filter((k) => tech[k] != null);
    if (!cls && !found.length) return;
    api.storage.local.get('myAccount', (st) => {
      const all = (st && st.myAccount) || {};
      const me = all[host] = all[host] || { tech: {} };
      if (cls) me.cls = cls;
      found.forEach((k) => { me.tech[k] = tech[k]; });
      if (found.length) me.techAt = Date.now();
      api.storage.local.set({ myAccount: all });
    });
  }

  // ------------------------------------------------------------ Démarrage et suivi des changements de page
  readEmpire();
  readAccount();
  const isGalaxy = /galaxy/i.test(component) || !!document.querySelector('#galaxy_input');
  let timer = null;
  new MutationObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      readReturns();
      if (isGalaxy || document.querySelector('#galaxy_input')) { clearTimeout(galaxyTimer); galaxyTimer = setTimeout(decorateGalaxy, 150); }
    }, 400);
  }).observe(document.body, { childList: true, subtree: true });
  readReturns();
  if (isGalaxy) decorateGalaxy();
  api.storage.onChanged.addListener((ch) => { if (ch.spyTable && (isGalaxy || document.querySelector('#galaxy_input'))) decorateGalaxy(); });
})();
