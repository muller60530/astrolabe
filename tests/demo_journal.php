<?php
declare(strict_types=1);

/**
 * Données de démonstration pour la page « Suivi du compte » (/compte/suivi).
 * Utilisateur test@exemple.fr, univers de démo 1, joueur Kestrel (game_id 100001).
 * Rejouable : les entrées « demo-* » de cet utilisateur sont effacées puis recréées ;
 * les points quotidiens manquants du joueur de démo sont complétés (jamais écrasés).
 *
 *   php tests/demo_journal.php
 */

require __DIR__ . '/../src/bootstrap.php';

use Radar\Core\Db;

const USER = 1;
const UNI = 1;
const ME = ['id' => 100001, 'name' => 'Kestrel'];
const HOME = '5:280:8';

mt_srand(42); // mêmes données à chaque exécution

$user = Db::one('SELECT id FROM app_user WHERE id = ? AND email = ?', [USER, 'test@exemple.fr']);
if (!$user) {
    fwrite(STDERR, "Utilisateur de test introuvable.\n");
    exit(1);
}

// Coûts des unités (métal, cristal, deutérium), comme RadarCalc.UNITS
$COST = [202 => [2000, 2000, 0], 203 => [6000, 6000, 0], 204 => [3000, 1000, 0], 205 => [6000, 4000, 0], 206 => [20000, 7000, 2000],
    207 => [45000, 15000, 0], 209 => [10000, 6000, 2000], 210 => [0, 1000, 0], 211 => [50000, 25000, 15000], 213 => [60000, 50000, 15000],
    215 => [30000, 40000, 15000], 218 => [85000, 55000, 20000], 219 => [8000, 15000, 8000], 212 => [0, 2000, 500],
    401 => [2000, 0, 0], 402 => [1500, 500, 0], 403 => [6000, 2000, 0], 404 => [20000, 15000, 2000], 405 => [5000, 3000, 0], 406 => [50000, 50000, 30000],
    407 => [10000, 10000, 0], 408 => [50000, 50000, 0]];
$val = fn(array $u) => array_sum(array_map(fn($id, $n) => $n * array_sum($COST[$id]), array_keys($u), $u));
$enemies = Db::all('SELECT name, game_id FROM player WHERE universe_id = ? AND game_id <> ? ORDER BY id LIMIT 12', [UNI, ME['id']]);
if (!$enemies) {
    $enemies = [['name' => 'Orarum', 'game_id' => 100002]];
}
$fmt = fn(int $n) => number_format($n, 0, ',', '.');

Db::run("DELETE FROM journal_entry WHERE user_id = ? AND client_id LIKE 'demo-%'", [USER]);
$ins = Db::pdo()->prepare('INSERT INTO journal_entry (user_id, universe_id, client_id, kind, happened_at, data, raw, game_player_id) VALUES (?, ?, ?, ?, ?, ?::jsonb, ?::jsonb, ?)');
$n = 0;
$add = function (string $kind, int $ts, array $data, ?array $raw) use ($ins, &$n) {
    $n++;
    $ins->execute([USER, UNI, 'demo-' . $kind . '-' . $n, $kind, gmdate('c', $ts), json_encode($data), $raw === null ? null : json_encode($raw, JSON_UNESCAPED_UNICODE), ME['id']]);
};
$now = time();
$rand = fn(int $a, int $b) => mt_rand($a, $b);
$title = fn(int $ts, string $t) => date('d.m.Y H:i:s', $ts) . ' ' . $t;

for ($day = 55; $day >= 0; $day--) {
    // Activité variable : quelques jours creux, des pics le week-end
    $base = $now - $day * 86400;
    $dow = (int) date('N', $base);
    $intensity = $day % 9 === 4 ? 0 : ($dow >= 6 ? 2 : 1);

    // --- Combats ---
    for ($i = 0, $nc = $intensity * $rand(0, 2); $i < $nc; $i++) {
        $ts = $base - $rand(0, 80000);
        $en = $enemies[$rand(0, count($enemies) - 1)];
        $coords = $rand(4, 6) . ':' . $rand(250, 320) . ':' . $rand(4, 12);
        $roll = $rand(1, 100);
        $defend = $roll > 85;
        if (!$defend) {
            // Raid : mes VB / croiseurs / GT contre des défenses légères
            $mine = [207 => $rand(20, 80), 206 => $rand(0, 40), 203 => $rand(40, 160), 210 => $rand(0, 1) ? 1 : 0];
            $his = array_filter([401 => $rand(0, 120), 402 => $rand(0, 80), 403 => $rand(0, 15), 204 => $rand(0, 60), 404 => $roll > 75 ? $rand(1, 6) : 0]);
            $result = $roll > 80 ? ($roll > 83 ? 'loss' : 'draw') : 'win';
        } else {
            $mine = [204 => $rand(50, 200), 206 => $rand(5, 25), 401 => $rand(100, 300), 402 => $rand(50, 150), 212 => $rand(10, 40)];
            $his = [207 => $rand(40, 120), 215 => $rand(10, 40), 203 => $rand(20, 80)];
            $result = $roll > 95 ? 'win' : 'loss';
        }
        $mine = array_filter($mine);
        // Pertes : part détruite de chaque camp selon le résultat
        $myRate = $result === 'win' ? ($defend ? 0.3 : $rand(0, 6) / 100) : ($result === 'draw' ? 0.25 : ($defend ? $rand(40, 90) / 100 : 1.0));
        $hisRate = $result === 'win' ? 1.0 : ($result === 'draw' ? 0.4 : $rand(5, 25) / 100);
        $left = fn(array $u, float $r) => array_map(fn($x) => (int) round($x * (1 - $r)), $u);
        $myLeft = $left($mine, $myRate);
        $hisLeft = $left($his, $hisRate);
        $lostMine = $val($mine) - $val($myLeft);
        $lostHis = $val($his) - $val($hisLeft);
        // Débris : 30 % des vaisseaux détruits (métal, cristal)
        $deb = ['metal' => 0, 'crystal' => 0];
        foreach ([[$mine, $myLeft], [$his, $hisLeft]] as [$a, $b]) {
            foreach ($a as $id => $x) {
                if ($id < 300 && $id !== 212) {
                    $deb['metal'] += (int) (($x - $b[$id]) * $COST[$id][0] * 0.3);
                    $deb['crystal'] += (int) (($x - $b[$id]) * $COST[$id][1] * 0.3);
                }
            }
        }
        // Butin : en attaque victorieuse, pris chez l'adversaire ; en défense perdue, volé chez moi
        $loot = $result === 'win' && !$defend ? ['metal' => $rand(80, 900) * 1000, 'crystal' => $rand(40, 500) * 1000, 'deuterium' => $rand(0, 200) * 1000]
            : ($result === 'loss' && $defend ? ['metal' => $rand(100, 600) * 1000, 'crystal' => $rand(50, 300) * 1000, 'deuterium' => $rand(0, 100) * 1000] : ['metal' => 0, 'crystal' => 0, 'deuterium' => 0]);
        $sg = $defend ? -1 : 1;
        $winner = $result === 'draw' ? 'none' : (($result === 'win') !== $defend ? 'attacker' : 'defender');
        $me = $defend ? 'defender' : 'attacker';
        $he = $defend ? 'attacker' : 'defender';
        // Une moitié des rapports donne le reste par type (remainingAmount), l'autre non (format ancien) : la page doit gérer les deux
        $detailed = $rand(0, 1) === 1;
        $techs = fn(array $u, array $l) => array_map(fn($id) => ['technologyId' => $id, 'amount' => $u[$id]] + ($detailed ? ['remainingAmount' => $l[$id]] : []), array_keys($u));
        $moonPct = min(20, (int) floor(($deb['metal'] + $deb['crystal']) / 100000));
        $raw = [
            '_title' => $title($ts, 'Rapport de combat [' . $coords . ']'),
            '_text' => $title($ts, 'Rapport de combat [' . $coords . ']'),
            'messagetype' => '25',
            'coords' => $coords,
            'fleets' => [
                ['side' => $me, 'player' => ME, 'spaceObject' => ['coordinates' => $defend ? $coords : HOME], 'combatTechnologies' => $techs($mine, $myLeft)],
                ['side' => $he, 'player' => ['id' => (int) $en['game_id'], 'name' => $en['name']], 'spaceObject' => ['coordinates' => $defend ? '5:' . $rand(250, 320) . ':' . $rand(4, 12) : $coords], 'combatTechnologies' => $techs($his, $hisLeft)],
            ],
            'result' => [
                'winner' => $winner,
                'combatRounds' => array_fill(0, $result === 'draw' ? 6 : $rand(1, 4), []),
                'loot' => ['percentage' => 50, 'resources' => [['resource' => 'metal', 'amount' => $loot['metal']], ['resource' => 'crystal', 'amount' => $loot['crystal']], ['resource' => 'deuterium', 'amount' => $loot['deuterium']]]],
                'debris' => ['resources' => [['resource' => 'metal', 'total' => $deb['metal']], ['resource' => 'crystal', 'total' => $deb['crystal']]]],
                'totalValueOfUnitsLost' => [['side' => $me, 'value' => $lostMine], ['side' => $he, 'value' => $lostHis]],
                'moonCreation' => ['chance' => $moonPct, 'created' => $moonPct >= 15 && $rand(1, 100) <= $moonPct],
            ],
        ];
        $add('combat', $ts, [
            'result' => $result, 'side' => $me, 'coords' => $coords, 'note' => $en['name'],
            'metal' => $sg * $loot['metal'], 'crystal' => $sg * $loot['crystal'], 'deuterium' => $sg * $loot['deuterium'],
            'lost' => $lostMine, 'enemyLost' => $lostHis, 'debris' => $deb['metal'] + $deb['crystal'],
        ], $raw);

        // Recyclage du champ créé, une heure plus tard
        if (!$defend && $deb['metal'] + $deb['crystal'] > 50000 && $rand(1, 100) <= 80) {
            $rts = $ts + 3600;
            $rec = (int) ceil(($deb['metal'] + $deb['crystal']) / 20000);
            $txt = $title($rts, "Rapport d'exploitation du champ de débris") . ' Vos ' . $rec . ' recycleurs ont une capacité totale de ' . $fmt($rec * 20000) . '. Le champ de débris [' . $coords . '] contient '
                . $fmt($deb['metal']) . ' métal et ' . $fmt($deb['crystal']) . ' cristal. Vous avez collecté ' . $fmt($deb['metal']) . ' Métal, ' . $fmt($deb['crystal']) . ' Cristal et 0 Deutérium.';
            $add('debris', $rts, ['coords' => $coords, 'metal' => $deb['metal'], 'crystal' => $deb['crystal'], 'deuterium' => 0, 'ships' => $rec],
                ['_title' => $title($rts, "Rapport d'exploitation du champ de débris"), '_text' => $txt, 'messagetype' => '32']);
        }
    }

    // --- Expéditions (en 16e position) ---
    for ($i = 0, $ne = $intensity ? $rand(1, 4) : 0; $i < $ne; $i++) {
        $ts = $base - $rand(0, 80000);
        $coords = '5:' . $rand(278, 284) . ':16';
        $r = $rand(1, 100);
        $res = $r <= 38 ? 'resources' : ($r <= 55 ? 'ships' : ($r <= 65 ? 'darkmatter' : ($r <= 72 ? 'combat' : ($r <= 80 ? 'delay' : ($r <= 83 ? 'lost' : 'nothing')))));
        $d = ['result' => $res, 'coords' => $coords, 'darkmatter' => 0, 'depletion' => $rand(0, 3)];
        if (in_array($res, ['resources', 'ships', 'darkmatter'], true)) {
            $d['size'] = $rand(1, 100) <= 80 ? 0 : ($rand(1, 100) <= 75 ? 1 : 2);
        }
        if ($rand(1, 100) <= 8) {
            $d['nav'] = $rand(0, 1) ? 'early' : 'delay';
        }
        $txt = $title($ts, "Résultat de l'expédition [$coords]") . ' ';
        switch ($res) {
            case 'resources':
                $k = ['metal', 'crystal', 'deuterium'][$rand(0, 2)];
                $amt = $rand(5, 40) * 100000 / ($k === 'metal' ? 1 : ($k === 'crystal' ? 2 : 3));
                $d[$k] = (int) $amt;
                $txt .= "L'expédition a trouvé des ressources. " . ['metal' => 'Métal', 'crystal' => 'Cristal', 'deuterium' => 'Deutérium'][$k] . ' : ' . $fmt((int) $amt) . ' ont été ajoutés.';
                break;
            case 'ships':
                $sf = ['204' => $rand(10, 120), '202' => $rand(0, 40)];
                if ($rand(1, 3) === 1) { $sf['215'] = $rand(1, 12); }
                $d['shipsFound'] = array_filter($sf);
                $d['ships'] = array_sum($d['shipsFound']);
                $d['shipsValue'] = Radar\Controller\TrackingController::shipsMsu($d['shipsFound']);
                $txt .= "Votre expédition s'est jointe à une flotte abandonnée. Les vaisseaux suivants ont rejoint la flotte : Chasseur léger " . $d['ships'] . '.';
                break;
            case 'darkmatter':
                $d['darkmatter'] = $rand(3, 18) * 100;
                $txt .= "L'expédition a pu photographier une anomalie. Antimatière : " . $fmt($d['darkmatter']) . '.';
                break;
            case 'combat':
                $d['lost'] = $rand(1, 30) * 10000;
                $txt .= "Des pirates ont attaqué l'expédition. Quelques vaisseaux ont été détruits.";
                break;
            case 'delay':
                $txt .= "Une défaillance des réacteurs retarde le retour de l'expédition.";
                break;
            case 'lost':
                $d['lost'] = $rand(2, 12) * 100000;
                $txt .= "La flotte a disparu dans un trou noir. Plus aucun contact n'a pu être établi.";
                break;
            default:
                $txt .= "L'expédition n'a rien trouvé d'intéressant, à part quelques comètes.";
        }
        $add('expedition', $ts, $d, ['_title' => $title($ts, "Résultat de l'expédition [$coords]"), '_text' => $txt, 'messagetype' => '41']);
    }
}

// Récompenses d'anomalie (Orion)
foreach (range(1, 5) as $i) {
    $ts = $now - $rand(0, 25 * 86400);
    $sf = ['204' => $rand(80, 400), '205' => $rand(20, 120), '206' => $rand(10, 60)];
    $add('anomaly', $ts, ['result' => 'reward', 'metal' => $rand(2, 9) * 1000000, 'crystal' => $rand(1, 4) * 1000000, 'deuterium' => $rand(2, 9) * 100000,
        'shipsFound' => $sf, 'ships' => array_sum($sf), 'shipsValue' => Radar\Controller\TrackingController::shipsMsu($sf), 'artifacts' => $rand(0, 1) ? $rand(40, 300) : 0,
        'coords' => '5:' . $rand(270, 290) . ':' . $rand(1, 15)],
        ['_title' => $title($ts, "Récompense d'anomalie livrée"), '_text' => 'Récompense reçue', 'messagetype' => '0']);
}

// Découvertes de formes de vie
foreach (range(1, 18) as $i) {
    $ts = $now - $rand(0, 20 * 86400);
    $lf = ['humans', 'rocktal', 'mechas', 'kaelesh'][$rand(0, 3)];
    $r = $rand(1, 100);
    $type = $r <= 55 ? 'lifeform-xp' : ($r <= 85 ? 'artifacts' : 'nothing');
    $add('discovery', $ts, ['result' => $type, 'lifeform' => $type === 'lifeform-xp' ? $lf : null, 'lfExp' => $type === 'lifeform-xp' ? $rand(50, 400) : 0,
        'artifacts' => $type === 'artifacts' ? $rand(10, 60) : 0, 'coords' => '5:' . $rand(270, 290) . ':' . $rand(1, 15)],
        ['_title' => $title($ts, 'Rapport de découverte'), '_text' => 'Exploration terminée.', 'messagetype' => '61']);
}

// Quelques rapports anciens sans raw (comme avant la version 1.32 de l'extension)
for ($i = 0; $i < 4; $i++) {
    $ts = $now - (58 + $i) * 86400;
    $add('combat', $ts, ['result' => 'win', 'side' => 'attacker', 'coords' => '5:30' . $i . ':7', 'note' => $enemies[$i % count($enemies)]['name'], 'metal' => 250000, 'crystal' => 120000, 'deuterium' => 0, 'lost' => 9000, 'enemyLost' => 180000, 'debris' => 54000], null);
}

// Points quotidiens du joueur de démo : complète les jours manquants (60 jours) sans écraser l'existant
$pid = (int) Db::value('SELECT id FROM player WHERE universe_id = ? AND game_id = ?', [UNI, ME['id']]);
$added = 0;
if ($pid) {
    $last = Db::one('SELECT * FROM score_daily WHERE player_id = ? ORDER BY day LIMIT 1', [$pid]);
    $total = (int) ($last['total'] ?? 18000);
    $rank = 1;
    for ($d = 1; $d <= 60; $d++) {
        $day = date('Y-m-d', strtotime(($last['day'] ?? date('Y-m-d')) . " -$d day"));
        $total -= $rand(40, 140);
        $rank = max(1, min(40, $rank + $rand(-1, 2)));
        $st = Db::run('INSERT INTO score_daily (player_id, day, total, economy, research, military, r_total) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING',
            [$pid, $day, $total, (int) ($total * 0.6), (int) ($total * 0.16), (int) ($total * 0.24), $rank]);
        $added += $st->rowCount();
    }
}

echo "$n entrées de journal créées, $added jours de points ajoutés.\n";
