/*
 * Onglet Espionnage, vue compacte du jeu : les lignes d'origine sont enrichies au lieu d'un tableau à part.
 *  - « Ressources » du jeu remplacée par Butin (transporteurs en petit dessous), puis Flotte / Défense.
 *  - Liseré à gauche : vert = ressources seules, orange = défense seule, rouge = flotte ; gris = pas tout vu.
 *  - Activité colorée (actif en rouge, moins d'une heure en orange, plus d'une heure en vert).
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
  let UI = {}, CFG = { sort: '', kinds: {}, fresh: false, hideAttacked: true };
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
  const ICON = { go: svg('<path d="M5 19 19 5M12 5h7v7"/>', 2.6), add: svg('<path d="M12 5v14M5 12h14"/>'), done: svg('<path d="m5 12 5 5 9-10"/>', 2.6) };
  const kindOf = (x) => !x.seen ? 'unknown' : x.fv > 0 ? 'fleet' : x.dv > 0 ? 'def' : 'res';
  const COLORS = { res: '#46d483', def: '#ffb347', fleet: '#e0524a', unknown: '#6f849a' };
  const list = (o) => Object.entries(o || {}).filter(([, v]) => +v > 0).map(([k, v]) => (+v).toLocaleString('fr-FR') + ' ' + (NAMES[k] || '#' + k)).join(' · ');

  function cell(cls, html, title) {
    const c = document.createElement('div');
    c.className = 'msgFilteredHeaderCell msgFilteredHeaderCell_' + cls + ' radar-sr-cell';
    c.innerHTML = html;
    if (title) c.title = title;
    return c;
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
    const key = String(x.loot) + k + (bar0 ? 'b' : '');
    if (box.dataset.radarSr === key) return x;
    box.dataset.radarSr = key;
    box.querySelectorAll('.radar-sr-cell').forEach((n) => n.remove());
    const row = msg.querySelector('.msgFilteredHeaderRow');
    if (row) row.style.boxShadow = 'inset 3px 0 0 ' + COLORS[k] + ', 0 0 2px 1px black';
    const gt = window.RadarCalc ? window.RadarCalc.transportersNeeded(x.loot, 203, 0) : Math.ceil(x.loot / 25000);
    const fd = k === 'unknown' ? '<span class="radar-sr-pill gray">pas tout vu</span>'
      : k === 'res' ? '<span class="radar-sr-pill green">à nu</span>'
      : (x.fv > 0 ? '<span class="radar-sr-pill red" title="Flotte">' + fmt1(x.fv) + '</span>' : '') + (x.dv > 0 ? '<span class="radar-sr-pill amber" title="Défense">' + fmt1(x.dv) + '</span>' : '');
    const res = box.querySelector('.msgFilteredHeaderCell_resources');
    // Le butin remplace la colonne « Ressources » du jeu (masquée) ; les transporteurs en petit dessous
    const add = [
      cell('radarLoot', '<span class="radar-sr-stack"><b class="radar-sr-loot">' + fmt(x.loot) + '</b><small>' + gt.toLocaleString('fr-FR') + ' GT</small></span>',
        'Butin à ' + x.pct + ' % : ' + x.loot.toLocaleString('fr-FR') + ' (ressources sur place : ' + (x.metal + x.crystal + x.deuterium).toLocaleString('fr-FR') + ')\n' + gt.toLocaleString('fr-FR') + ' grands transporteurs nécessaires (sans bonus de fret)'),
      cell('radarFd', fd, 'Valeur de la flotte et de la défense')
    ];
    if (res) res.after(...add); else box.append(...add);
    // Activité en couleur
    const act = box.querySelector('.msgFilteredHeaderCell_activity');
    if (act) act.style.color = x.activity === -1 || /60/.test(act.textContent) ? '#46d483' : x.activity > 0 && x.activity <= 15 ? '#e0524a' : '#ffb347';
    // Détail au survol de la ligne
    if (row) row.title = 'Métal ' + x.metal.toLocaleString('fr-FR') + ' · Cristal ' + x.crystal.toLocaleString('fr-FR') + ' · Deutérium ' + x.deuterium.toLocaleString('fr-FR')
      + '\nFlotte : ' + (x.fleet ? list(x.fleet) || 'aucune' : 'non vue') + '\nDéfense : ' + (x.def ? list(x.def) || 'aucune' : 'non vue') + '\nClic : rapport complet';
    // Actions Radar (boutons du bandeau du rapport, déclenchés d'ici)
    const bar = msg.querySelector('.radar-bar:not(.radar-combat)');
    if (bar) {
      const wrap = document.createElement('span');
      wrap.className = 'radar-sr-acts radar-sr-cell';
      const mk = (label, title, cls, target) => {
        if (!target) return;
        const b = document.createElement('button'); b.type = 'button'; b.className = 'radar-sr-btn ' + cls; b.title = title; b.setAttribute('aria-label', title);
        b.innerHTML = ICON[cls] || label;
        b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); target.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); target.click(); if (cls === 'add') b.innerHTML = ICON.done; });
        wrap.appendChild(b);
      };
      const btns = [...bar.querySelectorAll('.radar-btn')];
      mk('⚔', 'Attaquer : page d\'envoi préremplie (' + gt.toLocaleString('fr-FR') + ' GT), tu cliques sur « Envoyer »', 'go', bar.querySelector('.radar-attack'));
      mk('＋', 'Ajouter aux cibles d\'alliance', 'add', btns.find((b) => b.textContent.trim() === '＋'));
      const acts = box.querySelector('.msgFilteredHeaderCell_actions');
      if (acts) acts.prepend(wrap); else box.appendChild(wrap);
    }
    return x;
  }

  function headers() {
    const hc = document.getElementById('filteredHeadersContainer');
    if (!hc || hc.querySelector('.radar-sr-h')) return;
    const res = document.getElementById('filteredHeaderCell_resources');
    const mk = (id, label, title) => { const d = document.createElement('div'); d.id = 'filteredHeaderCell_' + id; d.className = 'filteredHeaderCell radar-sr-h'; d.textContent = label; d.title = title; return d; };
    const loot = mk('radarLoot', 'Butin', 'Trier par butin (Radar)');
    loot.addEventListener('click', (e) => { e.stopPropagation(); CFG.sort = CFG.sort === 'loot' ? '' : 'loot'; save(); run(); });
    const cells = [loot, mk('radarFd', 'Fl. / Déf.', 'Valeur de la flotte et de la défense')];
    if (res) res.after(...cells); else hc.append(...cells);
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
      chip('Butin ↓', CFG.sort === 'loot', () => { CFG.sort = CFG.sort === 'loot' ? '' : 'loot'; }),
      chip('Ress. seules · ' + count('res'), CFG.kinds.res, tog('res'), COLORS.res),
      chip('Défense · ' + count('def'), CFG.kinds.def, tog('def'), COLORS.def),
      chip('Flotte · ' + count('fleet'), CFG.kinds.fleet, tog('fleet'), COLORS.fleet),
      chip('Moins d\'1 h', CFG.fresh, () => { CFG.fresh = !CFG.fresh; }),
      chip('Sans les attaquées', CFG.hideAttacked, () => { CFG.hideAttacked = !CFG.hideAttacked; }));
    bar.replaceChildren(head, chips);
  }

  function run() {
    document.body.classList.toggle('radar-sr', on());
    if (!on()) { document.querySelectorAll('.radar-sr-cell, .radar-sr-h, #radar-sr-bar').forEach((n) => n.remove()); document.querySelectorAll('.msgWithFilter').forEach((m) => { m.style.display = ''; const r = m.querySelector('.msgFilteredHeaderRow'); if (r) { r.style.boxShadow = ''; r.title = ''; } const b = m.querySelector('.msgFilteredHeaderContainer'); if (b) delete b.dataset.radarSr; }); return; }
    // Seulement là où la liste affichée contient des rapports d'espionnage (pas dans Divers, Combats…) : sinon on retire tout
    const msgs = [...document.querySelectorAll('.msg.msgWithFilter[data-msg-id]')].filter((m) => m.querySelector('.rawMessageData') && m.isConnected && m.getClientRects().length);
    if (!msgs.length) { document.querySelectorAll('#radar-sr-bar, .radar-sr-h').forEach((n) => n.remove()); document.body.classList.remove('radar-sr'); return; }
    headers();
    const anyKind = Object.values(CFG.kinds).some(Boolean);
    const data = [];
    msgs.forEach((m) => {
      const x = decorate(m); if (!x) return;
      const k = kindOf(x);
      const hidden = (CFG.hideAttacked && x.attacking) || (anyKind && !CFG.kinds[k]) || (CFG.fresh && x.age > 3600);
      m.style.display = hidden ? 'none' : '';
      data.push({ m, x, k, hidden });
    });
    if (CFG.sort === 'loot') {
      const parent = msgs[0].parentElement;
      const sorted = data.filter((d) => d.m.parentElement === parent).sort((a, b) => b.x.loot - a.x.loot).map((d) => d.m);
      const cur = [...parent.children].filter((n) => sorted.includes(n));
      if (sorted.some((n, i) => n !== cur[i])) sorted.forEach((n) => parent.appendChild(n));
    }
    const h = document.getElementById('filteredHeaderCell_radarLoot'); if (h) h.classList.toggle('sortBy', CFG.sort === 'loot');
    summary(msgs, data);
  }
  function save() { api.storage.local.get('spyRowsCfg').then((o) => { const all = o.spyRowsCfg || {}; all[location.host] = CFG; api.storage.local.set({ spyRowsCfg: all }); }); }

  const css = document.createElement('style');
  css.textContent = `
    .radar-sr-loot{color:#ffb347;font-weight:700}
    body.radar-sr .msgFilteredHeaderCell_resources,body.radar-sr #filteredHeaderCell_resources{display:none!important}
    .radar-sr-stack{display:flex;flex-direction:column;align-items:center;line-height:12px;white-space:nowrap}.radar-sr-stack small{color:#7e93a8;font-size:9px}
    .radar-sr-pill{display:inline-block;margin:0 1px;padding:0 4px;border-radius:4px;font-size:10px;line-height:16px;white-space:nowrap}
    .radar-sr-pill.red{background:rgba(224,82,74,.14);color:#f08a82}.radar-sr-pill.amber{background:rgba(255,179,71,.12);color:#e9b46a}.radar-sr-pill.green{background:#132a1c;color:#7fe0a3}.radar-sr-pill.gray{background:#1b2633;color:#9fb2c4}
    /* Une ligne par cellule, largeurs adaptées (la liste fait ~650 px) */
    body.radar-sr .msgWithFilter .msgFilteredHeaderCell{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:11px}
    body.radar-sr .msgFilteredHeaderCell_playerName,body.radar-sr #filteredHeaderCell_playerName{flex:1.5 1 0px!important;justify-content:flex-start!important;padding-left:4px}
    body.radar-sr .msgFilteredHeaderCell_reportAge,body.radar-sr #filteredHeaderCell_reportAge{flex:.75 1 0px!important}
    body.radar-sr .msgFilteredHeaderCell_radarLoot,body.radar-sr #filteredHeaderCell_radarLoot{flex:.8 1 0px!important}
    body.radar-sr .msgFilteredHeaderCell_radarFd,body.radar-sr #filteredHeaderCell_radarFd{flex:1.3 1 0px!important}
    body.radar-sr .msgFilteredHeaderCell_activity,body.radar-sr #filteredHeaderCell_activity{flex:.75 1 0px!important}
    body.radar-sr .msgFilteredHeaderCell_coordinates,body.radar-sr #filteredHeaderCell_coordinates{flex:1.05 1 0px!important}
    body.radar-sr #filteredHeaderCell_coordinates{font-size:10px!important}
    body.radar-sr #filteredHeadersContainer .filteredHeaderCell{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:11px;min-width:0}
    .radar-sr-acts{display:inline-flex;gap:3px;margin-right:5px;padding-right:5px;border-right:1px solid #23344a}
    body.radar-sr .msgFilteredHeaderCell_actions,body.radar-sr #filteredHeaderCell_actions{flex:0 0 208px!important;justify-content:flex-end!important;padding-right:4px;overflow:visible!important}
    .radar-sr-btn{width:24px;height:24px;padding:0;display:inline-grid;place-items:center;border-radius:7px;border:1px solid #2a3b4e;background:#152230;color:#cfe3f5;cursor:pointer;transition:border-color .12s,background .12s,transform .08s}
    .radar-sr-btn:hover{border-color:#ff9600;background:#1b2b3c}.radar-sr-btn:active{transform:scale(.94)}
    .radar-sr-btn.go{background:linear-gradient(180deg,#ff9b2e,#d36a00);border-color:#ff9600;color:#fff;box-shadow:0 2px 8px rgba(255,150,0,.25)}.radar-sr-btn.go:hover{background:linear-gradient(180deg,#ffab4a,#e07800)}
    /* Boutons du jeu dans les lignes compactes : même style (le jeu les réduit à 8 px) — apparence seulement, leur action ne change pas */
    body.radar-sr .msgWithFilter .msgFilteredHeaderCell_actions{flex-wrap:nowrap!important;gap:2px!important}
    body.radar-sr .msgWithFilter .msgFilteredHeaderRow gradient-button{display:inline-block}
    body.radar-sr .msgWithFilter .msgFilteredHeaderRow gradient-button > button{width:22px!important;height:22px!important;min-width:0!important;padding:0!important;display:inline-grid!important;place-items:center;border-radius:7px!important;border:1px solid #2a3b4e!important;background:#152230!important;box-shadow:none!important;cursor:pointer}
    body.radar-sr .msgWithFilter .msgFilteredHeaderRow gradient-button > button:hover{border-color:#ff9600!important;background:#1b2b3c!important}
    body.radar-sr .messagesHolder .msgWithFilter.collapsible .msgFilteredHeaderRow .msgFilteredHeaderContainer .msgFilteredHeaderCell > gradient-button button img,body.radar-sr .msgWithFilter .msgFilteredHeaderRow gradient-button > button img{width:13px!important;height:13px!important;opacity:.85}
    body.radar-sr .msgWithFilter .msgFilteredHeaderRow gradient-button > button:hover img{opacity:1}
    body.radar-sr .msgWithFilter .msgFilteredHeaderRow{height:38px!important}
    body.radar-sr .msgWithFilter .msgFilteredHeaderRow .msgAttackIconContainer{display:grid;place-items:center}
    #radar-sr-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px 12px;margin:6px 0 2px;padding:5px 8px;background:#0f1922;border:1px solid #1f2e3e;border-radius:6px;color:#b9c6d4;font:11px Verdana,Arial,sans-serif}
    #radar-sr-bar b{color:#f2f7fc}#radar-sr-bar b.o{color:#ffb347}#radar-sr-bar b.g{color:#46d483}#radar-sr-bar .m{color:#7e93a8}
    .radar-sr-chips{display:flex;flex-wrap:wrap;gap:5px}
    .radar-sr-chip{padding:1px 8px;border-radius:10px;border:1px solid #2a3b4e;background:#152230;color:#b9c6d4;font:11px Verdana,Arial,sans-serif;cursor:pointer}
    .radar-sr-chip:hover{border-color:#ff9600}.radar-sr-chip.on{background:#2a2312;color:#ffd08a;border-color:#ff9600}`;
  (document.head || document.documentElement).appendChild(css);

  let t = 0;
  api.storage.local.get(['inPageUI', 'spyRowsCfg']).then((o) => {
    UI = o.inPageUI || {};
    CFG = Object.assign(CFG, (o.spyRowsCfg || {})[location.host] || {});
    run();
    new MutationObserver((recs) => {
      if (recs.every((r) => r.target.nodeType === 1 && r.target.closest && r.target.closest('#radar-sr-bar, .radar-sr-cell, .radar-sr-acts'))) return;
      clearTimeout(t); t = setTimeout(run, 250);
    }).observe(document.body, { childList: true, subtree: true });
  });
  api.storage.onChanged.addListener((ch) => { if (ch.inPageUI) { UI = ch.inPageUI.newValue || {}; run(); } });
})();
