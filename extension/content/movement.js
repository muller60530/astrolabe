/*
 * Page « Mouvements de flotte » (component=movement), comme AntiGame (E10 / E11 / E13) :
 *  - détail de chaque flotte (vaisseaux, chargement) lu dans le tableau caché du jeu (#bl<id>, même contenu que l'infobulle),
 *    affiché à la place de la piste animée ;
 *  - couleur par mission, retours assombris ;
 *  - « Retour si rappel maintenant » : heure d'arrivée si on rappelait la flotte à l'instant (aller en cours) ;
 *  - nom de la cible après la mission ;
 *  - « Rappeler la dernière » à côté des compteurs de flottes (lien de rappel du jeu de la dernière flotte envoyée),
 *    actif après 0,8 s de survol comme AntiGame, pour éviter un clic par erreur.
 * Lecture de la page ; le rappel est un clic du joueur sur le lien du jeu.
 */
(function () {
  'use strict';
  if (window.__radarMovement || !/[?&]component=movement/.test(location.search)) return;
  window.__radarMovement = true;
  const api = globalThis.browser || chrome;
  let UI = {};
  const on = (k) => UI[k] !== false;
  const num = (t) => +String(t || '').replace(/[^\d]/g, '') || 0;
  const short = (n) => n >= 1e9 ? (n / 1e9).toFixed(n >= 1e10 ? 0 : 1).replace('.', ',') + ' Md' : n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace('.', ',') + ' M' : n >= 1e3 ? Math.round(n / 1e3) + ' k' : String(n);
  const COL = { 1: '#e2453c', 2: '#ff7a4d', 3: '#5aa7e8', 4: '#7cc24a', 5: '#b39ddb', 6: '#f2c14e', 7: '#4dd0e1', 8: '#c49a6c', 9: '#ff1744', 13: '#26c6da', 14: '#26c6da', 15: '#9575cd', 18: '#90a4ae' };
  const ABBR = [[/petit transporteur|small cargo/i, 'PT'], [/grand transporteur|large cargo/i, 'GT'], [/chasseur léger|light fighter/i, 'CLé'], [/chasseur lourd|heavy fighter/i, 'CLo'],
    [/croiseur|cruiser/i, 'CR'], [/vaisseau de bataille|battleship/i, 'VB'], [/traqueur|battlecruiser|interceptor/i, 'TR'], [/bombardier|bomber/i, 'BB'], [/destructeur|destroyer/i, 'DEST'],
    [/étoile de la mort|death ?star/i, 'EDLM'], [/faucheur|reaper/i, 'FAU'], [/éclaireur|pathfinder/i, 'ECL'], [/recycleur|recycler/i, 'REC'], [/sonde|probe/i, 'SE'], [/colonis/i, 'VC']];
  const abbr = (n) => { for (const [rx, a] of ABBR) if (rx.test(n)) return a; return n; };
  const tipText = (el) => el ? (el.getAttribute('data-tooltip-title') || el.getAttribute('title') || '') : '';
  /** « …| 23.12.2026<br>14:12:01 » → Date (heure du jeu, prise comme heure locale) */
  const tipDate = (t) => { const m = /(\d{2})\.(\d{2})\.(\d{4})\D+(\d{2}):(\d{2}):(\d{2})/.exec(String(t).replace(/<br\s*\/?>/gi, ' ')); return m ? new Date(+m[3], +m[2] - 1, +m[1], +m[4], +m[5], +m[6]) : null; };

  /** Tableau de détail du jeu (même contenu que l'infobulle « Détails des flottes ») → vaisseaux et chargement */
  function details(fleet, id) {
    let table = document.getElementById('bl' + id);
    if (!table) {
      const t = fleet.querySelector('[data-tooltip-title*="fleetinfo"], .tooltipHTML[title*="fleetinfo"]');
      if (t) table = new DOMParser().parseFromString(tipText(t), 'text/html').querySelector('table');
    }
    if (!table) return null;
    const ships = [], cargo = {};
    let part = 'ships';
    table.querySelectorAll('tr').forEach((r) => {
      // En-tête de partie : <th>, ou cellule seule (« Chargement : », selon la version et l'appareil)
      const th = r.querySelector('th'); const cells = r.querySelectorAll('td');
      const head = th || (cells.length === 1 ? cells[0] : null);
      if (head) { const h = head.textContent; if (/charg|cargo|ladung|carga|carico|ressource|resource|rohstoff|recurso/i.test(h)) part = 'cargo'; else if (/vaisseau|ship|schiff|nave|flotte|fleet/i.test(h)) part = 'ships'; return; } if (cells.length < 2) return;
      const name = (cells[0].textContent || '').replace(/:\s*$/, '').trim(), v = num((r.querySelector('td.value') || cells[cells.length - 1]).textContent);
      if (!name || !v) return;
      if (part === 'cargo' || /^(m[ée]tal|metal|metall|metallo|cristal|crystal|kristall|cristallo|deut[ée]rium|deuterium|deuterio|nourriture|food|nahrung|alimentos|cibo)\b/i.test(name)) { const k = /m[ée]tal|metal/i.test(name) ? 'M' : /cristal|crystal|kristall/i.test(name) ? 'C' : /deut/i.test(name) ? 'D' : /nourrit|food/i.test(name) ? 'N' : null; if (k) cargo[k] = (cargo[k] || 0) + v; }
      else ships.push([name, v]);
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
    const fleets = [...document.querySelectorAll('.fleetDetails[id^="fleet"]')];
    if (!fleets.length) return;
    let lastId = 0, lastEl = null;
    // Totaux en vol (chaque flotte n'apparaît qu'une fois sur cette page, aller ou retour)
    const tot = { M: 0, C: 0, D: 0, N: 0, ships: 0, n: 0, back: 0 };
    const harv = [];
    fleets.forEach((f) => {
      const id = num(f.id), m = +f.getAttribute('data-mission-type') || 0;
      const back = f.getAttribute('data-return-flight') === '1' || f.getAttribute('data-return-flight') === 'true';
      if (on('mv.colors')) { f.style.setProperty('--rg-mv', COL[m] || '#6f9fc8'); f.classList.add('radar-mv-col'); } else f.classList.remove('radar-mv-col');
      f.classList.toggle('radar-mv-back', on('mv.colors') && back);
      if (!back && id > lastId && f.querySelector('.reversal .icon_link, .reversal a')) { lastId = id; lastEl = f; }
      if (m === 8 && !back) {
        const dc = /(\d+:\d+:\d+)/.exec((f.querySelector('.destinationCoords') || {}).textContent || ''), at = (+f.getAttribute('data-arrival-time') || 0) * 1000;
        const dd = details(f, id); const n = dd ? dd.ships.filter(([nm]) => /recycl/i.test(nm)).reduce((a, [, v]) => a + v, 0) : 0;
        if (dc && at > Date.now()) harv.push({ c: dc[1], at, n });
      }
      // Détail des vaisseaux et du chargement
      let box = f.querySelector('.radar-mv-detail');
      const d0 = details(f, id);
      if (d0) { tot.n++; if (back) tot.back++; ['M', 'C', 'D', 'N'].forEach((k) => { tot[k] += d0.cargo[k] || 0; }); d0.ships.forEach(([, v]) => { tot.ships += v; }); }
      const d = on('mv.details') ? d0 : null;
      if (!d || (!d.ships.length && !Object.keys(d.cargo).length)) { if (box) box.remove(); f.classList.remove('radar-mv-hasdetail'); }
      else if (!box) {
        box = document.createElement('div'); box.className = 'radar-mv-detail';
        const s = document.createElement('div'); s.className = 'rg-s'; s.textContent = d.ships.map(([n, v]) => v.toLocaleString('fr-FR') + ' ' + (on('mv.abbr') ? abbr(n) : n)).join(' · ');
        const c = document.createElement('div'); c.className = 'rg-c'; c.textContent = ['M', 'C', 'D', 'N'].filter((k) => d.cargo[k]).map((k) => k + ' ' + short(d.cargo[k])).join('  ') || 'sans chargement';
        box.append(s, c);
        const route = f.querySelector('.starStreak .route') || f.querySelector('.starStreak');
        if (route && route.parentNode) route.parentNode.insertBefore(box, route); else f.append(box);
        f.classList.add('radar-mv-hasdetail');
      }
      // Nom de la cible après la mission
      if (on('mv.target') && !f.querySelector('.radar-mv-target')) {
        const dc = f.querySelector('.destinationCoords');
        const name = dc ? tipText(dc.querySelector('[data-tooltip-title], [title]') || dc).replace(/<[^>]+>/g, ' ').split('|')[0].trim() : '';
        const mis = f.querySelector('.mission');
        if (name && mis && name.length < 60) { const sp = document.createElement('span'); sp.className = 'radar-mv-target'; sp.textContent = name; mis.after(sp); }
      }
      // Retour si on rappelait maintenant (aller en cours) : arrivée = maintenant + temps déjà parcouru
      if (on('mv.reversal') && !back && !f.querySelector('.radar-mv-rev')) {
        const dep = tipDate(tipText(f.querySelector('.starStreak .origin img, .starStreak .origin [data-tooltip-title], .origin img')));
        if (dep) { const sp = document.createElement('span'); sp.className = 'radar-mv-rev'; sp.dataset.dep = String(dep.getTime()); sp.title = 'Heure de retour si tu rappelles la flotte maintenant'; f.append(sp); }
      }
    });
    saveHarvest(harv);

    // Bandeau « En vol » : ressources transportées et vaisseaux, toutes flottes confondues
    let sum = document.getElementById('radar-mv-sum');
    if (!on('mv.summary') || !tot.n) { if (sum) sum.remove(); }
    else {
      const host = document.querySelector('.fleetStatus') || document.querySelector('#movement') || fleets[0].parentNode;
      if (!sum) { sum = document.createElement('div'); sum.id = 'radar-mv-sum'; if (host.classList && host.classList.contains('fleetStatus')) host.after(sum); else fleets[0].before(sum); }
      const msu = tot.M + tot.C * 1.5 + tot.D * 3;
      const key = [tot.M, tot.C, tot.D, tot.N, tot.ships, tot.n].join('|');
      if (sum.dataset.k !== key) {
        sum.dataset.k = key;
        sum.textContent = '';
        const add = (lbl, val, cls) => { const x = document.createElement('span'); x.className = 'rg-it' + (cls ? ' ' + cls : ''); const a = document.createElement('b'); a.textContent = val; x.append(lbl + ' ', a); sum.appendChild(x); };
        const t = document.createElement('strong'); t.textContent = 'En vol'; sum.appendChild(t);
        add('Métal', short(tot.M), 'rg-m'); add('Cristal', short(tot.C), 'rg-c'); add('Deutérium', short(tot.D), 'rg-d');
        if (tot.N) add('Nourriture', short(tot.N));
        add('Total', short(msu) + ' MSU', 'rg-t');
        add('Vaisseaux', short(tot.ships));
        add('Flottes', tot.n + (tot.back ? ' (' + tot.back + ' au retour)' : ''));
        sum.title = 'Ressources transportées par toutes tes flottes en mouvement (valeur : métal 1, cristal 1,5, deutérium 3).';
      }
    }
    // « Rappeler la dernière »
    let btn = document.getElementById('radar-mv-recall');
    const slots = document.querySelector('.fleetStatus .fleetSlots') || document.querySelector('.fleetStatus');
    // @strict-add const noRecall = true;   // version officielle : pas de bouton qui clique le rappel du jeu
    if (!on('mv.recallLast') || typeof noRecall !== 'undefined' || !lastEl || !slots) { if (btn) btn.remove(); }
    else {
      if (!btn) {
        btn = document.createElement('a'); btn.id = 'radar-mv-recall'; btn.href = 'javascript:void(0)';
        let tm = null;
        btn.addEventListener('mouseenter', () => { tm = setTimeout(() => btn.classList.add('ready'), 800); });
        btn.addEventListener('mouseleave', () => { clearTimeout(tm); btn.classList.remove('ready'); });
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          if (!btn.classList.contains('ready')) return;
          const f = document.getElementById('fleet' + btn.dataset.id);
          const a = f && f.querySelector('.reversal .icon_link, .reversal a');
          /*@strict-remove*/if (a) a.click();/*@strict-end*/
        });
        slots.after(btn);
      }
      btn.dataset.id = String(lastId);
      const dest = ((lastEl.querySelector('.destinationCoords') || {}).textContent || '').trim();
      btn.textContent = '↩ Rappeler la dernière ' + dest;
      btn.title = 'Laisse la souris dessus un instant, puis clique : rappelle la dernière flotte envoyée (lien de rappel du jeu).';
    }
  }
  // Horloge des heures de retour en cas de rappel
  setInterval(() => {
    document.querySelectorAll('.radar-mv-rev').forEach((sp) => {
      const t = new Date(2 * Date.now() - +sp.dataset.dep);
      sp.textContent = 'retour si rappel : ' + t.toLocaleTimeString('fr-FR') + (t.toDateString() !== new Date().toDateString() ? ' (' + t.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }) + ')' : '');
    });
  }, 500);

  api.storage.local.get('inPageUI', (s) => { UI = (s && s.inPageUI) || {}; decorate(); });
  api.storage.onChanged.addListener((ch) => { if (ch.inPageUI) { UI = ch.inPageUI.newValue || {}; document.querySelectorAll('.radar-mv-detail, .radar-mv-target, .radar-mv-rev').forEach((x) => x.remove()); decorate(); } });
  let t = null;
  new MutationObserver((muts) => {
    if (muts.every((m) => [...m.addedNodes, ...m.removedNodes].every((n) => n.nodeType !== 1 || /radar-mv/.test(n.className || '') || n.id === 'radar-mv-recall'))) return;
    clearTimeout(t); t = setTimeout(decorate, 300);
  }).observe(document.body, { childList: true, subtree: true });
})();
