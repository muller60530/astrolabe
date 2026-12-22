/*
 * Rappel d'une flotte en mission d'anomalie sans passer par le menu Flotte.
 * Un bouton « ↩ Rappeler » est ajouté aux missions d'anomalie de la liste des événements. Il ouvre, dans une fenêtre
 * au-dessus du jeu, la page des mouvements de flotte du jeu, réduite à cette flotte, avec le bouton de retour du jeu mis
 * en évidence. C'est le joueur qui clique sur ce bouton : l'extension ne rappelle rien elle-même et n'envoie aucune requête.
 */
(function () {
  'use strict';
  if (window.__radarRecall) return;
  window.__radarRecall = true;
  const api = globalThis.browser || chrome;
  const ANOMALY_RX = /anomal|orion|voyage|journey|reise|viaje|viaggio/i;
  let on = true;
  const coordsIn = (el) => { const m = el && /(\d{1,2}):(\d{1,3}):(\d{1,2})/.exec(el.textContent || ''); return m ? m[1] + ':' + m[2] + ':' + m[3] : null; };
  const movementUrl = () => location.origin + '/game/index.php?page=ingame&component=movement';

  // ------------------------------------------------------------ Liste des événements
  function decorate() {
    document.querySelectorAll('tr.eventFleet').forEach((tr) => {
      const old = tr.querySelector('.radar-recall-host');
      const icon = tr.querySelector('td.missionFleet img');
      const title = [icon && icon.getAttribute('title'), icon && icon.getAttribute('alt'), (tr.querySelector('td.missionFleet') || { getAttribute: () => '' }).getAttribute('title')].filter(Boolean).join(' ');
      const cd = tr.querySelector('td.countDown');
      const hostile = !!(cd && cd.classList.contains('hostile')) || tr.classList.contains('hostile') || !!(cd && cd.classList.contains('neutral'));
      const ok = on && !hostile && tr.getAttribute('data-return-flight') !== 'true' && ANOMALY_RX.test(title);
      if (!ok) { if (old) old.remove(); return; }
      if (old) return;
      const id = (/(\d+)/.exec(tr.id || '') || [])[1] || tr.getAttribute('data-fleet-id') || '';
      const dest = coordsIn(tr.querySelector('td.destCoords'));
      const cell = tr.querySelector('td.sendMail, td.sendProbe, td.missionFleet') || tr.lastElementChild;
      const host = document.createElement('span');
      host.className = 'radar-recall-host';
      const sr = host.attachShadow({ mode: 'open' });
      sr.innerHTML = '<style>:host{all:initial;display:inline-block;margin-left:4px;vertical-align:middle}button{font:700 10px/16px Verdana,Arial,sans-serif;color:#1A1405;background:#F5B544;border:0;border-radius:4px;padding:0 6px;cursor:pointer;white-space:nowrap}button:hover{filter:brightness(1.1)}</style><button type="button" title="Rappeler cette flotte (fenêtre des mouvements de flotte du jeu, sans quitter la page)">↩ Rappeler</button>';
      sr.querySelector('button').addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); openRecall(id, dest); });
      cell.appendChild(host);
    });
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
        note.textContent = !t || isReturning(t) ? '✓ Flotte rappelée. Tu peux fermer cette fenêtre.' : note.textContent;
        focus(doc, t, true);
        return;
      }
      done = true;
      const t = findFleet(doc, id, dest);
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
    return cands.length === 1 ? cands[0] : null;
  }
  function focus(doc, target, inFrame) {
    let st = doc.getElementById('radar-recall-style');
    if (!st) { st = doc.createElement('style'); st.id = 'radar-recall-style'; (doc.head || doc.documentElement).appendChild(st); }
    st.textContent = '.radar-recall-target{outline:3px solid #F5B544!important;outline-offset:2px;border-radius:6px}'
      + '.radar-recall-target .reversal, .radar-recall-target [class*="reversal"]{outline:3px solid #F5B544!important;outline-offset:2px;border-radius:4px;box-shadow:0 0 12px #F5B544}'
      + (inFrame && target ? '.fleetDetails:not(.radar-recall-target){display:none!important}' : '');
    fleetsOf(doc).forEach((el) => el.classList.toggle('radar-recall-target', el === target));
    if (target) target.scrollIntoView({ block: 'center' });
  }

  // Page des mouvements ouverte depuis « Ouvrir la page des flottes »
  if (/component=movement/.test(location.search) && /#radar-recall=/.test(location.hash)) {
    const [id, dest] = decodeURIComponent(location.hash.split('=')[1] || '').split('|');
    const tryFocus = (n) => { const t = findFleet(document, id, dest); if (t || n > 10) focus(document, t, false); else setTimeout(() => tryFocus(n + 1), 300); };
    tryFocus(0);
  }

  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && overlay) close(); });
  api.storage.local.get('inPageUI', (s) => { on = !(s && s.inPageUI && s.inPageUI.recall === false); decorate(); });
  api.storage.onChanged.addListener((ch) => { if (ch.inPageUI) { on = (ch.inPageUI.newValue || {}).recall !== false; decorate(); } });
  let t = null;
  new MutationObserver(() => { clearTimeout(t); t = setTimeout(decorate, 300); }).observe(document.documentElement, { childList: true, subtree: true });
})();
