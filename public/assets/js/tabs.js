/**
 * Onglets et apparitions, communs à tout le site (sans dépendance).
 *
 * Onglets : un conteneur [data-tabs] dont les enfants directs [data-tab="Libellé"] deviennent des panneaux.
 *   - data-tab-icon="…" (facultatif) : nom d'une icône de ICONS ; data-tab-count="12" : pastille.
 *   - data-tabs="pills" : onglets en pastilles (dans une page), sinon barre soulignée collante.
 *   - L'adresse (#id du panneau, ou de n'importe quel élément qu'il contient) ouvre le bon onglet ;
 *     un lien interne vers un panneau caché l'ouvre ; flèches ← → au clavier.
 * Apparitions : les éléments .reveal (et les cartes des pages) apparaissent en douceur à l'écran.
 * Images : loading="lazy" et decoding="async" ajoutés à celles qui ne l'ont pas.
 */
(function () {
  'use strict';
  var ICONS = {
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>',
    planet: '<circle cx="12" cy="12" r="6"/><path d="M3 15c3 2 15-4 18-8"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    shield: '<path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3M14 9l2 2"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10 21h4"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01"/>',
    rocket: '<path d="M5 15c-1.5 1.5-2 5-2 5s3.5-.5 5-2M14 4c3-1 6-1 6-1s0 3-1 6l-7 7-5-5z"/><circle cx="15" cy="9" r="1.5"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    doc: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h6"/>',
    trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4"/>'
  };
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var slug = function (s) { return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); };
  var groups = [];

  function setup(box, gi) {
    var panels = [].filter.call(box.children, function (c) { return c.hasAttribute('data-tab'); });
    box.classList.add('tabs-ready');
    if (panels.length < 2) return;
    var mode = box.getAttribute('data-tabs');
    var pills = mode === 'pills';
    // data-tabs="side" : menu vertical à gauche (réglages), groupes par data-tab-group
    var side = mode === 'side';
    // data-tabs="external" : pas de barre générée ; un menu existant (data-tabs-menu="id du conteneur") pilote les panneaux
    var ext = mode === 'external';
    var menu = ext && box.id ? document.querySelector('[data-tabs-menu="' + box.id + '"]') : null;
    var nav = document.createElement('nav');
    nav.className = pills ? 'tabs-pills' : side ? 'tabs-side' : 'tabs-nav';
    if (side) box.classList.add('tabs-side-box');
    var lastGroup = null;
    nav.setAttribute('role', 'tablist');
    nav.setAttribute('aria-label', box.getAttribute('aria-label') || 'Sections');
    var ids = {};
    panels.forEach(function (p, i) {
      if (!p.id) p.id = slug(p.getAttribute('data-tab')) || ('onglet-' + gi + '-' + i);
      ids[p.id] = p;
      p.classList.add('tab-panel');
      p.setAttribute('role', 'tabpanel');
      var a = document.createElement('a');
      a.href = '#' + p.id; a.id = 'tl-' + p.id; a.setAttribute('role', 'tab'); a.setAttribute('aria-controls', p.id);
      var ic = ICONS[p.getAttribute('data-tab-icon')];
      a.innerHTML = (ic ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ic + '</svg>' : '') + '<span></span>';
      a.querySelector('span').textContent = p.getAttribute('data-tab');
      var n = p.getAttribute('data-tab-count');
      if (n) { var b = document.createElement('b'); b.className = 'tab-count'; b.textContent = n; a.appendChild(b); }
      p.setAttribute('aria-labelledby', a.id);
      var grp = side ? p.getAttribute('data-tab-group') : null;
      if (grp && grp !== lastGroup) { var gh = document.createElement('div'); gh.className = 'tabs-side-g'; gh.textContent = grp; nav.appendChild(gh); lastGroup = grp; }
      nav.appendChild(a);
    });
    if (!ext) box.insertBefore(nav, panels[0]);
    var ind = document.createElement('span'); ind.className = 'tabs-ind'; ind.setAttribute('aria-hidden', 'true'); nav.appendChild(ind);
    var links = nav.querySelectorAll('a');
    var moveInd = function (a, instant) {
      if (!a || !a.offsetWidth) return;
      if (instant) ind.style.transition = 'none';
      ind.style.width = a.offsetWidth + 'px'; ind.style.transform = 'translateX(' + a.offsetLeft + 'px)';
      ind.style.height = pills ? a.offsetHeight + 'px' : ''; ind.style.top = pills ? a.offsetTop + 'px' : '';
      if (instant) { void ind.offsetWidth; ind.style.transition = ''; }
    };
    addEventListener('resize', function () { moveInd(nav.querySelector('a.on'), true); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { moveInd(nav.querySelector('a.on'), true); });
    var current = null;
    function show(id, focus, scroll) {
      var p = ids[id] || panels[0];
      if (p === current) return;
      var dir = current ? (panels.indexOf(p) > panels.indexOf(current) ? 'r' : 'l') : '';
      current = p;
      panels.forEach(function (x) { x.hidden = x !== p; });
      lazyIn(p);
      links.forEach(function (a) { var on = a.getAttribute('aria-controls') === p.id; a.classList.toggle('on', on); a.setAttribute('aria-selected', String(on)); a.tabIndex = on ? 0 : -1; if (on && nav.scrollWidth > nav.clientWidth) { var l = a.offsetLeft - nav.offsetLeft, r = l + a.offsetWidth; if (l < nav.scrollLeft) nav.scrollLeft = l - 12; else if (r > nav.scrollLeft + nav.clientWidth) nav.scrollLeft = r - nav.clientWidth + 12; } });
      var on = nav.querySelector('a[aria-controls="' + p.id + '"]');
      moveInd(on, !dir);
      if (!reduce && dir) {
        p.classList.remove('tab-enter', 'from-l', 'from-r'); void p.offsetWidth;
        p.classList.add('tab-enter', 'from-' + dir);
        stagger(p);
      }
      reveal(p);
      if (menu) menu.querySelectorAll('a[href*="#"]').forEach(function (a) { var on = a.getAttribute('href').split('#')[1] === p.id; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
      try { p.dispatchEvent(new CustomEvent('tab:show', { bubbles: true })); window.dispatchEvent(new Event('resize')); } catch (e) { /* vieux navigateurs */ }
      if (focus && !ext) links[panels.indexOf(p)].focus();
      if (scroll && nav.getBoundingClientRect().top < 0) nav.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    }
    nav.addEventListener('click', function (e) {
      var a = e.target.closest('a'); if (!a) return;
      e.preventDefault();
      show(a.getAttribute('aria-controls'), false, true);
      history.replaceState(null, '', '#' + a.getAttribute('aria-controls'));
    });
    nav.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      var i = panels.indexOf(current) + (e.key === 'ArrowRight' ? 1 : -1);
      i = (i + panels.length) % panels.length;
      show(panels[i].id, true); history.replaceState(null, '', '#' + panels[i].id); e.preventDefault();
    });
    if (menu) menu.addEventListener('click', function (e) {
      var a = e.target.closest('a[href*="#"]'); if (!a) return;
      var parts = a.getAttribute('href').split('#');
      if (parts[0] && parts[0] !== location.pathname) return;
      if (!ids[parts[1]]) return;
      e.preventDefault(); show(parts[1], false, false); history.replaceState(null, '', '#' + parts[1]); scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    });
    if (!pills && !ext) {
      var stick = function () { nav.classList.toggle('stuck', nav.getBoundingClientRect().top <= 1); };
      addEventListener('scroll', stick, { passive: true }); stick();
    }
    var g = { box: box, ids: ids, show: show, panelOf: function (el) { var p = el && el.closest && el.closest('.tab-panel'); while (p && p.parentElement !== box) p = p.parentElement && p.parentElement.closest('.tab-panel'); return p && ids[p.id] ? p : null; } };
    groups.push(g);
    show(panels[0].id);
  }

  function openFor(id, smooth) {
    var el = id && document.getElementById(id);
    if (!el) return false;
    var opened = false;
    // De l'extérieur vers l'intérieur : ouvrir chaque onglet qui contient la cible
    groups.forEach(function (g) { var p = g.ids[id] || (g.box.contains(el) && g.panelOf(el)); if (p) { g.show(p.id); opened = true; } });
    if (opened && !(groups.some(function (g) { return g.ids[id]; }))) setTimeout(function () { el.scrollIntoView({ behavior: smooth && !reduce ? 'smooth' : 'auto', block: 'start' }); }, 40);
    return opened;
  }

  /** Animation en cascade des éléments d'un panneau (titres, textes, puces, images, cartes). */
  function stagger(p) {
    var els = p.querySelectorAll('[data-stagger], :scope > * > h2, :scope > * > p, :scope > * > ul > li, :scope figure, :scope > .card, :scope > section, :scope > h2, :scope > p');
    var i = 0;
    els.forEach(function (el) { if (i > 10 || el.closest('[hidden]')) return; el.style.animationDelay = (60 + i * 55) + 'ms'; el.classList.remove('st-in'); void el.offsetWidth; el.classList.add('st-in'); i++; });
  }
  /** Images différées : data-src chargées à l'ouverture de leur onglet, puis fondu à l'arrivée. */
  function lazyIn(root) {
    (root || document).querySelectorAll('img[data-src]').forEach(function (img) {
      if (img.closest('[hidden], [data-tab]:not(.tab-panel)')) return;
      img.src = img.getAttribute('data-src'); img.removeAttribute('data-src');
    });
  }
  function wireImg(img) {
    if (img.dataset.lz) return; img.dataset.lz = '1';
    var fig = img.closest('figure') || img.parentElement;
    if (img.complete && img.naturalWidth && !img.hasAttribute('data-src')) { img.classList.add('lz', 'ok'); return; }
    img.classList.add('lz'); if (fig) fig.classList.add('lz-wait');
    img.addEventListener('load', function () { img.classList.add('ok'); if (fig && !fig.querySelector('img.lz:not(.ok)')) fig.classList.remove('lz-wait'); });
  }

  // Apparitions au défilement
  var io = 'IntersectionObserver' in window && !reduce ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -6% 0px' }) : null;
  function reveal(root) {
    (root || document).querySelectorAll('.reveal:not(.in)').forEach(function (el) { if (io && !el.closest('[hidden]')) io.observe(el); else if (!io) el.classList.add('in'); });
  }

  function init() {
    document.querySelectorAll('img:not([loading])').forEach(function (img) { img.loading = 'lazy'; img.decoding = 'async'; });
    document.querySelectorAll('main img').forEach(wireImg);
    // Cartes et sections principales : apparition douce (une seule fois)
    document.querySelectorAll('main > section.card, main > .grid').forEach(function (el) { if (!el.closest('.tr-panel')) el.classList.add('reveal'); });
    document.querySelectorAll('[data-tabs]').forEach(setup);
    if (!openFor(location.hash.slice(1), false)) groups.forEach(function (g) { /* premier onglet déjà ouvert */ });
    addEventListener('hashchange', function () { openFor(location.hash.slice(1), true); });
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href^="#"]');
      if (!a || a.closest('.tabs-nav, .tabs-pills')) return;
      var id = a.getAttribute('href').slice(1), el = id && document.getElementById(id);
      if (el && el.closest('[hidden]')) { e.preventDefault(); openFor(id, true); history.replaceState(null, '', '#' + id); }
    });
    reveal(document);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  // Contenu remplacé sans rechargement (async.js) : onglets, images et apparitions du nouveau contenu
  document.addEventListener('rg:swap', function (e) {
    var root = (e.detail && e.detail.root) || document;
    root.querySelectorAll('img:not([loading])').forEach(function (img) { img.loading = 'lazy'; img.decoding = 'async'; });
    root.querySelectorAll('img').forEach(wireImg);
    for (var k = groups.length - 1; k >= 0; k--) if (!groups[k].box.isConnected) groups.splice(k, 1);
    var base = groups.length + 100;
    root.querySelectorAll('[data-tabs]:not(.tabs-ready)').forEach(function (box, i) { setup(box, base + i); });
    openFor(location.hash.slice(1), false);
    reveal(root);
  });
})();
