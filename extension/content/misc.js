/*
 * Petites fonctions d'AntiGame, toutes réglables dans le panneau :
 *  - U32 / O54 : touches F1 à F12 = planètes de la liste (Maj = leur lune), numéros affichés ; F5 (recharger) et F12 (outils) gardés ;
 *  - O04 : titre de l'onglet = prochain événement (compte à rebours, type) et univers ;
 *  - B02 : heure de fin dans la fiche d'un bâtiment, d'une recherche ou d'une unité (durée × quantité) ;
 *  - B20 : boutons +10, +100, ×10 à côté de la quantité au chantier spatial et à la défense ;
 *  - C20-C30 : galaxie, lignes colorées selon le statut du joueur (inactif, vacances, honorable, fort, débutant, hors-la-loi).
 * Lecture de la page et clics sur les liens du jeu seulement.
 */
(function () {
  'use strict';
  if (window.__radarMisc) return;
  window.__radarMisc = true;
  const api = globalThis.browser || chrome;
  let UI = {};
  const on = (k) => UI[k] !== false;
  const $ = (s, r) => (r || document).querySelector(s);
  const typing = (e) => { const t = e.composedPath ? e.composedPath()[0] : e.target; return t && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName)); };

  // ------------------------------------------------------------ F1–F12 : planètes (Maj : lune)
  const FKEYS = ['F1', 'F2', 'F3', 'F4', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11'];   // F5 recharge, F12 outils : laissées au navigateur
  document.addEventListener('keydown', (e) => {
    if (!on('keys.planets') || e.ctrlKey || e.altKey || e.metaKey || typing(e)) return;
    const i = FKEYS.indexOf(e.key); if (i < 0) return;
    const sp = document.querySelectorAll('#planetList .smallplanet')[i]; if (!sp) return;
    const a = e.shiftKey ? sp.querySelector('a.moonlink') : sp.querySelector('a.planetlink');
    if (!a) return;
    e.preventDefault();
    location.href = a.getAttribute('href') || a.getAttribute('data-link');
  }, true);
  function numberPlanets() {
    document.querySelectorAll('#planetList .smallplanet').forEach((sp, i) => {
      let k = sp.querySelector('.radar-fkey');
      if (!on('keys.planets') || i >= FKEYS.length) { if (k) k.remove(); return; }
      if (!k) { k = document.createElement('span'); k.className = 'radar-fkey'; sp.append(k); }
      k.textContent = FKEYS[i]; k.title = FKEYS[i] + ' : planète · Maj + ' + FKEYS[i] + ' : lune';
    });
  }

  // ------------------------------------------------------------ Titre de l'onglet : prochain événement
  const uni = (document.querySelector('meta[name="ogame-universe-name"]') || {}).content || '';
  const baseTitle = document.title;
  function title() {
    if (!on('title.next') || /^⚠/.test(document.title)) return;
    const box = $('#eventboxFilled'); if (!box) return;
    const cd = ((box.querySelector('.countdown') || {}).textContent || '').trim();
    const type = ((box.querySelector('.next_event span[class]:not(.countdown)') || {}).textContent || '').trim();
    // @strict-remove
    const hostile = !!box.querySelector('.next_event .hostile');
    // @strict-end
    // @strict-remove
    const t = cd ? (hostile ? '⚔ ' : '') + cd + (type ? ' · ' + type : '') + (uni ? ' · ' + uni : '') : baseTitle;
    // @strict-end
    // @strict-add const t = cd ? cd + (type ? ' · ' + type : '') + (uni ? ' · ' + uni : '') : baseTitle;   // pas de signe d'attaque dans le titre (règle 6)
    if (document.title !== t) document.title = t;
  }

  // ------------------------------------------------------------ Fiche : heure de fin, boutons de quantité
  /** « PT1H2M3S », « 1j 2h 3m 4s », « 2h 5m » → secondes */
  function dur(el) {
    if (!el) return 0;
    const iso = el.getAttribute && (el.getAttribute('datetime') || '');
    let m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso);
    if (m && iso.length > 1) return (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0);
    const t = (el.textContent || '').toLowerCase();
    let s = 0, any = false;
    const re = /(\d+)\s*(sem|w|j|d|h|m|s)/g;
    while ((m = re.exec(t))) { any = true; s += +m[1] * ({ sem: 604800, w: 604800, j: 86400, d: 86400, h: 3600, m: 60, s: 1 })[m[2]]; }
    return any ? s : 0;
  }
  function detail() {
    const box = $('#technologydetails'); if (!box) return;
    const li = box.querySelector('.build_duration, [class*="build_duration"], .production_time');
    const tEl = li && (li.querySelector('time') || li.querySelector('.value') || li);
    const amt = box.querySelector('#build_amount') || $('#build_amount');
    const n = amt ? Math.max(1, +amt.value || 1) : 1;
    let end = box.querySelector('.radar-endtime');
    const s = dur(tEl);
    if (!on('detail.end') || !s || !li) { if (end) end.remove(); }
    else {
      if (!end) { end = document.createElement('div'); end.className = 'radar-endtime'; li.after(end); }
      const total = s * n, at = new Date(Date.now() + total * 1000);
      const same = at.toDateString() === new Date().toDateString();
      end.textContent = 'Fin : ' + at.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) + (same ? '' : ' le ' + at.toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: '2-digit' })) + (n > 1 ? ' (' + n.toLocaleString('fr-FR') + ' unités)' : '');
    }
    // Boutons +10 / +100 / ×10 (chantier spatial, défense)
    let bar = box.querySelector('.radar-amtbar');
    // @strict-add if (bar) bar.remove(); return;   // version officielle : aucune saisie dans un champ du jeu
    // @strict-remove
    if (!on('detail.amount') || !amt) { if (bar) bar.remove(); return; }
    if (bar) return;
    bar = document.createElement('span'); bar.className = 'radar-amtbar';
    const set = (v) => { amt.value = String(Math.max(0, Math.floor(v))); ['input', 'keyup', 'change'].forEach((ev) => amt.dispatchEvent(new Event(ev, { bubbles: true }))); amt.focus(); };
    [['+10', (v) => v + 10], ['+100', (v) => v + 100], ['×10', (v) => Math.max(1, v) * 10], ['0', () => 0]].forEach(([l, f]) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = l; b.title = l === '0' ? 'Remettre à 0' : 'Quantité ' + l;
      b.addEventListener('click', (e) => { e.preventDefault(); set(f(+amt.value || 0)); });
      bar.append(b);
    });
    amt.after(bar);
    // @strict-end
  }

  // ------------------------------------------------------------ Galaxie : lignes selon le statut du joueur
  const STATUS = ['inactive', 'longinactive', 'vacation', 'honorableTarget', 'strong', 'noob', 'outlaw', 'banned', 'admin'];
  function galaxy() {
    document.querySelectorAll('#galaxyContent .galaxyRow').forEach((row) => {
      const sp = row.querySelector('.cellPlayerName span[class*="status_abbr_"]');
      const st = sp ? ((/status_abbr_(\w+)/.exec(sp.className) || [])[1] || '') : '';
      STATUS.forEach((x) => row.classList.toggle('radar-st-' + x, on('gx.status') && st === x));
    });
  }

  function tick() { try { numberPlanets(); title(); detail(); galaxy(); } catch (e) { /* jamais gêner la page */ } }
  // ------------------------------------------------------------ Liens perso dans le menu de gauche (comme OGame UI++)
  // Liste réglée dans Alt+R › Raccourcis et fiches ; seulement des adresses http(s), ouvertes dans un nouvel onglet.
  let links = [];
  function menuLinks() {
    const menu = document.querySelector('#menuTable');
    if (!menu) return;
    menu.querySelectorAll('li.radar-mylink').forEach((n) => n.remove());
    if (!on('menu.links')) return;
    links.filter((l) => l && /^https?:\/\//i.test(l.url || '')).slice(0, 12).forEach((l) => {
      const li = document.createElement('li'); li.className = 'radar-mylink';
      const ic = document.createElement('span'); ic.className = 'menu_icon';
      const a = document.createElement('a'); a.className = 'menubutton'; a.href = l.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.title = l.url;
      const t = document.createElement('span'); t.className = 'textlabel'; t.textContent = '↗ ' + (l.label || l.url).slice(0, 24);
      a.append(t); li.append(ic, a); menu.append(li);
    });
  }
  api.storage.local.get('menuLinks', (s) => { links = (s && s.menuLinks) || []; menuLinks(); });
  api.storage.onChanged.addListener((ch) => { if (ch.menuLinks) { links = ch.menuLinks.newValue || []; menuLinks(); } if (ch.inPageUI) setTimeout(menuLinks, 0); });

  api.storage.local.get('inPageUI', (s) => { UI = (s && s.inPageUI) || {}; tick(); });
  api.storage.onChanged.addListener((ch) => { if (ch.inPageUI) { UI = ch.inPageUI.newValue || {}; if (!on('title.next')) document.title = baseTitle; tick(); } });
  setInterval(tick, 1000);
  document.addEventListener('input', (e) => { if (e.target && e.target.id === 'build_amount') setTimeout(detail, 50); }, true);
})();
