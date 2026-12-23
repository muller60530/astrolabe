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
  const S = { alerts: true, sound: true, spy: false };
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
  }

  function alertOnce(key, info) {
    if (seen.has(key)) return;
    seen.add(key);
    try { sessionStorage.setItem('rg-alerted', JSON.stringify([...seen].slice(-200))); } catch (e) {}
    send('attackAlert', Object.assign({ at: Date.now(), host: location.host }, info));
    banner(info);
    if (S.sound) beep(info.kind === 'spy' ? 1 : 3);
    flashTitle(info.kind === 'spy' ? 'Espionnage' : 'Attaque');
  }

  /**
   * Page Orion : une attaque de joueur sur une mission d'anomalie n'apparaît PAS dans la liste des événements.
   * Le jeu la montre seulement sur la carte de mission : .anomalyMission.hasIncomingAttack, avec un
   * span.enemyAlert.incoming (data-leftover = secondes avant l'arrivée ; infobulle : heure, vaisseaux).
   * Les vagues de monstres (npcFleet) ne sont pas des attaques de joueurs : ignorées. (Relevé sur une vraie page, 23/12/2026.)
   */
  function scanOrion() {
    document.querySelectorAll('.anomalyMission').forEach((card) => {
      const al = card.querySelector('.enemyAlert');
      if (!al && !card.classList.contains('hasIncomingAttack')) return;
      const left = al ? +al.getAttribute('data-leftover') || 0 : 0;
      const coords = [...card.querySelectorAll('.missionRouteLabels .nodeCoords')].map((a) => (a.textContent || '').trim());
      const name = card.querySelector('.missionNameText');
      const tip = al ? al.querySelector('.htmlTooltip') || al : null;
      const rows = tip ? [...tip.querySelectorAll('.fleetTooltipRow')].map((r) => [(r.querySelector('.fleetTooltipName') || {}).textContent, (r.querySelector('.fleetTooltipCount') || {}).textContent].map((x) => (x || '').trim())) : [];
      const at = rows.find((r) => r[1] && /^\d{1,2}:\d{2}(:\d{2})?$/.test(r[1]));
      const ships = rows.filter((r) => r[0] && !/heure|arriv|ankunft|arrival|vaisseaux|ships|schiffe|technolog/i.test(r[0])).map((r) => r[1] + ' ' + r[0]).join(', ');
      const id = card.getAttribute('data-space-object-id') || coords[1] || '';
      const arrival = left ? Date.now() + left * 1000 : 0;
      alertOnce('orion-' + id + '-' + (at ? at[1] : Math.round(arrival / 60000)), { kind: 'attack', target: 'anomaly', dest: coords[1] || '', destName: (name ? name.textContent.trim() : 'Anomalie') + (ships ? ' — ' + ships : ''), origin: '', arrival });
    });
  }

  function scan() {
    if (!S.alerts) return;
    scanOrion();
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
    const over = box && box.querySelector('p.event_list .overmark');
    const nHost = over ? (parseInt((over.textContent || '').replace(/\D/g, ''), 10) || 0) : 0;
    const nextType = box && box.querySelector('.next_event span[class]:not(.countdown)');
    const nextText = nextType ? (nextType.textContent || '').trim() : '';
    const nextHostile = !!(nextType && /\bhostile\b/.test(nextType.className));
    const prevHost = +(sessionStorage.getItem('rg-hostcount') || 0);
    sessionStorage.setItem('rg-hostcount', String(nHost));
    if (!fromList && nHost > prevHost) {
      const spy = nextHostile && SPY_RX.test(nextText);
      if (!(spy && !S.spy)) alertOnce('box-' + nHost + '-' + Math.floor(Date.now() / 120000), { kind: spy ? 'spy' : 'hostile', target: 'unknown' });
    }
    // Indicateur du jeu : utile quand la liste des événements n'est pas affichée.
    const ind = document.getElementById('attack_alert');
    const on = !!(ind && !ind.classList.contains('noAttack') && (ind.classList.contains('soon') || ind.classList.contains('today') || ind.offsetParent !== null) && ind.className.trim() !== '');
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
    t.textContent = label(info);
    const d = document.createElement('span');
    d.textContent = details(info);
    const x = document.createElement('button');
    x.type = 'button'; x.textContent = 'Vu';
    x.addEventListener('click', () => { b.remove(); document.title = baseTitle; });
    b.append(t, d, x);
  }
  const label = (i) => ({ hostile: 'Flotte hostile en approche (attaque ou espionnage)', spy: 'Espionnage en approche', moonDestruction: 'Destruction de lune en approche', acs: 'Attaque groupée en approche' }[i.kind] || 'Attaque en approche')
    + ({ anomaly: ' sur ta flotte en anomalie', moon: ' sur ta lune', planet: ' sur ta planète' }[i.target] || '');
  const details = (i) => [i.dest ? '[' + i.dest + ']' + (i.destName ? ' ' + i.destName : '') : 'regarde la liste des événements',
    i.arrival ? 'arrivée ' + new Date(i.arrival).toLocaleTimeString('fr-FR') + ' (dans ' + Math.max(0, Math.round((i.arrival - Date.now()) / 60000)) + ' min)' : '',
    i.origin ? 'depuis [' + i.origin + ']' : ''].filter(Boolean).join(' · ');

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
  new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(scan, 300); }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  setInterval(scan, 15000);
  window.addEventListener('message', (e) => {
    if (e.source === window && e.data && e.data.radar === 'testAlert') alertOnce('test-' + Date.now(), { kind: 'attack', target: 'anomaly', dest: '2:45:16', destName: 'Anomalie (test)', origin: '3:120:8', arrival: Date.now() + 12 * 60000 });
  });
  // Réglages et missions d'anomalie déjà connues, puis première lecture de la page.
  api.storage.local.get(['alertSettings', 'anomalies'], (s) => {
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
    if (msg && msg.type === 'testAlert') alertOnce('test-' + Date.now(), { kind: 'attack', target: 'anomaly', dest: '2:45:16', destName: 'Anomalie (test)', origin: '3:120:8', arrival: Date.now() + 12 * 60000 });
  });
})();
