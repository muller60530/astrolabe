/*
 * Script de page : lit la page affichée, n'envoie rien au serveur du jeu et ne clique sur rien.
 * Il transmet le contexte au panneau et ajoute un bandeau « Radar Galactique » sous les rapports d'espionnage.
 */
(function () {
  'use strict';
  const P = window.RadarParse;
  if (!P || window.__radarCompanion) return;
  window.__radarCompanion = true;
  const api = globalThis.browser || chrome;
  // Navigateurs qui ignorent « world: MAIN » (Orion, WebKit) : le pont de page est chargé par une balise <script>
  setTimeout(() => {
    try {
      if (document.documentElement.hasAttribute('data-radar-bridge') || !api.runtime || !api.runtime.getURL) return;
      const s = document.createElement('script');
      s.src = api.runtime.getURL('content/page-bridge.js');
      s.onload = () => s.remove();
      (document.head || document.documentElement).appendChild(s);
    } catch (e) { /* page du jeu sans <head> */ }
  }, 1500);

  const send = (type, payload, done) => {
    try { chrome.runtime.sendMessage({ type, payload }, (res) => { void chrome.runtime.lastError; if (done) done(res || { ok: false }); }); }
    catch (e) { /* extension rechargée */ }
  };
  const ctx = P.context();
  send('context', ctx);

  // Raid prérempli : lien vers la page d'envoi de flotte du jeu, avec la cible, la mission « Attaquer »
  // et les transporteurs. Le jeu remplit lui-même son formulaire ; c'est le joueur qui choisit la vitesse et clique sur « Envoyer ».
  const RAID = { ship: 203, margin: 10, hyper: 0, probes: 0, debrisMin: 100000 };
  chrome.storage.local.get('raidSettings', (s) => { Object.assign(RAID, (s && s.raidSettings) || {}); if (window.__radarRedo) window.__radarRedo(); });
  chrome.storage.onChanged.addListener((ch) => { if (ch.raidSettings) { Object.assign(RAID, ch.raidSettings.newValue || {}); if (window.__radarRedo) window.__radarRedo(); } });
  window.RadarRaid = {
    settings: RAID,
    // Vague n : après chaque raid gagné, il reste (1 − pillage) des ressources sur place (production ignorée)
    left(r, n) { const k = Math.pow(1 - (r.lootPct || 50) / 100, Math.max(0, (n || 1) - 1)); return { metal: (r.metal || 0) * k, crystal: (r.crystal || 0) * k, deuterium: (r.deuterium || 0) * k }; },
    loot(r, n) { return RadarCalc.plunder(this.left(r, n), Infinity, (r.lootPct || 50) / 100).available; },
    count(r, n) {
      const loot = this.loot(r, n);
      return Math.max(1, RadarCalc.transportersNeeded(Math.ceil(loot * (1 + (+RAID.margin || 0) / 100)), +RAID.ship || 203, +RAID.hyper || 0));
    },
    url(r, n) {
      const c = RadarCalc.parseCoords(r.coords || '');
      if (!c) return null;
      const q = new URLSearchParams({ page: 'ingame', component: 'fleetdispatch', galaxy: c[0], system: c[1], position: c[2], type: r.moon ? 3 : 1, mission: 1 });
      q.set('am' + (+RAID.ship || 203), this.count(r, n));
      return location.origin + '/game/index.php?' + q.toString();
    },
    short() { return { 202: 'PT', 203: 'GT', 219: 'ÉCL' }[+RAID.ship] || 'GT'; },
    label(r, n) { return (n > 1 ? n + 'e vague · ' : '🚀 Attaquer · ') + this.count(r, n).toLocaleString('fr-FR') + ' ' + this.short(); }
  };

  // Intégrations coupables dans les réglages (tiroir Radar → Général)
  const VIEW = { spybar: true, combat: true };
  const pageCombats = new Map();   // combats de la page, pour la barre de totaux
  let U = {};
  const opt = (k) => U[k] !== false;
  let ACC = {};
  // Le compte arrive après le premier passage : on refait alors les bandeaux de combat (fret des faucheurs et recycleurs)
  const redoCombats = window.__radarRedo = () => { document.querySelectorAll('.radar-bar.radar-combat').forEach((b) => b.remove()); if (typeof decorate === 'function') decorate(); };
  let CARGO = {};   // fret réel par vaisseau, lu sur la page d'envoi de flotte (tous bonus compris)
  let RECCAP = {};  // fret d'un recycleur déduit des champs de débris de la galaxie (nombre de recycleurs donné par le jeu)
  // Recycleurs en route : { "g:s:p": { at: arrivée (ms), n: recycleurs, src } }, relevés dans la liste des événements,
  // la page Mouvements de flotte, ou estimés au clic sur « Recycler » (durée selon tes propulsions et la vitesse de l'univers)
  let HARV = {};
  const harvestOf = (c) => { const h = HARV[c]; return h && h.at > Date.now() - 60e3 ? h : null; };
  const inTime = (ms) => { const m = Math.max(0, Math.round((ms - Date.now()) / 60000)); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0'); };
  const clock = (ms) => { const d = new Date(ms); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  setInterval(() => { if (document.querySelector('.radar-chip.radar-harvest')) redoCombats(); }, 60e3);
  function noteHarvest(c, n) {
    const meta2 = (k) => (document.querySelector('meta[name="' + k + '"]') || {}).content;
    const from = RadarCalc.parseCoords(meta2('ogame-planet-coordinates')), to = RadarCalc.parseCoords(c);
    if (!from || !to) return;
    const t = ACC.techV === 2 ? (ACC.tech || {}) : {};
    const dist = RadarCalc.distance(from, to, { donutGalaxy: meta2('ogame-donut-galaxy') !== '0', donutSystem: meta2('ogame-donut-system') !== '0' });
    const dur = RadarCalc.duration(dist, RadarCalc.shipSpeed(209, t), 100, +meta2('ogame-universe-speed-fleet-peaceful') || 1);
    chrome.storage.local.get('harvestRoute', (o) => { const all = (o && o.harvestRoute) || {}; const mine = all[location.host] || {}; const prev = mine[c] && mine[c].at > Date.now() ? mine[c] : null; mine[c] = { at: prev ? Math.min(prev.at, Date.now() + dur * 1000) : Date.now() + dur * 1000, n: (prev ? prev.n || 0 : 0) + n, src: prev ? prev.src : 'estimate' }; all[location.host] = mine; chrome.storage.local.set({ harvestRoute: all }); });
  }
  let DSEEN = {};   // champs de débris vus en galaxie : { "g:s:p": { t: total, r: recycleurs selon le jeu, at } }
  chrome.storage.local.get(['myAccount', 'shipCargo', 'recyclerCap', 'debrisSeen', 'harvestRoute'], (s) => { HARV = ((s && s.harvestRoute) || {})[location.host] || {}; ACC = ((s && s.myAccount) || {})[location.host] || {}; CARGO = ((s && s.shipCargo) || {})[location.host] || {}; RECCAP = ((s && s.recyclerCap) || {})[location.host] || {}; DSEEN = ((s && s.debrisSeen) || {})[location.host] || {}; RadarCalc.setRealCargo(CARGO); redoCombats(); });
  chrome.storage.onChanged.addListener((ch) => {
    if (ch.myAccount) ACC = (ch.myAccount.newValue || {})[location.host] || {};
    if (ch.shipCargo) { CARGO = (ch.shipCargo.newValue || {})[location.host] || {}; RadarCalc.setRealCargo(CARGO); }
    if (ch.recyclerCap) RECCAP = (ch.recyclerCap.newValue || {})[location.host] || {};
    if (ch.debrisSeen) DSEEN = (ch.debrisSeen.newValue || {})[location.host] || {};
    if (ch.harvestRoute) HARV = (ch.harvestRoute.newValue || {})[location.host] || {};
    if (ch.myAccount || ch.shipCargo || ch.recyclerCap || ch.debrisSeen || ch.harvestRoute) redoCombats();
  });
  const accCargo = () => {
    const t = ACC.techV === 2 ? (ACC.tech || {}) : {}, lf = ACC.lfShips || {};
    return { hyperTech: t.hyperTech || 0, cargoRec: (lf[209] && lf[209].cargo) || 0, cargoReap: (lf[218] && lf[218].cargo) || 0 };
  };
  chrome.storage.local.get('inPageUI', (s) => { const u = U = (s && s.inPageUI) || {}; VIEW.spybar = u.spybar !== false; VIEW.combat = u.combat !== false; decorate(); });
  chrome.storage.onChanged.addListener((ch) => { if (ch.inPageUI) { const u = U = ch.inPageUI.newValue || {}; document.querySelectorAll('.radar-bar').forEach((b) => b.remove()); VIEW.spybar = u.spybar !== false; VIEW.combat = u.combat !== false;
    if (!VIEW.spybar) document.querySelectorAll('.radar-bar:not(.radar-combat)').forEach((b) => b.remove());
    if (!VIEW.combat) document.querySelectorAll('.radar-bar.radar-combat').forEach((b) => b.remove());
    decorate(); } });

  // Pastilles du bandeau : texte court, détail dans l'infobulle (seul <b> est gardé)
  function chip(html, cls, title) {
    const c = document.createElement('span');
    c.className = 'radar-chip' + (cls ? ' ' + cls : '');
    String(html).split(/(<b>.*?<\/b>)/).forEach((part) => {
      const m = /^<b>(.*)<\/b>$/.exec(part);
      if (m) c.appendChild(document.createElement('b')).textContent = m[1]; else if (part) c.appendChild(document.createTextNode(part));
    });
    if (title) c.title = title;
    return c;
  }
  function tag() { const t = document.createElement('span'); t.className = 'radar-tag'; t.textContent = 'R'; t.title = 'Radar Galactique · au survol du rapport : A = attaquer, S = simuler'; return t; }
  const fmt = (n) => { n = Math.round(n || 0); return n >= 1e9 ? (n / 1e9).toFixed(n >= 1e10 ? 0 : 1).replace('.', ',') + ' G' : n >= 1e6 ? (n / 1e6).toFixed(n >= 1e8 ? 0 : 1).replace('.', ',') + ' M' : n >= 1e4 ? Math.round(n / 1e3) + ' k' : n.toLocaleString('fr-FR'); };

  let hovered = null;
  document.addEventListener('keydown', (e) => {
    if (!opt('keys.spy') || !hovered || !hovered.isConnected || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.composedPath ? e.composedPath()[0] : e.target; if (t && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName))) return;
    const k = e.key.toLowerCase();
    if (k === 'a') { e.preventDefault(); hovered.__radar.go.dispatchEvent(new MouseEvent('mousedown')); location.href = hovered.__radar.go.href; }
    else if (k === 's') { e.preventDefault(); hovered.__radar.sim.click(); }
  });

  function decorate() {
    const reports = P.spyReportsInPage();
    reports.forEach((r) => {
      if (!VIEW.spybar || r.el.querySelector('.radar-bar')) return;
      const bar = document.createElement('div');
      bar.className = 'radar-bar';
      const pct = r.lootPct || 50;
      const loot = RadarCalc.plunder({ metal: r.metal, crystal: r.crystal, deuterium: r.deuterium }, Infinity, pct / 100).available;
      const nude = r.fleet === 0 && r.defense === 0;
      const hidden = r.fleet == null || r.defense == null;
      bar.append(tag(),
        chip('<b>' + fmt(loot) + '</b> à piller', '', 'Butin à ' + pct + ' % : ' + loot.toLocaleString('fr-FR')),
        opt('spybar.cargo') ? chip(RadarCalc.transportersNeeded(loot, 203, 0).toLocaleString('fr-FR') + ' GT · ' + RadarCalc.transportersNeeded(loot, 202, 0).toLocaleString('fr-FR') + ' PT', '', 'Transporteurs nécessaires, sans bonus de fret') : '',
        !opt('spybar.fd') ? '' : nude ? chip('à nu', 'good', 'Ni flotte ni défense') : hidden ? chip('flotte ou défense non vue', 'amber', 'Pas assez de sondes pour tout voir') : chip('flotte ' + fmt(r.fleetValue || 0) + ' · déf. ' + fmt(r.defValue || 0), 'bad', 'Valeur de la flotte et de la défense'));
      const label = document.createElement('span');
      label.className = 'radar-label';
      bar.appendChild(label);
      const sp = document.createElement('span'); sp.className = 'radar-spacer'; bar.appendChild(sp);
      const btn = (text, action) => {
        const b = document.createElement('button');
        b.type = 'button'; b.textContent = text; b.className = 'radar-btn';
        b.addEventListener('click', (ev) => {
          ev.preventDefault(); ev.stopPropagation();
          if (action === 'simulate' && window.RadarCombatSim) { window.RadarCombatSim.simulate(r); return; }
          send(action, Object.assign({}, r, { el: undefined }), (res) => {
            b.textContent = res.ok ? '✓' : text;
            b.classList.toggle('done', !!res.ok);
            b.title = res.ok ? 'Fait' : (res.error || '');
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
      if (opt('spybar.attack')) bar.appendChild(go);
      // 2e vague : ce qu'il restera après le premier raid gagné, avec les transporteurs qu'il faut
      const w2loot = window.RadarRaid.loot(r, 2);
      if (opt('spybar.attack') && opt('spybar.wave2') && w2loot >= (+RAID.wave2Min || 0) && w2loot > 0) {
        const w2 = document.createElement('a');
        w2.className = 'radar-btn radar-wave2';
        w2.dataset.loot = Math.round(w2loot);
        w2.href = window.RadarRaid.url(r, 2) || '#';
        w2.textContent = window.RadarRaid.label(r, 2);
        w2.title = 'Deuxième raid sur la même cible : il restera environ ' + fmt(w2loot) + ' à piller après le premier (production pendant le vol non comptée). Envoie-le après la première vague, il arrive juste derrière.';
        w2.addEventListener('mousedown', () => { w2.href = window.RadarRaid.url(r, 2) || '#'; });
        bar.appendChild(w2);
      }
      const sim = btn('⚔ Simuler', 'simulate'); sim.title = 'Simulateur prérempli avec ton compte'; if (opt('spybar.sim')) bar.appendChild(sim);
      const add = btn('＋', 'addTarget'); add.title = 'Ajouter aux cibles de l\'alliance'; if (opt('spybar.target')) bar.appendChild(add);
      // Sous l'en-tête du message (liste ou « Plus de détails »), comme les autres modules ; sinon à la fin.
      // Raccourcis au survol du rapport : A = attaquer (page d'envoi préremplie), S = simuler
      bar.__radar = { go, sim };
      r.el.addEventListener('mouseenter', () => { hovered = bar; });
      r.el.addEventListener('mouseleave', () => { if (hovered === bar) hovered = null; });
      const head = r.el.querySelector('.msgHead, .detail_msg_head, .msg_head');
      if (head && head.parentElement) head.after(bar); else r.el.appendChild(bar);
    });
    if (reports.length) send('reports', reports.map((r) => Object.assign({}, r, { el: undefined })));
    combats();
    // Journal du compte : expéditions, combats, recyclages lus dans les messages affichés
    const entries = [].concat(P.expeditionsInPage(), P.combatsInPage ? P.combatsInPage() : [], P.recyclesInPage ? P.recyclesInPage() : [], P.discoveriesInPage ? P.discoveriesInPage() : [], P.anomalyRewardsInPage ? P.anomalyRewardsInPage() : [], P.wrecksInPage ? P.wrecksInPage() : []);
    if (entries.length) send('journal', entries);
    syncBadges(entries);
  }


  // ------------------------------------------------------------ État d'envoi vers Radar Galactique sur chaque message suivi
  // ⏳ en attente · ✓ envoyé · ✗ échec ; bouton 🗑 = clic sur la commande de suppression du jeu (après envoi) ;
  // en haut de la liste : « Supprimer les N messages déjà envoyés » (un clic du joueur, la commande du jeu pour chacun).
  const DEL = /delete|trash|refuse|remove|supprim|effacer|lösch|borrar|elimina|cancella/i;
  const delOf = (el) => [...el.querySelectorAll('a, button, span, div[class*="icon"], [role="button"]')].find((n) => n.offsetParent !== null && !n.closest('.radar-sync')
    && DEL.test([n.className, n.title, n.getAttribute('aria-label'), n.getAttribute('data-tooltip-title'), n.getAttribute('data-message-action'), n.getAttribute('data-action')].join(' ')));
  // Après une suppression, le jeu retire les messages sans recharger la liste : on relance l'onglet actif
  // (comme un clic du joueur sur l'onglet), et si la liste n'a pas été remplacée, on recharge la page.
  let refreshT = 0;
  function refreshMessages(delay) {
    // @strict-add void delay;   // version officielle : le joueur recharge lui-même la liste (aucun clic ni rechargement automatique)
    // @strict-remove
    clearTimeout(refreshT);
    refreshT = setTimeout(() => {
      const holder = document.querySelector('#messages .messagesHolder, #messagewrapper .messagesHolder, .messagesHolder');
      const tab = document.querySelector('#messages .tabsWrapper .innerTabItem.active[data-subtab-id], .tabsWrapper .innerTabItem.active[data-subtab-id], .tabsWrapper .innerTabItem.active');
      if (!holder || !tab) { location.reload(); return; }
      holder.dataset.radarOld = '1';
      for (const m of holder.querySelectorAll('[data-msg-id]')) m.dataset.radarOld = '1';
      tab.click();
      setTimeout(() => {
        const h = document.querySelector('#messages .messagesHolder, #messagewrapper .messagesHolder, .messagesHolder');
        // Liste rechargée = de nouveaux messages visibles ; sinon (rien, ou le seul texte « aucun message » du jeu) on recharge la page
        const fresh = h && [...h.querySelectorAll('[data-msg-id]:not([data-radar-old])')].some((m) => m.offsetParent !== null);
        if (!fresh) location.reload();
      }, 2500);
    }, delay);
    // @strict-end
  }
  let lastEntries = [];
  function syncBadges(entries) {
    lastEntries = entries || lastEntries;
    api.storage.local.get(['journalSent', 'journalQueue', 'journalAuto', 'consent', 'autoJournal', 'token'], (st) => {
      const sent = new Set(st.journalSent || []), queued = new Set((st.journalQueue || []).map((e) => e.id));
      const failed = st.journalAuto && st.journalAuto.ok === false;
      const active = st.consent && st.token;
      const deletable = [];
      lastEntries.forEach((e) => {
        const mid = String(e.id).split(':').pop();
        const el = document.querySelector('[data-msg-id="' + CSS.escape(mid) + '"]'); if (!el) return;
        const state = sent.has(e.id) ? 'ok' : queued.has(e.id) ? (failed ? 'err' : 'wait') : 'local';
        let b = el.querySelector(':scope .radar-sync');
        if (!b) {
          b = document.createElement('span'); b.className = 'radar-sync';
          const ic = document.createElement('span'); ic.className = 'rs-i';
          const del = document.createElement('button'); del.type = 'button'; del.className = 'rs-del'; del.textContent = '🗑'; del.title = 'Supprimer ce message (commande de suppression du jeu)';
          // @strict-remove
          del.addEventListener('click', (ev) => { ev.preventDefault(); ev.stopPropagation(); const d = delOf(el); if (!d) return; d.click();
            // Le jeu n'a pas retiré le message de l'affichage (vue compacte, liste vide…) : on recharge la rubrique,
            // qui montre alors l'état réel côté serveur
            setTimeout(() => {
              const still = el.isConnected && el.offsetParent !== null;
              const none = ![...document.querySelectorAll('[data-msg-id]')].some((m) => m.offsetParent !== null);
              if (still || none) refreshMessages(0);
            }, 1200); });
          b.append(ic, del);
          // @strict-end
          // @strict-add b.append(ic);   // version officielle : le joueur supprime avec le bouton du jeu
          const head = el.querySelector('.msgHead, .msg_head, .msgHeadContent, .msgTitle') || el;
          head.append(b);
        }
        // Rapport tout juste compté : des étoiles filent vers Radar
        if (state === 'ok' && b.dataset.state && b.dataset.state !== 'ok' && window.RadarFx) window.RadarFx.stars(b);
        b.dataset.state = state;
        b.querySelector('.rs-i').textContent = { ok: '✓ Radar', wait: '⏳ Radar', err: '✗ Radar', local: '• Radar' }[state];
        b.querySelector('.rs-i').title = { ok: 'Envoyé à Radar Galactique (suivi du compte)', wait: 'En attente d\'envoi vers Radar Galactique', err: 'Envoi échoué : ' + ((st.journalAuto || {}).error || ''), local: active ? 'Gardé dans le navigateur : envoi automatique coupé (Alt+R › Radar Galactique en ligne)' : 'Gardé dans le navigateur : pas de jeton ou envoi non autorisé' }[state];
        b.querySelector('.rs-del').hidden = state !== 'ok' || !delOf(el);
        if (state === 'ok' && delOf(el)) deletable.push(el);
      });
      // Messages lus mais volontairement pas comptés : un retour de flotte livre ce qu'un autre rapport a déjà compté
      document.querySelectorAll('[data-msg-id]').forEach((el) => {
        if (el.querySelector(':scope .radar-sync')) return;
        const head = el.querySelector('.msgHead, .msg_head, .msgHeadContent, .msgTitle'); if (!head) return;
        if (!/retour d.une flotte|return of a fleet|r[üu]ckkehr einer flotte/i.test(head.textContent || '')) return;
        const b = document.createElement('span'); b.className = 'radar-sync'; b.dataset.state = 'skip';
        const ic = document.createElement('span'); ic.className = 'rs-i'; ic.textContent = '— Radar';
        ic.title = 'Pas compté dans le suivi : un retour de flotte livre ce qui est déjà compté par son propre rapport (recyclage, pillage, expédition).';
        b.append(ic); head.append(b);
      });
      // @strict-remove
      // Retours de flotte (« — Radar ») : rien à envoyer, ils partent aussi avec la suppression groupée
      document.querySelectorAll('.radar-sync[data-state="skip"]').forEach((x) => { const m = x.closest('[data-msg-id]'); if (m && delOf(m) && !deletable.includes(m)) deletable.push(m); });
      // Bouton groupé au-dessus de la liste
      const first = lastEntries.map((e) => document.querySelector('[data-msg-id="' + CSS.escape(String(e.id).split(':').pop()) + '"]')).find(Boolean) || deletable[0];
      let bar = document.getElementById('radar-sync-bar');
      if (!deletable.length || !first) { if (bar) bar.remove(); return; }
      if (!bar) {
        bar = document.createElement('div'); bar.id = 'radar-sync-bar';
        const btn = document.createElement('button'); btn.type = 'button';
        btn.addEventListener('click', () => {
          if (!btn.dataset.armed) { btn.dataset.armed = '1'; btn.textContent = 'Confirmer : supprimer ' + btn.dataset.n + ' message(s) ?'; setTimeout(() => { delete btn.dataset.armed; syncBadges(); }, 4000); return; }
          delete btn.dataset.armed;
          const list = [...document.querySelectorAll('.radar-sync[data-state="ok"], .radar-sync[data-state="skip"]')].map((x) => x.closest('[data-msg-id]')).filter(Boolean);
          list.forEach((el, i) => setTimeout(() => { const d = delOf(el); if (d && el.isConnected) d.click(); }, i * 350));   // un par un, au rythme d'un clic
          btn.disabled = true; btn.textContent = 'Suppression en cours…';
          refreshMessages(list.length * 350 + 1200);   // puis rechargement du contenu de la rubrique
        });
        bar.append(btn);
      }
      // Toujours tout en haut de la liste (avant le premier message, quel qu'il soit), et collé en haut au défilement
      const top = first.parentElement.querySelector(':scope > [data-msg-id]') || first;
      if (bar.nextElementSibling !== top) first.parentElement.insertBefore(bar, top);
      const btn = bar.querySelector('button');
      btn.dataset.n = String(deletable.length);
      if (!btn.dataset.armed) btn.textContent = '🗑 Supprimer les ' + deletable.length + ' message(s) déjà traités par Radar';
      btn.title = 'Messages envoyés à Radar (✓ Radar) et retours de flotte (— Radar), déjà comptés par leur propre rapport';
      // @strict-end
      // @strict-add const oldBar = document.getElementById('radar-sync-bar'); if (oldBar) oldBar.remove();   // une suppression = un clic sur le 🗑 d'un message
    });
  }
  api.storage.onChanged.addListener((ch) => { if ((ch.journalSent || ch.journalQueue || ch.journalAuto) && lastEntries.length) syncBadges(); });

  // ------------------------------------------------------------ Rapports de combat : verdict lisible et « Convertir »
  // Le bloc caché du rapport (data-raw-fleets / data-raw-result) donne camps, vaisseaux engagés, vainqueur, butin, débris, valeur des pertes.
  const meta = (n) => { const el = document.querySelector('meta[name="' + n + '"]'); return el ? el.getAttribute('content') : ''; };
  const jsonAttr = (el, a) => { try { return JSON.parse(el.getAttribute(a) || 'null'); } catch (e) { return null; } };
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
      const bar = document.createElement('div');
      bar.className = 'radar-bar radar-combat';
      bar.append(tag());
      if (mine) {
        const other = mine === 'attacker' ? 'defender' : 'attacker';
        const cls = win === mine ? 'win' : win === other ? 'loss' : 'draw';
        bar.append(chip(cls === 'win' ? '✔ Victoire' : cls === 'loss' ? '✖ Défaite' : '＝ Nul', cls, 'Contre ' + names(other)),
          chip('pertes <b>' + (lost(mine) ? fmt(lost(mine)) : '0') + '</b> / ' + (lost(other) ? fmt(lost(other)) : '0'), lost(mine) > lost(other) ? 'bad' : 'good', 'Tes pertes / celles de ' + names(other)));
      } else {
        bar.append(chip(win ? 'Victoire des ' + (win === 'attacker' ? 'attaquants' : 'défenseurs') : 'Nul', 'draw', names('attacker') + ' contre ' + names('defender')));
      }
      const pct = res.loot && res.loot.percentage ? +res.loot.percentage : 50;
      if (loot && win === 'attacker') bar.append(chip('butin <b>' + fmt(loot) + '</b> (' + pct + ' %)', 'amber',
        'Butin selon la cible : normale 50 % ' + fmt(loot * 50 / pct) + ' · honorable 75 % ' + fmt(loot * 75 / pct) + ' · bandit 100 % ' + fmt(loot * 100 / pct)));
      if (loot && win === 'attacker' && pct < 75 && opt('combat.lootIf')) bar.append(chip('honorable <b>' + fmt(loot * 75 / pct) + '</b> · bandit <b>' + fmt(loot * 100 / pct) + '</b>', '', 'Ce que ce combat aurait rapporté contre une cible honorable (75 %) ou un bandit (100 %)'));
      let recNeeded = opt('combat.recycle') ? Math.ceil(debris / 20000) : 0;
      if (debris && opt('combat.debris')) {
        const A = accCargo();
        // Fret réel lu sur la page d'envoi de flotte s'il est connu ; sinon estimation (hyperespace + bonus de formes de vie, sans la classe)
        // Recycleur : d'abord le fret déduit de la galaxie (le jeu y donne le nombre de recycleurs nécessaires), puis celui de la page Flotte, sinon estimation
        const fromGx = +RECCAP.lo > 0 && RECCAP.v === 2;
        const cap = (id, base) => id === 209 && fromGx ? +RECCAP.lo : +CARGO[id] > 0 ? +CARGO[id] : base * (1 + 0.05 * A.hyperTech + ((id === 218 ? A.cargoReap : A.cargoRec) || 0) / 100);
        const capExact = fromGx || +CARGO[209] > 0;
        // Faucheurs survivants de mon camp : ils récoltent jusqu'à 30 % du champ, dans la limite de leur fret
        const myFleets = fleets.filter((f) => isMe(f) && f.side === mine);
        const lostMine = lost(mine);
        let nReap = 0;
        myFleets.forEach((f) => (f.combatTechnologies || []).forEach((t) => { if (+t.technologyId === 218) nReap += +t.amount || 0; }));
        const survives = nReap && (!lostMine || lostMine < 0.999 * nReap * 160000);
        const reaped = survives ? Math.min(debris * 0.3, nReap * cap(218, 10000)) : 0;
        const left = debris - reaped;
        bar.append(chip('débris <b>' + fmt(debris) + '</b>', '', 'Champ de débris'));
        // Petit champ : pas de détail (faucheurs, recycleurs, bouton Recycler), seulement le montant
        const small = debris < (+RAID.debrisMin || 0);
        if (small || !opt('combat.recycle')) recNeeded = 0;
        if (reaped && !small) bar.append(chip('faucheurs ≈ <b>' + fmt(reaped) + '</b>', 'good', nReap.toLocaleString('fr-FR') + ' faucheurs : jusqu\'à 30 % du champ, dans la limite de leur fret (' + fmt(nReap * cap(218, 10000)) + ')'));
        // Le même champ vu en galaxie (même montant à 1 % près, sans faucheurs) : nombre donné par le jeu, sinon calcul (arrondi supérieur)
        const seen = coords && DSEEN[coords], gameN = !reaped && seen && Math.abs(seen.t - left) <= Math.max(1000, left * 0.01) ? +seen.r : 0;
        if (!small && opt('combat.recycle')) recNeeded = gameN || Math.max(1, Math.ceil(left / cap(209, 20000) - 1e-9));
        if (!small) bar.append(chip('<b>' + recNeeded.toLocaleString('fr-FR') + '</b> recycleurs', '', (reaped ? 'Pour le reste du champ (' + fmt(left) + ')' : 'Pour tout le champ') + (gameN ? ' · nombre donné par le jeu pour ce champ en galaxie' : ' · ' + fmt(cap(209, 20000)) + ' par recycleur' + (fromGx ? ' (fret déduit des champs de débris vus en galaxie, comme le jeu)' : capExact ? ' (fret réel lu sur ta page d\'envoi de flotte)' : ' (estimation : passe en galaxie sur un champ de débris pour le fret exact)'))));
      }
      if (res.moonCreation && +res.moonCreation.chance) bar.append(chip('🌙 ' + res.moonCreation.chance + ' %', '', 'Chance de lune'));
      const sp = document.createElement('span'); sp.className = 'radar-spacer'; bar.appendChild(sp);
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'radar-btn'; b.textContent = '📋 Convertir';
      b.title = 'Ouvre le convertisseur de Radar Galactique avec ce combat (image, Discord, forum). Les données passent dans l\'adresse de la page, rien n\'est enregistré tant que tu ne cliques pas sur « Enregistrer ».';
      b.addEventListener('click', (ev) => {
        ev.preventDefault(); ev.stopPropagation();
        const d = { fleets, result: res, coords, key: raw.getAttribute('data-raw-hashcode') || null, me: { id: me.id || null, name: me.name || null }, acc: accCargo(),
          date: (msg.querySelector('.msgDate, .msg_date, .fright.txt_link') || {}).textContent || null };
        send('convertCombat', { hash: b64url(JSON.stringify(d)) });
      });
      if (opt('combat.convert')) bar.appendChild(b);
      const enRoute = debris && coords ? harvestOf(coords) : null;
      // Recycleurs en route qui ne couvrent pas tout le champ (plusieurs combats, champ plus gros) : on propose le complément
      const missing = enRoute && enRoute.n ? Math.max(0, recNeeded - enRoute.n) : 0;
      if (enRoute) {
        // Recycleurs déjà en route vers ce champ : l'arrivée à la place du bouton
        const arr = chip('♻ En route · ' + (enRoute.at > Date.now() ? 'arrivée dans ' + (enRoute.src === 'estimate' ? '≈ ' : '') + inTime(enRoute.at) + ' (' + clock(enRoute.at) + ')' : 'arrivés'), 'radar-harvest',
          (enRoute.n ? enRoute.n.toLocaleString('fr-FR') + ' recycleurs' : 'Recycleurs') + ' en route vers [' + coords + ']' + (enRoute.src === 'estimate' ? ' (heure estimée depuis ta planète, à 100 %)' : ' (liste des événements du jeu)')
            + (missing > 0 ? ' : il en faut ' + recNeeded.toLocaleString('fr-FR') + ' pour tout ramasser, il en manque ' + missing.toLocaleString('fr-FR') + '.' : ''));
        if (enRoute.n) arr.append(' · ' + enRoute.n.toLocaleString('fr-FR') + (missing > 0 ? ' / ' + recNeeded.toLocaleString('fr-FR') : ''));
        if (missing > 0) arr.classList.add('short');
        bar.appendChild(arr);
      }
      if (debris && coords && recNeeded && (!enRoute || missing > 0)) {
        const c = coords.split(':');
        const rec = document.createElement('a');
        rec.className = 'radar-btn';
        rec.textContent = '♻ Recycler';
        if (missing > 0) recNeeded = missing;
        rec.textContent = (missing > 0 ? '♻ Compléter (' : '♻ Recycler (') + recNeeded.toLocaleString('fr-FR') + ')';
        // @strict-remove
        rec.title = opt('combat.recycleDirect')
          ? 'Envoie ' + recNeeded.toLocaleString('fr-FR') + ' recycleurs sur le champ de débris [' + coords + '] depuis la planète affichée, par la fonction du jeu (celle de « Exploiter » en galaxie). Le message du jeu confirme.'
          : 'Ouvre le système du champ de débris au-dessus du rapport : tu cliques sur le champ puis sur « Exploiter », le jeu envoie les recycleurs.';
        // @strict-end
        // @strict-add rec.title = 'Ouvre le système du champ de débris au-dessus du rapport : tu cliques sur le champ puis sur « Exploiter », le jeu envoie les recycleurs.';
        const dispatchUrl = location.origin + '/game/index.php?' + new URLSearchParams({ page: 'ingame', component: 'fleetdispatch', galaxy: c[0], system: c[1], position: c[2], type: 2, mission: 8, am209: recNeeded }).toString();
        rec.href = dispatchUrl;
        rec.addEventListener('click', (ev) => {
          ev.preventDefault(); ev.stopPropagation();
          // @strict-remove
          if (!opt('combat.recycleDirect')) { debrisWindow(c, recNeeded, debris, dispatchUrl); return; }
          // Un clic = un envoi de recycleurs, par la fonction du jeu (content/page-bridge.js) ; sinon la fenêtre comme avant
          const id = Date.now() + Math.random();
          const done = (e2) => {
            let r = {}; try { r = JSON.parse(e2.detail); } catch (x) { /* */ }
            if (r.id !== id) return;
            document.removeEventListener('radar:recycle:done', done);
            if (!r.ok) { debrisWindow(c, recNeeded, debris, dispatchUrl); return; }
            rec.textContent = '♻ Envoyé'; rec.style.opacity = '.6'; rec.style.pointerEvents = 'none';
            noteHarvest(coords, recNeeded);
            if (window.RadarFx) window.RadarFx.launch(rec, 'recycler', Math.ceil(recNeeded / 10));
          };
          document.addEventListener('radar:recycle:done', done);
          document.dispatchEvent(new CustomEvent('radar:recycle', { detail: { g: +c[0], s: +c[1], p: +c[2], count: recNeeded, id } }));
          // @strict-end
          // @strict-add debrisWindow(c, recNeeded, debris, dispatchUrl);
        });
        bar.appendChild(rec);
      }
      const head = msg.querySelector('.msgHead, .detail_msg_head, .msg_head');
      if (head && head.parentElement) head.after(bar); else msg.appendChild(bar);
      // Combat d'anomalie (attaquant du jeu) : badge « Orion » dans l'en-tête
      const npc = fleets.some((f) => f.player && f.player.type === 'npc');
      if (npc && opt('combat.summary') && head && !head.querySelector('.radar-orion-badge')) {
        const bd = document.createElement('span'); bd.className = 'radar-orion-badge'; bd.textContent = 'ORION'; bd.title = 'Combat d\'anomalie (Orion)';
        (head.querySelector('.msgTitle, .msg_title') || head).appendChild(bd);
      }
      // Totaux de la page (un combat compté une fois)
      const res3 = { M: 0, C: 0, D: 0 };
      (res.loot && Array.isArray(res.loot.resources) ? res.loot.resources : []).forEach((x) => { const k = { metal: 'M', crystal: 'C', deuterium: 'D' }[x && x.resource]; if (k && win === mine && mine === 'attacker') res3[k] += +x.amount || 0; });
      pageCombats.set(msg.getAttribute('data-msg-id') || coords + '|' + (raw.getAttribute('data-raw-date') || Math.random()), {
        mine: !!mine, win: mine ? win === mine : null, loot: res3, debris, lostMine: mine ? lost(mine) : 0, lostOther: mine ? lost(mine === 'attacker' ? 'defender' : 'attacker') : 0, orion: npc,
      });
    });
    combatSummary();
  }

  // Barre de totaux en haut des rapports de combat de la page : butin, débris, pertes, bilan (comme un tableau de bord)
  function combatSummary() {
    const list = [...pageCombats.values()].filter((x) => x.mine);
    let box = document.getElementById('radar-combat-sum');
    if (!opt('combat.summary') || !list.length) { if (box) box.remove(); return; }
    const first = document.querySelector('.radar-bar.radar-combat');
    const msg = first && (first.closest('.msg, [data-msg-id]'));
    if (!msg || !msg.parentElement) return;
    const t = list.reduce((a, x) => { a.M += x.loot.M; a.C += x.loot.C; a.D += x.loot.D; a.debris += x.debris; a.lm += x.lostMine; a.lo += x.lostOther; a.w += x.win ? 1 : 0; a.o += x.orion ? 1 : 0; return a; }, { M: 0, C: 0, D: 0, debris: 0, lm: 0, lo: 0, w: 0, o: 0 });
    const lootMsu = t.M + t.C * 1.5 + t.D * 3;
    const key = [list.length, t.M, t.C, t.D, t.debris, t.lm, t.lo].join('|');
    if (box && box.dataset.k === key && box.isConnected) return;
    if (!box) { box = document.createElement('div'); box.id = 'radar-combat-sum'; }
    if (box.nextElementSibling !== msg) msg.parentElement.insertBefore(box, msg);
    box.dataset.k = key;
    box.textContent = '';
    const it = (cls, lbl, val, tip) => { const d = document.createElement('div'); d.className = 'rcs-it ' + cls; if (tip) d.title = tip; const l = document.createElement('span'); l.className = 'rcs-l'; l.textContent = lbl; const v = document.createElement('b'); v.textContent = val; d.append(l, v); box.appendChild(d); };
    const h = document.createElement('div'); h.className = 'rcs-h'; h.innerHTML = '<span class="rcs-logo">⚔</span>'; const hv = document.createElement('span'); hv.textContent = list.length + ' combat' + (list.length > 1 ? 's' : '') + ' · ' + t.w + ' victoire' + (t.w > 1 ? 's' : '') + (t.o ? ' · ' + t.o + ' Orion' : ''); h.appendChild(hv); box.appendChild(h);
    it('m', 'Métal', fmt(t.M)); it('c', 'Cristal', fmt(t.C)); it('d', 'Deutérium', fmt(t.D));
    it('deb', 'Débris', fmt(t.debris), 'Champs de débris créés par ces combats');
    it('lost', 'Tes pertes', fmt(t.lm)); it('kill', 'Détruit', fmt(t.lo), 'Valeur des unités adverses détruites');
    const net = lootMsu - t.lm;
    it(net >= 0 ? 'net pos' : 'net neg', 'Bilan', (net >= 0 ? '+' : '−') + fmt(Math.abs(net)), 'Butin (métal 1, cristal 1,5, deutérium 3) moins tes pertes, pour les combats affichés sur cette page');
  }


  // ------------------------------------------------------------ Recycler sans quitter la vue combat
  // Fenêtre au-dessus du rapport : la page Galaxie du jeu sur le système du champ, la ligne du champ encadrée.
  // L'envoi se fait par le bouton « Exploiter » du jeu : l'extension ne clique sur rien et n'envoie rien.
  let dbWin = null;
  function debrisWindow(c, n, debris, dispatchUrl) {
    if (dbWin) dbWin.remove();
    dbWin = document.createElement('div');
    const sr = dbWin.attachShadow({ mode: 'open' });
    sr.innerHTML = '<style>:host{all:initial}.back{position:fixed;inset:0;z-index:2147483002;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:16px}'
      + '.win{width:min(720px,100%);height:260px;display:flex;flex-direction:column;background:#0d1218;border:1px solid #243142;border-top:3px solid #ff9600;border-radius:6px;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.6);font:12px/1.4 Verdana,Arial,sans-serif;color:#cfd8e2}'
      + '.hd{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:8px 12px;border-bottom:1px solid #243142}.hd b{color:#ff9600}'
      + 'a,button{font:inherit;color:#cfd8e2;background:#141c26;border:1px solid #2b3a4a;border-radius:4px;padding:3px 9px;cursor:pointer;text-decoration:none}'
      + '.msg{padding:6px 12px;color:#9aa4bd;font-size:11px}iframe{flex:1;border:0;background:#000;width:100%}</style>'
      + '<div class="back"><div class="win"><div class="hd"><span><b>♻ Recycler</b> <span class="t"></span></span><span><a class="fd">Page d\'envoi préremplie</a> <button class="x" title="Fermer (Échap)">✕</button></span></div>'
      + '<div class="msg">Clique sur « Exploiter » dans la bulle du jeu : c\'est le jeu qui envoie les recycleurs. La fenêtre se ferme ensuite.</div><iframe title="Galaxie"></iframe></div></div>';
    sr.querySelector('.t').textContent = '[' + c.join(':') + '] · débris ' + fmt(debris) + ' · ' + n.toLocaleString('fr-FR') + ' recycleurs conseillés';
    sr.querySelector('.fd').href = dispatchUrl;
    const close = () => { if (dbWin) { dbWin.remove(); dbWin = null; } };
    sr.querySelector('.x').addEventListener('click', close);
    sr.querySelector('.back').addEventListener('click', (e) => { if (e.target === e.currentTarget) close(); });
    const fr = sr.querySelector('iframe');
    const mark = () => {
      let doc = null; try { doc = fr.contentDocument; } catch (e) { doc = null; }
      if (!doc || !doc.body) return false;
      if (!doc.getElementById('radar-db-css')) {
        const st = doc.createElement('style'); st.id = 'radar-db-css';
        st.textContent = '.radar-db-row{outline:2px solid #ff9600!important;outline-offset:-2px}.radar-db-cell{outline:3px solid #ff9600!important;outline-offset:1px;border-radius:4px;box-shadow:0 0 14px #ff9600!important}'
          + 'html.radar-db-only #left,html.radar-db-only #links,html.radar-db-only #rechts,html.radar-db-only #planetList,html.radar-db-only #bar,html.radar-db-only #topnav,html.radar-db-only #toolbarcomponent,'
          // Jamais la barre de publicité, le pied de page ni les bannières du jeu (règles ToolDev : contenu commercial et légal intouchable)
          + 'html.radar-db-only #eventboxContent,html.radar-db-only #eventlistcomponent,html.radar-db-only #galaxyHeader,html.radar-db-only #galaxyheadbg2,'
          + 'html.radar-db-only .galaxyRow:not(.radar-db-row),html.radar-db-only #galaxytable tr.row:not(.radar-db-row),html.radar-db-only #galaxyContent .row:not(.radar-db-row),html.radar-db-only #galaxyFooter{display:none!important}'
          + 'html.radar-db-only body{overflow:hidden!important}';
        (doc.head || doc.documentElement).appendChild(st);
      }
      const row = [...doc.querySelectorAll('.galaxyRow, #galaxytable tr.row, #galaxyContent .row')].find((r) => { const p = r.querySelector('.cellPosition, .position'); return p && +String(p.textContent).replace(/\D/g, '') === +c[2]; })
        || (+c[2] === 16 ? doc.querySelector('#galaxyRow16, .galaxyRow.expeditionDebrisField, .expeditionDebrisField') : null);
      if (!row) return false;
      row.classList.add('radar-db-row');
      const cell = row.querySelector('.cellDebris, .debris, [class*="debris"]');
      if (cell) cell.classList.add('radar-db-cell');
      // On ne garde que la ligne du champ : menus, en-têtes et autres positions masqués (affichage seulement)
      doc.documentElement.classList.add('radar-db-only');
      row.scrollIntoView({ block: 'center' });
      // Bulle du champ de débris ouverte d'avance (affichage) : il ne reste que « Exploiter », cliqué par le joueur
      const icon = cell && (cell.querySelector('[class*="tooltip"], .microdebris, a, img, span') || cell);
      if (icon && !row.__radarTip) {
        row.__radarTip = true;
        // @strict-remove
        const W = fr.contentWindow;
        ['mouseover', 'mouseenter', 'mousemove'].forEach((t) => icon.dispatchEvent(new W.MouseEvent(t, { bubbles: true, view: W })));
        // @strict-end
      }
      return true;
    };
    fr.addEventListener('load', () => {
      let k = 0; const t = setInterval(() => { if (mark() || ++k > 30) clearInterval(t); }, 300);
      try {
        // Le joueur a cliqué « Exploiter » (le jeu envoie) : on ferme la fenêtre un peu après
        fr.contentDocument.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('a, button'); if (a && /exploit|harvest|abbau|recolect/i.test(a.textContent || '')) setTimeout(() => { if (dbWin) { dbWin.remove(); dbWin = null; } }, 1500); }, true);
      } catch (e) { /* fenêtre refusée */ }
    });
    fr.src = location.origin + '/game/index.php?page=ingame&component=galaxy&galaxy=' + c[0] + '&system=' + c[1];
    document.body.appendChild(dbWin);
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && dbWin) { dbWin.remove(); dbWin = null; } });

  // Le jeu charge les messages dynamiquement : on observe la page, avec un délai pour regrouper les changements.
  let timer = null;
  // Comptes à rebours du jeu : seul du texte change chaque seconde → ignoré (sinon tout était redécoré et la page sautait)
  const obs = new MutationObserver((muts) => {
    if (muts.every((m) => [...m.addedNodes, ...m.removedNodes].every((n) => n.nodeType === 3 || (n.nodeType === 1 && /^radar/.test(String(n.className || '') + (n.id || '')))))) return;
    clearTimeout(timer); timer = setTimeout(decorate, 400);
  });
  obs.observe(document.body, { childList: true, subtree: true });
  decorate();
})();
