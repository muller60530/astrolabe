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
  /** Image d'un vaisseau du jeu (élément technology-icon, ex. « recycler ») recopiée sur un élément libre */
  function shipImg(attr, size) {
    const t = document.createElement('technology-icon');
    t.setAttribute('regular', ''); t.setAttribute(attr, '');
    t.style.cssText = 'position:absolute;left:-9999px;top:0;width:' + size + 'px;height:' + size + 'px;--var-width:' + size + ';--var-height:' + size;
    document.body.appendChild(t);
    const cs = getComputedStyle(t);
    const out = cs.backgroundImage && cs.backgroundImage !== 'none' ? { img: cs.backgroundImage, size: cs.backgroundSize, pos: cs.backgroundPosition } : null;
    t.remove();
    return out;
  }
  /** Flotte qui décolle : quelques vaisseaux partent de l'élément en diagonale vers le haut, avec une traînée */
  function launch(from, attr, count) {
    if (!enabled || reduced() || !from || !from.getBoundingClientRect || !document.body.animate) return;
    const a = from.getBoundingClientRect();
    if (!a.width && !a.height) return;
    const img = shipImg(attr || 'recycler', 30);
    const n = Math.max(3, Math.min(7, count || 5));
    for (let i = 0; i < n; i++) {
      const sp = document.createElement('span');
      sp.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483600;pointer-events:none;width:30px;height:30px;border-radius:6px;will-change:transform,opacity;'
        + (img ? 'background-image:' + img.img + ';background-size:' + img.size + ';background-position:' + img.pos + ';background-repeat:no-repeat;' : 'background:linear-gradient(135deg,#8fd8ff,#2f6fb0);')
        + 'box-shadow:0 0 10px rgba(127,200,255,.6)';
      const trail = document.createElement('span');
      trail.style.cssText = 'position:absolute;right:100%;top:50%;width:46px;height:3px;margin-top:-1.5px;border-radius:2px;background:linear-gradient(90deg,transparent,rgba(127,200,255,.85));';
      sp.appendChild(trail);
      document.body.appendChild(sp);
      const sx = a.left + a.width / 2 - 15 + (i - n / 2) * 14, sy = a.top + a.height / 2 - 15 + (i % 2) * 10;
      const dx = 380 + Math.random() * 220, dy = -(260 + Math.random() * 160);
      const anim = sp.animate([
        { transform: 'translate(' + sx + 'px,' + sy + 'px) scale(.6) rotate(-35deg)', opacity: 0 },
        { transform: 'translate(' + (sx + 4) + 'px,' + (sy - 10) + 'px) scale(1) rotate(-35deg)', opacity: 1, offset: 0.18 },
        { transform: 'translate(' + (sx + dx * 0.18) + 'px,' + (sy + dy * 0.18) + 'px) scale(.98) rotate(-35deg)', opacity: 1, offset: 0.45 },
        { transform: 'translate(' + (sx + dx * 0.55) + 'px,' + (sy + dy * 0.55) + 'px) scale(.8) rotate(-35deg)', opacity: 0.9, offset: 0.75 },
        { transform: 'translate(' + (sx + dx) + 'px,' + (sy + dy) + 'px) scale(.35) rotate(-35deg)', opacity: 0 },
      ], { duration: 3200 + Math.random() * 800, delay: i * 260, easing: 'cubic-bezier(.35,0,.65,.6)' });
      anim.onfinish = () => sp.remove();
    }
  }
  window.RadarFx = { stars, launch };
})();
