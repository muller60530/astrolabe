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
        const r = byCoords[coords];
        let badge = row.querySelector('.radar-gx');
        if (!r) { if (badge) badge.remove(); return; }
        const loot = RadarCalc.plunder({ metal: r.metal || 0, crystal: r.crystal || 0, deuterium: r.deuterium || 0 }, Infinity, (r.lootPct || 50) / 100).available;
        const clean = r.fleet === 0 && r.defense === 0;
        const ageMin = Math.round((Date.now() - (r.at || 0)) / 60000);
        if (!badge) {
          badge = document.createElement('span');
          badge.className = 'radar-gx';
          (row.querySelector('.cellPlayerName, .playername') || row).appendChild(badge);
        }
        badge.className = 'radar-gx' + (r.attacked ? ' done' : clean ? ' clean' : ' risky');
        badge.textContent = (r.attacked ? '✓ ' : '') + short(loot);
        badge.title = 'Radar : butin ' + short(loot) + ' · rapport de ' + (ageMin < 60 ? ageMin + ' min' : Math.floor(ageMin / 60) + ' h') + (clean ? ' · sans flotte ni défense' : '') + (r.attacked ? ' · déjà attaquée' : '');
        if (window.RadarRaid && !r.attacked) {
          let go = row.querySelector('.radar-gx-go');
          if (!go) { go = document.createElement('a'); go.className = 'radar-gx-go'; go.textContent = '🚀'; badge.after(go); }
          go.href = window.RadarRaid.url(r) || '#';
          go.title = window.RadarRaid.label(r) + ' : page d\'envoi préremplie, tu cliques sur « Envoyer »';
        }
      });
      if (changed) { act[host] = log; api.storage.local.set({ activityLog: act }); }
    });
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

  // ------------------------------------------------------------ Démarrage et suivi des changements de page
  readEmpire();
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
