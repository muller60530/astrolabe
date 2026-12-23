/*
 * Garde-fou : quand l'extension est mise à jour ou rechargée, Chrome laisse tourner les anciens scripts
 * dans les onglets déjà ouverts, mais chaque appel à l'extension lève « Extension context invalidated ».
 * Ici, dans le monde isolé de l'extension seulement : les minuteries et observateurs s'arrêtent d'eux-mêmes
 * dès que l'extension n'est plus joignable, et cette erreur précise n'encombre plus la console.
 * Recharger l'onglet (F5) relance la nouvelle version.
 */
(function () {
  'use strict';
  const ext = globalThis.browser || globalThis.chrome;
  const alive = () => { try { return !!(ext && ext.runtime && ext.runtime.id); } catch (e) { return false; } };
  globalThis.RadarAlive = alive;
  const DEAD = /extension context invalidated|context invalidated/i;

  const st = globalThis.setTimeout.bind(globalThis), si = globalThis.setInterval.bind(globalThis), ci = globalThis.clearInterval.bind(globalThis);
  globalThis.setTimeout = function (fn, ...rest) {
    if (typeof fn !== 'function') return st(fn, ...rest);
    return st(function (...a) { if (alive()) return fn.apply(this, a); }, ...rest);
  };
  globalThis.setInterval = function (fn, ...rest) {
    if (typeof fn !== 'function') return si(fn, ...rest);
    const id = si(function (...a) { if (!alive()) { ci(id); return; } return fn.apply(this, a); }, ...rest);
    return id;
  };
  const MO = globalThis.MutationObserver;
  if (MO) {
    globalThis.MutationObserver = class extends MO {
      constructor(cb) { super(function (list, obs) { if (!alive()) { obs.disconnect(); return; } return cb.call(this, list, obs); }); }
    };
  }
  addEventListener('error', (e) => { if (DEAD.test(String(e.message || (e.error && e.error.message) || ''))) e.preventDefault(); });
  addEventListener('unhandledrejection', (e) => { const r = e.reason; if (DEAD.test(String((r && r.message) || r || ''))) e.preventDefault(); });
})();
