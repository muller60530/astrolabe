/*
 * Radar Galactique — formules OGame partagées par le site et l'extension.
 * Exposé sur globalThis.RadarCalc. Aucune dépendance, aucune requête réseau.
 *
 * Les caractéristiques des unités sont les valeurs de base publiques du jeu ;
 * elles sont à revérifier à chaque mise à jour majeure d'OGame.
 */
(function (root) {
  'use strict';

  // id: [nom, métal, cristal, deutérium, bouclier, attaque, vitesse, conso, fret, type]
  const U = {
    202: ['Petit transporteur', 2000, 2000, 0, 10, 5, 5000, 10, 5000, 'ship'],
    203: ['Grand transporteur', 6000, 6000, 0, 25, 5, 7500, 50, 25000, 'ship'],
    204: ['Chasseur léger', 3000, 1000, 0, 10, 50, 12500, 20, 50, 'ship'],
    205: ['Chasseur lourd', 6000, 4000, 0, 25, 150, 10000, 75, 100, 'ship'],
    206: ['Croiseur', 20000, 7000, 2000, 50, 400, 15000, 300, 800, 'ship'],
    207: ['Vaisseau de bataille', 45000, 15000, 0, 200, 1000, 10000, 500, 1500, 'ship'],
    215: ['Traqueur', 30000, 40000, 15000, 400, 700, 10000, 250, 750, 'ship'],
    211: ['Bombardier', 50000, 25000, 15000, 500, 1000, 4000, 700, 500, 'ship'],
    213: ['Destructeur', 60000, 50000, 15000, 500, 2000, 5000, 1000, 2000, 'ship'],
    214: ['Étoile de la mort', 5000000, 4000000, 1000000, 50000, 200000, 100, 1, 1000000, 'ship'],
    218: ['Faucheur', 85000, 55000, 20000, 700, 2800, 7000, 1100, 10000, 'ship'],
    219: ['Éclaireur', 8000, 15000, 8000, 100, 200, 12000, 300, 10000, 'ship'],
    208: ['Vaisseau de colonisation', 10000, 20000, 10000, 100, 50, 2500, 1000, 7500, 'ship'],
    209: ['Recycleur', 10000, 6000, 2000, 10, 1, 2000, 300, 20000, 'ship'],
    210: ['Sonde d\'espionnage', 0, 1000, 0, 0, 0, 100000000, 1, 0, 'ship'],
    212: ['Satellite solaire', 0, 2000, 500, 1, 1, 0, 0, 0, 'civil'],
    217: ['Foreuse', 2000, 2000, 1000, 1, 1, 0, 0, 0, 'civil'],
    401: ['Lanceur de missiles', 2000, 0, 0, 20, 80, 0, 0, 0, 'def'],
    402: ['Artillerie laser légère', 1500, 500, 0, 25, 100, 0, 0, 0, 'def'],
    403: ['Artillerie laser lourde', 6000, 2000, 0, 100, 250, 0, 0, 0, 'def'],
    404: ['Canon de Gauss', 20000, 15000, 2000, 200, 1100, 0, 0, 0, 'def'],
    405: ['Artillerie à ions', 5000, 3000, 0, 500, 150, 0, 0, 0, 'def'],
    406: ['Lanceur de plasma', 50000, 50000, 30000, 300, 3000, 0, 0, 0, 'def'],
    407: ['Petit bouclier', 10000, 10000, 0, 2000, 1, 0, 0, 0, 'def'],
    408: ['Grand bouclier', 50000, 50000, 0, 10000, 1, 0, 0, 0, 'def']
  };

  const BASIC = { 210: 5, 212: 5, 217: 5 };
  // Tirs rapides : tireur -> { cible: valeur }
  const RF = {
    202: BASIC, 203: BASIC, 204: BASIC,
    205: Object.assign({ 202: 3 }, BASIC),
    206: Object.assign({ 204: 6, 401: 10 }, BASIC),
    207: Object.assign({ 219: 5 }, BASIC),
    208: BASIC, 209: BASIC,
    211: Object.assign({ 401: 20, 402: 20, 403: 10, 405: 10, 404: 5, 406: 5 }, BASIC),
    213: Object.assign({ 402: 10, 215: 2 }, BASIC),
    214: { 210: 1250, 212: 1250, 217: 1250, 202: 250, 203: 250, 204: 200, 205: 100, 206: 33, 207: 30, 208: 250, 209: 250,
           211: 25, 213: 5, 215: 15, 218: 10, 219: 30, 401: 200, 402: 200, 403: 100, 404: 50, 405: 100 },
    215: Object.assign({ 202: 3, 203: 3, 205: 4, 206: 4, 207: 7 }, BASIC),
    218: Object.assign({ 207: 7, 211: 4, 213: 3 }, BASIC),
    219: Object.assign({ 206: 3, 204: 3, 205: 2 }, BASIC)
  };

  const SHIP_IDS = [202, 203, 204, 205, 206, 207, 215, 211, 213, 214, 218, 219, 208, 209, 210];
  const DEF_IDS = [401, 402, 403, 404, 405, 406, 407, 408];

  function name(id) { return U[id] ? U[id][0] : String(id); }

  // ------------------------------------------------------------ Déplacements
  function distance(a, b, s) {
    s = s || {};
    const gal = s.galaxies || 9, sys = s.systems || 499;
    const dg = s.donutGalaxy !== false, ds = s.donutSystem !== false;
    if (a[0] !== b[0]) { let d = Math.abs(a[0] - b[0]); if (dg) d = Math.min(d, gal - d); return 20000 * d; }
    if (a[1] !== b[1]) { let d = Math.abs(a[1] - b[1]); if (ds) d = Math.min(d, sys - d); return 2700 + 95 * d; }
    if (a[2] !== b[2]) return 1000 + 5 * Math.abs(a[2] - b[2]);
    return 5;
  }

  /** Vitesse effective d'un vaisseau selon les propulsions (combustion, impulsion, hyperespace). */
  function shipSpeed(id, t) {
    t = t || {};
    const c = t.combustion || 0, i = t.impulse || 0, h = t.hyperspace || 0;
    const bonus = 1 + (t.classBonus || 0);
    let base = U[id][6], v;
    switch (+id) {
      case 202: v = i >= 5 ? 10000 * (1 + 0.2 * i) : base * (1 + 0.1 * c); break;
      case 209: v = h >= 15 ? 6000 * (1 + 0.3 * h) : i >= 17 ? 4000 * (1 + 0.2 * i) : base * (1 + 0.1 * c); break;
      case 211: v = h >= 8 ? 5000 * (1 + 0.3 * h) : base * (1 + 0.2 * i); break;
      case 203: case 204: case 210: v = base * (1 + 0.1 * c); break;
      case 205: case 206: case 208: v = base * (1 + 0.2 * i); break;
      default: v = base * (1 + 0.3 * h);
    }
    return Math.floor(v * bonus);
  }

  function shipFuel(id, t) {
    if (+id === 202 && (t && t.impulse >= 5)) return 20;
    if (+id === 209 && t && t.hyperspace >= 15) return 900;
    if (+id === 209 && t && t.impulse >= 17) return 600;
    return U[id][7];
  }

  /** Durée en secondes. pct de 10 à 100 (5 possible pour la classe Général). */
  function duration(dist, speed, pct, fleetSpeed) {
    // Formule du jeu : 10 + 3500 / (pas × 0,1) × √(10 × distance / vitesse), pas = 1 à 10 (10 = 100 %), divisé par la vitesse des flottes
    const p = Math.max(1, Math.min(100, pct)) / 100;
    return Math.round((10 + (3500 / p) * Math.sqrt(10 * dist / Math.max(1, speed))) / Math.max(1, fleetSpeed || 1));
  }

  /** Consommation (aller simple) pour une flotte {id: nombre}. */
  function fuel(fleet, techs, dist, dur, fleetSpeed, deutFactor) {
    let total = 0;
    fleetSpeed = fleetSpeed || 1;
    for (const id in fleet) {
      const n = +fleet[id];
      if (!n || !U[id] || U[id][9] !== 'ship') continue;
      const sp = shipSpeed(id, techs);
      const sv = 35000 / Math.max(1, dur * fleetSpeed - 10) * Math.sqrt(dist * 10 / Math.max(1, sp));
      total += shipFuel(id, techs) * n * dist / 35000 * Math.pow(sv / 10 + 1, 2);
    }
    return Math.round(total * (deutFactor == null ? 1 : deutFactor)) + 1;
  }

  function slowest(fleet, techs) {
    let v = Infinity;
    for (const id in fleet) if (+fleet[id] > 0 && U[id] && U[id][9] === 'ship') v = Math.min(v, shipSpeed(id, techs));
    return v === Infinity ? 0 : v;
  }

  function cargo(fleet, hyperspace, bonusPerLevel) {
    let c = 0;
    const mult = 1 + (hyperspace || 0) * (bonusPerLevel == null ? 0.05 : bonusPerLevel);
    for (const id in fleet) if (U[id]) c += U[id][8] * (+fleet[id] || 0);
    return Math.floor(c * mult);
  }

  function parseCoords(s) {
    const m = /^\s*(\d{1,2})\s*:\s*(\d{1,3})\s*:\s*(\d{1,2})\s*$/.exec(String(s || ''));
    return m ? [+m[1], +m[2], +m[3]] : null;
  }

  function fmtDuration(s) {
    s = Math.max(0, Math.round(s));
    const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return (d ? d + ' j ' : '') + (d || h ? h + ' h ' + pad(m) + ' min' : m + ' min ' + pad(sec) + ' s');
  }

  function fmt(n) {
    if (n == null || isNaN(n)) return '—';
    return Math.round(n).toLocaleString((typeof document !== 'undefined' && document.documentElement.lang) || 'fr');
  }

  // ------------------------------------------------------------ Butin
  /**
   * Butin d'un raid : la part pillable (50 % par défaut) est prise dans l'ordre métal, cristal, deutérium
   * en remplissant le fret selon la règle OGame (un tiers chacun, puis le reste).
   */
  function plunder(res, capacity, ratio) {
    ratio = ratio == null ? 0.5 : ratio;
    const avail = { m: Math.floor(res.metal * ratio), c: Math.floor(res.crystal * ratio), d: Math.floor(res.deuterium * ratio) };
    let cap = capacity, got = { m: 0, c: 0, d: 0 };
    // Étape 1 : métal jusqu'à 1/3 du fret, puis cristal jusqu'à la moitié du reste, puis deutérium.
    let take = Math.min(cap / 3, avail.m); got.m += take; cap -= take;
    take = Math.min(cap / 2, avail.c); got.c += take; cap -= take;
    take = Math.min(cap, avail.d); got.d += take; cap -= take;
    // Étape 2 : le fret restant reprend métal puis cristal.
    take = Math.min(cap / 2, avail.m - got.m); got.m += take; cap -= take;
    take = Math.min(cap, avail.c - got.c); got.c += take; cap -= take;
    take = Math.min(cap, avail.m - got.m); got.m += take; cap -= take;
    got = { metal: Math.floor(got.m), crystal: Math.floor(got.c), deuterium: Math.floor(got.d) };
    got.total = got.metal + got.crystal + got.deuterium;
    got.available = avail.m + avail.c + avail.d;
    return got;
  }

  // Fret réel par vaisseau (lu par l'extension sur la page Flotte, tous bonus compris) ; prioritaire sur l'estimation
  let REAL = {};
  function setRealCargo(m) { REAL = m || {}; }
  function transportersNeeded(total, id, hyperspace) {
    const cap = +REAL[id] > 0 ? +REAL[id] : cargo({ [id]: 1 }, hyperspace);
    return cap > 0 ? Math.ceil(total / cap) : 0;
  }

  // ------------------------------------------------------------ Combat
  function rng(seed) {
    // xorshift32 : simulations reproductibles avec une graine.
    let x = seed >>> 0 || 2463534242;
    return function () { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; };
  }

  function buildSide(units, tech) {
    const list = [];
    for (const id in units) {
      const n = Math.floor(+units[id] || 0);
      if (n > 0 && U[id]) list.push([+id, n]);
    }
    let count = 0;
    for (const [, n] of list) count += n;
    const type = new Int16Array(count), hull = new Float64Array(count), shield = new Float64Array(count);
    const meta = {};
    let k = 0;
    for (const [id, n] of list) {
      const u = U[id];
      const h = (u[1] + u[2]) / 10 * (1 + 0.1 * (tech.armor || 0));
      const s = u[4] * (1 + 0.1 * (tech.shield || 0));
      const a = u[5] * (1 + 0.1 * (tech.weapons || 0));
      meta[id] = { hull: h, shield: s, attack: a };
      for (let i = 0; i < n; i++, k++) { type[k] = id; hull[k] = h; }
    }
    return { type, hull, shield, meta, n: count };
  }

  function compact(side) {
    let k = 0;
    for (let i = 0; i < side.n; i++) {
      if (side.hull[i] > 0) { side.type[k] = side.type[i]; side.hull[k] = side.hull[i]; k++; }
    }
    side.n = k;
  }

  function fire(from, to, r, isDef) {
    const n = from.n;
    for (let i = 0; i < n; i++) {
      const t = from.type[i];
      const m = from.meta[t];
      if (m.attack <= 0) continue;
      const rf = RF[t];
      let again = true;
      while (again) {
        again = false;
        if (to.n === 0) return;
        const j = Math.floor(r() * to.n);
        const tt = to.type[j];
        const tm = to.meta[tt];
        if (to.hull[j] > 0) {
          let dmg = m.attack;
          if (dmg >= tm.shield * 0.01) {
            // Le bouclier encaisse par tranches de 1 % de sa valeur maximale ; le tir qu'il arrête est perdu.
            if (to.shield[j] >= dmg) { const step = tm.shield * 0.01; to.shield[j] -= step > 0 ? Math.floor(dmg / step) * step : dmg; }
            else { dmg -= to.shield[j]; to.shield[j] = 0; to.hull[j] -= dmg; }
            if (to.hull[j] > 0 && to.hull[j] < 0.7 * tm.hull && r() < 1 - to.hull[j] / tm.hull) to.hull[j] = 0;
          }
        }
        if (rf && rf[tt] && r() < (rf[tt] - 1) / rf[tt]) again = true;
      }
    }
  }

  function countBy(side) {
    const out = {};
    for (let i = 0; i < side.n; i++) if (side.hull[i] > 0) out[side.type[i]] = (out[side.type[i]] || 0) + 1;
    return out;
  }

  /**
   * Simule une bataille. opts : { attacker:{units,tech}, defender:{units,tech}, runs, seed,
   *   debrisFactor, debrisFactorDef, defRebuild (0.7), moonMax (20) }
   */
  function simulate(opts) {
    const runs = Math.max(1, Math.min(1000, opts.runs || 20));
    const r = rng(opts.seed || Date.now());
    const res = { runs, wins: { attacker: 0, defender: 0, draw: 0 }, rounds: 0,
      lossA: {}, lossD: {}, debris: { metal: 0, crystal: 0 }, survivorsA: {}, survivorsD: {},
      minA: {}, maxA: {}, minD: {}, maxD: {}, roundHist: [0, 0, 0, 0, 0, 0, 0], costRunsA: [], costRunsD: [], debrisRuns: [] };
    const track = (min, max, id, v) => { min[id] = min[id] == null ? v : Math.min(min[id], v); max[id] = max[id] == null ? v : Math.max(max[id], v); };
    const startA = {}, startD = {};
    for (const id in opts.attacker.units) startA[id] = Math.floor(+opts.attacker.units[id] || 0);
    for (const id in opts.defender.units) startD[id] = Math.floor(+opts.defender.units[id] || 0);
    const df = opts.debrisFactor == null ? 0.3 : opts.debrisFactor;
    const dfd = opts.debrisFactorDef || 0;
    const rebuild = opts.defRebuild == null ? 0.7 : opts.defRebuild;

    for (let run = 0; run < runs; run++) {
      const A = buildSide(startA, opts.attacker.tech || {});
      const D = buildSide(startD, opts.defender.tech || {});
      let round = 0;
      for (; round < 6 && A.n > 0 && D.n > 0; round++) {
        for (let i = 0; i < A.n; i++) A.shield[i] = A.meta[A.type[i]].shield;
        for (let i = 0; i < D.n; i++) D.shield[i] = D.meta[D.type[i]].shield;
        fire(A, D, r); fire(D, A, r);
        compact(A); compact(D);
      }
      res.rounds += round;
      res.roundHist[round]++;
      let runCostA = 0, runCostD = 0, runDebris = 0;
      if (A.n > 0 && D.n === 0) res.wins.attacker++; else if (A.n === 0 && D.n > 0) res.wins.defender++; else res.wins.draw++;
      const sa = countBy(A), sd = countBy(D);
      for (const id in startA) {
        const lost = startA[id] - (sa[id] || 0);
        res.lossA[id] = (res.lossA[id] || 0) + lost; res.survivorsA[id] = (res.survivorsA[id] || 0) + (sa[id] || 0);
        track(res.minA, res.maxA, id, lost); runCostA += lost * (U[id][1] + U[id][2] + U[id][3]);
      }
      for (const id in startD) {
        let lost = startD[id] - (sd[id] || 0);
        if (U[id][9] === 'def') lost = Math.round(lost * (1 - rebuild));
        res.lossD[id] = (res.lossD[id] || 0) + lost; res.survivorsD[id] = (res.survivorsD[id] || 0) + (startD[id] - lost);
        track(res.minD, res.maxD, id, lost); runCostD += lost * (U[id][1] + U[id][2] + U[id][3]);
        const destroyed = startD[id] - (sd[id] || 0);
        const f = U[id][9] === 'def' ? dfd : df;
        res.debris.metal += destroyed * U[id][1] * f; res.debris.crystal += destroyed * U[id][2] * f;
        runDebris += destroyed * (U[id][1] + U[id][2]) * f;
      }
      for (const id in startA) {
        const destroyed = startA[id] - (sa[id] || 0);
        res.debris.metal += destroyed * U[id][1] * df; res.debris.crystal += destroyed * U[id][2] * df;
        runDebris += destroyed * (U[id][1] + U[id][2]) * df;
      }
      res.costRunsA.push(runCostA); res.costRunsD.push(runCostD); res.debrisRuns.push(runDebris);
      if (opts.onProgress && (run % 10 === 9)) opts.onProgress((run + 1) / runs);
    }
    const avg = (o) => { const x = {}; for (const k in o) x[k] = o[k] / runs; return x; };
    res.lossA = avg(res.lossA); res.lossD = avg(res.lossD); res.survivorsA = avg(res.survivorsA); res.survivorsD = avg(res.survivorsD);
    res.debris.metal = Math.round(res.debris.metal / runs); res.debris.crystal = Math.round(res.debris.crystal / runs);
    res.rounds = res.rounds / runs;
    const totalDebris = res.debris.metal + res.debris.crystal;
    res.moonChance = Math.min(opts.moonMax || 20, Math.floor(totalDebris / 100000));
    res.recyclers = Math.ceil(totalDebris / 20000);
    res.costA = cost(res.lossA); res.costD = cost(res.lossD);
    const range = (a) => { const x = a.slice().sort((p, q) => p - q); return { min: x[0] || 0, max: x[x.length - 1] || 0, p10: x[Math.floor(x.length * 0.1)] || 0, p90: x[Math.min(x.length - 1, Math.floor(x.length * 0.9))] || 0 }; };
    res.costRangeA = range(res.costRunsA); res.costRangeD = range(res.costRunsD); res.debrisRange = range(res.debrisRuns);
    delete res.costRunsA; delete res.costRunsD; delete res.debrisRuns;
    res.winPct = { attacker: Math.round(100 * res.wins.attacker / runs), defender: Math.round(100 * res.wins.defender / runs), draw: Math.round(100 * res.wins.draw / runs) };
    return res;
  }


  // ------------------------------------------------------------ Combat à plusieurs participants (attaques groupées)
  /**
   * Comme simulate(), avec plusieurs attaquants et défenseurs, chacun avec ses technologies et ses bonus en %
   * (formes de vie, objets) : bonus.ships = {weapons, shield, armor}, bonus.defense = {…}. Le premier défenseur tient la planète.
   * opts : { attackers:[{units, tech, bonus}], defenders:[…], runs, seed, debrisFactor, debrisFactorDef, debrisDeut, defRebuild, rapidfire, onProgress }
   * Résultat : chances, tours, et pour chaque participant les pertes moyennes, minimum, maximum et survivants.
   */
  function simulateMulti(opts) {
    const runs = Math.max(1, Math.min(1000, opts.runs || 20));
    const r = rng(opts.seed || Date.now());
    const rfOn = opts.rapidfire !== false;
    const df = opts.debrisFactor == null ? 0.3 : opts.debrisFactor;
    const dfd = opts.debrisFactorDef || 0;
    const rebuild = opts.defRebuild == null ? 0.7 : opts.defRebuild;
    const deutDebris = !!opts.debrisDeut;
    const parts = (list) => (list || []).map((p) => {
      const start = {};
      for (const id in p.units || {}) { const n = Math.floor(+p.units[id] || 0); if (n > 0 && U[id]) start[id] = n; }
      // Classe Général : niveaux de recherche de combat en plus pour ses vaisseaux (réglable, 2 par défaut)
      return { start, tech: p.tech || {}, bonus: p.bonus || {}, extra: p.cls === 'general' ? (opts.generalLevels == null ? 2 : +opts.generalLevels) : 0 };
    });
    const A = parts(opts.attackers), D = parts(opts.defenders);
    // Caractéristiques par (participant, unité)
    const metaOf = (P) => {
      const meta = [];
      P.forEach((p, owner) => {
        for (const id in p.start) {
          const u = U[id], isDef = u[9] === 'def';
          // Bonus de formes de vie : par vaisseau quand le jeu les donne (page des bonus), sinon les mêmes pour tous
          const b = (isDef ? p.bonus.defense : (p.bonus.perShip && p.bonus.perShip[id]) || p.bonus.ships) || {};
          const ex = isDef ? 0 : p.extra;
          const mult = (lvl, pct) => 1 + 0.1 * ((+lvl || 0) + ex) + (+pct || 0) / 100;
          meta.push({ id: +id, owner, n: p.start[id],
            hull: (u[1] + u[2]) / 10 * mult(p.tech.armor, b.armor), shield: u[4] * mult(p.tech.shield, b.shield), attack: u[5] * mult(p.tech.weapons, b.weapons) });
        }
      });
      return meta;
    };
    const MA = metaOf(A), MD = metaOf(D);
    const build = (meta) => {
      let count = 0; for (const m of meta) count += m.n;
      const k = new Int32Array(count), hull = new Float64Array(count), shield = new Float64Array(count);
      let i = 0;
      meta.forEach((m, mi) => { for (let j = 0; j < m.n; j++, i++) { k[i] = mi; hull[i] = m.hull; } });
      return { k, hull, shield, meta, n: count };
    };
    const shoot = (from, to) => {
      for (let i = 0; i < from.n; i++) {
        const m = from.meta[from.k[i]];
        if (m.attack <= 0) continue;
        const rf = rfOn ? RF[m.id] : null;
        let again = true;
        while (again) {
          again = false;
          if (to.n === 0) return;
          const j = Math.floor(r() * to.n);
          const tm = to.meta[to.k[j]];
          if (to.hull[j] > 0) {
            let dmg = m.attack;
            if (dmg >= tm.shield * 0.01) {
              if (to.shield[j] >= dmg) { const step = tm.shield * 0.01; to.shield[j] -= step > 0 ? Math.floor(dmg / step) * step : dmg; }
              else { dmg -= to.shield[j]; to.shield[j] = 0; to.hull[j] -= dmg; }
              if (to.hull[j] > 0 && to.hull[j] < 0.7 * tm.hull && r() < 1 - to.hull[j] / tm.hull) to.hull[j] = 0;
            }
          }
          if (rf && rf[tm.id] && r() < (rf[tm.id] - 1) / rf[tm.id]) again = true;
        }
      }
    };
    const pack = (s) => { let w = 0; for (let i = 0; i < s.n; i++) if (s.hull[i] > 0) { s.k[w] = s.k[i]; s.hull[w] = s.hull[i]; w++; } s.n = w; };
    const blank = (P) => P.map(() => ({ loss: {}, min: {}, max: {}, surv: {} }));
    const res = { runs, wins: { attacker: 0, defender: 0, draw: 0 }, rounds: 0, roundHist: [0, 0, 0, 0, 0, 0, 0],
      attackers: blank(A), defenders: blank(D), debris: { metal: 0, crystal: 0, deuterium: 0 }, costRunsA: [], costRunsD: [] };
    const totalCost = (id, n) => n * (U[id][1] + U[id][2] + U[id][3]);

    for (let run = 0; run < runs; run++) {
      const SA = build(MA), SD = build(MD);
      let round = 0;
      for (; round < 6 && SA.n > 0 && SD.n > 0; round++) {
        for (let i = 0; i < SA.n; i++) SA.shield[i] = SA.meta[SA.k[i]].shield;
        for (let i = 0; i < SD.n; i++) SD.shield[i] = SD.meta[SD.k[i]].shield;
        shoot(SA, SD); shoot(SD, SA);
        pack(SA); pack(SD);
      }
      res.rounds += round; res.roundHist[round]++;
      if (SA.n > 0 && SD.n === 0) res.wins.attacker++; else if (SA.n === 0 && SD.n > 0) res.wins.defender++; else res.wins.draw++;
      const left = (S) => { const c = new Float64Array(S.meta.length); for (let i = 0; i < S.n; i++) c[S.k[i]]++; return c; };
      const LA = left(SA), LD = left(SD);
      let costA = 0, costD = 0;
      const tally = (meta, L, out, side) => meta.forEach((m, mi) => {
        const u = U[m.id], isDef = u[9] === 'def';
        const destroyed = m.n - L[mi];
        const lost = side === 'D' && isDef ? Math.round(destroyed * (1 - rebuild)) : destroyed;
        const o = out[m.owner];
        o.loss[m.id] = (o.loss[m.id] || 0) + lost;
        o.surv[m.id] = (o.surv[m.id] || 0) + (m.n - lost);
        o.min[m.id] = o.min[m.id] == null ? lost : Math.min(o.min[m.id], lost);
        o.max[m.id] = o.max[m.id] == null ? lost : Math.max(o.max[m.id], lost);
        const f = isDef ? dfd : df;
        res.debris.metal += destroyed * u[1] * f; res.debris.crystal += destroyed * u[2] * f;
        if (deutDebris) res.debris.deuterium += destroyed * u[3] * f;
        if (side === 'A') costA += totalCost(m.id, lost); else costD += totalCost(m.id, lost);
      });
      tally(MA, LA, res.attackers, 'A'); tally(MD, LD, res.defenders, 'D');
      res.costRunsA.push(costA); res.costRunsD.push(costD);
      if (opts.onProgress && (runs <= 200 || run % 5 === 4 || run === runs - 1)) opts.onProgress((run + 1) / runs);
    }
    const avg = (o) => { const x = {}; for (const k in o) x[k] = o[k] / runs; return x; };
    for (const list of [res.attackers, res.defenders]) for (const p of list) { p.loss = avg(p.loss); p.surv = avg(p.surv); p.cost = cost(p.loss); }
    for (const k in res.debris) res.debris[k] = Math.round(res.debris[k] / runs);
    res.rounds /= runs;
    const totalDebris = res.debris.metal + res.debris.crystal + res.debris.deuterium;
    res.moonChance = Math.min(opts.moonMax || 20, Math.floor((res.debris.metal + res.debris.crystal) / 100000));
    res.recyclers = Math.ceil(totalDebris / 20000);
    const range = (a) => { const x = a.slice().sort((p, q) => p - q); return { min: x[0] || 0, max: x[x.length - 1] || 0, p10: x[Math.floor(x.length * 0.1)] || 0, p90: x[Math.min(x.length - 1, Math.floor(x.length * 0.9))] || 0 }; };
    res.costRangeA = range(res.costRunsA); res.costRangeD = range(res.costRunsD);
    delete res.costRunsA; delete res.costRunsD;
    res.winPct = { attacker: Math.round(100 * res.wins.attacker / runs), defender: Math.round(100 * res.wins.defender / runs), draw: Math.round(100 * res.wins.draw / runs) };
    res.unitCount = MA.reduce((x, m) => x + m.n, 0) + MD.reduce((x, m) => x + m.n, 0);
    return res;
  }

  function cost(units) {
    let m = 0, c = 0, d = 0;
    for (const id in units) { const n = +units[id] || 0; m += n * U[id][1]; c += n * U[id][2]; d += n * U[id][3]; }
    return { metal: Math.round(m), crystal: Math.round(c), deuterium: Math.round(d), total: Math.round(m + c + d) };
  }

  function unitCount(units) { let n = 0; for (const id in units) n += Math.floor(+units[id] || 0); return n; }

  // ------------------------------------------------------------ Lune, expédition, partage
  function moonDestruction(size, rips) {
    rips = Math.max(0, Math.floor(rips));
    const destroy = Math.max(0, Math.min(100, (100 - Math.sqrt(size)) * Math.sqrt(rips)));
    const loss = Math.max(0, Math.min(100, Math.sqrt(size) / 2));
    return { destroy, loss };
  }

  /** Plafond de ressources trouvables en expédition selon le score du premier joueur (barème de base, à vérifier). */
  function expeditionCap(topScore) {
    const steps = [[10000, 40000], [100000, 500000], [1000000, 1200000], [5000000, 1800000], [25000000, 2400000],
      [50000000, 3000000], [75000000, 3600000], [100000000, 4200000]];
    for (const [lim, cap] of steps) if (topScore < lim) return cap;
    return 5000000;
  }

  /**
   * Partage d'un butin : mode 'egal' ou 'contribution' (selon la valeur des flottes engagées),
   * chacun récupère d'abord le deutérium dépensé.
   */
  function split(total, people, mode) {
    const pot = { metal: total.metal || 0, crystal: total.crystal || 0, deuterium: total.deuterium || 0 };
    let fuelSum = 0;
    for (const p of people) fuelSum += +p.fuel || 0;
    const deutAfterFuel = Math.max(0, pot.deuterium - fuelSum);
    const weights = people.map((p) => mode === 'contribution' ? Math.max(0, +p.weight || 0) : 1);
    const wsum = weights.reduce((a, b) => a + b, 0) || 1;
    return people.map((p, i) => {
      const share = weights[i] / wsum;
      return {
        name: p.name, share: share,
        metal: Math.floor(pot.metal * share), crystal: Math.floor(pot.crystal * share),
        deuterium: Math.floor(deutAfterFuel * share) + Math.min(+p.fuel || 0, pot.deuterium),
        collected: p.collected || null
      };
    });
  }

  /** Positions : taille (champs) et température approximatives par position. */
  const POSITIONS = {
    1: [96, 172, 220, 260], 2: [104, 176, 170, 210], 3: [112, 182, 120, 160], 4: [118, 208, 70, 110], 5: [133, 232, 60, 100],
    6: [146, 242, 50, 90], 7: [152, 248, 40, 80], 8: [156, 252, 30, 70], 9: [150, 246, 20, 60], 10: [142, 232, 10, 50],
    11: [136, 210, 0, 40], 12: [125, 186, -10, 30], 13: [114, 172, -50, -10], 14: [100, 168, -90, -50], 15: [90, 164, -130, -90]
  };

  root.RadarCalc = {
    UNITS: U, RAPIDFIRE: RF, SHIP_IDS, DEF_IDS, POSITIONS,
    name, distance, shipSpeed, shipFuel, duration, fuel, slowest, cargo, parseCoords, fmtDuration, fmt,
    plunder, transportersNeeded, setRealCargo, simulate, simulateMulti, cost, unitCount, moonDestruction, expeditionCap, split
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
