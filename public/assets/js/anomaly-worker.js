/*
 * Radar Galactique — simulation d'une mission d'anomalie, vague après vague, hors de la page.
 * Modèle tiré de vrais combats d'anomalie : chaque vague vaut un pourcentage fixe de la flotte envoyée (selon la
 * mission), sa composition est tirée parmi les formations observées, les technologies ennemies sont fixes pour la
 * mission ; ta flotte garde ses pertes d'une vague à l'autre (pas de réparation). Moteur de combat : RadarCalc.simulate.
 */
/* global RadarCalc */
self.onmessage = (e) => {
  const { calcUrl, opts } = e.data;
  try {
    if (!self.RadarCalc) importScripts(calcUrl);
    self.postMessage({ result: run(opts) });
  } catch (err) {
    self.postMessage({ error: String(err && err.message || err) });
  }
};

function run(o) {
  const U = RadarCalc.UNITS;
  const val = (units) => { let v = 0; for (const id in units) v += (U[id] ? U[id][1] + U[id][2] + U[id][3] : 0) * units[id]; return v; };
  const v0 = val(o.fleet);
  const wave = o.ratio / 100 * v0;
  const totalW = o.archetypes.reduce((t, a) => t + a.n, 0);
  let seed = (o.seed || 12345) >>> 0;
  const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 4294967296; };
  const pick = () => { let x = rnd() * totalW; for (const a of o.archetypes) { x -= a.n; if (x <= 0) return a; } return o.archetypes[0]; };
  // Vagues connues (mission acceptée) : jouées telles quelles, dans l'ordre
  if (o.known && o.known.length) o.waves = o.known.length;
  const waves = Array.from({ length: o.waves }, () => ({ loss: 0, lossUnits: {}, zero: 0, enemy: 0, destroyed: 0 }));
  const totals = [], finals = [];
  let zeroMissions = 0, wiped = 0, debris = 0;
  for (let t = 0; t < o.trials; t++) {
    let fleet = Object.assign({}, o.fleet);
    let lossT = 0;
    for (let w = 0; w < o.waves; w++) {
      if (val(fleet) <= 0) { wiped++; break; }
      let enemy = {};
      let etech = o.enemyTech;
      if (o.known && o.known[w]) { enemy = Object.assign({}, o.known[w]); if (enemy._tech) etech = enemy._tech; delete enemy._tech; }
      else { const a = pick(); for (const id in a.mix) { const n = Math.floor(wave * a.mix[id] / (U[id][1] + U[id][2] + U[id][3])); if (n > 0) enemy[id] = n; } }
      const r = RadarCalc.simulate({ attacker: { units: enemy, tech: etech }, defender: { units: fleet, tech: o.myTech }, runs: 1, seed: Math.floor(rnd() * 4294967295) + 1, defRebuild: 0 });
      const after = {};
      let lw = 0;
      for (const id in fleet) {
        const left = Math.round(r.survivorsD[id] || 0), lost = fleet[id] - left;
        if (left > 0) after[id] = left;
        if (lost > 0) { waves[w].lossUnits[id] = (waves[w].lossUnits[id] || 0) + lost; lw += lost * (U[id][1] + U[id][2] + U[id][3]); }
      }
      waves[w].loss += lw; waves[w].enemy += val(enemy);
      if (lw === 0) waves[w].zero++;
      debris += r.debris.metal + r.debris.crystal;
      lossT += lw;
      fleet = after;
    }
    totals.push(lossT); finals.push(fleet);
    if (lossT === 0) zeroMissions++;
  }
  const n = o.trials;
  const sorted = totals.slice().sort((x, y) => x - y);
  const final = {};
  finals.forEach((f) => { for (const id in f) final[id] = (final[id] || 0) + f[id] / n; });
  return {
    v0, wave: o.known && o.known.length ? o.known.reduce((t, k) => { const u = Object.assign({}, k); delete u._tech; return t + val(u); }, 0) / o.known.length : wave, trials: n,
    avgLoss: totals.reduce((x, y) => x + y, 0) / n, p10: sorted[Math.floor(n * 0.1)], p90: sorted[Math.min(n - 1, Math.floor(n * 0.9))], worst: sorted[n - 1],
    zeroPct: Math.round(zeroMissions / n * 100), wipedPct: Math.round(wiped / n * 100), debris: debris / n,
    waves: waves.map((w) => ({ loss: w.loss / n, zeroPct: Math.round(w.zero / n * 100), enemy: w.enemy / n,
      lossUnits: Object.fromEntries(Object.entries(w.lossUnits).map(([k, v]) => [k, v / n])) })),
    final,
  };
}
