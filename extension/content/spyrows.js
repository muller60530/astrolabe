/*
 * Onglet Espionnage, vue compacte du jeu : les lignes d'origine sont enrichies au lieu d'un tableau à part.
 *  - Chaque ligne devient une grille titrée : Cible (pseudo, état écrit en clair, coordonnées), Butin (+ GT),
 *    Flotte, Défense (valeur, « aucune » ou « ? » si non vue), Activité (Actif / n min / Inactif), Reçu (âge).
 *    Les cellules du jeu sont masquées mais toujours lues ; ses boutons restent accessibles par « ⋯ ».
 *  - Liseré à gauche et étiquette : À nu (vert), Défendue (orange), Flotte (rouge), Non vue (gris).
 *  - Actions Radar dans la colonne Actions : attaquer (page d'envoi préremplie, tu envoies toi-même),
 *    ajouter aux cibles d'alliance (le simulateur reste le bouton du jeu). Ce sont les boutons du bandeau Radar du rapport, déclenchés depuis la ligne.
 *  - Au survol de la ligne : ressources, flotte et défense en détail. Un clic ouvre toujours le rapport en grand (jeu).
 *  - Barre au-dessus de la liste : résumé (cibles, à piller, à nu), tri par butin, filtres par contenu et âge,
 *    masquer les cibles déjà attaquées.
 * Lecture de la page seulement ; rien n'est envoyé au jeu ni au site par ce module.
 * Réglage : « spy.rows » (actif par défaut). Le tableau « Cibles » séparé (« inline ») devient désactivé par défaut.
 */
(function () {
  'use strict';
  const api = globalThis.browser || chrome;
  if (!/component=messages/.test(location.search)) return;
  let UI = {}, CFG = { sort: '', kinds: {}, fresh: false, hideAttacked: true, table: true };
  let SPEED = {};   // vitesse réelle des vaisseaux (lue sur la page Flotte)
  // Trajet vers la cible depuis la planète active : grand transporteur, vitesse 100 %, vitesse de flotte « guerre » de l'univers
  const metaN = (n) => +((document.querySelector('meta[name="' + n + '"]') || {}).content || 0);
  const metaS = (n) => (document.querySelector('meta[name="' + n + '"]') || {}).content || '';
  function trip(coords) {
    const C = window.RadarCalc, v = +SPEED[203] || 0, from = metaS('ogame-planet-coordinates');
    if (!C || !C.distance || !v || !from || !/^\d+:\d+:\d+$/.test(coords || '')) return 0;
    const a = from.split(':').map(Number), b = coords.split(':').map(Number);
    const dist = C.distance(a, b, { galaxies: metaN('ogame-universe-galaxies') || 9, systems: metaN('ogame-universe-systems') || 499,
      donutGalaxy: metaS('ogame-donut-galaxy') !== '0', donutSystem: metaS('ogame-donut-system') !== '0' });
    const fs = metaN('ogame-universe-speed-fleet-war') || metaN('ogame-universe-speed-fleet-peaceful') || metaN('ogame-universe-speed-fleet') || 1;
    return C.duration(dist, v, 100, fs);
  }
  const dur = (s) => s < 3600 ? Math.max(1, Math.round(s / 60)) + ' min' : Math.floor(s / 3600) + ' h ' + String(Math.round(s % 3600 / 60)).padStart(2, '0');
  let NOSPY = [];   // noms des joueurs « Ne pas sonder » (liste perso + alliance si partagée)
  const loadNoSpy = (o) => { const mine = ((o.noSpy || {})[location.host]) || {}; const sh = UI['nospy.share'] === true && o.noSpyShared ? o.noSpyShared.players || {} : {}; NOSPY = Object.values(Object.assign({}, sh, mine)).map((x) => (x.name || '').toLowerCase()).filter(Boolean); };
  const on = () => UI['spy.rows'] !== false;
  const fmt = (n) => n >= 1e9 ? (n / 1e9).toFixed(2).replace('.', ',') + ' Md' : n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 1 : 2).replace('.', ',') + ' M' : n >= 1e3 ? Math.round(n / 1e3) + ' k' : String(Math.round(n));
  const fmt1 = (n) => n >= 1e9 ? (n / 1e9).toFixed(1).replace('.', ',') + ' Md' : n >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' M' : n >= 1e3 ? Math.round(n / 1e3) + ' k' : String(Math.round(n));
  const NAMES = { 202: 'PT', 203: 'GT', 204: 'chasseurs légers', 205: 'chasseurs lourds', 206: 'croiseurs', 207: 'VB', 208: 'colonisateurs', 209: 'recycleurs', 210: 'sondes', 211: 'bombardiers', 212: 'satellites', 213: 'destructeurs', 214: 'EDLM', 215: 'traqueurs', 217: 'foreuses', 218: 'faucheurs', 219: 'éclaireurs',
    401: 'lanceurs', 402: 'LLé', 403: 'LLo', 404: 'Gauss', 405: 'ions', 406: 'plasma', 407: 'petit bouclier', 408: 'grand bouclier', 502: 'missiles d\'interception', 503: 'missiles interplanétaires' };

  function rawOf(msg) {
    const r = msg.querySelector('.rawMessageData');
    if (!r) return null;
    const j = (k) => { try { return JSON.parse(r.getAttribute('data-raw-' + k) || 'null'); } catch (e) { return null; } };
    const n = (k) => +(r.getAttribute('data-raw-' + k) || 0);
    const metal = n('metal'), crystal = n('crystal'), deuterium = n('deuterium'), pct = n('loot') || 50;
    const loot = window.RadarCalc ? window.RadarCalc.plunder({ metal, crystal, deuterium }, Infinity, pct / 100).available : Math.floor((metal + crystal + deuterium) * pct / 100);
    const fleet = j('fleet'), def = j('defense');
    const hiddenShips = r.getAttribute('data-raw-hiddenships'), hiddenDef = r.getAttribute('data-raw-hiddendef');
    return { metal, crystal, deuterium, pct, loot, fleet, def, fv: n('fleetvalue'), dv: n('defensevalue'), activity: n('activity'), age: n('reportage'),
      attacking: n('attacking') > 0, seen: !(hiddenShips === '1' || hiddenDef === '1') && fleet !== null && def !== null };
  }
  // Icônes au trait (SVG), comme la maquette
  const svg = (d, w) => '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (w || 2.2) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  const ICON = { go: svg('<path d="M5 19 19 5M12 5h7v7"/>', 2.6), add: svg('<path d="M12 5v14M5 12h14"/>'), done: svg('<path d="m5 12 5 5 9-10"/>', 2.6), more: svg('<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>', 2.6),
    sim: svg('<path d="M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2"/>', 2),
    ship: svg('<path d="M4 14l8-10 8 10-8 6z"/><path d="M12 4v16"/>', 2), shield: svg('<path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z"/>', 2) };
  const kindOf = (x) => !x.seen ? 'unknown' : x.fv > 0 ? 'fleet' : x.dv > 0 ? 'def' : 'res';
  const COLORS = { res: '#46d483', def: '#ffb347', fleet: '#e0524a', unknown: '#6f849a' };
  const list = (o) => Object.entries(o || {}).filter(([, v]) => +v > 0).map(([k, v]) => (+v).toLocaleString('fr-FR') + ' ' + (NAMES[k] || '#' + k)).join(' · ');

  const KIND = { res: ['À nu', 'Ni flotte ni défense : pillage sans pertes'], def: ['Défendue', 'Défense seulement, pas de flotte'], fleet: ['Flotte', 'Flotte à quai'], unknown: ['Non vue', 'Le rapport ne montre pas tout (sondes insuffisantes)'] };
  const ago = (s) => s < 60 ? s + ' s' : s < 3600 ? Math.floor(s / 60) + ' min' : s < 86400 ? Math.floor(s / 3600) + ' h' : Math.floor(s / 86400) + ' j';
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  /** Activité : couleur et libellé clairs (rouge = connecté il y a peu, vert = inactif depuis plus d'une heure). */
  function activityOf(x, txt) {
    const t = (txt || '').replace(/\s+/g, ' ').trim();
    if (x.activity === -1 || /60/.test(t) || (!x.activity && !t)) return ['off', 'Inactif', 'Pas d\'activité depuis plus d\'une heure'];
    const m = x.activity > 0 ? x.activity : (+(t.match(/\d+/) || [0])[0]);
    return m <= 15 ? ['hot', 'Actif', 'Activité il y a moins de 15 min : le joueur est peut-être connecté'] : ['warm', m + ' min', 'Dernière activité il y a ' + m + ' min'];
  }
  function decorate(msg) {
    const x = rawOf(msg);
    const box = msg.querySelector('.msgFilteredHeaderContainer');
    if (!x || !box) return null;
    const k = kindOf(x);
    msg.dataset.radarKind = k;
    msg.dataset.radarLoot = x.loot;
    msg.dataset.radarAge = x.age;
    msg.dataset.radarAttacking = x.attacking ? 1 : 0;
    const bar0 = msg.querySelector('.radar-bar:not(.radar-combat)');
    const key = String(x.loot) + k + x.age + (bar0 ? 'b' + bar0.childElementCount : '') + NOSPY.length;
    if (box.dataset.radarSr === key) { x.rate = +msg.dataset.radarRate || 0; x.trip = +msg.dataset.radarTrip || 0; return x; }
    box.dataset.radarSr = key;
    box.querySelectorAll('.radar-sr-cell').forEach((n) => n.remove());
    const row = msg.querySelector('.msgFilteredHeaderRow');
    if (row) { row.style.boxShadow = ''; row.dataset.radarKind = k; }
    const w2 = (msg.querySelector('.radar-bar:not(.radar-combat)') || document).querySelector('.radar-wave2');
    const gt = window.RadarCalc ? window.RadarCalc.transportersNeeded(x.loot, 203, 0) : Math.ceil(x.loot / 25000);
    // Données reprises des cellules du jeu (masquées) : pseudo, coordonnées, activité
    const nameCell = box.querySelector('.msgFilteredHeaderCell_playerName');
    const name = nameCell ? (nameCell.innerText || nameCell.textContent || '').replace(/\s+/g, ' ').trim() : '';
    const coordA = box.querySelector('.msgFilteredHeaderCell_coordinates a');
    const coords = coordA ? coordA.textContent.trim() : (box.querySelector('.msgFilteredHeaderCell_coordinates') || {}).textContent || '';
    const tt = trip(coords.replace(/[\[\]\s]/g, '')), rate = tt > 0 ? x.loot / (2 * tt) * 3600 : 0;
    x.trip = tt; x.rate = rate; msg.dataset.radarRate = rate; msg.dataset.radarTrip = tt;
    const resTot = x.metal + x.crystal + x.deuterium || 1, part = (v) => (v / resTot * 100).toFixed(1) + '%';
    const lootOf = (v) => Math.floor(v * x.pct / 100).toLocaleString('fr-FR');
    const actCell = box.querySelector('.msgFilteredHeaderCell_activity');
    const [ac, al, at] = activityOf(x, actCell && actCell.textContent);
    const val = (v, seen, icon, label) => !seen ? '<span class="radar-sr-na" title="' + label + ' non vue">?</span>'
      : v > 0 ? '<span class="radar-sr-val ' + icon + '">' + ICON[icon] + fmt1(v) + '</span>' : '<span class="radar-sr-none" title="Aucune">—</span>';
    const g = document.createElement('div');
    g.className = 'radar-sr-cell radar-sr-grid';
    g.innerHTML =
      '<div class="c who"><span class="nm" title="' + esc(name) + '">' + esc(name || '—') + '</span>'
        + '<span class="sub"><span class="tag ' + k + '" title="' + KIND[k][1] + '">' + KIND[k][0] + '</span>' + (NOSPY.includes(name.toLowerCase()) ? '<span class="tag nospy" title="Joueur dans ta liste « Ne pas sonder »">Ne pas sonder</span>' : '') + (coords ? '<a class="co" href="' + (coordA ? esc(coordA.href) : '#') + '">' + esc(coords.trim()) + '</a>' : '') + '</span></div>'
      + '<div class="c loot" title="Butin à ' + x.pct + ' % : ' + x.loot.toLocaleString('fr-FR') + '&#10;Métal ' + lootOf(x.metal) + ' · Cristal ' + lootOf(x.crystal) + ' · Deutérium ' + lootOf(x.deuterium) + '&#10;Sur place : ' + (x.metal + x.crystal + x.deuterium).toLocaleString('fr-FR') + '"><b>' + fmt(x.loot) + '</b>'
        + '<span class="mcd" aria-hidden="true"><i style="width:' + part(x.metal) + ';background:#a1a5b8"></i><i style="width:' + part(x.crystal) + ';background:#6ab7e8"></i><i style="width:' + part(x.deuterium) + ';background:#43c59e"></i></span><span class="sub">' + gt.toLocaleString('fr-FR') + ' GT' + (w2 ? '<a class="w2" href="' + esc(w2.href) + '" title="' + esc(w2.title) + '">2e ' + fmt(+w2.dataset.loot) + '</a>' : '') + '</span></div>'
      + '<div class="c trip" title="' + (tt ? 'Aller en grands transporteurs à 100 % depuis ta planète active : ' + dur(tt) + ' (aller-retour ' + dur(2 * tt) + ')&#10;Rentabilité : ' + fmt(rate) + ' de butin par heure de vol' : 'Ouvre une fois la page Flotte pour que Radar connaisse la vitesse réelle de tes vaisseaux') + '">'
        + (tt ? '<b>' + dur(tt) + '</b><span class="sub">' + (rate > 0 ? '<span class="rate">' + fmt1(rate) + '/h</span>' : '<span class="radar-sr-none">—</span>') + '</span>' : '<span class="radar-sr-na">?</span>') + '</div>'
      + '<div class="c fd" title="Flotte : ' + (x.fleet ? esc(list(x.fleet)) || 'aucune' : 'non vue') + '&#10;Défense : ' + (x.def ? esc(list(x.def)) || 'aucune' : 'non vue') + '">'
        + '<span class="ln">' + val(x.fv, x.fleet !== null, 'ship', 'Flotte') + '</span><span class="ln">' + val(x.dv, x.def !== null, 'shield', 'Défense') + '</span></div>'
      + '<div class="c act ' + ac + '" title="' + at + ' · rapport reçu il y a ' + ago(x.age) + '"><span class="ln"><i></i>' + al + '</span><span class="sub">il y a ' + ago(x.age) + '</span></div>'
      + '<div class="c acts"></div>';
    const w2a = g.querySelector('a.w2'); if (w2a) w2a.addEventListener('click', (e) => e.stopPropagation());
    const acts = g.querySelector('.acts');
    const bar = msg.querySelector('.radar-bar:not(.radar-combat)');
    const mk = (html, title, cls, target) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'radar-sr-btn ' + cls; b.title = title; b.setAttribute('aria-label', title);
      b.innerHTML = html;
      b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (target) { target.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); target.click(); } if (cls === 'add') b.innerHTML = ICON.done; });
      acts.appendChild(b);
    };
    if (bar) {
      const btns = [...bar.querySelectorAll('.radar-btn')];
      if (bar.querySelector('.radar-attack')) mk(ICON.go + '<span>Attaquer</span>', 'Page d\'envoi préremplie (' + gt.toLocaleString('fr-FR') + ' GT) : tu cliques toi-même sur « Envoyer »', 'go', bar.querySelector('.radar-attack'));
      const sim = btns.find((b) => /Simuler/.test(b.textContent));
      if (sim) mk(ICON.sim, 'Simulateur prérempli avec ton compte (touche S)', 'sim', sim);
      const plus = btns.find((b) => b.textContent.trim() === '＋');
      if (plus) mk(ICON.add, 'Ajouter aux cibles', 'add', plus);
    }
    // ⋯ : affiche les boutons du jeu (favori, simulateur, partage…) sous la ligne
    const more = document.createElement('button'); more.type = 'button'; more.className = 'radar-sr-btn more'; more.title = 'Autres actions du jeu (simulateur, partage, favori…)'; more.setAttribute('aria-label', more.title); more.innerHTML = ICON.more;
    more.addEventListener('click', (e) => {
      e.preventDefault(); e.stopPropagation();
      document.querySelectorAll('.radar-sr-open').forEach((m) => { if (m !== msg) m.classList.remove('radar-sr-open'); });
      msg.classList.toggle('radar-sr-open');
      document.body.classList.toggle('radar-sr-menu', !!document.querySelector('.radar-sr-open'));
      // Liste ancrée sous le bouton ⋯ (bord droit aligné sur le bouton), au-dessus s'il n'y a pas la place en dessous
      const menu = msg.querySelector('.msgFilteredHeaderCell_actions'), cont = msg.querySelector('.msgFilteredHeaderContainer');
      if (menu && cont && msg.classList.contains('radar-sr-open')) {
        const op = menu.offsetParent || cont, cb = op.getBoundingClientRect(), bb = more.getBoundingClientRect();
        menu.style.setProperty('right', Math.max(0, Math.round(cb.right - bb.right)) + 'px', 'important');
        menu.style.setProperty('top', Math.round(bb.bottom - cb.top + 6) + 'px', 'important');
        menu.style.setProperty('bottom', 'auto', 'important');
        requestAnimationFrame(() => {
          const mb = menu.getBoundingClientRect();
          if (mb.bottom > window.innerHeight - 8 && bb.top - mb.height - 6 > 8) {
            menu.style.setProperty('top', 'auto', 'important');
            menu.style.setProperty('bottom', Math.round(cb.bottom - bb.top + 6) + 'px', 'important');
          }
        });
      }
      // Libellé lisible à côté de chaque icône du jeu (son infobulle)
      msg.querySelectorAll('.msgFilteredHeaderCell_actions gradient-button > button, .msgFilteredHeaderCell_actions button').forEach((b) => {
        if (b.querySelector('.radar-sr-lab')) return;
        const t = (b.getAttribute('data-tooltip-title') || b.title || b.getAttribute('aria-label') || (b.closest('[data-tooltip-title]') || {}).getAttribute?.('data-tooltip-title') || '').replace(/<[^>]+>/g, '').trim();
        // Le simulateur du jeu est remplacé par celui de Radar Galactique (même bouton que « Simuler », prérempli avec ton compte)
        const ourSim = msg.querySelector('.radar-bar:not(.radar-combat)') && [...msg.querySelectorAll('.radar-bar:not(.radar-combat) .radar-btn')].find((x2) => /Simuler/.test(x2.textContent));
        const isSim = /simulat/i.test(t) && !/^ces donn[ée]es|api/i.test(t);
        if (isSim && ourSim && !b.dataset.radarSim) {
          b.dataset.radarSim = '1';
          const go = (ev) => { ev.preventDefault(); ev.stopImmediatePropagation(); ourSim.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); ourSim.click(); msg.classList.remove('radar-sr-open'); document.body.classList.remove('radar-sr-menu'); };
          b.addEventListener('click', go, true); b.addEventListener('mousedown', (ev) => ev.stopImmediatePropagation(), true);
          const gb = b.closest('gradient-button'); if (gb) gb.addEventListener('click', (ev) => { if (ev.target === gb) go(ev); }, true);
        }
        const short = isSim && ourSim ? 'Simuler sur Radar Galactique' : /^ces donn[ée]es|api/i.test(t) ? 'Clé API (simulateur)' : t.length > 34 ? t.slice(0, 32) + '…' : t;
        if (short) { const sp = document.createElement('span'); sp.className = 'radar-sr-lab'; sp.textContent = short.charAt(0).toUpperCase() + short.slice(1); b.appendChild(sp); }
        // Le libellé est écrit : plus de bulle d'aide du jeu (ni du navigateur) par-dessus le menu au survol
        [b, b.closest('gradient-button'), ...b.querySelectorAll('[data-tooltip-title], [title]')].forEach((n) => {
          if (!n) return;
          ['data-tooltip-title', 'title'].forEach((a) => { if (n.hasAttribute(a)) { n.setAttribute('data-radar-' + a, n.getAttribute(a)); n.removeAttribute(a); } });
          n.classList.remove('tooltip', 'tooltipHTML', 'tooltipRight', 'tooltipLeft', 'js_hideTipOnMobile');
        });
      });
    });
    acts.appendChild(more);
    box.prepend(g);
    return x;
  }

  /** En-tête des colonnes, aligné sur les lignes ; clic = tri. */
  function headers() {
    let h = document.getElementById('radar-sr-head');
    if (!h) { h = document.createElement('div'); h.id = 'radar-sr-head'; h.className = 'radar-sr-grid'; }
    const col = (k, label, title) => '<div class="c' + (k ? ' sort' + (CFG.sort === k ? ' on' : '') : '') + '"' + (k ? ' data-k="' + k + '"' : '') + ' title="' + title + '">' + label + (k ? '<i>' + (CFG.sort === k ? '▼' : '') + '</i>' : '') + '</div>';
    h.innerHTML = col('', 'Cible', 'Joueur, état de la cible et coordonnées') + col('loot', 'Butin', 'Trier par butin') + col('rate', 'Trajet', 'Durée de l\'aller en grands transporteurs et butin par heure de vol · clic : les plus rentables d\'abord') + col('fleet', 'Forces', 'Flotte (en haut) et défense (en bas) · clic : trier par flotte')
      + col('age', 'Activité', 'Activité du joueur et âge du rapport · clic : les plus récents d\'abord') + '<div class="c"></div>';
    h.querySelectorAll('.sort').forEach((c) => c.addEventListener('click', (e) => { e.stopPropagation(); CFG.sort = CFG.sort === c.dataset.k ? '' : c.dataset.k; save(); run(); }));
    return h;
  }

  function summary(msgs, data) {
    const row = document.getElementById('filteredHeadersRow');
    if (!row) return;
    let bar = document.getElementById('radar-sr-bar');
    if (!bar) { bar = document.createElement('div'); bar.id = 'radar-sr-bar'; row.before(bar); }
    const shown = data.filter((d) => !d.hidden);
    const loot = shown.reduce((t, d) => t + d.x.loot, 0), nude = shown.filter((d) => d.k === 'res').length, att = data.filter((d) => d.x.attacking).length;
    const count = (k) => data.filter((d) => d.k === k).length;
    const chip = (label, active, cb, color) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'radar-sr-chip' + (active ? ' on' : ''); if (color && active) b.style.borderColor = color; b.textContent = label; b.onclick = (e) => { e.preventDefault(); cb(); save(); run(); }; return b; };
    const head = document.createElement('div'); head.className = 'radar-sr-sum';
    head.innerHTML = '<b>' + shown.length + '</b> cible' + (shown.length > 1 ? 's' : '') + ' · <b class="o">' + fmt(loot) + '</b> à piller · <b class="g">' + nude + '</b> à nu'
      + (att && CFG.hideAttacked ? ' · <span class="m">' + att + ' déjà attaquée' + (att > 1 ? 's' : '') + ', masquée' + (att > 1 ? 's' : '') + '</span>' : '');
    const chips = document.createElement('div'); chips.className = 'radar-sr-chips';
    const tog = (k) => () => { CFG.kinds[k] = !CFG.kinds[k]; };
    chips.append(
      chip('À nu · ' + count('res'), CFG.kinds.res, tog('res'), COLORS.res),
      chip('Défendues · ' + count('def'), CFG.kinds.def, tog('def'), COLORS.def),
      chip('Avec flotte · ' + count('fleet'), CFG.kinds.fleet, tog('fleet'), COLORS.fleet),
      chip('Reçus il y a moins d\'1 h', CFG.fresh, () => { CFG.fresh = !CFG.fresh; }),
      chip('Sans les attaquées', CFG.hideAttacked, () => { CFG.hideAttacked = !CFG.hideAttacked; }));
    const lab = document.createElement('span'); lab.className = 'radar-sr-lab'; lab.textContent = 'Filtrer :';
    chips.prepend(lab);
    // File de raids : les cibles affichées (filtres et tri appliqués), dans l'ordre de la liste
    const order = [...(msgs[0] && msgs[0].parentElement ? msgs[0].parentElement.children : [])];
    const queue = shown.filter((d) => d.x.loot > 0 && d.m.querySelector('.radar-bar:not(.radar-combat) .radar-attack'))
      .sort((a, b) => order.indexOf(a.m) - order.indexOf(b.m));
    if (queue.length) {
      const q = document.createElement('button'); q.type = 'button'; q.className = 'radar-sr-chip radar-sr-queue';
      q.textContent = '▶ Enchaîner ' + queue.length + ' raid' + (queue.length > 1 ? 's' : '');
      q.title = 'Ouvre la page d\'envoi préremplie de chaque cible affichée, l\'une après l\'autre (' + fmt(queue.reduce((t, d) => t + d.x.loot, 0)) + ' à piller). Tu cliques toi-même sur « Envoyer » à chaque fois, puis « Suivant » dans le panneau.';
      q.onclick = (e) => {
        e.preventDefault();
        const items = queue.map((d) => {
          const a = d.m.querySelector('.radar-bar:not(.radar-combat) .radar-attack');
          const box = d.m.querySelector('.msgFilteredHeaderContainer') || d.m;
          const name = (box.querySelector('.msgFilteredHeaderCell_playerName, .playerName') || {}).textContent || '';
          const co = (box.querySelector('.msgFilteredHeaderCell_coordinates, .txt_link') || {}).textContent || '';
          return { url: a.href, coords: co.trim(), name: name.trim(), loot: d.x.loot, count: (a.textContent.split('·')[1] || '').trim(), msgId: d.m.dataset.msgId, at: d.x.at };
        });
        api.storage.local.get('raidQueue').then((o) => {
          const all = o.raidQueue || {}; all[location.host] = { at: Date.now(), i: 0, items };
          return api.storage.local.set({ raidQueue: all });
        }).then(() => { location.href = items[0].url; });
      };
      chips.append(q);
    }
    const viewBtn = chip(CFG.table ? '☰ Vue cartes' : '▦ Vue tableau', false, () => { CFG.table = !CFG.table; });
    viewBtn.title = CFG.table ? 'Afficher chaque rapport en carte détaillée' : 'Tableau compact de toutes les cibles, comme AntiGame';
    chips.insertBefore(viewBtn, chips.querySelector('.radar-sr-queue'));
    document.body.classList.toggle('radar-sr-tbl', !!CFG.table);
    bar.replaceChildren(head, chips, CFG.table ? table(shown) : headers());
  }

  /**
   * Tableau compact (inspiré de la vue d'AntiGame) : une ligne par cible, chiffres exacts, tri par colonne,
   * actions en icônes, total en bas ; clic sur une ligne = déplier le rapport complet juste en dessous.
   */
  function table(shown) {
    const n0 = (v) => Math.round(v).toLocaleString('fr-FR');
    const order = { loot: (d) => -d.x.loot, rate: (d) => -(d.x.rate || 0), fleet: (d) => -d.x.fv, def: (d) => -d.x.dv, age: (d) => d.x.age, coords: (d) => d.co.split(':').reduce((t, v) => t * 1000 + +v, 0) };
    const rows = shown.map((d) => {
      const box = d.m.querySelector('.msgFilteredHeaderContainer') || d.m;
      const coA = box.querySelector('.msgFilteredHeaderCell_coordinates a');
      const co = ((coA || box.querySelector('.msgFilteredHeaderCell_coordinates') || {}).textContent || '').replace(/[\[\]\s]/g, '');
      const nm = ((box.querySelector('.msgFilteredHeaderCell_playerName') || {}).textContent || '').replace(/\s+/g, ' ').trim();
      const moon = /lune|moon|mond/i.test((d.m.querySelector('.msgTitle, .msg_title') || {}).textContent || '');
      return Object.assign({}, d, { co, nm, moon, href: coA ? coA.href : '' });
    });
    if (CFG.sort && order[CFG.sort]) rows.sort((a, b) => order[CFG.sort](a) - order[CFG.sort](b));
    const wrap = document.createElement('div'); wrap.className = 'radar-sr-tw';
    const t = document.createElement('table'); t.className = 'radar-sr-t';
    const th = (k, label, tip, cls) => '<th' + (cls ? ' class="' + cls + '"' : '') + ' title="' + tip + '">' + (k ? '<button type="button" data-k="' + k + '" class="' + (CFG.sort === k ? 'on' : '') + '">' + label + (CFG.sort === k ? ' ▾' : '') + '</button>' : label) + '</th>';
    t.innerHTML = '<thead><tr>' + th('coords', 'Coord.', 'Trier par position') + th('age', 'Âge', 'Âge du rapport · les plus récents d\'abord') + th('', 'Joueur', 'Joueur et activité')
      + th('loot', 'Butin', 'Butin pillable (exact)', 'n') + th('rate', 'Trajet', 'Aller en grands transporteurs et butin par heure de vol', 'n') + th('fleet', 'Flotte', 'Valeur de la flotte à quai', 'n')
      + th('def', 'Défense', 'Valeur de la défense', 'n') + '<th class="a">Actions</th></tr></thead>';
    const tb = document.createElement('tbody');
    const icon = (cls, title, html) => '<button type="button" class="ti ' + cls + '" title="' + title + '" aria-label="' + title + '">' + html + '</button>';
    let L = 0, F = 0;
    const maxLoot = Math.max(1, ...rows.map((d) => d.x.loot));
    // Meilleure cible : le plus de butin par heure de vol parmi celles sans flotte (à défaut, le plus gros butin)
    const pool = rows.filter((d) => d.x.loot > 0 && !(d.x.fv > 0));
    const best = (pool.length ? pool : rows).reduce((b, d) => (!b || (d.x.rate || d.x.loot / 1e9) > (b.x.rate || b.x.loot / 1e9) ? d : b), null);
    const ab = (v) => v > 0 ? fmt1(v) : '0';
    rows.forEach((d) => {
      const x = d.x; L += x.loot; F += Math.max(0, x.fv || 0);
      const [ac, al] = activityOf(x, ((d.m.querySelector('.msgFilteredHeaderCell_activity') || {}).textContent) || '');
      const tr = document.createElement('tr'); tr.className = 'k-' + d.k + (d.m.classList.contains('radar-sr-show') ? ' open' : '') + (d === best && x.loot > 0 ? ' best' : '');
      const risky = (x.dv || 0) + (x.fv || 0) > x.loot && x.loot > 0;   // plus de défense/flotte que de butin : pas rentable sans gros moyens
      tr.innerHTML = '<td class="co">' + (d.href ? '<a href="' + esc(d.href) + '">' + esc(d.co) + '</a>' : esc(d.co)) + (d.moon ? ' <span class="mo" title="Lune">☾</span>' : '') + '</td>'
        + '<td class="ag">' + ago(x.age) + '</td>'
        + '<td class="pl" title="' + esc(d.nm) + ' · ' + KIND[d.k][0] + ' · ' + esc(al) + '"><span class="pw"><i class="dot ' + ac + '"></i><span class="nm">' + esc(d.nm || '—') + '</span>' + (d === best && x.loot > 0 ? '<span class="star" title="Cible la plus rentable">★</span>' : '') + '</span></td>'
        + '<td class="n lo' + (x.loot > 0 ? '' : ' z') + '" title="' + n0(x.loot) + ' · Métal ' + n0(x.metal * x.pct / 100) + ' · Cristal ' + n0(x.crystal * x.pct / 100) + ' · Deutérium ' + n0(x.deuterium * x.pct / 100) + '"><b>' + ab(x.loot) + '</b><span class="lb"><i style="width:' + (x.loot / maxLoot * 100).toFixed(1) + '%"></i></span></td>'
        + '<td class="n tr" title="' + (x.trip ? 'Aller ' + dur(x.trip) + ' · aller-retour ' + dur(2 * x.trip) + (x.rate > 0 ? ' · ' + n0(x.rate) + ' de butin par heure de vol' : '') : 'Ouvre une fois la page Flotte') + '">' + (x.trip ? (x.rate > 0 ? '<b class="rt">' + fmt1(x.rate) + '/h</b>' : '<b class="z">—</b>') + '<small>' + dur(x.trip) + '</small>' : '<span class="na">?</span>') + '</td>'
        + '<td class="n ' + (x.fv > 0 ? 'fl' : 'z') + '" title="' + (x.fv > 0 ? n0(x.fv) + ' · ' : '') + esc(x.fleet ? list(x.fleet) || 'aucune' : 'non vue') + '">' + (x.fleet === null ? '?' : x.fv > 0 ? ab(x.fv) : '—') + '</td>'
        + '<td class="n ' + (x.dv > 0 ? 'df' : 'z') + (risky ? ' risk' : '') + '" title="' + (x.dv > 0 ? n0(x.dv) + ' · ' : '') + esc(x.def ? list(x.def) || 'aucune' : 'non vue') + (risky ? ' · plus de défense et de flotte que de butin' : '') + '">' + (x.def === null ? '?' : x.dv > 0 ? (risky ? '⚠ ' : '') + ab(x.dv) : '—') + '</td>'
        + '<td class="a">' + icon('go', 'Attaquer : page d\'envoi préremplie, tu cliques toi-même sur « Envoyer »', ICON.go) + icon('sim', 'Simuler', ICON.sim)
          + icon('gx', 'Voir en galaxie', 'G') + icon('del', 'Supprimer le rapport (commande du jeu)', '🗑') + '</td>';
      const bar = d.m.querySelector('.radar-bar:not(.radar-combat)');
      const hit = (el) => { if (!el) return false; el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); el.click(); return true; };
      tr.querySelectorAll('.ti').forEach((b) => b.addEventListener('click', (e) => {
        e.preventDefault(); e.stopPropagation();
        if (b.classList.contains('go')) hit(bar && bar.querySelector('.radar-attack'));
        else if (b.classList.contains('sim')) hit(bar && [...bar.querySelectorAll('.radar-btn')].find((x2) => /Simuler/.test(x2.textContent)));
        else if (b.classList.contains('gx')) { if (d.href) location.href = d.href; }
        else if (b.classList.contains('del')) {
          // Le vrai bouton du jeu (dans son conteneur) : c'est lui qui porte la commande de suppression
          const btn = d.m.querySelector('button.msgDeleteBtn, .msgFilteredHeaderDeleteAction button, [data-message-action="delete"], .icon_refuse');
          if (btn) { btn.click(); tr.style.opacity = '.35'; tr.style.pointerEvents = 'none'; }
        }
      }));
      if (!(bar && bar.querySelector('.radar-attack'))) tr.querySelector('.ti.go').disabled = true;
      const coLink = tr.querySelector('.co a'); if (coLink) coLink.addEventListener('click', (e) => e.stopPropagation());
      // Clic sur la ligne : déplie (ou replie) le rapport complet et y descend
      tr.addEventListener('click', () => {
        const open = !d.m.classList.contains('radar-sr-show');
        d.m.classList.toggle('radar-sr-show', open); tr.classList.toggle('open', open);
        if (open) d.m.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      });
      tb.appendChild(tr);
    });
    t.appendChild(tb);
    const tf = document.createElement('tfoot');
    tf.innerHTML = '<tr><td colspan="3">' + rows.length + ' cible' + (rows.length > 1 ? 's' : '') + '</td><td class="n lo" title="' + n0(L) + '"><b>' + ab(L) + '</b></td><td></td><td class="n" title="' + n0(F) + '">' + (F > 0 ? ab(F) : '—') + '</td><td colspan="2" class="hint">Clic sur une ligne : voir le rapport</td></tr>';
    t.appendChild(tf);
    t.querySelectorAll('thead button[data-k]').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); CFG.sort = CFG.sort === b.dataset.k ? '' : b.dataset.k; save(); run(); }));
    wrap.appendChild(t);
    if (!rows.length) { const p0 = document.createElement('p'); p0.className = 'radar-sr-empty'; p0.textContent = 'Aucune cible avec ces filtres.'; wrap.replaceChildren(p0); }
    return wrap;
  }

  function run() {
    document.body.classList.toggle('radar-sr', on());
    if (!on()) { document.querySelectorAll('.radar-sr-cell, #radar-sr-bar').forEach((n) => n.remove()); document.querySelectorAll('.msgWithFilter').forEach((m) => { m.style.display = ''; const r = m.querySelector('.msgFilteredHeaderRow'); if (r) { r.style.boxShadow = ''; r.title = ''; } const b = m.querySelector('.msgFilteredHeaderContainer'); if (b) delete b.dataset.radarSr; }); return; }
    // Seulement là où la liste affichée contient des rapports d'espionnage (pas dans Divers, Combats…) : sinon on retire tout
    const msgs = [...document.querySelectorAll('.msg.msgWithFilter[data-msg-id]')].filter((m) => m.querySelector('.rawMessageData') && m.isConnected && m.parentElement && m.parentElement.getClientRects().length);
    if (!msgs.length) { document.querySelectorAll('#radar-sr-bar').forEach((n) => n.remove()); document.body.classList.remove('radar-sr'); return; }
    const anyKind = Object.values(CFG.kinds).some(Boolean);
    const data = [];
    msgs.forEach((m) => {
      const x = decorate(m); if (!x) return;
      const k = kindOf(x);
      const hidden = (CFG.hideAttacked && x.attacking) || (anyKind && !CFG.kinds[k]) || (CFG.fresh && x.age > 3600);
      m.style.display = hidden ? 'none' : '';
      data.push({ m, x, k, hidden });
    });
    if (CFG.sort) {
      const parent = msgs[0].parentElement;
      const by = { rate: (d) => -(d.x.rate || 0), loot: (d) => -d.x.loot, fleet: (d) => -d.x.fv, def: (d) => -d.x.dv, age: (d) => d.x.age }[CFG.sort] || ((d) => 0);
      const sorted = data.filter((d) => d.m.parentElement === parent).sort((a, b) => by(a) - by(b)).map((d) => d.m);
      const cur = [...parent.children].filter((n) => sorted.includes(n));
      if (sorted.some((n, i) => n !== cur[i])) sorted.forEach((n) => parent.appendChild(n));
    }
    summary(msgs, data);
  }
  function save() { api.storage.local.get('spyRowsCfg').then((o) => { const all = o.spyRowsCfg || {}; all[location.host] = CFG; api.storage.local.set({ spyRowsCfg: all }); }); }

  const css = document.createElement('style');
  css.textContent = `
    /* Lignes Radar : une grille titrée remplace les cellules du jeu (masquées, toujours lues) */
    body.radar-sr #filteredHeadersRow{display:none!important}
    body.radar-sr .msgWithFilter .msgFilteredHeaderContainer > .msgFilteredHeaderCell:not(.radar-sr-cell){display:none!important}
    body.radar-sr .msgWithFilter.radar-sr-open .msgFilteredHeaderContainer > .msgFilteredHeaderCell_actions{display:flex!important;flex-direction:column!important;align-items:stretch!important;position:absolute;right:8px;top:calc(100% + 4px);z-index:5;gap:2px;padding:6px;min-width:200px!important;max-width:260px!important;width:max-content!important;max-width:none!important;min-width:0!important;height:auto!important;flex-wrap:nowrap!important;align-items:center;overflow:visible!important;background:#0f1922;border:1px solid #2a3b4e;border-radius:10px;box-shadow:0 10px 26px rgba(0,0,0,.55)}
    body.radar-sr .msgWithFilter .msgFilteredHeaderRow{height:auto!important;min-height:48px;position:relative;border-radius:8px;margin:3px 0;background:linear-gradient(180deg,#152130,#111b27)!important;border:1px solid #1f2e3e;box-shadow:none!important;transition:border-color .15s,background .15s}
    body.radar-sr .msgWithFilter .msgFilteredHeaderRow:hover{border-color:#3a5068;background:linear-gradient(180deg,#18273a,#13202e)!important}
    body.radar-sr .msgWithFilter .msgFilteredHeaderRow::before{content:"";position:absolute;left:0;top:6px;bottom:6px;width:3px;border-radius:0 3px 3px 0;background:var(--rk,#6f849a)}
    body.radar-sr .msgFilteredHeaderRow[data-radar-kind="res"]{--rk:#46d483}body.radar-sr .msgFilteredHeaderRow[data-radar-kind="def"]{--rk:#ffb347}body.radar-sr .msgFilteredHeaderRow[data-radar-kind="fleet"]{--rk:#e0524a}
    body.radar-sr .msgWithFilter .msgFilteredHeaderContainer{display:flex;width:100%;overflow:visible}
    .radar-sr-grid{flex:1 1 auto;min-width:0;display:grid;grid-template-columns:minmax(100px,1.45fr) minmax(70px,.95fr) minmax(56px,.8fr) minmax(60px,.75fr) minmax(64px,.85fr) 168px;align-items:center;gap:0 8px;padding:8px 8px 8px 12px;font:13px/1.3 Inter,"Segoe UI",Arial,sans-serif;color:#d6e2ee}
    .radar-sr-grid .c{border:0!important;background:none!important;margin:0!important;padding:0!important;width:auto!important;height:auto!important;float:none!important;min-width:0;display:flex;flex-direction:column;justify-content:center;white-space:nowrap}
    .radar-sr-grid .sub{display:flex;align-items:center;gap:6px;margin-top:3px;font-size:11.5px;color:#8ea3b8}
    .radar-sr-grid .loot .sub{flex-wrap:wrap;row-gap:1px;min-width:0}.radar-sr-grid a.w2{white-space:nowrap;color:#ffb35c!important;text-decoration:none;border-bottom:1px dashed rgba(255,150,0,.5)}.radar-sr-grid a.w2:hover{color:#ffd08f!important}
    .radar-sr-grid .who .nm{font-weight:700;color:#eef4fa;overflow:hidden;text-overflow:ellipsis;font-size:14px}
    .radar-sr-grid .co{color:#8fb7dd!important;text-decoration:none}.radar-sr-grid .co:hover{color:#ffb347!important;text-decoration:underline}
    .radar-sr-grid .tag{padding:0 6px;border-radius:999px;font-weight:700;font-size:9.5px;line-height:15px;letter-spacing:.02em;text-transform:uppercase}
    .radar-sr-grid .tag.res{background:rgba(70,212,131,.15);color:#6fe3a0}.radar-sr-grid .tag.def{background:rgba(255,179,71,.15);color:#ffc77a}.radar-sr-grid .tag.fleet{background:rgba(224,82,74,.18);color:#ff8f86}.radar-sr-grid .tag.unknown{background:#1f2b38;color:#9fb2c4}.radar-sr-grid .tag.nospy{background:rgba(226,69,60,.25);color:#ffb1aa}
    .radar-sr-grid .loot b{color:#ffb347;font-size:16px;font-weight:800;letter-spacing:-.01em}
    .radar-sr-grid .mcd{display:flex;gap:1px;height:3px;width:72px;max-width:100%;margin-top:4px;border-radius:2px;overflow:hidden;background:#1f2e3e}.radar-sr-grid .mcd i{display:block;height:100%;min-width:1px}
    .radar-sr-grid .trip b{font-weight:700;color:#e6eef6}.radar-sr-grid .trip .rate{color:#46d483;font-weight:700}
    .radar-sr-grid .fd{flex-direction:column;align-items:flex-start;gap:2px}.radar-sr-grid .fd .ln{display:flex;align-items:center;min-height:17px}
    .radar-sr-val{display:inline-flex;align-items:center;gap:5px;font-weight:700;font-size:13.5px}.radar-sr-val svg{width:13px;height:13px;flex:none}
    .radar-sr-val.ship{color:#ff8f86}.radar-sr-val.shield{color:#ffc77a}
    .radar-sr-none{color:#4c6074}.radar-sr-na{color:#9fb2c4;font-weight:700}
    .radar-sr-grid .act .ln{display:flex;align-items:center;gap:6px;font-weight:700}.radar-sr-grid .act .sub{color:#7e93a8;font-weight:400}.radar-sr-grid .act i{width:8px;height:8px;border-radius:50%;background:currentColor;flex:none}
    .radar-sr-grid .act.hot .ln{color:#ff6f64}.radar-sr-grid .act.hot i{box-shadow:0 0 0 3px rgba(255,111,100,.2);animation:radar-sr-pulse 1.6s infinite}.radar-sr-grid .act.warm .ln{color:#ffb347}.radar-sr-grid .act.off .ln{color:#5fd396}
    @keyframes radar-sr-pulse{50%{box-shadow:0 0 0 6px rgba(255,111,100,0)}}
    .radar-sr-grid .age{color:#9fb2c4}
    .radar-sr-grid .acts{flex-direction:row;align-items:center;gap:3px;justify-content:flex-end;overflow:visible}
    .radar-sr-grid .radar-sr-btn{width:auto!important;white-space:nowrap;flex:none}
    .radar-sr-btn{height:28px;min-width:27px;padding:0 6px;display:inline-flex;align-items:center;justify-content:center;gap:5px;border-radius:8px;border:1px solid #2a3b4e;background:#152230;color:#cfe3f5;cursor:pointer;font:700 11.5px Inter,Arial,sans-serif;transition:border-color .12s,background .12s,transform .08s}
    .radar-sr-btn:hover{border-color:#ff9600;background:#1b2b3c}.radar-sr-btn:active{transform:scale(.95)}
    .radar-sr-btn.go{background:linear-gradient(180deg,#ff9b2e,#d36a00);border-color:#ff9600;color:#fff;box-shadow:0 2px 10px rgba(255,150,0,.3);padding:0 8px}.radar-sr-btn.go:hover{background:linear-gradient(180deg,#ffab4a,#e07800)}
    body.radar-sr .msgWithFilter.radar-sr-open{position:relative;z-index:30}
    body.radar-sr .msgWithFilter.radar-sr-open .msgFilteredHeaderRow{z-index:30;overflow:visible!important}
    body.radar-sr .msgWithFilter.radar-sr-open .msgFilteredHeaderCell_actions gradient-button{display:inline-block!important;width:auto!important;margin:0!important;flex:none!important}
    body.radar-sr .msgWithFilter.radar-sr-open .msgFilteredHeaderCell_actions gradient-button{display:block!important;width:100%!important}
    body.radar-sr .msgWithFilter.radar-sr-open .msgFilteredHeaderCell_actions gradient-button > button{width:100%!important;height:32px!important;min-width:0!important;padding:0 10px!important;display:flex!important;align-items:center;justify-content:flex-start;gap:10px;border-radius:7px!important;border:1px solid transparent!important;background:transparent!important;box-shadow:none!important;cursor:pointer;color:#d6e2ee!important;font:600 12.5px Inter,Arial,sans-serif!important;text-align:left}
    body.radar-sr .msgWithFilter.radar-sr-open .msgFilteredHeaderCell_actions gradient-button > button:hover{background:rgba(255,150,0,.1)!important;border-color:transparent!important;color:#ffd08a!important}
    body.radar-sr .msgWithFilter.radar-sr-open .msgFilteredHeaderCell_actions gradient-button > button:focus-visible{outline:2px solid #ff9600!important;outline-offset:-2px}
    .radar-sr-lab{white-space:nowrap;pointer-events:none}
    body.radar-sr-menu .tpd-tooltip, body.radar-sr-menu .tippy-box, body.radar-sr-menu .tippy-popper, body.radar-sr-menu [data-tippy-root]{display:none!important}
    body.radar-sr .msgWithFilter.radar-sr-open .msgFilteredHeaderCell_actions img{width:16px!important;height:16px!important}
    .radar-sr-open .radar-sr-btn.more{border-color:#ff9600;color:#ffb347}
    /* En-tête */
    body.radar-sr .msgWithFilter .msgFilteredHeaderDeleteAction{flex:0 0 30px;display:grid;place-items:center;opacity:.55;transition:opacity .15s}
    body.radar-sr .msgWithFilter .msgFilteredHeaderRow:hover .msgFilteredHeaderDeleteAction{opacity:1}
    .radar-sr-chip.radar-sr-queue{margin-left:auto;background:linear-gradient(180deg,#ff9b30,#e07400)!important;border-color:#e07400!important;color:#1a0d00!important;font-weight:700}
    #radar-sr-head{width:100%;padding:8px 8px 4px 42px;margin-top:4px;border-top:1px solid #1f2e3e;font:700 10.5px Inter,Arial,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#7e93a8}
    #radar-sr-head .c{flex-direction:row;align-items:center;justify-content:flex-start;gap:4px}
    #radar-sr-head .sort{cursor:pointer;user-select:none}#radar-sr-head .sort:hover{color:#d6e2ee}#radar-sr-head .sort.on{color:#ffb347}#radar-sr-head i{font-style:normal;font-size:8px}
    #radar-sr-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 12px;margin:6px 0 4px;padding:10px 10px 0;background:#0f1922;border:1px solid #1f2e3e;border-radius:10px;color:#b9c6d4;font:12px Inter,"Segoe UI",Arial,sans-serif}
    #radar-sr-bar b{color:#f2f7fc}#radar-sr-bar b.o{color:#ffb347}#radar-sr-bar b.g{color:#46d483}#radar-sr-bar .m{color:#7e93a8}
    .radar-sr-chips{display:flex;flex-wrap:wrap;align-items:center;gap:6px}.radar-sr-lab{color:#7e93a8;font-size:11px}
    .radar-sr-chip{padding:3px 10px;border-radius:999px;border:1px solid #2a3b4e;background:#152230;color:#b9c6d4;font:600 11px Inter,Arial,sans-serif;cursor:pointer;transition:border-color .12s,background .12s}
    /* Tableau compact : les rapports restent repliés, clic sur une ligne pour en déplier un */
    body.radar-sr.radar-sr-tbl .msg.msgWithFilter:not(.radar-sr-show){display:none!important}
    .radar-sr-tw{width:100%;margin-top:8px;border-top:1px solid #1f2e3e;overflow-x:auto}
    .radar-sr-t{width:100%;border-collapse:collapse;font:12px/1.35 Inter,"Segoe UI",Arial,sans-serif;color:#d6e2ee;font-variant-numeric:tabular-nums}
    .radar-sr-t th{padding:7px 4px;text-align:left;font:700 10.5px Inter,Arial,sans-serif;letter-spacing:.05em;text-transform:uppercase;color:#7e93a8;border-bottom:1px solid #2a3b4e;white-space:nowrap}
    .radar-sr-t th.n,.radar-sr-t td.n{text-align:right}.radar-sr-t th.a,.radar-sr-t td.a{text-align:right;white-space:nowrap}
    .radar-sr-t th button{all:unset;cursor:pointer;color:inherit}.radar-sr-t th button:hover{color:#d6e2ee}.radar-sr-t th button.on{color:#ffb347}
    .radar-sr-t td{padding:6px 4px;border-bottom:1px solid #18242f;white-space:nowrap;vertical-align:middle}
    .radar-sr-t tbody tr{cursor:pointer;transition:background .12s}.radar-sr-t tbody tr:nth-child(even){background:rgba(255,255,255,.015)}
    .radar-sr-t tbody tr:hover{background:#18273a}.radar-sr-t tbody tr.open{background:#1d2a1f;box-shadow:inset 3px 0 0 #ff9600}
    .radar-sr-t tbody tr td:first-child{box-shadow:inset 3px 0 0 var(--rk,#6f849a)}.radar-sr-t tr.k-res{--rk:#46d483}.radar-sr-t tr.k-def{--rk:#ffb347}.radar-sr-t tr.k-fleet{--rk:#e0524a}
    .radar-sr-t .co a{color:#8fb7dd!important;text-decoration:none;font-weight:600}.radar-sr-t .co a:hover{color:#ffb347!important}.radar-sr-t .mo{color:#c6c9d6}
    .radar-sr-t .ag{color:#9fb2c4}
    .radar-sr-t .pw{display:flex;align-items:center;gap:6px;max-width:130px}.radar-sr-t .pl .nm{font-weight:700;color:#eef4fa;overflow:hidden;text-overflow:ellipsis}
    .radar-sr-t .dot{width:7px;height:7px;border-radius:50%;flex:none;background:#5fd396}.radar-sr-t .dot.hot{background:#ff6f64}.radar-sr-t .dot.warm{background:#ffb347}
    .radar-sr-t .tg{padding:0 5px;border-radius:999px;font:700 9px/14px Inter,Arial,sans-serif;text-transform:uppercase}.radar-sr-t .tg.res{background:rgba(70,212,131,.15);color:#6fe3a0}.radar-sr-t .tg.def{background:rgba(255,179,71,.15);color:#ffc77a}.radar-sr-t .tg.fleet{background:rgba(224,82,74,.18);color:#ff8f86}.radar-sr-t .tg.unknown{background:#1f2b38;color:#9fb2c4}
    .radar-sr-t .lo b{color:#ffb347!important;font-weight:800;font-size:13.5px}.radar-sr-t .lo.z b{color:#4c6074!important}
    .radar-sr-t .lb{display:block;height:3px;margin-top:3px;margin-left:auto;width:64px;border-radius:2px;background:#1f2e3e;overflow:hidden}.radar-sr-t .lb i{display:block;height:100%;margin-left:auto;background:linear-gradient(90deg,#c9a227,#ff9600);border-radius:2px}
    .radar-sr-t .tr .rt{color:#46d483!important;font-size:13px;font-weight:800}.radar-sr-t .tr small{display:block;color:#7e93a8;font-weight:500;font-size:10.5px}
    .radar-sr-t .risk{color:#ff6f64!important}
    .radar-sr-t tr.best{background:linear-gradient(90deg,rgba(255,179,71,.12),rgba(255,179,71,0) 70%)!important}.radar-sr-t .star{color:#ffc24a;font-size:13px;flex:none}.radar-sr-t .fl{color:#ff8f86;font-weight:700;font-size:13px}.radar-sr-t .df{color:#ffc77a;font-weight:700;font-size:13px}.radar-sr-t .z{color:#4c6074}
    .radar-sr-t .na{color:#9fb2c4}
    .radar-sr-t .ti{width:23px;height:23px;margin-left:2px;display:inline-grid;place-items:center;border-radius:6px;border:1px solid #2a3b4e;background:#152230;color:#cfe3f5;cursor:pointer;font:800 11px Inter,Arial,sans-serif;padding:0;vertical-align:middle}
    .radar-sr-t .ti svg{width:12px;height:12px}.radar-sr-t .ti:hover{border-color:#ff9600}.radar-sr-t .ti.go{background:linear-gradient(180deg,#ff9b2e,#d36a00);border-color:#ff9600;color:#fff}.radar-sr-t .ti.del:hover{border-color:#e0524a}.radar-sr-t .ti:disabled{opacity:.35;cursor:default}
    .radar-sr-t tfoot td{padding:8px 6px;color:#9fb2c4;font-weight:700;border-bottom:0}.radar-sr-t tfoot .hint{text-align:right;font-weight:400;font-size:11px;color:#6f849a}
    .radar-sr-empty{padding:14px 4px;color:#7e93a8}
    .radar-sr-chip:hover{border-color:#ff9600}.radar-sr-chip.on{background:#2a2312;color:#ffd08a;border-color:#ff9600}`;
  (document.head || document.documentElement).appendChild(css);

  // Clic ailleurs : referme le menu des actions du jeu
  document.addEventListener('click', (e) => { if (!e.target.closest || !e.target.closest('.radar-sr-open .msgFilteredHeaderCell_actions, .radar-sr-btn.more')) { document.querySelectorAll('.radar-sr-open').forEach((m) => m.classList.remove('radar-sr-open')); document.body.classList.remove('radar-sr-menu'); } });
  let t = 0;
  api.storage.local.get(['inPageUI', 'spyRowsCfg', 'noSpy', 'noSpyShared', 'shipSpeed']).then((o) => {
    UI = o.inPageUI || {};
    SPEED = ((o.shipSpeed || {})[location.host]) || {};
    loadNoSpy(o);
    CFG = Object.assign(CFG, (o.spyRowsCfg || {})[location.host] || {});
    run();
    new MutationObserver((recs) => {
      if (recs.every((r) => r.target.nodeType === 1 && r.target.closest && r.target.closest('#radar-sr-bar, .radar-sr-cell'))) return;
      clearTimeout(t); t = setTimeout(run, 250);
    }).observe(document.body, { childList: true, subtree: true });
  });
  api.storage.onChanged.addListener((ch) => {
    if (ch.inPageUI) { UI = ch.inPageUI.newValue || {}; }
    if (ch.shipSpeed) { SPEED = (ch.shipSpeed.newValue || {})[location.host] || {}; document.querySelectorAll('[data-radar-sr]').forEach((b) => { b.dataset.radarSr = ''; }); run(); }
    if (ch.inPageUI || ch.noSpy || ch.noSpyShared) api.storage.local.get(['noSpy', 'noSpyShared']).then((o) => { loadNoSpy(o); document.querySelectorAll('[data-radar-sr]').forEach((b) => { b.dataset.radarSr = ''; }); run(); });
  });
})();
