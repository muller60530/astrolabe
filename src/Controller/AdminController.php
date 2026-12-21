<?php
declare(strict_types=1);

namespace Radar\Controller;

use Radar\Collector\Collector;
use Radar\Core\Db;
use Radar\Core\Request;
use Radar\Core\Response;
use Radar\Core\Session;
use Radar\Ogame\HttpSource;

/**
 * Administration : univers suivis et état du service. Réservé aux comptes is_admin.
 */
final class AdminController extends Base
{
    private function admin(): array
    {
        $u = Session::user() ?? throw new Unauthenticated();
        if (!$u['is_admin']) {
            throw new NotFound();
        }
        return $u;
    }

    public function index(Request $req): Response
    {
        $this->admin();
        $universes = Db::all(
            "SELECT u.id, u.host, u.name, u.community, u.number, u.active, u.speed, u.speed_fleet_war,
                    (SELECT count(*) FROM player p WHERE p.universe_id = u.id AND p.deleted_at IS NULL) AS players,
                    (SELECT max(last_fetch) FROM fetch_state f WHERE f.universe_id = u.id) AS last_fetch,
                    (SELECT count(*) FROM fetch_state f WHERE f.universe_id = u.id AND f.last_error IS NOT NULL) AS errors,
                    (SELECT string_agg(DISTINCT f.last_error, ' · ') FROM fetch_state f WHERE f.universe_id = u.id AND f.last_error IS NOT NULL) AS error_text
             FROM universe u ORDER BY u.active DESC, u.community, u.number"
        );
        $stats = Db::one(
            "SELECT (SELECT count(*) FROM app_user) AS users,
                    (SELECT count(*) FROM app_user WHERE last_login > now() - interval '7 days') AS users_7d,
                    (SELECT count(*) FROM watch) AS watches,
                    (SELECT count(*) FROM space) AS spaces,
                    (SELECT count(*) FROM api_token) AS tokens,
                    (SELECT count(*) FROM event WHERE created_at > now() - interval '24 hours') AS events_24h,
                    (SELECT count(*) FROM notification WHERE status = 'pending') AS pending,
                    (SELECT count(*) FROM notification WHERE status = 'failed' AND created_at > now() - interval '7 days') AS failed_7d,
                    (SELECT value->>'at' FROM app_setting WHERE key = 'sync_requested') AS sync_requested,
                    (SELECT (value->>'id')::int FROM app_setting WHERE key = 'default_universe') AS default_universe,
                    pg_size_pretty(pg_database_size(current_database())) AS db_size"
        );
        return $this->page('admin/index', ['universes' => $universes, 'stats' => $stats, 'title' => 'Administration']);
    }

    public function universe(Request $req): Response
    {
        $this->admin();
        if ($r = $this->checkCsrf($req)) {
            return $r;
        }
        switch ($req->str('action')) {
            case 'add':
                $host = strtolower($req->str('host', '', 80));
                $host = preg_replace('#^https?://|/.*$#', '', $host);
                try {
                    $u = (new Collector(new HttpSource()))->addUniverse($host);
                    Session::flash('ok', 'Univers ajouté : ' . ($u['name'] ?: $u['host']) . '. Sa collecte démarre au prochain passage du worker (5 min au plus).');
                } catch (\Throwable $e) {
                    Session::flash('error', 'Ajout impossible : ' . $e->getMessage());
                }
                break;
            case 'toggle':
                Db::run('UPDATE universe SET active = NOT active, updated_at = now() WHERE id = ?', [$req->int('id')]);
                Session::flash('ok', 'Univers mis à jour.');
                break;
            case 'sync':
                // La découverte peut ajouter des dizaines d'univers : c'est le worker qui la fait, au plus tard dans 20 s.
                Db::run("INSERT INTO app_setting (key, value) VALUES ('sync_requested', jsonb_build_object('at', now()))
                         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value");
                Session::flash('ok', 'Découverte demandée : le worker l\'effectue dans moins d\'une minute.');
                break;
            case 'default':
                Db::run("INSERT INTO app_setting (key, value) VALUES ('default_universe', jsonb_build_object('id', CAST(? AS int)))
                         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value", [$req->int('id')]);
                Session::flash('ok', 'Univers par défaut enregistré pour les nouveaux visiteurs.');
                break;
            case 'refetch':
                Db::run('UPDATE fetch_state SET last_fetch = NULL WHERE universe_id = ?', [$req->int('id')]);
                Session::flash('ok', 'Nouvelle collecte complète demandée pour cet univers.');
                break;
        }
        return Response::redirect('/admin');
    }
}
