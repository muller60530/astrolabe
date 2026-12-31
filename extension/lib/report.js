/*
 * Radar Galactique — lecture et mise en forme des rapports de combat OGame.
 * Exposé sur globalThis.RadarReport. Tout se passe dans le navigateur : le texte collé n'est envoyé nulle part.
 *
 * Formats reconnus :
 *  - le rapport classique copié depuis le jeu (en-tête « Attaquant Nom [g:s:p] », ligne des technologies,
 *    lignes « Type … » et « Total / Nombre / Anzahl / Cantidad … », phrases de résultat) en français,
 *    anglais, allemand et espagnol ;
 *  - une simple liste « Nom de l'unité  nombre » (ou le nom puis le nombre sur la ligne suivante) sous chaque camp.
 * Ce qui n'est pas reconnu est signalé dans warnings, et tout reste modifiable à l'écran.
 */
(function (root) {
  'use strict';

  // Noms officiels : [français, anglais, allemand, espagnol]
  const NAMES = {
    202: ['Petit transporteur', 'Small Cargo', 'Kleiner Transporter', 'Nave pequeña de carga'],
    203: ['Grand transporteur', 'Large Cargo', 'Großer Transporter', 'Nave grande de carga'],
    204: ['Chasseur léger', 'Light Fighter', 'Leichter Jäger', 'Cazador ligero'],
    205: ['Chasseur lourd', 'Heavy Fighter', 'Schwerer Jäger', 'Cazador pesado'],
    206: ['Croiseur', 'Cruiser', 'Kreuzer', 'Crucero'],
    207: ['Vaisseau de bataille', 'Battleship', 'Schlachtschiff', 'Nave de batalla'],
    215: ['Traqueur', 'Battlecruiser', 'Schlachtkreuzer', 'Acorazado'],
    211: ['Bombardier', 'Bomber', 'Bomber', 'Bombardero'],
    213: ['Destructeur', 'Destroyer', 'Zerstörer', 'Destructor'],
    214: ['Étoile de la mort', 'Deathstar', 'Todesstern', 'Estrella de la muerte'],
    218: ['Faucheur', 'Reaper', 'Reaper', 'Segador'],
    219: ['Éclaireur', 'Pathfinder', 'Pathfinder', 'Explorador'],
    208: ['Vaisseau de colonisation', 'Colony Ship', 'Kolonieschiff', 'Colonizador'],
    209: ['Recycleur', 'Recycler', 'Recycler', 'Reciclador'],
    210: ['Sonde d\'espionnage', 'Espionage Probe', 'Spionagesonde', 'Sonda de espionaje'],
    212: ['Satellite solaire', 'Solar Satellite', 'Solarsatellit', 'Satélite solar'],
    217: ['Foreuse', 'Crawler', 'Crawler', 'Taladrador'],
    401: ['Lanceur de missiles', 'Rocket Launcher', 'Raketenwerfer', 'Lanzamisiles'],
    402: ['Artillerie laser légère', 'Light Laser', 'Leichtes Lasergeschütz', 'Láser pequeño'],
    403: ['Artillerie laser lourde', 'Heavy Laser', 'Schweres Lasergeschütz', 'Láser grande'],
    404: ['Canon de Gauss', 'Gauss Cannon', 'Gaußkanone', 'Cañón Gauss'],
    405: ['Artillerie à ions', 'Ion Cannon', 'Ionengeschütz', 'Cañón iónico'],
    406: ['Lanceur de plasma', 'Plasma Turret', 'Plasmawerfer', 'Cañón de plasma'],
    407: ['Petit bouclier', 'Small Shield Dome', 'Kleine Schildkuppel', 'Cúpula pequeña de protección'],
    408: ['Grand bouclier', 'Large Shield Dome', 'Große Schildkuppel', 'Cúpula grande de protección']
  };
  // Abréviations vues dans les anciens rapports et sur les forums.
  const EXTRA = {
    202: ['P.transp.', 'PT', 'S.Cargo', 'KT', 'Kl. Transporter'], 203: ['G.transp.', 'GT', 'L.Cargo', 'Gr. Transporter'],
    204: ['Ch.léger', 'CLE', 'L.Fighter', 'LF', 'LJ', 'Leichter Jaeger'], 205: ['Ch.lourd', 'CLO', 'H.Fighter', 'HF', 'SJ', 'Schwerer Jaeger'],
    206: ['Croiseur', 'Cr', 'Kreuzer'], 207: ['V.bataille', 'VB', 'BS', 'SS', 'Nave de Batalla'], 215: ['Traq', 'BC', 'Battlecr.', 'SXer', 'Schlachtkr.'],
    211: ['Bomb', 'BB'], 213: ['Destr.', 'Dest.', 'DD', 'Zerri', 'Zerstoerer'], 214: ['EDLM', 'RIP', 'Deathstar', 'Death Star', 'TS'],
    208: ['VC', 'Col. Ship', 'Kolo'], 209: ['Recy', 'Recy.', 'Rec'], 210: ['Sonde', 'Esp.Probe', 'Probe', 'Spio', 'Spionage Sonde'],
    212: ['Sat.sol.', 'Sat. sol.', 'Sol. Sat', 'Sol.Sat.', 'Sat', 'Solar Sat'], 217: ['Foreuse'],
    401: ['Missile', 'Missile.', 'Lanceur', 'LM', 'RL', 'R.Launcher', 'Rakete', 'Raketenw.'], 402: ['L.léger.', 'Laser léger.', 'Laser léger', 'LLE', 'LL', 'L.Laser', 'Leichtes Lasergeschuetz'],
    403: ['L.lourd', 'Laser lourd', 'LLO', 'H.Laser', 'HL', 'Schweres Lasergeschuetz'], 404: ['Can.Gauss', 'Gauss', 'GC', 'Gausskanone'],
    405: ['Art.ions', 'Ions', 'Ion C.', 'Ion', 'Ionen'], 406: ['Plasma', 'PT.', 'Lanceur plasma', 'Plasmaw.'],
    407: ['P.bouclier', 'PB', 'S.Dome', 'Small Dome', 'SSD', 'Kl. Schildkuppel', 'Kleine Schildkuppel'],
    408: ['G.bouclier', 'GB', 'L.Dome', 'Large Dome', 'LSD', 'Gr. Schildkuppel', 'Grosse Schildkuppel']
  };
  const LANGS = ['fr', 'en', 'de', 'es'];
  const SHIPS = [202, 203, 204, 205, 206, 207, 215, 211, 213, 214, 218, 219, 208, 209, 210, 212, 217];
  const DEFS = [401, 402, 403, 404, 405, 406, 407, 408];

  const norm = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ß/g, 'ss').replace(/[^a-z0-9]/g, '');
  const ALIAS = {};
  for (const id in NAMES) NAMES[id].forEach((n) => { ALIAS[norm(n)] = +id; });
  for (const id in EXTRA) EXTRA[id].forEach((n) => { const k = norm(n); if (k.length > 1 && !(k in ALIAS)) ALIAS[k] = +id; });
  const lookup = (s) => { const k = norm(s); return k && ALIAS[k] != null ? ALIAS[k] : null; };

  function unitName(id, lang) { const i = Math.max(0, LANGS.indexOf(lang || 'fr')); return NAMES[id] ? NAMES[id][i] : String(id); }

  /** « 2.885 », « 2 885 », « 1,2M », « 3k » → nombre entier. */
  function toNum(s) {
    s = String(s).trim().replace(/[\u00a0\u202f\u2009]/g, ' ');
    let mult = 1;
    const suf = /\s*(k|m|mio|mrd|md|bn|b|g)\.?$/i.exec(s);
    if (suf) { mult = { k: 1e3, m: 1e6, mio: 1e6, mrd: 1e9, md: 1e9, bn: 1e9, b: 1e9, g: 1e9 }[suf[1].toLowerCase()]; s = s.slice(0, suf.index); }
    // Les séparateurs suivis d'exactement trois chiffres sont des séparateurs de milliers.
    s = s.replace(/[.,' ](?=\d{3}(?!\d))/g, '').replace(',', '.').replace(/\s/g, '');
    const v = parseFloat(s);
    return isNaN(v) ? 0 : Math.round(v * mult);
  }
  // Dans une ligne « Total », les nombres sont séparés par des espaces : seules les espaces insécables restent dans un nombre.
  const NUM = '\\d[\\d.,\\u00a0\\u202f]*\\d|\\d';

  // Mots-clés, toutes langues
  const RX = {
    head: /^\s*(attaquant|attacker|angreifer|atacante|attaccante|d[ée]fenseur|defender|verteidiger|defensor|difensore)\b\s*:?\s*(.*)$/i,
    def: /^(d[ée]fenseur|defender|verteidiger|defensor|difensore)$/i,
    type: /(?:^|\s)(?:type|typ|tipo)\s*:?\s+(.+)$/i,
    count: /^\s*(?:nombre|total|anzahl|cantidad|number|numero|quantit[ée]|amount|count)\s*:?\s+(.+)$/i,
    stats: /^\s*(?:armes?|armem\.?|weapons|waffen|armas|armi|bouclier|shields?|schilde|escudos|scudi|coque|protection|armou?r|panzerung|blindaje|corazza|struktur)\s*:?\s*[\d.,\s]+$/i,
    weapons: /(?:armes|weapons|waffen|armas|armi)\s*:?\s*([\d.,]+)\s*%/i,
    shields: /(?:boucliers?|shields?|schilde|escudos|scudi)\s*:?\s*([\d.,]+)\s*%/i,
    armour: /(?:coque|protection|armou?r|panzerung|blindaje|corazza|structure)\s*:?\s*([\d.,]+)\s*%/i,
    destroyed: /\b(d[ée]truite?s?|destroyed|zerst[öo]rt|vernichtet|destruid[oa]s?)\b\s*!?\s*$/i,
    fires: /(tire au total|fires .* times|feuert insgesamt|dispara .* veces|absorb)/i,
    coords: /[[(]\s*(\d{1,2})\s*:\s*(\d{1,3})\s*:\s*(\d{1,2})\s*[\])]/,
    date: /(\d{2})[.\-/](\d{2})(?:[.\-/](\d{2,4}))?\s*,?\s*(?:à\s+|um\s+|a las\s+)?(\d{1,2}):(\d{2})(?::(\d{2}))?/,
    winA: /(attaquant|attacker|angreifer|atacante)[^.\n]{0,40}(gagn|won|wins|gewonnen|gewinnt|ganado|gana|vinto)/i,
    winD: /(d[ée]fenseur|defender|verteidiger|defensor)[^.\n]{0,40}(gagn|won|wins|gewonnen|gewinnt|ganado|gana|vinto)/i,
    draw: /(match nul|[ée]galit[ée]|\bdraw\b|unentschieden|empate|pareggio)/i,
    loot: /(captur|erbeut|saquea|pill[ée]|vol[ée]|stol)/i,
    debris: /(d[ée]bris|float|tr[üu]mmer|escombros|detriti)/i,
    moonPct: /(?:lune|moon|mond|luna)[^\n%]{0,90}?(\d{1,3})\s*%|(\d{1,3})\s*%[^\n]{0,60}(?:lune|moon|mond|luna)/i,
    moonMade: /(forment une lune|form a satellite|form a moon|bildet sich ein mond|formen einen mond|forman una luna|s'attirent|draw together|ziehen sich an)/i,
    lostA: /(attaquant|attacker|angreifer|atacante)[^\n]{0,60}?(?:perdu|lost|verloren|perdido|perso)[^\n\d]{0,30}(\d[\d.,\s]*)/i,
    lostD: /(d[ée]fenseur|defender|verteidiger|defensor)[^\n]{0,60}?(?:perdu|lost|verloren|perdido|perso)[^\n\d]{0,30}(\d[\d.,\s]*)/i,
    repaired: /(r[ée]par|repaired|repariert|instandgesetzt|reparad|riparat)/i
  };
  const RES = /(\d[\d.,\u00a0\u202f]*(?:\s?(?:k|M|Mio|Mrd|Md|bn)\b)?)\s*(?:unit[ée]s\s+|units\s+of\s+|einheiten\s+|unidades\s+)?(?:de\s+|d')?(m[ée]tal|metal|metall|metallo|cristal|crystal|kristall|cristallo|deut[ée]rium|deuterium|deuterio)/gi;
  const resKey = (w) => { w = norm(w); return w.startsWith('met') ? 'metal' : w.startsWith('cr') || w.startsWith('kr') ? 'crystal' : 'deuterium'; };
  function resources(line) {
    const out = { metal: 0, crystal: 0, deuterium: 0 };
    let m, any = false;
    RES.lastIndex = 0;
    while ((m = RES.exec(line))) { out[resKey(m[2])] += toNum(m[1]); any = true; }
    return any ? out : null;
  }

  /** Découpe une ligne « Type … » en unités connues (les noms peuvent faire plusieurs mots). */
  function splitTypes(s) {
    const words = s.replace(/\t/g, ' ').trim().split(/\s+/);
    const ids = [], unknown = [];
    for (let i = 0; i < words.length;) {
      let hit = null, len = 0;
      for (let j = Math.min(words.length, i + 5); j > i; j--) {
        const id = lookup(words.slice(i, j).join(' '));
        if (id != null) { hit = id; len = j - i; break; }
      }
      if (hit == null) { unknown.push(words[i]); i++; } else { ids.push(hit); i += len; }
    }
    return { ids, unknown };
  }
  /** Ligne « Total 0 (-2.093) 15 » → [[0, 2093], [15, 0]] : restant et pertes indiquées. */
  function splitCounts(s) {
    const out = [];
    const rx = new RegExp('(' + NUM + ')(?:\\s*\\(\\s*[-−–]\\s*(' + NUM + ')\\s*\\))?', 'g');
    let m;
    while ((m = rx.exec(s))) out.push([toNum(m[1]), m[2] ? toNum(m[2]) : 0, !!m[2]]);
    return out;
  }

  function parseHeader(rest) {
    let coords = null, destroyed = false;
    const c = RX.coords.exec(rest);
    if (c) { coords = c[1] + ':' + c[2] + ':' + c[3]; }
    let name = rest.replace(RX.type, '');
    if (RX.destroyed.test(name)) { destroyed = true; name = name.replace(RX.destroyed, ''); }
    if (c) name = name.slice(0, name.indexOf(c[0]) >= 0 ? name.indexOf(c[0]) : name.length);
    name = name.replace(/\s+(de|from|von|desde|da)\s+.*$/i, '').replace(/[,:]\s*$/, '').trim();
    let tag = '';
    const t = /^\[([^\]]{1,8})\]\s*(.+)$/.exec(name);
    if (t) { tag = t[1]; name = t[2]; }
    return { name: name.slice(0, 40), tag, coords, destroyed };
  }

  /**
   * Lit un rapport. Retourne un objet bataille :
   * { date, rounds, winner, participants:[{role,name,tag,coords,tech:{weapons,shields,armour},start,end,destroyed}],
   *   loot, debris, moonChance, moonCreated, lostUnits, repaired, warnings, source:'report' }
   */
  function parse(text) {
    const lines = String(text || '').replace(/\r/g, '').replace(/[\u00a0\u202f]/g, ' ').split('\n');
    const B = { date: null, rounds: 0, winner: null, participants: [], loot: null, debris: null, moonChance: null, moonCreated: false,
      lostUnits: { attacker: null, defender: null }, repaired: {}, warnings: [], source: 'report' };
    const people = {};
    let cur = null, group = 0, lastRole = null, pendingTypes = null, pendingName = null, sawFire = false, fresh = false;
    const snap = (p) => { p.groups[group] = p.groups[group] || {}; return p.groups[group]; };

    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i], line = raw.trim();
      if (!line) continue;
      if (!B.date) { const d = RX.date.exec(line); if (d && /(affront|met in battle|gegen|enfrentado|flottes|fleets|Flotten|flotas|combat|battle|Kampf|batalla)/i.test(line)) B.date = d[0]; }

      const h = RX.head.exec(line);
      if (h && !RX.winA.test(line) && !RX.winD.test(line) && !RX.lostA.test(line) && !RX.lostD.test(line)) {
        const role = RX.def.test(h[1]) ? 'defender' : 'attacker';
        // Un nouvel attaquant après un défenseur, ou après les tirs : on passe au tour suivant.
        if (role === 'attacker' && (lastRole === 'defender' || sawFire)) { group++; sawFire = false; }
        lastRole = role;
        const hd = parseHeader(h[2]);
        const key = role + '|' + (hd.name || '?');
        cur = people[key] = people[key] || { role, name: hd.name, tag: hd.tag, coords: hd.coords, tech: {}, groups: [], destroyedAt: null };
        if (hd.coords && !cur.coords) cur.coords = hd.coords;
        if (hd.tag && !cur.tag) cur.tag = hd.tag;
        if (hd.destroyed) { cur.destroyedAt = group; snap(cur); }
        const tl = RX.type.exec(h[2]);
        pendingTypes = tl ? splitTypes(tl[1]) : null;
        pendingName = null;
        fresh = true;
        continue;
      }
      if (RX.fires.test(line)) { sawFire = true; continue; }
      if (cur && RX.destroyed.test(line) && line.length < 40) { cur.destroyedAt = group; snap(cur); continue; }

      if (cur) {
        const w = RX.weapons.exec(line), s = RX.shields.exec(line), a = RX.armour.exec(line);
        if (w || s || a) {
          if (w) cur.tech.weapons = toNum(w[1]); if (s) cur.tech.shields = toNum(s[1]); if (a) cur.tech.armour = toNum(a[1]);
          const tl = RX.type.exec(line);
          if (tl) pendingTypes = splitTypes(tl[1]);
          continue;
        }
        const tl = /^\s*(?:type|typ|tipo)\s*:?\s+(.+)$/i.exec(line);
        if (tl) { pendingTypes = splitTypes(tl[1]); continue; }
        const cl = RX.count.exec(line);
        if (cl && pendingTypes) {
          const counts = splitCounts(cl[1]);
          if (pendingTypes.unknown.length) B.warnings.push('Unités non reconnues : ' + pendingTypes.unknown.join(' '));
          if (!fresh) {
            // Relevé final sans en-tête (fin de rapport) : on le rend au camp qui avait exactement ces unités.
            const ids = pendingTypes.ids;
            const owner = Object.values(people).find((p) => { const g0 = p.groups.find(Boolean) || {}; const k = Object.keys(g0).map(Number); return k.length === ids.length && ids.every((id) => k.includes(id)); })
              || Object.values(people).find((p) => { const g0 = p.groups.find(Boolean) || {}; return ids.every((id) => id in g0); });
            if (owner) {
              owner.orphanEnd = {};
              ids.forEach((id, k) => { const c = counts[k]; if (c) owner.orphanEnd[id] = c[0]; });
              pendingTypes = null;
              continue;
            }
          }
          fresh = false;
          const g = snap(cur);
          pendingTypes.ids.forEach((id, k) => {
            const c = counts[k];
            if (!c) return;
            g[id] = (g[id] || 0) + c[0];
            if (c[2]) { cur.lossHint = cur.lossHint || {}; cur.lossHint[id] = (cur.lossHint[id] || 0) + c[1]; }
          });
          pendingTypes = null;
          continue;
        }
        if (RX.stats.test(line)) continue;
        // Liste libre : « Nom 123 », « Nom: 123 », ou le nom seul puis le nombre à la ligne suivante.
        const lm = /^(.+?)\s*:?\s+(\d[\d.,\s]*[kKmM]?)$/.exec(line);
        if (lm && lookup(lm[1]) != null) { const g = snap(cur); const id = lookup(lm[1]); g[id] = (g[id] || 0) + toNum(lm[2]); pendingName = null; continue; }
        const nm = /^(\d[\d.,\s]*)\s+(.+)$/.exec(line);
        if (nm && lookup(nm[2]) != null && !RX.repaired.test(line)) { const g = snap(cur); const id = lookup(nm[2]); g[id] = (g[id] || 0) + toNum(nm[1]); continue; }
        if (lookup(line) != null) { pendingName = lookup(line); continue; }
        if (pendingName != null && /^\d[\d.,\s]*[kKmM]?$/.test(line)) { const g = snap(cur); g[pendingName] = (g[pendingName] || 0) + toNum(line); pendingName = null; continue; }
      }

      // Phrases de résultat
      if (RX.winA.test(line) && !RX.lostA.test(line)) B.winner = 'attacker';
      else if (RX.winD.test(line) && !RX.lostD.test(line)) B.winner = 'defender';
      else if (RX.draw.test(line)) B.winner = 'draw';
      if (RX.loot.test(line)) { const r = resources(line); if (r) B.loot = r; }
      let m;
      if ((m = RX.lostA.exec(line))) B.lostUnits.attacker = toNum(m[2]);
      if ((m = RX.lostD.exec(line))) B.lostUnits.defender = toNum(m[2]);
      if (RX.debris.test(line) && !RX.loot.test(line)) { const r = resources(line); if (r) B.debris = r; }
      if ((m = RX.moonPct.exec(line)) && /(chance|probabilit|wahrscheinlich|probabilidad)/i.test(line)) B.moonChance = toNum(m[1] || m[2]);
      if (RX.moonMade.test(line)) B.moonCreated = true;
      if (RX.repaired.test(line)) {
        const rx = new RegExp('(' + NUM + ')\\s+([^,\\d]+?)(?=,|\\s+(?:ont|could|konnten|pudieron|et|and|und|y)\\b|$)', 'gi');
        let r;
        while ((r = rx.exec(line))) { const id = lookup(r[2]); if (id != null) B.repaired[id] = (B.repaired[id] || 0) + toNum(r[1]); }
      }
    }

    // Début = premier relevé, fin = dernier ; « 0 (-2.093) » donne directement les pertes.
    for (const key in people) {
      const p = people[key];
      const groups = p.groups.filter(Boolean);
      const first = p.groups.findIndex(Boolean);
      const start = Object.assign({}, groups[0] || {});
      let end;
      if (p.orphanEnd) {
        end = Object.assign({}, p.orphanEnd);
      } else if (p.lossHint && groups.length <= 1) {
        end = Object.assign({}, start);
        for (const id in p.lossHint) start[id] = (start[id] || 0) + p.lossHint[id];
      } else if (p.destroyedAt != null && p.destroyedAt > first) {
        end = {};
      } else if (groups.length > 1) {
        end = Object.assign({}, groups[groups.length - 1]);
        if (p.lossHint) for (const id in p.lossHint) if (!(id in start)) start[id] = (end[id] || 0) + p.lossHint[id];
      } else {
        end = null; // un seul relevé : l'issue n'est pas connue
      }
      if (end) for (const id in start) if (!(id in end)) end[id] = 0;
      B.participants.push({ role: p.role, name: p.name, tag: p.tag || '', coords: p.coords, tech: p.tech, start, end, destroyed: p.destroyedAt != null });
    }
    B.rounds = Math.min(6, Math.max(0, group));
    if (!B.participants.length) B.warnings.push('Aucun camp trouvé : il faut au moins une ligne « Attaquant … » ou « Défenseur … ».');
    if (B.participants.some((p) => !p.end)) B.warnings.push('Un seul état trouvé pour un camp : indique les unités restantes à la main.');
    return B;
  }

  // ------------------------------------------------------------ Calculs sur la bataille
  /** Coûts et débris. Le tableau U de RadarCalc donne [nom, métal, cristal, deutérium, …, type]. */
  function summarize(B, opts) {
    const C = root.RadarCalc;
    opts = opts || {};
    const df = opts.debrisFactor == null ? 0.3 : opts.debrisFactor, dfd = opts.debrisFactorDef || 0;
    const side = (role) => {
      const s = { start: {}, end: {}, lost: {}, cost: { metal: 0, crystal: 0, deuterium: 0, total: 0 }, debris: { metal: 0, crystal: 0 }, people: [] };
      for (const p of B.participants.filter((x) => x.role === role)) {
        s.people.push(p);
        for (const id in p.start) {
          const st = +p.start[id] || 0, en = p.end ? (+p.end[id] || 0) : st;
          s.start[id] = (s.start[id] || 0) + st; s.end[id] = (s.end[id] || 0) + en;
        }
      }
      for (const id in s.start) {
        const destroyed = Math.max(0, s.start[id] - s.end[id]);
        const repaired = role === 'defender' ? Math.min(destroyed, +B.repaired[id] || 0) : 0;
        const lost = destroyed - repaired;
        if (!destroyed) continue;
        s.lost[id] = lost;
        const u = C && C.UNITS[id];
        if (!u) continue;
        s.cost.metal += lost * u[1]; s.cost.crystal += lost * u[2]; s.cost.deuterium += lost * u[3];
        const f = u[9] === 'def' ? dfd : df;
        s.debris.metal += destroyed * u[1] * f; s.debris.crystal += destroyed * u[2] * f;
      }
      s.cost.total = s.cost.metal + s.cost.crystal + s.cost.deuterium;
      const lv = B.lostValue && B.lostValue[role];
      if (lv != null && Math.abs(lv - s.cost.total) > 1) {
        // Valeur donnée par le jeu : elle fait foi ; la répartition métal/cristal/deutérium suit l'estimation.
        const k = s.cost.total > 0 ? lv / s.cost.total : 0;
        s.cost.metal *= k; s.cost.crystal *= k; s.cost.deuterium *= k; s.cost.total = lv;
        if (!k && lv > 0) s.cost.metal = lv;
      }
      return s;
    };
    const A = side('attacker'), D = side('defender');
    const debris = B.debris || { metal: Math.round(A.debris.metal + D.debris.metal), crystal: Math.round(A.debris.crystal + D.debris.crystal), deuterium: 0 };
    const debrisTotal = (debris.metal || 0) + (debris.crystal || 0) + (debris.deuterium || 0);
    const loot = B.loot || { metal: 0, crystal: 0, deuterium: 0 };
    const lootTotal = loot.metal + loot.crystal + loot.deuterium;
    const moonChance = B.moonChance != null ? B.moonChance : Math.min(opts.moonMax || 20, Math.floor(debrisTotal / 100000));
    let fuel = +opts.fuel || 0;
    let fuelAuto = null;
    if (opts.autoFuel && C) {
      // Deutérium du trajet aller-retour : flotte de départ de l'attaquant, coordonnées des deux camps, propulsions et vitesse de l'univers
      const a = B.participants.find((p) => p.role === 'attacker'), d = B.participants.find((p) => p.role === 'defender');
      const ca = a && C.parseCoords(a.coords || ''), cd = d && C.parseCoords(B.coords || d.coords || '');
      if (ca && cd) {
        const fleet = {}; B.participants.filter((p) => p.role === 'attacker').forEach((p) => { for (const id in p.start) fleet[id] = (fleet[id] || 0) + (+p.start[id] || 0); });
        const tech = { combustion: +opts.combustion || 0, impulse: +opts.impulse || 0, hyperspace: +opts.hyperdrive || 0 };
        const dist = C.distance(ca, cd, opts.uni || {}), sp = C.slowest(fleet, tech), fs = +((opts.uni || {}).fleetSpeed) || 1;
        if (sp) { const dur = C.duration(dist, sp, +opts.speedPct || 100, fs); fuelAuto = 2 * C.fuel(fleet, tech, dist, dur, fs, (opts.uni || {}).deutFactor); fuel += fuelAuto; }
      }
    }
    const rec = opts.recycler || 'attacker';
    // Récoltes réelles (rapports de recyclage) : elles remplacent l'hypothèse « tout le champ est recyclé ».
    const hv = (B.harvests || []).reduce((a, x) => ({ metal: a.metal + (+x.metal || 0), crystal: a.crystal + (+x.crystal || 0), deuterium: a.deuterium + (+x.deuterium || 0), recyclers: a.recyclers + (+x.recyclers || 0) }), { metal: 0, crystal: 0, deuterium: 0, recyclers: 0 });
    const harvested = hv.metal + hv.crystal + hv.deuterium;
    const hasHv = !!(B.harvests && B.harvests.length);
    const hvSide = (role) => (B.harvests || []).filter((x) => (x.side || 'attacker') === role).reduce((t, x) => t + (+x.metal || 0) + (+x.crystal || 0) + (+x.deuterium || 0), 0);
    // Rapports de recyclage rangés par camp : chacun garde ce qu'il a récolté ; sinon l'hypothèse « tout le champ » va au camp choisi
    const recA = rec === 'reports' || (hasHv && (B.harvests || []).some((x) => x.side === 'defender')) ? hvSide('attacker') : rec === 'attacker' ? (hasHv ? harvested : debrisTotal) : 0;
    const recD = rec === 'reports' || (hasHv && (B.harvests || []).some((x) => x.side === 'defender')) ? hvSide('defender') : rec === 'defender' ? (hasHv ? harvested : debrisTotal) : 0;
    // Missiles interplanétaires : défenses détruites (perte du défenseur) et coût des missiles (12,5 k métal, 2,5 k cristal, 10 k deutérium)
    let missiles = null;
    for (const m of (B.missiles || [])) {
      missiles = missiles || { n: 0, sent: 0, defLoss: 0, cost: 0 };
      missiles.n++; missiles.sent += +m.sent || 0; missiles.defLoss += +m.defLoss || 0; missiles.cost += (+m.sent || 0) * 25000;
    }
    // Raids suivants sur la même cible : butin, pertes et débris ajoutés au total
    let raids = null;
    for (const r of (B.raids || [])) {
      const x = summarize(Object.assign({ repaired: {} }, r, { raids: [], missiles: [], harvests: [] }), Object.assign({}, opts, { autoFuel: false, fuel: 0 }));
      raids = raids || { n: 0, loot: 0, lossA: 0, lossD: 0, debris: 0 };
      raids.n++; raids.loot += x.lootTotal; raids.lossA += x.A.cost.total; raids.lossD += x.D.cost.total; raids.debris += x.debrisTotal;
    }
    const raidDebris = raids && !hasHv ? raids.debris : 0;
    const gainA = lootTotal + recA + (raids ? raids.loot - raids.lossA + (rec === 'attacker' ? raidDebris : 0) : 0) - A.cost.total - fuel - (missiles ? missiles.cost : 0);
    const gainD = -lootTotal + recD - D.cost.total - (raids ? raids.loot + raids.lossD - (rec === 'defender' ? raidDebris : 0) : 0) - (missiles ? missiles.defLoss : 0);
    const totalLoss = A.cost.total + D.cost.total + (raids ? raids.lossA + raids.lossD : 0) + (missiles ? missiles.defLoss : 0);
    let winner = B.winner;
    if (!winner && B.participants.every((p) => p.end)) {
      const left = (s) => Object.values(s.end).reduce((x, y) => x + y, 0);
      winner = left(D) === 0 && left(A) > 0 ? 'attacker' : left(A) === 0 && left(D) > 0 ? 'defender' : 'draw';
    }
    // Capacités : technologie hyperespace (+5 % par niveau) et bonus de fret des formes de vie, par vaisseau
    const ht = +opts.hyperTech || 0;
    const capOf = (id, base) => base * (1 + 0.05 * ht + (+((opts.cargoBonus || {})[id]) || 0) / 100);
    const recCap = capOf(209, 20000);
    // Faucheurs survivants : ils récoltent aussitôt jusqu'à 30 % du champ créé, dans la limite de leur fret (estimation)
    let reapers = null;
    for (const [role, sd] of [['attacker', A], ['defender', D]]) {
      const n = Math.max(0, Math.round(+sd.end[218] || 0));
      if (!n || !debrisTotal) continue;
      const known = B.reaped && B.reaped[role] != null ? +B.reaped[role] : null;
      const cap = n * capOf(218, 10000);
      const take = known != null ? known : Math.min(debrisTotal * 0.3, cap);
      reapers = reapers || { count: 0, harvest: 0, cap: 0, side: role, estimated: known == null };
      reapers.count += n; reapers.harvest += take; reapers.cap += cap;
    }
    const debrisLeft = Math.max(0, debrisTotal - (reapers ? reapers.harvest : 0));
    // Butin selon le statut de la cible : 50 % d'ordinaire, 75 % pour une cible honorable, 100 % pour un bandit
    const pct = +B.lootPct || 50;
    const lootAt = lootTotal > 0 ? { 50: lootTotal * 50 / pct, 75: lootTotal * 75 / pct, 100: lootTotal * 100 / pct } : null;
    return { A, D, debris, debrisTotal, loot, lootTotal, lootPct: pct, lootAt, moonChance, gainA, gainD, winner,
      recyclers: Math.ceil(debrisLeft / recCap), recyclersAll: Math.ceil(debrisTotal / recCap), recCap, reapers, debrisLeft,
      harvest: hasHv ? hv : null, harvested, hvA: hvSide('attacker'), hvD: hvSide('defender'), missiles, raids, fuel, fuelAuto, totalLoss };
  }


  // ------------------------------------------------------------ Designs (image, forum, page publique)
  /** Design illustré : image de fond 1200×630 dans assets/img/cards, voile sombre à gauche. */
  const pic = (label, f, accent, att, def) => ({ label, img: '/assets/img/cards/' + f + '.webp', thumb: '/assets/img/cards/' + f + '-mini.webp', bg: ['#0a121e', '#04070c'],
    panel: 'rgba(5,10,18,0.64)', ink: '#f1f5fa', ink2: '#cbd5e2', muted: '#8f9db1', accent, att, def, good: '#46d483', bad: '#ff8a8a' });
  const SKINS = {
    nuit: { label: 'Nuit', bg: ['#141b33', '#0b1020'], panel: 'rgba(255,255,255,0.045)', ink: '#e8ecf6', ink2: '#c9d1e6', muted: '#8a93a8', accent: '#f5b544', att: '#ff6b6b', def: '#5cc8ff', good: '#34d399', bad: '#f87171' },
    classique: { label: 'Classique', bg: ['#1d2833', '#0c1117'], panel: 'rgba(120,160,200,0.08)', ink: '#d8e3ec', ink2: '#a9bccb', muted: '#6f8698', accent: '#ff9b00', att: '#e8664f', def: '#6fb4e6', good: '#8fd14f', bad: '#e8664f' },
    neon: { label: 'Néon', bg: ['#14002e', '#05000d'], panel: 'rgba(255,43,214,0.07)', ink: '#f6f0ff', ink2: '#d9ccff', muted: '#9c8cc9', accent: '#00f0ff', att: '#ff2bd6', def: '#00f0ff', good: '#39ff88', bad: '#ff4d6d' },
    empire: { label: 'Empire', bg: ['#2b0f0c', '#120604'], panel: 'rgba(255,200,120,0.07)', ink: '#fbeee0', ink2: '#ebd3b4', muted: '#b4937c', accent: '#e8b04a', att: '#ff6a4a', def: '#7fc8ff', good: '#a3e35f', bad: '#ff6a4a' },
    clair: { label: 'Clair', bg: ['#ffffff', '#eef1f7'], panel: 'rgba(15,23,42,0.05)', ink: '#111827', ink2: '#374151', muted: '#6b7280', accent: '#b45309', att: '#c81e1e', def: '#0369a1', good: '#047857', bad: '#b91c1c' },
    sobre: { label: 'Sobre', bg: ['#1c1c20', '#0a0a0b'], panel: 'rgba(255,255,255,0.05)', ink: '#fafafa', ink2: '#d4d4d8', muted: '#8b8b94', accent: '#fafafa', att: '#fafafa', def: '#b4b4bc', good: '#e4e4e7', bad: '#a1a1aa' },
    auto: { label: 'Auto selon le combat', auto: true, thumb: '/assets/img/cards/auto-mini.webp', bg: ['#0a121e', '#04070c'], panel: 'rgba(5,10,18,0.64)', ink: '#f1f5fa', ink2: '#cbd5e2', muted: '#8f9db1', accent: '#f4c578', att: '#ff7a59', def: '#5cc8ff', good: '#46d483', bad: '#ff8a8a' },
    orbite: { label: 'Orbite', img: '/assets/img/cards/orbite.webp', thumb: '/assets/img/cards/orbite-mini.webp', bg: ['#0b1a24', '#050a10'], panel: 'rgba(6,14,24,0.62)', ink: '#eef5fb', ink2: '#c8d8e6', muted: '#8fa6ba', accent: '#ffb35c', att: '#ff7a59', def: '#5cd0ff', good: '#46d483', bad: '#ff8a8a' },
    vestiges: { label: 'Vestiges', img: '/assets/img/cards/vestiges.webp', thumb: '/assets/img/cards/vestiges-mini.webp', bg: ['#0a1620', '#04080c'], panel: 'rgba(5,11,18,0.64)', ink: '#eef3f8', ink2: '#c6d3df', muted: '#8a9db0', accent: '#ff9d4a', att: '#ff7448', def: '#4fc6f0', good: '#46d483', bad: '#ff8a8a' },
    assaut: { label: 'Assaut doré', img: '/assets/img/cards/assaut.webp', thumb: '/assets/img/cards/assaut-mini.webp', bg: ['#0b1424', '#04070d'], panel: 'rgba(5,10,20,0.64)', ink: '#f2f5fb', ink2: '#cfd7e6', muted: '#93a0b6', accent: '#ffb547', att: '#ff8a3d', def: '#5cb8ff', good: '#46d483', bad: '#ff8a8a' },
    nebuleuse: { label: 'Nébuleuse', img: '/assets/img/cards/nebuleuse.webp', thumb: '/assets/img/cards/nebuleuse-mini.webp', bg: ['#04161a', '#02080a'], panel: 'rgba(3,12,14,0.66)', ink: '#eefcfb', ink2: '#c4e6e4', muted: '#86a9a8', accent: '#3ee6e0', att: '#ff8a5c', def: '#3ee6e0', good: '#5fe39a', bad: '#ff8a8a' },
    eclipse: pic('Éclipse rouge', 'eclipse', '#ff5a4a', '#ff6a4a', '#7fc8ff'),
    glace: pic('Anneaux de glace', 'glace', '#9fd8ff', '#ff8a6a', '#9fd8ff'),
    tempete: pic('Tempête violette', 'tempete', '#c78bff', '#ff6ab0', '#7fb8ff'),
    asteroides: pic('Embuscade', 'asteroides', '#ffb347', '#ff8a3d', '#6fd0b0'),
    supernova: pic('Supernova', 'supernova', '#ffc15a', '#ff8a3d', '#7fc8ff'),
    flottes: pic('Affrontement', 'flottes', '#ffb35c', '#ff7a59', '#5cc8ff'),
    cimetiere: pic('Cimetière spatial', 'cimetiere', '#9fb8d8', '#ff7a59', '#8fc8ff')
  };
  const skinOf = (o) => SKINS[o && o.skin] || SKINS.nuit;
  // Design « Auto » : le fond et la couleur d'accent suivent le combat (victoire, défaite, nul, lune, bataille légendaire)
  const AUTO = { victory: ['#f4c578', 10], defeat: ['#ff5964', 10], draw: ['#85b5e3', 5], moon: ['#a9cdfd', 5], legend: ['#d7a4ff', 10] };
  const RANKS = [[1e9, 'MYTHIQUE'], [1e8, 'LÉGENDAIRE'], [1e7, 'ÉPIQUE'], [1e6, 'RARE']];
  function autoSkin(K, M) {
    const S = M.S, lost = (S.A.cost.total || 0) + (S.D.cost.total || 0);
    const me = (M.B.participants || []).find((p) => p.me);
    let cat = S.winner === 'draw' ? 'draw' : M.B.moonCreated ? 'moon' : lost >= 1e8 ? 'legend'
      : me ? (S.winner === me.role ? 'victory' : 'defeat') : 'victory';
    const seed = String(M.B.date || '') + (M.B.coords || '') + lost;
    let hsh = 0; for (let i = 0; i < seed.length; i++) hsh = (hsh * 31 + seed.charCodeAt(i)) | 0;
    const n = (Math.abs(hsh) % AUTO[cat][1]) + 1;
    const rank = (RANKS.find((r) => lost >= r[0]) || [0, ''])[1];
    return Object.assign({}, K, { img: '/assets/img/cards/auto/' + cat + '-' + String(n).padStart(2, '0') + '.webp', accent: AUTO[cat][0], rank });
  }
  // Images de fond des designs illustrés : chargées une fois, la carte se redessine quand l'image arrive
  const IMGS = {};
  function bgImage(url, redraw) {
    let e = IMGS[url];
    if (!e) { e = IMGS[url] = { img: new Image(), ok: false, wait: [] }; e.img.onload = () => { e.ok = true; e.wait.splice(0).forEach((f) => f()); }; e.img.src = url; }
    if (!e.ok && redraw) e.wait.push(redraw);
    return e.ok ? e.img : null;
  }

  // ------------------------------------------------------------ Mise en forme
  const L = {
    fr: { raids: 'Raids suivants', missiles: 'Missiles', missileSub: 'défenses détruites', fuelUsed: 'Deutérium du trajet', fuelAuto: 'calculé', title: 'Combat', vs: 'contre', att: 'Attaquant', def: 'Défenseur', rounds: 'tours', round1: 'tour', win_attacker: 'Victoire de l\'attaquant', win_defender: 'Victoire du défenseur', win_draw: 'Match nul', win_null: 'Issue inconnue',
      loot: 'Butin', debris: 'Débris', moon: 'Lune', moonMade: 'une lune s\'est formée', lost: 'Pertes', balance: 'Bilan', result: 'Résultat', none: 'aucune unité', destroyed: 'détruit', recyclers: 'recycleurs', metal: 'métal', crystal: 'cristal', deuterium: 'deutérium', units: 'unités', tech: 'Armes / Boucliers / Coque', repaired: 'réparées', sim: 'Simulation', fuel: 'trajet', recycled: 'Recyclé', lostShort: 'pertes' , reapers: 'Faucheurs', reaped: 'récoltent', left: 'reste', lootIf: 'Butin selon la cible', honorable: 'honorable', bandit: 'bandit', normal: 'normale', estimate: 'estimation' },
    en: { raids: 'Follow-up raids', missiles: 'Missiles', missileSub: 'defences destroyed', fuelUsed: 'Flight deuterium', fuelAuto: 'computed', title: 'Battle', vs: 'vs', att: 'Attacker', def: 'Defender', rounds: 'rounds', round1: 'round', win_attacker: 'Attacker wins', win_defender: 'Defender wins', win_draw: 'Draw', win_null: 'Unknown outcome',
      loot: 'Loot', debris: 'Debris', moon: 'Moon', moonMade: 'a moon was created', lost: 'Losses', balance: 'Balance', result: 'Result', none: 'no units', destroyed: 'destroyed', recyclers: 'recyclers', metal: 'metal', crystal: 'crystal', deuterium: 'deuterium', units: 'units', tech: 'Weapons / Shields / Armour', repaired: 'repaired', sim: 'Simulation', fuel: 'flight', recycled: 'Recycled', lostShort: 'losses' , reapers: 'Reapers', reaped: 'harvest', left: 'left', lootIf: 'Loot by target', honorable: 'honourable', bandit: 'bandit', normal: 'normal', estimate: 'estimate' },
    de: { raids: 'Folgeangriffe', missiles: 'Raketen', missileSub: 'zerstörte Verteidigung', fuelUsed: 'Flugdeuterium', fuelAuto: 'berechnet', title: 'Kampf', vs: 'gegen', att: 'Angreifer', def: 'Verteidiger', rounds: 'Runden', round1: 'Runde', win_attacker: 'Sieg des Angreifers', win_defender: 'Sieg des Verteidigers', win_draw: 'Unentschieden', win_null: 'Ausgang unbekannt',
      loot: 'Beute', debris: 'Trümmerfeld', moon: 'Mond', moonMade: 'ein Mond ist entstanden', lost: 'Verluste', balance: 'Bilanz', result: 'Ergebnis', none: 'keine Einheiten', destroyed: 'zerstört', recyclers: 'Recycler', metal: 'Metall', crystal: 'Kristall', deuterium: 'Deuterium', units: 'Einheiten', tech: 'Waffen / Schilde / Panzerung', repaired: 'repariert', sim: 'Simulation', fuel: 'Flug', recycled: 'Abgebaut', lostShort: 'Verluste' , reapers: 'Reaper', reaped: 'ernten', left: 'Rest', lootIf: 'Beute je nach Ziel', honorable: 'ehrenhaft', bandit: 'Bandit', normal: 'normal', estimate: 'Schätzung' },
    es: { raids: 'Ataques siguientes', missiles: 'Misiles', missileSub: 'defensas destruidas', fuelUsed: 'Deuterio del vuelo', fuelAuto: 'calculado', title: 'Combate', vs: 'contra', att: 'Atacante', def: 'Defensor', rounds: 'rondas', round1: 'ronda', win_attacker: 'Gana el atacante', win_defender: 'Gana el defensor', win_draw: 'Empate', win_null: 'Resultado desconocido',
      loot: 'Botín', debris: 'Escombros', moon: 'Luna', moonMade: 'se ha formado una luna', lost: 'Pérdidas', balance: 'Balance', result: 'Resultado', none: 'sin unidades', destroyed: 'destruido', recyclers: 'recicladores', metal: 'metal', crystal: 'cristal', deuterium: 'deuterio', units: 'unidades', tech: 'Armas / Escudos / Blindaje', repaired: 'reparadas', sim: 'Simulación', fuel: 'vuelo', recycled: 'Reciclado', lostShort: 'pérdidas' , reapers: 'Segadores', reaped: 'recogen', left: 'resto', lootIf: 'Botín según el objetivo', honorable: 'honorable', bandit: 'bandido', normal: 'normal', estimate: 'estimación' }
  };
  const LOCALE = { fr: 'fr-FR', en: 'en-GB', de: 'de-DE', es: 'es-ES' };
  const nf = (n, lang) => Math.round(n || 0).toLocaleString(LOCALE[lang] || 'fr-FR');
  /** 1 234 567 → « 1,23 M » ; sert aux grands totaux. */
  function short(n, lang) {
    const a = Math.abs(n || 0), sign = n < 0 ? '−' : '';
    const f = (v, u) => sign + v.toLocaleString(LOCALE[lang] || 'fr-FR', { maximumFractionDigits: v < 10 ? 2 : v < 100 ? 1 : 0 }) + ' ' + u;
    if (a >= 1e9) return f(a / 1e9, lang === 'de' ? 'Mrd' : lang === 'en' ? 'bn' : 'Md');
    if (a >= 1e6) return f(a / 1e6, lang === 'de' ? 'Mio' : 'M');
    if (a >= 1e4) return f(a / 1e3, 'k');
    return sign + nf(a, lang);
  }
  const signed = (n, lang) => (n >= 0 ? '+' : '−') + short(Math.abs(n), lang);

  /** Modèle commun à tous les formats : lignes typées que chaque format habille à sa façon. */
  function model(B, opts) {
    opts = opts || {};
    const lang = L[opts.lang] ? opts.lang : 'fr', t = L[lang];
    const S = summarize(B, opts);
    const anon = (p, i) => opts.anonymize ? (p.role === 'attacker' ? t.att : t.def) + (i ? ' ' + (i + 1) : '') : (p.tag && opts.showTags !== false ? '[' + p.tag + '] ' : '') + (p.name || (p.role === 'attacker' ? t.att : t.def));
    const sides = [['attacker', S.A], ['defender', S.D]].map(([role, s]) => {
      // Fusion des flottes d'un même joueur (plusieurs flottes en ACS) : une seule ligne par joueur
      let src = s.people;
      if (opts.merge !== false) { const seen = new Set(); src = src.filter((p) => { const k = (p.name || '') + '|' + (p.coords || ''); if (p.name && seen.has(k)) return false; seen.add(k); return true; }); }
      const people = src.map((p, i) => ({
        label: anon(p, i), coords: opts.hideCoords ? '' : (p.coords || ''),
        tech: opts.hideTech || p.tech.weapons == null ? '' : [p.tech.weapons, p.tech.shields, p.tech.armour].map((x) => (x == null ? '?' : x) + ' %').join(' / ')
      }));
      const ids = SHIPS.concat(DEFS).filter((id) => id in s.start && s.start[id] > 0);
      let units = ids.map((id) => ({ id, name: unitName(id, lang), start: s.start[id], end: s.end[id], lost: s.start[id] - s.end[id], repaired: role === 'defender' ? (+(B.repaired || {})[id] || 0) : 0 }));
      const allUnits = units;
      if (opts.layout === 'losses') units = units.filter((u) => u.lost > 0);
      if (opts.layout === 'summary') units = [];
      return { role, title: role === 'attacker' ? t.att : t.def, people, units, cost: s.cost, wiped: allUnits.length > 0 && allUnits.every((u) => u.end === 0) };
    });
    const names = (k) => sides[k].people.map((p) => p.label).join(', ') || sides[k].title;
    let title = names(0) + ' ' + t.vs + ' ' + names(1);
    const tpl = String(opts.titleTpl || '').trim();
    if (tpl) {
      // Titre personnalisé : {{att}} {{def}} {{td}} (pertes totales) {{tda}} {{tdd}} {{loot}} {{debris}} {{gain}} {{coords}} {{date}} {{moon}} {{rounds}}
      const big = (n) => nf(Math.round(n), lang);
      const V = { att: names(0), def: names(1), td: big(S.totalLoss), tda: big(S.A.cost.total), tdd: big(S.D.cost.total), loot: big(S.lootTotal + (S.raids ? S.raids.loot : 0)),
        debris: big(S.debrisTotal), gain: signed(S.gainA, lang), gaind: signed(S.gainD, lang), coords: opts.hideCoords ? '' : (B.coords || ''), date: opts.hideTime ? String(B.date || '').split(' ')[0] : (B.date || ''),
        moon: S.moonChance + ' %', rounds: B.rounds || '' };
      title = tpl.replace(/\{\{\s*(\w+)\s*\}\}/g, (m0, k) => (k in V ? String(V[k]) : m0)).slice(0, 160);
    }
    return { lang, t, B, S, sides, layout: opts.layout || 'full', skin: skinOf(opts), date: opts.hideTime && B.date ? String(B.date).split(' ')[0] : B.date, rounds: B.rounds, sim: B.source === 'sim', winPct: B.winPct || null,
      hideCoords: !!opts.hideCoords, winner: S.winner, title, opts };
  }


  /** « Débris 7,8 M · faucheurs ≈ 2,3 M (50) · reste 5,5 M → 275 recycleurs » */
  function recoveryLine(M) {
    const S = M.S, t = M.t;
    if (!S.debrisTotal) return '';
    let s = t.debris + ' ' + short(S.debrisTotal, M.lang);
    if (S.reapers) s += ' · ' + t.reapers + ' (' + nf(S.reapers.count, M.lang) + ') ' + t.reaped + ' ' + (S.reapers.estimated ? '≈ ' : '') + short(S.reapers.harvest, M.lang) + ' · ' + t.left + ' ' + short(S.debrisLeft, M.lang);
    return s + ' → ' + nf(S.recyclers, M.lang) + ' ' + t.recyclers;
  }
  function lootIfLine(M) {
    const S = M.S, t = M.t;
    if (!S.lootAt) return '';
    return t.lootIf + ' : ' + t.normal + ' 50 % ' + short(S.lootAt[50], M.lang) + ' · ' + t.honorable + ' 75 % ' + short(S.lootAt[75], M.lang) + ' · ' + t.bandit + ' 100 % ' + short(S.lootAt[100], M.lang);
  }
  /** Tuiles du résumé, communes à l'image et à la page HTML : [libellé, valeur, détail, bon/mauvais]. */
  function tilesOf(M, opts) {
    const S = M.S, t = M.t, L2 = M.lang, adv = opts.advanced !== false, out = [];
    if (S.lootTotal) out.push([t.loot, short(S.lootTotal, L2), resLine(S.loot, M)]);
    out.push([t.debris, short(S.debrisTotal, L2), nf(S.recyclers, L2) + ' ' + t.recyclers + (S.reapers ? ' · ' + t.left + ' ' + short(S.debrisLeft, L2) : '')]);
    if (adv && S.reapers) out.push([t.reapers + ' (' + nf(S.reapers.count, L2) + ')', (S.reapers.estimated ? '≈ ' : '') + short(S.reapers.harvest, L2), t.reaped + (S.reapers.estimated ? ' · ' + t.estimate : '')]);
    if (adv && S.lootAt) out.push([t.lootIf, short(S.lootAt[75], L2) + ' / ' + short(S.lootAt[100], L2), t.honorable + ' 75 % / ' + t.bandit + ' 100 %']);
    if (S.harvest) out.push([t.recycled, short(S.harvested, L2), nf(S.harvest.recyclers, L2) + ' ' + t.recyclers + (S.hvD ? ' · ' + t.att + ' ' + short(S.hvA, L2) + ' / ' + t.def + ' ' + short(S.hvD, L2) : '')]);
    if (S.raids) out.push([t.raids + ' (' + S.raids.n + ')', '+' + short(S.raids.loot, L2), t.lost + ' ' + short(S.raids.lossA, L2) + ' / ' + short(S.raids.lossD, L2)]);
    if (S.missiles) out.push([t.missiles + ' (' + nf(S.missiles.sent, L2) + ')', '−' + short(S.missiles.defLoss, L2), t.missileSub]);
    if (adv && S.fuel) out.push([t.fuelUsed, '−' + short(S.fuel, L2), S.fuelAuto ? t.fuelAuto : '']);
    if (opts.showMoon !== false) out.push([t.moon, S.moonChance + ' %', M.B.moonCreated ? t.moonMade : '']);
    if (opts.showBalance !== false) {
      out.push([t.balance + ' · ' + t.att, signed(S.gainA, L2), '', S.gainA >= 0]);
      out.push([t.balance + ' · ' + t.def, signed(S.gainD, L2), '', S.gainD >= 0]);
    }
    return out;
  }
  /** Lignes ajoutées aux formats texte : raids suivants, missiles, deutérium. */
  function extraLines(M, opts) {
    const S = M.S, t = M.t, L2 = M.lang, out = [];
    if (S.raids) out.push(t.raids + ' (' + S.raids.n + ') : ' + t.loot + ' +' + short(S.raids.loot, L2) + ' · ' + t.lost + ' ' + short(S.raids.lossA, L2) + ' / ' + short(S.raids.lossD, L2));
    if (S.missiles) out.push(t.missiles + ' (' + nf(S.missiles.sent, L2) + ') : ' + t.missileSub + ' ' + short(S.missiles.defLoss, L2));
    if (opts.advanced !== false && S.fuel) out.push(t.fuelUsed + ' : ' + short(S.fuel, L2) + (S.fuelAuto ? ' (' + t.fuelAuto + ')' : ''));
    if (S.hvD) out.push(t.recycled + ' : ' + t.att + ' ' + short(S.hvA, L2) + ' · ' + t.def + ' ' + short(S.hvD, L2));
    return out;
  }
  function resLine(r, M) { return [['metal', r.metal], ['crystal', r.crystal], ['deuterium', r.deuterium]].filter(([, v]) => v).map(([k, v]) => short(v, M.lang) + ' ' + M.t[k]).join(' · ') || '0'; }
  function meta(M) {
    const bits = [];
    if (M.date) bits.push(M.date);
    const c = M.B.coords && !M.hideCoords ? M.B.coords : (M.sides[1].people[0] && M.sides[1].people[0].coords);
    if (c) bits.push('[' + c + ']');
    if (M.rounds) bits.push(M.rounds + ' ' + (M.rounds > 1 ? M.t.rounds : M.t.round1));
    if (M.sim) bits.push(M.t.sim);
    return bits.join(' · ');
  }
  function resultText(M) {
    let s = M.t['win_' + (M.winner || 'null')];
    if (M.winPct) s += ' (' + M.winPct.attacker + ' % / ' + M.winPct.defender + ' % / ' + M.winPct.draw + ' %)';
    return s;
  }

  function toDiscord(M, opts) {
    const t = M.t, out = [];
    out.push('## ⚔️ ' + M.title);
    const mt = meta(M); if (mt) out.push('-# ' + mt);
    for (const s of M.sides) {
      out.push('');
      out.push('**' + (s.role === 'attacker' ? '🗡️ ' : '🛡️ ') + s.title + '** — ' + (s.people.map((p) => p.label + (p.coords ? ' `' + p.coords + '`' : '')).join(', ') || '—'));
      s.people.forEach((p) => { if (p.tech) out.push('-# ' + t.tech + ' : ' + p.tech); });
      if (!s.units.length) out.push('> ' + t.none);
      for (const u of s.units) out.push('> ' + u.name + ' : ' + nf(u.start, M.lang) + ' → **' + nf(u.end, M.lang) + '**' + (u.lost ? '  (−' + nf(u.lost, M.lang) + ')' : '') + (u.repaired ? ' · ' + nf(u.repaired, M.lang) + ' ' + t.repaired : ''));
      if (s.cost.total) out.push('-# ' + t.lost + ' : ' + short(s.cost.total, M.lang));
    }
    out.push('', '**🏁 ' + resultText(M) + '**');
    if (M.S.lootTotal) out.push('💰 ' + t.loot + ' : ' + resLine(M.S.loot, M));
    if (opts.advanced !== false && M.S.lootAt) out.push('-# ' + lootIfLine(M));
    if (M.S.debrisTotal) out.push('♻️ ' + recoveryLine(M), '-# ' + resLine(M.S.debris, M));
    if (M.S.harvest) out.push('🚛 ' + t.recycled + ' : ' + resLine(M.S.harvest, M) + ' (' + nf(M.S.harvest.recyclers, M.lang) + ' ' + t.recyclers + ')');
    extraLines(M, opts).forEach((x) => out.push('➕ ' + x));
    if (opts.showMoon !== false && (M.S.moonChance || M.B.moonCreated)) out.push('🌙 ' + t.moon + ' : ' + M.S.moonChance + ' %' + (M.B.moonCreated ? ' — **' + t.moonMade + '**' : ''));
    if (opts.showBalance !== false) out.push('📊 ' + t.balance + ' : ' + t.att + ' **' + signed(M.S.gainA, M.lang) + '** · ' + t.def + ' **' + signed(M.S.gainD, M.lang) + '**');
    if (opts.notes) out.push('', opts.notes);
    out.push('-# Radar Galactique · radargalactique.com');
    return out.join('\n');
  }

  function toBBCode(M, opts) {
    const t = M.t, out = [];
    const k = skinOf(opts);
    const col = { attacker: k.att, defender: k.def, good: k.good, bad: k.bad, gold: k.accent, muted: k.muted };
    out.push('[align=center][size=18][b]' + M.title + '[/b][/size]');
    const mt = meta(M); if (mt) out.push('[color=' + col.muted + ']' + mt + '[/color]');
    out.push('[/align]');
    for (const s of M.sides) {
      out.push('', '[color=' + col[s.role] + '][b][size=14]' + s.title + '[/size][/b][/color] ' + (s.people.map((p) => '[b]' + p.label + '[/b]' + (p.coords ? ' [' + p.coords + ']' : '')).join(', ')));
      s.people.forEach((p) => { if (p.tech) out.push('[color=' + col.muted + '][size=10]' + t.tech + ' : ' + p.tech + '[/size][/color]'); });
      if (!s.units.length) out.push('[i]' + t.none + '[/i]');
      for (const u of s.units) out.push(u.name + ' : ' + nf(u.start, M.lang) + ' → [b]' + nf(u.end, M.lang) + '[/b]' + (u.lost ? ' [color=' + col.bad + '](−' + nf(u.lost, M.lang) + ')[/color]' : '') + (u.repaired ? ' [color=' + col.muted + ']' + nf(u.repaired, M.lang) + ' ' + t.repaired + '[/color]' : ''));
      if (s.cost.total) out.push('[color=' + col.muted + ']' + t.lost + ' : ' + short(s.cost.total, M.lang) + '[/color]');
    }
    out.push('', '[align=center][b][size=14][color=' + col.gold + ']' + resultText(M) + '[/color][/size][/b]');
    if (M.S.lootTotal) out.push(t.loot + ' : [b]' + resLine(M.S.loot, M) + '[/b]');
    if (opts.advanced !== false && M.S.lootAt) out.push('[color=' + col.muted + '][size=10]' + lootIfLine(M) + '[/size][/color]');
    if (M.S.debrisTotal) out.push('[b]' + recoveryLine(M) + '[/b]', '[color=' + col.muted + '][size=10]' + resLine(M.S.debris, M) + '[/size][/color]');
    if (M.S.harvest) out.push(t.recycled + ' : [b]' + resLine(M.S.harvest, M) + '[/b] (' + nf(M.S.harvest.recyclers, M.lang) + ' ' + t.recyclers + ')');
    extraLines(M, opts).forEach((x) => out.push(x));
    if (opts.showMoon !== false && (M.S.moonChance || M.B.moonCreated)) out.push(t.moon + ' : ' + M.S.moonChance + ' %' + (M.B.moonCreated ? ' — [b]' + t.moonMade + '[/b]' : ''));
    if (opts.showBalance !== false) {
      const g = (n) => '[color=' + (n >= 0 ? col.good : col.bad) + '][b]' + signed(n, M.lang) + '[/b][/color]';
      out.push(t.balance + ' : ' + t.att + ' ' + g(M.S.gainA) + ' · ' + t.def + ' ' + g(M.S.gainD));
    }
    out.push('[/align]');
    if (opts.notes) out.push('', opts.notes);
    out.push('', '[size=9][color=' + col.muted + ']Radar Galactique · radargalactique.com[/color][/size]');
    return out.join('\n');
  }

  function toText(M, opts) {
    const t = M.t, out = [];
    out.push(M.title.toUpperCase());
    const mt = meta(M); if (mt) out.push(mt);
    for (const s of M.sides) {
      out.push('', s.title + ' — ' + (s.people.map((p) => p.label + (p.coords ? ' [' + p.coords + ']' : '')).join(', ') || '—'));
      s.people.forEach((p) => { if (p.tech) out.push('  ' + t.tech + ' : ' + p.tech); });
      if (!s.units.length) out.push('  ' + t.none);
      const w = Math.max(0, ...s.units.map((u) => u.name.length));
      for (const u of s.units) out.push('  ' + u.name.padEnd(w) + '  ' + nf(u.start, M.lang).padStart(9) + ' → ' + nf(u.end, M.lang).padStart(9) + (u.lost ? '  (−' + nf(u.lost, M.lang) + ')' : ''));
      if (s.cost.total) out.push('  ' + t.lost + ' : ' + short(s.cost.total, M.lang));
    }
    out.push('', t.result + ' : ' + resultText(M));
    if (M.S.lootTotal) out.push(t.loot + ' : ' + resLine(M.S.loot, M));
    if (opts.advanced !== false && M.S.lootAt) out.push(lootIfLine(M));
    if (M.S.debrisTotal) out.push(recoveryLine(M) + ' (' + resLine(M.S.debris, M) + ')');
    if (M.S.harvest) out.push(t.recycled + ' : ' + resLine(M.S.harvest, M) + ' (' + nf(M.S.harvest.recyclers, M.lang) + ' ' + t.recyclers + ')');
    extraLines(M, opts).forEach((x) => out.push(x));
    if (opts.showMoon !== false && (M.S.moonChance || M.B.moonCreated)) out.push(t.moon + ' : ' + M.S.moonChance + ' %' + (M.B.moonCreated ? ' — ' + t.moonMade : ''));
    if (opts.showBalance !== false) out.push(t.balance + ' : ' + t.att + ' ' + signed(M.S.gainA, M.lang) + ' · ' + t.def + ' ' + signed(M.S.gainD, M.lang));
    if (opts.notes) out.push('', opts.notes);
    out.push('', '— Radar Galactique · radargalactique.com');
    return out.join('\n');
  }

  /** Carte image (PNG) : se colle partout, même là où le BBCode ne passe pas. Couleurs du design choisi. */
  function drawCard(canvas, M, opts) {
    opts = opts || {};
    let K = skinOf(opts);
    if (K.auto) K = autoSkin(K, M);
    const W = 1080, pad = 48, colW = (W - pad * 3) / 2, rowH = 40;
    const rows = Math.max(1, ...M.sides.map((s) => s.units.length + s.people.length * 1.2));
    const tilesN = tilesOf(M, opts).length;
    const H = Math.round(200 + rows * rowH + 170 + Math.ceil(tilesN / 3) * 112 + (opts.notes ? 50 : 0));
    canvas.width = W; canvas.height = H;
    const c = canvas.getContext('2d');
    const font = (w, sz) => w + ' ' + sz + 'px Inter, "Segoe UI", system-ui, sans-serif';
    const fit = (txt, max, size, weight) => { let sz = size; c.font = font(weight, sz); while (c.measureText(txt).width > max && sz > 12) { sz -= 1; c.font = font(weight, sz); } return txt; };
    const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, K.bg[0]); g.addColorStop(1, K.bg[1]);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    const pic = K.img ? bgImage(K.img, () => drawCard(canvas, M, opts)) : null;
    if (pic) {
      // Image calée à droite, à la hauteur de la carte ; voile sombre à gauche pour la lisibilité
      const sc = Math.max(W / pic.width, H / pic.height), iw = pic.width * sc, ih = pic.height * sc;
      c.drawImage(pic, W - iw, (H - ih) / 2, iw, ih);
      const v = c.createLinearGradient(0, 0, W, 0); v.addColorStop(0, 'rgba(3,8,14,0.82)'); v.addColorStop(0.55, 'rgba(3,8,14,0.45)'); v.addColorStop(1, 'rgba(3,8,14,0.15)');
      c.fillStyle = v; c.fillRect(0, 0, W, H);
    }
    // Liseré aux couleurs des deux camps
    const band = c.createLinearGradient(0, 0, W, 0); band.addColorStop(0, K.att); band.addColorStop(1, K.def);
    c.fillStyle = band; c.fillRect(0, 0, W, 6);
    c.textBaseline = 'alphabetic';
    c.fillStyle = K.ink; fit(M.title, W - pad * 2 - (K.rank ? 180 : 0), 40, 700); c.fillText(M.title, pad, 78);
    c.fillStyle = K.muted; c.font = font(500, 22); c.fillText(meta(M), pad, 114);
    if (K.rank) { c.font = font(800, 15); const tw = c.measureText(K.rank).width; c.fillStyle = 'rgba(0,0,0,0.45)'; roundRect(c, W - pad - tw - 28, 26, tw + 28, 30, 15); c.fill(); c.strokeStyle = K.accent; c.lineWidth = 1.5; c.stroke(); c.fillStyle = K.accent; c.fillText(K.rank, W - pad - tw - 14, 47); }
    const top = 170;
    M.sides.forEach((s, k) => {
      const x = pad + k * (colW + pad);
      const accent = s.role === 'attacker' ? K.att : K.def;
      c.fillStyle = K.panel; roundRect(c, x - 16, top - 38, colW + 32, rows * rowH + 64, 18); c.fill();
      c.fillStyle = accent; c.font = font(800, 22); c.fillText(s.title.toUpperCase(), x, top);
      if (s.cost.total) { c.textAlign = 'right'; c.fillStyle = K.muted; c.font = font(600, 17); c.fillText(M.t.lostShort + ' ' + short(s.cost.total, M.lang), x + colW, top); c.textAlign = 'left'; }
      let y = top + 40;
      s.people.forEach((p) => {
        c.fillStyle = K.ink; fit(p.label, colW - 10, 22, 650); c.fillText(p.label, x, y);
        const sub = [p.coords, p.tech].filter(Boolean).join(' · ');
        if (sub) { c.fillStyle = K.muted; fit(sub, colW, 16, 400); c.fillText(sub, x, y + 22); }
        y += rowH + 8;
      });
      if (!s.units.length && M.layout !== 'summary') { c.fillStyle = K.muted; c.font = font(400, 20); c.fillText(M.t.none, x, y); }
      s.units.forEach((u) => {
        c.fillStyle = K.ink2; fit(u.name, colW * 0.52, 20, 500); c.fillText(u.name, x, y);
        c.textAlign = 'right';
        c.fillStyle = u.end === 0 ? K.bad : K.ink; c.font = font(700, 20); c.fillText(nf(u.end, M.lang), x + colW - 110, y);
        c.fillStyle = K.muted; c.font = font(400, 16); c.fillText('/ ' + nf(u.start, M.lang), x + colW, y);
        c.textAlign = 'left';
        y += rowH;
      });
    });
    let y = top + rows * rowH + 92;
    c.fillStyle = K.accent; c.font = font(800, 30); c.fillText(resultText(M), pad, y);
    y += 26;
    const tiles = tilesOf(M, opts);
    const per = 3, tw = (W - pad * 2 - (per - 1) * 16) / per;
    tiles.forEach((tl, i) => {
      const tx = pad + (i % per) * (tw + 16), ty = y + Math.floor(i / per) * 112;
      c.fillStyle = K.panel; roundRect(c, tx, ty, tw, 96, 14); c.fill();
      c.fillStyle = K.muted; c.font = font(500, 17); c.fillText(tl[0], tx + 18, ty + 30);
      c.fillStyle = tl[3] === true ? K.good : tl[3] === false ? K.bad : K.ink; c.font = font(800, 28); c.fillText(tl[1], tx + 18, ty + 66);
      if (tl[2]) { c.fillStyle = K.muted; fit(tl[2], tw - 36, 14, 400); c.fillText(tl[2], tx + 18, ty + 87); }
    });
    if (opts.notes) { c.fillStyle = K.ink2; fit(String(opts.notes).split('\n')[0], W - pad * 2, 18, 400); c.fillText(String(opts.notes).split('\n')[0], pad, H - 62); }
    c.fillStyle = K.muted; c.font = font(600, 15); c.fillText('Radar Galactique · radargalactique.com', pad, H - 24);
    return canvas;
  }

  /** Version HTML (page publique d'un combat partagé). Tout le texte est échappé. */
  const esc = (x) => String(x == null ? '' : x).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  function toHTML(M, opts) {
    opts = opts || {};
    let K = skinOf(opts); const t = M.t;
    if (K.auto) K = autoSkin(K, M);
    const vars = '--k-bg1:' + K.bg[0] + ';--k-bg2:' + K.bg[1] + ';--k-panel:' + K.panel + ';--k-ink:' + K.ink + ';--k-ink2:' + K.ink2 + ';--k-muted:' + K.muted +
      (K.img ? ';--k-img:url(' + K.img + ')' : '') + ';--k-accent:' + K.accent + ';--k-att:' + K.att + ';--k-def:' + K.def + ';--k-good:' + K.good + ';--k-bad:' + K.bad;
    const side = (s) => '<section class="cr-side ' + s.role + '"><header><h3>' + esc(s.title) + '</h3>' + (s.cost.total ? '<span>' + esc(t.lostShort + ' ' + short(s.cost.total, M.lang)) + '</span>' : '') + '</header>' +
      s.people.map((p) => '<div class="cr-who"><strong translate="no">' + esc(p.label) + '</strong>' + ([p.coords, p.tech].filter(Boolean).length ? '<small>' + esc([p.coords, p.tech].filter(Boolean).join(' · ')) + '</small>' : '') + '</div>').join('') +
      (s.units.length ? '<table><tbody>' + s.units.map((u) => '<tr><th scope="row">' + esc(u.name) + '</th><td class="' + (u.end === 0 ? 'zero' : '') + '">' + esc(nf(u.end, M.lang)) + '</td><td class="of">/ ' + esc(nf(u.start, M.lang)) + '</td><td class="lost">' + (u.lost ? '−' + esc(nf(u.lost, M.lang)) : '') + '</td></tr>').join('') + '</tbody></table>'
        : (M.layout === 'summary' ? '' : '<p class="cr-none">' + esc(t.none) + '</p>')) + '</section>';
    const tile = (label, value, sub, cls) => '<div class="cr-tile ' + (cls || '') + '"><span>' + esc(label) + '</span><b>' + esc(value) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</div>';
    const tiles = tilesOf(M, opts).map((x) => tile(x[0], x[1], x[2], x[3] === true ? 'good' : x[3] === false ? 'bad' : ''));
    return '<article class="cr-card" style="' + vars + '"><header class="cr-head"><h2 translate="no">' + esc(M.title) + '</h2><p>' + esc(meta(M)) + '</p></header>' +
      '<div class="cr-sides">' + M.sides.map(side).join('') + '</div><p class="cr-result">' + esc(resultText(M)) + '</p><div class="cr-tiles">' + tiles.join('') + '</div>' +
      (opts.notes ? '<p class="cr-notes">' + esc(opts.notes) + '</p>' : '') + '</article>';
  }

  function roundRect(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }

  /** Bataille à partir du dernier combat simulé (mêmes champs que parse). */
  function fromSim(sim) {
    const A = sim.A || {}, D = sim.D || {}, r = sim.r || {};
    const end = (start, loss) => { const o = {}; for (const id in start) o[id] = Math.max(0, Math.round(start[id] - (loss[id] || 0))); return o; };
    const tech = (t) => t ? { weapons: (t.weapons || 0) * 10, shields: (t.shield || 0) * 10, armour: (t.armor || 0) * 10 } : {};
    return {
      date: null, rounds: Math.round(r.rounds || 0), winner: r.winPct ? (r.winPct.attacker >= 50 ? 'attacker' : r.winPct.defender >= 50 ? 'defender' : 'draw') : null,
      winPct: r.winPct || null,
      participants: [
        { role: 'attacker', name: sim.names && sim.names.a || '', tag: '', coords: sim.coords && sim.coords.a || null, tech: tech(sim.techA), start: Object.assign({}, A), end: end(A, r.lossA || {}), destroyed: false },
        { role: 'defender', name: sim.names && sim.names.d || '', tag: '', coords: sim.coords && sim.coords.d || null, tech: tech(sim.techD), start: Object.assign({}, D), end: end(D, r.lossD || {}), destroyed: false }
      ],
      loot: sim.loot ? { metal: sim.loot.metal, crystal: sim.loot.crystal, deuterium: sim.loot.deuterium } : null,
      debris: r.debris ? { metal: r.debris.metal, crystal: r.debris.crystal, deuterium: 0 } : null,
      moonChance: r.moonChance != null ? r.moonChance : null, moonCreated: false, lostUnits: {}, repaired: {}, warnings: [], source: 'sim'
    };
  }

  // ------------------------------------------------------------ Rapport de combat lu dans les données cachées du jeu
  /**
   * Bloc caché d'un rapport de combat (`data-raw-fleets`, `data-raw-result`) → bataille.
   * Le jeu donne les vaisseaux engagés et la valeur des pertes de chaque camp, pas toujours le détail par type :
   * - pertes nulles → rien de détruit ; pertes égales à la valeur du camp → camp anéanti ;
   * - sinon, si le jeu donne un reste par type, il est pris ; à défaut, pertes réparties à proportion (estimation signalée).
   */
  function fromRaw(fleets, res, o) {
    o = o || {};
    const C = root.RadarCalc;
    res = res || {};
    const B = { date: o.date || null, rounds: +(res.combatRounds && res.combatRounds.length || res.rounds || 0) || 0, winner: null, participants: [], loot: null, debris: null,
      moonChance: null, moonCreated: false, lostUnits: {}, lostValue: {}, repaired: {}, warnings: [], source: 'game', key: o.key || null };
    const w = res.winner; B.winner = w === 'attacker' || w === 'defender' ? w : (w === 'none' || w === 'draw') ? 'draw' : null;
    const val = (u) => { let t = 0; for (const id in u) { const x = C && C.UNITS[id]; if (x) t += u[id] * (x[1] + x[2] + x[3]); } return t; };
    const pick = (x, ks) => { for (const k of ks) if (x[k] != null && !isNaN(+x[k])) return +x[k]; return null; };
    for (const f of (Array.isArray(fleets) ? fleets : [])) {
      if (!f || (f.side !== 'attacker' && f.side !== 'defender')) continue;
      const start = {}, left = {};
      let known = true;
      for (const t of (Array.isArray(f.combatTechnologies) ? f.combatTechnologies : [])) {
        const id = +t.technologyId, n = +t.amount || 0;
        if (!id || !n) continue;
        start[id] = (start[id] || 0) + n;
        const rem = pick(t, ['remainingAmount', 'amountAfter', 'remaining', 'survived']);
        const lost = pick(t, ['lostAmount', 'amountLost', 'lost', 'destroyed']);
        if (rem != null) left[id] = (left[id] || 0) + rem; else if (lost != null) left[id] = (left[id] || 0) + Math.max(0, n - lost); else known = false;
      }
      const so = f.spaceObject || {}, pl = f.player || {};
      const co = so.coordinates;
      const coords = typeof co === 'string' ? co : co && co.galaxy ? co.galaxy + ':' + co.system + ':' + co.position : (f.side === 'defender' ? o.coords || null : null);
      const tc = f.combatTechnologyBonuses || f.technologies || {};
      const meName = o.me && o.me.name && (String(pl.id || '') === String(o.me.id || '-') || !pl.name) ? o.me.name : '';
      B.participants.push({ role: f.side, name: pl.name || pl.playerName || f.playerName || f.ownerName || meName || '', me: !!(o.me && String(pl.id || '') === String(o.me.id || '-')), tag: (f.alliance && f.alliance.tag) || '', coords, playerId: pl.id || null,
        tech: { weapons: +tc.weapons || +tc.weapon || 0, shields: +tc.shields || +tc.shield || 0, armour: +tc.armour || +tc.armor || 0 },
        start, end: known ? left : null, destroyed: false });
    }
    for (const x of (Array.isArray(res.totalValueOfUnitsLost) ? res.totalValueOfUnitsLost : [])) if (x && (x.side === 'attacker' || x.side === 'defender')) B.lostValue[x.side] = +x.value || 0;
    let estimated = false;
    for (const side of ['attacker', 'defender']) {
      const ps = B.participants.filter((p) => p.role === side && !p.end);
      if (!ps.length) continue;
      const lv = B.lostValue[side];
      const total = ps.reduce((t, p) => t + val(p.start), 0);
      let ratio = lv == null ? null : lv <= 0 ? 0 : total > 0 && lv >= total * 0.995 ? 1 : total > 0 ? lv / total : null;
      if (ratio == null) continue;
      if (ratio > 0 && ratio < 1) estimated = true;
      for (const p of ps) { p.end = {}; for (const id in p.start) p.end[id] = Math.max(0, Math.round(p.start[id] * (1 - ratio))); p.destroyed = ratio === 1; }
    }
    if (estimated) B.warnings.push('Le jeu ne donne que la valeur des pertes : les unités détruites sont estimées à proportion. Corrige-les si tu les connais (ou colle la clé du rapport).');
    const rs = (list, k) => { const r = { metal: 0, crystal: 0, deuterium: 0 }; for (const x of (Array.isArray(list) ? list : [])) if (x && x.resource in r) r[x.resource] += +x[k] || 0; return r; };
    if (res.loot) { B.loot = rs(res.loot.resources, 'amount'); B.lootPct = res.loot.percentage != null ? +res.loot.percentage : null; }
    if (res.debris) {
      B.debris = rs(res.debris.resources, 'total');
      // Certaines versions donnent ce que les faucheurs ont déjà pris (reaped / harvested) : la part attribuée à l'attaquant par défaut
      const rp = (Array.isArray(res.debris.resources) ? res.debris.resources : []).reduce((t, x) => t + (+(x && (x.reaped || x.harvested || x.reapedAmount)) || 0), 0);
      if (rp > 0) B.reaped = { attacker: rp };
    }
    if (res.moonCreation) { B.moonChance = +res.moonCreation.chance || 0; B.moonCreated = !!(res.moonCreation.created || res.moonCreation.moonCreated); }
    if (!B.participants.length) B.warnings.push('Aucune flotte dans les données du rapport.');
    return B;
  }


  // ------------------------------------------------------------ Rapport d'espionnage
  const TECH_RX = {
    weapons: /(technologie\s+armes|weapons?\s+technology|waffentechnik|tecnolog[ií]a\s+militar|tecnolog[ií]a\s+de\s+armas)\D{0,12}(\d{1,2})\b/i,
    shield: /(technologie\s+bouclier|shielding\s+technology|schildtechnik|tecnolog[ií]a\s+de\s+defensa|tecnolog[ií]a\s+de\s+escudos?)\D{0,12}(\d{1,2})\b/i,
    armor: /(protection\s+des\s+vaisseaux(?:\s+spatiaux)?|technologie\s+protection|armou?r\s+technology|raumschiffpanzerung|tecnolog[ií]a\s+de\s+blindaje)\D{0,12}(\d{1,2})\b/i,
    combustion: /(r[ée]acteur\s+[àa]\s+combustion|combustion\s+drive|verbrennungstriebwerk|motor\s+de\s+combusti[óo]n)\D{0,12}(\d{1,2})\b/i,
    impulse: /(r[ée]acteur\s+[àa]\s+impulsion|impulse\s+drive|impulstriebwerk|motor\s+de\s+impulso)\D{0,12}(\d{1,2})\b/i,
    hyperspace: /(propulsion\s+hyperespace|hyperspace\s+drive|hyperraumantrieb|propulsor\s+hiperespacial)\D{0,12}(\d{1,2})\b/i,
    hyperTech: /(technologie\s+hyperespace|hyperspace\s+technology|hyperraumtechnik|tecnolog[ií]a\s+de\s+hiperespacio)\D{0,12}(\d{1,2})\b/i,
    astrophysics: /(astrophysique|astrophysics|astrophysik|astrof[ií]sica|astrofisica)\D{0,12}(\d{1,2})\b/i
  };
  /**
   * Rapport d'espionnage → { name, coords, resources, units, tech, found }.
   * Les bâtiments et recherches sans rapport avec le combat sont ignorés.
   */
  function parseSpy(text) {
    const src = String(text || '').replace(/\r/g, '').replace(/[\u00a0\u202f]/g, ' ');
    const out = { name: '', coords: null, resources: { metal: 0, crystal: 0, deuterium: 0 }, units: {}, tech: {}, found: 0 };
    const c = RX.coords.exec(src) || /(\d{1,2}):(\d{1,3}):(\d{1,2})/.exec(src);
    if (c) out.coords = c[1] + ':' + c[2] + ':' + c[3];
    const who = /(?:joueur|player|spieler|jugador)\s*:?\s*([^\n()\[\]]{2,30}?)(?=\)|\s+(?:le|on|am|el)\s|\n|$)/i.exec(src);
    if (who) out.name = who[1].trim();
    const res = [['metal', /(?:m[ée]tal|metal|metall)\s*:?\s*(\d[\d.,]*(?:\s?(?:k|M|Mio|Mrd|Md|bn)\b)?)/i],
      ['crystal', /(?:cristal|crystal|kristall)\s*:?\s*(\d[\d.,]*(?:\s?(?:k|M|Mio|Mrd|Md|bn)\b)?)/i],
      ['deuterium', /(?:deut[ée]rium|deuterium|deuterio)\s*:?\s*(\d[\d.,]*(?:\s?(?:k|M|Mio|Mrd|Md|bn)\b)?)/i]];
    for (const [k, rx] of res) { const m = rx.exec(src); if (m) { out.resources[k] = toNum(m[1]); out.found++; } }
    for (const k in TECH_RX) { const m = TECH_RX[k].exec(src); if (m) { out.tech[k] = +m[2]; out.found++; } }
    // Classe du joueur espionné (ligne « Classe : … » du rapport)
    const cl = /(?:classe|class|klasse|clase)\s*:?\s*(collecteur|collector|kollektor|recolector|g[ée]n[ée]ral|general|explorateur|discoverer|entdecker|descubridor)/i.exec(src);
    if (cl) out.cls = /^(collect|kollek|recolec)/i.test(cl[1]) ? 'collector' : /^g/i.test(cl[1]) ? 'general' : 'discoverer';
    // Cellules : séparées par des tabulations, deux espaces ou des retours à la ligne.
    const cells = src.split(/\n|\t| {2,}/).map((x) => x.trim()).filter(Boolean);
    const add = (id, n) => { if (id != null && n > 0) { out.units[id] = (out.units[id] || 0) + n; out.found++; } };
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      const id = lookup(cell.replace(/:$/, ''));
      if (id != null && i + 1 < cells.length && /^\d[\d.,]*$/.test(cells[i + 1])) { add(id, toNum(cells[i + 1])); i++; continue; }
      const m = /^(.+?)\s*:?\s+(\d[\d.,]*)$/.exec(cell);
      if (m && lookup(m[1]) != null) add(lookup(m[1]), toNum(m[2]));
    }
    return out;
  }

  root.RadarReport = { NAMES, SHIPS, DEFS, LANGS, lookup, unitName, toNum, parse, summarize, model, toDiscord, toBBCode, toText, drawCard, toHTML, fromSim, fromRaw, short, parseSpy, SKINS };
})(typeof globalThis !== 'undefined' ? globalThis : this);
