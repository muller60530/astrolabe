<?php
declare(strict_types=1);

namespace Radar\Collector;

use Radar\Core\Config;
use Radar\Core\Db;
use Radar\Ogame\XmlParser;

/**
 * Fusionne les fichiers de classement reçus avec le dernier état connu,
 * écrit les séries (horaire, journalière) et l'état courant avec les écarts sur 24 h.
 */
final class ScoreWriter
{
    private const CUMULATIVE = ['military_lost', 'military_built', 'military_destroyed'];
    private const COLS = ['total', 'economy', 'research', 'military', 'military_lost', 'military_built', 'military_destroyed', 'honor',
        'lifeform', 'lifeform_economy', 'lifeform_technology', 'lifeform_discoveries'];

    /**
     * @param 'player'|'alliance' $kind
     * @param array<string, array{data:array, ts:?int}> $files colonne → fichier reçu
     * @return array<int, array> événements produits
     */
    public function write(array $u, string $kind, array $files): array
    {
        $uid = (int) $u['id'];
        $entity = $kind;                                   // player | alliance
        $fk = $kind . '_id';
        $current = $kind . '_current';
        $hourly = $kind === 'player' ? 'score_hourly' : 'alliance_score_hourly';
        $daily = $kind === 'player' ? 'score_daily' : 'alliance_score_daily';

        $ts = 0;
        foreach ($files as $f) {
            $ts = max($ts, (int) ($f['ts'] ?? 0));
        }
        if ($ts === 0) {
            $ts = time();
        }
        $tsIso = gmdate('Y-m-d H:i:00+00', $ts);
        // Un seul relevé par heure : les fichiers d'une même heure arrivent parfois en deux passages (à :25 puis :27).
        // Le second complète la ligne du premier au lieu d'en créer une autre.
        $tsIso = \Radar\Core\Cache::remember("snap-{$kind}-{$uid}-" . gmdate('YmdH', $ts), 7200, fn() => $tsIso);

        $ids = [];
        foreach (Db::all("SELECT id, game_id FROM {$entity} WHERE universe_id = ?", [$uid]) as $r) {
            $ids[(int) $r['game_id']] = (int) $r['id'];
        }
        $cur = [];
        foreach (Db::all("SELECT * FROM {$current} WHERE universe_id = ?", [$uid]) as $r) {
            $cur[(int) $r[$fk]] = $r;
        }

        // Nouvel état par entité
        $state = [];
        foreach ($files as $col => $f) {
            if (!in_array($col, self::COLS, true)) {
                continue;
            }
            foreach ($f['data']['rows'] as $gid => $row) {
                $id = $ids[$gid] ?? null;
                if ($id === null) {
                    continue;   // entité pas encore connue (fichier players/alliances en retard)
                }
                if (!isset($state[$id])) {
                    $state[$id] = [];
                    foreach (self::COLS as $c) {
                        $state[$id][$c] = isset($cur[$id]) ? $cur[$id][$c] : null;
                        $state[$id]['r_' . $c] = isset($cur[$id]) ? $cur[$id]['r_' . $c] : null;
                    }
                    $state[$id]['ships'] = $cur[$id]['ships'] ?? null;
                }
                // Points cumulés (construit, détruit, perdu) : ne peuvent pas baisser. Une forte baisse = fichier incohérent.
                if (in_array($col, self::CUMULATIVE, true) && isset($cur[$id]) && $cur[$id][$col] !== null && $row['score'] < 0.9 * (int) $cur[$id][$col]) {
                    continue;
                }
                $state[$id][$col] = $row['score'];
                $state[$id]['r_' . $col] = $row['position'];
                if ($col === 'military' && $row['ships'] !== null) {
                    $state[$id]['ships'] = $row['ships'];
                }
            }
        }
        if (!$state) {
            return [];
        }

        // Référence 24 h plus tôt, pour les écarts
        $ref = [];
        foreach (Db::all(
            "SELECT DISTINCT ON (h.{$fk}) h.* FROM {$hourly} h
             JOIN {$entity} e ON e.id = h.{$fk}
             WHERE e.universe_id = :u AND h.ts <= CAST(:t AS timestamptz) - interval '24 hours' AND h.ts > CAST(:t AS timestamptz) - interval '72 hours'
             ORDER BY h.{$fk}, h.ts DESC",
            ['u' => $uid, 't' => $tsIso]
        ) as $r) {
            $ref[(int) $r[$fk]] = $r;
        }
        // Score inchangé (joueur inactif) : aucune ligne horaire dans la fenêtre, on prend le relevé journalier de la veille.
        $missing = array_values(array_diff(array_keys($state), array_keys($ref)));
        if ($missing) {
            foreach (array_chunk($missing, 1000) as $chunk) {
                foreach (Db::all(
                    "SELECT * FROM {$daily} WHERE day = CAST(CAST(:t AS timestamptz) - interval '24 hours' AS date)
                     AND {$fk} = ANY (CAST(:ids AS bigint[]))",
                    ['t' => $tsIso, 'ids' => '{' . implode(',', $chunk) . '}']
                ) as $r) {
                    $ref[(int) $r[$fk]] = $r;
                }
            }
        }

        // Paliers déjà signalés dans les 14 derniers jours : pas de nouvel événement si le joueur oscille autour d'un seuil.
        $recentMilestones = [];
        if ($kind === 'player') {
            foreach (Db::all(
                "SELECT player_id, min((data->>'top')::int) AS top FROM event
                 WHERE universe_id = ? AND type = 'rank_milestone' AND created_at > now() - interval '14 days' GROUP BY player_id",
                [$uid]
            ) as $r) {
                $recentMilestones[(int) $r['player_id']] = (int) $r['top'];
            }
        }
        // Moins de 24 h de recul (univers ou joueur récent) : on compare à l'état initial, le plus ancien relevé connu.
        $missing = array_values(array_diff(array_keys($state), array_keys($ref)));
        if ($missing) {
            foreach (array_chunk($missing, 1000) as $chunk) {
                foreach (Db::all(
                    "SELECT DISTINCT ON ({$fk}) * FROM {$hourly} WHERE {$fk} = ANY (CAST(:ids AS bigint[]))
                     AND ts > CAST(:t AS timestamptz) - interval '24 hours' AND ts < CAST(:t AS timestamptz)
                     ORDER BY {$fk}, ts ASC",
                    ['t' => $tsIso, 'ids' => '{' . implode(',', $chunk) . '}']
                ) as $r) {
                    $ref[(int) $r[$fk]] = $r;
                }
            }
        }
        $events = [];
        $hourlyRows = [];
        $dailyRows = [];
        $currentRows = [];
        $lossMin = Config::int('FLEET_LOSS_MIN_POINTS', 2000);
        foreach ($state as $id => $s) {
            $old = $cur[$id] ?? null;
            $changed = $old === null;
            if (!$changed) {
                foreach (self::COLS as $c) {
                    if ((string) $old[$c] !== (string) $s[$c]) {
                        $changed = true;
                        break;
                    }
                }
            }
            $vals = [];
            foreach (self::COLS as $c) {
                $vals[] = $s[$c];
            }
            $vals[] = $s['ships'];
            foreach (self::COLS as $c) {
                $vals[] = $s['r_' . $c];
            }
            if ($changed) {
                $hourlyRows[] = array_merge([$id, $tsIso], $vals);
            }
            $dailyRows[] = array_merge([$id, substr($tsIso, 0, 10)], $vals);
            $deltas = [];
            foreach (self::COLS as $c) {
                $deltas[] = isset($ref[$id]) && $ref[$id][$c] !== null && $s[$c] !== null ? (int) $s[$c] - (int) $ref[$id][$c] : null;
            }
            $currentRows[] = array_merge([$id, $uid, $tsIso], $vals, $deltas);

            if ($kind === 'player' && $old !== null) {
                $lost = (int) $s['military_lost'] - (int) $old['military_lost'];
                if ($old['military_lost'] !== null && $s['military_lost'] !== null && $lost >= $lossMin) {
                    $events[] = ['type' => 'fleet_loss', 'refs' => ['player_id' => $id], 'data' => ['points' => $lost, 'military' => $s['military']]];
                }
                foreach ([1, 10, 50, 100] as $n) {
                    $already = isset($recentMilestones[$id]) && $recentMilestones[$id] <= $n;
                    if (!$already && $old['r_total'] !== null && $s['r_total'] !== null && (int) $old['r_total'] > $n && (int) $s['r_total'] <= $n) {
                        $recentMilestones[$id] = $n;
                        $events[] = ['type' => 'rank_milestone', 'refs' => ['player_id' => $id], 'data' => ['top' => $n, 'rank' => (int) $s['r_total']]];
                        break;
                    }
                }
            }
        }

        $valCols = array_merge(self::COLS, ['ships'], array_map(fn($c) => 'r_' . $c, self::COLS));
        $updateAll = implode(', ', array_map(fn($c) => "$c = EXCLUDED.$c", $valCols));
        if ($hourlyRows) {
            Db::bulkInsert($hourly, array_merge([$fk, 'ts'], $valCols), $hourlyRows, "ON CONFLICT ({$fk}, ts) DO UPDATE SET {$updateAll}");
        }
        Db::bulkInsert($daily, array_merge([$fk, 'day'], $valCols), $dailyRows, "ON CONFLICT ({$fk}, day) DO UPDATE SET {$updateAll}");
        $dCols = array_map(fn($c) => 'd_' . $c, self::COLS);
        $updCur = implode(', ', array_map(fn($c) => "$c = EXCLUDED.$c", array_merge(['ts'], $valCols, $dCols)));
        Db::bulkInsert($current, array_merge([$fk, 'universe_id', 'ts'], $valCols, $dCols), $currentRows, "ON CONFLICT ({$fk}) DO UPDATE SET {$updCur}");

        return $events;
    }
}
