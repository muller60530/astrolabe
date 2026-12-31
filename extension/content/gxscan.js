/*
 * Relevé de systèmes en arrière-plan (version complète), partagé par le bloc des planètes (galaxie) et la fiche joueur :
 * chaque système est relu auprès du jeu (même requête que l'affichage d'un système, une par système, espacées d'environ
 * une seconde). Pour chaque position occupée : activité de la planète et de la lune, lune présente ou non, joueur.
 * L'activité rejoint l'historique local (activityLog : « coords » pour la planète, « coordsL » pour la lune ;
 * m = minutes, 0 = « * » moins de 15 min, none = rien depuis plus d'1 h) ; le système part vers la carte en ligne
 * si l'envoi de la galaxie est activé (le service worker vérifie l'accord et l'option).
 */
(function () {
  'use strict';
  if (window.RadarGxScan) return;
  const api = globalThis.browser || chrome;
  const host = location.host;
  const ask = (msg) => new Promise((res) => { try { api.runtime.sendMessage(msg, (r) => { void api.runtime.lastError; res(r || { ok: false }); }); } catch (e) { res({ ok: false }); } });
  const gxFetch = (g, s) => new Promise((resolve) => {
    const id = 's' + Date.now() + Math.random();
    const onData = (ev) => { let d = {}; try { d = JSON.parse(ev.detail); } catch (x) { return; } if (d.id !== id) return; document.removeEventListener('radar:gx:data', onData); clearTimeout(tm); resolve(d); };
    const tm = setTimeout(() => { document.removeEventListener('radar:gx:data', onData); resolve({ ok: false, error: 'pas de réponse' }); }, 15000);
    document.addEventListener('radar:gx:data', onData);
    document.dispatchEvent(new CustomEvent('radar:gx:fetch', { detail: JSON.stringify({ id, g, s }) }));
  });
  /** Ajoute une entrée d'activité (sans doublon rapproché). */
  function push(log, key, entry) {
    const l = log[key] = log[key] || [];
    const last = l[l.length - 1];
    if (last && Date.now() - last.t < 2 * 60000) l[l.length - 1] = entry; else l.push(entry);
    if (l.length > 50) l.shift();
  }
  let busy = null;
  /**
   * systems : ["g:s", …] ; onSystem(key, byPos, result) appelé après chaque système ; isAlive() → false pour arrêter.
   * Renvoie { done, errors, sample }.
   */
  async function scan(systems, onSystem, isAlive) {
    // Un seul relevé à la fois : le précédent s'arrête au système en cours
    const me = {}; busy = me;
    const errors = []; let sample = '', done = 0;
    for (let i = 0; i < systems.length; i++) {
      if (busy !== me || (isAlive && !isAlive())) break;
      const [g, s] = systems[i].split(':').map(Number);
      const r = await gxFetch(g, s);
      if (busy !== me || (isAlive && !isAlive())) break;
      if (!r.ok) { errors.push(systems[i] + ' : ' + (r.error || 'erreur')); }
      else {
        if (r.sample) sample = r.sample;
        const byPos = new Map(r.positions.map((x) => [x.p, x]));
        // Historique local
        const st = await new Promise((res) => api.storage.local.get('activityLog', (x) => res(x || {})));
        const all = st.activityLog || {}, log = all[host] = all[host] || {};
        const now = Date.now();
        r.positions.filter((x) => x.planet).forEach((x) => {
          const c = g + ':' + s + ':' + x.p;
          if (x.act != null) push(log, c, x.act >= 0 ? { t: now, m: x.act } : { t: now, m: 60, none: true });
          if (x.moonId && x.moonAct != null) push(log, c + 'L', x.moonAct >= 0 ? { t: now, m: x.moonAct } : { t: now, m: 60, none: true });
        });
        await new Promise((res) => api.storage.local.set({ activityLog: all }, res));
        // Carte en ligne
        const positions = r.positions.filter((x) => x.planet).map((x) => ({ p: x.p, planetId: x.planetId, playerId: x.playerId, playerName: x.playerName, name: x.name, moonId: x.moonId, moonChecked: true }));
        const empty = []; for (let q = 1; q <= 15; q++) if (!positions.some((x) => x.p === q)) empty.push(q);
        if (r.positions.length) ask({ type: 'galaxySystem', payload: { host, g, s, positions, empty } });
        done++;
        try { onSystem && onSystem(systems[i], byPos, r, i); } catch (e) { /* affichage */ }
      }
      if (i < systems.length - 1) await new Promise((res) => setTimeout(res, 700 + Math.random() * 600));
    }
    if (busy === me) busy = null;
    return { done, errors, sample };
  }
  window.RadarGxScan = scan;
})();
