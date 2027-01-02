/*
 * Lecture des pages d'OGame, en lecture seule.
 * Le jeu change parfois sa mise en page : chaque lecteur cherche d'abord les balises <meta> officielles,
 * puis le texte visible. En cas d'échec, le panneau propose de coller le texte du rapport.
 */
(function (root) {
  'use strict';

  /** Nombre OGame : « 1.842.000 », « 1,84M », « 912k », « 1.2Md ». */
  function num(s) {
    if (s == null) return 0;
    s = String(s).trim().replace(/\s/g, '');
    const m = /^([\d.,]+)\s*(k|m|mn|md|bn|b)?$/i.exec(s);
    if (!m) return 0;
    let n = m[1];
    const unit = (m[2] || '').toLowerCase();
    if (unit) {
      n = parseFloat(n.replace(/\./g, '').replace(',', '.')) || parseFloat(n) || 0;
      // « 1.84M » : point décimal à l'anglaise
      if (/^\d+\.\d{1,2}$/.test(m[1])) n = parseFloat(m[1]);
      const mult = unit === 'k' ? 1e3 : (unit === 'm' || unit === 'mn') ? 1e6 : 1e9;
      return Math.round(n * mult);
    }
    return parseInt(n.replace(/[.,]/g, ''), 10) || 0;
  }

  function meta(name) {
    const el = document.querySelector('meta[name="' + name + '"]');
    return el ? el.getAttribute('content') : null;
  }

  /** Contexte de la page : univers, joueur, planète active (balises meta du jeu). */
  function context() {
    return {
      host: location.host,
      playerId: meta('ogame-player-id'),
      playerName: meta('ogame-player-name'),
      allianceTag: meta('ogame-alliance-tag'),
      coords: meta('ogame-planet-coordinates'),
      planetName: meta('ogame-planet-name'),
      planetType: meta('ogame-planet-type'),
      fleetSpeedWar: parseInt(meta('ogame-universe-speed-fleet-war') || meta('ogame-universe-speed-fleet') || '0', 10) || null,
      page: new URLSearchParams(location.search).get('page') || ''
    };
  }

  const RES = {
    metal: /(m[ée]tal|metal)\s*:?\s*([\d.,]+\s*(?:k|mn?|md|bn?)?)/i,
    crystal: /(cristal|crystal)\s*:?\s*([\d.,]+\s*(?:k|mn?|md|bn?)?)/i,
    deuterium: /(deut[ée]rium)\s*:?\s*([\d.,]+\s*(?:k|mn?|md|bn?)?)/i
  };

  const SPY_TITLE = /rapport d['’`´]espionnage|espionage report|spionagebericht|informe de espionaje|rapporto di spionaggio|relat[óo]rio de espionagem/i;

  /**
   * Rapport d'espionnage à partir de son texte visible (copié depuis le jeu ou lu dans la page).
   * @return {null|{coords,moon,player,metal,crystal,deuterium,fleet,defense,activity}}
   */
  function spyReportFromText(text) {
    if (!text) return null;
    const t = String(text).replace(/\u00a0/g, ' ');
    // Seuls les rapports d'espionnage : leur titre le dit. Un transport, un recyclage ou une « action d'espionnage »
    // (quelqu'un t'espionne) parlent aussi de métal ou d'espionnage, mais ne sont pas des rapports.
    if (!SPY_TITLE.test(t) || /action d['’`´]espionnage|espionage action|spionageaktion|acci[óo]n de espionaje/i.test(t.slice(0, 160))) return null;
    const c = /\[?(\d{1,2}):(\d{1,3}):(\d{1,2})\]?/.exec(t);
    const r = { coords: c ? c[1] + ':' + c[2] + ':' + c[3] : null, moon: /\blune\b|\bmoon\b/i.test(t.slice(0, 200)) };
    for (const k in RES) { const m = RES[k].exec(t); r[k] = m ? num(m[2]) : 0; }
    const p = /(joueur|player)\s*:?\s*([^\n(]+?)\s*(\(|\n|$)/i.exec(t);
    r.player = p ? p[2].trim().slice(0, 40) : null;
    const act = /(activit[ée]|activity)\s*:?\s*(\d{1,2})/i.exec(t);
    r.activity = act ? parseInt(act[2], 10) : null;
    r.fleet = /(flottes?|fleets?)\s*:?\s*(0|aucun|none)\b/i.test(t) ? 0 : null;
    r.defense = /(d[ée]fenses?)\s*:?\s*(0|aucun|none)\b/i.test(t) ? 0 : null;
    if (!r.metal && !r.crystal && !r.deuterium) return null;
    // Unités et technologies quand le rapport détaillé est ouvert (lecteur commun avec le site)
    const R = root.RadarReport;
    if (R && R.parseSpy) {
      const S = R.parseSpy(t);
      r.ships = {}; r.defs = {};
      for (const id in S.units) (R.DEFS.includes(+id) ? r.defs : r.ships)[id] = S.units[id];
      r.tech = S.tech || {};
      if (Object.keys(r.ships).length) r.fleet = Object.keys(r.ships).filter((id) => +id !== 212 && +id !== 217).length ? 1 : 0;
      if (Object.keys(r.defs).length) r.defense = 1;
    }
    // Valeurs résumées de la liste des messages (« Flottes : 1.2M », « Défense : 0 »)
    const fv = /(?:flottes?|fleets?|flotten|flotas)\s*:\s*([\d.,]+\s*(?:k|mn?|md|bn?)?)/i.exec(t);
    const dv = /(?:d[ée]fenses?|defen[cs]es?|verteidigung|defensas?)\s*:\s*([\d.,]+\s*(?:k|mn?|md|bn?)?)/i.exec(t);
    r.fleetValue = fv ? num(fv[1]) : null;
    r.defValue = dv ? num(dv[1]) : null;
    if (r.fleetValue === 0 && r.fleet == null) r.fleet = 0;
    if (r.defValue === 0 && r.defense == null) r.defense = 0;
    const lp = /(?:butin|loot|beute|bot[íi]n|pillage)\s*:?\s*(\d{1,3})\s*%/i.exec(t);
    r.lootPct = lp ? Math.min(100, +lp[1]) : null;
    const nm = /(?:rapport d['’]espionnage de|espionage report (?:of|from)|spionagebericht von|informe de espionaje de)\s+(.+?)\s*\[/i.exec(t);
    r.planet = nm ? nm[1].trim().slice(0, 40) : null;
    const d = /(\d{2})\.(\d{2})\.(\d{4})\s+(\d{2}):(\d{2}):(\d{2})/.exec(t);
    r.at = d ? new Date(+d[3], +d[2] - 1, +d[1], +d[4], +d[5], +d[6]).getTime() : Date.now();
    r.inactive = /\(i\)|\(I\)|inactif|inactive/.test(t.slice(0, 400)) || null;
    return r;
  }

  /** Plusieurs rapports dans un même texte (page de messagerie copiée d'un bloc) : un rapport par titre. */
  function spyReportsFromBulkText(text) {
    const t = String(text || '');
    const rx = new RegExp(SPY_TITLE.source, 'gi');
    const starts = [];
    let m;
    while ((m = rx.exec(t))) starts.push(m.index);
    return starts.map((st, i) => spyReportFromText(t.slice(st, starts[i + 1] || t.length))).filter((r) => r && r.coords)
      .map((r) => Object.assign(r, { msgId: 'colle:' + r.coords + ':' + r.at }));
  }

  /**
   * Rapport d'espionnage depuis le bloc caché que le jeu joint à chaque message (.rawMessageData).
   * Relevé sur la vraie messagerie (décembre 2026) : data-raw-coordinates, -timestamp, -playername, -metal, -crystal,
   * -deuterium, -loot, -activity, -fleetvalue, -defensevalue, -fleet et -defense (JSON par unité), -hiddenships /
   * -hiddendef = « 1 » quand les sondes n'ont pas suffi, -targetplanettype (3 = lune), -playerstatus, -hashcode (clé sr-).
   * Les alertes « flotte étrangère repérée » n'ont pas de data-raw-hiddendef : elles sont ignorées.
   */
  function spyReportFromRaw(raw, container) {
    const a = (k) => raw.getAttribute('data-raw-' + k);
    const coords = String(a('coordinates') || '').trim();
    const ts = +a('timestamp');
    if (!/^\d+:\d+:\d+$/.test(coords) || !ts) return null;
    const n = (k) => { const v = a(k); return v == null || v === '' || v === '-' ? null : +String(v).replace(/[^\d.-]/g, ''); };
    const units = (hiddenKey, key) => {
      if (a(hiddenKey) === '1') return null;
      let o = null; try { o = JSON.parse(a(key) || 'null'); } catch (e) { o = null; }
      if (!o || typeof o !== 'object') return a(key) == null ? null : {};
      const r = {};
      for (const id in o) if (/^\d+$/.test(id) && +o[id] > 0 && +id < 500) r[id] = Math.round(+o[id]);
      return r;
    };
    if (n('metal') == null && n('crystal') == null) return null;
    let status = []; try { status = JSON.parse(a('playerstatus') || '[]'); } catch (e) {}
    const ships = units('hiddenships', 'fleet'), defs = units('hiddendef', 'defense');
    const fleetValue = n('fleetvalue'), defValue = n('defensevalue');
    const combatShips = ships && Object.keys(ships).filter((id) => +id !== 212 && +id !== 217 && +id !== 210);
    const act = n('activity');
    const r = {
      coords, moon: a('targetplanettype') === '3', player: (a('playername') || '').slice(0, 40), at: ts * 1000,
      metal: n('metal') || 0, crystal: n('crystal') || 0, deuterium: n('deuterium') || 0, lootPct: n('loot'),
      activity: act != null && act >= 0 ? act : null,
      fleetValue, defValue, ships, defs, tech: {},
      fleet: a('hiddenships') === '1' ? null : (fleetValue === 0 || (combatShips && !combatShips.length) ? 0 : 1),
      defense: a('hiddendef') === '1' ? null : (defValue === 0 || (defs && !Object.keys(defs).length) ? 0 : 1),
      inactive: status.some((x) => /inactive/i.test(x)) || null, honorable: status.includes('honorableTarget') || null,
      apiKey: a('hashcode') || null, playerGameId: a('targetplayerid') || null
    };
    // Lune espionnée : niveau de sa phalange de capteur (42), pour savoir quelles planètes elle peut observer
    if (r.moon) { let b = null; try { b = JSON.parse(a('buildings') || 'null'); } catch (e) { b = null; } if (b && +b[42] > 0) r.phalanx = +b[42]; }
    // Recherches : bloc caché du jeu (armes, bouclier, coque, propulsions…), sinon le texte du rapport détaillé
    let res = null; try { res = a('hiddenresearch') === '1' ? null : JSON.parse(a('research') || 'null'); } catch (e) { res = null; }
    if (res && typeof res === 'object') {
      const M = { 109: 'weapons', 110: 'shield', 111: 'armor', 115: 'combustion', 117: 'impulse', 118: 'hyperspace', 114: 'hyperTech', 106: 'espionage', 108: 'computer', 124: 'astrophysics' };
      for (const id in M) if (res[id] != null) r.tech[M[id]] = +res[id];
    }
    const R = root.RadarReport;
    if (!Object.keys(r.tech).length && R && R.parseSpy && container) { const S = R.parseSpy(container.innerText || container.textContent || ''); r.tech = S.tech || {}; }
    // Classe du joueur espionné (Collecteur, Général, Explorateur)
    let cc = null; try { cc = JSON.parse(a('characterclass') || 'null'); } catch (e) { cc = null; }
    const icon = String((cc && (cc.icon || cc.name)) || a('characterclass') || '').toLowerCase();
    r.cls = /warrior|général|general/.test(icon) ? 'general' : /miner|collect/.test(icon) ? 'collector' : /explorer|explorat|discover/.test(icon) ? 'discoverer' : '';
    return r;
  }

  /** Rapports visibles dans la page des messages (liste et « Plus de détails »). */
  function spyReportsInPage() {
    const out = [], done = new Set();
    document.querySelectorAll('.rawMessageData[data-raw-hiddendef]').forEach((raw) => {
      const el = raw.closest('[data-msg-id]') || raw.closest('.detail_msg, .msg, .overlayDiv, .ui-dialog') || raw.parentElement;
      const r = spyReportFromRaw(raw, el);
      if (!r) return;
      r.msgId = (el.getAttribute && el.getAttribute('data-msg-id')) || r.apiKey || r.coords + ':' + r.at;
      r.el = el;
      if (done.has(el)) return;
      done.add(el);
      out.push(r);
    });
    // Repli sur le texte, pour une messagerie qui n'aurait pas le bloc caché
    document.querySelectorAll('[data-msg-id]').forEach((el) => {
      if (done.has(el) || el.querySelector('.rawMessageData')) return;
      const r = spyReportFromText(el.innerText || el.textContent || '');
      if (r && r.coords) {
        r.msgId = el.getAttribute('data-msg-id'); r.el = el;
        const dateEl = el.querySelector('.msg_date, .date, time');
        const m = dateEl && /(\d{2})\.(\d{2})\.(\d{4})\s+(\d{2}):(\d{2}):(\d{2})/.exec(dateEl.textContent);
        if (m) r.at = new Date(+m[3], +m[2] - 1, +m[1], +m[4], +m[5], +m[6]).getTime();
        out.push(r);
      }
    });
    return out;
  }

  /** Classement d'un message d'expédition (texte visible), pour le journal. */
  function expeditionFromText(text) {
    const t = String(text || '').replace(/\u00a0/g, ' ');
    if (!/exp[ée]dition/i.test(t)) return null;
    const res = {};
    for (const k in RES) { const m = RES[k].exec(t); if (m) res[k] = num(m[2]); }
    let result = 'nothing';
    if (res.metal || res.crystal || res.deuterium) result = 'resources';
    else if (/antimati[èe]re|dark matter/i.test(t)) result = 'darkmatter';
    else if (/pirate|alien|extraterrestre/i.test(t)) result = 'combat';
    else if (/vaisseaux.*(rejoint|trouv)|ships.*(join|found)/i.test(t)) result = 'ships';
    else if (/retard|delay/i.test(t)) result = 'delay';
    else if (/trou noir|black hole|perdu|lost/i.test(t)) result = 'lost';
    const dm = /(antimati[èe]re|dark matter)\s*:?\s*([\d.,]+)/i.exec(t);
    const co = /\[(\d+):(\d+):(\d+)\]/.exec(t);
    return Object.assign({ result, darkmatter: dm ? num(dm[2]) : 0 }, co ? { coords: co[1] + ':' + co[2] + ':' + co[3] } : {}, res);
  }

  /** Expédition (type 41) : résultat, taille, épuisement, ressources, antimatière, vaisseaux, objet, retard — bloc caché du jeu */
  function expeditionFromRaw(rw) {
    const a = (k) => rw.getAttribute('data-raw-' + k);
    const J = (k) => { try { return JSON.parse(a(k) || 'null'); } catch (e) { return null; } };
    const res = J('resourcesgained') || {}, tech = J('technologiesgained') || {}, items = J('itemsgained'), nav = J('navigation');
    const ships = {}; for (const id in tech) { const n = +(tech[id] && tech[id].amount != null ? tech[id].amount : tech[id]) || 0; if (n) ships[id] = n; }
    const map = { resources: 'resources', darkMatter: 'darkmatter', fleet: 'ships', delay: 'delay', early: 'early', nothing: 'nothing', pirates: 'combat', aliens: 'combat', combat: 'combat', item: 'item', trader: 'trader', lostFleet: 'lost' };
    const r = a('expeditionresult') || '';
    return { result: map[r] || r || 'nothing', type: r, size: a('size') != null ? +a('size') : null, depletion: a('depletion') != null ? +a('depletion') : null,
      metal: +res.metal || 0, crystal: +res.crystal || 0, deuterium: +res.deuterium || 0, darkmatter: +(res.darkMatter || res.darkmatter) || 0,
      shipsFound: ships, ships: Object.values(ships).reduce((x, y) => x + y, 0), item: Array.isArray(items) && items[0] ? items[0].id || items[0].ref || 1 : null,
      nav: nav ? (+nav.returnTimeMultiplier === 1 ? 'delay' : 'early') : null, coords: a('coords') || '' };
  }
  /** Découverte de forme de vie (type 61) : type, forme de vie, expérience gagnée, artefacts */
  function discoveriesInPage() {
    const out = [];
    document.querySelectorAll('[data-msg-id] .rawMessageData[data-raw-messagetype="61"], [data-msg-id] .rawMessageData[data-raw-discoverytype]').forEach((rw) => {
      const el = rw.closest('[data-msg-id]'); const a = (k) => rw.getAttribute('data-raw-' + k);
      const LF = { 1: 'humans', 2: 'rocktal', 3: 'mechas', 4: 'kaelesh' };
      out.push({ id: location.host + ':' + el.getAttribute('data-msg-id'), kind: 'discovery', at: +a('timestamp') || msgTime(el), host: location.host, pid: meta('ogame-player-id') || null, raw: rawOf(el),
        data: { result: a('discoverytype') || 'none', lifeform: LF[a('lifeform')] || a('lifeform') || null, lfExp: +a('lifeformgainedexperience') || 0, artifacts: +a('artifactsfound') || 0,
          artifactsSize: a('artifactssize') || null, known: a('lifeformalreadyowned') === '1', coords: a('coords') || '' } });
    });
    return out;
  }
  /** Récompense d'anomalie livrée (missions Orion) : ressources et vaisseaux reçus — bloc caché du jeu s'il existe, sinon le texte. */
  const SHIP_FR = [[/petit transporteur|small cargo/i, 202], [/grand transporteur|large cargo/i, 203], [/chasseur l[ée]ger|light fighter/i, 204], [/chasseur lourd|heavy fighter/i, 205],
    [/croiseur|cruiser/i, 206], [/vaisseau de bataille|battleship/i, 207], [/colonis/i, 208], [/recycleur|recycler/i, 209], [/sonde|probe/i, 210], [/bombardier|bomber/i, 211],
    [/satellite/i, 212], [/destructeur|destroyer/i, 213], [/[ée]toile de la mort|death ?star/i, 214], [/traqueur|battlecruiser|interceptor/i, 215], [/foreuse|crawler/i, 217],
    [/faucheur|reaper/i, 218], [/[ée]claireur|pathfinder/i, 219]];
  const shipId = (name) => { for (const [rx, id] of SHIP_FR) if (rx.test(name)) return id; return 0; };
  const shipsValue = (o) => { const U = root.RadarCalc && root.RadarCalc.UNITS; if (!U) return 0; let t = 0; for (const id in o) { const u = U[id]; if (u) t += o[id] * (u[1] + 1.5 * u[2] + 3 * u[3]); } return t; };
  const REWARD = /r[ée]compense d.anomalie|anomaly reward|anomalie.{0,40}(livr|deliver)/i;
  function anomalyRewardsInPage() {
    const out = [];
    document.querySelectorAll('[data-msg-id]').forEach((el) => {
      const t = (el.innerText || el.textContent || '').replace(/\u00a0/g, ' ');
      if (!REWARD.test(t) || el.querySelector('.rawMessageData[data-raw-messagetype="25"], .rawMessageData[data-raw-expeditionresult]')) return;
      const res = { metal: 0, crystal: 0, deuterium: 0, food: 0 }, ships = {};
      // Données cachées du jeu si présentes (ressources / vaisseaux en JSON)
      const rw = el.querySelector('.rawMessageData');
      let fromRaw = false;
      if (rw) for (const at of rw.attributes) {
        if (!/^data-raw-/.test(at.name) || !/^[[{]/.test(at.value)) continue;
        let v; try { v = JSON.parse(at.value); } catch (e) { continue; }
        const walk = (o) => { if (!o || typeof o !== 'object') return; for (const k in o) { const x = o[k];
          if (/^(metal|crystal|deuterium|food)$/i.test(k) && Number.isFinite(+x)) { res[k.toLowerCase()] += +x; fromRaw = true; }
          else if (/^2\d\d$/.test(k)) { const n = +(x && x.amount != null ? x.amount : x) || 0; if (n) { ships[k] = (ships[k] || 0) + n; fromRaw = true; } }
          else if (typeof x === 'object') walk(x); } };
        walk(v);
      }
      if (!fromRaw) {
        // Texte : « Métal 32.546.656 Cristal 13.591.242 … Chasseur léger 631 … » après « Récompense reçue »
        const tail = t.slice(Math.max(0, t.search(/r[ée]compense re[çc]ue|reward received|r[ée]compense/i)));
        const re = /([A-Za-zÀ-ÿ'`’ -]{3,30}?)\s*:?\s+([\d.,]+)(?=\s|$)/g;
        let m;
        while ((m = re.exec(tail))) {
          const name = m[1].trim(), n = num(m[2]);
          if (!n) continue;
          if (/^m[ée]tal|^metal/i.test(name)) res.metal += n; else if (/cristal|crystal/i.test(name)) res.crystal += n;
          else if (/deut/i.test(name)) res.deuterium += n; else if (/nourrit|food/i.test(name)) res.food += n;
          else { const id = shipId(name); if (id) ships[id] = (ships[id] || 0) + n; }
        }
      }
      // Artéfacts et expérience des formes de vie (« Expérience: 731.154+3.367 » : total + gain)
      const art = /art[ée]facts?\s*:?\s*([\d.,]+)/i.exec(t);
      const artifacts = art ? num(art[1]) : 0;
      const lfExpBy = {}; let lfExp = 0;
      const LFK = [[/human|humain/i, 'humans'], [/rock/i, 'rocktal'], [/mecha/i, 'mechas'], [/kaelesh/i, 'kaelesh']];
      const xpNodes = [...el.querySelectorAll('*')].filter((n) => /exp[ée]rience|experience/i.test(n.textContent || '') && ![...n.children].some((c) => /exp[ée]rience|experience/i.test(c.textContent || '')));
      const ORDER = ['humans', 'rocktal', 'mechas', 'kaelesh'];
      xpNodes.forEach((n, i) => {
        const m = /exp[ée]rience\s*:?\s*[\d.,]+\s*\+\s*([\d.,]+)/i.exec((n.textContent || '').replace(/\u00a0/g, ' ')) || /\+\s*([\d.,]+)/.exec((n.parentElement && n.parentElement.textContent) || '');
        if (!m) return;
        const g = num(m[1]); if (!g) return;
        // Forme de vie : classe, image ou bulle d'aide autour de la ligne ; à défaut, l'ordre d'affichage
        let lf = null; let box = n;
        for (let up = 0; up < 3 && box && !lf; up++, box = box.parentElement) {
          const hint = [...box.querySelectorAll('img, [class], [title], [data-tooltip-title]')].slice(0, 12).map((x) => [x.className && x.className.baseVal !== undefined ? x.className.baseVal : x.className, x.getAttribute('src'), x.getAttribute('alt'), x.getAttribute('title'), x.getAttribute('data-tooltip-title')].join(' ')).join(' ') + ' ' + (box.className || '');
          for (const [rx, k] of LFK) if (rx.test(hint)) { lf = k; break; }
        }
        lf = lf || ORDER[i] || 'lf' + (i + 1);
        lfExpBy[lf] = (lfExpBy[lf] || 0) + g; lfExp += g;
      });
      // Objets de la boutique reçus en récompense (« Slots d'expédition bronze » ×1…) : nom, quantité et image donnés par le jeu
      const items = [...el.querySelectorAll('shopitem-icon[data-item-name], [data-item-name]')].map((x) => {
        const name = (x.getAttribute('data-item-name') || '').replace(/`/g, '’').trim();
        const n = num(((x.querySelector('.amount') || {}).textContent) || ((/:\s*([\d.,]+)\s*$/.exec(x.getAttribute('aria-description') || '') || [])[1]) || '1') || 1;
        const img = (/url\(['"]?([^'")]+)/.exec(x.getAttribute('style') || '') || [])[1] || '';
        return name ? { name: name.slice(0, 60), n, img: /^https:\/\/[^/]+\/cdn\/img\/item-images\/[0-9a-f]+\.png$/.test(img) ? img : '' } : null;
      }).filter(Boolean);
      if (!res.metal && !res.crystal && !res.deuterium && !Object.keys(ships).length && !artifacts && !lfExp && !items.length) return;
      const mission = (/mission d.anomalie\s*[^\w\[]*([^\[]{2,40}?)\s*\[/i.exec(t) || [])[1] || '';
      const co = /\[(\d+):(\d+):(\d+)\]/.exec(t);
      const ts = rw ? +rw.getAttribute('data-raw-timestamp') || 0 : 0;
      out.push({ id: location.host + ':' + el.getAttribute('data-msg-id'), kind: 'anomaly', at: ts || msgTime(el), host: location.host, pid: meta('ogame-player-id') || null, raw: rawOf(el),
        data: { result: 'reward', metal: res.metal, crystal: res.crystal, deuterium: res.deuterium, food: res.food, shipsFound: ships,
          ships: Object.values(ships).reduce((a, b) => a + b, 0), shipsValue: shipsValue(ships), artifacts, lfExp, lfExpBy, items, note: mission.trim().slice(0, 60), coords: co ? co[1] + ':' + co[2] + ':' + co[3] : '' } });
    });
    return out;
  }
  /**
   * Épave récupérée (dock spatial) : « Une épave s'est formée suite à l'attaque sur Aria [4:215:8]. Les vaisseaux suivants seront
   * amenés dans votre dock spatial Lune [4:180:8] : Butin Vaisseau de bataille 364 ». Vaisseaux et leur valeur au coût de construction.
   */
  // Seul le message « Une épave s'est formée… » compte : « Dock spatial » apparaît aussi dans la liste des bâtiments d'un rapport d'espionnage
  const WRECK = /[ée]pave s.est form[ée]e|wreck(?:age)? (?:has )?formed|wreckage (?:has been|was) created/i;
  const SPY = /rapport d.espionnage|espionage report|spionagebericht|informe de espionaje|chance de contre-espionnage|counter-espionage|ressources sur|resources on|valeur de la flotte|fleet value|butin\s*:\s*\d+\s*%/i;
  function wrecksInPage() {
    const out = [];
    document.querySelectorAll('[data-msg-id]').forEach((el) => {
      const t = (el.innerText || el.textContent || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');
      // (pas un rapport de combat, d'expédition ni une récompense Orion, même s'ils parlent d'épave ou de dock)
      if (!WRECK.test(t) || SPY.test(t) || REWARD.test(t) || /rapport de combat|combat report/i.test(t.slice(0, 120))
        || el.querySelector('.rawMessageData[data-raw-messagetype="25"], .rawMessageData[data-raw-expeditionresult], .rawMessageData[data-raw-fleets], .rawMessageData[data-raw-result]')) return;
      const ships = {};
      const tail = t.slice(Math.max(0, t.search(/butin|loot|vaisseaux suivants|following ships/i)));
      const re = /([A-Za-zÀ-ÿ'`’ -]{3,30}?)\s*:?\s+([\d.,]+)(?=\s|$)/g;
      let m;
      while ((m = re.exec(tail))) { const id = shipId(m[1].trim()), n = num(m[2]); if (id && n) ships[id] = (ships[id] || 0) + n; }
      if (!Object.keys(ships).length) return;
      const cs = [...t.matchAll(/\[(\d+:\d+:\d+)\]/g)].map((x) => x[1]);
      const dock = (/(?:dock spatial|space ?dock)\s*([^\[]{0,30}?)\s*\[(\d+:\d+:\d+)\]/i.exec(t) || []);
      out.push({ id: location.host + ':' + el.getAttribute('data-msg-id'), kind: 'wreck', at: msgTime(el), host: location.host, pid: meta('ogame-player-id') || null, raw: rawOf(el),
        data: { result: 'wreck', shipsFound: ships, ships: Object.values(ships).reduce((a, b) => a + b, 0), shipsValue: shipsValue(ships),
          coords: cs[0] || '', dock: dock[2] || cs[1] || '', dockPlace: (dock[1] || '').trim().slice(0, 30) } });
    });
    return out;
  }
  function expeditionsInPage() {
    const out = [];
    document.querySelectorAll('[data-msg-id] .rawMessageData[data-raw-expeditionresult]').forEach((rw) => {
      const el = rw.closest('[data-msg-id]');
      const ts = +rw.getAttribute('data-raw-timestamp') || 0;
      const d = expeditionFromRaw(rw); d.shipsValue = shipsValue(d.shipsFound || {});
      out.push({ id: location.host + ':' + el.getAttribute('data-msg-id'), kind: 'expedition', at: ts || msgTime(el), host: location.host, pid: meta('ogame-player-id') || null, raw: rawOf(el), data: d });
    });
    const seen = new Set(out.map((x) => x.id));
    document.querySelectorAll('[data-msg-id]').forEach((el) => {
      // Lecture du texte seulement pour les vieux messages sans bloc caché du jeu : un rapport d'espionnage
      // (bloc avec butin / valeur de flotte) mentionne « Technologie d'expédition » et passait pour une expédition.
      if (seen.has(location.host + ':' + el.getAttribute('data-msg-id')) || el.querySelector('.rawMessageData')) return;
      const txt = el.innerText || el.textContent || '';
      if (/contre-espionnage|counter-espionage|spionageabwehr|contraespionaje|Contr[ôo]le a[ée]rospatial|sondes? d.espionnage/i.test(txt)) return;
      const e = expeditionFromText(txt);
      if (e) {
        const at = msgTime(el);
        out.push({ id: location.host + ':' + el.getAttribute('data-msg-id'), kind: 'expedition', at, host: location.host, pid: meta('ogame-player-id') || null, raw: rawOf(el), data: e });
      }
    });
    return out;
  }

  /** Date d'un message (« 23.12.2026 12:56:01 »), en secondes ; maintenant à défaut. */
  function msgTime(el) {
    const dateEl = el.querySelector('.msgDate, .msg_date, .date, time, .fright.txt_link');
    const m = dateEl && /(\d{2})\.(\d{2})\.(\d{4})\s+(\d{2}):(\d{2}):(\d{2})/.exec(dateEl.textContent);
    return m ? Math.floor(new Date(+m[3], +m[2] - 1, +m[1], +m[4], +m[5], +m[6]).getTime() / 1000) : Math.floor(Date.now() / 1000);
  }
  /**
   * Données complètes du message, pour le détail des gains et pertes sur le site (vaisseaux par type, ressources,
   * expérience des formes de vie…) : tous les attributs data-raw-* du bloc caché du jeu, et le texte visible à défaut.
   */
  function rawOf(el) {
    const o = {};
    el.querySelectorAll('.rawMessageData').forEach((r) => {
      for (const a of r.attributes) {
        if (!a.name.startsWith('data-raw-')) continue;
        const k = a.name.slice(9); let v = a.value;
        if (/^[[{]/.test(v)) { try { v = JSON.parse(v); } catch (e) { /* texte */ } }
        o[k] = v;
      }
    });
    const txt = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
    o._text = txt.slice(0, 3000);
    o._title = ((el.querySelector('.msgTitle, .msg_title, .msgHead') || {}).textContent || '').replace(/\s+/g, ' ').trim().slice(0, 200);
    // Rapport partagé par un autre joueur (alliance, amis) : marqué, le site ne le compte pas dans ta rentabilité
    const sharedEl = el.matches('[class*="shared"], [data-shared]') || el.closest('[class*="shared"], [data-shared], [data-tab-id*="shar"], [data-subtab-id*="shar"]') || el.querySelector('[class*="sharedBy"], [class*="shared-by"], .msgSharer');
    if (sharedEl || /partag[ée] par|shared by|geteilt von|compartido por|condiviso da/i.test(o._title + ' ' + txt.slice(0, 300))) o._shared = true;
    const s = JSON.stringify(o);
    return s.length > 60000 ? { _text: o._text, _title: o._title, _cut: s.length } : o;
  }
  const RS = (list, k) => { const r = { metal: 0, crystal: 0, deuterium: 0 }; (Array.isArray(list) ? list : []).forEach((x) => { if (x && x.resource in r) r[x.resource] += +x[k] || 0; }); return r; };

  /**
   * Rapports de combat de la page (bloc caché du jeu, type 25), vus depuis mon camp :
   * butin gagné (attaquant vainqueur) ou volé (défenseur vaincu), valeur de mes pertes et de celles d'en face, débris créés.
   */
  function combatsInPage() {
    const me = { id: meta('ogame-player-id'), name: meta('ogame-player-name') };
    const out = [];
    document.querySelectorAll('.rawMessageData[data-raw-messagetype="25"]').forEach((raw) => {
      const el = raw.closest('[data-msg-id]'); if (!el) return;
      let fleets, res;
      try { fleets = JSON.parse(raw.getAttribute('data-raw-fleets') || 'null'); res = JSON.parse(raw.getAttribute('data-raw-result') || 'null'); } catch (e) { return; }
      if (!Array.isArray(fleets) || !res) return;
      const isMe = (f) => f && f.player && (me.id ? String(f.player.id) === String(me.id) : me.name && f.player.name === me.name);
      const side = (fleets.find(isMe) || {}).side; if (!side) return;
      const other = side === 'attacker' ? 'defender' : 'attacker';
      const lostOf = (sd) => +(((res.totalValueOfUnitsLost || []).find((x) => x && x.side === sd)) || {}).value || 0;
      const win = res.winner === side ? 'win' : res.winner === other ? 'loss' : 'draw';
      const loot = res.loot ? RS(res.loot.resources, 'amount') : { metal: 0, crystal: 0, deuterium: 0 };
      const debris = res.debris ? RS(res.debris.resources, 'total') : { metal: 0, crystal: 0, deuterium: 0 };
      const sign = side === 'attacker' && res.winner === 'attacker' ? 1 : side === 'defender' && res.winner === 'attacker' ? -1 : 0;
      const enemy = [...new Set(fleets.filter((f) => f.side === other).map((f) => (f.player && f.player.name) || '').filter(Boolean))].join(', ');
      // Vaisseaux perdus par type : dernier tour du combat, « destroyedTotal » de mes flottes (comme OGame Tracker)
      let rounds = null, dso = null; try { rounds = JSON.parse(raw.getAttribute('data-raw-combatrounds') || 'null'); dso = JSON.parse(raw.getAttribute('data-raw-defenderspaceobject') || 'null'); } catch (e) { /* */ }
      const mineIds = fleets.filter(isMe).map((f) => f.fleetId);
      const lastRound = Array.isArray(rounds) && rounds.length ? rounds[rounds.length - 1] : null;
      const shipsLost = {};
      (lastRound && lastRound.fleets || []).filter((f) => mineIds.includes(f.fleetId)).forEach((f) => (f.technologies || []).forEach((t) => { const n = +t.destroyedTotal || 0; if (n) shipsLost[t.technologyId] = (shipsLost[t.technologyId] || 0) + n; }));
      const pos16 = dso && dso.coordinates && +dso.coordinates.position === 16;
      const spyCombat = fleets.filter((f) => f.side === 'attacker').every((f) => (f.combatTechnologies || []).every((t) => +t.technologyId === 210));
      out.push({ id: location.host + ':' + el.getAttribute('data-msg-id'), kind: 'combat', at: msgTime(el), host: location.host, pid: me.id || null, raw: rawOf(el),
        data: { result: win, side, coords: raw.getAttribute('data-raw-coords') || '', note: enemy.slice(0, 80), shipsLost, expedition: !!pos16, espionage: spyCombat,
          metal: sign * loot.metal || 0, crystal: sign * loot.crystal || 0, deuterium: sign * loot.deuterium || 0,
          lost: lostOf(side), enemyLost: lostOf(other), debris: debris.metal + debris.crystal + debris.deuterium } });
    });
    return out;
  }

  /** Rapports d'exploitation d'un champ de débris : ce que les recycleurs ont récolté (texte visible du message). */
  const RECYCLE = /(recycl|exploitation|harvest|abbau|reciclaj|ricicl|débris|debris)/i;
  const GOT = /(récolt|recolt|collect|ramass|récupér|recuper|harvest|abgebaut|gesammelt|recogid|raccolt)/i;
  function recyclesInPage() {
    const out = [];
    document.querySelectorAll('[data-msg-id]').forEach((el) => {
      if (el.querySelector('.rawMessageData[data-raw-messagetype="25"], .rawMessageData[data-raw-messagetype="41"], .rawMessageData[data-raw-messagetype="61"]')) return;
      // Rapport d'exploitation (type 32) : ressources récoltées dans le bloc caché du jeu
      const rw = el.querySelector('.rawMessageData[data-raw-recycledresources]');
      if (rw) {
        let rr = {}; try { rr = JSON.parse(rw.getAttribute('data-raw-recycledresources') || '{}'); } catch (e) { /* */ }
        const tc = rw.getAttribute('data-raw-targetcoordinates') || '';
        const ts = +rw.getAttribute('data-raw-timestamp') || 0;
        out.push({ id: location.host + ':' + el.getAttribute('data-msg-id'), kind: 'debris', at: ts || msgTime(el), host: location.host, pid: meta('ogame-player-id') || null, raw: rawOf(el),
          data: { metal: +rr.metal || 0, crystal: +rr.crystal || 0, deuterium: +rr.deuterium || 0, coords: (/(\d+):(\d+):(\d+)/.exec(tc) || []).slice(1).join(':'), expedition: /:16$/.test(tc) } });
        return;
      }
      if (el.querySelector('.rawMessageData[data-raw-loot], .rawMessageData[data-raw-fleetvalue], .rawMessageData[data-raw-counterespionagechance]')) return;   // rapport d'espionnage
      const t = (el.innerText || el.textContent || '').replace(/\u00a0/g, ' ');
      if (!RECYCLE.test(t) || !GOT.test(t) || /exp[ée]dition|espionnage|espionage/i.test(t)) return;
      // La phrase de récolte vient après celle du contenu du champ : on lit les montants après le verbe de récolte
      const g = GOT.exec(t); const tail = t.slice(g.index);
      const amt = (rx) => { const m = rx.exec(tail); return m ? num(m[1]) : 0; };
      const metal = amt(/([\d.,]+)\s*(?:unités de\s*)?(?:m[ée]tal|metal)/i) || amt(/(?:m[ée]tal|metal)\s*:?\s*([\d.,]+)/i);
      const crystal = amt(/([\d.,]+)\s*(?:unités de\s*)?(?:cristal|crystal|kristall)/i) || amt(/(?:cristal|crystal|kristall)\s*:?\s*([\d.,]+)/i);
      const deuterium = amt(/([\d.,]+)\s*(?:unités de\s*)?deut[ée]rium/i) || amt(/deut[ée]rium\s*:?\s*([\d.,]+)/i);
      if (!metal && !crystal && !deuterium) return;
      const co = /\[(\d+):(\d+):(\d+)\]/.exec(t), ships = /([\d.,]+)\s*(?:recycleurs?|recyclers?|recycler|éclaireurs?|pathfinders?)/i.exec(t);
      out.push({ id: location.host + ':' + el.getAttribute('data-msg-id'), kind: 'debris', at: msgTime(el), host: location.host, pid: meta('ogame-player-id') || null, raw: rawOf(el),
        data: { metal, crystal, deuterium, coords: co ? co[1] + ':' + co[2] + ':' + co[3] : '', ships: ships ? num(ships[1]) : 0 } });
    });
    return out;
  }

  root.RadarParse = { num, meta, context, spyReportFromText, spyReportFromRaw, spyReportsFromBulkText, spyReportsInPage, expeditionFromText, expeditionsInPage, combatsInPage, recyclesInPage, discoveriesInPage, anomalyRewardsInPage, wrecksInPage };
})(typeof globalThis !== 'undefined' ? globalThis : this);
