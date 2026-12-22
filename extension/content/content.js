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

  // Raid prérempli : lien vers la page d'envoi de flotte du jeu, avec la cible, la mission « Attaquer »
  // et les transporteurs. Le jeu remplit lui-même son formulaire ; c'est le joueur qui choisit la vitesse et clique sur « Envoyer ».
  const RAID = { ship: 203, margin: 10, hyper: 0 };
  chrome.storage.local.get('raidSettings', (s) => { Object.assign(RAID, (s && s.raidSettings) || {}); });
  chrome.storage.onChanged.addListener((ch) => { if (ch.raidSettings) Object.assign(RAID, ch.raidSettings.newValue || {}); });
  window.RadarRaid = {
    settings: RAID,
    count(r) {
      const loot = RadarCalc.plunder({ metal: r.metal || 0, crystal: r.crystal || 0, deuterium: r.deuterium || 0 }, Infinity, (r.lootPct || 50) / 100).available;
      return Math.max(1, RadarCalc.transportersNeeded(Math.ceil(loot * (1 + (+RAID.margin || 0) / 100)), +RAID.ship || 203, +RAID.hyper || 0));
    },
    url(r) {
      const c = RadarCalc.parseCoords(r.coords || '');
      if (!c) return null;
      const q = new URLSearchParams({ page: 'ingame', component: 'fleetdispatch', galaxy: c[0], system: c[1], position: c[2], type: r.moon ? 3 : 1, mission: 1 });
      q.set('am' + (+RAID.ship || 203), this.count(r));
      return location.origin + '/game/index.php?' + q.toString();
    },
    label(r) { return '🚀 Attaquer · ' + this.count(r).toLocaleString('fr-FR') + ' ' + ({ 202: 'PT', 203: 'GT', 219: 'ÉCL' }[+RAID.ship] || 'GT'); }
  };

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
        + (r.fleet === 0 && r.defense === 0 ? ' · sans flotte ni défense' : '')
        + (r.fleet == null || r.defense == null ? ' · flotte ou défense non vue' : (r.fleetValue || r.defValue ? ' · flotte ' + (r.fleetValue || 0).toLocaleString('fr-FR') + ' / déf. ' + (r.defValue || 0).toLocaleString('fr-FR') : ''));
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
      const go = document.createElement('a');
      go.className = 'radar-btn radar-attack';
      go.href = window.RadarRaid.url(r) || '#';
      go.textContent = window.RadarRaid.label(r);
      go.title = 'Ouvre la page d\'envoi de flotte du jeu, préremplie. Tu choisis la vitesse et tu cliques sur « Envoyer ».';
      go.addEventListener('mousedown', () => { go.href = window.RadarRaid.url(r) || '#'; send('markAttacked', { msgId: r.msgId, coords: r.coords, at: r.at }); });
      bar.appendChild(go);
      bar.appendChild(btn('⚔ Simuler', 'simulate'));
      bar.appendChild(btn('Ajouter aux cibles', 'addTarget'));
      // Sous l'en-tête du message (liste ou « Plus de détails »), comme les autres modules ; sinon à la fin.
      const head = r.el.querySelector('.msgHead, .detail_msg_head, .msg_head');
      if (head && head.parentElement) head.after(bar); else r.el.appendChild(bar);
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
