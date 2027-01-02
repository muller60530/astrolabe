<?php
declare(strict_types=1);

namespace Radar\Repo;

use Radar\Core\Config;
use Radar\Core\Db;
use Radar\Ogame\Calc;

/**
 * Requêtes de lecture du site public.
 */
final class Stats
{
    public const CATEGORIES = [
        'total' => 'Général',
        'economy' => 'Économie',
        'research' => 'Recherche',
        'military' => 'Militaire',
        'military_built' => 'Militaire construit',
        'military_destroyed' => 'Militaire détruit',
        'military_lost' => 'Militaire perdu',
        'honor' => 'Honneur',
        'lifeform' => 'Formes de vie',
        'lifeform_economy' => 'FdV économie',
        'lifeform_technology' => 'FdV technologie',
        'lifeform_discoveries' => 'FdV découvertes',
    ];

    // ------------------------------------------------------------ Univers
    public static function universes(bool $all = false): array
    {
        return Db::all(
            "SELECT u.*, (SELECT count(*) FROM player p WHERE p.universe_id = u.id AND p.deleted_at IS NULL) AS players,
                    (SELECT max(last_fetch) FROM fetch_state f WHERE f.universe_id = u.id) AS last_fetch
             FROM universe u " . ($all ? '' : 'WHERE u.active OR EXISTS (SELECT 1 FROM player_current c WHERE c.universe_id = u.id)') . "
             ORDER BY u.community, u.number"
        );
    }

    /**
     * Cartes de la page « Univers » : réglages, infos du lobby, répartition des joueurs, top 3 et activité.
     * Calcul groupé pour tous les univers, gardé 5 minutes.
     */
    public static function universeCards(): array
    {
        return \Radar\Core\Cache::remember('universe_cards', 300, function (): array {
            $rows = Db::all(
                "SELECT u.id, u.community, u.number, u.host, u.name, u.speed, u.speed_fleet_war, u.speed_fleet_peaceful, u.galaxies,
                        u.debris_factor, u.active, u.opened_at, u.players_online, u.lobby_players, u.category, u.recommended, u.signup_closed,
                        u.created_at, COALESCE(p.registered, 0) AS players, COALESCE(p.active_n, 0) AS active_n,
                        COALESCE(p.inactive_n, 0) AS inactive_n, COALESCE(p.vacation_n, 0) AS vacation_n,
                        COALESCE(e.n, 0) AS events_24h, f.last_fetch
                 FROM universe u
                 LEFT JOIN (SELECT universe_id, count(*) AS registered,
                                   count(*) FILTER (WHERE status !~ '[iIvb]') AS active_n,
                                   count(*) FILTER (WHERE status ~ '[iI]' AND status !~ 'v') AS inactive_n,
                                   count(*) FILTER (WHERE status ~ 'v') AS vacation_n
                            FROM player WHERE deleted_at IS NULL GROUP BY universe_id) p ON p.universe_id = u.id
                 LEFT JOIN (SELECT universe_id, count(*) AS n FROM event WHERE created_at > now() - interval '24 hours' GROUP BY universe_id) e ON e.universe_id = u.id
                 LEFT JOIN (SELECT universe_id, max(last_fetch) AS last_fetch FROM fetch_state GROUP BY universe_id) f ON f.universe_id = u.id
                 WHERE u.active OR p.registered > 0
                 ORDER BY u.community, u.number"
            );
            $top = [];
            foreach (Db::all(
                "SELECT c.universe_id, c.r_total, c.total, p.name, a.tag
                 FROM player_current c JOIN player p ON p.id = c.player_id LEFT JOIN alliance a ON a.id = p.alliance_id
                 WHERE c.r_total BETWEEN 1 AND 3 AND p.deleted_at IS NULL ORDER BY c.universe_id, c.r_total"
            ) as $r) {
                $top[(int) $r['universe_id']][] = $r;
            }
            foreach ($rows as &$r) {
                $r['top'] = $top[(int) $r['id']] ?? [];
            }
            return $rows;
        });
    }

    public static function universe(int $id): ?array
    {
        return Db::one('SELECT * FROM universe WHERE id = ?', [$id]);
    }

    public static function universeStats(int $uid): array
    {
        return Db::one(
            "SELECT count(*) FILTER (WHERE deleted_at IS NULL) AS registered,
                    count(*) FILTER (WHERE deleted_at IS NULL AND status !~ '[iIvb]') AS active,
                    count(*) FILTER (WHERE deleted_at IS NULL AND status ~ '[iI]') AS inactive,
                    count(*) FILTER (WHERE deleted_at IS NULL AND status ~ 'v') AS vacation,
                    count(*) FILTER (WHERE deleted_at IS NULL AND status ~ 'b') AS banned,
                    (SELECT count(*) FROM alliance a WHERE a.universe_id = :u AND a.deleted_at IS NULL) AS alliances,
                    (SELECT max(ts) FROM player_current c WHERE c.universe_id = :u) AS last_scores,
                    (SELECT min(first_seen) FROM player x WHERE x.universe_id = :u) AS first_import
             FROM player WHERE universe_id = :u",
            ['u' => $uid]
        ) ?? [];
    }

    // ------------------------------------------------------------ Recherche
    public static function search(int $uid, string $q, int $limit = 20): array
    {
        $q = trim($q);
        if ($q === '') {
            return ['players' => [], 'alliances' => [], 'planets' => []];
        }
        $coords = Calc::coords($q);
        $planets = [];
        if ($coords) {
            $planets = Db::all(
                'SELECT pl.*, p.name AS player_name, p.id AS pid FROM planet pl LEFT JOIN player p ON p.id = pl.player_id
                 WHERE pl.universe_id = ? AND pl.galaxy = ? AND pl.system = ? AND pl.position = ? AND pl.deleted_at IS NULL',
                [$uid, $coords[0], $coords[1], $coords[2]]
            );
        }
        $like = '%' . strtr(mb_strtolower($q), ['%' => '\%', '_' => '\_']) . '%';
        $players = Db::all(
            "SELECT p.id, p.name, p.status, a.tag, c.total, c.r_total,
                    (SELECT h.old_name FROM name_history h WHERE h.player_id = p.id AND lower(h.old_name) LIKE :l ORDER BY changed_at DESC LIMIT 1) AS old_match
             FROM player p LEFT JOIN alliance a ON a.id = p.alliance_id LEFT JOIN player_current c ON c.player_id = p.id
             WHERE p.universe_id = :u AND p.deleted_at IS NULL
               AND (lower(p.name) LIKE :l OR EXISTS (SELECT 1 FROM name_history h WHERE h.player_id = p.id AND lower(h.old_name) LIKE :l))
             ORDER BY (lower(p.name) = :exact) DESC, c.r_total NULLS LAST LIMIT :lim",
            ['u' => $uid, 'l' => $like, 'exact' => mb_strtolower($q), 'lim' => $limit]
        );
        $alliances = Db::all(
            "SELECT a.id, a.name, a.tag, a.member_count, c.total, c.r_total FROM alliance a LEFT JOIN alliance_current c ON c.alliance_id = a.id
             WHERE a.universe_id = :u AND a.deleted_at IS NULL AND (lower(a.name) LIKE :l OR lower(a.tag) LIKE :l)
             ORDER BY (lower(a.tag) = :exact) DESC, c.r_total NULLS LAST LIMIT :lim",
            ['u' => $uid, 'l' => $like, 'exact' => mb_strtolower($q), 'lim' => $limit]
        );
        return ['players' => $players, 'alliances' => $alliances, 'planets' => $planets];
    }

    // ------------------------------------------------------------ Classements
    public static function ranking(int $uid, string $kind, string $cat, int $page, int $per = 100, string $status = '', string $q = '', string $ally = ''): array
    {
        $cat = isset(self::CATEGORIES[$cat]) ? $cat : 'total';
        $offset = max(0, $page - 1) * $per;
        $params = ['u' => $uid];
        if ($kind === 'alliance') {
            $where = "c.universe_id = :u AND a.deleted_at IS NULL AND c.r_{$cat} IS NOT NULL";
            if ($q !== '') {
                $where .= ' AND (lower(a.tag) LIKE :q OR lower(a.name) LIKE :q)';
                $params['q'] = '%' . mb_strtolower($q) . '%';
            }
            $rows = Db::all(
                "SELECT a.id, a.name, a.tag, a.member_count, a.open, c.{$cat} AS score, c.r_{$cat} AS rank, c.d_{$cat} AS delta,
                        r.r AS rank_ref, w.v AS week_ref
                 FROM alliance_current c JOIN alliance a ON a.id = c.alliance_id
                 LEFT JOIN LATERAL (SELECT h.r_{$cat} AS r FROM alliance_score_hourly h WHERE h.alliance_id = c.alliance_id AND h.ts <= now() - interval '24 hours' ORDER BY h.ts DESC LIMIT 1) r ON TRUE
                 LEFT JOIN LATERAL (SELECT d.{$cat} AS v FROM alliance_score_daily d WHERE d.alliance_id = c.alliance_id
                                ORDER BY (d.day <= current_date - 7) DESC, CASE WHEN d.day <= current_date - 7 THEN current_date - d.day ELSE d.day - current_date END LIMIT 1) w ON TRUE
                 WHERE {$where} ORDER BY c.r_{$cat} LIMIT :lim OFFSET :off",
                $params + ['lim' => $per, 'off' => $offset]
            );
            $count = (int) Db::value("SELECT count(*) FROM alliance_current c JOIN alliance a ON a.id = c.alliance_id WHERE {$where}", $params);
            return ['rows' => $rows, 'count' => $count, 'cat' => $cat];
        }
        $filter = match ($status) {
            'actifs' => "AND p.status !~ '[iIvb]'",
            'inactifs' => "AND p.status ~ '[iI]' AND p.status !~ '[vb]'",
            'vacances' => "AND p.status ~ 'v'",
            default => '',
        };
        if ($q !== '') {
            $filter .= ' AND lower(p.name) LIKE :q';
            $params['q'] = '%' . mb_strtolower($q) . '%';
        }
        if ($ally !== '') {
            $filter .= ' AND lower(a.tag) = :ally';
            $params['ally'] = mb_strtolower($ally);
        }
        $rows = Db::all(
            "SELECT p.id, p.name, p.status, a.id AS alliance_id, a.tag, c.{$cat} AS score, c.r_{$cat} AS rank, c.d_{$cat} AS delta,
                    r.r AS rank_ref, w.v AS week_ref, act.days AS eco_days,
                    (SELECT count(*) FROM planet pl WHERE pl.player_id = p.id AND pl.deleted_at IS NULL) AS planets
             FROM player_current c JOIN player p ON p.id = c.player_id LEFT JOIN alliance a ON a.id = p.alliance_id
             LEFT JOIN LATERAL (SELECT h.r_{$cat} AS r FROM score_hourly h WHERE h.player_id = c.player_id AND h.ts <= now() - interval '24 hours' ORDER BY h.ts DESC LIMIT 1) r ON TRUE
             LEFT JOIN LATERAL (SELECT d.{$cat} AS v FROM score_daily d WHERE d.player_id = c.player_id
                                ORDER BY (d.day <= current_date - 7) DESC, CASE WHEN d.day <= current_date - 7 THEN current_date - d.day ELSE d.day - current_date END LIMIT 1) w ON TRUE
             LEFT JOIN LATERAL (SELECT array_agg(coalesce(d.economy, 0) + coalesce(d.research, 0) ORDER BY d.day) AS days
                                FROM score_daily d WHERE d.player_id = c.player_id AND d.day >= current_date - 7) act ON TRUE
             WHERE c.universe_id = :u AND p.deleted_at IS NULL AND c.r_{$cat} IS NOT NULL {$filter}
             ORDER BY c.r_{$cat} LIMIT :lim OFFSET :off",
            $params + ['lim' => $per, 'off' => $offset]
        );
        foreach ($rows as &$r) {
            // Jours de progression (économie + recherche) sur la semaine, à partir du tableau PostgreSQL {a,b,c}.
            $v = $r['eco_days'] ? array_map('intval', explode(',', trim((string) $r['eco_days'], '{}'))) : [];
            $r['active_days'] = [];
            for ($i = 1; $i < count($v); $i++) {
                $r['active_days'][] = $v[$i] > $v[$i - 1];
            }
        }
        unset($r);
        $count = (int) Db::value("SELECT count(*) FROM player_current c JOIN player p ON p.id = c.player_id LEFT JOIN alliance a ON a.id = p.alliance_id
                                  WHERE c.universe_id = :u AND p.deleted_at IS NULL AND c.r_{$cat} IS NOT NULL {$filter}", $params);
        return ['rows' => $rows, 'count' => $count, 'cat' => $cat];
    }

    /** Meilleures et pires progressions sur 24 h. */
    public static function topFlop(int $uid, string $cat = 'total', int $n = 10, string $kind = 'player'): array
    {
        $cat = isset(self::CATEGORIES[$cat]) ? $cat : 'total';
        $table = $kind === 'alliance' ? 'alliance_current c JOIN alliance e ON e.id = c.alliance_id' : 'player_current c JOIN player e ON e.id = c.player_id';
        $name = $kind === 'alliance' ? "e.tag AS name" : 'e.name';
        $q = "SELECT e.id, {$name}, c.d_{$cat} AS delta, c.{$cat} AS score FROM {$table}
              WHERE c.universe_id = ? AND e.deleted_at IS NULL AND c.d_{$cat} %s 0 ORDER BY c.d_{$cat} %s LIMIT ?";
        return [
            'top' => Db::all(sprintf($q, '>', 'DESC'), [$uid, $n]),
            'flop' => Db::all(sprintf($q, '<', 'ASC'), [$uid, $n]),
        ];
    }

    public const PERIODS = ['24h' => '24 h', '7j' => '7 jours', '30j' => '30 jours'];

    /**
     * Plus fortes progressions et baisses sur une période, avec la variation de rang et le pourcentage.
     * Référence : la dernière valeur connue avant le début de la période, sinon la première valeur connue
     * (univers suivi depuis moins longtemps que la période).
     * @return array{top: array, flop: array, since: ?string}
     */
    /**
     * Top et flop des membres d'une alliance sur 24 h (points totaux, économie, recherche, militaire) :
     * [catégorie => [{id, name, score, delta, pct}]] triés du plus fort gain à la plus forte baisse.
     */
    public static function allianceMovers(int $allianceId): array
    {
        return \Radar\Core\Cache::remember('al_movers_' . $allianceId, 600, function () use ($allianceId): array {
            $out = [];
            foreach (['total', 'economy', 'research', 'military'] as $cat) {
                if (!isset(self::CATEGORIES[$cat])) {
                    continue;
                }
                $out[$cat] = Db::all("SELECT e.id, e.name, c.{$cat} AS score, c.{$cat} - b.v AS delta,
                        CASE WHEN b.v > 0 THEN round(100.0 * (c.{$cat} - b.v) / b.v, 1) END AS pct
                    FROM player_current c JOIN player e ON e.id = c.player_id
                    JOIN LATERAL (SELECT h.{$cat} AS v FROM score_hourly h WHERE h.player_id = c.player_id AND h.ts <= now() - interval '24 hours' ORDER BY h.ts DESC LIMIT 1) b ON TRUE
                    WHERE e.alliance_id = ? AND e.deleted_at IS NULL AND c.{$cat} IS NOT NULL AND c.{$cat} <> b.v
                    ORDER BY c.{$cat} - b.v DESC", [$allianceId]);
            }
            return $out;
        });
    }

    public static function movers(int $uid, string $kind, string $cat, string $period, int $n = 10): array
    {
        $cat = isset(self::CATEGORIES[$cat]) ? $cat : 'total';
        $period = isset(self::PERIODS[$period]) ? $period : '24h';
        $kind = $kind === 'alliance' ? 'alliance' : 'player';
        $n = max(5, min(50, $n));
        return \Radar\Core\Cache::remember("movers_{$uid}_{$kind}_{$cat}_{$period}_{$n}", 600, function () use ($uid, $kind, $cat, $period, $n): array {
            $fk = $kind === 'alliance' ? 'alliance_id' : 'player_id';
            $cur = $kind === 'alliance' ? 'alliance_current' : 'player_current';
            $ent = $kind === 'alliance' ? 'alliance' : 'player';
            if ($period === '24h') {
                $hist = $kind === 'alliance' ? 'alliance_score_hourly' : 'score_hourly';
                $tcol = 'ts';
                $start = "now() - interval '24 hours'";
            } else {
                $hist = $kind === 'alliance' ? 'alliance_score_daily' : 'score_daily';
                $tcol = 'day';
                $start = "current_date - " . ($period === '7j' ? 7 : 30);
            }
            $name = $kind === 'alliance' ? "e.tag AS tag, e.name AS name" : "e.name AS name, a.tag AS tag";
            $join = $kind === 'alliance' ? '' : 'LEFT JOIN alliance a ON a.id = e.alliance_id';
            $sql = "WITH m AS (
                      SELECT e.id, {$name}, c.{$cat} AS score, c.r_{$cat} AS rank,
                             COALESCE(b.v, f.v) AS ref, COALESCE(b.r, f.r) AS ref_rank, COALESCE(b.t, f.t)::text AS ref_at
                      FROM {$cur} c JOIN {$ent} e ON e.id = c.{$fk} {$join}
                      LEFT JOIN LATERAL (SELECT h.{$cat} AS v, h.r_{$cat} AS r, h.{$tcol} AS t FROM {$hist} h
                                         WHERE h.{$fk} = c.{$fk} AND h.{$tcol} <= {$start} ORDER BY h.{$tcol} DESC LIMIT 1) b ON TRUE
                      LEFT JOIN LATERAL (SELECT h.{$cat} AS v, h.r_{$cat} AS r, h.{$tcol} AS t FROM {$hist} h
                                         WHERE h.{$fk} = c.{$fk} ORDER BY h.{$tcol} ASC LIMIT 1) f ON b.v IS NULL
                      WHERE c.universe_id = :u AND e.deleted_at IS NULL AND c.{$cat} IS NOT NULL
                    )
                    SELECT *, score - ref AS delta, ref_rank - rank AS rank_delta,
                           CASE WHEN ref > 0 THEN round(100.0 * (score - ref) / ref, 1) END AS pct
                    FROM m WHERE ref IS NOT NULL AND score <> ref";
            $top = Db::all($sql . " AND score > ref ORDER BY score - ref DESC, score DESC LIMIT :n", ['u' => $uid, 'n' => $n]);
            $flop = Db::all($sql . " AND score < ref ORDER BY score - ref ASC, score DESC LIMIT :n", ['u' => $uid, 'n' => $n]);
            $since = null;
            foreach (array_merge($top, $flop) as $r) {
                $since = $since === null || $r['ref_at'] < $since ? $r['ref_at'] : $since;
            }
            return ['top' => $top, 'flop' => $flop, 'since' => $since];
        });
    }

    /**
     * Séries de points de plusieurs joueurs ou alliances sur une période, pour les graphiques multi-courbes.
     * @param int[] $ids
     * @return array<int, array<int, array{0:string,1:int}>> id => [[date, valeur], …]
     */
    public static function multiSeries(string $kind, array $ids, string $cat, string $period): array
    {
        $ids = array_values(array_filter(array_map('intval', $ids)));
        if (!$ids) {
            return [];
        }
        $cat = isset(self::CATEGORIES[$cat]) ? $cat : 'total';
        $fk = $kind === 'alliance' ? 'alliance_id' : 'player_id';
        $in = '{' . implode(',', $ids) . '}';
        if ($period === '24h') {
            $hist = $kind === 'alliance' ? 'alliance_score_hourly' : 'score_hourly';
            // Le dernier relevé avant la période sert de point de départ (les lignes ne sont écrites qu'en cas de changement).
            $rows = Db::all("SELECT {$fk} AS id, ts::text AS t, {$cat} AS v FROM {$hist}
                             WHERE {$fk} = ANY (CAST(? AS bigint[])) AND ts >= now() - interval '25 hours' AND {$cat} IS NOT NULL
                             ORDER BY {$fk}, ts", [$in]);
        } else {
            $hist = $kind === 'alliance' ? 'alliance_score_daily' : 'score_daily';
            $from = match ($period) { '7j' => 'current_date - 7', '30j' => 'current_date - 30', default => "DATE '2000-01-01'" };
            $rows = Db::all("SELECT {$fk} AS id, day::text AS t, {$cat} AS v FROM {$hist}
                             WHERE {$fk} = ANY (CAST(? AS bigint[])) AND day >= {$from} AND {$cat} IS NOT NULL
                             ORDER BY {$fk}, day", [$in]);
        }
        $out = [];
        foreach ($rows as $r) {
            $out[(int) $r['id']][] = [$r['t'], (int) $r['v']];
        }
        return $out;
    }

    /**
     * Événements par jour (heure de Paris) sur $days jours, regroupés par famille.
     * @param array<string, string[]> $groups famille => types
     * @return array{labels: string[], series: array<string, int[]>}
     */
    public static function eventsPerDay(int $uid, int $days, array $groups): array
    {
        $rows = Db::all("SELECT (created_at AT TIME ZONE 'Europe/Paris')::date::text AS d, type, count(*) AS n FROM event
                         WHERE universe_id = ? AND created_at > now() - make_interval(days => ?) GROUP BY 1, 2", [$uid, $days]);
        // Univers suivi depuis peu : on ne montre pas des semaines vides, au moins 7 jours.
        $first = Db::value("SELECT min(created_at) FROM event WHERE universe_id = ?", [$uid]);
        if ($first) {
            $since = (int) ceil((time() - strtotime($first . ' UTC')) / 86400) + 1;
            $days = max(7, min($days, $since));
        }
        $labels = [];
        for ($i = $days - 1; $i >= 0; $i--) {
            $labels[] = (new \DateTimeImmutable('now', new \DateTimeZone('Europe/Paris')))->modify("-{$i} days")->format('Y-m-d');
        }
        $idx = array_flip($labels);
        $series = array_map(fn () => array_fill(0, count($labels), 0), $groups);
        foreach ($rows as $r) {
            foreach ($groups as $g => $types) {
                if (in_array($r['type'], $types, true) && isset($idx[$r['d']])) {
                    $series[$g][$idx[$r['d']]] += (int) $r['n'];
                }
            }
        }
        return ['labels' => $labels, 'series' => $series];
    }

    /**
     * Combats probables, déduits des classements publics : à une même heure, un joueur gagne des points
     * « militaire détruit » et un autre perd à peu près autant de points « militaire perdu ».
     * Ce n'est qu'une estimation (attaques groupées, expéditions et missiles brouillent le signal).
     * @return array<int, array{at:string, attacker:?array, defender:array, value:int, attacker_loss:int, confidence:string}>
     */
    public static function battles(int $uid, int $hours = 24, int $min = 20): array
    {
        return \Radar\Core\Cache::remember("battles_{$uid}_{$hours}_{$min}", 600, function () use ($uid, $hours, $min): array {
            $rows = Db::all(
                "WITH d AS (
                   SELECT h.player_id, h.ts,
                          h.military_lost - lag(h.military_lost) OVER w AS dl,
                          h.military_destroyed - lag(h.military_destroyed) OVER w AS dd
                   FROM score_hourly h JOIN player p ON p.id = h.player_id
                   WHERE p.universe_id = :u AND h.ts > now() - make_interval(hours => :h + 48)
                   WINDOW w AS (PARTITION BY h.player_id ORDER BY h.ts)
                 )
                 SELECT d.player_id AS id, date_trunc('hour', d.ts)::text AS at, COALESCE(d.dl, 0) AS dl, COALESCE(d.dd, 0) AS dd,
                        p.name, a.tag
                 FROM d JOIN player p ON p.id = d.player_id LEFT JOIN alliance a ON a.id = p.alliance_id
                 WHERE d.ts > now() - make_interval(hours => :h) AND (d.dl >= :m OR d.dd >= :m)
                 ORDER BY d.ts DESC",
                ['u' => $uid, 'h' => $hours, 'm' => $min]
            );
            $byHour = [];
            foreach ($rows as $r) {
                $byHour[$r['at']][] = $r;
            }
            $out = [];
            foreach ($byHour as $at => $list) {
                $losers = array_values(array_filter($list, fn ($r) => (int) $r['dl'] >= $min));
                $winners = array_values(array_filter($list, fn ($r) => (int) $r['dd'] >= $min));
                usort($losers, fn ($a, $b) => (int) $b['dl'] <=> (int) $a['dl']);
                $used = [];
                foreach ($losers as $l) {
                    $best = null;
                    foreach ($winners as $i => $w) {
                        if (isset($used[$i]) || $w['id'] === $l['id']) {
                            continue;
                        }
                        $ratio = (int) $w['dd'] / max(1, (int) $l['dl']);
                        if ($ratio >= 0.6 && $ratio <= 1.6 && ($best === null || abs(1 - $ratio) < abs(1 - $best[1]))) {
                            $best = [$i, $ratio];
                        }
                    }
                    if ($best === null && (int) $l['dl'] < $min * 5) {
                        continue; // petite perte isolée : sans doute une expédition ou des sondes.
                    }
                    $w = $best !== null ? $winners[$best[0]] : null;
                    if ($best !== null) {
                        $used[$best[0]] = true;
                    }
                    $out[] = [
                        'at' => $at,
                        'attacker' => $w ? ['id' => (int) $w['id'], 'name' => $w['name'], 'tag' => $w['tag']] : null,
                        'defender' => ['id' => (int) $l['id'], 'name' => $l['name'], 'tag' => $l['tag']],
                        'value' => (int) $l['dl'],
                        'attacker_loss' => $w ? max(0, (int) $w['dl']) : 0,
                        'confidence' => $best === null ? 'low' : (abs(1 - $best[1]) < 0.15 ? 'high' : 'medium'),
                    ];
                }
            }
            usort($out, fn ($a, $b) => [$b['at'], $b['value']] <=> [$a['at'], $a['value']]);
            return $out;
        });
    }

    /**
     * Fusées : plus forte progression en pourcentage sur 7 jours, parmi les joueurs dont le score
     * de départ dépasse la médiane de l'univers (pour écarter les comptes qui démarrent de zéro).
     */
    public static function risingStars(int $uid, int $n = 5): array
    {
        return \Radar\Core\Cache::remember("rising_{$uid}_{$n}", 900, fn () => Db::all(
            "WITH base AS (
               SELECT c.player_id, c.total, COALESCE(b.total, f.total) AS ref
               FROM player_current c
               LEFT JOIN LATERAL (SELECT total FROM score_daily d WHERE d.player_id = c.player_id AND d.day <= current_date - 7 ORDER BY d.day DESC LIMIT 1) b ON TRUE
               LEFT JOIN LATERAL (SELECT total FROM score_daily d WHERE d.player_id = c.player_id ORDER BY d.day ASC LIMIT 1) f ON b.total IS NULL
               WHERE c.universe_id = :u AND c.total IS NOT NULL
             ), med AS (SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY ref) AS m FROM base WHERE ref > 0)
             SELECT p.id, p.name, a.tag, b.total AS score, b.total - b.ref AS delta, round(100.0 * (b.total - b.ref) / b.ref, 1) AS pct
             FROM base b CROSS JOIN med JOIN player p ON p.id = b.player_id LEFT JOIN alliance a ON a.id = p.alliance_id
             WHERE b.ref > 0 AND b.ref >= med.m AND b.total > b.ref AND p.deleted_at IS NULL
             ORDER BY (b.total - b.ref)::float / b.ref DESC LIMIT :n",
            ['u' => $uid, 'n' => $n]
        ));
    }

    /**
     * Carte des territoires : pour chaque galaxie et chaque tranche de $width systèmes,
     * nombre de planètes par alliance (les « sans alliance » ont l'id 0).
     * @return array{cells: array<int, array<int, array<int,int>>>, alliances: array<int, array>}
     */
    public static function territories(int $uid, int $width = 5): array
    {
        return \Radar\Core\Cache::remember("territories_{$uid}_{$width}", 1800, function () use ($uid, $width): array {
            $rows = Db::all(
                "SELECT pl.galaxy AS g, (pl.system - 1) / :w AS b, COALESCE(p.alliance_id, 0) AS a, count(*) AS n
                 FROM planet pl JOIN player p ON p.id = pl.player_id
                 WHERE pl.universe_id = :u AND pl.deleted_at IS NULL AND p.deleted_at IS NULL
                 GROUP BY 1, 2, 3",
                ['u' => $uid, 'w' => $width]
            );
            $cells = [];
            $byAlly = [];
            foreach ($rows as $r) {
                $cells[(int) $r['g']][(int) $r['b']][(int) $r['a']] = (int) $r['n'];
                $byAlly[(int) $r['a']] = ($byAlly[(int) $r['a']] ?? 0) + (int) $r['n'];
            }
            unset($byAlly[0]);
            arsort($byAlly);
            $ids = array_slice(array_keys($byAlly), 0, 12);
            $alliances = [];
            if ($ids) {
                foreach (Db::all('SELECT a.id, a.tag, a.name, c.r_total FROM alliance a LEFT JOIN alliance_current c ON c.alliance_id = a.id
                                  WHERE a.id = ANY (CAST(? AS bigint[]))', ['{' . implode(',', $ids) . '}']) as $a) {
                    $alliances[(int) $a['id']] = $a + ['planets' => $byAlly[(int) $a['id']]];
                }
                uasort($alliances, fn ($x, $y) => $y['planets'] <=> $x['planets']);
            }
            return ['cells' => $cells, 'alliances' => $alliances];
        });
    }

    /**
     * Pronostics de dépassement : pour chaque joueur du top $top, si celui qui le suit progresse plus vite
     * (rythme moyen sur 7 jours), date estimée à laquelle il le dépassera, dans les $days jours.
     */
    public static function overtakes(int $uid, string $kind = 'player', int $top = 100, int $days = 30): array
    {
        return \Radar\Core\Cache::remember("overtakes_{$uid}_{$kind}_{$top}_{$days}", 1800, function () use ($uid, $kind, $top, $days): array {
            $cur = $kind === 'alliance' ? 'alliance_current' : 'player_current';
            $hist = $kind === 'alliance' ? 'alliance_score_daily' : 'score_daily';
            $fk = $kind === 'alliance' ? 'alliance_id' : 'player_id';
            $ent = $kind === 'alliance' ? 'alliance' : 'player';
            $name = $kind === 'alliance' ? "'[' || e.tag || ']'" : 'e.name';
            $rows = Db::all(
                "SELECT e.id, {$name} AS name, c.total, c.r_total AS rank, r.total AS ref, r.day::text AS ref_day
                 FROM {$cur} c JOIN {$ent} e ON e.id = c.{$fk}
                 LEFT JOIN LATERAL (SELECT total, day FROM {$hist} h WHERE h.{$fk} = c.{$fk} AND h.day >= current_date - 7 ORDER BY h.day ASC LIMIT 1) r ON TRUE
                 WHERE c.universe_id = :u AND c.r_total BETWEEN 1 AND :t AND e.deleted_at IS NULL
                 ORDER BY c.r_total",
                ['u' => $uid, 't' => $top + 1]
            );
            foreach ($rows as &$r) {
                $span = $r['ref_day'] ? max(1, (int) round((time() - strtotime($r['ref_day'] . ' 12:00 UTC')) / 86400)) : 0;
                $r['rate'] = $span > 0 && $r['ref'] !== null ? ((int) $r['total'] - (int) $r['ref']) / $span : null;
            }
            unset($r);
            $out = [];
            for ($i = 1; $i < count($rows); $i++) {
                $a = $rows[$i - 1];
                $b = $rows[$i];
                if ($a['rate'] === null || $b['rate'] === null || $b['rate'] <= $a['rate']) {
                    continue;
                }
                $gap = (int) $a['total'] - (int) $b['total'];
                // Écart insignifiant (moins de 0,5 % du score) : simple bruit, pas un vrai dépassement.
                if ($gap <= max(5, 0.005 * (int) $a['total']) || $b['rate'] <= 0) {
                    continue;
                }
                $eta = $gap / ($b['rate'] - $a['rate']);
                if ($eta <= $days) {
                    $out[] = ['chaser' => $b, 'target' => $a, 'gap' => $gap, 'days' => $eta,
                        'date' => gmdate('Y-m-d H:i:s', time() + (int) round($eta * 86400))];
                }
            }
            usort($out, fn ($x, $y) => $x['days'] <=> $y['days']);
            return $out;
        });
    }

    /** Les plus consultés : fiches joueur les plus visitées sur $days jours. */
    public static function mostViewed(int $uid, int $days = 7, int $n = 8): array
    {
        return \Radar\Core\Cache::remember("viewed_{$uid}_{$days}_{$n}", 300, fn () => Db::all(
            "SELECT p.id, p.name, a.tag, c.r_total AS rank, sum(v.n) AS views
             FROM player_view v JOIN player p ON p.id = v.player_id LEFT JOIN alliance a ON a.id = p.alliance_id
             LEFT JOIN player_current c ON c.player_id = p.id
             WHERE v.universe_id = ? AND v.day > current_date - CAST(? AS int) GROUP BY p.id, p.name, a.tag, c.r_total ORDER BY views DESC LIMIT ?",
            [$uid, $days, $n]
        ));
    }

    /** Nombre d'événements par type depuis $hours heures. */
    public static function eventCounts(int $uid, int $hours): array
    {
        $out = [];
        foreach (Db::all('SELECT type, count(*) AS n FROM event WHERE universe_id = ? AND created_at > now() - make_interval(hours => ?) GROUP BY type', [$uid, $hours]) as $r) {
            $out[$r['type']] = (int) $r['n'];
        }
        return $out;
    }

    // ------------------------------------------------------------ Joueur
    public static function player(int $uid, int $id): ?array
    {
        return Db::one(
            'SELECT c.*, p.*, a.tag AS alliance_tag, a.name AS alliance_name
             FROM player p LEFT JOIN alliance a ON a.id = p.alliance_id LEFT JOIN player_current c ON c.player_id = p.id
             WHERE p.universe_id = ? AND p.id = ?',
            [$uid, $id]
        );
    }

    /**
     * Relevés de référence d'un joueur ou d'une alliance pour comparer : début de journée (heure de Paris),
     * il y a 24 h, 7 jours, 30 jours. Sinon le plus ancien relevé connu (suivi plus récent que la période).
     * @return array<string, ?array> période => ligne (scores et rangs) + 'at'
     */
    public static function refs(string $kind, int $id): array
    {
        $fk = $kind === 'alliance' ? 'alliance_id' : 'player_id';
        $hourly = $kind === 'alliance' ? 'alliance_score_hourly' : 'score_hourly';
        $daily = $kind === 'alliance' ? 'alliance_score_daily' : 'score_daily';
        $first = fn (string $t, string $c) => Db::one("SELECT *, {$c}::text AS at FROM {$t} WHERE {$fk} = ? ORDER BY {$c} ASC LIMIT 1", [$id]);
        $before = fn (string $t, string $c, string $limit) => Db::one("SELECT *, {$c}::text AS at FROM {$t} WHERE {$fk} = ? AND {$c} <= {$limit} ORDER BY {$c} DESC LIMIT 1", [$id]);
        return [
            'jour' => $before($hourly, 'ts', "(date_trunc('day', now() AT TIME ZONE 'Europe/Paris') AT TIME ZONE 'Europe/Paris')") ?? $first($hourly, 'ts'),
            '24h' => $before($hourly, 'ts', "now() - interval '24 hours'") ?? $first($hourly, 'ts'),
            '7j' => $before($daily, 'day', 'current_date - 7') ?? $first($daily, 'day'),
            '30j' => $before($daily, 'day', 'current_date - 30') ?? $first($daily, 'day'),
        ];
    }

    /** Jours actifs sur les 7 derniers jours : économie ou recherche en hausse au moins une fois dans la journée. */
    public static function activeDays(int $playerId, int $days = 7): array
    {
        $rows = Db::all(
            "SELECT (ts AT TIME ZONE 'Europe/Paris')::date::text AS d,
                    bool_or(economy > pe OR research > pr OR lifeform > pl) AS up
             FROM (SELECT ts, economy, research, lifeform,
                          lag(economy) OVER w AS pe, lag(research) OVER w AS pr, lag(lifeform) OVER w AS pl
                   FROM score_hourly WHERE player_id = ? AND ts > now() - make_interval(days => ? + 1)
                   WINDOW w AS (ORDER BY ts)) x
             GROUP BY 1",
            [$playerId, $days]
        );
        $map = array_column($rows, 'up', 'd');
        $out = [];
        for ($i = $days - 1; $i >= 0; $i--) {
            $d = (new \DateTimeImmutable('now', new \DateTimeZone('Europe/Paris')))->modify("-{$i} days")->format('Y-m-d');
            $out[$d] = array_key_exists($d, $map) ? ($map[$d] ? 'up' : 'flat') : 'none';
        }
        return $out;
    }

    /** Rang sur l'ensemble des univers suivis, en points. */
    public static function worldRank(int $total): array
    {
        return \Radar\Core\Cache::remember('world_' . $total, 900, fn () => [
            'rank' => (int) Db::value('SELECT count(*) + 1 FROM player_current WHERE total > ?', [$total]),
            'of' => (int) Db::value('SELECT count(*) FROM player_current WHERE total IS NOT NULL'),
        ]);
    }

    /** Relevés jour par jour (30 derniers) et heure par heure (24 dernières heures). */
    public static function history(string $kind, int $id): array
    {
        $fk = $kind === 'alliance' ? 'alliance_id' : 'player_id';
        $hourly = $kind === 'alliance' ? 'alliance_score_hourly' : 'score_hourly';
        $daily = $kind === 'alliance' ? 'alliance_score_daily' : 'score_daily';
        return [
            'daily' => Db::all("SELECT day::text AS at, * FROM {$daily} WHERE {$fk} = ? ORDER BY day DESC LIMIT 31", [$id]),
            'hourly' => Db::all("SELECT ts::text AS at, * FROM {$hourly} WHERE {$fk} = ? AND ts > now() - interval '25 hours' ORDER BY ts DESC", [$id]),
        ];
    }

    /**
     * Progression heure par heure avec la répartition des points gagnés : économie (bâtiments), recherche,
     * flotte ou défense (estimation : points militaires construits, attribués à la flotte si le nombre de vaisseaux monte,
     * sinon à la défense), formes de vie, et le reste. Un relevé n'existe que si le score a changé.
     * @return array<int, array> du plus récent au plus ancien
     */
    public static function hourlyBreakdown(string $kind, int $id, int $hours = 168): array
    {
        $fk = $kind === 'alliance' ? 'alliance_id' : 'player_id';
        $hourly = $kind === 'alliance' ? 'alliance_score_hourly' : 'score_hourly';
        $rows = Db::all(
            "SELECT ts::text AS at, total, economy, research, military, military_built, military_destroyed, military_lost, lifeform, ships, r_total
             FROM {$hourly} WHERE {$fk} = ? AND ts > now() - make_interval(hours => ? + 24) ORDER BY ts",
            [$id, $hours]
        );
        $d = fn ($r, $p, $c) => $r[$c] !== null && $p[$c] !== null ? (int) $r[$c] - (int) $p[$c] : 0;
        $out = [];
        $limit = time() - $hours * 3600;
        for ($i = 1; $i < count($rows); $i++) {
            $r = $rows[$i];
            $p = $rows[$i - 1];
            if (strtotime($r['at']) < $limit) {
                continue;
            }
            $built = max(0, $d($r, $p, 'military_built'));
            $ships = $d($r, $p, 'ships');
            $x = [
                'at' => $r['at'], 'gap' => (int) round((strtotime($r['at']) - strtotime($p['at'])) / 3600),
                'total' => $d($r, $p, 'total'), 'rank' => (int) $r['r_total'], 'rank_d' => $p['r_total'] && $r['r_total'] ? (int) $p['r_total'] - (int) $r['r_total'] : 0,
                'eco' => $d($r, $p, 'economy'), 'research' => $d($r, $p, 'research'), 'lf' => $d($r, $p, 'lifeform'),
                'fleet' => $ships > 0 ? $built : 0, 'defense' => $ships > 0 ? 0 : $built,
                'ships' => $ships, 'lost' => max(0, $d($r, $p, 'military_lost')), 'destroyed' => max(0, $d($r, $p, 'military_destroyed')),
            ];
            $out[] = $x;
        }
        return array_reverse($out);
    }

    public static function playerCount(int $uid): int
    {
        return (int) Db::value('SELECT count(*) FROM player_current WHERE universe_id = ?', [$uid]);
    }

    /**
     * Série pour les graphiques.
     * @param string $range 24h | 7j | 30j | tout
     */
    /** Toutes les catégories d'un coup, pour la grille de petits graphiques : catégorie => [[t, v], …]. */
    public static function seriesAll(string $kind, int $id, string $range): array
    {
        $fk = $kind === 'alliance' ? 'alliance_id' : 'player_id';
        $cols = implode(', ', array_merge(array_keys(self::CATEGORIES), ['ships']));
        if ($range === 'tout' || $range === '30j' || $range === '7j') {
            $daily = $kind === 'alliance' ? 'alliance_score_daily' : 'score_daily';
            $hourly = $kind === 'alliance' ? 'alliance_score_hourly' : 'score_hourly';
            // 7 et 30 jours : relevés horaires (plus fins) ; tout : un point par jour.
            $rows = $range === 'tout'
                ? Db::all("SELECT day::text AS t, {$cols} FROM {$daily} WHERE {$fk} = ? ORDER BY day", [$id])
                : Db::all("SELECT to_char(ts AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"') AS t, {$cols} FROM {$hourly}
                           WHERE {$fk} = ? AND ts > now() - CAST(? AS interval) ORDER BY ts", [$id, $range === '7j' ? '7 days' : '30 days']);
        } else {
            $hourly = $kind === 'alliance' ? 'alliance_score_hourly' : 'score_hourly';
            $rows = Db::all("SELECT to_char(ts AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"') AS t, {$cols} FROM {$hourly}
                             WHERE {$fk} = ? AND ts > now() - interval '24 hours' ORDER BY ts", [$id]);
        }
        $out = [];
        foreach (array_merge(array_keys(self::CATEGORIES), ['ships']) as $c) {
            $out[$c] = [];
            foreach ($rows as $r) {
                if ($r[$c] !== null) {
                    $out[$c][] = [$r['t'], (int) $r[$c]];
                }
            }
        }
        return $out;
    }

    public static function series(string $kind, int $id, string $cat, string $range): array
    {
        $cat = isset(self::CATEGORIES[$cat]) ? $cat : 'total';
        $fk = $kind === 'alliance' ? 'alliance_id' : 'player_id';
        $hourly = $kind === 'alliance' ? 'alliance_score_hourly' : 'score_hourly';
        $daily = $kind === 'alliance' ? 'alliance_score_daily' : 'score_daily';
        if ($range === 'tout') {
            $rows = Db::all("SELECT day::text AS t, {$cat} AS v, r_{$cat} AS r FROM {$daily} WHERE {$fk} = ? ORDER BY day", [$id]);
        } else {
            $interval = ['24h' => '24 hours', '7j' => '7 days', '30j' => '30 days'][$range] ?? '30 days';
            $rows = Db::all(
                "SELECT to_char(ts AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"') AS t, {$cat} AS v, r_{$cat} AS r
                 FROM {$hourly} WHERE {$fk} = ? AND ts > now() - interval '{$interval}' ORDER BY ts",
                [$id]
            );
        }
        return array_map(fn($r) => ['t' => $r['t'], 'v' => $r['v'] === null ? null : (int) $r['v'], 'r' => $r['r'] === null ? null : (int) $r['r']], $rows);
    }

    public static function planets(int $playerId): array
    {
        return Db::all(
            "SELECT pl.*, (SELECT e.type FROM event e WHERE e.planet_id = pl.id AND e.created_at > now() - interval '14 days' ORDER BY e.created_at DESC LIMIT 1) AS recent_event
             FROM planet pl WHERE pl.player_id = ? AND pl.deleted_at IS NULL ORDER BY pl.first_seen, pl.galaxy, pl.system, pl.position",
            [$playerId]
        );
    }

    public static function events(array $where, int $limit = 30): array
    {
        $cond = [];
        $params = [];
        foreach (['universe_id', 'player_id', 'alliance_id'] as $k) {
            if (isset($where[$k])) {
                $cond[] = "e.$k = ?";
                $params[] = $where[$k];
            }
        }
        if (!empty($where['hours'])) {
            $cond[] = 'e.created_at > now() - make_interval(hours => ?)';
            $params[] = (int) $where['hours'];
        }
        if (!empty($where['types'])) {
            $cond[] = 'e.type = ANY (CAST(? AS text[]))';
            $params[] = '{' . implode(',', array_map(fn($t) => preg_replace('/[^a-z_]/', '', $t), $where['types'])) . '}';
        }
        $params[] = $limit;
        return Db::all(
            'SELECT e.*, p.name AS player_name, a.tag AS alliance_tag FROM event e
             LEFT JOIN player p ON p.id = e.player_id LEFT JOIN alliance a ON a.id = e.alliance_id
             WHERE ' . ($cond ? implode(' AND ', $cond) : 'TRUE') . ' ORDER BY e.created_at DESC, e.id DESC LIMIT ?',
            $params
        );
    }

    public static function nameHistory(int $playerId): array
    {
        return Db::all('SELECT * FROM name_history WHERE player_id = ? ORDER BY changed_at DESC', [$playerId]);
    }

    public static function memberships(int $playerId): array
    {
        return Db::all(
            'SELECT m.*, a.id AS aid, COALESCE(a.tag, m.alliance_tag) AS tag, COALESCE(a.name, m.alliance_name) AS name
             FROM membership_history m LEFT JOIN alliance a ON a.id = m.alliance_id WHERE m.player_id = ? ORDER BY m.joined_at DESC',
            [$playerId]
        );
    }

    /**
     * Carte d'activité : heures où l'économie ou la recherche ont progressé, sur 28 jours, heure de Paris.
     * @return array<int, array<int, int>> [jour ISO 1..7][heure 0..23] => nombre de relevés en progression
     */
    public static function activity(int $playerId, int $days = 28): array
    {
        $tz = Config::get('DISPLAY_TZ', 'Europe/Paris');
        $rows = Db::all(
            "SELECT extract(isodow FROM (ts - interval '30 minutes') AT TIME ZONE :tz)::int AS d,
                    extract(hour FROM (ts - interval '30 minutes') AT TIME ZONE :tz)::int AS h, count(*) AS n
             FROM (
                SELECT ts, economy - lag(economy) OVER w AS de, research - lag(research) OVER w AS dr
                FROM score_hourly WHERE player_id = :p AND ts > now() - make_interval(days => :days + 1)
                WINDOW w AS (ORDER BY ts)
             ) s
             WHERE (de > 0 OR dr > 0) AND ts > now() - make_interval(days => :days)
             GROUP BY 1, 2",
            ['tz' => $tz, 'p' => $playerId, 'days' => $days]
        );
        $grid = [];
        for ($d = 1; $d <= 7; $d++) {
            $grid[$d] = array_fill(0, 24, 0);
        }
        foreach ($rows as $r) {
            $grid[(int) $r['d']][(int) $r['h']] = (int) $r['n'];
        }
        return $grid;
    }

    // ------------------------------------------------------------ Alliance
    public static function alliance(int $uid, int $id): ?array
    {
        return Db::one(
            'SELECT c.*, a.* FROM alliance a LEFT JOIN alliance_current c ON c.alliance_id = a.id WHERE a.universe_id = ? AND a.id = ?',
            [$uid, $id]
        );
    }

    public static function allianceMembers(int $allianceId): array
    {
        return array_map(function (array $r): array {
            $v = $r['eco_days'] ? array_map('intval', explode(',', trim((string) $r['eco_days'], '{}'))) : [];
            $r['active_days'] = [];
            for ($i = 1; $i < count($v); $i++) {
                $r['active_days'][] = $v[$i] > $v[$i - 1];
            }
            return $r;
        }, Db::all(
            "SELECT p.id, p.name, p.status, c.total, c.r_total, c.d_total, c.military, c.economy, c.research, c.lifeform, c.ships,
                    (SELECT m.joined_at FROM membership_history m WHERE m.player_id = p.id AND m.left_at IS NULL ORDER BY joined_at DESC LIMIT 1) AS joined_at,
                    (SELECT count(*) FROM planet pl WHERE pl.player_id = p.id AND pl.deleted_at IS NULL) AS planets,
                    (SELECT count(*) FROM planet pl WHERE pl.player_id = p.id AND pl.deleted_at IS NULL AND (pl.moon_size IS NOT NULL OR pl.moon_game_id IS NOT NULL)) AS moons,
                    (SELECT array_agg(coalesce(d.economy, 0) + coalesce(d.research, 0) ORDER BY d.day) FROM score_daily d WHERE d.player_id = p.id AND d.day >= current_date - 7) AS eco_days
             FROM player p LEFT JOIN player_current c ON c.player_id = p.id
             WHERE p.alliance_id = ? AND p.deleted_at IS NULL ORDER BY c.r_total NULLS LAST",
            [$allianceId]
        ));
    }

    public static function allianceGalaxyShare(int $allianceId): array
    {
        return Db::all(
            'SELECT pl.galaxy, count(*) AS n FROM planet pl JOIN player p ON p.id = pl.player_id
             WHERE p.alliance_id = ? AND pl.deleted_at IS NULL AND p.deleted_at IS NULL GROUP BY pl.galaxy ORDER BY pl.galaxy',
            [$allianceId]
        );
    }

    // ------------------------------------------------------------ Galaxie
    public static function galaxy(int $uid, int $g): array
    {
        // Gardé 10 minutes, mais vidé dès que l'extension signale un changement dans cette galaxie (Stats::galaxyChanged)
        return \Radar\Core\Cache::remember("galaxy_{$uid}_{$g}", 600, fn () => Db::all(
            "WITH f AS (SELECT min(first_seen) + interval '1 hour' AS t FROM planet WHERE universe_id = :u)
             SELECT pl.system AS s, pl.position AS p, pl.name, (pl.moon_size IS NOT NULL OR pl.moon_game_id IS NOT NULL) AS moon, pl.player_id AS pid,
                    p.name AS player, p.status, p.alliance_id AS aid, a.tag, c.r_total AS rank,
                    (pl.first_seen > greatest(now() - interval '7 days', f.t)) AS recent
             FROM planet pl CROSS JOIN f JOIN player p ON p.id = pl.player_id LEFT JOIN alliance a ON a.id = p.alliance_id
             LEFT JOIN player_current c ON c.player_id = p.id
             WHERE pl.universe_id = :u AND pl.galaxy = :g AND pl.deleted_at IS NULL AND p.deleted_at IS NULL
             ORDER BY pl.system, pl.position",
            ['u' => $uid, 'g' => $g]
        ));
    }

    /** Carte modifiée (galaxie vue par l'extension, liste des planètes d'un joueur) : la galaxie est relue au prochain affichage. */
    public static function galaxyChanged(int $uid, int ...$galaxies): void
    {
        foreach (array_unique($galaxies) as $g) {
            \Radar\Core\Cache::forget("galaxy_{$uid}_{$g}");
        }
    }

    // ------------------------------------------------------------ Radar
    /**
     * Inactifs pillables autour d'une coordonnée, classés par potentiel estimé (points d'économie) par heure de vol.
     */
    public static function radar(array $u, array $from, int $range, int $shipSpeed, int $pct, bool $includeLong = true, int $limit = 80): array
    {
        $status = $includeLong ? '[iI]' : 'i';
        $rows = Db::all(
            "SELECT pl.galaxy, pl.system, pl.position, pl.name, (pl.moon_size IS NOT NULL OR pl.moon_game_id IS NOT NULL) AS moon, p.id AS pid, p.name AS player, p.status,
                    c.economy, c.military, c.r_total, c.d_economy, a.tag,
                    (SELECT count(*) FROM planet x WHERE x.player_id = p.id AND x.deleted_at IS NULL) AS planet_count,
                    (SELECT max(e.created_at) FROM event e WHERE e.player_id = p.id AND e.type = 'became_inactive') AS inactive_since
             FROM planet pl JOIN player p ON p.id = pl.player_id LEFT JOIN player_current c ON c.player_id = p.id
             LEFT JOIN alliance a ON a.id = p.alliance_id
             WHERE pl.universe_id = :u AND pl.deleted_at IS NULL AND p.deleted_at IS NULL
               AND p.status ~ :st AND p.status !~ '[vb]'
               AND pl.galaxy = :g AND least(abs(pl.system - :s), :sys - abs(pl.system - :s)) <= :r",
            ['u' => (int) $u['id'], 'st' => $status, 'g' => $from[0], 's' => $from[1], 'sys' => (int) $u['systems'], 'r' => $range]
        );
        foreach ($rows as &$r) {
            $d = Calc::distance($from, [(int) $r['galaxy'], (int) $r['system'], (int) $r['position']], (int) $u['galaxies'], (int) $u['systems'], (bool) $u['donut_galaxy'], (bool) $u['donut_system']);
            $r['distance'] = $d;
            $dsys = (int) $r['system'] - $from[1];
            if ($u['donut_system'] && abs($dsys) > (int) $u['systems'] / 2) {
                $dsys -= $dsys > 0 ? (int) $u['systems'] : -(int) $u['systems'];
            }
            $r['dsys'] = $dsys;
            $r['duration'] = Calc::duration($d, $shipSpeed, $pct, (int) $u['speed_fleet_war']);
            // Potentiel : économie du joueur répartie sur ses planètes, divisée par l'aller-retour en heures.
            $perPlanet = (int) ($r['economy'] ?? 0) / max(1, (int) $r['planet_count']);
            $r['potential'] = $perPlanet;
            $r['score'] = $perPlanet / max(0.05, 2 * $r['duration'] / 3600);
        }
        unset($r);
        usort($rows, fn($a, $b) => $b['score'] <=> $a['score']);
        return array_slice($rows, 0, $limit);
    }

    /** Positions libres d'une galaxie (pour la recherche de position). */
    public static function occupied(int $uid, int $g, int $sFrom, int $sTo): array
    {
        $out = [];
        foreach (Db::all(
            'SELECT system, position FROM planet WHERE universe_id = ? AND galaxy = ? AND system BETWEEN ? AND ? AND deleted_at IS NULL',
            [$uid, $g, $sFrom, $sTo]
        ) as $r) {
            $out[(int) $r['system'] . ':' . (int) $r['position']] = true;
        }
        return $out;
    }

    public static function publicReports(int $limit = 50): array
    {
        return Db::all('SELECT r.public_id, r.kind, r.title, r.created_at, u.name AS universe_name FROM report r LEFT JOIN universe u ON u.id = r.universe_id WHERE r.is_public ORDER BY r.created_at DESC LIMIT ?', [$limit]);
    }

    /**
     * Carte de la semaine : ce que dit le dernier fichier universe.xml, sans attendre un second relevé.
     * Planètes et lunes occupées, systèmes, galaxie la plus peuplée, plus grands détenteurs de lunes.
     */
    public static function weeklyMap(int $uid): array
    {
        return \Radar\Core\Cache::remember("weeklymap:$uid", 900, function () use ($uid) {
            $pdo = Db::pdo();
            $q = $pdo->prepare("SELECT count(*) AS planets, count(moon_game_id) AS moons,
                    count(DISTINCT (galaxy, system)) AS systems, count(DISTINCT player_id) AS owners
                FROM planet WHERE universe_id = ? AND deleted_at IS NULL");
            $q->execute([$uid]);
            $t = $q->fetch(\PDO::FETCH_ASSOC) ?: [];
            $q = $pdo->prepare("SELECT galaxy, count(*) AS n, count(moon_game_id) AS moons FROM planet
                WHERE universe_id = ? AND deleted_at IS NULL GROUP BY galaxy ORDER BY galaxy");
            $q->execute([$uid]);
            $gal = $q->fetchAll(\PDO::FETCH_ASSOC);
            $q = $pdo->prepare("SELECT p.id, p.name, count(*) AS moons FROM planet pl JOIN player p ON p.id = pl.player_id
                WHERE pl.universe_id = ? AND pl.deleted_at IS NULL AND pl.moon_game_id IS NOT NULL
                GROUP BY p.id, p.name ORDER BY moons DESC, p.name LIMIT 5");
            $q->execute([$uid]);
            $moonKings = $q->fetchAll(\PDO::FETCH_ASSOC);
            $q = $pdo->prepare("SELECT api_timestamp, last_fetch FROM fetch_state WHERE universe_id = ? AND file = 'universe.xml'");
            $q->execute([$uid]);
            $f = $q->fetch(\PDO::FETCH_ASSOC) ?: [];
            $at = !empty($f['api_timestamp']) ? (int) $f['api_timestamp'] : (!empty($f['last_fetch']) ? strtotime($f['last_fetch']) : null);
            return [
                'planets' => (int) ($t['planets'] ?? 0), 'moons' => (int) ($t['moons'] ?? 0),
                'systems' => (int) ($t['systems'] ?? 0), 'owners' => (int) ($t['owners'] ?? 0),
                'galaxies' => array_map(fn($r) => ['g' => (int) $r['galaxy'], 'n' => (int) $r['n'], 'moons' => (int) $r['moons']], $gal),
                'moonKings' => $moonKings,
                'at' => $at, 'next' => $at ? $at + 7 * 86400 : null,
            ];
        });
    }
}
