<?php
declare(strict_types=1);

namespace Radar\Ogame;

/**
 * Formules OGame côté serveur (radar, bot Discord). Miroir de public/assets/js/calc.js.
 * Valeurs de base des vaisseaux : à vérifier à chaque mise à jour majeure du jeu.
 */
final class Calc
{
    /** id => [nom, vitesse de base, consommation de base, capacité de fret] */
    public const SHIPS = [
        202 => ['Petit transporteur', 5000, 10, 5000],
        203 => ['Grand transporteur', 7500, 50, 25000],
        204 => ['Chasseur léger', 12500, 20, 50],
        205 => ['Chasseur lourd', 10000, 75, 100],
        206 => ['Croiseur', 15000, 300, 800],
        207 => ['Vaisseau de bataille', 10000, 500, 1500],
        208 => ['Vaisseau de colonisation', 2500, 1000, 7500],
        209 => ['Recycleur', 2000, 300, 20000],
        210 => ['Sonde d\'espionnage', 100000000, 1, 0],
        211 => ['Bombardier', 4000, 700, 500],
        213 => ['Destructeur', 5000, 1000, 2000],
        214 => ['Étoile de la mort', 100, 1, 1000000],
        215 => ['Traqueur', 10000, 250, 750],
        218 => ['Faucheur', 7000, 1100, 10000],
        219 => ['Éclaireur', 12000, 300, 10000],
    ];

    /** Distance OGame entre deux coordonnées [g, s, p]. */
    public static function distance(array $a, array $b, int $galaxies = 9, int $systems = 499, bool $donutG = true, bool $donutS = true): int
    {
        if ($a[0] !== $b[0]) {
            $d = abs($a[0] - $b[0]);
            if ($donutG) {
                $d = min($d, $galaxies - $d);
            }
            return 20000 * $d;
        }
        if ($a[1] !== $b[1]) {
            $d = abs($a[1] - $b[1]);
            if ($donutS) {
                $d = min($d, $systems - $d);
            }
            return 2700 + 95 * $d;
        }
        if ($a[2] !== $b[2]) {
            return 1000 + 5 * abs($a[2] - $b[2]);
        }
        return 5;
    }

    /**
     * Durée du vol en secondes.
     * @param int $speedPercent 10 à 100 (par pas de 10 ; 5 pour la classe Général)
     */
    public static function duration(int $distance, int $slowestSpeed, int $speedPercent, int $universeFleetSpeed): int
    {
        $p = max(1, min(100, $speedPercent)) / 100; // pas du jeu × 0,1 : 100 % → 1
        $t = (10 + (3500 / $p) * sqrt(10 * $distance / max(1, $slowestSpeed))) / max(1, $universeFleetSpeed);
        return (int) round($t);
    }

    /**
     * Consommation de deutérium d'un aller simple.
     * @param array<int,int> $fleet id => nombre
     * @param array<int,int> $speeds id => vitesse effective (avec technologies)
     */
    public static function fuel(array $fleet, array $speeds, int $distance, int $durationSeconds, int $universeFleetSpeed, float $deutFactor = 1.0): int
    {
        $total = 0.0;
        foreach ($fleet as $id => $n) {
            if ($n <= 0 || !isset(self::SHIPS[$id])) {
                continue;
            }
            $speed = $speeds[$id] ?? self::SHIPS[$id][1];
            $sv = 35000 / max(1, $durationSeconds * $universeFleetSpeed - 10) * sqrt($distance * 10 / max(1, $speed));
            $total += self::SHIPS[$id][2] * $n * $distance / 35000 * (($sv / 10) + 1) ** 2;
        }
        return (int) round($total * $deutFactor) + 1;
    }

    /** Butin pillable : part des ressources (50 % par défaut). */
    public static function loot(int $metal, int $crystal, int $deut, float $ratio = 0.5): int
    {
        return (int) floor(($metal + $crystal + $deut) * $ratio);
    }

    /** Nombre de transporteurs nécessaires pour un butin. */
    public static function cargoNeeded(int $loot, int $shipId = 203, int $hyperspaceLevel = 0, float $cargoBonus = 0.05): int
    {
        $cap = self::SHIPS[$shipId][3] * (1 + $hyperspaceLevel * $cargoBonus);
        return (int) ceil($loot / max(1, $cap));
    }

    /** @return int[] [g, s, p] ou [] si invalide */
    public static function coords(string $s): array
    {
        if (!preg_match('/^\s*(\d{1,2})\s*:\s*(\d{1,3})\s*:\s*(\d{1,2})\s*$/', $s, $m)) {
            return [];
        }
        return [(int) $m[1], (int) $m[2], (int) $m[3]];
    }

    public static function formatDuration(int $s): string
    {
        $h = intdiv($s, 3600);
        $m = intdiv($s % 3600, 60);
        $sec = $s % 60;
        return $h > 0 ? sprintf('%d h %02d min', $h, $m) : sprintf('%d min %02d s', $m, $sec);
    }
}
