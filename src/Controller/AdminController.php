<?php
declare(strict_types=1);

namespace Radar\Controller;

use Radar\Collector\Collector;
use Radar\Core\Config;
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
        $dconf = ['sources' => \Radar\Service\DiscordConf::sources(), 'client_id' => (string) Config::get('DISCORD_CLIENT_ID'), 'public_key' => (string) Config::get('DISCORD_PUBLIC_KEY'),
            'check' => \Radar\Service\Discord::botEnabled() ? \Radar\Service\Discord::botCheck() : null, 'subs' => count(\Radar\Service\DiscordDigest::subscriptions())];
        \Radar\Core\View::share('dconf', $dconf);
        $universes = Db::all(
            "SELECT u.id, u.host, u.name, u.community, u.number, u.active, u.speed, u.speed_fleet_war,
                    (SELECT count(*) FROM player p WHERE p.universe_id = u.id AND p.deleted_at IS NULL) AS players,
                    (SELECT max(last_fetch) FROM fetch_state f WHERE f.universe_id = u.id) AS last_fetch,
                    (SELECT count(*) FROM fetch_state f WHERE f.universe_id = u.id AND f.last_error IS NOT NULL) AS errors,
                    (SELECT string_agg(DISTINCT f.last_error, ' · ') FROM fetch_state f WHERE f.universe_id = u.id AND f.last_error IS NOT NULL) AS error_text
             FROM universe u ORDER BY u.active DESC, u.community, u.number"
        );
        // Erreurs en cours, par univers : message lisible, prochain essai, dernier succès.
        $errs = [];
        foreach (Db::all('SELECT universe_id, file, last_error, last_fetch, fail_count, retry_after, last_ok FROM fetch_state WHERE last_error IS NOT NULL') as $e) {
            $next = strtotime($e['last_fetch'] . ' UTC') + Collector::retryDelay($e);
            $x = &$errs[(int) $e['universe_id']];
            $x['n'] = ($x['n'] ?? 0) + 1;
            $x['codes'][$e['last_error']] = true;
            $x['next'] = min($x['next'] ?? PHP_INT_MAX, $next);
            $x['fails'] = max($x['fails'] ?? 0, (int) $e['fail_count']);
            $x['last_ok'] = $e['last_ok'] && (!isset($x['last_ok']) || $e['last_ok'] < $x['last_ok']) ? $e['last_ok'] : ($x['last_ok'] ?? null);
            unset($x);
        }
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
        // Pays proposés : ceux vus dans le lobby Gameforge, plus ceux déjà en base ou déjà choisis.
        $lobby = json_decode((string) Db::value("SELECT value FROM app_setting WHERE key = 'lobby_communities'"), true) ?: [];
        $counts = $lobby['counts'] ?? [];
        $chosen = Collector::communities();
        $inDb = [];
        foreach (Db::all('SELECT community, count(*) FILTER (WHERE active) AS active, count(*) AS n FROM universe GROUP BY community') as $r) {
            $inDb[$r['community']] = (int) $r['active'];
        }
        $codes = array_unique(array_merge(array_keys($counts), array_keys($inDb), array_diff($chosen, ['all'])));
        sort($codes);
        $countries = [];
        foreach ($codes as $c) {
            $countries[] = ['code' => $c, 'name' => \Radar\Ogame\Communities::name($c), 'open' => $counts[$c] ?? null, 'active' => $inDb[$c] ?? 0];
        }
        usort($countries, fn ($a, $b) => strcmp($a['name'], $b['name']));
        $fromEnv = Db::value("SELECT 1 FROM app_setting WHERE key = 'communities'") === null;
        // Doublons (sur demande : la requête parcourt tout le journal)
        $dups = $req->get('doublons') ? self::duplicates() : null;
        return $this->page('admin/index', [
            'dups' => $dups,
            'universes' => $universes, 'stats' => $stats, 'title' => 'Administration', 'errs' => $errs,
            'countries' => $countries, 'chosen' => $chosen, 'fromEnv' => $fromEnv, 'lobbyAt' => $lobby['at'] ?? null,
        ]);
    }


    /** Rapports d'espionnage enregistrés à tort comme expédition ou récolte (bloc caché d'un rapport d'espionnage). */
    private const MISFILED = "(kind IN ('expedition', 'debris') AND raw IS NOT NULL AND (jsonb_exists(raw, 'counterespionagechance') OR jsonb_exists(raw, 'fleetvalue') OR jsonb_exists(raw, 'loot'))) OR " . self::BAD_WRECK;
    /** « Épaves » lues dans des rapports d'espionnage (le bâtiment Dock spatial y est listé) : pas de message « Une épave s'est formée ». */
    private const BAD_WRECK = "(kind = 'wreck' AND coalesce(raw->>'_text', '') !~* '([ée]pave s.est form[ée]e|wreck(age)? (has )?formed|wreckage (has been|was) created)')";

    /** Événements du journal et rapports partagés en double (même compte, même événement), sans rien supprimer. */
    public static function duplicates(): array
    {
        $j = Db::one("SELECT count(*) AS n, count(DISTINCT user_id) AS users FROM (
              SELECT user_id, row_number() OVER (PARTITION BY user_id, kind, date_trunc('second', happened_at), data ORDER BY id) AS rn FROM journal_entry) x WHERE rn > 1");
        $k = Db::one("SELECT count(*) AS n FROM (
              SELECT row_number() OVER (PARTITION BY user_id, kind, coalesce(data->>'key', id::text) ORDER BY id) AS rn FROM journal_entry WHERE kind = 'combat' AND jsonb_exists(data, 'key')) x WHERE rn > 1");
        $r = Db::one("SELECT count(*) AS n FROM (
              SELECT row_number() OVER (PARTITION BY created_by, lower(api_key), space_id ORDER BY id) AS rn FROM report WHERE api_key IS NOT NULL AND created_by IS NOT NULL) x WHERE rn > 1");
        $w = Db::one("SELECT count(*) AS n, count(DISTINCT user_id) AS users, count(*) FILTER (WHERE " . self::BAD_WRECK . ") AS wrecks FROM journal_entry WHERE " . self::MISFILED);
        // Doublons proches (même rapport reçu sous deux identifiants, heure ou champs annexes légèrement différents)
        $near = \Radar\Service\JournalDup::count();
        $nn = array_sum(array_map(fn ($x) => (int) $x['n'], $near));
        return ['journal' => (int) $j['n'], 'users' => (int) $j['users'], 'combat' => (int) $k['n'], 'reports' => (int) $r['n'], 'misfiled' => (int) $w['n'], 'misfiledUsers' => (int) $w['users'], 'badWrecks' => (int) $w['wrecks'],
            'near' => $nn, 'nearByKind' => $near, 'total' => (int) $j['n'] + (int) $k['n'] + (int) $r['n'] + (int) $w['n'] + $nn];
    }

    /** Suppression des doublons (le plus ancien est gardé), à la demande de l'administrateur. */
    public function duplicatesClean(Request $req): Response
    {
        $this->admin();
        if ($r = $this->checkCsrf($req)) {
            return $r;
        }
        $a = Db::run("DELETE FROM journal_entry WHERE id IN (SELECT id FROM (
              SELECT id, row_number() OVER (PARTITION BY user_id, kind, date_trunc('second', happened_at), data ORDER BY id) AS rn FROM journal_entry) x WHERE rn > 1)")->rowCount();
        $b = Db::run("DELETE FROM journal_entry WHERE id IN (SELECT id FROM (
              SELECT id, row_number() OVER (PARTITION BY user_id, kind, data->>'key' ORDER BY id) AS rn FROM journal_entry WHERE kind = 'combat' AND jsonb_exists(data, 'key')) x WHERE rn > 1)")->rowCount();
        $c = Db::run("DELETE FROM report WHERE id IN (SELECT id FROM (
              SELECT id, row_number() OVER (PARTITION BY created_by, lower(api_key), space_id ORDER BY id) AS rn FROM report WHERE api_key IS NOT NULL AND created_by IS NOT NULL) x WHERE rn > 1)")->rowCount();
        $m = Db::run('DELETE FROM journal_entry WHERE ' . self::MISFILED)->rowCount();
        $a += Db::run('DELETE FROM journal_entry WHERE id IN (' . \Radar\Service\JournalDup::idsSql() . ')')->rowCount();
        Session::flash('ok', ($a + $b + $c + $m) . ' entrée(s) supprimée(s) : ' . ($a + $b) . ' doublon(s) du journal, ' . $c . ' rapport(s) partagé(s) en double, ' . $m . ' rapport(s) d\'espionnage classé(s) à tort (expéditions, récoltes ou épaves).');
        return Response::redirect('/admin?doublons=1#stockage');
    }

    /** Bot Discord : identifiants de l'application (sans toucher au .env), vérification, commandes slash. */
    public function discord(Request $req): Response
    {
        $this->admin();
        if ($r = $this->checkCsrf($req)) {
            return $r;
        }
        $act = $req->str('action');
        if ($act === 'enregistrer') {
            \Radar\Service\DiscordConf::save([
                'DISCORD_CLIENT_ID' => $req->str('client_id'), 'DISCORD_PUBLIC_KEY' => $req->str('public_key'),
                'DISCORD_CLIENT_SECRET' => $req->str('client_secret'), 'DISCORD_BOT_TOKEN' => $req->str('bot_token'),
            ]);
            $c = \Radar\Service\Discord::botCheck();
            Session::flash($c['ok'] ? 'ok' : 'error', $c['ok'] ? 'Identifiants enregistrés : le bot « ' . $c['name'] . ' » répond.' : 'Enregistré, mais ' . $c['error'] . '.');
        } elseif ($act === 'passerelle') {
            Db::run("INSERT INTO app_setting (key, value) VALUES ('discord_gateway_restart', CAST(? AS jsonb)) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value", [json_encode(['at' => gmdate('c')])]);
            Session::flash('ok', 'Relance demandée : le bot se reconnecte à Discord dans quelques secondes.');
        } elseif ($act === 'commandes') {
            try {
                Session::flash('ok', 'Commandes slash : ' . mb_substr(\Radar\Service\Discord::registerCommands(), 0, 300));
            } catch (\Throwable $e) {
                Session::flash('error', 'Commandes refusées : ' . $e->getMessage());
            }
        }
        return Response::redirect('/admin#discord');
    }

    /** Audience du site : pages vues, visiteurs uniques (anonymes), comptes connectés, pages les plus vues, provenance. */
    /**
     * Positions libres : systèmes où aucune planète connue n'occupe la position cherchée (8 par défaut).
     * Base = carte publique du jeu (hebdomadaire) + systèmes vus par l'extension (plus récents).
     */
    public function freeSlots(Request $req): Response
    {
        $this->admin();
        $unis = Db::all("SELECT u.id, u.community, u.name, u.host, u.galaxies, u.systems,
                (SELECT to_timestamp(api_timestamp) FROM fetch_state f WHERE f.universe_id = u.id AND f.file = 'universe.xml') AS map_at
            FROM universe u WHERE u.active OR EXISTS (SELECT 1 FROM planet p WHERE p.universe_id = u.id) ORDER BY u.community, u.name");
        $uid = (int) $req->get('univers');
        $u = null;
        foreach ($unis as $x) {
            if ((int) $x['id'] === $uid) {
                $u = $x;
            }
        }
        $pos = max(1, min(15, (int) ($req->get('position') ?: 8)));
        $g = (int) $req->get('galaxie');
        $from = max(1, (int) ($req->get('de') ?: 1));
        $to = (int) ($req->get('a') ?: 0);
        $rows = [];
        $total = 0;
        if ($u) {
            $g = $g >= 1 && $g <= (int) $u['galaxies'] ? $g : 0;
            $to = $to >= $from ? min($to, (int) $u['systems']) : (int) $u['systems'];
            $gs = $g ? 'SELECT ' . $g . ' AS g' : 'SELECT generate_series(1, ' . (int) $u['galaxies'] . ') AS g';
            $sql = "WITH sys AS (SELECT gg.g, ss.s FROM ($gs) gg, generate_series(?::int, ?::int) ss(s)),
                pl AS (SELECT galaxy AS g, system AS s, count(*) AS n, count(*) FILTER (WHERE position = ?) AS taken, max(ext_seen_at) AS seen
                       FROM planet WHERE universe_id = ? AND deleted_at IS NULL GROUP BY 1, 2)
                SELECT sys.g, sys.s, coalesce(pl.n, 0) AS planets, pl.seen FROM sys LEFT JOIN pl ON pl.g = sys.g AND pl.s = sys.s
                WHERE coalesce(pl.taken, 0) = 0";
            $args = [$from, $to, $pos, (int) $u['id']];
            $total = (int) Db::value("SELECT count(*) FROM ($sql) x", $args);
            $sort = $req->get('tri') === 'calme' ? 'planets, g, s' : ($req->get('tri') === 'vu' ? 'seen DESC NULLS LAST, g, s' : 'g, s');
            $rows = Db::all("$sql ORDER BY $sort LIMIT 1000", $args);
        }
        return $this->page('admin/free_slots', ['title' => 'Positions libres', 'unis' => $unis, 'u' => $u, 'pos' => $pos, 'g' => $g,
            'from' => $from, 'to' => $to, 'rows' => $rows, 'total' => $total, 'tri' => (string) $req->get('tri')]);
    }

    /**
     * Bots Discord : serveurs où le bot est présent, univers reliés, propriétaire (compte du site et joueur),
     * résumé quotidien (heure, rubriques, dernier envoi, erreur), salons des rapports collés, connexion du bot.
     */
    public function bots(Request $req): Response
    {
        $this->admin();
        $live = null;
        $liveErr = null;
        if (\Radar\Service\Discord::botEnabled()) {
            try {
                $live = \Radar\Service\Discord::botGuilds();
            } catch (\Throwable $e) {
                $liveErr = $e->getMessage();
            }
        }
        $unis = [];
        foreach (Db::all('SELECT id, community, name FROM universe') as $u) {
            $unis[(int) $u['id']] = strtoupper((string) $u['community']) . ' · ' . $u['name'];
        }
        $users = [];
        $who = function (int $uid, int $uni = 0) use (&$users): array {
            $k = $uid . ':' . $uni;
            if (!isset($users[$k])) {
                $u = Db::one('SELECT id, email, display_name, discord_id, last_login FROM app_user WHERE id = ?', [$uid]) ?? ['id' => $uid, 'email' => null, 'display_name' => '', 'discord_id' => null, 'last_login' => null];
                // Joueur : celui des rapports envoyés par l'extension dans cet univers
                $gid = $uni ? (Db::value('SELECT game_player_id FROM account_link WHERE user_id = ? AND universe_id = ?', [$uid, $uni])
                    ?: Db::value('SELECT game_player_id FROM journal_entry WHERE user_id = ? AND universe_id = ? AND game_player_id IS NOT NULL ORDER BY happened_at DESC LIMIT 1', [$uid, $uni])) : null;
                $u['player'] = $gid ? (string) Db::value('SELECT name FROM player WHERE universe_id = ? AND game_id = ?', [$uni, $gid]) : '';
                $users[$k] = $u;
            }
            return $users[$k];
        };
        $rows = [];   // par serveur Discord
        $add = function (string $guild, string $gname, array $link) use (&$rows) {
            $rows[$guild] ??= ['id' => $guild, 'name' => $gname, 'links' => []];
            if ($gname !== '' && $rows[$guild]['name'] === '') {
                $rows[$guild]['name'] = $gname;
            }
            $rows[$guild]['links'][] = $link;
        };
        foreach (\Radar\Service\DiscordDigest::subscriptions() as $sub) {
            $uni = (int) ($sub['universe_id'] ?? 0);
            $add((string) $sub['guild'], (string) ($sub['guild_name'] ?? ''), ['type' => 'Résumé de l\'univers', 'universe' => $unis[$uni] ?? ('#' . $uni), 'owner' => $who((int) ($sub['user_id'] ?? 0), $uni),
                'detail' => ['hour' => (int) ($sub['hour'] ?? 8), 'routes' => count((array) ($sub['routes'] ?? [])), 'channels' => count(array_unique(array_values((array) ($sub['routes'] ?? [])))),
                    'sent_at' => $sub['sent_at'] ?? ($sub['last'] ?? null), 'error' => $sub['error'] ?? null, 'keys' => (array) ($sub['keys'] ?? [])]]);
        }
        foreach (Db::all("SELECT id, universe_id, name, owner_id, discord_webhook FROM space WHERE discord_webhook LIKE 'bot:%'") as $sp) {
            $parts = explode(':', (string) $sp['discord_webhook'], 4);
            $add($parts[1] ?? '', (string) ($parts[3] ?? ''), ['type' => 'Espace d\'alliance « ' . $sp['name'] . ' »', 'universe' => $unis[(int) $sp['universe_id']] ?? '', 'owner' => $who((int) $sp['owner_id'], (int) $sp['universe_id']), 'detail' => []]);
        }
        foreach (Db::all("SELECT id, user_id, label, config FROM alert_channel WHERE type = 'discord' AND config->>'guild' IS NOT NULL") as $c) {
            $cfg = json_decode((string) $c['config'], true) ?: [];
            $add((string) $cfg['guild'], (string) ($cfg['guild_name'] ?? ''), ['type' => 'Compte (alertes, rapports de combat)', 'universe' => '', 'owner' => $who((int) $c['user_id']),
                'detail' => ['channel' => (string) ($cfg['channel_name'] ?? $c['label'] ?? '')]]);
        }
        // Serveurs où le bot est présent sans rien de relié (ajout direct, ou installation retirée du site)
        $liveById = [];
        foreach ((array) $live as $g) {
            $liveById[$g['id']] = $g;
            $rows[$g['id']] ??= ['id' => $g['id'], 'name' => $g['name'], 'links' => []];
            $rows[$g['id']]['name'] = $g['name'] ?: $rows[$g['id']]['name'];
        }
        foreach ($rows as $id => &$r) {
            $r['live'] = $liveById[$id] ?? null;
            $r['present'] = $live === null ? null : isset($liveById[$id]);
        }
        unset($r);
        uasort($rows, fn ($a, $b) => [count($b['links']) > 0, $b['live']['members'] ?? 0] <=> [count($a['links']) > 0, $a['live']['members'] ?? 0]);
        $gw = json_decode((string) Db::value("SELECT value FROM app_setting WHERE key = 'discord_gateway'"), true);
        return $this->page('admin/bots', ['title' => 'Bots Discord', 'rows' => array_values($rows), 'live' => $live, 'liveErr' => $liveErr, 'gw' => $gw,
            'counts' => ['digest' => count(\Radar\Service\DiscordDigest::subscriptions()), 'universes' => count(array_unique(array_map(fn ($s) => (int) $s['universe_id'], \Radar\Service\DiscordDigest::subscriptions())))]]);
    }

    public function audience(Request $req): Response
    {
        $this->admin();
        $days = in_array((int) $req->get('jours'), [1, 7, 30, 90, 365], true) ? (int) $req->get('jours') : 30;
        $today = gmdate('Y-m-d', time() + 3600);
        $from = gmdate('Y-m-d', strtotime($today . ' UTC') - ($days - 1) * 86400);
        $prevFrom = gmdate('Y-m-d', strtotime($from . ' UTC') - $days * 86400);
        $tot = fn (string $a, string $b) => Db::one(
            "SELECT (SELECT coalesce(sum(views), 0) FROM site_hit WHERE day BETWEEN ? AND ?) AS views,
                    (SELECT count(*) FROM site_visitor WHERE day BETWEEN ? AND ?) AS visits,
                    (SELECT count(DISTINCT user_id) FROM site_visitor WHERE day BETWEEN ? AND ? AND user_id IS NOT NULL) AS users,
                    (SELECT count(*) FILTER (WHERE mobile) FROM site_visitor WHERE day BETWEEN ? AND ?) AS mobile,
                    (SELECT count(*) FILTER (WHERE views = 1) FROM site_visitor WHERE day BETWEEN ? AND ?) AS bounce,
                    (SELECT count(*) FROM app_user WHERE created_at::date BETWEEN ? AND ?) AS signups",
            [$a, $b, $a, $b, $a, $b, $a, $b, $a, $b, $a, $b]
        );
        $cur = $tot($from, $today);
        $prev = $tot($prevFrom, gmdate('Y-m-d', strtotime($from . ' UTC') - 86400));
        $daily = [];
        for ($t = strtotime($from . ' UTC'); $t <= strtotime($today . ' UTC'); $t += 86400) {
            $daily[gmdate('Y-m-d', $t)] = ['views' => 0, 'visits' => 0, 'users' => 0];
        }
        foreach (Db::all('SELECT day::text AS d, sum(views) AS v FROM site_hit WHERE day BETWEEN ? AND ? GROUP BY 1', [$from, $today]) as $r) {
            $daily[$r['d']]['views'] = (int) $r['v'];
        }
        foreach (Db::all('SELECT day::text AS d, count(*) AS n, count(DISTINCT user_id) AS u FROM site_visitor WHERE day BETWEEN ? AND ? GROUP BY 1', [$from, $today]) as $r) {
            $daily[$r['d']]['visits'] = (int) $r['n'];
            $daily[$r['d']]['users'] = (int) $r['u'];
        }
        $pages = Db::all('SELECT path, sum(views) AS views, count(DISTINCT day) AS days FROM site_hit WHERE day BETWEEN ? AND ? GROUP BY 1 ORDER BY 2 DESC LIMIT 30', [$from, $today]);
        $refs = Db::all('SELECT host, sum(n) AS n FROM site_referrer WHERE day BETWEEN ? AND ? GROUP BY 1 ORDER BY 2 DESC LIMIT 15', [$from, $today]);
        return $this->page('admin/audience', [
            'title' => 'Audience du site', 'days' => $days, 'cur' => $cur, 'prev' => $prev, 'daily' => $daily, 'pages' => $pages, 'refs' => $refs,
        ]);
    }

    /** Comptes enregistrés : recherche, filtres, activité (extension, journal, espaces), bêta-testeurs. */
    public function accounts(Request $req): Response
    {
        $me = $this->admin();
        [$where, $args] = self::accountFilter($req);
        $sort = (string) $req->get('tri', 'recent');
        $order = ['recent' => 'u.created_at DESC', 'connexion' => 'u.last_login DESC NULLS LAST', 'extension' => 'ext_used DESC NULLS LAST', 'journal' => 'journal DESC', 'nom' => "lower(coalesce(nullif(u.display_name, ''), u.email, u.discord_id)) ASC"][$sort] ?? 'u.created_at DESC';
        $page = max(1, (int) $req->get('page', 1));
        $per = 100;
        $total = (int) Db::value("SELECT count(*) FROM app_user u WHERE $where", $args);
        $rows = Db::all(self::ACCOUNT_SELECT . " WHERE $where ORDER BY $order LIMIT $per OFFSET " . (($page - 1) * $per), $args);
        $kpi = Db::one("SELECT count(*) AS total,
                count(*) FILTER (WHERE created_at > now() - interval '7 days') AS new7,
                count(*) FILTER (WHERE last_login > now() - interval '30 days') AS active30,
                count(*) FILTER (WHERE beta_tester) AS beta,
                count(*) FILTER (WHERE discord_id IS NOT NULL) AS discord,
                (SELECT count(DISTINCT user_id) FROM api_token) AS ext
            FROM app_user");
        return $this->page('admin/accounts', ['title' => 'Comptes enregistrés', 'rows' => $rows, 'total' => $total, 'page' => $page, 'per' => $per, 'kpi' => $kpi, 'me' => $me,
            'q' => (string) $req->get('q', ''), 'f' => (string) $req->get('filtre', 'tous'), 'sort' => $sort]);
    }

    /** Export CSV des comptes (mêmes filtres que la liste). */
    public function accountsCsv(Request $req): Response
    {
        $this->admin();
        [$where, $args] = self::accountFilter($req);
        $cell = fn ($v) => '"' . str_replace('"', '""', (string) $v) . '"';
        $out = "id;nom;email;discord;inscrit_le;derniere_connexion;beta;admin;jetons_extension;extension_utilisee;journal;espaces;suivis\n";
        foreach (Db::all(self::ACCOUNT_SELECT . " WHERE $where ORDER BY u.created_at", $args) as $r) {
            $out .= implode(';', array_map($cell, [$r['id'], $r['display_name'], $r['email'], $r['discord_id'] ? 'oui' : '', substr((string) $r['created_at'], 0, 16), substr((string) $r['last_login'], 0, 16),
                $r['beta_tester'] ? 'oui' : '', $r['is_admin'] ? 'oui' : '', $r['tokens'], substr((string) $r['ext_used'], 0, 16), $r['journal'], $r['spaces'], $r['watches']])) . "\n";
        }
        return new Response("\xEF\xBB\xBF" . $out, 200, ['Content-Type' => 'text/csv; charset=utf-8', 'Content-Disposition' => 'attachment; filename="comptes-radar-galactique.csv"', 'Cache-Control' => 'no-store']);
    }

    /** Accès bêta d'un compte : accorder ou retirer (suivi des bugs et téléchargement de l'extension). */
    public function accountBeta(Request $req): Response
    {
        $this->admin();
        if ($r = $this->checkCsrf($req)) {
            return $r;
        }
        $id = (int) $req->str('id');
        $on = $req->str('beta') === '1';
        Db::run('UPDATE app_user SET beta_tester = ? WHERE id = ?', [$on ? 't' : 'f', $id]);
        if (!$on) {
            // Sans cela, une candidature acceptée avec la même adresse redonnerait l'accès à la connexion suivante
            Db::run("UPDATE waitlist SET beta = 'rejected', beta_at = now() WHERE beta = 'approved' AND lower(email) = lower((SELECT email FROM app_user WHERE id = ?))", [$id]);
        }
        Session::flash('ok', $on ? 'Accès bêta accordé.' : 'Accès bêta retiré.');
        $back = (string) ($_SERVER['HTTP_REFERER'] ?? '');
        return Response::redirect(str_contains($back, '/admin/comptes') ? (string) parse_url($back, PHP_URL_PATH) . (parse_url($back, PHP_URL_QUERY) ? '?' . parse_url($back, PHP_URL_QUERY) : '') : '/admin/comptes');
    }

    private const ACCOUNT_SELECT = "SELECT u.id, u.email, u.discord_id, u.display_name, u.is_admin, u.beta_tester, u.created_at, u.last_login,
            (SELECT count(*) FROM api_token t WHERE t.user_id = u.id) AS tokens,
            (SELECT max(t.last_used) FROM api_token t WHERE t.user_id = u.id) AS ext_used,
            (SELECT count(*) FROM journal_entry j WHERE j.user_id = u.id) AS journal,
            (SELECT count(*) FROM space_member m WHERE m.user_id = u.id) AS spaces,
            (SELECT count(*) FROM watch w WHERE w.user_id = u.id) AS watches
        FROM app_user u";

    /** @return array{0: string, 1: array} */
    private static function accountFilter(Request $req): array
    {
        $where = ['TRUE'];
        $args = [];
        $q = trim((string) $req->get('q', ''));
        if ($q !== '') {
            $where[] = "(u.email ILIKE ? OR u.display_name ILIKE ? OR u.discord_id = ? OR u.id::text = ?)";
            $like = '%' . str_replace(['%', '_'], ['\\%', '\\_'], $q) . '%';
            array_push($args, $like, $like, $q, $q);
        }
        $where[] = match ((string) $req->get('filtre', 'tous')) {
            'beta' => 'u.beta_tester',
            'admin' => 'u.is_admin',
            'extension' => 'EXISTS (SELECT 1 FROM api_token t WHERE t.user_id = u.id)',
            'actifs' => "u.last_login > now() - interval '30 days'",
            'nouveaux' => "u.created_at > now() - interval '7 days'",
            'discord' => 'u.discord_id IS NOT NULL',
            default => 'TRUE',
        };
        return [implode(' AND ', $where), $args];
    }

    /** Enregistre les pays suivis : arrête les univers des pays décochés, relance ceux des pays recochés, puis découverte. */
    /** Menus du site activés ou masqués. */
    public function menus(Request $req): Response
    {
        $this->admin();
        if ($r = $this->checkCsrf($req)) {
            return $r;
        }
        $raw = $_POST['m'] ?? [];
        $on = is_array($raw) ? array_flip(array_filter($raw, 'is_string')) : [];
        \Radar\Service\Menus::save(array_map(fn ($k) => isset($on[$k]), array_combine(array_keys(\Radar\Service\Menus::ALL), array_keys(\Radar\Service\Menus::ALL))));
        Session::flash('success', 'Menus enregistrés.');
        return Response::redirect('/admin#menus');
    }

    public function communities(Request $req): Response
    {
        $this->admin();
        if ($r = $this->checkCsrf($req)) {
            return $r;
        }
        $before = Collector::communities();
        if ($req->str('all') === '1') {
            $list = ['all'];
        } else {
            $raw = $_POST['c'] ?? [];
            $list = array_values(array_unique(array_filter(is_array($raw) ? $raw : [], fn ($c) => is_string($c) && preg_match('/^[a-z]{2,3}$/', $c))));
            sort($list);
        }
        if (!$list) {
            Session::flash('error', 'Coche au moins un pays.');
            return Response::redirect('/admin#pays');
        }
        $all = $list === ['all'];
        $codes = array_column(Db::all('SELECT DISTINCT community FROM universe'), 'community');
        $wasOn = fn ($c) => in_array('all', $before, true) || in_array($c, $before, true);
        $isOn = fn ($c) => $all || in_array($c, $list, true);
        $stopped = 0;
        $restarted = 0;
        Db::transaction(function () use ($codes, $wasOn, $isOn, &$stopped, &$restarted) {
            foreach ($codes as $c) {
                if ($wasOn($c) && !$isOn($c)) {
                    $stopped += Db::run("UPDATE universe SET active = FALSE, updated_at = now() WHERE community = ? AND active AND host NOT LIKE 's999-%'", [$c])->rowCount();
                } elseif (!$wasOn($c) && $isOn($c)) {
                    // Univers de ce pays déjà connus : relancés ; ceux que le lobby dit fermés seront arrêtés à la découverte.
                    $restarted += Db::run('UPDATE universe SET active = TRUE, updated_at = now() WHERE community = ? AND NOT active', [$c])->rowCount();
                }
            }
        });
        Db::run("INSERT INTO app_setting (key, value) VALUES ('communities', jsonb_build_object('list', CAST(? AS jsonb)))
                 ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value", [json_encode($list)]);
        Db::run("INSERT INTO app_setting (key, value) VALUES ('sync_requested', jsonb_build_object('at', now()))
                 ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value");
        Session::flash('ok', sprintf('Pays suivis enregistrés. Univers arrêtés : %d, relancés : %d. Les nouveaux univers arrivent dans moins d\'une minute.', $stopped, $restarted));
        return Response::redirect('/admin#pays');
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
        return Response::redirect('/admin#univers');
    }
}
