<?php
declare(strict_types=1);

/**
 * Tests sans dépendance : php tests/run.php [--db]
 * --db lance aussi le test d'intégration (base PostgreSQL de test, effacée !).
 */

require dirname(__DIR__) . '/src/bootstrap.php';

use Radar\Collector\StatusDiff;
use Radar\Core\Request;
use Radar\Core\Router;
use Radar\Core\Response;
use Radar\Ogame\Calc;
use Radar\Ogame\XmlParser;

$fails = 0;
$count = 0;
function check(string $name, bool $ok, string $detail = ''): void
{
    global $fails, $count;
    $count++;
    if ($ok) {
        echo "  ok  $name\n";
    } else {
        $fails++;
        echo "  ÉCHEC  $name $detail\n";
    }
}

echo "Statuts\n";
check('passage inactif', StatusDiff::events('', 'i') === ['became_inactive']);
check('inactif vers longue durée sans événement', StatusDiff::events('i', 'I') === []);
check('vacances puis retour', StatusDiff::events('v', '') === ['vacation_off'] && StatusDiff::events('', 'vI') === ['became_inactive', 'vacation_on']);
check('bannissement', StatusDiff::events('', 'b') === ['banned']);

echo "Lecture XML\n";
$players = XmlParser::players('<players timestamp="1700000000"><player id="1" name="A&amp;B" status="vI" alliance="5"/><player id="2" name="C"/></players>');
check('joueurs', $players[1]['name'] === 'A&B' && $players[1]['status'] === 'vI' && $players[1]['alliance'] === 5 && $players[2]['alliance'] === null);
$hs = XmlParser::highscore('<highscore category="1" type="3" timestamp="1700000000"><player position="1" id="7" score="12345.6" ships="99"/></highscore>');
check('classement militaire', $hs['type'] === 3 && $hs['rows'][7]['score'] === 12345 && $hs['rows'][7]['ships'] === 99);
$uni = XmlParser::universe('<universe timestamp="1"><planet id="10" player="1" name="P" coords="1:2:3"><moon id="11" name="L" size="8000"/></planet><planet id="12" player="1" name="Q" coords="bad"/></universe>');
check('planètes et lunes', count($uni) === 1 && $uni[10]['moon_size'] === 8000 && $uni[10]['system'] === 2);
check('horodatage', XmlParser::timestamp('<players timestamp="1700000123" serverId="x">') === 1700000123);
$xxe = '<?xml version="1.0"?><!DOCTYPE p [<!ENTITY x SYSTEM "file:///etc/passwd">]><players timestamp="1"><player id="1" name="&x;"/></players>';
try {
    $p = XmlParser::players($xxe);
    check('entités externes non chargées', !str_contains((string) ($p[1]['name'] ?? ''), 'root:'));
} catch (\RuntimeException) {
    check('entités externes non chargées (document rejeté)', true);
}
$sd = XmlParser::serverData('<serverData timestamp="1"><name>Jetstream</name><speed>8</speed><speedFleetWar>4</speedFleetWar><galaxies>6</galaxies><donutSystem>0</donutSystem></serverData>');
check('réglages serveur', $sd['name'] === 'Jetstream' && $sd['speed'] === 8 && $sd['speed_fleet_war'] === 4 && $sd['galaxies'] === 6 && $sd['donut_system'] === false);

echo "Calculs (identiques au JavaScript)\n";
check('distance systèmes', Calc::distance([1, 100, 5], [1, 120, 5]) === 4600);
check('distance galaxie circulaire', Calc::distance([1, 1, 1], [9, 1, 1]) === 20000);
check('distance planète-lune', Calc::distance([1, 1, 1], [1, 1, 1]) === 5);
check('durée', Calc::duration(4600, 13125, 100, 1) === 6562, (string) Calc::duration(4600, 13125, 100, 1));
check('coordonnées', Calc::coords(' 2:488:7 ') === [2, 488, 7] && Calc::coords('2:488') === []);
check('transporteurs', Calc::cargoNeeded(1582000, 203) === 64);
$js = shell_exec('node -e ' . escapeshellarg('require("' . RADAR_ROOT . '/public/assets/js/calc.js"); const C=globalThis.RadarCalc; console.log(C.duration(C.distance([1,100,5],[1,120,5]),13125,100,1))'));
if ($js !== null && $js !== false && trim($js) !== '') {
    check('JavaScript donne la même durée', trim($js) === '6562', trim((string) $js));
}

echo "Lobby\n";
$lj = json_encode([["language" => "fr", "number" => 166, "name" => "Jetstream", "serverClosed" => 0], ["language" => "fr", "number" => 101, "serverClosed" => 1], ["language" => "de", "number" => 1], ["language" => "../x", "number" => 2]]);
$lf = \Radar\Ogame\Lobby::parse($lj, ['fr']);
check('lobby : filtre par communauté', count($lf) === 2 && $lf[0]['host'] === 's166-fr.ogame.gameforge.com' && !$lf[0]['closed'] && $lf[1]['closed']);
check('lobby : valeurs suspectes ignorées', count(\Radar\Ogame\Lobby::parse($lj, ['all'])) === 3);

echo "Routeur et réponses\n";
$r = new Router();
$r->get('/u/{uid:\d+}/joueur/{id:\d+}', fn(Request $q) => new Response($q->params['uid'] . '-' . $q->params['id']));
$r->get('/r/{pid:[A-Za-z0-9_-]+}', fn(Request $q) => new Response($q->params['pid']));
$mk = fn(string $m, string $p) => new Request($m, $p, [], [], [], []);
check('paramètres de route', $r->dispatch($mk('GET', '/u/3/joueur/42'))->body === '3-42');
check('identifiant de rapport', $r->dispatch($mk('GET', '/r/nq1rb-VZ_48X'))->body === 'nq1rb-VZ_48X');
check('405 sur mauvaise méthode', $r->dispatch($mk('POST', '/u/3/joueur/42'))->status === 405);
check('redirection externe refusée', Response::redirect('https://evil.example/')->headers['Location'] === '/');
check('redirection protocole relatif refusée', Response::redirect('//evil.example/')->headers['Location'] === '/');

echo "Échappement\n";
check('e() échappe le HTML', e('<script>"x"</script>') === '&lt;script&gt;&quot;x&quot;&lt;/script&gt;');
check('format français', nf(18452310) === "18\u{202F}452\u{202F}310");

if (in_array('--db', $argv, true)) {
    echo "Intégration (base de test)\n";
    $root = RADAR_ROOT;
    passthru("sh $root/tests/reset_db.sh > /dev/null");
    passthru("php $root/bin/radar demo 4 > /dev/null", $code);
    check('démo sur 4 jours', $code === 0);
    $n = (int) \Radar\Core\Db::value('SELECT count(*) FROM player_current');
    check('scores courants', $n > 300, (string) $n);
    $deltas = (int) \Radar\Core\Db::value('SELECT count(*) FROM player_current WHERE d_total IS NOT NULL');
    check('écarts sur 24 h calculés', $deltas > 300, (string) $deltas);
    $ev = (int) \Radar\Core\Db::value('SELECT count(*) FROM event');
    check('événements détectés', $ev > 10, (string) $ev);
    $first = (int) \Radar\Core\Db::value("SELECT count(*) FROM event WHERE type = 'player_new' AND created_at = (SELECT min(created_at) FROM event)");
    check('pas d\'événement au premier import', $first < 5, (string) $first);
}

echo "\n$count tests, " . ($fails ? "$fails échec(s)" : 'tous réussis') . "\n";
exit($fails ? 1 : 0);
