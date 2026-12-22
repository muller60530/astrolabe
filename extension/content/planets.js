/*
 * Liste des planètes du jeu (#planetList, à droite) : réglages d'affichage et informations en plus.
 *  - position des lunes : comme le jeu, à gauche de la planète, sous la planète, plus grandes, ou masquées ;
 *  - ressources de chaque planète sous son nom (dernier relevé : page Empire ou passage sur la planète) ;
 *  - lune mise en évidence quand c'est elle qui est affichée.
 * Uniquement de l'affichage : rien n'est cliqué ni envoyé.
 */
(function () {
  'use strict';
  if (window.__radarPlanets) return;
  window.__radarPlanets = true;
  const api = globalThis.browser || chrome;
  const host = location.host;
  let UI = {}, empire = null;
  const fmt = (n) => { n = Math.round(n || 0); return n >= 1e9 ? (n / 1e9).toFixed(1).replace('.', ',') + 'G' : n >= 1e6 ? (n / 1e6).toFixed(n >= 1e8 ? 0 : 1).replace('.', ',') + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'k' : String(n); };

  const CSS = `
  html.radar-moons-left #planetList .smallplanet .moonlink { left: 2px !important; right: auto !important; }
  html.radar-moons-under #planetList .smallplanet .moonlink { left: 14px !important; right: auto !important; top: 46px !important; }
  html.radar-moons-big #planetList .smallplanet .moonlink img, html.radar-moons-big #planetList .smallplanet .moonlink .icon-moon { width: 26px !important; height: 26px !important; }
  html.radar-moons-hidden #planetList .smallplanet .moonlink { display: none !important; }
  #planetList .smallplanet { position: relative; }
  #planetList .smallplanet .radar-plres { position: absolute; z-index: 2; font: 9px/11px Verdana, Arial, sans-serif; color: #8fa0b3; white-space: nowrap; pointer-events: none;
    background: rgba(8,12,18,.78); padding: 0 3px; border-radius: 2px; }
  #planetList .smallplanet .radar-plres b { color: #cfd8e2; font-weight: 400; }
  #planetList .smallplanet .radar-plres.old { opacity: .55; }
  html.radar-pl-res #planetList .smallplanet { margin-bottom: 10px; }`;
  function style() {
    if (document.getElementById('radar-planets-css')) return;
    const st = document.createElement('style'); st.id = 'radar-planets-css'; st.textContent = CSS;
    (document.head || document.documentElement).appendChild(st);
  }
  function apply() {
    const list = document.getElementById('planetList');
    if (!list) return;
    style();
    const root = document.documentElement, m = UI['pl.moons'] || 'jeu';
    ['left', 'under', 'big', 'hidden'].forEach((k) => root.classList.toggle('radar-moons-' + k, m === k));
    const showRes = UI['pl.res'] !== false && empire && empire.seen;
    root.classList.toggle('radar-pl-res', !!showRes);
    list.querySelectorAll('.smallplanet').forEach((sp) => {
      let line = sp.querySelector('.radar-plres');
      const k = sp.querySelector('.planet-koords');
      const coords = k ? (k.textContent.match(/\d+:\d+:\d+/) || [])[0] : null;
      const d = showRes && coords ? empire.seen[coords] : null;
      if (!d) { if (line) line.remove(); return; }
      if (!line) { line = document.createElement('span'); line.className = 'radar-plres'; sp.appendChild(line); }
      // Juste sous les coordonnées, au même alignement : le jeu place nom et coordonnées lui-même
      const rs = sp.getBoundingClientRect(), rk = k.getBoundingClientRect();
      const L = Math.max(0, Math.round(rk.left - rs.left)) + 'px', T = Math.round(rk.bottom - rs.top + 1) + 'px';
      if (line.style.left !== L) line.style.left = L;
      if (line.style.top !== T) line.style.top = T;
      const old = Date.now() - (d.at || 0) > 6 * 3600e3;
      // On ne touche à la ligne que si ce qu'elle dit change : sinon chaque passage serait un changement de page de plus
      const cls = 'radar-plres' + (old ? ' old' : '');
      const sig = [d.metal, d.crystal, d.deuterium, d.at, old].join('|');
      if (line.dataset.sig !== sig) {
        line.dataset.sig = sig;
        line.className = cls;
        line.textContent = '';
        [[d.metal, 'M'], [d.crystal, 'C'], [d.deuterium, 'D']].forEach(([v, l], i) => { if (i) line.append(' · '); const b = document.createElement('b'); b.textContent = fmt(v); line.append(b, ' ' + l); });
        line.title = 'Radar : stocks au dernier relevé (' + new Date(d.at || 0).toLocaleString('fr-FR') + ')';
      }
    });
  }
  api.storage.local.get(['inPageUI', 'empire'], (s) => { UI = (s && s.inPageUI) || {}; empire = ((s && s.empire) || {})[host] || null; apply(); });
  api.storage.onChanged.addListener((ch) => {
    if (ch.inPageUI) UI = ch.inPageUI.newValue || {};
    if (ch.empire) empire = (ch.empire.newValue || {})[host] || null;
    if (ch.inPageUI || ch.empire) apply();
  });
  let t = null;
  // Seulement les changements de la liste des planètes du jeu, jamais les nôtres
  const ours = (n) => n && (n.nodeType === 1 ? n.closest && n.closest('.radar-plres') : n.parentElement && n.parentElement.closest('.radar-plres'));
  new MutationObserver((muts) => {
    if (!muts.some((m) => !ours(m.target) && [...m.addedNodes, ...m.removedNodes].some((n) => !(n.nodeType === 1 && n.classList && n.classList.contains('radar-plres')) && !ours(n))
      && (m.target.id === 'planetList' || (m.target.closest && m.target.closest('#planetList')) || [...m.addedNodes].some((n) => n.nodeType === 1 && (n.id === 'planetList' || (n.querySelector && n.querySelector('#planetList'))))))) return;
    clearTimeout(t); t = setTimeout(apply, 300);
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
