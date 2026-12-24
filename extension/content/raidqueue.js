/*
 * Radar Galactique Companion — file de raids (page d'envoi de flotte).
 *
 * La file est préparée depuis la liste des rapports d'espionnage (spyrows.js) : chaque cible a déjà
 * son lien d'envoi prérempli (cible, mission Attaquer, transporteurs). Ici on affiche un petit panneau
 * « Raid 2 / 5 » sur la page d'envoi. Le joueur vérifie et clique lui-même sur « Envoyer » dans le jeu ;
 * le bouton « Suivant » du panneau ouvre seulement la page préremplie de la cible suivante.
 * Rien n'est envoyé automatiquement, rien ne part vers un serveur.
 */
(function () {
  'use strict';
  if (window.__radarRaidQ || !/[?&]component=fleetdispatch/i.test(location.search)) return;
  window.__radarRaidQ = true;
  const api = globalThis.browser || chrome;
  const host = location.host;
  const MAX_AGE = 3 * 3600 * 1000;
  const fmt = (n) => { n = +n || 0; const a = Math.abs(n); return a >= 1e9 ? (n / 1e9).toFixed(2).replace('.', ',') + ' Md' : a >= 1e6 ? (n / 1e6).toFixed(2).replace('.', ',') + ' M' : a >= 1e3 ? Math.round(n / 1e3) + ' k' : String(Math.round(n)); };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function here() {
    const q = new URLSearchParams(location.search);
    return [q.get('galaxy'), q.get('system'), q.get('position')].every(Boolean) ? q.get('galaxy') + ':' + q.get('system') + ':' + q.get('position') : '';
  }
  const coordsOf = (it) => String(it.coords || '').replace(/[[\]\s]/g, '');

  function save(Q) { return api.storage.local.get('raidQueue').then((o) => { const all = o.raidQueue || {}; if (Q) all[host] = Q; else delete all[host]; return api.storage.local.set({ raidQueue: all }); }); }
  function mark(it) { try { api.runtime.sendMessage({ type: 'markAttacked', payload: { msgId: it.msgId, coords: it.coords, at: it.at } }, () => void api.runtime.lastError); } catch (e) { /* */ } }
  function go(Q) { const it = Q.items[Q.i]; if (it && it.url) location.href = it.url; }

  let root = null;
  function panel(Q) {
    if (!root) {
      const holder = document.createElement('div'); holder.id = 'radar-raidq';
      holder.style.cssText = 'position:fixed;right:18px;bottom:84px;z-index:99999';
      root = holder.attachShadow({ mode: 'open' });
      document.body.appendChild(holder);
    }
    const it = Q.items[Q.i];
    const n = Q.items.length;
    const onTarget = it && here() === coordsOf(it);
    const next = Q.items[Q.i + 1];
    const done = Q.items.slice(0, Q.i).filter((x) => x.sent).length;
    root.innerHTML = '<style>'
      + ':host{all:initial}.p{width:290px;background:#0f1a26;border:1px solid #2b3f55;border-left:3px solid #ff8a1f;border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.5);color:#d6e2ee;font:13px/1.4 Inter,Segoe UI,Arial,sans-serif;padding:12px 14px}'
      + '.h{display:flex;justify-content:space-between;align-items:center;font-weight:700;font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:#ffb347}'
      + '.h button{background:none;border:0;color:#7e93a8;font-size:16px;cursor:pointer;padding:0 2px}.h button:hover{color:#fff}'
      + '.bar{height:4px;border-radius:2px;background:#1f2e3e;margin:8px 0 10px;overflow:hidden}.bar i{display:block;height:100%;background:linear-gradient(90deg,#ff8a1f,#ffb347)}'
      + '.t{font-size:15px;font-weight:700}.t span{color:#7fb6ff;font-weight:600;margin-left:6px}.s{color:#8ea3b8;font-size:12px;margin-top:2px}'
      + '.hint{margin:10px 0 0;padding:8px 10px;border-radius:8px;background:#14263a;color:#b8c9da;font-size:12px}'
      + '.row{display:flex;gap:8px;margin-top:10px}button.b{flex:1;border-radius:8px;padding:8px 10px;font:600 13px Inter,Arial,sans-serif;cursor:pointer;border:1px solid #2b3f55;background:#16283b;color:#d6e2ee}'
      + 'button.b:hover{border-color:#ff8a1f}button.pri{background:linear-gradient(180deg,#ff9b30,#e07400);border-color:#e07400;color:#1a0d00}button.pri:hover{filter:brightness(1.08)}'
      + '</style><div class="p">'
      + '<div class="h">File de raids · ' + Math.min(Q.i + 1, n) + ' / ' + n + '<button class="x" title="Arrêter la file">×</button></div>'
      + '<div class="bar"><i style="width:' + Math.round(100 * Q.i / Math.max(1, n)) + '%"></i></div>'
      + (it
        ? '<div class="t">' + esc(it.name || 'Cible') + '<span>' + esc(it.coords) + '</span></div><div class="s">' + fmt(it.loot) + ' à piller' + (it.count ? ' · ' + it.count : '') + '</div>'
          + (onTarget
            ? '<div class="hint">Vérifie la flotte et la vitesse, puis clique sur « Envoyer » dans le jeu. Ensuite : « Suivant ».</div>'
            : '<div class="hint">Flotte envoyée ? « Suivant » ouvre la cible suivante. Sinon « Rouvrir » remet cette cible.</div>')
          + '<div class="row">' + (onTarget ? '' : '<button class="b re" title="Rouvrir la page préremplie de cette cible">Rouvrir</button>')
          + '<button class="b skip" title="Ne pas attaquer cette cible et passer à la suivante">Passer</button>'
          + '<button class="b pri nx" title="' + (next ? 'Ouvre la page préremplie de la cible suivante' : 'Termine la file') + '">' + (next ? 'Suivant →' : 'Terminer') + '</button></div>'
        : '<div class="t">File terminée</div><div class="s">' + done + ' raid' + (done > 1 ? 's' : '') + ' marqué' + (done > 1 ? 's' : '') + ' comme envoyé' + (done > 1 ? 's' : '') + '.</div><div class="row"><button class="b pri x2">Fermer</button></div>')
      + '</div>';
    const $ = (s) => root.querySelector(s);
    const stop = () => save(null).then(() => { root.host.remove(); root = null; });
    $('.x').onclick = stop;
    if ($('.x2')) $('.x2').onclick = stop;
    if ($('.re')) $('.re').onclick = () => go(Q);
    const advance = (sent) => {
      if (sent) { it.sent = true; mark(it); }
      Q.i++;
      save(Q).then(() => { if (Q.items[Q.i]) go(Q); else panel(Q); });
    };
    if ($('.skip')) $('.skip').onclick = () => advance(false);
    if ($('.nx')) $('.nx').onclick = () => advance(true);
  }

  api.storage.local.get('raidQueue', (o) => {
    const Q = ((o && o.raidQueue) || {})[host];
    if (!Q || !Array.isArray(Q.items) || !Q.items.length) return;
    if (Date.now() - (Q.at || 0) > MAX_AGE) { save(null); return; }
    panel(Q);
  });
})();
