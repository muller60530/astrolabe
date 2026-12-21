// Tests du lecteur de rapports de l'extension : node tests/parse.test.js
globalThis.document = { querySelector: () => null, querySelectorAll: () => [] };
globalThis.location = { host: 's1-fr.ogame.gameforge.com', search: '' };
require('../extension/content/parse.js');
const P = globalThis.RadarParse;
let fail = 0;
const eq = (a, b, msg) => { if (JSON.stringify(a) !== JSON.stringify(b)) { fail++; console.error('ÉCHEC', msg, a, '≠', b); } else console.log('ok', msg); };
eq(P.num('1.842.000'), 1842000, 'nombre avec points');
eq(P.num('1,84M'), 1840000, 'millions avec virgule');
eq(P.num('1.84M'), 1840000, 'millions avec point');
eq(P.num('912k'), 912000, 'milliers');
eq(P.num('2Md'), 2000000000, 'milliards');
const r = P.spyReportFromText(`Rapport d'espionnage de Colonie 4 [2:488:7]
Joueur : Hollow (i)
Activité : 45
Métal: 1.842.000 Cristal: 912.000 Deutérium: 410.000
Flottes : 0
Défense : 52`);
eq([r.coords, r.player, r.metal, r.crystal, r.deuterium, r.activity, r.fleet], ['2:488:7', 'Hollow', 1842000, 912000, 410000, 45, 0], 'rapport d\'espionnage');
eq(P.spyReportFromText('Bonjour, ceci est un message privé'), null, 'message ordinaire ignoré');
const e = P.expeditionFromText('Résultat de l\'expédition [16:550:16] Vos vaisseaux ont trouvé des ressources. Métal: 412.000');
eq([e.result, e.metal], ['resources', 412000], 'expédition ressources');
eq(P.expeditionFromText('Expédition : la flotte a été prise dans un trou noir').result, 'lost', 'expédition perdue');
process.exit(fail ? 1 : 0);
