/*
 * Petites animations de Radar dans le jeu : étoiles qui filent d'un élément vers l'entrée Radar du menu (ou la pastille),
 * par exemple quand un rapport vient d'être compté dans le suivi du compte. Purement visuel ; coupé si le système
 * demande moins d'animations (prefers-reduced-motion) ou dans les réglages (« fx »).
 */
(function () {
  'use strict';
  if (window.RadarFx) return;
  const api = globalThis.browser || chrome;
  let enabled = true;
  try { api.storage.local.get('inPageUI', (s) => { enabled = !(s && s.inPageUI && s.inPageUI.fx === false); }); } catch (e) { /* hors extension */ }
  const reduced = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function target() {
    const nav = document.querySelector('#radar-nav .radar-nav-ic');
    if (nav && nav.offsetParent !== null) return nav.getBoundingClientRect();
    return { left: innerWidth - 70, top: innerHeight - 40, width: 40, height: 20 };
  }
  function pulse() {
    const nav = document.querySelector('#radar-nav .radar-nav-ic');
    if (nav && nav.animate) nav.animate([{ transform: 'scale(1)', boxShadow: '0 0 6px rgba(245,181,68,.35)' }, { transform: 'scale(1.35)', boxShadow: '0 0 22px rgba(255,213,138,.95)' }, { transform: 'scale(1)', boxShadow: '0 0 6px rgba(245,181,68,.35)' }], { duration: 520, easing: 'ease-out' });
  }
  /** Étoiles de from (élément) vers l'entrée Radar */
  function stars(from, count) {
    if (!enabled || reduced() || !from || !from.getBoundingClientRect || !document.body.animate) return;
    const a = from.getBoundingClientRect(), b = target();
    if (!a.width && !a.height) return;
    const sx = a.left + a.width / 2, sy = a.top + a.height / 2, tx = b.left + b.width / 2, ty = b.top + b.height / 2;
    const n = count || 14;
    let landed = 0;
    for (let i = 0; i < n; i++) {
      const st = document.createElement('span');
      st.textContent = i % 3 ? '✦' : '★';
      st.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483600;pointer-events:none;font:' + (10 + Math.random() * 10) + 'px/1 Arial;color:' + (i % 4 ? '#ffd58a' : '#fff6d8') + ';text-shadow:0 0 6px #f5b544,0 0 12px rgba(245,181,68,.8);will-change:transform,opacity';
      document.body.appendChild(st);
      const mx = sx + (tx - sx) * (0.35 + Math.random() * 0.3) + (Math.random() - 0.5) * 260, my = Math.min(sy, ty) - 60 - Math.random() * 160;
      const ox = (Math.random() - 0.5) * 40, oy = (Math.random() - 0.5) * 30;
      const anim = st.animate([
        { transform: 'translate(' + (sx + ox) + 'px,' + (sy + oy) + 'px) scale(.3) rotate(0deg)', opacity: 0 },
        { transform: 'translate(' + (sx + ox * 2) + 'px,' + (sy + oy * 2) + 'px) scale(1.1) rotate(90deg)', opacity: 1, offset: 0.12 },
        { transform: 'translate(' + mx + 'px,' + my + 'px) scale(1) rotate(220deg)', opacity: 1, offset: 0.55 },
        { transform: 'translate(' + tx + 'px,' + ty + 'px) scale(.35) rotate(360deg)', opacity: 0.2 },
      ], { duration: 900 + Math.random() * 500, delay: i * 35, easing: 'cubic-bezier(.45,.05,.35,1)' });
      anim.onfinish = () => { st.remove(); if (++landed === 1) setTimeout(pulse, 0); };
    }
  }
  window.RadarFx = { stars };
})();
