/*
 * Phalange (version complète) : journal des changements entre deux scans, sans AntiGame.
 *  - À chaque scan affiché (clic sur « Rafraîchir » du jeu, touche R, ou rafraîchissement automatique si activé),
 *    Radar relit les flottes de la fenêtre de phalange et note ce qui a changé depuis le scan précédent de la même cible :
 *    nouvelles flottes (mission, origine, arrivée, composition), vaisseaux ajoutés ou retirés, mission ou arrivée modifiée,
 *    flottes qui rejoignent ou quittent une attaque groupée, flottes disparues (rappel ou arrivée).
 *  - Composition lue dans l'infobulle « Détails des flottes » du jeu (comme la liste des événements), pas dans AntiGame.
 *  - Journal horodaté gardé dans l'extension (2 000 lignes), affichable et téléchargeable ; bouton ⏱ vers le calculateur
 *    de temps de vol du site pour chaque flotte (sa vitesse, son départ, son retour).
 *  - Rafraîchissement automatique : coupé par défaut, intervalle fixe choisi dans les réglages (5 s minimum),
 *    arrêt seul quand plus aucune flotte n'est visible, quand la fenêtre se ferme ou au bout d'une heure. À tes risques.
 */
(function () {
  'use strict';
  if (window.__radarPhalanx) return;
  window.__radarPhalanx = true;
  const api = globalThis.browser || chrome;
  const host = location.host;
  let UI = {};
  const on = (k) => UI[k] !== false;
  const onOpt = (k) => UI[k] === true;   // options coupées par défaut
  const num = (t) => +String(t || '').replace(/[^\d]/g, '') || 0;
  const MAX = 2000;
  let SITE = 'https://radargalactique.com';
  api.storage.local.get('settings', (st) => { if (st && st.settings && st.settings.server) SITE = String(st.settings.server).replace(/\/$/, ''); });

  // ------------------------------------------------------------ Journal
  let logs = [];
  api.storage.local.get('phalLog', (st) => { logs = ((st && st.phalLog) || {})[host] || []; });
  let saveT = 0;
  const persist = () => {
    clearTimeout(saveT);
    saveT = setTimeout(() => api.storage.local.get('phalLog', (st) => {
      const all = (st && st.phalLog) || {};
      all[host] = logs.slice(-MAX);
      api.storage.local.set({ phalLog: all });
    }), 400);
  };
  const stamp = () => new Date().toLocaleTimeString('fr-FR');
  function log(line) { logs.push('[' + stamp() + '] ' + line); if (logs.length > MAX) logs = logs.slice(-MAX); persist(); }

  // ------------------------------------------------------------ Lecture de la fenêtre de phalange
  const refreshLink = () => document.querySelector('a.refreshPhalanxLink');
  /** Cible du scan : coordonnées dans le lien de rafraîchissement du jeu (galaxy/system/position). */
  function target() {
    const a = refreshLink();
    if (!a) return '';
    try {
      const u = new URL(a.getAttribute('href') || a.dataset.overlayHref || '', location.href);
      const g = u.searchParams.get('galaxy'), s = u.searchParams.get('system'), p = u.searchParams.get('position');
      if (g && s && p) return g + ':' + s + ':' + p;
    } catch (e) {}
    return 'phalange';
  }
  /** Composition : infobulle du jeu (tableau nom / nombre), sans AntiGame. */
  function comp(el) {
    const out = {};
    const tip = el.querySelector('.icon_movement [data-tooltip-title], .icon_movement [title], [data-tooltip-title*="<t"], [title*="<t"]');
    if (!tip) return out;
    const html = tip.getAttribute('data-tooltip-title') || tip.getAttribute('title') || '';
    const doc = new DOMParser().parseFromString(html, 'text/html');
    let part = 'ships';
    doc.querySelectorAll('tr').forEach((r) => {
      const th = r.querySelector('th');
      if (th) { part = /charg|cargo|ladung|carga|carico/i.test(th.textContent) ? 'cargo' : 'ships'; return; }
      const cells = r.querySelectorAll('td');
      if (cells.length < 2) return;
      const name = (cells[0].textContent || '').replace(/:\s*$/, '').trim(), v = num((r.querySelector('td.value') || cells[cells.length - 1]).textContent);
      if (name && v && part === 'ships') out[name] = (out[name] || 0) + v;
    });
    return out;
  }
  const txt = (el, sel) => ((el.querySelector(sel) || {}).textContent || '').replace(/\s+/g, ' ').trim();
  const coordsOf = (el, sel) => txt(el, sel).replace(/[[\]\s]/g, '');
  function mission(el) {
    const m = el.querySelector('li.missionFleet img[title], li.missionFleet [data-tooltip-title], li.missionFleet span');
    if (!m) return '';
    return (m.getAttribute('title') || m.getAttribute('data-tooltip-title') || m.textContent || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().replace(/^.*\|/, '');
  }
  function readOne(el) {
    const total = num(txt(el, 'li.detailsFleet span')) || num(txt(el, 'li.detailsFleet'));
    return {
      mission: mission(el), total, arrival: txt(el, 'li.arrivalTime'),
      arrAt: (+el.getAttribute('data-arrival-time') || 0) * 1000,
      from: coordsOf(el, 'li.coordsOrigin'), to: coordsOf(el, 'li.destCoords'),
      back: el.getAttribute('data-return-flight') === 'true' || el.classList.contains('reverse'),
      comp: comp(el)
    };
  }
  function readAll() {
    const wrap = document.getElementById('phalanxWrap') || document.querySelector('#phalanxEventContent, .phalanx');
    if (!wrap) return null;
    const out = {};
    wrap.querySelectorAll('.eventFleet, .allianceAttack').forEach((el) => {
      if (!el.id) return;
      const ev = readOne(el);
      ev.sub = {};
      const key = el.id.split('-')[1];
      if (key) wrap.querySelectorAll('.partnerInfo.phalanx-union' + key + ', .partnerInfo.union' + key).forEach((p) => { if (p.id) ev.sub[p.id] = readOne(p); });
      out[el.id] = ev;
    });
    return out;
  }

  // ------------------------------------------------------------ Différences
  const short = (id) => id.replace(/^\D+-?/, '#');
  const compLines = (c, pad) => Object.entries(c).map(([n, v]) => pad + '• ' + n + ' : ' + v.toLocaleString('de-DE'));
  const head = (ev) => '[' + (ev.mission || '?') + '] ' + ev.from + ' → ' + ev.to + ' · ' + (ev.total ? ev.total.toLocaleString('de-DE') + ' vaisseaux' : '') + (ev.arrival ? ' · arrivée ' + ev.arrival : '') + (ev.back ? ' · retour' : '');
  const bySub = (a, b) => (+a.split('-')[1] || 0) - (+b.split('-')[1] || 0);
  function diffComp(p, c, pad, id) {
    let n = 0;
    new Set([...Object.keys(p || {}), ...Object.keys(c || {})]).forEach((k) => {
      const d = (c[k] || 0) - ((p || {})[k] || 0);
      if (d > 0) { log(pad + '➕ ' + d.toLocaleString('de-DE') + ' ' + k + ' ajouté(s) à ' + id); n++; }
      else if (d < 0) { log(pad + '➖ ' + (-d).toLocaleString('de-DE') + ' ' + k + ' retiré(s) de ' + id); n++; }
    });
    return n;
  }
  function describe(id, ev, prefix) {
    log(prefix + 'Flotte ' + short(id) + ' ' + head(ev));
    compLines(ev.comp, '    ').forEach(log);
    Object.keys(ev.sub).sort(bySub).forEach((sid) => { const s = ev.sub[sid]; log('    ↳ groupement ' + short(sid) + ' depuis ' + s.from + (s.total ? ' · ' + s.total.toLocaleString('de-DE') + ' vaisseaux' : '')); compLines(s.comp, '        ').forEach(log); });
  }
  /** Retourne le nombre de changements notés. */
  function diff(prev, curr) {
    let n = 0;
    for (const [id, ev] of Object.entries(curr)) {
      const p = prev[id];
      if (!p) { describe(id, ev, '➕ Nouvelle '); n++; continue; }
      const sid = short(id);
      if (p.mission !== ev.mission) { log('🔄 ' + sid + ' mission ' + p.mission + ' → ' + ev.mission); n++; }
      if (p.total !== ev.total) { log('🔄 ' + sid + ' vaisseaux ' + p.total.toLocaleString('de-DE') + ' → ' + ev.total.toLocaleString('de-DE')); n++; }
      if (p.arrival !== ev.arrival && p.arrAt !== ev.arrAt) { log('🔄 ' + sid + ' arrivée ' + p.arrival + ' → ' + ev.arrival + ' (groupement ralenti ?)'); n++; }
      if (p.back !== ev.back) { log('↩️ ' + sid + ' rappelée : elle rentre vers ' + ev.to); n++; }
      n += diffComp(p.comp, ev.comp, '', sid);
      Object.keys(ev.sub).filter((s) => !p.sub[s]).sort(bySub).forEach((s) => { const x = ev.sub[s]; log('    ↳ ➕ ' + short(s) + ' rejoint ' + sid + ' depuis ' + x.from); compLines(x.comp, '        ').forEach(log); n++; });
      Object.keys(ev.sub).filter((s) => p.sub[s]).sort(bySub).forEach((s) => { n += diffComp(p.sub[s].comp, ev.sub[s].comp, '    ↳ ', short(s)); });
      Object.keys(p.sub).filter((s) => !ev.sub[s]).sort(bySub).forEach((s) => { log('    ↳ ➖ ' + short(s) + ' a quitté ' + sid); n++; });
    }
    for (const id of Object.keys(prev)) if (!curr[id]) { log('➖ Flotte ' + short(id) + ' disparue (arrivée ou rappelée) ' + head(prev[id])); n++; }
    return n;
  }

  // ------------------------------------------------------------ Suivi des scans
  const last = {};   // cible → dernier relevé
  let sig = '';
  function onScan() {
    if (!on('phal.journal')) return;
    const curr = readAll();
    if (!curr) return;
    const s = JSON.stringify(curr);
    if (s === sig) return;   // même contenu (redessin du jeu sans nouveau scan)
    sig = s;
    const t = target();
    const prev = last[t];
    if (!prev) {
      log('━━ Phalange sur ' + t + ' : ' + Object.keys(curr).length + ' flotte(s)');
      for (const [id, ev] of Object.entries(curr)) describe(id, ev, '• ');
    } else {
      const n = diff(prev, curr);
      if (n && on('phal.sound')) beep();
      if (n) flash(n);
    }
    last[t] = curr;
    decorate(curr);
    if (auto && !Object.keys(curr).length) { log('⏹ Plus aucune flotte visible : rafraîchissement automatique arrêté'); stopAuto(); }
  }
  let audio = null;
  function beep() {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const o = audio.createOscillator(), g = audio.createGain();
      o.frequency.value = 880; g.gain.value = 0.06; o.connect(g); g.connect(audio.destination);
      o.start(); o.stop(audio.currentTime + 0.15);
    } catch (e) {}
  }

  // ------------------------------------------------------------ Boutons dans la fenêtre de phalange
  let auto = 0, autoStart = 0, autoBtn = null;
  function startAuto() {
    if (auto || !onOpt('phal.auto')) return;
    const every = Math.max(5, +UI['phal.every'] || 10) * 1000;
    autoStart = Date.now();
    log('▶️ Rafraîchissement automatique toutes les ' + every / 1000 + ' s');
    auto = setInterval(() => {
      const a = refreshLink();
      if (!a) { log('⏹ Fenêtre de phalange fermée : rafraîchissement automatique arrêté'); stopAuto(); return; }
      if (Date.now() - autoStart > 3600e3) { log('⏹ Une heure écoulée : rafraîchissement automatique arrêté'); stopAuto(); return; }
      a.click();
    }, every);
    paintAuto();
  }
  function stopAuto() { if (!auto) return; clearInterval(auto); auto = 0; log('⏸ Rafraîchissement automatique arrêté'); paintAuto(); }
  const paintAuto = () => { if (autoBtn) { autoBtn.textContent = auto ? '⏸' : '⏯'; autoBtn.title = auto ? 'Arrêter le rafraîchissement automatique' : 'Rafraîchissement automatique (réglé dans Radar › Phalange)'; } };

  function btn(label, title, fn) {
    const b = document.createElement('a');
    b.href = '#'; b.className = 'radar-phal-btn'; b.textContent = label; b.title = title;
    b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); fn(); });
    return b;
  }
  function inject() {
    const a = refreshLink();
    if (!a || a.dataset.radarPhal) return;
    a.dataset.radarPhal = '1';
    const bar = a.closest('.ui-dialog-titlebar') || a.parentElement;
    const box = document.createElement('span');
    box.className = 'radar-phal-bar';
    box.append(btn('📝', 'Radar : journal de la phalange', showLog), btn('💾', 'Radar : télécharger le journal', download), btn('🗑', 'Radar : vider le journal', () => { if (confirm('Vider le journal de la phalange ?')) { logs = []; persist(); } }));
    if (onOpt('phal.auto')) { autoBtn = btn('⏯', '', () => (auto ? stopAuto() : startAuto())); box.append(autoBtn); paintAuto(); }
    const badge = document.createElement('span'); badge.className = 'radar-phal-flash'; box.append(badge);
    bar.appendChild(box);
  }
  function flash(n) {
    const b = document.querySelector('.radar-phal-flash');
    if (!b) return;
    b.textContent = n + ' changement' + (n > 1 ? 's' : '');
    b.classList.add('on'); clearTimeout(flash.t); flash.t = setTimeout(() => b.classList.remove('on'), 4000);
  }
  /** Bouton ⏱ par flotte : calculateur de temps de vol du site (flotte ennemie). */
  function decorate(curr) {
    if (!on('ev.enemyTime')) return;
    const wrap = document.getElementById('phalanxWrap');
    if (!wrap) return;
    for (const [id, ev] of Object.entries(curr)) {
      const el = wrap.querySelector('#' + CSS.escape(id));
      if (!el || !ev.arrAt || !ev.from || !ev.to || el.querySelector('a.radar-phal-time')) continue;
      const q = new URLSearchParams({ en: '1', from: ev.from, to: ev.to, arr: String(ev.arrAt) });
      const a = document.createElement('a');
      a.className = 'radar-phal-time'; a.target = '_blank'; a.rel = 'noopener'; a.textContent = '⏱';
      a.title = 'Radar Galactique : sa vitesse, son départ et son retour (calculateur de temps de vol)';
      a.href = SITE + '/outils/temps-de-vol#' + q.toString();
      (el.querySelector('li.destCoords') || el).appendChild(a);
    }
  }
  function showLog() {
    document.getElementById('radar-phal-log')?.remove();
    const ov = document.createElement('div'); ov.id = 'radar-phal-log';
    const box = document.createElement('div'); box.className = 'radar-phal-modal';
    const h = document.createElement('h3'); h.textContent = 'Radar · journal de la phalange (' + logs.length + ' lignes)';
    const ta = document.createElement('textarea'); ta.readOnly = true; ta.value = logs.join('\n');
    const close = document.createElement('button'); close.type = 'button'; close.textContent = 'Fermer';
    close.addEventListener('click', () => ov.remove());
    ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); });
    box.append(h, ta, close); ov.append(box); document.body.append(ov);
    ta.scrollTop = ta.scrollHeight;
  }
  function download() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([logs.join('\n')], { type: 'text/plain' }));
    a.download = 'radar-phalange-' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-') + '.txt';
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // Touche R : même clic que « Rafraîchir » du jeu (un appui = un scan), quand la fenêtre de phalange est ouverte
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'r' && e.key !== 'R') return;
    if (e.ctrlKey || e.metaKey || e.altKey || /input|textarea|select/i.test((e.target.tagName || '')) || e.target.isContentEditable) return;
    if (!on('phal.journal')) return;
    const a = refreshLink();
    if (a) { e.preventDefault(); a.click(); }
  });

  // Observateur : la fenêtre de phalange arrive ou est rechargée (les comptes à rebours, du texte, sont ignorés)
  let t = 0;
  new MutationObserver((muts) => {
    const real = (n) => n.nodeType === 1 && !/^radar/.test(String(n.className || '') + (n.id || ''));
    if (!muts.some((m) => [...m.addedNodes].some(real) || [...m.removedNodes].some(real))) return;
    clearTimeout(t);
    t = setTimeout(() => { if (refreshLink()) { inject(); onScan(); } else if (auto) stopAuto(); }, 350);
  }).observe(document.body, { childList: true, subtree: true });

  api.storage.local.get('inPageUI', (s) => { UI = (s && s.inPageUI) || {}; });
  api.storage.onChanged.addListener((ch) => { if (ch.inPageUI) { UI = ch.inPageUI.newValue || {}; if (!onOpt('phal.auto')) stopAuto(); } });
})();
