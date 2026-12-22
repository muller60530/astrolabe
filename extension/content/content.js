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

  // Intégrations coupables dans les réglages (tiroir Radar → Général)
  const VIEW = { spybar: true, combat: true };
  chrome.storage.local.get('inPageUI', (s) => { const u = (s && s.inPageUI) || {}; VIEW.spybar = u.spybar !== false; VIEW.combat = u.combat !== false; decorate(); });
  chrome.storage.onChanged.addListener((ch) => { if (ch.inPageUI) { const u = ch.inPageUI.newValue || {}; VIEW.spybar = u.spybar !== false; VIEW.combat = u.combat !== false;
    if (!VIEW.spybar) document.querySelectorAll('.radar-bar:not(.radar-combat)').forEach((b) => b.remove());
    if (!VIEW.combat) document.querySelectorAll('.radar-bar.radar-combat').forEach((b) => b.remove());
    decorate(); } });

  function decorate() {
    const reports = P.spyReportsInPage();
    reports.forEach((r) => {
      if (!VIEW.spybar || r.el.querySelector('.radar-bar')) return;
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
    combats();
    const exps = P.expeditionsInPage();
    if (exps.length) send('journal', exps);
  }


  // ------------------------------------------------------------ Rapports de combat : verdict lisible et « Convertir »
  // Le bloc caché du rapport (data-raw-fleets / data-raw-result) donne camps, vaisseaux engagés, vainqueur, butin, débris, valeur des pertes.
  const meta = (n) => { const el = document.querySelector('meta[name="' + n + '"]'); return el ? el.getAttribute('content') : ''; };
  const jsonAttr = (el, a) => { try { return JSON.parse(el.getAttribute(a) || 'null'); } catch (e) { return null; } };
  const fmt = (n) => n >= 1e6 ? (n / 1e6).toFixed(n >= 1e8 ? 0 : 1).replace('.', ',') + ' M' : Math.round(n).toLocaleString('fr-FR');
  const b64url = (str) => btoa(unescape(encodeURIComponent(str))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  function combats() {
    if (!VIEW.combat) return;
    const me = { id: meta('ogame-player-id'), name: meta('ogame-player-name') };
    document.querySelectorAll('.rawMessageData[data-raw-messagetype="25"]').forEach((raw) => {
      const msg = raw.closest('.msg, [data-msg-id]') || raw.parentElement;
      if (!msg || msg.querySelector('.radar-bar.radar-combat')) return;
      const fleets = jsonAttr(raw, 'data-raw-fleets'), res = jsonAttr(raw, 'data-raw-result');
      if (!Array.isArray(fleets) || !fleets.length || !res) return;
      const coords = raw.getAttribute('data-raw-coords') || '';
      const isMe = (f) => f && f.player && (me.id ? String(f.player.id) === String(me.id) : me.name && f.player.name === me.name);
      const mine = (fleets.find(isMe) || {}).side || null;
      const names = (side) => [...new Set(fleets.filter((f) => f.side === side).map((f) => (f.player && f.player.name) || '').filter(Boolean))].join(', ') || '?';
      const lost = (side) => +(((res.totalValueOfUnitsLost || []).find((x) => x && x.side === side)) || {}).value || 0;
      const win = res.winner === 'attacker' || res.winner === 'defender' ? res.winner : null;
      const sum = (list, k) => (Array.isArray(list) ? list : []).reduce((t, x) => t + (+(x && x[k]) || 0), 0);
      const loot = res.loot ? sum(res.loot.resources, 'amount') : 0, debris = res.debris ? sum(res.debris.resources, 'total') : 0;
      let title, cls;
      if (mine) {
        const other = mine === 'attacker' ? 'defender' : 'attacker';
        title = win === mine ? 'Victoire' : win === other ? 'Défaite' : 'Match nul';
        cls = win === mine ? 'win' : win === other ? 'loss' : 'draw';
        title += ' contre ' + names(other) + ' · tes pertes ' + (lost(mine) ? fmt(lost(mine)) : 'aucune') + ' · les siennes ' + (lost(other) ? fmt(lost(other)) : 'aucune');
      } else {
        title = (win ? 'Victoire des ' + (win === 'attacker' ? 'attaquants' : 'défenseurs') : 'Match nul') + ' · ' + names('attacker') + ' contre ' + names('defender');
        cls = 'draw';
      }
      const extra = [loot && win === 'attacker' ? 'butin ' + fmt(loot) : '', debris ? 'débris ' + fmt(debris) + ' (' + Math.ceil(debris / 20000).toLocaleString('fr-FR') + ' recycleurs)' : '',
        res.moonCreation && +res.moonCreation.chance ? 'lune ' + res.moonCreation.chance + ' %' : ''].filter(Boolean).join(' · ');
      const bar = document.createElement('div');
      bar.className = 'radar-bar radar-combat radar-' + cls;
      const label = document.createElement('span');
      label.className = 'radar-label';
      label.textContent = 'Radar · ' + title + (extra ? ' · ' + extra : '');
      bar.appendChild(label);
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'radar-btn'; b.textContent = '📋 Convertir';
      b.title = 'Ouvre le convertisseur de Radar Galactique avec ce combat (image, Discord, forum). Les données passent dans l\'adresse de la page, rien n\'est enregistré tant que tu ne cliques pas sur « Enregistrer ».';
      b.addEventListener('click', (ev) => {
        ev.preventDefault(); ev.stopPropagation();
        const d = { fleets, result: res, coords, key: raw.getAttribute('data-raw-hashcode') || null,
          date: (msg.querySelector('.msgDate, .msg_date, .fright.txt_link') || {}).textContent || null };
        send('convertCombat', { hash: b64url(JSON.stringify(d)) });
      });
      bar.appendChild(b);
      if (debris && coords) {
        const c = coords.split(':');
        const rec = document.createElement('a');
        rec.className = 'radar-btn';
        rec.textContent = '♻ Recycler';
        rec.title = 'Page d\'envoi de flotte du jeu, mission Exploiter le champ de débris, recycleurs préremplis. Tu cliques sur « Envoyer ».';
        rec.href = location.origin + '/game/index.php?' + new URLSearchParams({ page: 'ingame', component: 'fleetdispatch', galaxy: c[0], system: c[1], position: c[2], type: 2, mission: 8, am209: Math.ceil(debris / 20000) }).toString();
        bar.appendChild(rec);
      }
      const head = msg.querySelector('.msgHead, .detail_msg_head, .msg_head');
      if (head && head.parentElement) head.after(bar); else msg.appendChild(bar);
    });
  }

  // Le jeu charge les messages dynamiquement : on observe la page, avec un délai pour regrouper les changements.
  let timer = null;
  const obs = new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(decorate, 400); });
  obs.observe(document.body, { childList: true, subtree: true });
  decorate();
})();
