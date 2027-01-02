/*
 * Page Simulateur du site : le simulateur de combat de l'extension (même fichier), affiché dans la page.
 *  - #sim=… : simulation ouverte depuis l'extension (« Ouvrir sur le site »), avec &enregistrer=1 pour l'enregistrer sur ton compte ;
 *  - #partage=<compte>.<id> : simulation partagée par un joueur (alliance, Discord) ;
 *  - sans rien : simulateur vide. Les anciens liens (#a=…&d=…) gardent l'ancien simulateur.
 */
(function () {
  'use strict';
  const box = document.querySelector('[data-radar-sim]'), old = document.querySelector('[data-simulator]'), sw = document.querySelector('[data-sim-switch]');
  if (!box || !old) return;
  const h = new URLSearchParams(location.hash.slice(1));
  const legacy = ['a', 'd', 'r', 'ta', 'td'].some((k) => h.has(k));
  const show = (radar) => {
    box.hidden = !radar; old.hidden = radar;
    if (sw) sw.textContent = radar ? 'Ancien simulateur (rapports collés, vagues)' : 'Simulateur Radar';
  };
  if (sw) sw.addEventListener('click', (e) => { e.preventDefault(); show(box.hidden); if (!box.children.length) start({}); });
  const unb64 = (s) => JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/')))));
  function start(o) {
    const go = () => (window.RadarCombatSim ? window.RadarCombatSim.open({}, Object.assign({ inline: box, site: location.origin }, o)) : setTimeout(go, 50));
    go();
  }
  if (legacy) { show(false); return; }
  show(true);
  if (h.get('sim')) {
    let snap = null; try { snap = unb64(h.get('sim')); } catch (e) { /* lien abîmé */ }
    start({ snap, autoSave: h.get('enregistrer') === '1' });
    history.replaceState(null, '', location.pathname + location.search);
  } else if (h.get('partage')) {
    fetch('/api/v1/simulation?k=' + encodeURIComponent(h.get('partage')), { headers: { Accept: 'application/json' } })
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => { if (ok) start({ snap: d.data, sharedBy: d.by || 'un joueur', noAuto: false }); else { start({}); alert(d.error || 'Simulation introuvable.'); } })
      .catch(() => start({}));
  } else if (h.get('mienne')) {
    // Simulation enregistrée sur mon compte (page Mes simulations)
    fetch('/api/v1/me/sims', { credentials: 'same-origin', headers: { Accept: 'application/json' } })
      .then((r) => r.json()).then((d) => { const x = ((d && d.sims) || []).find((y) => y.id === h.get('mienne')); start(x ? { snap: x.data } : {}); })
      .catch(() => start({}));
  } else start({ noAuto: true });
})();
