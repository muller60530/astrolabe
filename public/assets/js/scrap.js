/* Page Ferrailleur du site : le ferrailleur de l'extension (même fichier scrapsim.js), dans la page ; planètes reçues par #empire=… */
(function () {
  'use strict';
  const box = document.querySelector('[data-scrap-inline]');
  if (!box) return;
  let planets = [];
  try { const h = new URLSearchParams(location.hash.slice(1)).get('empire'); const e = h ? JSON.parse(h) : null; if (e && Array.isArray(e.planets)) planets = e.planets; } catch (err) { /* lien illisible */ }
  const go = () => (window.RadarScrap && window.RadarCalc ? window.RadarScrap.open({ inline: box, planets }) : setTimeout(go, 50));
  go();
})();
