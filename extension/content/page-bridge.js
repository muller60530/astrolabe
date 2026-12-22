/*
 * Pont vers la page du jeu (monde « MAIN ») : seule l'action d'espionnage est relayée.
 * Au clic du joueur sur 👁 dans un encadré Radar, Radar demande ici au jeu d'envoyer ses sondes avec sa propre fonction
 * sendShipsWithPopup(6, …) — celle de l'icône d'espionnage de la galaxie : un clic, un envoi, le message du jeu s'affiche.
 * Aucune autre mission n'est acceptée. Rien n'est envoyé sans clic du joueur.
 */
(function () {
  'use strict';
  if (window.__radarBridge) return;
  window.__radarBridge = true;
  document.addEventListener('radar:spy', (e) => {
    const d = e.detail || {};
    const n = (x, lo, hi) => { x = +x; return Number.isInteger(x) && x >= lo && x <= hi ? x : null; };
    // Nombre de sondes : celui de Radar s'il est réglé, sinon celui des options du jeu (spionageAmount, page Galaxie)
    const game = n(window.spionageAmount, 1, 9999);
    const g = n(d.g, 1, 50), s = n(d.s, 1, 999), p = n(d.p, 1, 17), t = n(d.type, 1, 3), c = n(d.count, 1, 9999) || game || 1;
    const ok = g && s && p && (t === 1 || t === 3) && typeof window.sendShipsWithPopup === 'function';
    if (ok) window.sendShipsWithPopup(6, g, s, p, t, c);
    document.dispatchEvent(new CustomEvent('radar:spy:done', { detail: JSON.stringify({ ok: !!ok, id: d.id, count: c }) }));
  });
})();

// Le nombre de sondes du jeu, pour l'afficher dans les infobulles Radar
document.addEventListener('radar:spy:count', () => {
  const v = +window.spionageAmount;
  document.dispatchEvent(new CustomEvent('radar:spy:count:done', { detail: JSON.stringify({ count: Number.isInteger(v) && v > 0 ? v : 0 }) }));
});
