<?php
declare(strict_types=1);

namespace Radar\Service;

use Radar\Controller\TrackingController;
use Radar\Ogame\Calc;

/**
 * Rapports d'espionnage et de combat en image, pour Discord (/espionnage, /combat) :
 * même fond et même typographie que le résumé de l'univers et le bilan Orion.
 * Entrée : le rapport normalisé de ReportApi::get() + ['lang' => 'fr', 'universe' => 'FR · Dawn', 'debris' => 0.3].
 */
final class ReportCard extends DigestImage
{
    private const GOLD = [245, 181, 68], GOOD = [110, 214, 150], BAD = [240, 130, 130], INK = [242, 245, 250], MUTED = [150, 162, 182], BLUE = [92, 200, 255], PANEL = [16, 24, 40];
    private const RES = ['metal' => ['Métal', [152, 135, 239], 1.0], 'crystal' => ['Cristal', [226, 77, 139], 1.5], 'deuterium' => ['Deutérium', [210, 142, 5], 3.0]];

    public function render(array $r): string
    {
        $this->lang = (string) ($r['lang'] ?? 'fr');
        $this->fonts = dirname(__DIR__, 2) . '/resources/fonts/';
        \Radar\Core\I18n::setLocale($this->lang);
        try {
            return match ($r['kind'] ?? '') {
                'combat' => $this->combat($r),
                'bundle' => $this->bundle($r),
                default => $this->spy($r),
            };
        } finally {
            \Radar\Core\I18n::setLocale(null);
        }
    }

    /** Valeur en MSU d'unités [id => nombre], au coût de construction. */
    private static function msu(array $units): float
    {
        $v = 0.0;
        foreach ($units as $id => $n) {
            $c = TrackingController::UNITS[(int) $id] ?? null;
            if ($c) {
                $v += $n * ($c[2] + 1.5 * $c[3] + 3 * $c[4]);
            }
        }
        return $v;
    }

    /** Débris d'unités détruites (part des coûts métal et cristal). */
    private static function debrisOf(array $units, float $ships, float $def): float
    {
        $d = 0.0;
        foreach ($units as $id => $n) {
            $c = TrackingController::UNITS[(int) $id] ?? null;
            if ($c) {
                $d += $n * ($c[2] + $c[3]) * ((int) $id >= 400 ? $def : $ships);
            }
        }
        return $d;
    }

    /** Points du jeu : (métal + cristal + deutérium) / 1 000. */
    private static function points(array $units): int
    {
        $v = 0;
        foreach ($units as $id => $n) {
            $c = TrackingController::UNITS[(int) $id] ?? null;
            if ($c) {
                $v += $n * ($c[2] + $c[3] + $c[4]);
            }
        }
        return (int) floor($v / 1000);
    }

    private function name(int $id): string
    {
        return $this->t(TrackingController::UNITS[$id][0] ?? ('Unité ' . $id));
    }

    // ------------------------------------------------------------------ Espionnage

    private function spy(array $r): string
    {
        $s = $r['spy'] ?? [];
        $units = array_filter((array) ($s['units'] ?? []), fn ($n) => $n > 0);
        $fleet = array_filter($units, fn ($n, $id) => $id < 400 && $id !== 212 && $id !== 217, ARRAY_FILTER_USE_BOTH);
        $def = array_filter($units, fn ($n, $id) => $id >= 400 && $id < 500, ARRAY_FILTER_USE_BOTH);
        $civil = array_filter($units, fn ($n, $id) => $id === 212 || $id === 217, ARRAY_FILTER_USE_BOTH);
        arsort($fleet);
        arsort($def);
        $fleetList = $fleet + $civil;
        $res = $s['resources'] ?? [];
        $pct = max(1, (int) ($s['lootPercentage'] ?? 50));
        $loot = (int) floor(array_sum(array_map('intval', $res)) * $pct / 100);
        $fleetV = self::msu($fleet);
        $defV = self::msu($def);
        $deb = self::debrisOf($fleet + $civil, (float) ($r['debris'] ?? 0.3), (float) ($r['debris_def'] ?? 0)) + self::debrisOf($def, 0, (float) ($r['debris_def'] ?? 0));
        $state = $fleet ? ['Flotte à quai', self::BAD] : ($def ? ['Défendue', self::GOLD] : ['À nu', self::GOOD]);

        // Hauteur : listes flotte et défense
        $rows = max(count($fleet) + count($civil), count($def), 1);
        $rows = min($rows, 18);
        $listTop = 392;
        $this->h = (int) max(640, $listTop + 58 + $rows * 30 + 18 + 18 + 56 + 48);
        [$im, $W, $H] = $this->canvas();
        $p = 44;

        // En-tête
        $this->text(13, 'ExtraBold', self::GOLD, $p, 52, mb_strtoupper($this->t('Espionnage') . ' · ' . ($r['universe'] ?? '')), 2.2);
        $this->text(31, 'ExtraBold', self::INK, $p, 92, $this->fit(($s['tag'] ?? '') !== '' ? $s['name'] . ' [' . $s['tag'] . ']' : (string) ($s['name'] ?? '?'), 31, 'ExtraBold', 700));
        $coords = '[' . ($s['coords'] ?? '?') . ']' . (!empty($s['moon']) ? ' · ' . $this->t('Lune') : '');
        $this->textRight(18, 'Bold', self::INK, self::W - $p, 70, $coords);
        $this->textRight(13.5, 'SemiBold', self::MUTED, self::W - $p, 94, trim(($s['planet'] ?? '') . ($s['date'] ? ' · ' . $this->when((string) $s['date']) : ''), ' ·'));
        // État et activité
        $chip = $this->t($state[0]);
        $cw = $this->width(13, 'Bold', $chip) + 26;
        $this->chip($p, 108, $cw, $state[1]);
        $this->text(13, 'Bold', $state[1], $p + 13, 127, $chip);
        $cls = ['1' => 'Collecteur', '2' => 'Général', '3' => 'Explorateur', 'miner' => 'Collecteur', 'warrior' => 'Général', 'explorer' => 'Explorateur'][strtolower((string) ($s['class'] ?? ''))] ?? '';
        if ($cls !== '') {
            $ct = $this->t($cls);
            $cc = $this->width(13, 'Bold', $ct) + 26;
            $this->chip($p + $cw + 10, 108, $cc, self::BLUE);
            $this->text(13, 'Bold', self::BLUE, $p + $cw + 23, 127, $ct);
            $cw += $cc + 10;
        }
        $act = $s['activity'] ?? null;
        $actTxt = $act === null || $act === '' || (int) $act < 0 ? $this->t('Pas d\'activité récente') : ((int) $act <= 15 ? $this->t('Activité : moins de 15 min') : $this->t('Activité :') . ' ' . (int) $act . ' min');
        $this->text(13, 'SemiBold', $act !== null && $act !== '' && (int) $act >= 0 && (int) $act <= 15 ? self::BAD : self::MUTED, $p + $cw + 14, 127, $actTxt);

        // Indicateurs : butin, ressources, flotte, défense
        $kw = (self::W - 2 * $p - 3 * 14) / 4;
        $gt = Calc::cargoNeeded($loot, 203);
        $pt = Calc::cargoNeeded($loot, 202);
        $kpis = [
            [$this->t('Butin') . ' · ' . $pct . ' %', \short($loot), self::GOLD, 'GT ×' . \nf($gt) . ' · PT ×' . \nf($pt)],
            [$this->t('Ressources'), \short(array_sum(array_map('intval', $res))), self::INK, $this->t('sur la planète')],
            [$this->t('Flotte'), $fleet ? \short($fleetV) : '0', $fleet ? self::BAD : self::GOOD, $fleet ? \nf(array_sum($fleet)) . ' ' . $this->t('vaisseaux') . ' · ' . \nf(self::points($fleet)) . ' pts' : $this->t('aucun vaisseau')],
            [$this->t('Défense'), $def ? \short($defV) : '0', $def ? self::GOLD : self::GOOD, $def ? \nf(array_sum($def)) . ' ' . $this->t('unités') . ' · ' . \nf(self::points($def)) . ' pts' : $this->t('aucune défense')],
        ];
        $this->kpis($kpis, $p, 152, $kw);

        // Ressources en détail
        $rw = (self::W - 2 * $p - 2 * 14) / 3;
        $i = 0;
        foreach (self::RES as $k => [$label, $col]) {
            $x = $p + $i * ($rw + 14);
            $q = (int) ($res[$k] ?? 0);
            $this->rrect($x, 252, $rw, 120, 14, self::PANEL, 38);
            $this->rrect($x, 252, $rw, 4, 2, $col, 0);
            $this->circle($x + 24, 284, 7, $col);
            $this->text(14, 'Bold', self::INK, $x + 40, 289, $this->t($label));
            $this->textRight(24, 'ExtraBold', self::INK, $x + $rw - 20, 292, \short($q));
            $this->text(12, 'Medium', self::MUTED, $x + 20, 322, $this->t('Butin') . ' ' . \short((int) floor($q * $pct / 100)));
            $this->textRight(12, 'Medium', self::MUTED, $x + $rw - 20, 322, \nf($q));
            $tot = max(1, array_sum(array_map('intval', $res)));
            $this->rrect($x + 20, 340, $rw - 40, 10, 5, [255, 255, 255], 112);
            $this->rrect($x + 20, 340, max(5, ($rw - 40) * $q / $tot), 10, 5, $col, 0);
            $i++;
        }

        // Flotte et défense, côte à côte
        $colW = (self::W - 2 * $p - 18) / 2;
        $listH = 58 + $rows * 30 + 18;
        foreach ([[$fleetList, 'Flotte', self::BAD, 'Aucun vaisseau', $fleetV], [$def, 'Défense', self::GOLD, 'Aucune défense', $defV]] as $j => [$list, $title, $col, $none, $val]) {
            $x = $p + $j * ($colW + 18);
            $this->rrect($x, $listTop, $colW, $listH, 16, self::PANEL, 38);
            $this->rrect($x, $listTop, $colW, 4, 2, $col, 0);
            $this->text(17, 'Bold', self::INK, $x + 20, $listTop + 36, $this->t($title));
            $this->textRight(13, 'SemiBold', self::MUTED, $x + $colW - 20, $listTop + 36, $list ? \short($val) . ' MSU' : '');
            if (!$list) {
                $this->text(14, 'SemiBold', self::GOOD, $x + 20, $listTop + 78, $this->t($none));
                continue;
            }
            $max = max(array_map(fn ($id, $n) => self::msu([$id => $n]), array_keys($list), $list));
            $k = 0;
            foreach ($list as $id => $n) {
                if ($k >= 18) {
                    break;
                }
                $y = $listTop + 58 + $k * 30;
                $this->text(13.5, 'SemiBold', self::INK, $x + 20, $y + 14, $this->fit($this->name((int) $id), 13.5, 'SemiBold', 200));
                $this->textRight(13.5, 'Bold', self::INK, $x + 300, $y + 14, '×' . \nf((int) $n));
                $bw = $colW - 320 - 20;
                $this->rrect($x + 312, $y + 5, $bw, 10, 5, [255, 255, 255], 112);
                $this->rrect($x + 312, $y + 5, max(5, $bw * self::msu([$id => $n]) / max(1, $max)), 10, 5, $col, 10);
                $k++;
            }
        }

        // Technologies et débris possibles
        $y = $listTop + $listH + 18;
        $this->rrect($p, $y, self::W - 2 * $p, 56, 14, self::PANEL, 38);
        $tech = $s['tech'] ?? [];
        $tx = $p + 20;
        $lv = fn (string $k) => isset($tech[$k]) ? (string) $tech[$k] : '?';
        foreach ([
            ['Armes · bouclier · coque', $lv('weapons') . ' · ' . $lv('shield') . ' · ' . $lv('armor'), isset($tech['weapons'])],
            ['Propulsion', $lv('combustion') . ' · ' . $lv('impulse') . ' · ' . $lv('hyperspace'), isset($tech['combustion'])],
            ['Astro', $lv('astro'), isset($tech['astro'])],
            ['Espionnage', $lv('espionage'), isset($tech['espionage'])],
        ] as [$l, $v, $known]) {
            $lt = $this->t($l);
            $this->text(12, 'Medium', self::MUTED, $tx, $y + 34, $lt);
            $tx += $this->width(12, 'Medium', $lt) + 6;
            $this->text(13, 'Bold', $known ? self::INK : self::MUTED, $tx, $y + 34, $v);
            $tx += $this->width(13, 'Bold', $v) + 24;
        }
        if ($deb > 0) {
            $this->textRight(13, 'Bold', self::BLUE, self::W - $p - 20, $y + 34, $this->t('Débris possibles') . ' ' . \short($deb) . ' · ' . $this->t('Rec.') . ' ×' . \nf((int) ceil($deb / 20000)));
        }
        return $this->finish($im, $W, $H, $this->t('Butin calculé au pourcentage du rapport · transporteurs sans bonus de fret'));
    }

    // ------------------------------------------------------------------ Combat

    private function combat(array $r): string
    {
        $b = $r['battle'] ?? [];
        $sides = ['attacker' => [], 'defender' => []];
        foreach ((array) ($b['participants'] ?? []) as $pp) {
            $sides[$pp['role'] === 'defender' ? 'defender' : 'attacker'][] = $pp;
        }
        $sum = function (array $people, string $k): array {
            $o = [];
            foreach ($people as $pp) {
                foreach ((array) ($pp[$k] ?? []) as $id => $n) {
                    $o[(int) $id] = ($o[(int) $id] ?? 0) + (int) $n;
                }
            }
            return $o;
        };
        $data = [];
        foreach ($sides as $role => $people) {
            $start = $sum($people, 'start');
            $end = $sum($people, 'end');
            $lost = [];
            foreach ($start as $id => $n) {
                $lost[$id] = max(0, $n - ($end[$id] ?? 0));
            }
            // Vaisseaux d'abord (du plus cher au moins cher), puis la défense
            uksort($start, fn ($a, $c) => (int) $a >= 400 || (int) $c >= 400
                ? [(int) $a >= 400, (int) $a] <=> [(int) $c >= 400, (int) $c]   // défense dans l'ordre du jeu
                : self::msu([$c => $start[$c]]) <=> self::msu([$a => $start[$a]]));
            $data[$role] = ['people' => $people, 'start' => $start, 'end' => $end, 'lost' => $lost, 'lostV' => self::msu($lost), 'startV' => self::msu($start)];
        }
        $loot = $b['loot'] ?? [];
        $debris = $b['debris'] ?? [];
        $lootV = (int) ($loot['metal'] ?? 0) + 1.5 * (int) ($loot['crystal'] ?? 0) + 3 * (int) ($loot['deuterium'] ?? 0);
        $debT = (int) ($debris['metal'] ?? 0) + (int) ($debris['crystal'] ?? 0) + (int) ($debris['deuterium'] ?? 0);
        $debV = (int) ($debris['metal'] ?? 0) + 1.5 * (int) ($debris['crystal'] ?? 0) + 3 * (int) ($debris['deuterium'] ?? 0);
        $winner = $b['winner'] ?? null;

        // Lignes d'un camp : ses unités, plus un intertitre « Défense » quand il a vaisseaux et défense
        $lines = function (array $start): int {
            $def = count(array_filter(array_keys($start), fn ($id) => (int) $id >= 400));
            return count($start) + ($def && $def < count($start) ? 1 : 0);
        };
        $rows = min(26, max(1, $lines($data['attacker']['start']), $lines($data['defender']['start'])));
        $rh = $rows > 16 ? 25 : 30;
        $top = 296;
        $listH = 92 + $rows * $rh + 20;
        $this->h = (int) max(620, $top + $listH + 92);
        [$im, $W, $H] = $this->canvas();
        $p = 44;

        $this->text(13, 'ExtraBold', self::GOLD, $p, 52, mb_strtoupper($this->t('Combat') . ' · ' . ($r['universe'] ?? '')), 2.2);
        $names = fn (array $people) => implode(', ', array_map(fn ($pp) => $pp['name'] . ($pp['tag'] !== '' ? ' [' . $pp['tag'] . ']' : ''), $people)) ?: '?';
        $vs = $this->fit($names($sides['attacker']), 28, 'ExtraBold', 470) . '  ' . $this->t('contre') . '  ' . $this->fit($names($sides['defender']), 28, 'ExtraBold', 470);
        $this->text(28, 'ExtraBold', self::INK, $p, 92, $this->fit($vs, 28, 'ExtraBold', 860));
        $this->textRight(18, 'Bold', self::INK, self::W - $p, 70, $b['coords'] ? '[' . $b['coords'] . ']' : '');
        $this->textRight(13.5, 'SemiBold', self::MUTED, self::W - $p, 94, trim(($b['date'] ? $this->when((string) $b['date']) : '') . ' · ' . \nf((int) ($b['rounds'] ?? 0)) . ' ' . $this->t('tours'), ' ·'));
        [$wt, $wc] = match ($winner) {
            'attacker' => ['Victoire de l\'attaquant', self::GOOD],
            'defender' => ['Victoire du défenseur', self::BAD],
            'draw' => ['Match nul', self::GOLD],
            default => ['Issue inconnue', self::MUTED],
        };
        $chip = $this->t($wt);
        $cw = $this->width(13, 'Bold', $chip) + 26;
        $this->chip($p, 108, $cw, $wc);
        $this->text(13, 'Bold', $wc, $p + 13, 127, $chip);
        $isOrion = (bool) array_filter($sides['attacker'], fn ($pp) => (int) ($pp['id'] ?? 0) === 99999);
        if ($isOrion) {
            $ot = $this->t('Rencontre Orion');
            $ow = $this->width(13, 'Bold', $ot) + 26;
            $this->chip($p + $cw + 10, 108, $ow, self::BLUE);
            $this->text(13, 'Bold', self::BLUE, $p + $cw + 23, 127, $ot);
            $cw += $ow + 10;
        }
        if (!empty($b['moonCreated'])) {
            $m = '🌑 ' . $this->t('Une lune s\'est formée');
            $this->text(13, 'Bold', self::GOLD, $p + $cw + 14, 127, $this->t('Une lune s\'est formée'));
        } elseif ((int) ($b['moonChance'] ?? 0) > 0) {
            $this->text(13, 'SemiBold', self::MUTED, $p + $cw + 14, 127, $this->t('Chance de lune') . ' ' . \pct((int) $b['moonChance']));
        }

        // Indicateurs : butin, débris, pertes de chaque camp
        $kw = (self::W - 2 * $p - 3 * 14) / 4;
        $resLine = fn (array $x) => \short((int) ($x['metal'] ?? 0)) . ' · ' . \short((int) ($x['crystal'] ?? 0)) . ' · ' . \short((int) ($x['deuterium'] ?? 0));
        $this->kpis([
            [$this->t('Butin'), \short($lootV), self::GOLD, $resLine($loot)],
            [$this->t('Débris'), \short($debT), self::BLUE, $this->t('Rec.') . ' ×' . \nf((int) ceil($debT / 20000)) . ' · ' . $resLine($debris)],
            [$this->t('Pertes attaquant'), $data['attacker']['lostV'] > 0 ? '−' . \short($data['attacker']['lostV']) : '0', $data['attacker']['lostV'] > 0 ? self::BAD : self::GOOD, 'MSU · ' . \nf(array_sum($data['attacker']['lost'])) . ' ' . $this->t('unités')],
            [$this->t('Pertes défenseur'), $data['defender']['lostV'] > 0 ? '−' . \short($data['defender']['lostV']) : '0', $data['defender']['lostV'] > 0 ? self::BAD : self::GOOD, 'MSU · ' . \nf(array_sum($data['defender']['lost'])) . ' ' . $this->t('unités')],
        ], $p, 152, $kw);

        // Bilan du joueur : attaquant (butin + débris s'il recycle − pertes) ; en rencontre Orion, le joueur défend (débris − pertes)
        $orion = (bool) array_filter($sides['attacker'], fn ($pp) => (int) ($pp['id'] ?? 0) === 99999);
        $gain = $orion ? $debV - $data['defender']['lostV'] : $lootV + $debV - $data['attacker']['lostV'];
        $this->rrect($p, 248, self::W - 2 * $p, 34, 12, self::PANEL, 38);
        $this->text(13.5, 'SemiBold', self::MUTED, $p + 20, 270, $this->t($orion ? 'Bilan du joueur s\'il recycle tout' : 'Bilan de l\'attaquant s\'il recycle tout'));
        $this->textRight(15, 'ExtraBold', $gain >= 0 ? self::GOOD : self::BAD, self::W - $p - 20, 271, ($gain >= 0 ? '+' : '−') . \short(abs($gain)) . ' MSU');

        // Les deux camps : vaisseaux avant → après
        $colW = (self::W - 2 * $p - 18) / 2;
        foreach (['attacker' => [self::BLUE, 'Attaquant'], 'defender' => [self::BAD, 'Défenseur']] as $role => [$col, $title]) {
            $x = $p + ($role === 'defender' ? $colW + 18 : 0);
            $d = $data[$role];
            $this->rrect($x, $top, $colW, $listH, 16, self::PANEL, 38);
            $this->rrect($x, $top, $colW, 4, 2, $col, 0);
            $this->text(17, 'Bold', self::INK, $x + 20, $top + 36, $this->t($title) . (count($d['people']) > 1 ? 's' : ''));
            $this->textRight(13, 'SemiBold', self::MUTED, $x + $colW - 20, $top + 36, \short($d['startV']) . ' MSU');
            $tech = $d['people'][0]['tech'] ?? null;
            $who = $this->fit($names($d['people']), 12.5, 'SemiBold', $colW - 200);
            $this->text(12.5, 'SemiBold', self::MUTED, $x + 20, $top + 60, $who);
            if ($tech) {
                $this->textRight(12, 'Medium', self::MUTED, $x + $colW - 20, $top + 60, $this->t('A') . ' ' . $tech['weapons'] . ' % · ' . $this->t('B') . ' ' . $tech['shields'] . ' % · ' . $this->t('C') . ' ' . $tech['armour'] . ' %');
            }
            if (!$d['start']) {
                $this->text(14, 'SemiBold', self::MUTED, $x + 20, $top + 100, $this->t('Aucune unité'));
                continue;
            }
            $k = 0;
            $hasShips = (bool) array_filter(array_keys($d['start']), fn ($id) => (int) $id < 400);
            $defDone = false;
            foreach ($d['start'] as $id => $n) {
                if ($k >= $rows) {
                    break;
                }
                if ((int) $id >= 400 && !$defDone) {
                    $defDone = true;
                    if ($hasShips) {
                        $y = $top + 82 + $k * $rh;
                        $this->text(11.5, 'Bold', self::MUTED, $x + 20, $y + 16, mb_strtoupper($this->t('Défense')));
                        $this->rrect($x + 20 + $this->width(11.5, 'Bold', mb_strtoupper($this->t('Défense'))) + 10, $y + 11, $colW - 60 - $this->width(11.5, 'Bold', mb_strtoupper($this->t('Défense'))), 1, 0, [60, 72, 92], 0);
                        $k++;
                        if ($k >= $rows) {
                            break;
                        }
                    }
                }
                $y = $top + 82 + $k * $rh;
                $end = (int) ($d['end'][$id] ?? 0);
                $lost = $n - $end;
                $this->text(13.5, 'SemiBold', self::INK, $x + 20, $y + 14, $this->fit($this->name((int) $id), 13.5, 'SemiBold', 190));
                $this->textRight(13.5, 'Bold', self::INK, $x + 290, $y + 14, \nf((int) $n));
                $this->text(13, 'Medium', self::MUTED, $x + 300, $y + 14, '→');
                $this->text(13.5, 'Bold', $end === 0 ? self::BAD : self::INK, $x + 322, $y + 14, \nf($end));
                // barre : part survivante
                $bx = $x + 400;
                $bw = $colW - 400 - 90;
                $this->rrect($bx, $y + 5, $bw, 10, 5, [92, 48, 58], 0);
                if ($end > 0) {
                    $this->rrect($bx, $y + 5, max(5, $bw * $end / max(1, $n)), 10, 5, $col, 10);
                }
                $this->textRight(12.5, 'SemiBold', $lost > 0 ? self::BAD : self::MUTED, $x + $colW - 20, $y + 14, $lost > 0 ? '−' . \nf($lost) : '0');
                $k++;
            }
        }
        return $this->finish($im, $W, $H, $this->t('Pertes au coût de construction · 1 cristal = 1,5 métal, 1 deutérium = 3 métal'));
    }

    // ------------------------------------------------------------------ Outils de mise en page

    // ------------------------------------------------------------------ Bilan cumulé (plusieurs combats et recyclages)

    /** Chiffres d'un combat vus par l'attaquant : butin, débris, pertes de chaque camp (MSU). */
    private static function battleFigures(array $b): array
    {
        $lost = ['attacker' => [], 'defender' => []];
        $names = ['attacker' => [], 'defender' => []];
        foreach ((array) ($b['participants'] ?? []) as $pp) {
            $role = $pp['role'] === 'defender' ? 'defender' : 'attacker';
            $names[$role][$pp['name'] . ($pp['tag'] !== '' ? ' [' . $pp['tag'] . ']' : '')] = true;
            foreach ((array) ($pp['start'] ?? []) as $id => $n) {
                $l = max(0, (int) $n - (int) ($pp['end'][$id] ?? 0));
                if ($l) {
                    $lost[$role][(int) $id] = ($lost[$role][(int) $id] ?? 0) + $l;
                }
            }
        }
        $loot = $b['loot'] ?? [];
        $deb = $b['debris'] ?? [];
        return [
            'loot' => ['metal' => (int) ($loot['metal'] ?? 0), 'crystal' => (int) ($loot['crystal'] ?? 0), 'deuterium' => (int) ($loot['deuterium'] ?? 0)],
            'debris' => ['metal' => (int) ($deb['metal'] ?? 0), 'crystal' => (int) ($deb['crystal'] ?? 0), 'deuterium' => (int) ($deb['deuterium'] ?? 0)],
            'lostA' => self::msu($lost['attacker']), 'lostD' => self::msu($lost['defender']),
            'unitsA' => array_sum($lost['attacker']), 'unitsD' => array_sum($lost['defender']),
            'names' => array_map('array_keys', $names),
            'orion' => (bool) array_filter((array) ($b['participants'] ?? []), fn ($pp) => $pp['role'] !== 'defender' && (int) ($pp['id'] ?? 0) === 99999),
        ];
    }

    private static function resV(array $x): float
    {
        return (int) ($x['metal'] ?? 0) + 1.5 * (int) ($x['crystal'] ?? 0) + 3 * (int) ($x['deuterium'] ?? 0);
    }

    /** Lignes d'unités d'un camp : vaisseaux (du plus cher), intertitre, défense (ordre du jeu). */
    private function unitLines(array $start): array
    {
        uksort($start, fn ($a, $c) => (int) $a >= 400 || (int) $c >= 400
            ? [(int) $a >= 400, (int) $a] <=> [(int) $c >= 400, (int) $c]
            : self::msu([$c => $start[$c]]) <=> self::msu([$a => $start[$a]]));
        $out = [];
        $ships = (bool) array_filter(array_keys($start), fn ($id) => (int) $id < 400);
        $def = false;
        foreach ($start as $id => $n) {
            if ((int) $id >= 400 && !$def) {
                $def = true;
                if ($ships) {
                    $out[] = ['head' => 'Défense'];
                }
            }
            $out[] = ['id' => (int) $id, 'n' => (int) $n];
        }
        return $out;
    }

    /** Unités d'un camp additionnées (plusieurs joueurs). */
    private static function sideSum(array $people, string $k): array
    {
        $o = [];
        foreach ($people as $pp) {
            foreach ((array) ($pp[$k] ?? []) as $id => $n) {
                $o[(int) $id] = ($o[(int) $id] ?? 0) + (int) $n;
            }
        }
        return $o;
    }

    private const RH = 23;

    /** Hauteur du détail d'un combat (bandeau + deux colonnes). */
    private function battleHeight(array $b): float
    {
        $sides = ['attacker' => [], 'defender' => []];
        foreach ((array) ($b['participants'] ?? []) as $pp) {
            $sides[$pp['role'] === 'defender' ? 'defender' : 'attacker'][] = $pp;
        }
        $rows = max(1, count($this->unitLines(self::sideSum($sides['attacker'], 'start'))), count($this->unitLines(self::sideSum($sides['defender'], 'start'))));
        return 46 + 74 + min(30, $rows) * self::RH + 14;
    }

    /** Détail d'un combat dans le bilan : bandeau (n°, coordonnées, date, issue), puis les deux camps avant → après → pertes. */
    private function battleBlock(array $b, int $n, float $y, float $p): float
    {
        $sides = ['attacker' => [], 'defender' => []];
        foreach ((array) ($b['participants'] ?? []) as $pp) {
            $sides[$pp['role'] === 'defender' ? 'defender' : 'attacker'][] = $pp;
        }
        $f = self::battleFigures($b);
        [$wt, $wc] = match ($b['winner'] ?? null) {
            'attacker' => ['Victoire de l\'attaquant', self::GOOD], 'defender' => ['Victoire du défenseur', self::BAD], 'draw' => ['Match nul', self::GOLD], default => ['Issue inconnue', self::MUTED],
        };
        // Bandeau
        $this->rrect($p, $y, self::W - 2 * $p, 36, 12, [22, 32, 52], 0);
        $this->rrect($p, $y, 4, 36, 2, $wc, 0);
        $title = $this->t('Combat') . ' ' . $n . '  ·  ' . ($b['coords'] ? '[' . $b['coords'] . ']' : '') . '  ·  ' . $this->when((string) ($b['date'] ?? '')) . '  ·  ' . \nf((int) ($b['rounds'] ?? 0)) . ' ' . $this->t('tours');
        $this->text(14, 'Bold', self::INK, $p + 18, $y + 23, $title);
        $right = $this->t($wt) . '  ·  ' . $this->t('Butin') . ' ' . \short(self::resV($f['loot'])) . '  ·  ' . $this->t('Débris') . ' ' . \short(array_sum($f['debris']));
        $this->textRight(13, 'Bold', $wc, self::W - $p - 18, $y + 23, $right);
        $top = $y + 46;
        $rowsAll = [];
        foreach (['attacker', 'defender'] as $role) {
            $rowsAll[$role] = $this->unitLines(self::sideSum($sides[$role], 'start'));
        }
        $rows = min(30, max(1, count($rowsAll['attacker']), count($rowsAll['defender'])));
        $listH = 74 + $rows * self::RH + 14;
        $colW = (self::W - 2 * $p - 18) / 2;
        $names = fn (array $people) => implode(', ', array_map(fn ($pp) => $pp['name'] . ($pp['tag'] !== '' ? ' [' . $pp['tag'] . ']' : ''), $people)) ?: '?';
        foreach (['attacker' => [self::BLUE, 'Attaquant'], 'defender' => [self::BAD, 'Défenseur']] as $role => [$col, $label]) {
            $x = $p + ($role === 'defender' ? $colW + 18 : 0);
            $start = self::sideSum($sides[$role], 'start');
            $end = self::sideSum($sides[$role], 'end');
            $lostV = $role === 'attacker' ? $f['lostA'] : $f['lostD'];
            $this->rrect($x, $top, $colW, $listH, 14, self::PANEL, 38);
            $this->rrect($x, $top, $colW, 3, 1.5, $col, 0);
            $this->text(14.5, 'Bold', self::INK, $x + 18, $top + 28, $this->fit($this->t($label) . ' · ' . $names($sides[$role]), 14.5, 'Bold', $colW - 190));
            $this->textRight(12.5, 'Bold', $lostV > 0 ? self::BAD : self::GOOD, $x + $colW - 18, $top + 28, $lostV > 0 ? '−' . \short($lostV) . ' MSU' : $this->t('aucune perte'));
            $tech = $sides[$role][0]['tech'] ?? null;
            if ($tech) {
                $this->text(11.5, 'Medium', self::MUTED, $x + 18, $top + 48, $this->t('A') . ' ' . $tech['weapons'] . ' % · ' . $this->t('B') . ' ' . $tech['shields'] . ' % · ' . $this->t('C') . ' ' . $tech['armour'] . ' %');
            }
            $this->textRight(11, 'SemiBold', self::MUTED, $x + 258, $top + 66, mb_strtoupper($this->t('Avant')));
            $this->textRight(11, 'SemiBold', self::MUTED, $x + 350, $top + 66, mb_strtoupper($this->t('Après')));
            $this->textRight(11, 'SemiBold', self::MUTED, $x + $colW - 18, $top + 66, mb_strtoupper($this->t('Pertes')));
            if (!$start) {
                $this->text(13, 'SemiBold', self::MUTED, $x + 18, $top + 92, $this->t('Aucune unité'));
                continue;
            }
            foreach (array_slice($rowsAll[$role], 0, $rows) as $k => $line) {
                $ly = $top + 74 + $k * self::RH;
                if (isset($line['head'])) {
                    $h = mb_strtoupper($this->t($line['head']));
                    $this->text(10.5, 'Bold', self::MUTED, $x + 18, $ly + 15, $h);
                    $this->rrect($x + 26 + $this->width(10.5, 'Bold', $h), $ly + 10, $colW - 44 - $this->width(10.5, 'Bold', $h), 1, 0, [60, 72, 92], 0);
                    continue;
                }
                $id = $line['id'];
                $e = (int) ($end[$id] ?? 0);
                $lost = $line['n'] - $e;
                $this->text(12.5, 'SemiBold', self::INK, $x + 18, $ly + 15, $this->fit($this->name($id), 12.5, 'SemiBold', 160));
                $this->textRight(12.5, 'Bold', self::INK, $x + 258, $ly + 15, \nf($line['n']));
                $this->textRight(12.5, 'Bold', $e === 0 ? self::BAD : self::INK, $x + 350, $ly + 15, \nf($e));
                $this->textRight(12.5, 'SemiBold', $lost > 0 ? self::BAD : self::MUTED, $x + $colW - 18, $ly + 15, $lost > 0 ? '−' . \nf($lost) : '0');
            }
        }
        return 46 + $listH;
    }

    /**
     * Bilan cumulé façon convertisseur : chiffres d'ensemble, chaque combat en détail (unités avant → après → pertes),
     * les recyclages, puis la rentabilité de chaque joueur (butin partagé à parts égales entre attaquants d'un même combat,
     * recyclage au joueur qui a recyclé, pertes au coût de construction).
     */
    private function bundle(array $r): string
    {
        $combats = array_values((array) ($r['combats'] ?? []));
        $harvests = array_values((array) ($r['harvests'] ?? []));
        usort($combats, fn ($a, $b) => strcmp((string) ($a['date'] ?? ''), (string) ($b['date'] ?? '')));
        usort($harvests, fn ($a, $b) => strcmp((string) ($a['date'] ?? ''), (string) ($b['date'] ?? '')));
        $add = fn (array $a, array $b) => ['metal' => $a['metal'] + $b['metal'], 'crystal' => $a['crystal'] + $b['crystal'], 'deuterium' => $a['deuterium'] + $b['deuterium']];
        $zero = ['metal' => 0, 'crystal' => 0, 'deuterium' => 0];
        $loot = $deb = $rec = $zero;
        $lostA = $lostD = 0.0;
        $unitsA = $unitsD = 0;
        $att = $def = [];
        $dates = [];
        $players = [];   // nom => [role, butin, recyclé, pertes]
        $pl = function (string $name, string $role) use (&$players) {
            $players[$name] ??= ['role' => $role, 'loot' => 0.0, 'rec' => 0.0, 'lost' => 0.0];
            if ($role === 'attacker') {
                $players[$name]['role'] = 'attacker';
            }
        };
        foreach ($combats as $b) {
            $f = self::battleFigures($b);
            $loot = $add($loot, $f['loot']);
            $deb = $add($deb, $f['debris']);
            $lostA += $f['lostA'];
            $lostD += $f['lostD'];
            $unitsA += $f['unitsA'];
            $unitsD += $f['unitsD'];
            $att += array_fill_keys($f['names']['attacker'], true);
            $def += array_fill_keys($f['names']['defender'], true);
            $dates[] = (string) ($b['date'] ?? '');
            $nAtt = count(array_filter((array) $b['participants'], fn ($pp) => $pp['role'] !== 'defender')) ?: 1;
            foreach ((array) $b['participants'] as $pp) {
                $role = $pp['role'] === 'defender' ? 'defender' : 'attacker';
                $name = $pp['name'] . ($pp['tag'] !== '' ? ' [' . $pp['tag'] . ']' : '');
                $pl($name, $role);
                $l = [];
                foreach ((array) ($pp['start'] ?? []) as $id => $n) {
                    $l[(int) $id] = max(0, (int) $n - (int) ($pp['end'][$id] ?? 0));
                }
                $players[$name]['lost'] += self::msu($l);
                if ($role === 'attacker') {
                    $players[$name]['loot'] += self::resV($f['loot']) / $nAtt;
                } elseif (($b['winner'] ?? '') === 'attacker') {
                    $players[$name]['loot'] -= self::resV($f['loot']) / max(1, count(array_filter((array) $b['participants'], fn ($x) => $x['role'] === 'defender')));
                }
            }
        }
        $recyclers = 0;
        foreach ($harvests as $h) {
            $got = ['metal' => (int) $h['metal'], 'crystal' => (int) $h['crystal'], 'deuterium' => (int) ($h['deuterium'] ?? 0)];
            $rec = $add($rec, $got);
            $recyclers += (int) ($h['recyclers'] ?? 0) + (int) ($h['reapers'] ?? 0) + (int) ($h['pathfinders'] ?? 0);
            $dates[] = (string) ($h['date'] ?? '');
            if (($h['owner'] ?? '') !== '') {
                $name = $h['owner'] . (($h['tag'] ?? '') !== '' ? ' [' . $h['tag'] . ']' : '');
                $pl($name, 'attacker');
                $players[$name]['rec'] += self::resV($got);
            }
        }
        $dates = array_filter($dates);
        sort($dates);
        $lootV = self::resV($loot);
        $recV = self::resV($rec);
        $debT = $deb['metal'] + $deb['crystal'] + $deb['deuterium'];
        $recT = $rec['metal'] + $rec['crystal'] + $rec['deuterium'];
        $net = $lootV + $recV - $lostA;
        uasort($players, fn ($a, $b) => [$a['role'] === 'defender', -($a['loot'] + $a['rec'] - $a['lost'])] <=> [$b['role'] === 'defender', -($b['loot'] + $b['rec'] - $b['lost'])]);

        // Hauteur : en-tête 296, chaque combat détaillé (6 au plus), recyclages, rentabilité, pied
        $detail = array_slice($combats, 0, 6);
        $h = 296;
        foreach ($detail as $b) {
            $h += $this->battleHeight($b) + 18;
        }
        if (count($combats) > 6) {
            $h += 40;
        }
        if ($harvests) {
            $h += 46 + 20 + min(14, count($harvests)) * 30 + 18;
        }
        $h += 46 + 44 + count($players) * 30 + 16 + 70;
        $this->h = (int) max(560, $h);
        [$im, $W, $H] = $this->canvas();
        $p = 44;

        $this->text(13, 'ExtraBold', self::GOLD, $p, 52, mb_strtoupper($this->t('Bilan cumulé') . ' · ' . ($r['universe'] ?? '')), 2.2);
        $who = ($att ? implode(', ', array_keys($att)) : '?') . ($def ? '  ' . $this->t('contre') . '  ' . implode(', ', array_keys($def)) : '');
        $this->text(28, 'ExtraBold', self::INK, $p, 92, $this->fit($att || $def ? $who : $this->t('Recyclages'), 28, 'ExtraBold', 820));
        $cnt = trim(($combats ? \nf(count($combats)) . ' ' . $this->t(count($combats) > 1 ? 'combats' : 'combat') : '') . ($combats && $harvests ? ' · ' : '') . ($harvests ? \nf(count($harvests)) . ' ' . $this->t(count($harvests) > 1 ? 'recyclages' : 'recyclage') : ''));
        $this->textRight(18, 'Bold', self::INK, self::W - $p, 70, $cnt);
        if ($dates) {
            $d0 = $this->when(reset($dates));
            $d1 = $this->when(end($dates));
            $this->textRight(13.5, 'SemiBold', self::MUTED, self::W - $p, 94, $d0 === $d1 ? $d0 : $d0 . ' → ' . substr($d1, (substr($d0, 0, 10) === substr($d1, 0, 10)) ? 11 : 0));
        }
        if ($debT > 0 && $harvests) {
            $ratio = min(999, (int) round(100 * $recT / $debT));
            $chip = $this->t('Débris récupérés') . ' ' . \pct($ratio);
            $cw = $this->width(13, 'Bold', $chip) + 26;
            $col = $ratio >= 95 ? self::GOOD : ($ratio >= 60 ? self::GOLD : self::BAD);
            $this->chip($p, 108, $cw, $col);
            $this->text(13, 'Bold', $col, $p + 13, 127, $chip);
        }
        $kw = (self::W - 2 * $p - 3 * 14) / 4;
        $resLine = fn (array $x) => \short($x['metal']) . ' · ' . \short($x['crystal']) . ' · ' . \short($x['deuterium']);
        $this->kpis([
            [$this->t('Butin'), \short($lootV), self::GOLD, $resLine($loot)],
            [$this->t('Recyclé'), \short($recV), self::BLUE, ($recyclers ? $this->t('Rec.') . ' ×' . \nf($recyclers) . ' · ' : '') . $resLine($rec)],
            [$this->t('Pertes attaquant'), $lostA > 0 ? '−' . \short($lostA) : '0', $lostA > 0 ? self::BAD : self::GOOD, 'MSU · ' . \nf($unitsA) . ' ' . $this->t('unités')],
            [$this->t('Pertes défenseur'), $lostD > 0 ? '−' . \short($lostD) : '0', $lostD > 0 ? self::BAD : self::GOOD, 'MSU · ' . \nf($unitsD) . ' ' . $this->t('unités')],
        ], $p, 152, $kw);
        $this->rrect($p, 248, self::W - 2 * $p, 34, 12, self::PANEL, 38);
        $this->text(13.5, 'SemiBold', self::MUTED, $p + 20, 270, $this->t('Bilan net : butin + recyclé − pertes de l\'attaquant') . ($debT > $recT && $harvests ? ' · ' . $this->t('reste dans les champs') . ' ' . \short($debT - $recT) : ''));
        $this->textRight(15, 'ExtraBold', $net >= 0 ? self::GOOD : self::BAD, self::W - $p - 20, 271, ($net >= 0 ? '+' : '−') . \short(abs($net)) . ' MSU');

        $y = 300;
        foreach ($detail as $i => $b) {
            $y += $this->battleBlock($b, $i + 1, $y, $p) + 18;
        }
        if (count($combats) > 6) {
            $this->text(13, 'SemiBold', self::MUTED, $p, $y + 14, '+ ' . (count($combats) - 6) . ' ' . $this->t('autres combats comptés dans le bilan'));
            $y += 40;
        }
        $band = function (string $title, string $right, array $col) use (&$y, $p) {
            $this->rrect($p, $y, self::W - 2 * $p, 36, 12, [22, 32, 52], 0);
            $this->rrect($p, $y, 4, 36, 2, $col, 0);
            $this->text(14, 'Bold', self::INK, $p + 18, $y + 23, $title);
            $this->textRight(13, 'Bold', $col, self::W - $p - 18, $y + 23, $right);
            $y += 46;
        };
        if ($harvests) {
            $band($this->t('Recyclages'), '+' . \short($recT) . ' · ' . \short($recV) . ' MSU', self::BLUE);
            $boxH = 20 + min(14, count($harvests)) * 30;
            $this->rrect($p, $y, self::W - 2 * $p, $boxH, 14, self::PANEL, 38);
            foreach (array_slice($harvests, 0, 14) as $i => $hv) {
                $ly = $y + 10 + $i * 30;
                $got = (int) $hv['metal'] + (int) $hv['crystal'] + (int) ($hv['deuterium'] ?? 0);
                $this->text(13, 'Bold', self::INK, $p + 18, $ly + 20, ($hv['coords'] ? '[' . $hv['coords'] . ']' : '—'));
                $this->text(12.5, 'Medium', self::MUTED, $p + 130, $ly + 20, $this->when((string) ($hv['date'] ?? '')) . (($hv['owner'] ?? '') !== '' ? ' · ' . $hv['owner'] : '') . ((int) ($hv['recyclers'] ?? 0) ? ' · ' . $this->t('Rec.') . ' ×' . \nf((int) $hv['recyclers']) : ''));
                $this->textRight(12.5, 'Medium', self::MUTED, self::W - $p - 140, $ly + 20, \short((int) $hv['metal']) . ' · ' . \short((int) $hv['crystal']) . ' · ' . \short((int) ($hv['deuterium'] ?? 0)));
                $this->textRight(13, 'Bold', self::BLUE, self::W - $p - 18, $ly + 20, '+' . \short($got));
            }
            $y += $boxH + 18;
        }
        // Rentabilité par joueur
        $band($this->t('Rentabilité par joueur'), ($net >= 0 ? '+' : '−') . \short(abs($net)) . ' MSU', $net >= 0 ? self::GOOD : self::BAD);
        $boxH = 44 + count($players) * 30;
        $this->rrect($p, $y, self::W - 2 * $p, $boxH, 14, self::PANEL, 38);
        $cols = [self::W - $p - 470 => 'Butin', self::W - $p - 330 => 'Recyclé', self::W - $p - 180 => 'Pertes', self::W - $p - 18 => 'Bilan'];
        foreach ($cols as $cx => $lbl) {
            $this->textRight(11, 'SemiBold', self::MUTED, $cx, $y + 26, mb_strtoupper($this->t($lbl)));
        }
        $this->text(11, 'SemiBold', self::MUTED, $p + 18, $y + 26, mb_strtoupper($this->t('Joueur')));
        $i = 0;
        foreach ($players as $name => $v) {
            $ly = $y + 44 + $i * 30;
            $bal = $v['loot'] + $v['rec'] - $v['lost'];
            $this->text(13.5, 'Bold', self::INK, $p + 18, $ly + 18, $this->fit($name, 13.5, 'Bold', 300));
            $this->text(11.5, 'Medium', $v['role'] === 'defender' ? self::BAD : self::BLUE, $p + 330, $ly + 18, $this->t($v['role'] === 'defender' ? 'défenseur' : 'attaquant'));
            $vals = [$v['loot'], $v['rec'], -$v['lost'], $bal];
            foreach (array_keys($cols) as $j => $cx) {
                $x = $vals[$j];
                $txt = abs($x) < 1 ? '0' : ($x > 0 ? '+' : '−') . \short(abs($x));
                $this->textRight($j === 3 ? 13.5 : 12.5, $j === 3 ? 'ExtraBold' : 'SemiBold', abs($x) < 1 ? self::MUTED : ($x > 0 ? ($j === 3 ? self::GOOD : self::INK) : self::BAD), $cx, $ly + 18, $txt);
            }
            $i++;
        }
        return $this->finish($im, $W, $H, $this->t('Valeurs en MSU · butin partagé à parts égales entre attaquants d\'un combat'));
    }

    private function kpis(array $kpis, float $x0, float $y, float $kw): void
    {
        foreach ($kpis as $i => [$label, $value, $col, $sub]) {
            $x = $x0 + $i * ($kw + 14);
            $this->rrect($x, $y, $kw, 80, 14, self::PANEL, 38);
            $this->rrect($x, $y, 4, 80, 2, $col, 0);
            $this->text(11.5, 'SemiBold', self::MUTED, $x + 18, $y + 24, $this->fit(mb_strtoupper($label), 11.5, 'SemiBold', $kw - 30), 1.2);
            $this->text(25, 'ExtraBold', $col, $x + 18, $y + 58, $value);
            $this->text(11.5, 'Medium', self::MUTED, $x + 18, $y + 74, $this->fit($sub, 11.5, 'Medium', $kw - 30));
        }
    }

    /** Étiquette : fond plein, teinte de la couleur mêlée au fond sombre, liseré de la couleur. */
    private function chip(float $x, float $y, float $w, array $col): void
    {
        $mix = fn (float $k) => array_map(fn ($c, $b) => (int) round($b + ($c - $b) * $k), $col, [14, 20, 34]);
        $this->rrect($x, $y, $w, 28, 14, $mix(0.55), 0);
        $this->rrect($x + 1.5, $y + 1.5, $w - 3, 25, 12.5, $mix(0.22), 0);
    }

    private function when(string $iso): string
    {
        $t = strtotime($iso);
        return $t ? (new \DateTimeImmutable('@' . $t))->setTimezone(new \DateTimeZone('Europe/Paris'))->format('d/m/Y H:i') : '';
    }

    /** Fond commun (image, voiles, liseré dégradé) à la taille demandée. */
    private function canvas(): array
    {
        $W = self::W * self::S;
        $H = $this->h * self::S;
        $this->im = imagecreatetruecolor($W, $H);
        $im = $this->im;
        imagealphablending($im, true);
        $bgFile = dirname(__DIR__, 2) . '/resources/img/digest-bg.jpg';
        $bg = is_file($bgFile) ? @imagecreatefromjpeg($bgFile) : false;
        if ($bg) {
            $ratio = max($W / imagesx($bg), $H / imagesy($bg));
            $sw = (int) ($W / $ratio);
            $sh = (int) ($H / $ratio);
            imagecopyresampled($im, $bg, 0, 0, (int) ((imagesx($bg) - $sw) / 2), (int) ((imagesy($bg) - $sh) / 2), $W, $H, $sw, $sh);
        } else {
            imagefilledrectangle($im, 0, 0, $W, $H, $this->c([10, 16, 32]));
        }
        for ($x = 0; $x < $W; $x += 4) {
            imagefilledrectangle($im, $x, 0, $x + 3, $H, imagecolorallocatealpha($im, 4, 8, 18, min(127, (int) round(20 + 70 * ($x / $W)))));
        }
        imagefilledrectangle($im, 0, 0, $W, $H, imagecolorallocatealpha($im, 6, 10, 22, 70));
        for ($x = 0; $x < $W; $x++) {
            $t = $x / $W;
            imageline($im, $x, 0, $x, 5 * self::S, $this->c([(int) (245 - 153 * $t), (int) (181 + 19 * $t), (int) (68 + 187 * $t)]));
        }
        return [$im, $W, $H];
    }

    private function finish(\GdImage $im, int $W, int $H, string $note): string
    {
        $this->text(11.5, 'Medium', [140, 152, 172], 44, $this->h - 20, 'Radar Galactique · radargalactique.com');
        $this->textRight(11.5, 'Medium', [140, 152, 172], self::W - 44, $this->h - 20, $note);
        $out = imagecreatetruecolor(self::W, $this->h);
        imagecopyresampled($out, $im, 0, 0, 0, 0, self::W, $this->h, $W, $H);
        ob_start();
        imagepng($out, null, 6);
        return (string) ob_get_clean();
    }
}
