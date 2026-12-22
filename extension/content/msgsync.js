/*
 * Messagerie du jeu : quand le joueur supprime des rapports d'espionnage, les cibles Radar correspondantes sont retirées.
 * On repère le clic du joueur sur une commande de suppression, puis on attend que les messages aient vraiment disparu de
 * la page (deux vérifications de suite) avant de les retirer : un simple changement de page ne retire rien.
 * Lecture seule pour le jeu : aucun clic, aucune requête.
 */
(function () {
  'use strict';
  if (window.__radarMsgSync || !/[?&]component=messages/i.test(location.search)) return;
  window.__radarMsgSync = true;
  const api = globalThis.browser || chrome;
  const DEL = /delete|trash|refuse|remove|supprim|effacer|lösch|borrar|elimina|cancella/i;
  const ALL = /\b(tous|toutes|all|alle|todos|tutti)\b/i;
  const sig = (n) => [n.className, n.id, n.title, n.getAttribute('aria-label'), n.getAttribute('data-action'), n.getAttribute('data-tooltip-title'), n.getAttribute('data-title'), (n.textContent || '').trim().slice(0, 40)].join(' ');
  const present = (id) => { const e = document.querySelector('[data-msg-id="' + CSS.escape(id) + '"]'); return !!(e && e.isConnected && e.getClientRects().length && !/deleted|removed/.test(e.className)); };
  const isSpy = (el) => !!el.querySelector('.rawMessageData[data-raw-messagetype="10"], .rawMessageData[data-raw-metal], .espionageDefText, [data-raw-hashcode]') || /espionnage|espionage|spionage|espionaje/i.test(el.textContent || '');

  function onDelete(ids, all) {
    if (!ids.length) return;
    let strike = {};
    let n = 0;
    const tick = () => {
      n++;
      const gone = ids.filter((id) => !present(id));
      const confirmed = gone.filter((id) => strike[id]);
      strike = {}; gone.forEach((id) => { strike[id] = true; });
      if (confirmed.length) {
        try { api.runtime.sendMessage({ type: 'deleteReports', payload: { ids: confirmed, all: all && confirmed.length === ids.length } }, () => void api.runtime.lastError); } catch (e) { /* extension rechargée */ }
        ids = ids.filter((id) => !confirmed.includes(id)); all = false;
      }
      if (ids.length && n < 12) setTimeout(tick, 1500);           // jusqu'à 18 s : le jeu peut demander une confirmation
    };
    setTimeout(tick, 1500);
  }
  document.addEventListener('click', (e) => {
    const t = e.target && e.target.closest && e.target.closest('button, a, [role="button"], span, div, li');
    if (!t) return;
    let c = t, hit = null;
    for (let i = 0; c && i < 4; i++, c = c.parentElement) { if (DEL.test(sig(c))) { hit = c; break; } if (c.hasAttribute && c.hasAttribute('data-msg-id')) break; }
    if (!hit) return;
    const msg = hit.closest('[data-msg-id]');
    if (msg) { onDelete([msg.getAttribute('data-msg-id')], false); return; }
    // Commande de la liste (supprimer les messages affichés / tous) : les rapports d'espionnage visibles
    const shown = [...document.querySelectorAll('[data-msg-id]')].filter((el) => el.getClientRects().length && isSpy(el)).map((el) => el.getAttribute('data-msg-id'));
    onDelete(shown, ALL.test(sig(hit)));
  }, true);
})();
