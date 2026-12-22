// Vérifie la lecture des rapports de combat et d'espionnage : node tests/report.test.js
require('../public/assets/js/calc.js');
require('../public/assets/js/report.js');
const fs = require('fs'), path = require('path'), R = globalThis.RadarReport;
let fail = 0;
const eq = (name, a, b) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) { fail++; console.log('ÉCHEC', name, JSON.stringify(a), '≠', JSON.stringify(b)); } };
const read = (f) => R.parse(fs.readFileSync(path.join(__dirname, 'reports', f), 'utf8'));
let B = read('fr-classique.txt');
eq('fr début att', B.participants[0].start, { 203: 4, 206: 5 });
eq('fr fin att', B.participants[0].end, { 203: 0, 206: 0 });
eq('fr fin déf', B.participants[1].end, { 207: 10, 401: 16, 402: 12 });
eq('fr vainqueur', B.winner, 'defender');
eq('fr débris', B.debris, { metal: 54000, crystal: 21000, deuterium: 0 });
eq('fr réparées', B.repaired, { 401: 3 });
B = read('en-ogmem.txt');
eq('en tag', B.participants[0].tag, 'SF1');
eq('en fin att', B.participants[0].end, { 202: 6, 206: 7 });
eq('en début déf', B.participants[1].start, { 212: 3, 401: 20, 402: 5 });
eq('en butin', B.loot, { metal: 112859, crystal: 65061, deuterium: 36333 });
eq('en lune', B.moonChance, 2);
B = read('fr-liste.txt');
eq('liste att', B.participants[0].start, { 215: 3000, 218: 1200 });
eq('liste butin', B.loot.metal, 12500000);
const S = R.parseSpy('Rapport d\'espionnage de Colonie [2:490:8] (Joueur : MobyTerra)\nMétal: 4.250.123\tCristal: 2.100.000\tDeutérium: 980.000\nLanceur de missiles\t12.000\tCanon de Gauss\t150\nTechnologie Armes\t21');
eq('espion unités', S.units, { 401: 12000, 404: 150 });
eq('espion métal', S.resources.metal, 4250123);
eq('espion armes', S.tech.weapons, 21);
eq('espion nom', S.name, 'MobyTerra');
eq('nombres', [R.toNum('2.885'), R.toNum('1,5M'), R.toNum('12 345'), R.toNum('3k')], [2885, 1500000, 12345, 3000]);

// Données cachées d'un rapport de combat du jeu (forme relevée sur s284-fr, 12/2026)
{
  const R = globalThis.RadarReport;
  const fl = (side, id, name, ships) => ({ side, player: { id, name }, spaceObject: { name: 'P', type: 'planet' },
    combatTechnologies: Object.entries(ships).map(([t, amount]) => ({ technologyId: +t, amount })) });
  const res = { winner: 'attacker', loot: { percentage: 50, resources: [{ resource: 'metal', amount: 1000 }, { resource: 'crystal', amount: 500 }] },
    debris: { resources: [{ resource: 'metal', total: 30000 }, { resource: 'crystal', total: 9000 }] },
    totalValueOfUnitsLost: [{ side: 'defender', value: 1313 * 4000 + 1556 * 1000 }, { side: 'attacker', value: 0 }], moonCreation: { chance: 3 } };
  const B = R.fromRaw([fl('attacker', 1, 'Moi', { 218: 50 }), fl('defender', 2, 'Cible', { 202: 1313, 210: 1556 })], res, { coords: '1:2:3' });
  const S = R.summarize(B, {});
  const ok = (c, m) => { if (!c) { console.error('ÉCHEC fromRaw :', m); fail++; } };
  ok(B.winner === 'attacker', 'vainqueur');
  ok(S.D.end[202] === 0 && S.D.end[210] === 0, 'défenseur anéanti');
  ok(S.A.end[218] === 50 && S.A.cost.total === 0, 'attaquant sans perte');
  ok(S.D.cost.total === 1313 * 4000 + 1556 * 1000, 'valeur des pertes exacte');
  ok(S.lootTotal === 1500 && S.debrisTotal === 39000 && S.moonChance === 3, 'butin, débris, lune');
  ok(B.participants[1].coords === '1:2:3', 'coordonnées du défenseur');
  const half = R.fromRaw([fl('attacker', 1, 'A', { 204: 100 }), fl('defender', 2, 'D', { 401: 100 })],
    { winner: 'none', totalValueOfUnitsLost: [{ side: 'attacker', value: 50 * 4000 }, { side: 'defender', value: 0 }] });
  ok(half.participants[0].end[204] === 50 && half.warnings.length === 1 && half.winner === 'draw', 'pertes partielles estimées');
  console.log('fromRaw : OK');
}
console.log(fail ? fail + ' échec(s)' : 'Rapports : tous les tests réussis');
process.exit(fail ? 1 : 0);
