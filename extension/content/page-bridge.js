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

/*
 * Page d'envoi de flotte : les réglages préparés dans le panneau Radar (étape 1) sont appliqués par les fonctions du jeu
 * elles-mêmes, au bon moment — c'est-à-dire une fois que le jeu a vérifié la cible et sait quelles missions sont possibles
 * (sinon il ignore la mission choisie). Mission : selectMission ; vitesse : la barre du jeu ; ressources : updateMetal…
 * Rien n'est envoyé : le joueur clique sur « Envoyer la flotte ». À l'envoi, on note la mission utilisée pour la proposer
 * la fois suivante.
 */
(function () {
  'use strict';
  if (window.__radarFleetBridge || !/[?&]component=fleetdispatch/i.test(location.search)) return;
  const FD = window.FleetDispatcher;
  if (typeof FD !== 'function') return;
  window.__radarFleetBridge = true;
  let plan = null, ajaxSeen = false;
  const fd = () => window.fleetDispatcher;
  const tell = (name, o) => document.dispatchEvent(new CustomEvent(name, { detail: JSON.stringify(o) }));

  function apply() {
    const d = fd();
    if (!d || !plan || plan.done || d.currentPage !== 'fleet2') return;
    // Mission : seulement quand la vérification de cible est revenue (le jeu connaît alors les missions possibles)
    if (plan.mission) {
      if (!ajaxSeen) return;
      if (d.isMissionAvailable(plan.mission)) { if (d.mission !== plan.mission) d.selectMission(plan.mission); }
      else tell('radar:fd:note', { mission: plan.mission, ok: false });
    }
    // Vitesse : la barre du jeu (elle met aussi à jour l'état du jeu)
    const bar = window.jQuery && window.jQuery('#speedPercentage').data('percentageBarInstance');
    if (plan.speed && bar && +d.speedPercent !== plan.speed / 10) bar.setValue(plan.speed / 10);
    // Ressources : comme si le joueur les tapait (le jeu borne au fret et garde la consommation)
    if (plan.res && d.isCargoAllowed && d.isCargoAllowed()) {
      [['metal', 'updateMetal'], ['crystal', 'updateCrystal'], ['deuterium', 'updateDeuterium']].forEach(([k, fn]) => {
        const n = Math.max(0, Math.floor(+plan.res[k] || 0)), el = document.getElementById(k);
        if (n && el && typeof d[fn] === 'function') { el.value = String(n); d[fn](); }
      });
      d.refresh();
    }
    plan.done = true;
    tell('radar:fd:applied', { mission: d.mission, speed: d.speedPercent });
  }
  const wrap = (name, after) => {
    const orig = FD.prototype[name];
    if (typeof orig !== 'function') return;
    FD.prototype[name] = function () { const r = orig.apply(this, arguments); try { after.call(this, arguments); } catch (e) { /* jeu prioritaire */ } return r; };
  };
  wrap('refreshDataAfterAjax', function () { ajaxSeen = true; setTimeout(apply, 0); });
  wrap('switchToPage', function (args) { if (args[0] === 'fleet2' && plan) { plan.done = false; setTimeout(apply, 0); } });
  // À l'envoi par le joueur : la mission utilisée, pour la proposer la prochaine fois vers ce genre de cible
  const sub = FD.prototype.submitFleet2;
  FD.prototype.submitFleet2 = function () {
    try { tell('radar:fd:sent', { mission: this.mission, target: this.targetPlanet, inhabited: this.targetInhabited, playerId: this.targetPlayerId }); } catch (e) { /* */ }
    return sub.apply(this, arguments);
  };
  document.addEventListener('radar:fd:plan', (e) => {
    let p = null; try { p = JSON.parse(e.detail); } catch (x) { return; }
    plan = p ? Object.assign(p, { done: false }) : null;
    setTimeout(apply, 0);
  });
  tell('radar:fd:ready', {});
})();
