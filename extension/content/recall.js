/*
 * Rappel d'une flotte en mission d'anomalie sans passer par le menu Flotte.
 * Un bouton « ↩ Rappeler » est ajouté aux missions d'anomalie de la liste des événements et de la page Orion (onglet Missions). Il ouvre, dans une fenêtre
 * au-dessus du jeu, la page des mouvements de flotte du jeu, réduite à cette flotte, avec le bouton de retour du jeu mis
 * en évidence. C'est le joueur qui clique sur ce bouton : l'extension ne rappelle rien elle-même et n'envoie aucune requête.
 */
(function () {
  'use strict';
  if (window.__radarRecall) return;
  window.__radarRecall = true;
  const api = globalThis.browser || chrome;
  const ANOMALY_RX = /anomal|orion|voyage|journey|reise|viaje|viaggio/i;
  let on = true, onOrion = true;
  const coordsIn = (el) => { const m = el && /(\d{1,2}):(\d{1,3}):(\d{1,2})/.exec(el.textContent || ''); return m ? m[1] + ':' + m[2] + ':' + m[3] : null; };
  const movementUrl = () => location.origin + '/game/index.php?page=ingame&component=movement';

  // ------------------------------------------------------------ Liste des événements
  // Mission d'anomalie (relevé du 22/12/2026) : data-mission-type 14, destination dessinée en figure.planetIcon.anomaly.
  // Le jeu met lui-même un lien de rappel dans la ligne : a.recallFleet[data-fleet-id] (le numéro de la flotte, pas celui de la ligne).
  const isAnomalyRow = (tr) => tr.getAttribute('data-mission-type') === '14' || !!tr.querySelector('td.destFleet figure.anomaly, td.destFleet .anomaly');
  function decorate() {
    decorateOrion();
    document.documentElement.classList.toggle('radar-recall-on', on);
    document.querySelectorAll('tr.eventFleet').forEach((tr) => {
      const old = tr.querySelector('.radar-recall-host');
      const anomaly = isAnomalyRow(tr) && tr.getAttribute('data-return-flight') !== 'true';
      const gameLink = tr.querySelector('a.recallFleet[data-fleet-id]');
      tr.classList.toggle('radar-anomaly', anomaly);
      // Le jeu a son lien : on le montre (CSS), on n'ajoute rien
      if (!on || !anomaly || gameLink) { if (old) old.remove(); return; }
      if (old) return;
      const dest = coordsIn(tr.querySelector('td.destCoords'));
      const cell = tr.querySelector('td.sendMail, td.sendProbe, td.missionFleet') || tr.lastElementChild;
      cell.appendChild(button('', dest));
    });
  }
  /** Numéro de la flotte d'anomalie qui va vers ces coordonnées, lu dans la liste des événements (null si plusieurs ou aucune). */
  function fleetIdTo(dest) {
    if (!dest) return '';
    const ids = [...document.querySelectorAll('tr.eventFleet')].filter((tr) => isAnomalyRow(tr) && tr.getAttribute('data-return-flight') !== 'true' && coordsIn(tr.querySelector('td.destCoords')) === dest)
      .map((tr) => (tr.querySelector('a.recallFleet[data-fleet-id]') || { getAttribute: () => '' }).getAttribute('data-fleet-id')).filter(Boolean);
    return ids.length === 1 ? ids[0] : '';
  }

  /** État d'une flotte d'anomalie d'après la liste des événements : 'out' (aller en cours), 'return' (seulement le retour), '' (inconnu). */
  function fleetStateTo(dest, home) {
    const rows = [...document.querySelectorAll('tr.eventFleet')].filter(isAnomalyRow);
    if (!rows.length || !dest) return '';
    const out = rows.some((tr) => tr.getAttribute('data-return-flight') !== 'true' && coordsIn(tr.querySelector('td.destCoords')) === dest);
    if (out) return 'out';
    const back = rows.some((tr) => tr.getAttribute('data-return-flight') === 'true' && ([coordsIn(tr.querySelector('td.coordsOrigin, td.originCoords')), coordsIn(tr.querySelector('td.destCoords'))].includes(dest)));
    return back ? 'return' : '';
  }

  // ------------------------------------------------------------ Page Orion, onglet Missions
  // Chaque mission en cours est repérée par ses coordonnées [g:s:p] et son compte à rebours ; le bouton se place à la fin du bloc.
  const isOrion = () => /[?&]component=orion/i.test(location.search);
  const CARD_RX = /mission|item|card|entry|row|fleet|orion|anomal|expedition|slot|box/i;
  // Une mission de la page Orion (relevé 22/12/2026, onglet « Aperçu des missions ») : un bloc qui porte deux coordonnées
  // sans crochets (« Lune 5:378:8 » puis l'anomalie « 5:407:13 »), les temps (« 4h 18m ») et le bouton « Renforcer la mission ».
  const COORD_RX = /(?<![\d:])\d{1,2}:\d{1,3}:\d{1,2}(?![\d:])/g;
  const CARD_HINT = /renforcer|reinforce|verstärk|reforzar|vague|wave|welle|oleada|\d+\s*h\s*\d+\s*m|\d+\s*m\s*\d+\s*s/i;
  function orionCards() {
    const skip = '#planetList, #rechts, #menuTable, #left, #links, #toolbarcomponent, #eventboxContent, #eventContent, #radar-recall, .radar-recall-host, #radar-galactique-ui';
    const cands = [...document.querySelectorAll('#middle div, #middle li, #middle section, #middle article, #middle tr, #contentWrapper div, body div')]
      .filter((el) => !el.closest(skip))
      .filter((el) => { const t = el.textContent || ''; const m = t.match(COORD_RX); return m && new Set(m).size >= 2 && CARD_HINT.test(t) && t.length < 1500; });
    // Les plus petits blocs : ceux qui n'en contiennent pas un autre
    const uniq = [...new Set(cands)];
    return uniq.filter((c) => !uniq.some((d) => d !== c && c.contains(d)));
  }
  /**
   * Cartes de mission Orion : le jeu a un bouton de rappel par flotte (.recallFleetOrion), mais dans le détail replié de la
   * carte (.anomalyMissionDetails .missionFleetEvents .fleetEventRow), donc invisible. On met dans la barre d'actions un
   * bouton « Rappeler » par flotte rappelable ; le clic du joueur déclenche le bouton du jeu : rappel immédiat, sans fenêtre.
   * (Structure relevée sur une vraie page, 23/12/2026.)
   */
  function orionGameRecall() {
    let any = false;
    document.querySelectorAll('#orioncomponent .anomalyMission').forEach((card) => {
      const links = [...card.querySelectorAll('.missionFleetEvents .fleetEventRow .recallFleetOrion')];
      const bar = card.querySelector('.missionActionBar .actionRight') || card.querySelector('.missionActionBar');
      let box = card.querySelector('.radar-orion-recallbox');
      if (!links.length || !bar || !onOrion) { if (box) box.remove(); return; }
      any = true;
      const sig = links.map((a) => a.getAttribute('data-recall-action')).join('|');
      if (box && box.dataset.sig === sig) return;
      if (box) box.remove();
      box = document.createElement('span');
      box.className = 'radar-orion-recallbox'; box.dataset.sig = sig;
      box.style.cssText = 'display:inline-flex;gap:4px;margin-right:6px;vertical-align:middle';
      links.forEach((a) => {
        const row = a.closest('.fleetEventRow');
        const where = row && row.classList.contains('holding') ? 'sur place' : row && row.classList.contains('flying') ? 'en route' : '';
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'radar-orion-recall-btn';
        b.innerHTML = 'Rappeler' + (links.length > 1 && where ? '<br><small>' + where + '</small>' : '<br>la flotte');
        b.title = 'Rappeler ' + (where ? 'la flotte ' + where : 'cette flotte') + ' : c\'est le bouton de rappel du jeu (rappel immédiat, sans fenêtre)';
        b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); a.click(); b.disabled = true; b.style.opacity = '.5'; });
        box.append(b);
      });
      bar.prepend(box);
    });
    return any;
  }

  function decorateOrion() {
    if (!isOrion()) return;
    if (orionGameRecall()) { document.querySelectorAll('.radar-recall-host.orion').forEach((x) => x.remove()); return; }
    const cards = onOrion ? orionCards() : [];
    document.querySelectorAll('.radar-recall-host.orion').forEach((x) => { if (!cards.includes(x.__card) || !x.__card.isConnected) x.remove(); });
    // Le jeu a son propre bouton de rappel dans les cartes de mission (.anomalyMission .recallFleetOrion) : un clic,
    // sans fenêtre, par sa propre requête. S'il est là, on le rend visible et lisible au lieu d'ajouter le nôtre.
    const gameBtns = [...document.querySelectorAll('#orioncomponent .anomalyMission .recallFleetOrion')];
    document.documentElement.classList.toggle('radar-orion-recall', gameBtns.length > 0 && onOrion);
    const withGame = new Set(gameBtns.map((b) => b.closest('.anomalyMission')));
    cards.forEach((card) => {
      const am = card.closest('.anomalyMission') || card.querySelector('.anomalyMission');
      if ((am && withGame.has(am)) || card.querySelector('.recallFleetOrion')) { card.querySelectorAll('.radar-recall-host.orion').forEach((x) => x.remove()); return; }
      if (card.querySelector('.radar-recall-host') || (card.parentElement && card.parentElement.querySelector(':scope > * .radar-recall-host.orion, :scope > .radar-recall-host.orion') && [...card.parentElement.querySelectorAll('.radar-recall-host.orion')].some((x) => x.__card === card))) return;
      const idEl = card.matches('[data-fleet-id], [data-fleetid], [data-fleet]') ? card : card.querySelector('[data-fleet-id], [data-fleetid], [data-fleet]');
      const id = idEl ? (idEl.getAttribute('data-fleet-id') || idEl.getAttribute('data-fleetid') || idEl.getAttribute('data-fleet') || '') : ((/fleet(\d+)/.exec(card.id || '') || [])[1] || '');
      // Coordonnées : la première est le départ (lune ou planète), la suivante l'anomalie, destination de la flotte
      const all = [...new Set((card.textContent || '').match(COORD_RX) || [])];
      const dest = all[1] || all[0] || null;
      // Flotte déjà sur le retour : plus rien à rappeler, pas de bouton. On le sait par la liste des événements du jeu
      // (aucun aller vers cette anomalie, mais un trajet de retour) ou par la carte elle-même (flèche de retour).
      const st = fleetStateTo(dest, all[0]);
      const backInCard = !!card.querySelector('[class*="return"], [class*="Return"], [class*="retour"]');
      if (st === 'return' || (st !== 'out' && backInCard)) return;
      const btn = button(id || fleetIdTo(dest), dest, 'orion');
      btn.__card = card;
      // À côté du bouton du jeu « Renforcer la mission », sinon à la fin du bloc
      const findIn = (el) => el && [...el.querySelectorAll('a, button, [class*="btn"]')].find((x) => /renforcer|reinforce|verstärk|reforzar/i.test(x.textContent || '') && !x.querySelector('a, button'));
      const reinforce = findIn(card) || findIn(card.parentElement) || findIn(card.parentElement && card.parentElement.parentElement);
      if (reinforce && reinforce.parentElement) reinforce.parentElement.insertBefore(btn, reinforce); else card.appendChild(btn);
    });
    diagButton(false);   // plus de message de diagnostic affiché de lui-même
  }
  function button(id, dest, extra) {
    const host = document.createElement('span');
    host.className = 'radar-recall-host' + (extra ? ' ' + extra : '');
    const sr = host.attachShadow({ mode: 'open' });
    const big = extra === 'orion';
    // Page Orion : bouton au format de « Renforcer la mission » (relief, dégradé, deux lignes), en orange. Liste des événements : petite pastille.
    const css = big
      ? ':host{all:initial;display:inline-block;margin:0 6px 0 0;vertical-align:middle}'
        + 'button{box-sizing:border-box;min-width:78px;height:40px;padding:2px 8px;cursor:pointer;border-radius:3px;border:1px solid #7a3d00;'
        + 'background:linear-gradient(180deg,#ffb54a 0%,#ff8a00 48%,#d96a00 52%,#b85600 100%);'
        + 'box-shadow:inset 0 1px 0 rgba(255,255,255,.45),inset 0 -1px 0 rgba(0,0,0,.25),0 1px 2px rgba(0,0,0,.6);'
        + 'color:#fff;font:700 11px/13px Verdana,Arial,sans-serif;text-shadow:0 1px 1px rgba(0,0,0,.6);text-align:center;white-space:normal}'
        + 'button:hover{background:linear-gradient(180deg,#ffc56e 0%,#ff9a1f 48%,#e87800 52%,#c96000 100%)}'
        + 'button:active{transform:translateY(1px);box-shadow:inset 0 1px 3px rgba(0,0,0,.4)}'
        + 'button span{display:block}'
      : ':host{all:initial;display:inline-block;margin:0 0 0 4px;vertical-align:middle}'
        + 'button{height:18px;padding:0 8px;cursor:pointer;border-radius:3px;border:1px solid #7a3d00;background:linear-gradient(180deg,#ffb54a,#d96a00);'
        + 'box-shadow:inset 0 1px 0 rgba(255,255,255,.4);color:#fff;font:700 10px/16px Verdana,Arial,sans-serif;text-shadow:0 1px 1px rgba(0,0,0,.5);white-space:nowrap}'
        + 'button:hover{filter:brightness(1.1)}';
    sr.innerHTML = '<style>' + css + '</style><button type="button" title="Rappeler cette flotte : la page des mouvements de flotte du jeu s\'ouvre au-dessus, réduite à cette flotte ; tu confirmes avec le bouton de retour du jeu.">'
      + (big ? '<span>Rappeler</span><span>la flotte</span>' : '↩ Rappeler') + '</button>';
    sr.querySelector('button').addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); openRecall(id, dest); });
    return host;
  }
  // Rien trouvé sur la page Orion : un bouton copie un relevé de la structure de la page (balises, classes, attributs, sans texte de joueur)
  function diagButton(show) {
    let d = document.getElementById('radar-orion-diag');
    if (!show) { if (d) d.remove(); return; }
    if (d) return;
    d = document.createElement('div');
    d.id = 'radar-orion-diag';
    const sr = d.attachShadow({ mode: 'open' });
    sr.innerHTML = '<style>:host{all:initial;position:fixed;left:16px;bottom:16px;z-index:2147482000}button{font:600 12px/1.4 Inter,Arial,sans-serif;color:#E8ECF6;background:#0B1020;border:1px solid #F5B544;border-radius:10px;padding:8px 12px;cursor:pointer;max-width:340px;text-align:left}</style>'
      + '<button type="button">Radar : je ne trouve pas les missions sur cette page. Clique pour copier un diagnostic, puis envoie-le au support Radar Galactique.</button>';
    const b = sr.querySelector('button');
    b.addEventListener('click', async () => {
      const root = document.querySelector('#orioncomponent, #middle, #contentWrapper') || document.body;
      const lines = [];
      const walk = (el, depth) => {
        if (depth > 9 || lines.length > 400 || /^(SCRIPT|STYLE|SVG|IMG)$/.test(el.tagName)) return;
        const attrs = [...el.attributes].filter((a) => a.name !== 'style' && a.name !== 'src').map((a) => a.name + (a.name.startsWith('data-') || a.name === 'id' || a.name === 'class' || a.name === 'href' || a.name === 'ref' ? '="' + a.value.slice(0, 80) + '"' : '')).join(' ');
        const own = [...el.childNodes].filter((x) => x.nodeType === 3).map((x) => x.nodeValue.trim()).join(' ').replace(/[A-Za-zÀ-ÿ]{3,}/g, (w) => /^(retour|return|rappel|recall|mission|anomal|orion|voyage|flotte|fleet|arriv|durée|temps)/i.test(w) ? w : 'x').slice(0, 60);
        lines.push('  '.repeat(depth) + '<' + el.tagName.toLowerCase() + (attrs ? ' ' + attrs : '') + '>' + (own ? ' ' + own : ''));
        [...el.children].forEach((c) => walk(c, depth + 1));
      };
      walk(root, 0);
      const text = 'Radar diagnostic Orion · ' + location.search + '\n' + lines.join('\n');
      try { await navigator.clipboard.writeText(text); b.textContent = '✓ Diagnostic copié : envoie-le au support Radar Galactique (signalement de bug sur le site).'; }
      catch (e) { b.textContent = 'Copie refusée par le navigateur.'; }
    });
    document.body.appendChild(d);
  }

  // ------------------------------------------------------------ Fenêtre de rappel
  let overlay = null;
  function close() { if (overlay) { overlay.remove(); overlay = null; } }
  function openRecall(id, dest) {
    close();
    overlay = document.createElement('div');
    overlay.id = 'radar-recall';
    const sr = overlay.attachShadow({ mode: 'open' });
    sr.innerHTML = '<style>:host{all:initial}.back{position:fixed;inset:0;z-index:2147483002;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:16px}'
      + '.win{width:min(820px,100%);height:min(560px,90vh);display:flex;flex-direction:column;background:#0B1020;border:1px solid #243052;border-top:3px solid #F5B544;border-radius:12px;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.6);font:13px/1.4 Inter,Arial,sans-serif;color:#E8ECF6}'
      + '.hd{display:flex;gap:12px;align-items:center;justify-content:space-between;padding:10px 14px;border-bottom:1px solid #1F2947}.hd b{color:#F5B544}'
      + 'button,a{font:inherit;color:#E8ECF6;background:#121A30;border:1px solid #243052;border-radius:8px;padding:4px 10px;cursor:pointer;text-decoration:none}'
      + '.msg{padding:8px 14px;color:#9AA4BD;font-size:12px}iframe{flex:1;border:0;background:#000;width:100%}</style>'
      + '<div class="back"><div class="win"><div class="hd"><span><b>↩ Rappeler la flotte</b> <span class="dest"></span></span><span><a class="full" target="_self">Ouvrir la page des flottes</a> <button class="x" title="Fermer (Échap)">✕</button></span></div>'
      + '<div class="msg">Clique sur le bouton de retour du jeu, encadré en orange. C\'est le jeu qui rappelle la flotte ; tu peux fermer cette fenêtre ensuite.</div><iframe title="Mouvements de flotte"></iframe></div></div>';
    sr.querySelector('.dest').textContent = dest ? 'en route vers [' + dest + ']' : '';
    sr.querySelector('.full').href = movementUrl() + '#radar-recall=' + encodeURIComponent(id + '|' + (dest || ''));
    sr.querySelector('.x').addEventListener('click', close);
    sr.querySelector('.back').addEventListener('click', (e) => { if (e.target === e.currentTarget) close(); });
    const fr = sr.querySelector('iframe');
    const note = sr.querySelector('.msg');
    let done = false;
    fr.addEventListener('load', () => {
      let doc = null;
      try { doc = fr.contentDocument; } catch (e) { doc = null; }
      if (!doc || !doc.body) { note.textContent = 'Le jeu refuse de s\'afficher dans cette fenêtre : utilise « Ouvrir la page des flottes », la flotte y sera mise en évidence.'; return; }
      if (done) { // la page s'est rechargée après le rappel
        const t = findFleet(doc, id, dest);
        note.textContent = !t || (!Array.isArray(t) && isReturning(t)) ? '✓ Flotte rappelée. Tu peux fermer cette fenêtre.' : note.textContent;
        focus(doc, t, true);
        return;
      }
      done = true;
      const t = findFleet(doc, id, dest);
      if (Array.isArray(t)) note.textContent = t.length + ' flottes vont vers [' + dest + '] : rappelle celle que tu veux avec le bouton de retour du jeu, encadré en orange.';
      if (!t) note.textContent = 'Flotte introuvable dans la page des mouvements (déjà rappelée ou arrivée ?). Les flottes vers [' + (dest || '?') + '] sont affichées.';
      focus(doc, t, true);
    });
    fr.src = movementUrl();
    document.body.appendChild(overlay);
  }

  // ------------------------------------------------------------ Page des mouvements (dans la fenêtre ou en plein écran)
  function fleetsOf(doc) { return [...doc.querySelectorAll('.fleetDetails, [id^="fleet"][class*="fleet"]')]; }
  function isReturning(el) { return /reversal_time|return/.test(el.className) || el.getAttribute('data-return-flight') === 'true' || !!el.querySelector('.reversal.hidden'); }
  function findFleet(doc, id, dest) {
    const all = fleetsOf(doc);
    if (id) {
      const byId = doc.getElementById('fleet' + id) || all.find((el) => (el.id || '').replace(/\D/g, '') === String(id) || el.getAttribute('data-fleet-id') === String(id)
        || [...el.querySelectorAll('[ref], [data-fleet-id]')].some((x) => x.getAttribute('ref') === String(id) || x.getAttribute('data-fleet-id') === String(id)));
      if (byId) return byId;
    }
    const cands = dest ? all.filter((el) => (el.querySelector('.destinationCoords, .destCoords, .destination') || el).textContent.includes('[' + dest + ']') || (el.textContent || '').includes(dest)) : [];
    return cands.length === 1 ? cands[0] : cands.length ? cands : null;
  }
  function focus(doc, target, inFrame) {
    let st = doc.getElementById('radar-recall-style');
    if (!st) { st = doc.createElement('style'); st.id = 'radar-recall-style'; (doc.head || doc.documentElement).appendChild(st); }
    st.textContent = '.radar-recall-target{outline:3px solid #F5B544!important;outline-offset:2px;border-radius:6px}'
      + '.radar-recall-target .reversal, .radar-recall-target [class*="reversal"]{outline:3px solid #F5B544!important;outline-offset:2px;border-radius:4px;box-shadow:0 0 12px #F5B544}'
      + (inFrame && target ? '.fleetDetails:not(.radar-recall-target){display:none!important}' : '');
    const set = Array.isArray(target) ? target : target ? [target] : [];
    fleetsOf(doc).forEach((el) => el.classList.toggle('radar-recall-target', set.includes(el)));
    if (set[0]) set[0].scrollIntoView({ block: 'center' });
  }

  // Page des mouvements ouverte depuis « Ouvrir la page des flottes »
  if (/component=movement/.test(location.search) && /#radar-recall=/.test(location.hash)) {
    const [id, dest] = decodeURIComponent(location.hash.split('=')[1] || '').split('|');
    const tryFocus = (n) => { const t = findFleet(document, id, dest); if (t || n > 10) focus(document, t, false); else setTimeout(() => tryFocus(n + 1), 300); };
    tryFocus(0);
  }

  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && overlay) close(); });
  api.storage.local.get('inPageUI', (s) => { const u = (s && s.inPageUI) || {}; on = u.recall !== false; onOrion = u['recall.orion'] !== false; decorate(); });
  api.storage.onChanged.addListener((ch) => { if (ch.inPageUI) { const u = ch.inPageUI.newValue || {}; on = u.recall !== false; onOrion = u['recall.orion'] !== false; decorate(); } });
  let t = null;
  new MutationObserver((muts) => {
    if (muts.every((m) => [...m.addedNodes, ...m.removedNodes].every((n) => n.nodeType === 1 && (n.classList.contains('radar-recall-host') || /^radar-/.test(n.id || ''))))) return;
    clearTimeout(t); t = setTimeout(decorate, 300);
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
