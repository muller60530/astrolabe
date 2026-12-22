<?php
declare(strict_types=1);

namespace Radar\Service;

use Radar\Core\Db;

/**
 * Nettoie les séries de points : une valeur isolée qui diffère fortement des relevés précédent et suivant,
 * eux-mêmes cohérents entre eux, est effacée (NULL). Couvre aussi le premier relevé d'une série
 * quand les deux suivants concordent et qu'il s'en écarte.
 */
final class ScoreRepair
{
    public const COLS = ['total', 'economy', 'research', 'military', 'military_lost', 'military_built', 'military_destroyed', 'honor',
        'lifeform', 'lifeform_economy', 'lifeform_technology', 'lifeform_discoveries'];

    /** @param int|null $days limiter aux N derniers jours (passage automatique), null = tout l'historique */
    public function run(?int $onlyId = null, ?int $days = null): int
    {
        $n = $this->dedupe($days ?? 60);
        foreach ([['score_hourly', 'player_id', 'ts'], ['score_daily', 'player_id', 'day'], ['alliance_score_hourly', 'alliance_id', 'ts'], ['alliance_score_daily', 'alliance_id', 'day']] as [$t, $fk, $tc]) {
            foreach (self::COLS as $c) {
                $cond = [];
                if ($onlyId) {
                    $cond[] = "{$fk} = " . (int) $onlyId;
                }
                if ($days) {
                    $cond[] = "{$tc} > now() - interval '" . (int) $days . " days'";
                }
                $where = $cond ? 'WHERE ' . implode(' AND ', $cond) : '';
                $n += Db::run(
                    "UPDATE {$t} h SET {$c} = NULL FROM (
                       SELECT {$fk} AS k, {$tc} AS at, {$c} AS v,
                              lag({$c}) OVER w AS p, lead({$c}) OVER w AS nx, lead({$c}, 2) OVER w AS nx2
                       FROM {$t} {$where} WINDOW w AS (PARTITION BY {$fk} ORDER BY {$tc})
                     ) x
                     WHERE h.{$fk} = x.k AND h.{$tc} = x.at AND x.v IS NOT NULL AND (
                       -- pic au milieu : voisins proches entre eux, valeur loin des deux
                       (x.p IS NOT NULL AND x.nx IS NOT NULL AND abs(x.p - x.nx) <= 0.1 * greatest(abs(x.p), abs(x.nx), 1000)
                        AND abs(x.v - x.p) > 0.3 * greatest(abs(x.p), 1000) AND abs(x.v - x.nx) > 0.3 * greatest(abs(x.nx), 1000))
                       OR
                       -- premier relevé faux : les deux suivants concordent, lui non
                       (x.p IS NULL AND x.nx IS NOT NULL AND x.nx2 IS NOT NULL AND abs(x.nx - x.nx2) <= 0.1 * greatest(abs(x.nx), 1000)
                        AND abs(x.v - x.nx) > 0.3 * greatest(abs(x.nx), 1000))
                     )"
                )->rowCount();
            }
        }
        \Radar\Core\Log::info('séries nettoyées', ['valeurs' => $n]);
        return $n;
    }

    /**
     * Relevés en double dans la même heure (deux passages à quelques minutes d'écart) : on garde le plus récent,
     * qui contient toutes les catégories.
     */
    public function dedupe(int $days): int
    {
        $n = 0;
        foreach ([['score_hourly', 'player_id'], ['alliance_score_hourly', 'alliance_id']] as [$t, $fk]) {
            $n += Db::run(
                "DELETE FROM {$t} a USING {$t} b
                 WHERE a.{$fk} = b.{$fk} AND a.ts < b.ts AND b.ts - a.ts < interval '15 minutes'
                   AND a.ts > now() - interval '" . (int) $days . " days'"
            )->rowCount();
        }
        return $n;
    }
}
