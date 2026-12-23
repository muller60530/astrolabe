<?php
declare(strict_types=1);

namespace Radar\Service;

use Radar\Core\Db;

/**
 * Où va la place dans la base : tailles par table (données, index, TOAST), lignes estimées, lignes mortes,
 * et pour les tables TimescaleDB la part compressée et le gain de compression.
 */
final class Storage
{
    public static function report(): array
    {
        $tables = Db::all(
            "SELECT c.relname AS name, pg_total_relation_size(c.oid) AS total, pg_relation_size(c.oid) AS data,
                    pg_indexes_size(c.oid) AS idx, coalesce(pg_total_relation_size(c.reltoastrelid), 0) AS toast,
                    greatest(c.reltuples, 0)::bigint AS rows, coalesce(s.n_dead_tup, 0) AS dead, s.last_autovacuum
             FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
             LEFT JOIN pg_stat_user_tables s ON s.relid = c.oid
             WHERE c.relkind IN ('r', 'p', 'm') AND n.nspname = 'public'
             ORDER BY pg_total_relation_size(c.oid) DESC LIMIT 25"
        );
        $hyper = [];
        if (Db::value("SELECT 1 FROM pg_extension WHERE extname = 'timescaledb'")) {
            foreach (['score_hourly', 'alliance_score_hourly', 'score_daily', 'alliance_score_daily'] as $h) {
                if (!Db::value('SELECT 1 FROM timescaledb_information.hypertables WHERE hypertable_name = ?', [$h])) {
                    continue;
                }
                try {
                    $sz = Db::one("SELECT * FROM hypertable_detailed_size(?)", [$h]);
                    $cs = Db::one("SELECT * FROM hypertable_compression_stats(?)", [$h]);
                    $ch = Db::one("SELECT count(*) AS n, count(*) FILTER (WHERE is_compressed) AS c, min(range_start) AS since FROM timescaledb_information.chunks WHERE hypertable_name = ?", [$h]);
                    $pol = Db::value("SELECT config->>'compress_after' FROM timescaledb_information.jobs WHERE hypertable_name = ? AND proc_name = 'policy_compression'", [$h]);
                    $hyper[$h] = ['size' => (int) ($sz['total_bytes'] ?? 0), 'before' => (int) ($cs['before_compression_total_bytes'] ?? 0),
                        'after' => (int) ($cs['after_compression_total_bytes'] ?? 0), 'chunks' => (int) $ch['n'], 'compressed' => (int) $ch['c'], 'since' => $ch['since'], 'policy' => $pol];
                } catch (\Throwable $e) {
                    $hyper[$h] = ['error' => $e->getMessage()];
                }
            }
        }
        return ['db' => (int) Db::value('SELECT pg_database_size(current_database())'), 'tables' => $tables, 'hyper' => $hyper,
            'universes' => (int) Db::value('SELECT count(*) FROM universe WHERE active'), 'players' => (int) Db::value('SELECT count(*) FROM player WHERE deleted_at IS NULL')];
    }

    public static function human(int|float $b): string
    {
        $u = ['o', 'Ko', 'Mo', 'Go'];
        $i = 0;
        while ($b >= 1024 && $i < 3) {
            $b /= 1024;
            $i++;
        }
        return number_format($b, $i ? 1 : 0, ',', ' ') . ' ' . $u[$i];
    }
}
