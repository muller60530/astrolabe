/*
 * Radar Galactique — icônes des unités pour le site (charte « Atlas spatial »).
 * Les images sont dans /assets/img/units/{3d|flat}/{taille}/{id}.webp.
 * RadarShipIcons.url(id) renvoie une valeur CSS background-image (image + fond teinté).
 * L'extension garde sa propre version : dans le jeu, on utilise les images du jeu.
 */
(function (root) {
  'use strict';

  const BASE = '/assets/img/units/';
  // Identifiants disponibles et teinte de fond par rôle
  const ROLE = {
    202: '#3b6ea8', 203: '#3b6ea8', 208: '#5d5aa8', 209: '#4a8a8a', 210: '#6b6b7a', 212: '#6b6b7a', 217: '#7a6b4a',
    204: '#4f8a5b', 205: '#4f8a5b', 206: '#8a6b3b', 207: '#8a6b3b', 211: '#a8553b', 213: '#a83b4f', 214: '#7a3ba8', 215: '#a8853b', 218: '#a83b3b', 219: '#3ba87a',
    401: '#556070', 402: '#556070', 403: '#556070', 404: '#556070', 405: '#4a6b8a', 406: '#8a4a6b', 407: '#3b6ea8', 408: '#3b6ea8', 502: '#556070', 503: '#556070',
  };

  /** Chemin de l'image : style '3d' (cartes, 48 px et plus) ou 'flat' (listes, moins de 48 px). */
  function src(id, px, style) {
    const st = style || ((px || 64) >= 48 ? '3d' : 'flat');
    const z = st === '3d' ? ((px || 64) > 64 ? 128 : 64) : ((px || 32) > 32 ? 64 : 32);
    return BASE + st + '/' + z + '/' + id + '.webp';
  }

  function url(id, px) {
    if (!ROLE[+id]) return '';
    const c = ROLE[+id];
    return 'url("' + src(+id, px || 128) + '"), radial-gradient(circle at 50% 60%, ' + c + '66, #0b1220 75%)';
  }

  root.RadarShipIcons = { url, src, has: (id) => !!ROLE[+id], ids: () => Object.keys(ROLE).map(Number) };
})(typeof globalThis !== 'undefined' ? globalThis : this);
