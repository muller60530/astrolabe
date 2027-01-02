/*
 * Alerte d'attaque : lit ce que le jeu affiche déjà, sans rien lui demander.
 *
 * Sources, toutes déjà présentes dans la page ouverte par le joueur :
 *  - l'indicateur d'attaque en haut de page (#attack_alert), que le jeu met à jour lui-même ;
 *  - la liste des événements (lignes tr.eventFleet), quand elle est affichée ;
 *  - page Orion : les cartes de mission d'anomalie attaquées (.anomalyMission.hasIncomingAttack, .enemyAlert).
 *
 * L'extension n'envoie aucune requête au jeu, ne recharge pas la page, ne clique sur rien et ne lance aucune flotte.
 * Rien ne part vers Radar Galactique : l'alerte reste dans le navigateur (notification, son, bandeau).
 * Limite assumée : sans onglet du jeu ouvert, pas d'alerte ; l'alerte arrive quand le jeu rafraîchit sa liste.
 */
(function () {
  'use strict';
  if (window.__radarAlerts) return;
  window.__radarAlerts = true;
  const api = globalThis.browser || chrome;

  // Missions hostiles : 1 attaque, 2 attaque groupée, 9 destruction de lune ; 6 espionnage (en option).
  const HOSTILE = new Set(['1', '2', '9']);
  const SPY = '6';
  // Missions d'anomalie (Projet Orion) : reconnues au titre de la mission, en plusieurs langues.
  const ANOMALY_RX = /anomal|orion|voyage|journey|reise|viaje|viaggio/i;
  const SPY_RX = /espion|spy|spionage|espionaje|spia/i;
  const S = { alerts: true, sound: true, spy: false, orionPoll: false, orionPollMin: 3, anomPlanet: true, anomPoll: false, anomPollMin: 5, anomAll: false, dfWatch: true, dfMin: 2, repeat: true, repeatMin: 1 };
  let anomalies = {};      // coordonnées → heure de fin connue (ms) de nos flottes en mission d'anomalie
  const seen = new Set(JSON.parse(sessionStorage.getItem('rg-alerted') || '[]'));

  const send = (type, payload) => { try { api.runtime.sendMessage({ type, payload }, () => void api.runtime.lastError); } catch (e) { /* extension rechargée */ } };

  const coordsIn = (el) => { const m = el && /(\d{1,2}):(\d{1,3}):(\d{1,2})/.exec(el.textContent || ''); return m ? m[1] + ':' + m[2] + ':' + m[3] : null; };
  function readRow(tr) {
    const cd = tr.querySelector('td.countDown');
    const mission = tr.getAttribute('data-mission-type');
    const icon = tr.querySelector('td.missionFleet img');
    // Le jeu met « Flotte ennemie | Espionner » dans data-tooltip-title (relevé sur une vraie page, 22/12/2026)
    const title = [icon && icon.getAttribute('data-tooltip-title'), icon && icon.getAttribute('title'), icon && icon.getAttribute('alt'), tr.querySelector('td.missionFleet') && tr.querySelector('td.missionFleet').getAttribute('title')].filter(Boolean).join(' ');
    const cls = [cd && cd.className, ...[...(cd ? cd.querySelectorAll('span') : [])].map((x) => x.className), tr.className].join(' ');
    return {
      id: tr.id || '',
      mission,
      arrival: (+tr.getAttribute('data-arrival-time') || 0) * 1000,
      returning: tr.getAttribute('data-return-flight') === 'true',
      // Hostilité : classe du compteur (le jeu la met sur le span dans td.countDown) ou titre « Flotte ennemie »
      hostile: /\bhostile\b/.test(cls) || /ennemi|hostile|enemy|feindlich|enemig|nemic/i.test(title),
      friendly: /\bfriendly\b/.test(cls),
      origin: coordsIn(tr.querySelector('td.coordsOrigin')),
      dest: coordsIn(tr.querySelector('td.destCoords')),
      destName: ((tr.querySelector('td.destFleet') || {}).textContent || '').trim().slice(0, 40),
      destMoon: !!tr.querySelector('td.destFleet .moon, td.destFleet figure.moon, td.destFleet .planetIcon.moon'),
      title
    };
  }

  /** Nos missions d'anomalie en cours : servent à dire « ta flotte en anomalie » plutôt que « ta planète ». */
  function learnAnomalies(rows) {
    let changed = false;
    const now = Date.now();
    for (const r of rows) {
      if (r.hostile || !r.dest || !ANOMALY_RX.test(r.title)) continue;
      if (!r.returning && (!anomalies[r.dest] || anomalies[r.dest] < r.arrival + 6 * 3600e3)) { anomalies[r.dest] = r.arrival + 6 * 3600e3; changed = true; }
      if (r.returning && anomalies[r.dest]) { delete anomalies[r.dest]; changed = true; }
    }
    for (const k in anomalies) if (anomalies[k] < now) { delete anomalies[k]; changed = true; }
    if (changed) api.storage.local.set({ anomalies });
    // Anomalies de nos missions en cours (« Visiter anomalie ») : ajoutées au répertoire pour la surveillance
    // « planète apparue devant une anomalie libre », même sans passage en galaxie ni dans le scanner
    // Fin de chaque mission = arrivée du retour (R) ; tant qu'elle n'est pas passée, l'anomalie est « en cours »
    const dests = {};
    // Une flotte sur le retour = mission finie : l'anomalie n'est plus la nôtre
    for (const r of rows) if (!r.hostile && r.dest && String(r.mission) === '14' && !r.returning) {
      const d = dests[r.dest] || (dests[r.dest] = { r, until: 0 });
      d.until = Math.max(d.until, (r.arrival || now) + (r.returning ? 0 : 3600e3));
    }
    const keys = Object.keys(dests);
    const sig = keys.map((k) => k + '@' + Math.round(dests[k].until / 60000)).join('|');
    if (keys.length && sig !== learnAnomalies.last) {
      learnAnomalies.last = sig;
      api.storage.local.get('anomalyDir', (st) => {
        const all = (st && st.anomalyDir) || {}, mine = Object.assign({}, all[host]);
        keys.forEach((k) => {
          if (!mine[k]) mine[k] = { t: now, lvl: 0, lc: '', pvp: false, stars: 0, name: (dests[k].r.destName || '').replace(/\.{3}$/, '').slice(0, 40), exp: null, act: '', src: 'mission' };
          mine[k].mission = dests[k].until;
        });
        all[host] = mine; api.storage.local.set({ anomalyDir: all });
      });
    }
  }

  function alertOnce(key, info) {
    if (seen.has(key)) return;
    info = Object.assign({ key }, info);
    seen.add(key);
    try { sessionStorage.setItem('rg-alerted', JSON.stringify([...seen].slice(-200))); } catch (e) {}
    send('attackAlert', Object.assign({ at: Date.now(), host: location.host }, info));
    banner(info);
    if (S.sound) beep(info.kind === 'spy' || info.kind === 'anomPlanet' || info.kind === 'df' ? 1 : 3);
    if (RINGS(info)) startRing(info);
    flashTitle(info.kind === 'spy' ? 'Espionnage' : info.kind === 'anomPlanet' ? 'Anomalie' : info.kind === 'df' ? 'Débris' : 'Attaque');
  }

  /**
   * Page Orion : une attaque de joueur sur une mission d'anomalie n'apparaît PAS dans la liste des événements.
   * Le jeu la montre seulement sur la carte de mission : .anomalyMission.hasIncomingAttack, avec un
   * span.enemyAlert.incoming (data-leftover = secondes avant l'arrivée ; infobulle : heure, vaisseaux).
   * Les vagues de monstres (npcFleet) ne sont pas des attaques de joueurs : ignorées. (Relevé sur une vraie page, 23/12/2026.)
   */
  // Menaces vues sur la page Orion, gardées dans le navigateur : on les signale ensuite sur TOUTES les pages du jeu
  // (vue générale comprise), où le jeu, lui, n'affiche rien — ni dans la liste des événements ni dans l'indicateur.
  let threats = [];   // [{ id, name, dest, arrival (ms), kind, ships }]
  const host = location.host;
  const onOrion = () => !!document.querySelector('.anomalyMission');
  const loadedAt = (performance && performance.timeOrigin) || Date.now();
  function scanOrion(doc, t0) {
    doc = doc || document;
    if (doc === document && !onOrion()) return;
    const base = t0 || loadedAt;
    const found = [];
    const cards = doc.querySelectorAll('.anomalyMission');
    cards.forEach((card) => {
      const id = card.getAttribute('data-space-object-id') || '';
      const name = ((card.querySelector('.missionNameText') || {}).textContent || 'Anomalie').replace(/\s+/g, ' ').trim();
      const coords = [...card.querySelectorAll('.missionRouteLabels .nodeCoords')].map((a) => (a.textContent || '').trim());
      // Flottes ennemies vers cette mission (détails de la carte, même repliés) : heure, vaisseaux
      const rows = [...card.querySelectorAll('.fleetEventRow.enemy')];
      rows.forEach((r, i) => {
        const tm = r.querySelector('.feTimer[data-seconds]');
        const arrival = tm ? base + (+tm.getAttribute('data-seconds') || 0) * 1000 : 0;
        const clock = ((r.querySelector('.feClock') || {}).textContent || '').replace(/\s+/g, '');
        const ships = [...r.querySelectorAll('.fleetTooltipRow')].map((x) => [((x.querySelector('.fleetTooltipName') || {}).textContent || '').replace(/\s+/g, ' ').trim(), ((x.querySelector('.fleetTooltipCount') || {}).textContent || '').replace(/\s+/g, '')])
          .filter((x) => x[0] && !/^(vaisseaux|ships|schiffe|naves|navi)$/i.test(x[0]));
        // Mission : icône du jeu dans la ligne (feMission). cd360bcc… = Attaquer (relevé 23/12/2026 : une sonde envoyée
        // en attaque porte cette icône). À défaut d'icône connue : espionnage si la flotte n'a que des sondes.
        const icon = ((r.querySelector('.feMission img') || {}).getAttribute ? r.querySelector('.feMission img').getAttribute('src') : '') || '';
        const iconTitle = ((r.querySelector('.feMission img') || {}).getAttribute ? (r.querySelector('.feMission img').getAttribute('title') || r.querySelector('.feMission img').getAttribute('alt') || '') : '');
        const attackIcon = /cd360bccfc35b10966323c56ca8aac/.test(icon) || /attaq|attack|angriff|ataque|attacco/i.test(iconTitle);
        const spyIcon = /espion|spy|spionage|espionaje|spia/i.test(iconTitle);
        const spy = !attackIcon && (spyIcon || (ships.length > 0 && ships.every((x) => /sonde|probe|spionage|espionaje|spia/i.test(x[0]))));
        const dest = (((r.querySelector('.feDest .feCoords') || {}).textContent || '').replace(/[[\]\s]/g, '')) || coords[1] || '';
        const origin = (((r.querySelector('.feOrigin .feCoords') || {}).textContent || '').replace(/[[\]\s]/g, ''));
        found.push({ id: 'orion-' + id + '-' + (clock || i), name, dest, origin, arrival, kind: spy ? 'spy' : 'attack', ships: ships.map((x) => x[1] + ' ' + x[0]).join(', ') });
      });
      // Carte marquée attaquée sans détail lisible : alerte quand même, avec le compte à rebours de l'icône
      if (!rows.length && (card.classList.contains('hasIncomingAttack') || card.querySelector('.enemyAlert'))) {
        const al = card.querySelector('.enemyAlert');
        const left = al ? +al.getAttribute('data-leftover') || 0 : 0;
        found.push({ id: 'orion-' + id + '-' + Math.round((Date.now() + left * 1000) / 60000), name, dest: coords[1] || '', origin: '', arrival: left ? Date.now() + left * 1000 : 0, kind: 'attack', ships: '' });
      }
    });
    threats = found;
    // La page Orion › Missions fait foi : une anomalie notée « en cours » qui n'y figure plus est une mission terminée
    // ou rappelée → plus surveillée (sinon on en comptait plus que de missions réelles)
    if (cards.length || doc === document) {
      const live = new Set();
      cards.forEach((card) => { const c = [...card.querySelectorAll('.missionRouteLabels .nodeCoords')].map((a) => (a.textContent || '').replace(/[[\]\s]/g, '')); if (c[1]) live.add(c[1]); });
      api.storage.local.get('anomalyDir', (st) => {
        const all = (st && st.anomalyDir) || {}, mine = all[host] || {};
        let ch = false;
        const now = Date.now();
        for (const k in mine) {
          if (mine[k].mission > now && !live.has(k)) { mine[k].mission = 0; ch = true; }
          // Une mission vue sur la page sans date de fin connue : gardée « en cours » pour 1 h, prolongée à chaque relecture
          else if (live.has(k) && !(mine[k].mission > now)) { mine[k].mission = now + 3600e3; ch = true; }
        }
        live.forEach((k) => { if (!mine[k]) { mine[k] = { t: now, lvl: 0, lc: '', pvp: false, stars: 0, name: '', exp: null, act: '', src: 'mission', mission: now + 3600e3 }; ch = true; } });
        if (ch) { all[host] = mine; api.storage.local.set({ anomalyDir: all }); }
      });
    }
    api.storage.local.get(['orionThreats', 'orionMissions'], (x) => {
      const all = (x && x.orionThreats) || {}; all[host] = found;
      const m = (x && x.orionMissions) || {}; m[host] = cards.length;
      api.storage.local.set({ orionThreats: all, orionMissions: m });
    });
  }

  // ------------------------------------------------------------ Surveillance en arrière-plan des missions d'anomalie (option)
  // Choix du joueur (réglage « orionPoll », coupé par défaut) : tant qu'un onglet du jeu est ouvert, la page Orion › Missions
  // est relue à intervalle régulier (lecture seule, comme si le joueur l'ouvrait), seulement s'il a des missions en cours.
  // Un seul onglet relit à la fois (verrou partagé). Rien n'est envoyé à Radar Galactique, aucune action dans le jeu.
  let saidWhy = '';
  async function pollOrion() {
    const why = !S.alerts ? 'alertes coupées' : !S.orionPoll ? 'surveillance en arrière-plan coupée (Alertes)' : onOrion() ? 'page Orion ouverte : lue directement' : '';
    if (why) { if (why !== saidWhy) { saidWhy = why; console.info('[Radar Galactique] Surveillance Orion : ' + why); } return; }
    saidWhy = '';
    const every = Math.max(1, Math.min(15, +S.orionPollMin || 3)) * 60000;
    const st = await api.storage.local.get(['orionPollAt']);
    const at = (st.orionPollAt || {})[host] || 0;
    if (Date.now() - at < every) return;
    const locks = st.orionPollAt || {}; locks[host] = Date.now(); await api.storage.local.set({ orionPollAt: locks });
    try {
      const t0 = Date.now();
      // La liste des missions est chargée par le jeu avec sa requête fetchMissions : faite dans la page (pont), avec son jeton
      const res = await new Promise((resolve) => {
        const id = 'o' + t0;
        const on = (ev) => { let d = {}; try { d = JSON.parse(ev.detail); } catch (x) { return; } if (d.id !== id) return; document.removeEventListener('radar:orion:data', on); clearTimeout(tm); resolve(d); };
        const tm = setTimeout(() => { document.removeEventListener('radar:orion:data', on); resolve({ ok: false, error: 'pas de réponse' }); }, 15000);
        document.addEventListener('radar:orion:data', on);
        document.dispatchEvent(new CustomEvent('radar:orion:fetch', { detail: JSON.stringify({ id }) }));
      });
      if (!res.ok) { lastPoll = { at: t0, error: res.error }; console.info('[Radar Galactique] Orion non relu : ' + res.error); api.storage.local.set({ orionPollState: lastPoll }); return; }
      const html = res.html;
      const doc = new DOMParser().parseFromString('<div>' + html + '</div>', 'text/html');
      scanOrion(doc, t0);
      const attacked = doc.querySelectorAll('.anomalyMission.hasIncomingAttack, .anomalyMission .enemyAlert').length;
      lastPoll = { at: t0, missions: doc.querySelectorAll('.anomalyMission').length, attacked, enemyRows: doc.querySelectorAll('.fleetEventRow.enemy').length, threats: threats.length, size: html.length };
      console.info('[Radar Galactique] Orion relu : ' + lastPoll.missions + ' mission(s), ' + attacked + ' attaquée(s), ' + threats.length + ' menace(s)' + (threats.length ? ' — ' + threats.map((t) => t.name + ' ' + (t.arrival ? new Date(t.arrival).toLocaleTimeString('fr-FR') : '')).join(', ') : ''));
      api.storage.local.set({ orionPollState: lastPoll });
      orionThreatsEverywhere();
    } catch (e) { lastPoll = { at: Date.now(), error: String(e && e.message || e) }; api.storage.local.set({ orionPollState: lastPoll }); }
  }
  let lastPoll = null;
  setInterval(() => { pollOrion(); }, 20000 + Math.floor(Math.random() * 10000));

  /**
   * Surveillance des anomalies libres (option « anomPoll », coupée par défaut, version complète) : à la fréquence choisie,
   * tant qu'un onglet du jeu est ouvert, les systèmes des anomalies vues sans planète devant elles sont relus auprès du jeu
   * (comme si on les affichait), 10 systèmes au plus par tour, espacés de quelques secondes. Planète apparue → alerte.
   * Le système relu part aussi vers la carte en ligne si l'envoi de la galaxie est activé (accord, option, jeton).
   */
  const gxFetch = (g, s2) => new Promise((resolve) => {
    const id = 'g' + Date.now() + Math.random();
    const on = (ev) => { let d = {}; try { d = JSON.parse(ev.detail); } catch (x) { return; } if (d.id !== id) return; document.removeEventListener('radar:gx:data', on); clearTimeout(tm); resolve(d); };
    const tm = setTimeout(() => { document.removeEventListener('radar:gx:data', on); resolve({ ok: false, error: 'pas de réponse' }); }, 15000);
    document.addEventListener('radar:gx:data', on);
    document.dispatchEvent(new CustomEvent('radar:gx:fetch', { detail: JSON.stringify({ id, g: g, s: s2 }) }));
  });
  let anomBusy = false;
  async function pollAnoms(force) {
    if (anomBusy || !S.alerts || S.anomPlanet === false || (!S.anomPoll && !force)) return;
    const every = Math.max(2, Math.min(60, +S.anomPollMin || 5)) * 60000;
    const st = await api.storage.local.get(['anomPollAt', 'anomalyDir', 'anomPollSys']);
    const locks = st.anomPollAt || {};
    if (!force && Date.now() - (locks[host] || 0) < every) return;
    locks[host] = Date.now(); await api.storage.local.set({ anomPollAt: locks });
    const now = Date.now();
    const dir = ((st.anomalyDir || {})[host]) || {};
    // Par défaut : seulement les anomalies de nos missions en cours ; avec « anomAll », aussi celles du scanner et de la galaxie
    const alive = (k) => (!dir[k].exp || dir[k].exp > now) && (dir[k].mission || 0) > now;   // seulement les missions de ton compte
    // Libres (à surveiller) et pas encore établies (vues par le scanner, ou notées avant la 1.66.22) : à vérifier
    const free = Object.keys(dir).filter((k) => alive(k) && dir[k].free === true);
    const unknown = Object.keys(dir).filter((k) => alive(k) && dir[k].free === undefined);
    // 10 systèmes par tour, en commençant par ceux relus il y a le plus longtemps (chacun finit par passer)
    const last = (st.anomPollSys || {})[host] || {};
    const systems = [...new Set([...free, ...unknown].map((k) => k.split(':').slice(0, 2).join(':')))]
      .sort((a, b) => (last[a] || 0) - (last[b] || 0)).slice(0, 10);
    const state = { at: now, systems: systems.length, total: new Set([...free, ...unknown].map((k) => k.split(':').slice(0, 2).join(':'))).size, watched: free.length, unknown: unknown.length, found: 0, error: '' };
    const settled = {};
    if (!systems.length) { api.storage.local.set({ anomPollState: state }); return; }
    anomBusy = true;
    const found = [];
    try {
      for (const sys of systems) {
        const [g, s2] = sys.split(':').map(Number);
        const r = await gxFetch(g, s2);
        if (!r.ok) { state.error = r.error; break; }
        const byPos = new Map(r.positions.map((x) => [x.p, x]));
        last[sys] = Date.now();
        free.filter((k) => k.startsWith(sys + ':')).forEach((k) => {
          const x = byPos.get(+k.split(':')[2]);
          if (x && x.planet) found.push({ k, who: x.playerName, pname: x.name });
        });
        // Première vérification : libre ou non, maintenant on sait
        unknown.filter((k) => k.startsWith(sys + ':')).forEach((k) => {
          const x = byPos.get(+k.split(':')[2]);
          settled[k] = !(x && x.planet);
        });
        // Carte en ligne : le système relu, comme s'il avait été affiché (le service worker vérifie l'accord et l'option)
        const positions = r.positions.filter((x) => x.planet).map((x) => ({ p: x.p, planetId: x.planetId, playerId: x.playerId, playerName: x.playerName, name: x.name, moonId: x.moonId, moonChecked: true }));
        const empty = []; for (let p = 1; p <= 15; p++) if (!positions.some((x) => x.p === p)) empty.push(p);
        if (r.positions.length) send('galaxySystem', { host, g, s: s2, positions, empty });
        await new Promise((res) => setTimeout(res, 2500 + Math.random() * 2500));
      }
    } finally { anomBusy = false; }
    { const ps = (await api.storage.local.get('anomPollSys')).anomPollSys || {}; ps[host] = last; await api.storage.local.set({ anomPollSys: ps }); }
    if (Object.keys(settled).length) {
      const fresh = await api.storage.local.get('anomalyDir');
      const all = fresh.anomalyDir || {}, mine = all[host] || {};
      for (const k in settled) if (mine[k] && mine[k].free === undefined) { mine[k].free = settled[k]; mine[k].freeAt = settled[k] ? Date.now() : null; }
      all[host] = mine; await api.storage.local.set({ anomalyDir: all });
    }
    if (found.length) {
      const fresh = await api.storage.local.get('anomalyDir');
      const all = fresh.anomalyDir || {}, mine = all[host] || {};
      found.forEach((f) => {
        if (mine[f.k]) { mine[f.k].free = false; mine[f.k].alertedAt = Date.now(); mine[f.k].who = f.who; }
        alertOnce('anomp-' + f.k + '-' + (f.who || ''), { kind: 'anomPlanet', dest: f.k, destName: (f.who || 'un joueur') + (f.pname ? ' · ' + f.pname : ''), lvl: (dir[f.k] || {}).lvl || 0 });
      });
      all[host] = mine; await api.storage.local.set({ anomalyDir: all });
    }
    state.found = found.length;
    api.storage.local.set({ anomPollState: state });
  }
  /**
   * Champs de débris surveillés (version complète, liste « dfWatch » remplie depuis la galaxie) : à la fréquence choisie,
   * chaque système de la liste est relu auprès du jeu. Champ disparu, en baisse (recyclé), apparu ou en hausse (combat) → alerte.
   */
  let dfBusy = false;
  async function pollDF(force) {
    if (dfBusy || !S.alerts || S.dfWatch === false) return;
    const st = await api.storage.local.get(['dfWatch', 'dfPollAt']);
    const list = ((st.dfWatch || {})[host]) || {};
    const keys = Object.keys(list);
    if (!keys.length) return;
    const every = Math.max(1, Math.min(30, +S.dfMin || 2)) * 60000;
    const at = ((st.dfPollAt || {})[host]) || 0;
    if (!force && Date.now() - at < every - 5000) return;
    // Un seul onglet relit : la date est posée avant la relecture
    { const pa = st.dfPollAt || {}; pa[host] = Date.now(); await api.storage.local.set({ dfPollAt: pa }); }
    dfBusy = true;
    const systems = [...new Set(keys.map((k) => k.split(':').slice(0, 2).join(':')))];
    const changes = [], errs = [];
    const fmt = (n) => Math.round(n).toLocaleString('de-DE');
    try {
      for (let i = 0; i < systems.length; i++) {
        const [g, s2] = systems[i].split(':').map(Number);
        const r = await gxFetch(g, s2);
        if (!r.ok) { errs.push(systems[i] + ' : ' + (r.error || 'erreur')); continue; }
        const byPos = new Map((r.debris || []).map((x) => [x.p, x]));
        keys.filter((k) => k.startsWith(systems[i] + ':')).forEach((k) => {
          const o = list[k], x = byPos.get(+k.split(':')[2]) || { m: 0, c: 0, d: 0 };
          const before = (o.m || 0) + (o.c || 0) + (o.d || 0), now = x.m + x.c + x.d;
          let kind = '';
          if (before > 0 && now === 0) kind = 'gone';
          else if (before === 0 && now > 0) kind = 'new';
          else if (now < before && before - now > Math.max(1000, before * 0.01)) kind = 'down';
          else if (now > before && now - before > Math.max(1000, before * 0.01)) kind = 'up';
          if (kind) changes.push({ k, kind, before, now });
          list[k] = { m: x.m, c: x.c, d: x.d, t: Date.now(), added: o.added || Date.now() };
        });
        if (i < systems.length - 1) await new Promise((res) => setTimeout(res, 1500 + Math.random() * 1500));
      }
    } finally { dfBusy = false; }
    const fresh = await api.storage.local.get(['dfWatch', 'dfLog']);
    const all = fresh.dfWatch || {}, mine = all[host] || {};
    for (const k in list) if (mine[k]) mine[k] = list[k];   // un champ retiré pendant la relecture reste retiré
    all[host] = mine;
    const logAll = fresh.dfLog || {}, lg = logAll[host] = logAll[host] || [];
    const stamp = new Date().toLocaleString('fr-FR');
    const TXT = { gone: 'disparu (recyclé ou expiré)', down: 'en baisse (recyclage ?)', new: 'apparu (combat ?)', up: 'en hausse (combat ?)' };
    changes.forEach((c) => {
      const diff = c.now - c.before;
      lg.push(stamp + ' · [' + c.k + '] ' + TXT[c.kind] + ' : ' + fmt(c.before) + ' → ' + fmt(c.now) + ' (' + (diff >= 0 ? '+' : '−') + fmt(Math.abs(diff)) + ')');
      alertOnce('df-' + c.k + '-' + c.now, { kind: 'df', dest: c.k, destName: TXT[c.kind] + ' · ' + fmt(c.before) + ' → ' + fmt(c.now), df: c.kind });
    });
    if (lg.length > 500) logAll[host] = lg.slice(-500);
    await api.storage.local.set({ dfWatch: all, dfLog: logAll, dfPollState: { at: Date.now(), systems: systems.length, fields: keys.length, changes: changes.length, error: errs.join(' · ') } });
  }
  setInterval(() => { pollDF(); }, 20000 + Math.floor(Math.random() * 10000));
  document.addEventListener('radar:dfPollNow', () => pollDF(true));
  setTimeout(() => pollDF(), 12000);
  setInterval(() => { pollAnoms(); }, 30000 + Math.floor(Math.random() * 10000));
  document.addEventListener('radar:anomPollNow', () => pollAnoms(true));
  setTimeout(() => pollAnoms(), 8000);
  /** Sur chaque page : alerte (une fois par onglet) et bandeau permanent pour les menaces en cours sur les missions d'anomalie. */
  function orionThreatsEverywhere() {
    const now = Date.now();
    const live = threats.filter((t) => !t.arrival || t.arrival > now - 30e3);
    // Notification et son une fois ; le bandeau d'alerte revient sur chaque page tant que la menace dure et que « Vu » n'a pas été cliqué
    const dismissed = (sessionStorage.getItem('rg-banner-vu') || '').split('|');
    live.forEach((t) => {
      const info = { kind: t.kind, target: 'anomaly', dest: t.dest, destName: t.name + (t.ships ? ' — ' + t.ships : ''), origin: t.origin, arrival: t.arrival, key: t.id };
      if (!seen.has(t.id)) alertOnce(t.id, info);
      else if (!dismissed.includes(t.id) && !document.getElementById('rg-attack-banner')) banner(info);
    });
    threatBar(live);
  }
  function threatBar(list) {
    let b = document.getElementById('rg-orion-threats');
    if (!list.length || sessionStorage.getItem('rg-threats-hidden') === list.map((t) => t.id).join('|')) { if (b) b.remove(); return; }
    if (!b) {
      b = document.createElement('div'); b.id = 'rg-orion-threats'; b.setAttribute('role', 'status');
      document.body.appendChild(b);
    }
    // Sous le bandeau d'alerte s'il est affiché, pour ne pas le recouvrir
    const ab = document.getElementById('rg-attack-banner');
    const r = ab && ab.getBoundingClientRect();
    b.style.top = (r && r.height ? Math.round(r.bottom + 6) : 6) + 'px';
    b.replaceChildren(...list.map((t) => {
      const row = document.createElement('a');
      row.href = location.origin + '/game/index.php?page=ingame&component=orion';
      row.className = t.kind === 'spy' ? 'spy' : 'atk';
      const left = t.arrival ? Math.max(0, Math.round((t.arrival - Date.now()) / 1000)) : null;
      row.textContent = (t.kind === 'spy' ? '👁 Espionnage' : '⚔ Attaque') + ' sur ta mission « ' + t.name + ' »' + (t.dest ? ' [' + t.dest + ']' : '')
        + (left != null ? ' — dans ' + (left >= 60 ? Math.floor(left / 60) + ' min ' : '') + (left % 60) + ' s' : '') + (t.ships ? ' — ' + t.ships : '');
      row.title = 'Vu sur la page Orion' + (t.arrival ? ', arrivée ' + new Date(t.arrival).toLocaleTimeString('fr-FR') : '') + '. Clic : ouvrir Orion.';
      return row;
    }), (() => { const x = document.createElement('button'); x.type = 'button'; x.textContent = '×'; x.title = 'Masquer jusqu\'à la prochaine menace';
      x.addEventListener('click', () => { sessionStorage.setItem('rg-threats-hidden', list.map((t) => t.id).join('|')); b.remove(); }); return x; })());
  }
  setInterval(() => { if (S.alerts && threats.length) threatBar(threats.filter((t) => !t.arrival || t.arrival > Date.now() - 30e3)); }, 1000);

  function scan() {
    if (!S.alerts) { threatBar([]); return; }
    scanOrion();
    orionThreatsEverywhere();
    const rows = [...document.querySelectorAll('tr.eventFleet')].map(readRow);
    learnAnomalies(rows);
    let fromList = false;
    for (const r of rows) {
      if (!r.hostile || r.returning) continue;
      const spy = r.mission === SPY || (!r.mission && SPY_RX.test(r.title));
      if (spy && !S.spy) continue;
      if (!spy && r.mission && !HOSTILE.has(r.mission)) continue;
      if (!spy && !r.mission && !/attaq|attack|angriff|ataque|attacco|destru|zerst/i.test(r.title)) continue;
      if (r.arrival && r.arrival < Date.now() - 60e3) continue;
      fromList = true;
      const target = r.dest && anomalies[r.dest] ? 'anomaly' : r.destMoon ? 'moon' : 'planet';
      alertOnce(r.id || [r.origin, r.dest, r.arrival].join('|'), {
        kind: spy ? 'spy' : r.mission === '9' ? 'moonDestruction' : r.mission === '2' ? 'acs' : 'attack',
        target, dest: r.dest, destName: r.destName, origin: r.origin, arrival: r.arrival
      });
    }
    // Résumé « N missions : … X hostiles · Suivant : … · Type : … » : le seul que le jeu rafraîchit sans recharger la page.
    const box = document.getElementById('eventboxFilled');
    const nextType = box && box.querySelector('.next_event span[class]:not(.countdown)');
    const nextText = nextType ? (nextType.textContent || '').trim() : '';
    const nextHostile = !!(nextType && /\bhostile\b/.test(nextType.className));
    // Nombre de flottes hostiles du résumé : seulement un libellé qui dit « hostile » (selon les versions du jeu, les
    // flottes amicales peuvent aussi porter la classe overmark, d'où de fausses alertes)
    const HOST_RX = /hostil|feind|enem|vijand|wrog|ostil|d[uü]şman|nepř|ellens|εχθρ|вражд|hostile/i;
    const FRIEND_RX = /amic|friend|freund|amist|amig|vriend|przyj|dost|přát|venn|φιλ|дружеств|propre|own|eigen|propi/i;
    let nHost = 0;
    for (const sp of box ? box.querySelectorAll('p.event_list span') : []) {
      const tx = (sp.textContent || '').trim();
      if (!tx || FRIEND_RX.test(tx)) continue;
      if (HOST_RX.test(tx) || (sp.classList.contains('overmark') && nextHostile)) nHost += parseInt(tx.replace(/\D/g, ''), 10) || 0;
    }
    const prevHost = +(sessionStorage.getItem('rg-hostcount') || 0);
    sessionStorage.setItem('rg-hostcount', String(nHost));
    if (!fromList && nHost > prevHost) {
      const spy = nextHostile && SPY_RX.test(nextText);
      if (!(spy && !S.spy)) alertOnce('box-' + nHost + '-' + Math.floor(Date.now() / 120000), { kind: spy ? 'spy' : 'hostile', target: 'unknown' });
    }
    // Indicateur du jeu : utile quand la liste des événements n'est pas affichée.
    const ind = document.getElementById('attack_alert');
    // Seuls les états explicites « soon » / « today » comptent (l'icône peut rester visible sans attaque, selon l'affichage)
    const on = !!(ind && !ind.classList.contains('noAttack') && (ind.classList.contains('soon') || ind.classList.contains('today')));
    const was = sessionStorage.getItem('rg-indicator') === '1';
    if (on && !was && !fromList && !rows.length) alertOnce('indicator-' + Math.floor(Date.now() / 300000), { kind: 'hostile', target: 'unknown' });
    sessionStorage.setItem('rg-indicator', on ? '1' : '0');
  }

  // ------------------------------------------------------------ Signaux dans la page
  function banner(info) {
    let b = document.getElementById('rg-attack-banner');
    if (!b) {
      b = document.createElement('div');
      b.id = 'rg-attack-banner';
      b.setAttribute('role', 'alert');
      document.body.appendChild(b);
    }
    b.className = info.kind === 'spy' ? 'spy' : '';
    b.textContent = '';
    const t = document.createElement('strong');
    t.textContent = info._label || label(info);
    const d = document.createElement('span');
    d.textContent = info._details || details(info);
    const x = document.createElement('button');
    x.type = 'button'; x.textContent = 'Vu';
    x.addEventListener('click', () => {
      if (info.key) { const v = (sessionStorage.getItem('rg-banner-vu') || '').split('|').filter(Boolean); v.push(info.key); sessionStorage.setItem('rg-banner-vu', v.slice(-50).join('|')); }
      b.remove(); document.title = baseTitle;
      stopRing();
    });
    b.append(t, d, x);
  }
  const label = (i) => i.kind === 'df' ? 'Champ de débris surveillé ' + ({ gone: 'disparu', down: 'en baisse', new: 'apparu', up: 'en hausse' }[i.df] || 'modifié') : i.kind === 'anomPlanet' ? 'Planète apparue devant une anomalie' + (i.lvl ? ' niv. ' + i.lvl : '') : (({ hostile: 'Flotte hostile en approche (attaque ou espionnage)', spy: 'Espionnage en approche', moonDestruction: 'Destruction de lune en approche', acs: 'Attaque groupée en approche' }[i.kind] || 'Attaque en approche')
    + ({ anomaly: ' sur ta flotte en anomalie', moon: ' sur ta lune', planet: ' sur ta planète' }[i.target] || ''));
  const details = (i) => i.kind === 'df' ? '[' + i.dest + '] ' + (i.destName || '') : i.kind === 'anomPlanet' ? '[' + i.dest + '] ' + (i.destName || '') + ' · l\'anomalie n\'est plus libre' : [i.dest ? '[' + i.dest + ']' + (i.destName ? ' ' + i.destName : '') : 'regarde la liste des événements',
    i.arrival ? 'arrivée ' + new Date(i.arrival).toLocaleTimeString('fr-FR') + ' (dans ' + Math.max(0, Math.round((i.arrival - Date.now()) / 60000)) + ' min)' : '',
    i.origin ? 'depuis [' + i.origin + ']' : ''].filter(Boolean).join(' · ');

  /**
   * Rappel sonore : une attaque (pas un espionnage, ni une alerte de débris ou d'anomalie) resonne à intervalle régulier
   * (1 min par défaut) tant que « Vu » n'a pas été cliqué, sur la page ou la notification. Partagé entre les onglets du jeu
   * (un seul sonne), arrêté seul à l'arrivée de la flotte ou au bout de 30 minutes.
   */
  const RINGS = (i) => S.repeat !== false && S.sound && !['spy', 'anomPlanet', 'df'].includes(i.kind);
  function startRing(info) {
    api.storage.local.set({ alertRing: { host, key: info.key, since: Date.now(), until: info.arrival ? info.arrival + 60e3 : Date.now() + 30 * 60e3, label: label(info), details: details(info) }, alertRingAt: Date.now() });
  }
  function stopRing(key) {
    api.storage.local.get('alertRing', (st) => { if (st && st.alertRing && (!key || st.alertRing.key === key)) api.storage.local.remove(['alertRing', 'alertRingAt']); });
  }
  async function ringTick() {
    if (!S.alerts || S.repeat === false) return;
    const st = await api.storage.local.get(['alertRing', 'alertRingAt']);
    const r = st.alertRing;
    if (!r || r.host !== host) return;
    const now = Date.now();
    if (now > r.until || now - r.since > 30 * 60e3) { api.storage.local.remove(['alertRing', 'alertRingAt']); return; }
    if (now - (st.alertRingAt || 0) < Math.max(1, +S.repeatMin || 1) * 60e3 - 3000) return;
    await api.storage.local.set({ alertRingAt: now });   // un seul onglet sonne
    beep(3);
    flashTitle('Attaque');
    send('alertRepeat', { label: r.label, details: r.details, key: r.key });
    if (!document.getElementById('rg-attack-banner')) banner({ key: r.key, kind: 'attack', _label: r.label, _details: r.details });
  }
  setInterval(ringTick, 15000);

  let ctx = null;
  function beep(n) {
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      for (let k = 0; k < n; k++) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'square'; o.frequency.value = 880;
        g.gain.setValueAtTime(0.0001, ctx.currentTime + k * 0.35);
        g.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + k * 0.35 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + k * 0.35 + 0.25);
        o.connect(g).connect(ctx.destination);
        o.start(ctx.currentTime + k * 0.35); o.stop(ctx.currentTime + k * 0.35 + 0.3);
      }
    } catch (e) { /* son bloqué tant que le joueur n'a pas cliqué dans la page */ }
  }
  const baseTitle = document.title;
  let flashTimer = null;
  function flashTitle(word) {
    clearInterval(flashTimer);
    let on = false, n = 0;
    flashTimer = setInterval(() => { on = !on; document.title = on ? '⚠ ' + word + ' !' : baseTitle; if (++n > 40) { clearInterval(flashTimer); document.title = baseTitle; } }, 800);
  }

  // Le jeu met à jour sa liste d'événements et son indicateur lui-même : on observe, avec un délai pour grouper.
  let timer = null;
  // Les comptes à rebours ne changent que du texte : ignorés (le relevé toutes les 15 s suffit pour eux)
  new MutationObserver((muts) => {
    if (muts.every((m) => m.type === 'childList' && [...m.addedNodes, ...m.removedNodes].every((n) => n.nodeType === 3 || (n.nodeType === 1 && /^radar/.test(String(n.className || '') + (n.id || '')))))) return;
    clearTimeout(timer); timer = setTimeout(scan, 300);
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  setInterval(scan, 15000);
  // Planète apparue devant une anomalie qu'on avait vue libre (galaxie affichée par le joueur)
  document.addEventListener('radar:anomPlanet', (e) => {
    if (S.anomPlanet === false) return;
    let d = {}; try { d = JSON.parse(e.detail); } catch (x) { return; }
    alertOnce('anomp-' + d.coords + '-' + (d.who || ''), { kind: 'anomPlanet', dest: d.coords, destName: (d.who ? d.who : 'un joueur') + (d.pname ? ' · ' + d.pname : ''), lvl: d.lvl || 0 });
  });
  window.addEventListener('message', (e) => {
    if (e.source === window && e.data && e.data.radar === 'testAnomAlert') alertOnce('anomp-test-' + Date.now(), { kind: 'anomPlanet', dest: '5:120:9', destName: 'Joueur test · Colonie', lvl: 7 });
    if (e.source === window && e.data && e.data.radar === 'testAlert') alertOnce('test-' + Date.now(), { kind: 'attack', target: 'anomaly', dest: '2:45:16', destName: 'Anomalie (test)', origin: '3:120:8', arrival: Date.now() + 12 * 60000 });
  });
  // Réglages et missions d'anomalie déjà connues, puis première lecture de la page.
  api.storage.onChanged.addListener((ch) => { if (ch.orionThreats && !onOrion()) { threats = ((ch.orionThreats.newValue || {})[host]) || []; scan(); } });
  setTimeout(() => pollOrion(), 4000);
  api.storage.local.get(['alertSettings', 'anomalies', 'orionThreats'], (s) => {
    if (!onOrion()) threats = (((s && s.orionThreats) || {})[host]) || [];
    Object.assign(S, (s && s.alertSettings) || {});
    anomalies = (s && s.anomalies) || {};
    scan();
  });
  api.storage.onChanged.addListener((ch) => { if (ch.alertSettings) Object.assign(S, ch.alertSettings.newValue || {}); });
  /** Résumé technique de la page : classes de l'indicateur, attributs et cellules des lignes d'événements. */
  function diagnose() {
    const ind = document.getElementById('attack_alert');
    const cells = (tr) => [...tr.children].slice(0, 12).map((td) => ({ c: td.className, t: (td.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 50),
      img: td.querySelector('img') ? (td.querySelector('img').getAttribute('title') || td.querySelector('img').getAttribute('alt') || '').slice(0, 60) : undefined }));
    const page = new URLSearchParams(location.search);
    const box = document.getElementById('eventboxFilled');
    return {
      version: api.runtime.getManifest().version, page: page.get('page'), component: page.get('component'),
      reglages: Object.assign({}, S),
      surveillanceOrion: { derniere: lastPoll ? new Date(lastPoll.at).toLocaleTimeString('fr-FR') : null, erreur: lastPoll && lastPoll.error, missions: lastPoll && lastPoll.missions, attaquees: lastPoll && lastPoll.attacked, lignesEnnemies: lastPoll && lastPoll.enemyRows, taillePage: lastPoll && lastPoll.size, menaces: threats.map((t) => ({ mission: t.name, type: t.kind, arrivee: t.arrival ? new Date(t.arrival).toLocaleTimeString('fr-FR') : '', vaisseaux: t.ships })) },
      lu: [...document.querySelectorAll('tr.eventFleet')].slice(0, 15).map(readRow).map((r) => ({ mission: r.mission, hostile: r.hostile, retour: r.returning, titre: r.title.slice(0, 60), dest: r.dest, arrivee: r.arrival ? new Date(r.arrival).toLocaleTimeString('fr-FR') : '' })),
      resume: box ? { visible: box.offsetParent !== null, texte: (box.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 200), html: (box.innerHTML || '').replace(/\s+/g, ' ').slice(0, 600) } : null,
      orion: [...document.querySelectorAll('.anomalyMission')].slice(0, 12).map((c) => ({ cls: c.className, nom: ((c.querySelector('.missionNameText') || {}).textContent || '').trim(), alerte: !!c.querySelector('.enemyAlert'), reste: (c.querySelector('.enemyAlert') || { getAttribute: () => '' }).getAttribute('data-leftover') })),
      compteurs: [...document.querySelectorAll('tr.eventFleet td.countDown')].slice(0, 8).map((td) => td.innerHTML.replace(/\s+/g, ' ').slice(0, 160)),
      indicator: ind ? { cls: ind.className, title: (ind.getAttribute('title') || ind.getAttribute('data-tooltip-title') || '').slice(0, 120), visible: ind.offsetParent !== null } : null,
      eventRows: [...document.querySelectorAll('tr.eventFleet, tr[id^="eventRow"]')].slice(0, 15).map((tr) => ({ id: tr.id, cls: tr.className,
        attrs: Object.fromEntries([...tr.attributes].filter((a) => a.name.startsWith('data-')).map((a) => [a.name, a.value.slice(0, 40)])), cells: cells(tr) })),
      // Autres zones où le jeu pourrait signaler une flotte hostile (anomalies, mouvements de flotte)
      hostileElsewhere: [...document.querySelectorAll('.hostile, [class*="hostile"], [class*="enemy"], [class*="attack"]')].filter((el) => !el.closest('tr.eventFleet')).slice(0, 15)
        .map((el) => ({ tag: el.tagName.toLowerCase(), id: el.id, cls: String(el.className).slice(0, 80), t: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80) })),
      messages: [...document.querySelectorAll('[data-msg-id]')].slice(0, 4).map((el) => ({ id: el.getAttribute('data-msg-id'), cls: String(el.className).slice(0, 80),
        head: (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 220), lu: !!(window.RadarParse && window.RadarParse.spyReportFromText(el.innerText || el.textContent || '')) })),
      messageCount: document.querySelectorAll('[data-msg-id]').length,
      anomalyBlocks: [...document.querySelectorAll('[class*="anomal"], [id*="anomal"], [class*="orion"], [id*="orion"]')].slice(0, 10)
        .map((el) => ({ tag: el.tagName.toLowerCase(), id: el.id, cls: String(el.className).slice(0, 80), t: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 120) }))
    };
  }

  window.__radarAlertDiag = diagnose;
  // Test depuis le panneau : affiche une alerte fictive dans cet onglet.
  api.runtime.onMessage.addListener((msg, sender, reply) => {
    if (msg && msg.type === 'diagnose') { reply(diagnose()); return; }
    // Réveil envoyé chaque minute par l'extension (les minuteries d'un onglet caché sont ralenties par Chrome)
    if (msg && msg.type === 'bgTick') { pollOrion(); pollAnoms(); pollDF(); scan(); ringTick(); return; }
    if (msg && msg.type === 'testAlert') alertOnce('test-' + Date.now(), { kind: 'attack', target: 'anomaly', dest: '2:45:16', destName: 'Anomalie (test)', origin: '3:120:8', arrival: Date.now() + 12 * 60000 });
  });
})();
