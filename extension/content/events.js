/*
 * Liste des événements, comme AntiGame :
 *  - E34 : vaisseaux et chargement affichés sous chaque flotte (lus dans l'infobulle du jeu, sans survol) ;
 *  - E02 : abréviations des noms de vaisseaux ;
 *  - CM0 / CM3 : couleur par mission, retours assombris ;
 *  - E01 : résumé au-dessus de la liste (flottes, vaisseaux, ressources en vol) ;
 *  - E13 / E17 : bouton « Rappeler la dernière » (lien de rappel du jeu de la flotte envoyée en dernier), actif après un délai.
 * Lecture de la page seulement ; le rappel est le clic du joueur sur le lien du jeu.
 */
(function () {
  'use strict';
  if (window.__radarEvents) return;
  window.__radarEvents = true;
  const api = globalThis.browser || chrome;
  let UI = {};
  const on = (k) => UI[k] !== false;
  const num = (t) => +String(t || '').replace(/[^\d]/g, '') || 0;
  const short = (n) => n >= 1e9 ? (n / 1e9).toFixed(n >= 1e10 ? 0 : 1).replace('.', ',') + ' Md' : n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace('.', ',') + ' M' : n >= 1e3 ? Math.round(n / 1e3) + ' k' : String(n);

  // Abréviations (E02)
  const ABBR = [[/petit transporteur|small cargo/i, 'PT'], [/grand transporteur|large cargo/i, 'GT'], [/chasseur léger|light fighter/i, 'CLé'], [/chasseur lourd|heavy fighter/i, 'CLo'],
    [/croiseur|cruiser/i, 'CR'], [/vaisseau de bataille|battleship/i, 'VB'], [/traqueur|battlecruiser|interceptor/i, 'TR'], [/bombardier|bomber/i, 'BB'], [/destructeur|destroyer/i, 'DEST'],
    [/étoile de la mort|death ?star|deathstar/i, 'EDLM'], [/faucheur|reaper/i, 'FAU'], [/éclaireur|pathfinder/i, 'ECL'], [/recycleur|recycler/i, 'REC'], [/sonde|probe/i, 'SE'],
    [/vaisseau de colonisation|colonisateur|colony ship/i, 'VC'], [/satellite/i, 'SAT'], [/foreuse|crawler/i, 'FOR']];
  const abbr = (n) => { for (const [rx, a] of ABBR) if (rx.test(n)) return a; return n; };

  // Couleurs par mission (CM0) : proches de celles d'AntiGame
  const COL = { 1: '#e2453c', 2: '#ff7a4d', 3: '#5aa7e8', 4: '#7cc24a', 5: '#b39ddb', 6: '#f2c14e', 7: '#4dd0e1', 8: '#c49a6c', 9: '#ff1744', 13: '#26c6da', 14: '#26c6da', 15: '#9575cd', 18: '#90a4ae', 20: '#9e9e9e' };

  /** Vaisseaux et chargement d'une ligne : infobulle « Détails des flottes » du jeu (td.icon_movement). */
  function details(tr) {
    // Infobulle « Détails des flottes » : data-tooltip-title, ou title tant que le jeu ne l'a pas converti (téléphone)
    const tip = tr.querySelector('td.icon_movement [data-tooltip-title], td.icon_movement_reserve [data-tooltip-title], td.icon_movement [title*="fleetinfo"], td.icon_movement_reserve [title*="fleetinfo"]');
    if (!tip) return null;
    const doc = new DOMParser().parseFromString(tip.getAttribute('data-tooltip-title') || tip.getAttribute('title') || '', 'text/html');
    const ships = [], cargo = {};
    let part = 'ships';
    doc.querySelectorAll('tr').forEach((r) => {
      // En-tête de partie : <th>, ou cellule seule (« Chargement : », selon la version et l'appareil)
      const th = r.querySelector('th'); const cells = r.querySelectorAll('td');
      const head = th || (cells.length === 1 ? cells[0] : null);
      if (head) { const h = head.textContent; if (/charg|cargo|ladung|carga|carico|ressource|resource|rohstoff|recurso/i.test(h)) part = 'cargo'; else if (/vaisseau|ship|schiff|nave|flotte|fleet/i.test(h)) part = 'ships'; return; }
      if (cells.length < 2) return;
      const name = (cells[0].textContent || '').replace(/:\s*$/, '').trim(), v = num((r.querySelector('td.value') || cells[cells.length - 1]).textContent);
      if (!name || !v) return;
      if (part === 'cargo' || /^(m[ée]tal|metal|metall|metallo|cristal|crystal|kristall|cristallo|deut[ée]rium|deuterium|deuterio|nourriture|food|nahrung|alimentos|cibo)\b/i.test(name)) {
        const k = /m[ée]tal|metal/i.test(name) ? 'metal' : /cristal|crystal|kristall/i.test(name) ? 'crystal' : /deut/i.test(name) ? 'deuterium' : /nourrit|food|nahrung/i.test(name) ? 'food' : null;
        if (k) cargo[k] = (cargo[k] || 0) + v;
      } else ships.push([name, v]);
    });
    return { ships, cargo };
  }


  // Recycleurs en route (mission 8, aller) : retenus pour les rapports de combat (« En route · arrivée dans … »)
  function saveHarvest(list) {
    if (!list.length) return;
    const key = list.map((x) => x.c + '@' + x.at).join(',');
    if (key === window.__radarHarvKey) return;
    window.__radarHarvKey = key;
    api.storage.local.get('harvestRoute', (o) => {
      const all = (o && o.harvestRoute) || {}; const mine = all[location.host] || {};
      for (const k in mine) if (mine[k].at < Date.now() - 60e3) delete mine[k];
      // Plusieurs flottes vers le même champ : recycleurs additionnés, première arrivée retenue
      const by = {};
      list.forEach((x) => { const b = by[x.c] || (by[x.c] = { at: x.at, n: 0, src: 'events' }); b.n += x.n || 0; b.at = Math.min(b.at, x.at); });
      for (const c in by) mine[c] = by[c];
      all[location.host] = mine; api.storage.local.set({ harvestRoute: all });
    });
  }
  function decorate() {
    const table = document.getElementById('eventContent');
    if (!table) return;
    const rows = [...table.querySelectorAll('tr.eventFleet, tr.allianceAttack')];
    const harv = [];
    const total = { fleets: 0, ships: 0, metal: 0, crystal: 0, deuterium: 0, back: 0 };
    rows.forEach((tr) => {
      const m = +tr.getAttribute('data-mission-type') || 0, back = tr.getAttribute('data-return-flight') === 'true';
      // Couleur et retours assombris
      tr.classList.toggle('radar-ev-back', on('ev.colors') && back);
      if (on('ev.colors') && COL[m]) tr.style.setProperty('--rg-ev', COL[m]); else tr.style.removeProperty('--rg-ev');
      tr.classList.toggle('radar-ev-col', on('ev.colors') && !!COL[m]);
      if (!tr.classList.contains('eventFleet')) return;
      enemyLink(tr, back);
      if (m === 8 && !back) {
        const dc = /(\d+:\d+:\d+)/.exec((tr.querySelector('td.destCoords') || {}).textContent || ''), at = (+tr.getAttribute('data-arrival-time') || 0) * 1000;
        const dd = details(tr); const n = dd ? dd.ships.filter(([nm]) => /recycl/i.test(nm)).reduce((a, [, v]) => a + v, 0) : 0;
        if (dc && at > Date.now()) harv.push({ c: dc[1], at, n });
      }
      const d = details(tr);
      const own = !!tr.querySelector('td.countDown .friendly') || /propre|own|eigene/i.test(((tr.querySelector('td.missionFleet img') || {}).getAttribute ? tr.querySelector('td.missionFleet img').getAttribute('data-tooltip-title') : '') || '');
      if (d && own) {
        total.fleets++; if (back) total.back++;
        d.ships.forEach(([, v]) => { total.ships += v; });
        ['metal', 'crystal', 'deuterium'].forEach((k) => { total[k] += d.cargo[k] || 0; });
      }
      // Détail sous la ligne (E34)
      let sub = tr.nextElementSibling && tr.nextElementSibling.classList.contains('radar-ev-sub') ? tr.nextElementSibling : null;
      if (!on('ev.details') || !d || (!d.ships.length && !Object.keys(d.cargo).length)) { if (sub) sub.remove(); return; }
      const txt = d.ships.map(([n, v]) => v.toLocaleString('fr-FR') + ' ' + (on('ev.abbr') ? abbr(n) : n)).join(' · ');
      const res = ['metal', 'crystal', 'deuterium'].filter((k) => d.cargo[k]).map((k) => ({ metal: 'M ', crystal: 'C ', deuterium: 'D ' })[k] + short(d.cargo[k])).join('  ');
      const key = txt + '|' + res;
      if (sub && sub.dataset.k === key) return;
      if (!sub) { sub = document.createElement('tr'); sub.className = 'radar-ev-sub'; tr.after(sub); }
      sub.dataset.k = key;
      sub.classList.toggle('radar-ev-back', tr.classList.contains('radar-ev-back'));
      if (COL[m] && on('ev.colors')) sub.style.setProperty('--rg-ev', COL[m]);
      const td = document.createElement('td'); td.colSpan = tr.children.length || 12;
      const a = document.createElement('span'); a.className = 'rg-ships'; a.textContent = txt;
      const b = document.createElement('span'); b.className = 'rg-cargo'; b.textContent = res;
      td.append(a, b); sub.replaceChildren(td);
    });
    saveHarvest(harv);

    summary(table, total);
    recallLast(table);
  }

  // Nom de vaisseau (infobulle du jeu, toutes langues) → identifiant, pour préremplir la flotte du calculateur
  const SHIP_ID = [[/petit transporteur|small cargo|kleiner transporter|nave peque/i, 202], [/grand transporteur|large cargo|gro(ß|ss)er transporter|nave grande/i, 203],
    [/chasseur l[ée]ger|light fighter|leichter j[äa]ger|cazador ligero/i, 204], [/chasseur lourd|heavy fighter|schwerer j[äa]ger|cazador pesado/i, 205],
    [/croiseur|cruiser|kreuzer(?!.*schlacht)|crucero/i, 206], [/vaisseau de bataille|battleship|schlachtschiff|nave de batalla/i, 207],
    [/traqueur|battlecruiser|schlachtkreuzer|acorazado/i, 215], [/bombardier|bomber|bombardero/i, 211], [/destructeur|destroyer|zerst[öo]rer|destructor/i, 213],
    [/[ée]toile de la mort|death ?star|todesstern|estrella de la muerte/i, 214], [/faucheur|reaper|reaper|segador/i, 218], [/[ée]claireur|pathfinder|pathfinder|explorador/i, 219],
    [/recycleur|recycler|recycler|reciclador/i, 209], [/sonde|probe|spionagesonde|sonda/i, 210], [/colonisation|colony ship|kolonieschiff|colonizador/i, 208]];
  const shipId = (n) => { for (const [rx, id] of SHIP_ID) if (rx.test(n)) return id; return 0; };
    // Flotte ennemie : bouton ⏱ qui ouvre le calculateur de temps de vol du site (sa vitesse, son départ, son retour chez lui).
  // « Vue pour la première fois » = première fois que l'extension a vu la ligne pendant une session (sinon inconnue).
  let SITE = 'https://radargalactique.com';
  api.storage.local.get('settings', (st) => { if (st && st.settings && st.settings.server) SITE = String(st.settings.server).replace(/\/$/, ''); });
  const SEEN_KEY = 'radarEvSeen';
  let seenMap = {}; try { seenMap = JSON.parse(localStorage.getItem(SEEN_KEY) || '{}'); } catch (e) {}
  const pageStart = Date.now();
  function enemyLink(tr, back) {
    const hostile = !!tr.querySelector('td.countDown .hostile, td.countDown.hostile, .hostile');
    let a = tr.querySelector('a.radar-ev-time');
    if (!on('ev.enemyTime') || !hostile || back) { if (a) a.remove(); return; }
    const id = (tr.id || '').replace(/\D/g, '');
    const arr = (+tr.getAttribute('data-arrival-time') || 0) * 1000;
    if (!id || !arr) return;
    // Ligne déjà là au chargement de la page : départ inconnu ; apparue ensuite : départ ≈ maintenant
    if (!seenMap[id]) {
      seenMap[id] = Date.now() - pageStart > 5000 ? Date.now() : -1;
      const ks = Object.keys(seenMap); if (ks.length > 300) ks.slice(0, ks.length - 300).forEach((x) => { delete seenMap[x]; });
      try { localStorage.setItem(SEEN_KEY, JSON.stringify(seenMap)); } catch (e) {}
    }
    const coords = (sel) => ((tr.querySelector(sel) || {}).textContent || '').replace(/[[\]\s]/g, '');
    const from = coords('td.coordsOrigin'), to = coords('td.destCoords');
    if (!from || !to) return;
    const who = (tr.querySelector('td.sendMail a[data-playername]') || {}).getAttribute ? (tr.querySelector('td.sendMail a[data-playername]').getAttribute('data-playername') || '') : '';
    const q = new URLSearchParams({ en: '1', from, to, arr: String(arr) });
    if (seenMap[id] > 0) q.set('seen', String(seenMap[id]));
    const det = details(tr);
    if (det && det.ships.length) { const f = det.ships.map(([n, v]) => [shipId(n), v]).filter(([i, v]) => i && v > 0).map(([i, v]) => i + ':' + v).join(','); if (f) q.set('f', f); }
    if (who) q.set('name', who);
    const href = SITE + '/outils/temps-de-vol#' + q.toString();
    if (!a) {
      a = document.createElement('a'); a.className = 'radar-ev-time'; a.target = '_blank'; a.rel = 'noopener'; a.textContent = '⏱';
      a.title = 'Radar Galactique : sa vitesse, son départ et son retour chez lui (calculateur de temps de vol)';
      const cell = tr.querySelector('td.destCoords') || tr.lastElementChild;
      cell.appendChild(a);
    }
    if (a.href !== href) a.href = href;
  }

  // Résumé (E01)
  function summary(table, t) {
    let box = document.getElementById('radar-ev-summary');
    if (!on('ev.summary') || !t.fleets) { if (box) box.remove(); return; }
    if (!box) { box = document.createElement('div'); box.id = 'radar-ev-summary'; table.before(box); }
    const k = JSON.stringify(t);
    if (box.dataset.k === k) return;
    box.dataset.k = k;
    box.textContent = '';
    const item = (l, v, c) => { const s = document.createElement('span'); s.innerHTML = '<i>' + l + '</i> <b' + (c ? ' class="' + c + '"' : '') + '>' + v + '</b>'; return s; };
    box.append(item('Mes flottes', t.fleets + (t.back ? ' (' + t.back + ' au retour)' : '')), item('Vaisseaux', t.ships.toLocaleString('fr-FR')),
      item('En vol', 'M ' + short(t.metal) + ' · C ' + short(t.crystal) + ' · D ' + short(t.deuterium), 'res'));
  }

  // « Rappeler la dernière » (E13/E17) : la flotte de numéro le plus élevé = la dernière envoyée ; bouton actif après 3 s
  function recallLast(table) {
    let btn = document.getElementById('radar-ev-recall');
    const links = [...table.querySelectorAll('a.recallFleet[data-fleet-id]')];
    // @strict-add if (btn) btn.remove(); return;   // version officielle : pas de bouton qui clique le rappel du jeu
    if (!on('ev.recallLast') || !links.length) { if (btn) btn.remove(); return; }
    const last = links.reduce((a, b) => (+b.getAttribute('data-fleet-id') > +a.getAttribute('data-fleet-id') ? b : a));
    const tr = last.closest('tr');
    const label = tr ? ((tr.querySelector('td.destCoords') || {}).textContent || '').trim() : '';
    if (!btn) {
      btn = document.createElement('button'); btn.type = 'button'; btn.id = 'radar-ev-recall';
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        if (btn.disabled) return;
        const a = document.querySelector('#eventContent a.recallFleet[data-fleet-id="' + btn.dataset.fleet + '"]');
        /*@strict-remove*/if (a) a.click();/*@strict-end*/
      });
      (document.getElementById('radar-ev-summary') || table).before(btn);
    }
    if (btn.dataset.fleet === last.getAttribute('data-fleet-id')) return;
    btn.dataset.fleet = last.getAttribute('data-fleet-id');
    btn.textContent = 'Rappeler la dernière ' + label;
    btn.title = 'Clique le lien de rappel du jeu de la dernière flotte envoyée (n° ' + btn.dataset.fleet + '). Actif après 3 secondes, pour éviter un clic par erreur.';
    btn.disabled = true; setTimeout(() => { btn.disabled = false; }, 3000);
  }

  api.storage.local.get('inPageUI', (s) => { UI = (s && s.inPageUI) || {}; decorate(); });
  api.storage.onChanged.addListener((ch) => { if (ch.inPageUI) { UI = ch.inPageUI.newValue || {}; document.querySelectorAll('.radar-ev-sub').forEach((x) => x.remove()); decorate(); } });
  let t = null;
  // Seulement quand des lignes d'événements arrivent ou partent : les comptes à rebours changent chaque seconde
  // (sinon tout était redessiné à chaque tic, et la page sautait)
  const isEv = (n) => n.nodeType === 1 && !(n.classList.contains('radar-ev-sub') || n.id === 'radar-ev-summary' || n.id === 'radar-ev-recall')
    && (n.matches('tr.eventFleet, tr[id^="eventRow"], #eventContent, #eventListWrap, #eventboxContent, table#eventContent') || (n.querySelector && n.querySelector('tr.eventFleet, tr[id^="eventRow"]')));
  new MutationObserver((muts) => {
    if (!muts.some((m) => [...m.addedNodes].some(isEv) || [...m.removedNodes].some(isEv))) return;
    clearTimeout(t); t = setTimeout(decorate, 300);
  }).observe(document.body, { childList: true, subtree: true });
})();
