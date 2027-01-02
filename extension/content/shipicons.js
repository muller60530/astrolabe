/*
 * Radar Galactique — icônes des vaisseaux et des défenses (dessins originaux, SVG).
 * Utilisées sur le site, et dans le jeu quand l'image du jeu n'est pas disponible.
 * RadarShipIcons.url(id) renvoie une image (data:) à poser en fond d'un élément.
 */
(function (root) {
  'use strict';

  // Silhouettes vues de dessus, nez vers le haut, dans un carré de 32 × 32.
  // h : coque (gris clair) · a : détails (doré) · c : couleur du rôle pour le fond
  const S = {
    202: { c: '#3b6ea8', h: 'M12 7h8l2 4v13l-3 3h-6l-3-3V11z', a: 'M14 9h4v3h-4zM12 15h8v2h-8zM12 19h8v2h-8z' },
    203: { c: '#3b6ea8', h: 'M10 5h12l2 4v16l-3 3H11l-3-3V9z', a: 'M13 7h6v3h-6zM10 12h5v5h-5zM17 12h5v5h-5zM10 19h5v5h-5zM17 19h5v5h-5z' },
    204: { c: '#4f8a5b', h: 'M16 5l3 9 7 8-2 2-5-2-1 4h-4l-1-4-5 2-2-2 7-8z', a: 'M15 10h2v5h-2z' },
    205: { c: '#4f8a5b', h: 'M16 4l3 8 8 6v4l-7-1-1 5h-6l-1-5-7 1v-4l8-6z', a: 'M15 8h2v6h-2zM6 17h3v3H6zM23 17h3v3h-3z' },
    206: { c: '#8a6b3b', h: 'M16 3l4 8v12l4 4-3 2-5-3-5 3-3-2 4-4V11z', a: 'M15 8h2v8h-2zM13 20h6v2h-6z' },
    207: { c: '#8a6b3b', h: 'M16 2l5 7v15l3 4-4 2-4-2-4 2-4-2 3-4V9z', a: 'M14 10h4v5h-4zM13 18h6v2h-6zM15 5h2v3h-2z' },
    208: { c: '#5d5aa8', h: 'M11 10h10l3 5v10l-3 3H11l-3-3V15z', a: 'M16 4a5 5 0 0 1 5 5v2H11V9a5 5 0 0 1 5-5zM12 18h8v2h-8z' },
    209: { c: '#4a8a8a', h: 'M12 9h8l3 4v11l-3 3h-8l-3-3V13z', a: 'M9 4h4v6H9zM19 4h4v6h-4zM13 14h6v6h-6z' },
    210: { c: '#6b6b7a', h: 'M16 9a7 7 0 1 1 0 14 7 7 0 0 1 0-14z', a: 'M15 3h2v6h-2zM15 23h2v6h-2zM5 15h6v2H5zM21 15h6v2h-6zM14 14h4v4h-4z' },
    211: { c: '#a8553b', h: 'M16 6l4 6 8 4v4l-8-1-2 7h-4l-2-7-8 1v-4l8-4z', a: 'M7 20h3v4H7zM22 20h3v4h-3zM15 10h2v5h-2z' },
    212: { c: '#6b6b7a', h: 'M13 13h6v6h-6z', a: 'M3 12h8v8H3zM21 12h8v8h-8zM15 6h2v7h-2z' },
    213: { c: '#a83b4f', h: 'M16 1l4 9v14l4 5-3 2-5-3-5 3-3-2 4-5V10z', a: 'M15 6h2v12h-2zM12 22h8v2h-8z' },
    214: { c: '#7a3ba8', h: 'M16 4a12 12 0 1 1 0 24 12 12 0 0 1 0-24z', a: 'M11 9a5 5 0 1 1 0 10 5 5 0 0 1 0-10zM6 21h20v2H6z' },
    215: { c: '#a8853b', h: 'M16 3l3 7 8 10-2 3-6-2-1 6h-4l-1-6-6 2-2-3 8-10z', a: 'M15 8h2v8h-2zM9 19l4-3v3zM23 19l-4-3v3z' },
    217: { c: '#7a6b4a', h: 'M10 8h12v16H10z', a: 'M6 7h3v18H6zM23 7h3v18h-3zM13 11h6v4h-6zM13 18h6v3h-6z' },
    218: { c: '#a83b3b', h: 'M16 4l3 8v12l-3 4-3-4V12z', a: 'M13 10C8 12 5 17 5 24l4-3c0-4 2-7 4-8zM19 10c5 2 8 7 8 14l-4-3c0-4-2-7-4-8z' },
    219: { c: '#3ba87a', h: 'M16 2l3 9v14l-3 5-3-5V11z', a: 'M11 14h10v3H11zM15 6h2v5h-2zM8 20l5-2v4zM24 20l-5-2v4z' },
    401: { c: '#556070', h: 'M8 22h16v5H8z', a: 'M12 10h4v12h-4zM17 13h3v9h-3z' },
    402: { c: '#556070', h: 'M9 21h14v6H9z', a: 'M15 6h2v13h-2zM12 17h8v4h-8z' },
    403: { c: '#556070', h: 'M7 20h18v7H7z', a: 'M13 5h2v13h-2zM17 5h2v13h-2zM11 16h10v4H11z' },
    404: { c: '#556070', h: 'M7 19h18v8H7z', a: 'M14 3h4v14h-4zM11 14h10v5H11z' },
    405: { c: '#4a6b8a', h: 'M7 20h18v7H7z', a: 'M16 8a6 6 0 1 1 0 12 6 6 0 0 1 0-12zM15 3h2v5h-2z' },
    406: { c: '#8a4a6b', h: 'M6 19h20v8H6z', a: 'M13 4h6v13h-6zM10 14h12v5H10zM15 1h2v3h-2z' },
    407: { c: '#3b6ea8', h: 'M5 24a11 11 0 0 1 22 0z', a: 'M4 24h24v3H4z' },
    408: { c: '#3b6ea8', h: 'M3 25a13 13 0 0 1 26 0z', a: 'M2 25h28v3H2zM10 19a6 6 0 0 1 12 0z' },
  };
  const cache = {};

  function svg(id) {
    const s = S[id];
    if (!s) return '';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">'
      + '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + s.c + '" stop-opacity=".55"/><stop offset="1" stop-color="#0b1220"/></linearGradient>'
      + '<linearGradient id="h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eef3fa"/><stop offset="1" stop-color="#9fb0c6"/></linearGradient></defs>'
      + '<rect width="32" height="32" rx="6" fill="url(#g)"/>'
      + '<rect x=".5" y=".5" width="31" height="31" rx="5.5" fill="none" stroke="#ffffff" stroke-opacity=".08"/>'
      + '<path d="' + s.h + '" fill="url(#h)" stroke="#0b1220" stroke-width=".6" stroke-linejoin="round"/>'
      + '<path d="' + s.a + '" fill="#e8b64a" fill-opacity=".9"/>'
      + '</svg>';
  }

  function url(id) {
    if (!(id in cache)) { const x = svg(+id); cache[id] = x ? 'url("data:image/svg+xml;charset=utf-8,' + encodeURIComponent(x) + '")' : ''; }
    return cache[id];
  }

  root.RadarShipIcons = { url, has: (id) => !!S[+id], ids: () => Object.keys(S).map(Number) };
})(typeof globalThis !== 'undefined' ? globalThis : this);
