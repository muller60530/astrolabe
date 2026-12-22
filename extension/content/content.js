/*
 * Script de page : lit la page affichée, n'envoie rien au serveur du jeu et ne clique sur rien.
 * Il transmet le contexte au panneau et ajoute un bandeau « Radar Galactique » sous les rapports d'espionnage.
 */
(function () {
  'use strict';
  const P = window.RadarParse;
  if (!P || window.__radarCompanion) return;
  window.__radarCompanion = true;

  const send = (type, payload, done) => {
    try { chrome.runtime.sendMessage({ type, payload }, (res) => { void chrome.runtime.lastError; if (done) done(res || { ok: false }); }); }
    catch (e) { /* extension rechargée */ }
  };
  const ctx = P.context();
  send('context', ctx);

  function decorate() {
    const reports = P.spyReportsInPage();
    reports.forEach((r) => {
      if (r.el.querySelector('.radar-bar')) return;
      const bar = document.createElement('div');
      bar.className = 'radar-bar';
      const label = document.createElement('span');
      label.className = 'radar-label';
      const pct = r.lootPct || 50;
      const loot = RadarCalc.plunder({ metal: r.metal, crystal: r.crystal, deuterium: r.deuterium }, Infinity, pct / 100).available;
      label.textContent = 'Radar · butin ' + pct + ' % : ' + loot.toLocaleString('fr-FR') + ' · ' + RadarCalc.transportersNeeded(loot, 203, 0) + ' GT · ' + RadarCalc.transportersNeeded(loot, 202, 0) + ' PT'
        + (r.fleet === 0 && r.defense === 0 ? ' · sans flotte ni défense' : '');
      bar.appendChild(label);
      const btn = (text, action) => {
        const b = document.createElement('button');
        b.type = 'button'; b.textContent = text; b.className = 'radar-btn';
        b.addEventListener('click', (ev) => {
          ev.preventDefault(); ev.stopPropagation();
          send(action, Object.assign({}, r, { el: undefined }), (res) => {
            b.textContent = res.ok ? '✓ ' + text : text;
            b.title = res.ok ? '' : (res.error || '');
            if (!res.ok && res.error) { b.classList.add('radar-err'); label.textContent = res.error; }
          });
        });
        return b;
      };
      bar.appendChild(btn('⚔ Simuler', 'simulate'));
      bar.appendChild(btn('Ajouter aux cibles', 'addTarget'));
      r.el.appendChild(bar);
    });
    if (reports.length) send('reports', reports.map((r) => Object.assign({}, r, { el: undefined })));
    const exps = P.expeditionsInPage();
    if (exps.length) send('journal', exps);
  }

  // Le jeu charge les messages dynamiquement : on observe la page, avec un délai pour regrouper les changements.
  let timer = null;
  const obs = new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(decorate, 400); });
  obs.observe(document.body, { childList: true, subtree: true });
  decorate();
})();
