<?php
declare(strict_types=1);

namespace Radar\Service;

/**
 * Fabrique un univers fictif qui évolue dans le temps, au format exact de l'API OGame.
 * Sert à la démonstration (radar demo) et aux tests. Aucune donnée réelle.
 */
final class DemoGenerator
{
    public const HOST = 's999-fr.ogame.gameforge.com';
    private array $players = [];
    private array $alliances = [];
    private array $planets = [];
    private int $nextPlanet = 100000;
    private int $nextPlayer = 0;

    public function __construct(private int $playerCount = 320, private int $seed = 42)
    {
        mt_srand($seed);
        $syll = ['ka', 'ro', 'vel', 'tor', 'mi', 'nax', 'sel', 'dra', 'quo', 'zen', 'lu', 'gar', 'th', 'ys', 'on', 'ar', 'ix', 'el', 'um', 'or'];
        $tags = ['NOVA', 'ORB', 'VOID', 'ASTR', 'KRN', 'LUX', 'TERA', 'HALO', 'ZEN', 'DRK', 'SOL', 'IRON'];
        foreach ($tags as $i => $tag) {
            $this->alliances[500 + $i] = ['id' => 500 + $i, 'tag' => $tag, 'name' => ucfirst(strtolower($tag)) . ' ' . ['Frontier', 'Syndicate', 'Legion', 'Union', 'Order', 'Pact'][$i % 6], 'open' => $i % 3 !== 0];
        }
        for ($i = 0; $i < $playerCount; $i++) {
            $name = ucfirst($syll[mt_rand(0, 19)] . $syll[mt_rand(0, 19)] . (mt_rand(0, 3) === 0 ? $syll[mt_rand(0, 19)] : ''));
            $this->addPlayer($name . (mt_rand(0, 4) === 0 ? (string) mt_rand(1, 99) : ''));
        }
        // Un joueur remarquable pour la démo : Kestrel
        $this->players[100001]['name'] = 'Kestrel';
        $this->players[100001]['alliance'] = 500;
        $this->players[100001]['power'] = 3.2;
        $this->players[100001]['status'] = '';
        $this->players[100001]['eco'] = 11_000_000;
        $this->players[100001]['research'] = 2_900_000;
        $this->players[100001]['military'] = 4_300_000;
    }

    private function addPlayer(string $name): void
    {
        $id = 100001 + $this->nextPlayer++;
        $power = mt_rand(5, 100) / 100 * (mt_rand(0, 9) === 0 ? 3 : 1);
        $this->players[$id] = [
            'id' => $id, 'name' => $name, 'status' => mt_rand(0, 5) === 0 ? 'i' : '',
            'alliance' => mt_rand(0, 2) === 0 ? null : array_rand($this->alliances),
            'power' => $power,
            'eco' => (int) (2000 * $power * mt_rand(80, 120)), 'research' => (int) (600 * $power * mt_rand(80, 120)),
            'military' => (int) (900 * $power * mt_rand(50, 150)), 'lost' => (int) (100 * $power * mt_rand(0, 50)),
            'destroyed' => (int) (200 * $power * mt_rand(0, 50)), 'honor' => mt_rand(-500, 3000),
            'hours' => $this->profile(),
        ];
        $n = mt_rand(1, 7);
        for ($k = 0; $k < $n; $k++) {
            $this->addPlanet($id);
        }
    }

    /** Heures d'activité habituelles du joueur. */
    private function profile(): array
    {
        $base = [7, 8, 12, 13, 18, 19, 20, 21, 22];
        $shift = mt_rand(-2, 2);
        return array_map(fn($h) => ($h + $shift + 24) % 24, $base);
    }

    private function addPlanet(int $playerId): int
    {
        $id = $this->nextPlanet++;
        $this->planets[$id] = [
            'id' => $id, 'player' => $playerId, 'name' => ['Colonie', 'Planète mère', 'Forge', 'Avant-poste', 'Refuge'][mt_rand(0, 4)],
            'g' => mt_rand(1, 6), 's' => mt_rand(1, 499), 'p' => mt_rand(4, 12),
            'moon' => mt_rand(0, 6) === 0 ? mt_rand(4000, 8900) : null,
        ];
        return $id;
    }

    /** Fait évoluer l'univers d'un pas (6 h). */
    public function step(int $timestamp): void
    {
        $hour = (int) gmdate('G', $timestamp + 3600);
        foreach ($this->players as $id => &$p) {
            if (str_contains($p['status'], 'v') || str_contains($p['status'], 'b')) {
                if (mt_rand(0, 30) === 0) {
                    $p['status'] = '';
                }
                continue;
            }
            $active = !str_contains($p['status'], 'i') && !str_contains($p['status'], 'I');
            if ($active) {
                $near = false;
                foreach ($p['hours'] as $h) {
                    if (abs($h - $hour) <= 3) {
                        $near = true;
                    }
                }
                if ($near || mt_rand(0, 3) === 0) {
                    $p['eco'] += (int) (60 * $p['power'] * mt_rand(50, 150));
                    $p['research'] += (int) (15 * $p['power'] * mt_rand(0, 150));
                    $p['military'] += (int) (25 * $p['power'] * mt_rand(0, 150));
                }
                if (mt_rand(0, 400) === 0) {
                    $loss = (int) ($p['military'] * mt_rand(10, 40) / 100);
                    $p['military'] -= $loss;
                    $p['lost'] += $loss;
                }
                if (mt_rand(0, 600) === 0) {
                    $p['status'] = 'i';
                } elseif (mt_rand(0, 900) === 0) {
                    $p['status'] = 'v';
                }
                if (mt_rand(0, 700) === 0) {
                    $p['alliance'] = mt_rand(0, 3) === 0 ? null : array_rand($this->alliances);
                }
            } else {
                if (str_contains($p['status'], 'i') && mt_rand(0, 60) === 0) {
                    $p['status'] = 'I';
                } elseif (mt_rand(0, 300) === 0) {
                    $p['status'] = '';
                }
            }
        }
        unset($p);
        if (isset($this->players[100001])) {
            $k = &$this->players[100001];
            $k['status'] = '';
            $k['alliance'] = 500;
            unset($k);
        }
        foreach ($this->planets as $id => &$pl) {
            if ($pl['moon'] === null && mt_rand(0, 900) === 0) {
                $pl['moon'] = mt_rand(4000, 8900);
            }
            if (mt_rand(0, 1500) === 0) {
                $pl['g'] = mt_rand(1, 6);
                $pl['s'] = mt_rand(1, 499);
            }
        }
        unset($pl);
        if (mt_rand(0, 3) === 0) {
            $this->addPlayer('Nouveau' . mt_rand(100, 999));
        }
    }

    public function write(string $dir, int $timestamp): void
    {
        $d = $dir . '/' . self::HOST;
        if (!is_dir($d)) {
            mkdir($d, 0775, true);
        }
        $ts = (string) $timestamp;
        $x = static fn(string $s): string => htmlspecialchars($s, ENT_XML1 | ENT_QUOTES, 'UTF-8');

        file_put_contents($d . '/serverData.xml', '<?xml version="1.0" encoding="UTF-8"?>' . "\n" .
            '<serverData xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" timestamp="' . $ts . '" serverId="fr999">' .
            '<name>Démo</name><number>999</number><language>fr</language><timezone>Europe/Paris</timezone>' .
            '<domain>s999-fr.ogame.gameforge.com</domain><speed>4</speed><speedFleetPeaceful>4</speedFleetPeaceful>' .
            '<speedFleetWar>4</speedFleetWar><speedFleetHolding>4</speedFleetHolding><galaxies>6</galaxies><systems>499</systems>' .
            '<acs>1</acs><rapidFire>1</rapidFire><defToTF>0</defToTF><debrisFactor>0.3</debrisFactor><debrisFactorDef>0</debrisFactorDef>' .
            '<donutGalaxy>1</donutGalaxy><donutSystem>1</donutSystem><globalDeuteriumSaveFactor>0.5</globalDeuteriumSaveFactor>' .
            '<topScore>' . $this->topScore() . '</topScore></serverData>');

        $al = '';
        foreach ($this->alliances as $a) {
            $members = '';
            foreach ($this->players as $p) {
                if ($p['alliance'] === $a['id']) {
                    $members .= '<player id="' . $p['id'] . '"/>';
                }
            }
            $al .= '<alliance id="' . $a['id'] . '" name="' . $x($a['name']) . '" tag="' . $x($a['tag']) . '" founder="100001" foundDate="1700000000" open="' . ($a['open'] ? 1 : 0) . '">' . $members . '</alliance>';
        }
        file_put_contents($d . '/alliances.xml', '<?xml version="1.0" encoding="UTF-8"?><alliances timestamp="' . $ts . '" serverId="fr999">' . $al . '</alliances>');

        $pl = '';
        foreach ($this->players as $p) {
            $pl .= '<player id="' . $p['id'] . '" name="' . $x($p['name']) . '"' . ($p['status'] !== '' ? ' status="' . $p['status'] . '"' : '') . ($p['alliance'] ? ' alliance="' . $p['alliance'] . '"' : '') . '/>';
        }
        file_put_contents($d . '/players.xml', '<?xml version="1.0" encoding="UTF-8"?><players timestamp="' . $ts . '" serverId="fr999">' . $pl . '</players>');

        $un = '';
        foreach ($this->planets as $p) {
            $moon = $p['moon'] ? '<moon id="' . ($p['id'] + 900000) . '" name="Lune" size="' . $p['moon'] . '"/>' : '';
            $un .= '<planet id="' . $p['id'] . '" player="' . $p['player'] . '" name="' . $x($p['name']) . '" coords="' . $p['g'] . ':' . $p['s'] . ':' . $p['p'] . '">' . $moon . '</planet>';
        }
        file_put_contents($d . '/universe.xml', '<?xml version="1.0" encoding="UTF-8"?><universe timestamp="' . $ts . '" serverId="fr999">' . $un . '</universe>');

        $values = [];
        foreach ($this->players as $id => $p) {
            $values[$id] = [
                1 => intdiv($p['eco'], 1000), 2 => intdiv($p['research'], 1000), 3 => intdiv($p['military'], 1000),
                4 => intdiv($p['lost'], 1000), 5 => intdiv($p['military'] + $p['lost'], 1000), 6 => intdiv($p['destroyed'], 1000), 7 => $p['honor'],
            ];
            $values[$id][0] = $values[$id][1] + $values[$id][2] + $values[$id][3];
            $lf = intdiv($p['eco'], 10000);
            $values[$id] += [8 => $lf, 9 => intdiv($lf, 2), 10 => intdiv($lf * 3, 10), 11 => intdiv($lf, 5)];
        }
        for ($type = 0; $type <= 11; $type++) {
            uasort($values, fn($a, $b) => $b[$type] <=> $a[$type]);
            $rows = '';
            $pos = 1;
            foreach ($values as $id => $v) {
                $ships = $type === 3 ? ' ships="' . intdiv($v[3], 4) . '"' : '';
                $rows .= '<player position="' . $pos++ . '" id="' . $id . '" score="' . $v[$type] . '"' . $ships . '/>';
            }
            file_put_contents($d . "/highscore_1_{$type}.xml", '<?xml version="1.0" encoding="UTF-8"?><highscore category="1" type="' . $type . '" timestamp="' . $ts . '" serverId="fr999">' . $rows . '</highscore>');

            $alv = [];
            foreach ($this->alliances as $aid => $a) {
                $alv[$aid] = 0;
            }
            foreach ($values as $id => $v) {
                $aid = $this->players[$id]['alliance'];
                if ($aid) {
                    $alv[$aid] += $v[$type];
                }
            }
            arsort($alv);
            $rows = '';
            $pos = 1;
            foreach ($alv as $aid => $score) {
                $rows .= '<alliance position="' . $pos++ . '" id="' . $aid . '" score="' . $score . '"/>';
            }
            file_put_contents($d . "/highscore_2_{$type}.xml", '<?xml version="1.0" encoding="UTF-8"?><highscore category="2" type="' . $type . '" timestamp="' . $ts . '" serverId="fr999">' . $rows . '</highscore>');
        }
    }

    private function topScore(): int
    {
        $max = 0;
        foreach ($this->players as $p) {
            $max = max($max, intdiv($p['eco'] + $p['research'] + $p['military'], 1000));
        }
        return $max;
    }
}
