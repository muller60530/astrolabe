<?php
declare(strict_types=1);

namespace Radar\Controller;

use Radar\Core\Db;
use Radar\Core\Request;
use Radar\Core\Response;

/**
 * Suivi du compte : synthèse du journal envoyé par l'extension (combats, recyclages, expéditions).
 * Gains et pertes par activité, rentabilité en unités standard, évolution des points, journal détaillé.
 */
final class TrackingController extends Base
{
    /** Valeur en métal : 1 cristal = 1,5 métal, 1 deutérium = 3 métal (taux 3:2:1). */
    public const RATE = ['metal' => 1.0, 'crystal' => 1.5, 'deuterium' => 3.0];
    public const PERIODS = ['1' => '24 h', '7' => '7 jours', '30' => '30 jours', '90' => '90 jours', '0' => 'Tout'];
    public const KINDS = ['combat' => 'Combats', 'debris' => 'Recyclages', 'expedition' => 'Expéditions'];

    public function show(Request $req): Response
    {
        $user = $this->requireUser() ?? throw new Unauthenticated();
        $uidUser = (int) $user['id'];
        $days = (string) $req->get('jours', '30');
        $days = isset(self::PERIODS[$days]) ? $days : '30';
        $since = $days === '0' ? '1970-01-01' : gmdate('c', time() - (int) $days * 86400);

        // Univers où le joueur a du journal ; le plus récent par défaut
        $universes = Db::all(
            "SELECT j.universe_id AS id, u.name, u.host, max(j.happened_at) AS last, count(*) AS n FROM journal_entry j
             LEFT JOIN universe u ON u.id = j.universe_id WHERE j.user_id = ? GROUP BY j.universe_id, u.name, u.host ORDER BY last DESC",
            [$uidUser]
        );
        $uni = $req->get('univers') !== null && $req->get('univers') !== '' ? (int) $req->get('univers') : (int) ($universes[0]['id'] ?? 0);
        $where = 'user_id = ? AND happened_at >= ?' . ($uni ? ' AND universe_id = ?' : '');
        $args = $uni ? [$uidUser, $since, $uni] : [$uidUser, $since];

        // Totaux par activité
        $sum = "coalesce(sum((data->>'metal')::bigint),0) AS metal, coalesce(sum((data->>'crystal')::bigint),0) AS crystal, coalesce(sum((data->>'deuterium')::bigint),0) AS deuterium,
                coalesce(sum((data->>'darkmatter')::bigint),0) AS darkmatter, coalesce(sum((data->>'lost')::bigint),0) AS lost, coalesce(sum((data->>'enemyLost')::bigint),0) AS enemy_lost,
                coalesce(sum((data->>'ships')::bigint),0) AS ships, coalesce(sum((data->>'debris')::bigint),0) AS debris";
        $by = [];
        foreach (Db::all("SELECT kind, count(*) AS n, $sum,
                count(*) FILTER (WHERE data->>'result' = 'win') AS wins, count(*) FILTER (WHERE data->>'result' = 'loss') AS losses,
                count(*) FILTER (WHERE data->>'result' = 'lost') AS expe_lost, count(*) FILTER (WHERE data->>'result' = 'nothing') AS expe_nothing
                FROM journal_entry WHERE $where GROUP BY kind", $args) as $r) {
            $by[$r['kind']] = $r;
        }
        foreach (array_keys(self::KINDS) as $k) {
            $by[$k] ??= ['kind' => $k, 'n' => 0, 'metal' => 0, 'crystal' => 0, 'deuterium' => 0, 'darkmatter' => 0, 'lost' => 0, 'enemy_lost' => 0, 'ships' => 0, 'debris' => 0, 'wins' => 0, 'losses' => 0, 'expe_lost' => 0, 'expe_nothing' => 0];
            $r = &$by[$k];
            $r['gain_msu'] = self::msu($r);
            $r['net_msu'] = $r['gain_msu'] - (float) $r['lost'];
            unset($r);
        }

        // Par jour (net en unités standard), pour le graphique
        $daily = Db::all(
            "SELECT (happened_at AT TIME ZONE 'Europe/Paris')::date AS day, kind, $sum FROM journal_entry WHERE $where GROUP BY 1, 2 ORDER BY 1",
            $args
        );
        $days_ = [];
        foreach ($daily as $r) {
            $d = (string) $r['day'];
            $days_[$d] ??= ['combat' => 0.0, 'debris' => 0.0, 'expedition' => 0.0, 'lost' => 0.0];
            $days_[$d][$r['kind']] += self::msu($r);
            $days_[$d]['lost'] += (float) $r['lost'];
        }

        // Évolution du compte : joueur relié par l'identifiant du jeu envoyé avec le journal
        $player = null;
        $scores = [];
        if ($uni) {
            $gid = Db::value('SELECT game_player_id FROM journal_entry WHERE user_id = ? AND universe_id = ? AND game_player_id IS NOT NULL ORDER BY happened_at DESC LIMIT 1', [$uidUser, $uni]);
            if ($gid) {
                $player = Db::one('SELECT p.id, p.name, p.universe_id FROM player p WHERE p.universe_id = ? AND p.game_id = ?', [$uni, (int) $gid]);
                if ($player) {
                    $scores = Db::all(
                        'SELECT day, total, economy, research, military, r_total FROM score_daily WHERE player_id = ? AND day >= ?::date ORDER BY day',
                        [(int) $player['id'], $days === '0' ? '1970-01-01' : gmdate('Y-m-d', time() - max(7, (int) $days) * 86400)]
                    );
                }
            }
        }

        // Journal détaillé
        $kind = (string) $req->get('type', '');
        $q = trim((string) $req->get('q', ''));
        $jw = $where . (isset(self::KINDS[$kind]) ? ' AND kind = ?' : '') . ($q !== '' ? " AND (data->>'coords' ILIKE ? OR data->>'note' ILIKE ?)" : '');
        $ja = $args;
        if (isset(self::KINDS[$kind])) {
            $ja[] = $kind;
        }
        if ($q !== '') {
            $ja[] = '%' . $q . '%';
            $ja[] = '%' . $q . '%';
        }
        $page = max(1, $req->int('page', 1));
        $total = (int) Db::value("SELECT count(*) FROM journal_entry WHERE $jw", $ja);
        $rows = Db::all("SELECT kind, happened_at, data FROM journal_entry WHERE $jw ORDER BY happened_at DESC LIMIT 100 OFFSET " . (($page - 1) * 100), $ja);
        foreach ($rows as &$r) {
            $r['data'] = json_decode((string) $r['data'], true) ?: [];
        }
        unset($r);

        return $this->page('account/tracking', [
            'title' => 'Suivi du compte', 'user' => $user, 'days' => $days, 'uni' => $uni, 'universes' => $universes,
            'by' => $by, 'daily' => $days_, 'player' => $player, 'scores' => $scores,
            'rows' => $rows, 'total' => $total, 'page' => $page, 'kind' => $kind, 'q' => $q,
        ]);
    }

    /** Ressources d'une ligne en unités standard (métal). */
    public static function msu(array $r): float
    {
        return (float) $r['metal'] * self::RATE['metal'] + (float) $r['crystal'] * self::RATE['crystal'] + (float) $r['deuterium'] * self::RATE['deuterium'];
    }
}
