/*
 * Orion (centre de contrôle) : aide au choix des anomalies.
 *  - Scanner : valeur des récompenses en MSU (3:2:1), MSU par lithium dépensé, durée en production de lithium,
 *    tri des résultats (ordre du jeu, MSU/lithium, MSU), livraisons d'abord.
 *  - Missions : même valeur par lithium, et récompenses déjà gagnées.
 *  - Danger : badge sur chaque anomalie, calculé par Radar Galactique à partir des données publiques
 *    (joueurs présents dans le système, top militaires à quelques systèmes ; toi et ton alliance sont ignorés).
 *  - Production de lithium : lue dans l'onglet « Production de lithium » (ligne ∑) et gardée pour le calcul des durées.
 * Idées reprises d'EasyPTRE (GeGe_GM, licence MIT), réécrites pour Radar.
 * Lecture seule : rien n'est envoyé au jeu. Seule requête : les coordonnées galaxie:système vers Radar pour le danger.
 * Réglages : « orion.value » (actif par défaut) et « orion.danger » (désactivé par défaut, car il interroge le site) ; seuil, portée et top dans la barre du scanner.
 */
(function () {
  'use strict';
  const api = globalThis.browser || chrome;
  const host = location.host;
  if (!/[?&]component=orion\b/.test(location.search)) return;   // centre de contrôle Orion uniquement
  const MSU = { metal: 1, crystal: 1.5, deuterium: 3 };
  let UI = {}, CFG = { target: 20, range: 10, top: 100, sort: 'game', deliveryFirst: false }, liProd = 0, hyper = 0;
  // Le danger interroge le site : désactivé tant que le joueur ne l'a pas coché (rien n'est envoyé par défaut)
  const on = (k) => k === 'orion.danger' ? UI[k] === true : UI[k] !== false;
  const danger = {};          // 'g:s' → { at, data }
  const pending = new Set();

  // Nombres du jeu : « ≈20.898.908 », « 2.442.758 », « 2,442M », « 1,5Md »
  function num(t) {
    t = String(t || '').replace(/[≈~\s]/g, '');
    const m = /^([\d.,]+)(Md|Mrd|Bn|B|M|k|K)?$/.exec(t);
    if (!m) return +t.replace(/\D/g, '') || 0;
    if (!m[2]) return +m[1].replace(/\D/g, '') || 0;
    const v = parseFloat(m[1].replace(/\./g, '').replace(',', '.'));
    return v * ({ k: 1e3, K: 1e3, M: 1e6, B: 1e9, Bn: 1e9, Md: 1e9, Mrd: 1e9 })[m[2]];
  }
  const fmt = (n) => n >= 1e9 ? (n / 1e9).toFixed(2).replace('.', ',') + ' Md' : n >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' M' : Math.round(n).toLocaleString('fr-FR');
  const hours = (h) => h < 1 ? Math.max(1, Math.round(h * 60)) + ' min' : h.toFixed(1).replace('.', ',') + ' h';

  // Coût des vaisseaux (métal, cristal, deutérium), par attribut de <technology-icon> du jeu
  const SHIP = { transportersmall: [2e3, 2e3, 0], transporterlarge: [6e3, 6e3, 0], fighterlight: [3e3, 1e3, 0], fighterheavy: [6e3, 4e3, 0],
    cruiser: [2e4, 7e3, 2e3], battleship: [45e3, 15e3, 0], colonyship: [1e4, 2e4, 1e4], recycler: [1e4, 6e3, 2e3], espionageprobe: [0, 1e3, 0],
    bomber: [5e4, 25e3, 15e3], solarsatellite: [0, 2e3, 500], destroyer: [6e4, 5e4, 15e3], deathstar: [5e6, 4e6, 1e6], interceptor: [3e4, 4e4, 15e3],
    resbuggy: [2e3, 2e3, 1e3], reaper: [85e3, 55e3, 2e4], explorer: [8e3, 15e3, 8e3] };
  const shipMsu = (c) => c[0] * MSU.metal + c[1] * MSU.crystal + c[2] * MSU.deuterium;

  // Récompenses d'une liste de .rewardLine : MSU des ressources et des vaisseaux connus, et ce qui n'est pas compté
  function rewards(root) {
    const r = { msu: 0, ships: 0, other: [], raw: 0 };
    root.querySelectorAll('.rewardLine').forEach((l) => {
      const icon = l.querySelector('resource-icon');
      const res = icon && Object.keys(MSU).find((k) => icon.classList.contains(k));
      const amountText = (l.querySelector('.rewardAmount') || {}).textContent || '';
      const amount = num(amountText);
      const tech = l.querySelector('technology-icon');
      const ship = tech && Object.keys(SHIP).find((k) => tech.hasAttribute(k));
      if (res) { r.msu += amount * MSU[res]; r.raw += amount; }
      else if (ship && !/[–-]/.test(amountText)) { const v = amount * shipMsu(SHIP[ship]); r.msu += v; r.ships += v; }
      else r.other.push(((l.querySelector('.rewardName') || {}).textContent || 'autre').trim() + (/[–-]/.test(amountText) ? ' (' + amountText.trim() + ')' : ''));
    });
    return r;
  }
  // Coût en lithium : valeur exacte de l'infobulle si elle est encore là, sinon le texte abrégé
  function liCost(cell) {
    if (!cell) return 0;
    const t = cell.getAttribute('data-tooltip-title') || cell.getAttribute('title');
    return t && /^\s*[\d.\s]+\s*$/.test(t) ? num(t) : num(cell.textContent);
  }

  function valueBadge(msu, cost, other) {
    const b = document.createElement('span');
    b.className = 'radar-orion-val';
    if (!(msu > 0) || !(cost > 0)) {
      b.textContent = other.length ? '＋ ' + other.join(', ') : '';
      return b;
    }
    const ratio = msu / cost;
    const lvl = CFG.target > 0 ? (ratio >= CFG.target ? 'ok' : ratio >= CFG.target / 2 ? 'mid' : 'low') : 'ok';
    b.classList.add('radar-orion-' + lvl);
    b.textContent = ratio.toFixed(1).replace('.', ',') + ' MSU/Li';
    let tip = 'Récompenses : ' + fmt(msu) + ' MSU (métal 1, cristal 1,5, deutérium 3)\nCoût : ' + fmt(cost) + ' lithium';
    if (liProd > 0) { const h = cost / liProd; b.textContent += ' · ' + hours(h); tip += '\nSoit ' + hours(h) + ' de ta production de lithium (' + fmt(liProd) + '/h)'; }
    if (other.length) { b.textContent += ' ＋'; tip += '\nNon compté : ' + other.join(', '); }
    if (CFG.target > 0) tip += '\nSeuil : ' + CFG.target + ' MSU/Li';
    b.title = tip;
    return b;
  }

  // ---------- Danger ----------
  function dangerBadge(gs) {
    const b = document.createElement('span');
    b.className = 'radar-orion-danger';
    b.dataset.gs = gs;
    paintDanger(b);
    b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); toggleDetails(b); });
    return b;
  }
  function paintDanger(b) {
    const d = danger[b.dataset.gs];
    b.classList.remove('radar-orion-safe', 'radar-orion-warning', 'radar-orion-dangerous', 'radar-orion-unknown');
    if (!d || !d.data) { b.classList.add('radar-orion-unknown'); b.textContent = d && d.error ? '? danger' : '… danger'; b.title = d && d.error ? d.error : 'Recherche des joueurs autour…'; return; }
    const x = d.data;
    const label = { danger: 'Danger', warning: 'Prudence', safe: 'Calme' }[x.level];
    b.classList.add({ danger: 'radar-orion-dangerous', warning: 'radar-orion-warning', safe: 'radar-orion-safe' }[x.level]);
    b.textContent = label + (x.system_top || x.range_top ? ' (' + (x.system_top ? x.system_top + ' ici' : '') + (x.system_top && x.range_top ? ', ' : '') + (x.range_top ? x.range_top + ' autour' : '') + ')' : '');
    const line = (p) => p.name + (p.ally ? ' [' + p.ally + ']' : '') + (p.rank ? ' — militaire n°' + p.rank : '') + (p.status ? ' (' + p.status + ')' : '') + (p.dist ? ' à ' + p.dist + ' syst.' : '') + (p.moon ? ' 🌙' : '');
    b.title = 'Système ' + b.dataset.gs + ' — cliquer pour le détail\n'
      + (x.here.length ? 'Dans le système :\n' + x.here.map((p) => '  ' + line(p)).join('\n') + '\n' : 'Personne dans le système.\n')
      + (x.near.length ? 'Top ' + CFG.top + ' militaire à ±' + CFG.range + ' systèmes :\n' + x.near.map((p) => '  ' + line(p)).join('\n') : 'Aucun top ' + CFG.top + ' militaire à ±' + CFG.range + ' systèmes.')
      + '\nToi et ton alliance ne sont pas comptés. Source : classements publics, mis à jour chaque heure.';
  }
  function toggleDetails(b) {
    const anchor = b.closest('.radar-orion-strip') || b.closest('.missionActionBar') || b;
    const next = anchor.nextElementSibling;
    if (next && next.classList.contains('radar-orion-box')) { next.remove(); return; }
    const box = document.createElement('div');
    box.className = 'radar-orion-box';
    box.textContent = b.title.replace(' — cliquer pour le détail', '');
    box.title = 'Cliquer pour fermer';
    box.onclick = () => box.remove();
    anchor.after(box);
  }
  async function loadDanger(list) {
    if (!on('orion.danger')) return;
    const now = Date.now();
    const need = list.filter((gs) => !pending.has(gs) && !(danger[gs] && danger[gs].data && now - danger[gs].at < 30 * 60e3));
    if (!need.length) return;
    need.forEach((gs) => pending.add(gs));
    const me = (document.querySelector('meta[name="ogame-player-id"]') || {}).content || '';
    const ally = (document.querySelector('meta[name="ogame-alliance-id"]') || {}).content || '';
    const path = '/api/v1/orion-danger?host=' + encodeURIComponent(host) + '&cs=' + encodeURIComponent(need.join(','))
      + '&range=' + CFG.range + '&top=' + CFG.top + '&me=' + encodeURIComponent(me) + '&ally=' + encodeURIComponent(ally);
    const res = await new Promise((ok) => { try { api.runtime.sendMessage({ type: 'api', path }, (r) => ok(r || { ok: false })); } catch (e) { ok({ ok: false }); } });
    need.forEach((gs) => {
      pending.delete(gs);
      const x = res.ok && res.data && res.data.systems && res.data.systems[gs];
      danger[gs] = x ? { at: Date.now(), data: x } : { at: Date.now(), error: res.ok ? 'Univers non suivi par Radar Galactique.' : 'Radar Galactique injoignable.' };
    });
    document.querySelectorAll('.radar-orion-danger').forEach(paintDanger);
  }

  // ---------- Scanner ----------
  function scanner() {
    const cards = [...document.querySelectorAll('.scannerResultCard')];
    if (!cards.length) return false;
    const want = [];
    cards.forEach((card, i) => {
      if (card.dataset.radarIdx == null) card.dataset.radarIdx = i;
      const link = card.querySelector('.scannerResultRow:not(.header) a[href*="component=galaxy"]');
      const m = link && /\[?(\d+):(\d+):(\d+)\]?/.exec(link.textContent);
      const gs = m ? m[1] + ':' + m[2] : '';
      const costCell = [...card.querySelectorAll('.scannerResultRow:not(.header) .cell')].find((c) => c.querySelector('lithium-icon'));
      const rw = rewards(card.querySelector('.scannerResultRewardsList') || card);
      const cost = liCost(costCell);
      card.dataset.radarMsu = rw.msu;
      card.dataset.radarRatio = cost > 0 ? rw.msu / cost : 0;
      card.dataset.radarDelivery = card.querySelector('.scannerResultRow:not(.header) .scannerResultTypeIcon.delivery') ? 1 : 0;
      const head = card.querySelector('.scannerResultTitleContainer') || card.querySelector('.scannerResultTitle');
      if (!head) return;
      // Bandeau Radar sous le titre : rentabilité en grand, détail, danger à droite
      let strip = card.querySelector(':scope .radar-orion-strip');
      if (!strip) { strip = document.createElement('div'); strip.className = 'radar-orion-strip'; head.after(strip); }
      const key = [rw.msu, cost, liProd, CFG.target, hyper].join('|');
      if (strip.dataset.radarKey !== key && on('orion.value')) {
        strip.querySelectorAll('.radar-orion-big, .radar-orion-sub').forEach((n) => n.remove());
        const ratio = cost > 0 && rw.msu > 0 ? rw.msu / cost : 0;
        const lvl = !ratio ? 'unknown' : CFG.target > 0 ? (ratio >= CFG.target ? 'ok' : ratio >= CFG.target / 2 ? 'mid' : 'low') : 'ok';
        const big = document.createElement('span'); big.className = 'radar-orion-big radar-orion-' + lvl;
        big.textContent = ratio ? ratio.toFixed(1).replace('.', ',') + ' MSU/Li' : '— MSU/Li';
        const sub = document.createElement('span'); sub.className = 'radar-orion-sub';
        sub.textContent = fmt(rw.msu) + ' MSU pour ' + fmt(cost) + ' Li' + (liProd > 0 && cost > 0 ? ' · ' + hours(cost / liProd) + ' de production' : '') + (rw.other.length ? ' · ＋ ' + rw.other.join(', ') : '');
        big.title = sub.title = valueBadge(rw.msu, cost, rw.other).title;
        strip.prepend(big, sub);
        // Livraison : transporteurs pour tout ramener (capacité avec ton hyperespace)
        if (+card.dataset.radarDelivery && rw.raw > 0 && window.RadarCalc) {
          const gt = window.RadarCalc.transportersNeeded(rw.raw, 203, hyper), pt = window.RadarCalc.transportersNeeded(rw.raw, 202, hyper);
          const tr = document.createElement('span'); tr.className = 'radar-orion-sub radar-orion-cargo';
          tr.textContent = '🚚 ' + fmt(gt) + ' GT ou ' + fmt(pt) + ' PT';
          tr.title = 'Transporteurs pour ramener ' + fmt(rw.raw) + ' de ressources' + (hyper ? ' (fret +' + (hyper * 5) + ' % avec hyperespace ' + hyper + ')' : ' (sans bonus d\'hyperespace connu : ouvre la page Recherche ou Empire)') + '. Seuls les transporteurs reçoivent la récompense.';
          sub.after(tr);
        }
        strip.dataset.radarKey = key;
      }
      if (gs && on('orion.danger') && !strip.querySelector('.radar-orion-danger')) strip.appendChild(dangerBadge(gs));
      if (gs) want.push(gs);
    });
    if (on('orion.value')) { sortBar(cards[0].parentElement); sortCards(cards[0].parentElement); learnScans(cards); }
    loadDanger([...new Set(want)]);
    rememberScanned(cards);
    return true;
  }
  /**
   * Anomalies trouvées par le scanner : ajoutées au répertoire des anomalies (même s'il n'y a pas eu de passage en galaxie),
   * pour la surveillance « planète apparue devant une anomalie libre ». Leur état (libre ou non) sera établi au premier
   * passage en galaxie ou à la première relecture en arrière-plan.
   */
  let scannedKey = '';
  function rememberScanned(cards) {
    const found = {};
    cards.forEach((card) => {
      const link = card.querySelector('.scannerResultRow:not(.header) a[href*="component=galaxy"]');
      const m = link && /\[?(\d+):(\d+):(\d+)\]?/.exec(link.textContent);
      if (!m) return;
      const title = card.querySelector('.scannerResultTitle');
      const lv = /(\d+)/.exec((card.querySelector('.anomalyLevel, [class*="anomalyLevel"]') || {}).textContent || '');
      found[m[1] + ':' + m[2] + ':' + m[3]] = { name: title ? title.textContent.trim().slice(0, 40) : '', lvl: lv ? +lv[1] : 0 };
    });
    const key = Object.keys(found).sort().join('|');
    if (!key || key === scannedKey) return;
    scannedKey = key;
    api.storage.local.get('anomalyDir').then((st) => {
      const all = st.anomalyDir || {}, mine = Object.assign({}, all[host]);
      let changed = false;
      for (const k in found) {
        if (mine[k]) continue;   // déjà connue (vue en galaxie) : on garde ce qu'on sait
        mine[k] = { t: Date.now(), lvl: found[k].lvl, lc: '', pvp: false, stars: 0, name: found[k].name, exp: null, act: '', src: 'scanner' };
        changed = true;
      }
      if (changed) { all[host] = mine; api.storage.local.set({ anomalyDir: all }); }
    });
  }
  /**
   * Seuil conseillé du scanner : chaque résultat vu (coordonnées + coût) est retenu avec son MSU par lithium (400 derniers,
   * dans le navigateur). Le seuil est le meilleur quart de tes scans : au-dessus, l'anomalie fait partie de tes meilleures
   * trouvailles ; en dessous, un nouveau scan a trois chances sur quatre de ne pas faire mieux… ni pire que la moyenne.
   * Chaque carte reçoit son rang parmi tes scans (« top 10 % »).
   */
  let scanHist = null, histKey = '';
  function learnScans(cards) {
    const fresh = cards.map((c) => {
      const link = c.querySelector('.scannerResultRow:not(.header) a[href*="component=galaxy"]');
      const m = link && /(\d+:\d+:\d+)/.exec(link.textContent);
      return m && +c.dataset.radarRatio > 0 ? { k: m[1] + '|' + Math.round(+c.dataset.radarMsu), r: +c.dataset.radarRatio, c } : null;
    }).filter(Boolean);
    const key = fresh.map((x) => x.k).join(',');
    const apply = () => {
      const rs = scanHist.map((x) => x.r).sort((a, b) => a - b);
      const q = (p) => rs.length ? rs[Math.min(rs.length - 1, Math.floor(rs.length * p))] : 0;
      THR = rs.length >= 8 ? { p75: q(0.75), p50: q(0.5), p90: q(0.9), n: rs.length } : null;
      fresh.forEach((x) => {
        const strip = x.c.querySelector('.radar-orion-strip'); if (!strip) return;
        let b = strip.querySelector('.radar-orion-rank');
        if (!THR) { if (b) b.remove(); return; }
        const below = rs.filter((v) => v < x.r).length, top = Math.max(1, Math.round(100 * (1 - below / rs.length)));
        if (!b) { b = document.createElement('span'); b.className = 'radar-orion-sub radar-orion-rank'; const big = strip.querySelector('.radar-orion-big'); if (big && big.nextSibling) big.nextSibling.after(b); else strip.appendChild(b); }
        b.textContent = top <= 50 ? 'top ' + top + ' %' : 'sous la médiane';
        b.classList.toggle('good', x.r >= THR.p75);
        b.title = 'Parmi tes ' + rs.length + ' derniers résultats de scan : ' + (top <= 50 ? 'dans les ' + top + ' % meilleurs' : 'moins bon que la moitié') + ' (MSU par lithium). Seuil conseillé : ' + THR.p75.toFixed(1).replace('.', ',') + '.';
      });
      paintThreshold();
    };
    if (scanHist && key === histKey) { apply(); return; }
    histKey = key;
    api.storage.local.get('orionScanHist').then((o) => {
      const all = o.orionScanHist || {};
      const list = (all[host] || []).filter((x) => x && x.k);
      const seen = new Set(list.map((x) => x.k));
      let added = 0;
      fresh.forEach((x) => { if (!seen.has(x.k)) { list.push({ k: x.k, r: Math.round(x.r * 100) / 100, t: Date.now() }); seen.add(x.k); added++; } });
      scanHist = list.slice(-400);
      if (added) { all[host] = scanHist; api.storage.local.set({ orionScanHist: all }); }
      apply();
    });
  }
  let THR = null;
  function paintThreshold() {
    const bar = document.querySelector('.radar-orion-bar'); if (!bar) return;
    let t = bar.querySelector('.radar-orion-thr');
    if (!THR) { if (t) t.remove(); return; }
    if (!t) { t = document.createElement('span'); t.className = 'radar-orion-thr'; const opts = bar.querySelector('.radar-orion-opts'); if (opts) opts.before(t); else bar.appendChild(t); }
    const v = THR.p75.toFixed(1).replace('.', ',');
    t.textContent = '';
    const lb = document.createElement('span'); lb.textContent = 'Seuil conseillé '; const b = document.createElement('b'); b.textContent = v + ' MSU/Li';
    t.append(lb, b);
    t.title = 'Meilleur quart de tes ' + THR.n + ' derniers résultats de scan (médiane ' + THR.p50.toFixed(1).replace('.', ',') + ', top 10 % à ' + THR.p90.toFixed(1).replace('.', ',') + '). Accepte au-dessus, rescanne en dessous si ton lithium le permet.';
    if (Math.abs((CFG.target || 0) - THR.p75) > 0.05) {
      const use = document.createElement('button'); use.type = 'button'; use.className = 'radar-orion-chip'; use.textContent = 'Utiliser';
      use.title = 'Colorer les résultats avec ce seuil (vert au-dessus)';
      use.onclick = () => { CFG.target = Math.round(THR.p75 * 10) / 10; save(); const i = bar.querySelector('.radar-orion-opts input'); if (i) i.value = CFG.target; run(true); };
      t.append(' ', use);
    }
  }
  function sortBar(parent) {
    if (!parent) return;
    // Barre déjà posée au-dessus des cartes : on la cherche parmi les voisins, pas seulement juste avant (un autre outil
    // peut insérer sa propre barre entre les deux, et on en ajoutait alors une nouvelle à chaque rafraîchissement)
    const host = parent.parentElement;
    const bars = host ? host.querySelectorAll(':scope > .radar-orion-bar') : [];
    if (bars.length) { for (let i = 1; i < bars.length; i++) bars[i].remove(); return; }
    const bar = document.createElement('div');
    bar.className = 'radar-orion-bar';
    const sel = (opts, val, cb) => { const s = document.createElement('select'); opts.forEach(([v, l]) => s.add(new Option(l, v, false, v === val))); s.onchange = () => cb(s.value); return s; };
    const numIn = (label, key, min, max, tip) => {
      const w = document.createElement('label'); w.title = tip; w.append(label + ' ');
      const i = document.createElement('input'); i.type = 'number'; i.min = min; i.max = max; i.value = CFG[key]; i.style.width = '52px';
      i.onchange = () => { CFG[key] = Math.max(min, Math.min(max, +i.value || 0)); save(); if (key !== 'target') { Object.keys(danger).forEach((k) => delete danger[k]); document.querySelectorAll('.radar-orion-danger').forEach(paintDanger); } run(true); };
      w.appendChild(i); return w;
    };
    const t = document.createElement('strong'); t.textContent = 'Radar';
    const seg = document.createElement('div'); seg.className = 'radar-orion-seg'; seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Tri des anomalies');
    [['game', 'Ordre du jeu'], ['ratio', 'MSU / lithium'], ['msu', 'MSU total']].forEach(([v, l]) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = l; b.setAttribute('aria-pressed', String(CFG.sort === v));
      b.onclick = () => { CFG.sort = v; save(); seg.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); sortCards(parent); };
      seg.appendChild(b);
    });
    const first = document.createElement('button'); first.type = 'button'; first.className = 'radar-orion-chip'; first.textContent = 'Livraisons d\'abord'; first.setAttribute('aria-pressed', String(!!CFG.deliveryFirst));
    first.onclick = () => { CFG.deliveryFirst = !CFG.deliveryFirst; first.setAttribute('aria-pressed', String(CFG.deliveryFirst)); save(); sortCards(parent); };
    const opts = document.createElement('details'); opts.className = 'radar-orion-opts';
    const sm = document.createElement('summary'); sm.textContent = 'Réglages'; opts.appendChild(sm);
    const box = document.createElement('div');
    box.append(numIn('Seuil MSU/Li', 'target', 0, 1000, 'MSU par lithium visé : vert au-dessus, orange au-dessus de la moitié, rouge en dessous (0 = sans couleur)'),
      on('orion.danger') ? numIn('Portée (systèmes)', 'range', 0, 50, 'Systèmes regardés de part et d\'autre de l\'anomalie pour le danger') : '',
      on('orion.danger') ? numIn('Top militaire', 'top', 1, 1000, 'Rang militaire à partir duquel un joueur compte comme danger') : '');
    opts.appendChild(box);
    bar.append(t, seg, first, opts);
    if (!liProd) { const h = document.createElement('span'); h.className = 'radar-orion-hint'; h.textContent = 'Ouvre l\'onglet « Production de lithium » une fois pour voir les durées.'; bar.appendChild(h); }
    parent.before(bar);
  }
  function sortCards(parent) {
    if (!parent) return;
    const cards = [...parent.querySelectorAll(':scope > .scannerResultCard')];
    if (cards.length < 2) return;
    const k = CFG.sort;
    const sorted = cards.slice().sort((a, b) => (CFG.deliveryFirst ? (+b.dataset.radarDelivery) - (+a.dataset.radarDelivery) : 0)
      || (k === 'ratio' ? (+b.dataset.radarRatio) - (+a.dataset.radarRatio) : k === 'msu' ? (+b.dataset.radarMsu) - (+a.dataset.radarMsu) : 0)
      || (+a.dataset.radarIdx) - (+b.dataset.radarIdx));
    if (sorted.every((c, i) => c === cards[i])) return;
    sorted.forEach((c) => parent.appendChild(c));
  }

  // ---------- Missions en cours ----------
  function missions() {
    const ms = [...document.querySelectorAll('.anomalyMission')];
    if (!ms.length) return false;
    const want = [];
    ms.forEach((m) => {
      let sub = m.querySelector('.missionDetailsSubtitle');
      if (!sub) return;
      const coords = m.querySelector('.feDest .feCoords');
      let mm = coords && /\[?(\d+):(\d+):(\d+)\]?/.exec(coords.textContent);
      if (!mm) {
        // Secours : coordonnées lues dans le trajet (départ, puis anomalie)
        const all = [...((m.querySelector('.missionRoute') || m).textContent.matchAll(/\b(\d{1,2}):(\d{1,3}):(\d{1,2})\b/g))];
        mm = all.length >= 2 ? all[1] : all[0] || null;
      }
      const gs = mm ? mm[1] + ':' + mm[2] : '';
      const rw = rewards(m.querySelector('.possibleRewardsList') || document.createElement('div'));
      const won = rewards(m.querySelector('.rewardsCell') || document.createElement('div'));
      // Mission en cours : ce qui compte, c'est ce qui est déjà gagné face au coût de récupération affiché sur le bouton
      const claimBtn = m.querySelector('.collectRewards .btnSub');
      const claim = claimBtn ? num((claimBtn.textContent.split(':').pop() || '')) : 0;
      const cost = claim || liCost(m.querySelector('.rewardCostsValue'));
      const key = [rw.msu, won.msu, cost, liProd, CFG.target].join('|');
      // Encadré dans l'espace vide à gauche de « Récupérer les récompenses » (sinon au-dessus du trajet)
      let line = m.querySelector(':scope .radar-orion-panel');
      if (!line) {
        line = document.createElement('div'); line.className = 'radar-orion-panel';
        const left = m.querySelector('.missionActionBar .actionLeft');
        if (left) left.appendChild(line); else if (m.querySelector('.missionRoute')) m.querySelector('.missionRoute').before(line); else sub.after(line);
      }
      fitPanel(m, line);
      if (line.dataset.radarKey !== key && on('orion.value')) {
        line.querySelectorAll('.radar-orion-big, .radar-orion-sub').forEach((n) => n.remove());
        const base = won.msu > 0 ? won : rw;
        const ratio = cost > 0 && base.msu > 0 ? base.msu / cost : 0;
        const lvl = !ratio ? 'unknown' : CFG.target > 0 ? (ratio >= CFG.target ? 'ok' : ratio >= CFG.target / 2 ? 'mid' : 'low') : 'ok';
        const big = document.createElement('div'); big.className = 'radar-orion-big radar-orion-' + lvl;
        big.textContent = ratio ? ratio.toFixed(1).replace('.', ',') + ' MSU/Li' : '— MSU/Li';
        const sub2 = document.createElement('div'); sub2.className = 'radar-orion-sub';
        sub2.textContent = (won.msu > 0 ? 'gagné ' + fmt(won.msu) + ' MSU' : 'possible ' + fmt(rw.msu) + ' MSU') + (liProd > 0 && cost > 0 ? ' · ' + hours(cost / liProd) + ' de Li' : '');
        big.title = sub2.title = (won.msu > 0 ? 'Déjà gagné : ' + fmt(won.msu) + ' MSU' + (won.ships ? ' (dont vaisseaux ' + fmt(won.ships) + ')' : '') + '\n' : '')
          + 'Coût pour récupérer' + (claim ? ' maintenant' : '') + ' : ' + fmt(cost) + ' lithium' + (liProd > 0 ? ' (' + hours(cost / liProd) + ' de ta production)' : '')
          + '\nRécompenses possibles en fin de mission : ' + fmt(rw.msu) + ' MSU' + (rw.other.length ? ' + ' + rw.other.join(', ') : '')
          + '\nValeur : métal 1, cristal 1,5, deutérium 3 ; vaisseaux à leur coût de construction.'
          + (CFG.target > 0 ? '\nCouleur : vert à partir de ' + CFG.target + ' MSU/Li, orange à partir de ' + CFG.target / 2 + ', rouge en dessous (seuil réglable dans le scanner).' : '');
        // Avancement : vagues passées et part des récompenses déjà reçue
        const wv = /(\d+)\s*\/\s*(\d+)/.exec((m.querySelector('.nodeWave') || {}).textContent || '');
        const pct = rw.msu > 0 && won.msu > 0 ? Math.min(100, Math.round(100 * won.msu / rw.msu)) : 0;
        const prog = document.createElement('div'); prog.className = 'radar-orion-sub radar-orion-prog';
        const track = document.createElement('i'); const fill = document.createElement('b'); fill.style.width = pct + '%'; track.appendChild(fill);
        prog.append(track, (wv ? 'vague ' + wv[1] + '/' + wv[2] + ' · ' : '') + pct + ' % reçu');
        prog.title = 'Reçu ' + fmt(won.msu) + ' MSU sur ' + fmt(rw.msu) + ' MSU annoncés' + (wv ? ' · vague ' + wv[1] + ' sur ' + wv[2] : '');
        line.prepend(big, sub2, prog);
        line.dataset.radarKey = key;
      }
      sub = line;
      if (gs && on('orion.danger') && !sub.querySelector(':scope > .radar-orion-danger')) sub.appendChild(dangerBadge(gs));
      if (on('orion.sim')) { simButton(m, sub); fitPanel(m, sub); }
      if (gs) want.push(gs);
    });
    loadDanger([...new Set(want)]);
    if (on('orion.claim')) claimBar(ms); else { const o = document.getElementById('radar-orion-claim'); if (o) o.remove(); }
    return true;
  }

  // ---------- Lithium à payer pour récupérer toutes les missions ----------
  // Par mission : le coût de récompense total (budget en lithium) réparti sur ses vagues, plus ce qui attend déjà
  // d'être récupéré (bouton « Récupérer »). Comparé à ton stock de lithium et à ta production.
  function claimBar(ms) {
    const bar = document.querySelector('.orionLithiumBar');
    if (!bar || !bar.parentElement) return;
    const amountEl = bar.querySelector('.orionLithiumAmount');
    const stock = amountEl ? (parseFloat(amountEl.getAttribute('data-value')) || num(amountEl.textContent)) : 0;
    const capEl = bar.querySelector('.orionLithiumStorageCapacity');
    const cap = capEl ? num((capEl.textContent || '').replace(/^\s*\/\s*/, '')) : 0;
    const prod = liProd > 0 ? liProd : (cap > 0 ? cap / 168 : 0);   // le réservoir vaut une semaine de production
    let total = 0, waves = 0;
    const lines = [];
    ms.forEach((m) => {
      const wv = /(\d+)\s*\/\s*(\d+)/.exec((m.querySelector('.nodeWave') || {}).textContent || '');
      const all = wv ? +wv[2] : 0, cur = wv ? +wv[1] : 0;
      const budgetEl = m.querySelector('.rewardCostsValue');
      const budget = budgetEl ? (num(budgetEl.getAttribute('data-tooltip-title')) || num(budgetEl.textContent)) : 0;
      const btn = m.querySelector('.collectRewards .btnSub');
      const pending = btn ? num((btn.textContent.split(':').pop() || '')) : 0;
      const per = all > 0 && budget > 0 ? budget / all : 0;
      const left = all > 0 ? Math.max(0, all - cur + 1) : 0;
      const need = pending + left * per;
      if (need <= 0) return;
      total += need; waves += left;
      const name = ((m.querySelector('.missionNameText') || {}).textContent || 'Mission').trim();
      const lvl = ((m.querySelector('.missionLevel') || {}).textContent || '').replace(/\D/g, '');
      lines.push(name + (lvl ? ' (niv. ' + lvl + ')' : '') + ' · ' + left + '/' + all + ' vague' + (left > 1 ? 's' : '') + (pending ? ' · ' + fmt(pending) + ' à récupérer' : '') + ' : ' + fmt(need) + ' Li');
    });
    let el = document.getElementById('radar-orion-claim');
    if (total <= 0) { if (el) el.remove(); return; }
    const short = stock - total;
    const key = [Math.round(total), Math.round(stock / 1e5), waves, Math.round(prod)].join('|');
    if (!el) { el = document.createElement('div'); el.id = 'radar-orion-claim'; bar.parentElement.insertBefore(el, bar.nextSibling); }
    if (el.dataset.k === key) return;
    el.dataset.k = key;
    el.className = short < 0 ? 'is-short' : 'is-ok';
    el.textContent = '';
    const sp = (cls, txt) => { const x = document.createElement('span'); x.className = cls; x.textContent = txt; return x; };
    el.append(sp('lb', 'Lithium pour tout récupérer (' + waves + ' vague' + (waves > 1 ? 's' : '') + ')'), sp('v', fmt(total)));
    el.append(sp('sep', '·'));
    if (short < 0) el.append(sp('st', 'Il manque ' + fmt(-short) + (prod > 0 ? ' (' + hours(-short / prod) + ' de production)' : '')));
    else el.append(sp('st ok', '✓ Couvert (+' + fmt(short) + ')'));
    el.title = lines.join('\n') + '\n\nTotal : ' + fmt(total) + ' Li · stock ' + fmt(stock) + ' Li' + (prod > 0 ? ' · production ' + fmt(prod) + ' Li/h' + (liProd > 0 ? '' : ' (estimée : réservoir ÷ 168 h)') : '')
      + '\nPar mission : coût de récompense réparti sur ses vagues, plus ce qui attend d\'être récupéré.';
  }

  // ---------- Simulation des vagues d'une mission acceptée ----------
  // Le jeu donne, pour chaque vague annoncée, un export « API » (bouton clé) dans l'infobulle : on les lit tous et on
  // ouvre le simulateur d'anomalie de Radar avec ces vagues. Un clic = une action (ouvrir l'onglet) ; rien n'est envoyé.
  let SITE = 'https://radargalactique.com';
  api.storage.local.get('settings', (st) => { if (st && st.settings && st.settings.server) SITE = String(st.settings.server).replace(/\/$/, ''); });
  function waveApis(m) {
    const out = [];
    m.querySelectorAll('.waveApiButton').forEach((b) => {
      const raw = b.getAttribute('data-tooltip-title') || b.getAttribute('title') || '';
      const mm = /value=(['"])([\s\S]*?)\1/.exec(raw);
      if (!mm) return;
      const txt = mm[2].replace(/&quot;/g, '"').replace(/&amp;/g, '&');
      try { const o = JSON.parse(txt); if (o && o.ships) out.push(o); } catch (e) { /* export illisible */ }
    });
    return out;
  }
  function simButton(m, into) {
    const apis = waveApis(m);
    let b = into.querySelector(':scope > .radar-orion-sim');
    if (!apis.length) { if (b) b.remove(); return; }
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.className = 'radar-orion-sim';
      b.addEventListener('click', (e) => {
        e.preventDefault(); e.stopPropagation();
        // Simulateur dans le jeu (fenêtre Radar) ; sinon le simulateur du site
        if (window.RadarAnomSim) {
          const q = (sel) => ((m.querySelector(sel) || {}).textContent || '').replace(/\s+/g, ' ').trim();
          const co = /\[?(\d+:\d+:\d+)\]?/.exec(q('.feDest .feCoords') || q('.missionRoute'));
          window.RadarAnomSim.open(m, { title: q('.missionNameText'), level: (q('.missionLevel').match(/\d+/) || [''])[0], stars: m.querySelectorAll('.missionDifficultyStars img').length,
            pvp: m.querySelector('.titleTypeIcon.pvp') ? 'PvP' : m.querySelector('.titleTypeIcon.pve') ? 'PvE' : '', coords: co ? co[1] : '', site: SITE });
          return;
        }
        const list = waveApis(m).map((o) => ({ researches: o.researches, ships: o.ships, defenses: o.defenses }));
        if (list.length) window.open(SITE + '/outils/anomalie#vagues=' + encodeURIComponent(JSON.stringify(list)), '_blank', 'noopener');
      });
      into.appendChild(b);
    }
    b.textContent = '⚔ ' + apis.length + ' vague' + (apis.length > 1 ? 's' : '');
    b.title = 'Simuler les ' + apis.length + ' vague' + (apis.length > 1 ? 's' : '') + ' annoncée' + (apis.length > 1 ? 's' : '') + ' : ouvre le simulateur d\'anomalie de Radar avec les vagues annoncées (compositions et technologies) ; ta flotte se règle sur le site.';
  }

  /** Mission avec beaucoup de boutons (rappels, renfort) : l'encadré quitte la barre et passe en bandeau au-dessus, sans rien pousser hors du cadre. */
  function fitPanel(m, line) {
    requestAnimationFrame(() => {
      const bar = m.querySelector('.missionActionBar');
      if (!bar || !line.isConnected) return;
      if (line.classList.contains('radar-orion-wide')) return;
      const right = bar.getBoundingClientRect().right;
      // Trop de boutons, ou l'encadré chevauche un bouton du jeu (« Récupérer les récompenses », rappels…)
      const lr = line.getBoundingClientRect();
      const clash = [...bar.querySelectorAll('a, button, .btn_blue, .btnSub, .collectRewards')].some((x) => {
        if (line.contains(x)) return false;
        const r = x.getBoundingClientRect();
        return r.width > 0 && r.left < lr.right - 1 && r.right > lr.left + 1 && r.top < lr.bottom - 1 && r.bottom > lr.top + 1;
      });
      const over = clash || bar.scrollWidth > bar.clientWidth + 2 || [...bar.querySelectorAll('a, button, .btn_blue, .btnSub')].some((x) => x.getBoundingClientRect().right > right + 1);
      if (over) { line.classList.add('radar-orion-wide'); bar.before(line); }
    });
  }

  // ---------- Production de lithium ----------
  function lithiumProd() {
    const cell = document.querySelector('.spaceObjectLithiumConversionOverviewTableRow.footer .cell.lithium');
    if (!cell) return;
    const v = num(cell.textContent);
    if (v > 0 && v !== liProd) { liProd = v; api.storage.local.get('orionLiProd').then((o) => { const all = o.orionLiProd || {}; all[host] = { v, at: Date.now() }; api.storage.local.set({ orionLiProd: all }); }); }
  }

  function save() { api.storage.local.get('orionCfg').then((o) => { const all = o.orionCfg || {}; all[host] = CFG; api.storage.local.set({ orionCfg: all }); }); }

  let timer = 0;
  function run(force) {
    if (force) document.querySelectorAll('[data-radar-key]').forEach((n) => { delete n.dataset.radarKey; });
    if (!on('orion.value') && !on('orion.danger')) { document.querySelectorAll('.radar-orion-val, .radar-orion-danger, .radar-orion-box, .radar-orion-bar').forEach((n) => n.remove()); return; }
    lithiumProd();
    scanner();
    missions();
  }
  function schedule() { clearTimeout(timer); timer = setTimeout(run, 300); }

  const css = document.createElement('style');
  css.textContent = `
    .radar-orion-val,.radar-orion-danger{display:inline-block;margin-left:6px;padding:0 6px;border-radius:3px;font:700 11px/17px Verdana,Arial,sans-serif;white-space:nowrap;vertical-align:middle;cursor:help;border:1px solid #3a4a5c;background:#0d1620;color:#cfe3f5}
    .radar-orion-ok{color:#5fe08a;border-color:#2f7a48}.radar-orion-mid{color:#ffb84d;border-color:#8a6420}.radar-orion-low{color:#ff6b6b;border-color:#8a2f2f}
    #radar-orion-claim{display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap;margin:6px 12px 8px;padding:6px 14px;border-radius:6px;font:700 12px/18px Verdana,Arial,sans-serif;color:#dfe7f2;background:linear-gradient(90deg,rgba(40,28,8,.9),rgba(22,16,6,.9));border:1px solid #c98a1e;box-shadow:0 0 10px rgba(245,181,68,.15);cursor:help}#radar-orion-claim .v{color:#7fc8ff}#radar-orion-claim .st{color:#ffb84d}#radar-orion-claim .st.ok{color:#5fe08a}#radar-orion-claim.is-ok{border-color:#2f7a48;background:linear-gradient(90deg,rgba(10,32,20,.9),rgba(8,20,14,.9))}#radar-orion-claim .sep{color:#6b7a8c}.radar-orion-sim{display:inline-block;margin-left:6px;padding:0 8px;border-radius:3px;font:700 11px/19px Verdana,Arial,sans-serif;white-space:nowrap;vertical-align:middle;cursor:pointer;border:1px solid #2f6fb0;background:#0f2742;color:#cfe3f5}.radar-orion-sim:hover{background:#17385e}.radar-orion-danger{cursor:pointer}.radar-orion-safe{color:#5fe08a;border-color:#2f7a48}.radar-orion-warning{color:#ffb84d;border-color:#8a6420}.radar-orion-dangerous{color:#fff;background:#8a1f1f;border-color:#c43a3a}.radar-orion-unknown{color:#8aa0b5}
    .radar-orion-box{white-space:pre-wrap;margin:6px 0;padding:6px 8px;background:#0d1620;border:1px solid #3a4a5c;border-radius:4px;color:#cfe3f5;font:11px/1.45 Verdana,Arial,sans-serif;text-align:left}
    .radar-orion-bar{position:relative;z-index:40;display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;margin:8px 0 10px;padding:8px 10px;background:#0f1922;border:1px solid #1f2e3e;border-radius:10px;color:#cfdbe7;font:12px Inter,"Segoe UI",system-ui,Arial,sans-serif}
    .radar-orion-bar strong{color:#6cb4ff;letter-spacing:.04em}
    .radar-orion-seg{display:inline-flex;padding:2px;border-radius:8px;background:#0b121a;border:1px solid #23344a}
    .radar-orion-seg button,.radar-orion-chip{height:26px;padding:0 11px;border:0;border-radius:6px;background:transparent;color:#9fb2c4;font:600 12px Inter,"Segoe UI",system-ui,Arial,sans-serif;cursor:pointer;transition:background .15s,color .15s}
    .radar-orion-seg button:hover,.radar-orion-chip:hover{color:#fff}
    .radar-orion-seg button[aria-pressed="true"]{background:#ff9600;color:#16100a}
    .radar-orion-chip{border:1px solid #2a3b4e;background:#152230}.radar-orion-chip[aria-pressed="true"]{border-color:#ff9600;background:#2a2312;color:#ffd08a}
    .radar-orion-thr{display:inline-flex;align-items:center;gap:4px;padding:0 10px;height:26px;border-radius:6px;background:rgba(70,212,131,.08);border:1px solid rgba(70,212,131,.3);color:#9fb2c4;font:600 12px Inter,"Segoe UI",system-ui,Arial,sans-serif}.radar-orion-thr b{color:#6fe09a}.radar-orion-thr .radar-orion-chip{height:20px;padding:0 8px;font-size:11px}
    .radar-orion-prog{display:inline-flex;align-items:center;gap:6px}.radar-orion-prog i{display:inline-block;width:54px;height:5px;border-radius:3px;background:#1b2838;overflow:hidden}.radar-orion-prog b{display:block;height:100%;background:linear-gradient(90deg,#ff9600,#ffc65c)}
    .radar-orion-rank{padding:1px 7px;border-radius:6px;background:#152230;border:1px solid #2a3b4e}.radar-orion-rank.good{color:#6fe09a;border-color:rgba(70,212,131,.45);background:rgba(70,212,131,.08)}
    .radar-orion-opts{margin-left:auto;position:relative}.radar-orion-opts summary{cursor:pointer;list-style:none;color:#9fb2c4;padding:4px 8px;border-radius:6px}.radar-orion-opts summary:hover{color:#fff;background:#152230}.radar-orion-opts summary::-webkit-details-marker{display:none}
    .radar-orion-opts > div{position:absolute;right:0;top:calc(100% + 6px);z-index:30;display:grid;gap:8px;padding:10px 12px;background:#0f1922;border:1px solid #2a3b4e;border-radius:10px;box-shadow:0 12px 30px rgba(0,0,0,.5);white-space:nowrap}
    .radar-orion-opts label{display:flex;justify-content:space-between;gap:12px;align-items:center}
    .radar-orion-bar input[type=number]{height:26px;background:#0b121a;color:#e8f1fa;border:1px solid #2a3b4e;border-radius:6px;font-size:12px;padding:0 6px}
    .radar-orion-strip{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;margin:6px 0 4px;padding:8px 12px;background:linear-gradient(90deg,#141e2a,#0f1821);border:1px solid #1f2e3e;border-radius:10px;font-family:Inter,"Segoe UI",system-ui,Arial,sans-serif}
    .radar-orion-strip .radar-orion-cargo{color:#ffc77a;font-weight:700}.radar-orion-strip .radar-orion-big{font-size:15px}.radar-orion-strip .radar-orion-sub{font-size:11px}.radar-orion-strip .radar-orion-danger{margin-left:auto}
    .radar-orion-hint{color:#8aa0b5;font-style:italic}
    .radar-orion-panel{display:inline-flex;flex-direction:column;align-items:center;gap:2px;min-width:150px;padding:4px 10px;background:linear-gradient(#141e28,#0b121a);border:1px solid #2c3b4b;border-radius:4px;font-family:Verdana,Arial,sans-serif;text-align:center;line-height:1.2}
    .radar-orion-big{font-weight:700;font-size:13px;cursor:help}.radar-orion-big.radar-orion-unknown{color:#8aa0b5}
    .radar-orion-sub{color:#8aa0b5;font-size:10px;cursor:help;white-space:nowrap}
    .radar-orion-panel .radar-orion-danger{margin:2px 0 0;font-size:10px;line-height:15px}
    .missionActionBar .actionLeft:has(.radar-orion-panel){display:flex;align-items:center;justify-content:center;min-width:0}
    .radar-orion-panel.radar-orion-wide{display:flex;flex-direction:row;flex-wrap:wrap;justify-content:center;align-items:center;gap:4px 12px;width:fit-content;max-width:calc(100% - 20px);margin:4px auto 6px;min-width:0}
    .radar-orion-panel.radar-orion-wide .radar-orion-danger{margin:0}`;
  (document.head || document.documentElement).appendChild(css);

  api.storage.local.get(['inPageUI', 'orionCfg', 'orionLiProd', 'myAccount', 'empire']).then((o) => {
    // Hyperespace (114) : bonus de capacité de fret des transporteurs
    const acc = ((o.myAccount || {})[host] || {}).tech || {};
    hyper = +(acc[114] != null ? acc[114] : (() => { const lv = (((o.empire || {})[host] || {}).levels) || {}; for (const k in lv) if (lv[k][114] != null) return lv[k][114]; return 0; })()) || 0;
    UI = o.inPageUI || {};
    CFG = Object.assign(CFG, (o.orionCfg || {})[host] || {});
    liProd = ((o.orionLiProd || {})[host] || {}).v || 0;
    run();
    // Les onglets d'Orion changent sans rechargement ; les comptes à rebours bougent chaque seconde (filtrés)
    new MutationObserver((list) => {
      // Comptes à rebours (missions, liste des événements, horloge) : ignorés
      if (list.every((r) => r.target.nodeType === 1 && (r.target.closest('.missionCountdown, .orionLithiumAmount, .radar-orion-bar, .radar-orion-box, #eventboxContent, #eventContent, .countDown, .countdown, #bar, .OGameClock') || [...r.addedNodes].every((n) => n.nodeType === 3 || (n.nodeType === 1 && /radar-orion/.test(n.className || '')))))) return;
      schedule();
    }).observe(document.body, { childList: true, subtree: true });
  });
  api.storage.onChanged.addListener((ch) => {
    if (ch.inPageUI) { UI = ch.inPageUI.newValue || {}; run(true); }
  });
})();
