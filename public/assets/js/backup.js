/*
 * Reprise d'une sauvegarde dans le suivi du compte :
 *  - sauvegarde Radar Galactique (export « Sauvegarder mon suivi ») ;
 *  - sauvegarde OGame Nexus (fichier « ogame-nexus-backup_….json » de son centre de données).
 * Le fichier est lu dans le navigateur, converti au format du journal, puis envoyé par paquets de 100
 * au même point d'entrée que l'extension. Les rapports déjà présents ne sont pas comptés deux fois.
 */
(function () {
  'use strict';
  const box = document.querySelector('[data-backup]');
  if (!box) return;
  const T = (s) => (window.T ? window.T(s) : s);
  const $ = (s) => box.querySelector(s);
  const input = $('[data-backup-file]'), out = $('[data-backup-out]'), bar = $('[data-backup-bar]'), btn = $('[data-backup-go]'), sum = $('[data-backup-sum]');
  const csrf = (document.querySelector('input[name=_csrf]') || {}).value || '';
  let pending = null;

  const host = (u) => {
    let t = String(u || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    if (/\.ogame\.gameforge\.com$/.test(t)) return t;
    if (/^\d+-[a-z]+$/.test(t)) t = 's' + t;
    return /^s\d+-[a-z]+$/.test(t) ? t + '.ogame.gameforge.com' : '';
  };
  const sec = (ts) => { const n = +ts || 0; return n > 1e11 ? Math.floor(n / 1000) : Math.floor(n); };
  const coords = (c) => (/(\d+):(\d+):(\d+)/.exec(String(c || '')) || []).slice(1).join(':');
  const J = (v) => { if (typeof v !== 'string') return v; try { return JSON.parse(v); } catch (e) { return null; } };
  const sumRes = (list, k) => { const r = { metal: 0, crystal: 0, deuterium: 0 }; (Array.isArray(list) ? list : []).forEach((x) => { if (x && x.resource in r) r[x.resource] += +x[k] || 0; }); return r; };
  const shipsOf = (o) => { const s = {}; for (const id in (o || {})) { if (!/^2\d\d$/.test(id)) continue; const v = o[id]; const n = +(v && typeof v === 'object' ? v.amount : v) || 0; if (n > 0) s[id] = n; } return s; };
  const count = (o) => Object.values(o).reduce((a, b) => a + b, 0);

  /* ---------- OGame Nexus ---------- */
  const EXPE = { resources: 'resources', ressources: 'resources', darkmatter: 'darkmatter', 'dark-matter': 'darkmatter', fleet: 'ships', shipwrecks: 'ships',
    delay: 'delay', early: 'early', speedup: 'early', nothing: 'nothing', pirates: 'combat', aliens: 'combat', combat: 'combat',
    item: 'item', items: 'item', trader: 'trader', lostfleet: 'lost', fleetloss: 'lost', fleetlost: 'lost' };
  function nexusExpedition(x, h, pid) {
    const raw = String(x.result || '');
    const low = raw.toLowerCase(), det = x.resultDetails || {};
    let result = EXPE[low] || low || 'nothing';
    const d = { result, type: raw, size: x.size != null ? +x.size : null, depletion: x.depletion != null ? +x.depletion : null, coords: coords(x.coords), metal: 0, crystal: 0, deuterium: 0, darkmatter: 0 };
    if (result === 'resources') { d.metal = +det.metal || 0; d.crystal = +det.crystal || 0; d.deuterium = +det.deuterium || 0; }
    if (result === 'darkmatter') d.darkmatter = +(det.darkMatter || det.darkmatter) || 0;
    if (result === 'ships') { d.shipsFound = shipsOf(det); d.ships = count(d.shipsFound); }
    if (low === 'navigation') { d.result = result = +det.returnTimeMultiplier === 1 ? 'delay' : 'early'; }
    if (result === 'delay' || result === 'early') d.nav = result;
    if (result === 'item') { const it = Array.isArray(det) ? det[0] : det; d.item = it && (it.id || it.ref) ? String(it.id || it.ref) : '1'; }
    return { id: h + ':' + x.messageId, kind: 'expedition', at: sec(x.timestamp), host: h, pid, data: d, raw: { _nexus: 1, expeditionresult: raw, _text: '' } };
  }
  const LF = { 1: 'humans', 2: 'rocktal', 3: 'mechas', 4: 'kaelesh' };
  function nexusDiscovery(x, h, pid) {
    return { id: h + ':' + x.messageId, kind: 'discovery', at: sec(x.timestamp), host: h, pid,
      data: { result: String(x.discoveryType || 'none'), lifeform: LF[x.lifeform] || null, lfExp: +x.lifeformGainedExperience || 0, artifacts: +x.artifactsFound || 0,
        artifactsSize: x.artifactSize || null, coords: coords(x.coords) } };
  }
  function nexusDebris(x, h, pid) {
    const r = x.recycledResources || x;
    const c = coords(x.coords);
    return { id: h + ':' + x.messageId, kind: 'debris', at: sec(x.timestamp), host: h, pid,
      data: { metal: +r.metal || 0, crystal: +r.crystal || 0, deuterium: +r.deuterium || 0, coords: c, expedition: /:16$/.test(c) } };
  }
  function nexusCombat(x, h, pid) {
    const fleets = J(x.rawFleets), res = J(x.rawResult), rounds = J(x.rawCombatRounds);
    if (!Array.isArray(fleets) || !res) return null;
    const isMe = (f) => f && f.player && String(f.player.id) === String(pid);
    const side = (fleets.find(isMe) || {}).side; if (!side) return null;
    const other = side === 'attacker' ? 'defender' : 'attacker';
    const lostOf = (sd) => +(((res.totalValueOfUnitsLost || []).find((v) => v && v.side === sd)) || {}).value || 0;
    const loot = res.loot ? sumRes(res.loot.resources, 'amount') : { metal: 0, crystal: 0, deuterium: 0 };
    const debris = res.debris ? sumRes(res.debris.resources, 'total') : { metal: 0, crystal: 0, deuterium: 0 };
    const sign = side === 'attacker' && res.winner === 'attacker' ? 1 : side === 'defender' && res.winner === 'attacker' ? -1 : 0;
    let enemy = [...new Set(fleets.filter((f) => f.side === other).map((f) => (f.player && f.player.name) || '').filter(Boolean))].join(', ');
    if (x.isAnomaly && x.anomalyName) enemy = 'Anomalie : ' + x.anomalyName;
    const mine = fleets.filter(isMe).map((f) => f.fleetId);
    const last = Array.isArray(rounds) && rounds.length ? rounds[rounds.length - 1] : null;
    const shipsLost = {};
    (last && last.fleets || []).filter((f) => mine.includes(f.fleetId)).forEach((f) => (f.technologies || []).forEach((t) => { const n = +t.destroyedTotal || 0; if (n) shipsLost[t.technologyId] = (shipsLost[t.technologyId] || 0) + n; }));
    const c = coords(x.coords);
    const spy = fleets.filter((f) => f.side === 'attacker').every((f) => (f.combatTechnologies || []).every((t) => +t.technologyId === 210));
    return { id: h + ':' + x.messageId, kind: 'combat', at: sec(x.timestamp), host: h, pid,
      data: { result: res.winner === side ? 'win' : res.winner === other ? 'loss' : 'draw', side, coords: c, note: enemy.slice(0, 80), shipsLost,
        expedition: !!x.isExpedition || /:16$/.test(c), espionage: spy,
        metal: sign * loot.metal || 0, crystal: sign * loot.crystal || 0, deuterium: sign * loot.deuterium || 0,
        lost: lostOf(side), enemyLost: lostOf(other), debris: debris.metal + debris.crystal + debris.deuterium },
      raw: { fleets, result: res, coords: c, _nexus: 1, _title: x.isAnomaly ? 'Rapport de combat ' + (x.anomalyName || 'Anomalie') + ' [' + c + ']' : '' } };
  }
  function nexusAnomaly(m, h, pid) {
    const out = [];
    const c = coords(m.coords);
    (Array.isArray(m.waves) ? m.waves : []).forEach((w) => {
      if (!w || !w.claimedAt) return;
      const ships = shipsOf(w.ships);
      out.push({ id: h + ':nx-' + m.id + '-' + w.waveNumber, kind: 'anomaly', at: sec(w.claimedAt), host: h, pid,
        data: { result: 'reward', metal: +w.metal || 0, crystal: +w.crystal || 0, deuterium: +w.deuterium || 0, shipsFound: ships, ships: count(ships),
          artifacts: +w.artifacts || 0, lfExp: +w.lifeformXp || 0, note: String(m.name || '').slice(0, 60), coords: c } });
    });
    return out;
  }
  function fromNexus(j) {
    const h = host(j.universe), pid = String(j.playerId || '');
    if (!h || !pid) throw new Error(T('Sauvegarde Nexus sans univers ni joueur.'));
    const d = j.data || {}, list = [];
    const add = (arr, f) => (Array.isArray(arr) ? arr : []).forEach((x) => { if (!x || !x.messageId && f !== nexusAnomaly) return; const r = f(x, h, pid); (Array.isArray(r) ? r : [r]).forEach((e) => { if (e && e.at > 0) list.push(e); }); });
    add(d.expeditions, nexusExpedition);
    add(d.lifeformDiscoveries, nexusDiscovery);
    add(d.debrisHarvests, nexusDebris);
    add(d.combatReports, nexusCombat);
    add(d.anomalyMissions, nexusAnomaly);
    return { label: 'OGame Nexus · ' + (j.playerName || '') + ' · ' + h.split('.')[0], entries: list };
  }

  /* ---------- Radar Galactique ---------- */
  function fromRadar(j) {
    const list = (Array.isArray(j.entries) ? j.entries : []).filter((e) => e && e.id && e.kind && e.at);
    return { label: 'Radar Galactique · ' + String(j.exported_at || '').slice(0, 10), entries: list };
  }

  const fmt = (n) => Number(n).toLocaleString(document.documentElement.lang || 'fr');
  function read(file) {
    out.textContent = T('Lecture du fichier…'); out.className = 'muted small'; btn.hidden = true; sum.textContent = '';
    file.text().then((txt) => {
      const j = JSON.parse(txt);
      const p = j && j.type === 'ogame-nexus-backup' ? fromNexus(j) : j && j.type === 'radar-galactique-backup' ? fromRadar(j) : null;
      if (!p) throw new Error(T('Ce fichier n\'est ni une sauvegarde Radar Galactique ni une sauvegarde OGame Nexus.'));
      if (!p.entries.length) throw new Error(T('Aucun rapport à reprendre dans ce fichier.'));
      const by = {}; p.entries.forEach((e) => { by[e.kind] = (by[e.kind] || 0) + 1; });
      const NAMES = { expedition: 'expéditions', combat: 'combats', debris: 'recyclages', discovery: 'découvertes', anomaly: 'récompenses Orion', wreck: 'épaves' };
      pending = p;
      sum.textContent = p.label + ' — ' + Object.entries(by).map(([k, n]) => fmt(n) + ' ' + T(NAMES[k] || k)).join(' · ');
      out.textContent = ''; btn.hidden = false;
    }).catch((e) => { pending = null; out.textContent = (e && e.message) || T('Fichier illisible.'); out.className = 'small err'; });
  }

  async function send() {
    if (!pending) return;
    btn.disabled = true; input.disabled = true; bar.hidden = false;
    const all = pending.entries; let stored = 0, dup = 0, done = 0;
    for (let i = 0; i < all.length; i += 100) {
      const batch = all.slice(i, i + 100);
      let r;
      for (let tries = 0; tries < 5; tries++) {
        r = await fetch('/api/v1/me/journal', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': csrf }, body: JSON.stringify({ entries: batch }) });
        if (r.status !== 429) break;
        await new Promise((ok) => setTimeout(ok, 15000));
      }
      if (!r.ok) { out.textContent = T('Envoi interrompu') + ' (' + r.status + '). ' + T('Relance la reprise : les rapports déjà repris ne seront pas doublés.'); out.className = 'small err'; btn.disabled = false; input.disabled = false; return; }
      const j = await r.json().catch(() => ({}));
      stored += +j.stored || 0; dup += +j.duplicates || 0; done += batch.length;
      bar.value = Math.round(done / all.length * 100);
      out.textContent = fmt(done) + ' / ' + fmt(all.length) + ' · ' + fmt(stored) + ' ' + T('ajouté(s)');
      await new Promise((ok) => setTimeout(ok, 1100));
    }
    out.className = 'small ok';
    out.textContent = '✓ ' + fmt(stored) + ' ' + T('rapport(s) ajouté(s)') + ', ' + fmt(all.length - stored) + ' ' + T('déjà présent(s) ou ignoré(s)') + '. ' + T('Recharge la page pour voir ton suivi complété.');
    btn.hidden = true; input.disabled = false; btn.disabled = false; pending = null;
  }

  input.addEventListener('change', () => { if (input.files && input.files[0]) read(input.files[0]); input.value = ''; });
  btn.addEventListener('click', send);
  box.addEventListener('dragover', (e) => { e.preventDefault(); box.classList.add('drag'); });
  box.addEventListener('dragleave', () => box.classList.remove('drag'));
  box.addEventListener('drop', (e) => { e.preventDefault(); box.classList.remove('drag'); const f = e.dataTransfer.files && e.dataTransfer.files[0]; if (f) read(f); });
})();
