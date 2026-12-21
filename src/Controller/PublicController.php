<?php
declare(strict_types=1);

namespace Radar\Controller;

use Radar\Core\Db;
use Radar\Core\Request;
use Radar\Core\Response;
use Radar\Core\Session;
use Radar\Core\View;
use Radar\Ogame\Calc;
use Radar\Repo\Stats;
use Radar\Repo\UserRepo;

final class PublicController extends Base
{
    /**
     * Page d'accueil : la vue de l'univers par défaut du visiteur.
     * Ordre : dernier univers consulté (cookie) → univers par défaut choisi dans l'administration
     * → plus grand univers ouvert de la langue du visiteur → plus grand univers ouvert.
     */
    public function home(Request $req): Response
    {
        $u = self::defaultUniverse($req);
        if (!$u) {
            return $this->universes($req);
        }
        View::share('universe', $u);
        return $this->universeView($req, $u, true);
    }

    public static function defaultUniverse(Request $req): ?array
    {
        $cookie = (int) ($req->cookies['rg_uni'] ?? 0);
        if ($cookie > 0 && ($u = Db::one('SELECT * FROM universe WHERE id = ? AND (active OR EXISTS (SELECT 1 FROM player_current c WHERE c.universe_id = universe.id))', [$cookie]))) {
            return $u;
        }
        $def = Db::value("SELECT value->>'id' FROM app_setting WHERE key = 'default_universe'");
        if ($def && ($u = Db::one('SELECT * FROM universe WHERE id = ?', [(int) $def]))) {
            return $u;
        }
        $biggest = "SELECT u.* FROM universe u WHERE u.active %s ORDER BY (SELECT count(*) FROM player_current c WHERE c.universe_id = u.id) DESC, u.number DESC LIMIT 1";
        $lang = \Radar\Core\I18n::locale();
        return Db::one(sprintf($biggest, 'AND u.community = ?'), [$lang]) ?? Db::one(sprintf($biggest, ''));
    }

    /**
     * Choix de l'univers : un pays à la fois (celui du visiteur par défaut, d'après son adresse IP),
     * les autres dans la barre des pays. Filtres et tri se font dans le navigateur.
     */
    public function universes(Request $req): Response
    {
        $cards = Stats::universeCards();
        $byCountry = [];
        foreach ($cards as $c) {
            $byCountry[$c['community']][] = $c;
        }
        $codes = array_keys($byCountry);
        $detected = \Radar\Service\Geo::community($req, $codes);
        $asked = strtolower((string) $req->get('pays', ''));
        $cookie = strtolower((string) ($req->cookies['rg_pays'] ?? ''));
        $res = null;
        if ($asked !== '' && ($asked === 'tous' || isset($byCountry[$asked]))) {
            $selected = $asked;
            $res = 'set';
        } elseif ($cookie !== '' && ($cookie === 'tous' || isset($byCountry[$cookie]))) {
            $selected = $cookie;
        } else {
            $selected = $detected ?? ($codes[0] ?? 'tous');
        }
        // Barre des pays : le pays du visiteur d'abord, puis par nombre d'univers.
        $countries = [];
        foreach ($byCountry as $code => $list) {
            $countries[] = ['code' => $code, 'name' => \Radar\Ogame\Communities::name($code), 'hue' => \Radar\Ogame\Communities::hue($code),
                'count' => count($list), 'online' => array_sum(array_map(fn ($u) => (int) $u['players_online'], $list))];
        }
        usort($countries, fn ($a, $b) => [$b['code'] === $detected, $b['count'], $a['name']] <=> [$a['code'] === $detected, $a['count'], $b['name']]);
        $shown = $selected === 'tous' ? $cards : ($byCountry[$selected] ?? []);
        if ($res === 'set' && PHP_SAPI !== 'cli' && !headers_sent()) {
            setcookie('rg_pays', $selected, ['expires' => time() + 365 * 86400, 'path' => '/', 'samesite' => 'Lax',
                'secure' => str_starts_with(\Radar\Core\Config::appUrl(), 'https://'), 'httponly' => true]);
        }
        return $this->page('universes', [
            'cards' => $shown, 'countries' => $countries, 'selected' => $selected, 'detected' => $detected,
            'totals' => [
                'universes' => count($shown),
                'players' => array_sum(array_map(fn ($u) => max((int) $u['players'], (int) $u['lobby_players']), $shown)),
                'online' => array_sum(array_map(fn ($u) => (int) $u['players_online'], $shown)),
                'events' => array_sum(array_map(fn ($u) => (int) $u['events_24h'], $shown)),
                'countries' => count($countries),
            ],
            'title' => 'Choisis ton univers',
        ]);
    }

    public function universe(Request $req): Response
    {
        $u = $this->universeOr404($req) ?? throw new NotFound();
        return $this->universeView($req, $u, false);
    }

    /**
     * Vue par défaut d'un univers : chiffres, classement top et baisses (onglets), Top 10, puis les mouvements.
     */
    private function universeView(Request $req, array $u, bool $isHome): Response
    {
        $uid = (int) $u['id'];
        $kind = $req->get('qui') === 'alliances' ? 'alliance' : 'player';
        $cat = (string) $req->get('cat', 'total');
        $cat = isset(Stats::CATEGORIES[$cat]) ? $cat : 'total';
        $period = (string) $req->get('periode', '24h');
        $period = isset(Stats::PERIODS[$period]) ? $period : '24h';
        $n = (int) $req->get('n', 10) === 25 ? 25 : 10;
        $mv = ['u' => $u, 'kind' => $kind, 'cat' => $cat, 'period' => $period, 'n' => $n, 'movers' => Stats::movers($uid, $kind, $cat, $period, $n)];
        $mv['race'] = self::raceChart($uid, $kind, $cat, $period);
        if ($req->get('partial') === 'classement') {
            return Response::html(View::partial('partials/movers', $mv));
        }
        $hours = ['7j' => 168, '30j' => 720][(string) $req->get('actus', '')] ?? 24;
        $lists = [];
        foreach ([self::NEWS_PLAYERS, self::NEWS_ALLIANCES] as $groups) {
            foreach ($groups as $key => [, $types]) {
                $lists[$key] = Stats::events(['universe_id' => $uid, 'types' => $types, 'hours' => $hours], 12);
            }
        }
        foreach (array_keys(self::NEWS_GALAXY) as $t) {
            $lists[$t] = Stats::events(['universe_id' => $uid, 'types' => [$t], 'hours' => 168], 12);
        }
        $mv['activity'] = Stats::eventsPerDay($uid, 30, [
            'Joueurs' => array_merge(...array_column(self::NEWS_PLAYERS, 1)),
            'Alliances' => array_merge(...array_column(self::NEWS_ALLIANCES, 1)),
            'Galaxie' => array_keys(self::NEWS_GALAXY),
        ]);
        return $this->page('universe', $mv + [
            'isHome' => $isHome,
            'stats' => Stats::universeStats($uid),
            'top' => Stats::ranking($uid, 'player', 'total', 1, 10)['rows'],
            'topAlliances' => Stats::ranking($uid, 'alliance', 'total', 1, 5)['rows'],
            'lists' => $lists, 'hours' => $hours,
            'counts' => Stats::eventCounts($uid, $hours), 'galaxyCounts' => Stats::eventCounts($uid, 168),
            'title' => $isHome ? '' : $u['name'],
        ]);
    }

    public function search(Request $req): Response
    {
        $u = $this->universeOr404($req) ?? throw new NotFound();
        if ($r = $this->limit($req, 'search', 60, 60)) {
            return $r;
        }
        $q = $req->str('q', '', 60);
        $res = Stats::search((int) $u['id'], $q);
        // Un seul résultat exact : on va directement à la fiche.
        if (count($res['players']) === 1 && !$res['alliances'] && !$res['planets'] && !$req->isHtmx()) {
            return Response::redirect('/u/' . $u['id'] . '/joueur/' . $res['players'][0]['id'], 302);
        }
        return $this->page('search', ['u' => $u, 'q' => $q, 'res' => $res, 'title' => 'Recherche']);
    }

    public function ranking(Request $req): Response
    {
        $u = $this->universeOr404($req) ?? throw new NotFound();
        $kind = $req->get('type') === 'alliances' ? 'alliance' : 'player';
        $cat = (string) $req->get('cat', 'total');
        $page = max(1, $req->int('page', 1));
        $status = (string) $req->get('statut', '');
        $data = Stats::ranking((int) $u['id'], $kind, $cat, $page, 100, $status);
        return $this->page('ranking', ['u' => $u, 'kind' => $kind, 'data' => $data, 'page' => $page, 'status' => $status, 'title' => 'Classement']);
    }

    public function player(Request $req): Response
    {
        $u = $this->universeOr404($req) ?? throw new NotFound();
        $p = Stats::player((int) $u['id'], (int) $req->params['id']) ?? throw new NotFound('Joueur introuvable');
        $user = Session::user();
        return $this->page('player', [
            'u' => $u,
            'p' => $p,
            'count' => Stats::playerCount((int) $u['id']),
            'planets' => Stats::planets((int) $p['id']),
            'events' => Stats::events(['player_id' => (int) $p['id']], 15),
            'names' => Stats::nameHistory((int) $p['id']),
            'memberships' => Stats::memberships((int) $p['id']),
            'activity' => Stats::activity((int) $p['id']),
            'watching' => $user ? (new UserRepo())->isWatching((int) $user['id'], (int) $p['id'], null) : false,
            'title' => $p['name'],
        ]);
    }

    public function alliance(Request $req): Response
    {
        $u = $this->universeOr404($req) ?? throw new NotFound();
        $a = Stats::alliance((int) $u['id'], (int) $req->params['id']) ?? throw new NotFound('Alliance introuvable');
        $user = Session::user();
        return $this->page('alliance', [
            'u' => $u,
            'a' => $a,
            'members' => Stats::allianceMembers((int) $a['id']),
            'share' => Stats::allianceGalaxyShare((int) $a['id']),
            'events' => Stats::events(['alliance_id' => (int) $a['id']], 20),
            'watching' => $user ? (new UserRepo())->isWatching((int) $user['id'], null, (int) $a['id']) : false,
            'title' => '[' . $a['tag'] . '] ' . $a['name'],
        ]);
    }

    public function galaxy(Request $req): Response
    {
        $u = $this->universeOr404($req) ?? throw new NotFound();
        $g = max(1, min((int) $u['galaxies'], $req->int('g', 1)));
        return $this->page('galaxy', ['u' => $u, 'g' => $g, 'title' => 'Galaxie ' . $g]);
    }

    public function radar(Request $req): Response
    {
        $u = $this->universeOr404($req) ?? throw new NotFound();
        $from = Calc::coords($req->str('depuis', '', 12));
        $range = max(1, min(200, $req->int('portee', 30)));
        $speed = max(100, min(1_000_000, $req->int('vitesse', 12000)));
        $pct = max(10, min(100, $req->int('pct', 100)));
        $long = $req->get('longue') !== '0';
        $rows = [];
        if ($from) {
            if ($r = $this->limit($req, 'radar', 30, 60)) {
                return $r;
            }
            $rows = Stats::radar($u, $from, $range, $speed, $pct, $long);
        }
        return $this->page('radar', ['u' => $u, 'from' => $from, 'range' => $range, 'speed' => $speed, 'pct' => $pct, 'long' => $long, 'rows' => $rows, 'title' => 'Radar de cibles']);
    }

    /** Groupes de la page Actualités : onglet => [titre, types d'événements]. */
    public const NEWS_PLAYERS = [
        'statut' => ['Statut', ['became_inactive', 'became_active', 'vacation_on', 'vacation_off']],
        'nouveaux' => ['Nouveaux', ['player_new']],
        'pseudos' => ['Pseudos', ['name_change']],
        'bans' => ['Bannis', ['banned', 'unbanned', 'outlaw']],
        'pertes' => ['Pertes de flotte', ['fleet_loss']],
        'paliers' => ['Paliers', ['rank_milestone']],
        'supprimes' => ['Supprimés', ['player_deleted']],
    ];
    public const NEWS_ALLIANCES = [
        'transferts' => ['Transferts', ['alliance_join', 'alliance_leave']],
        'nouvelles' => ['Nouvelles', ['alliance_new']],
        'renommees' => ['Renommées', ['alliance_rename']],
        'dissoutes' => ['Dissoutes', ['alliance_dissolved']],
        'recrutement' => ['Recrutement', ['alliance_recruitment']],
    ];
    public const NEWS_GALAXY = [
        'planet_new' => 'Nouvelles planètes', 'moon_new' => 'Nouvelles lunes', 'planet_relocated' => 'Planètes déplacées',
        'planet_destroyed' => 'Planètes disparues', 'moon_destroyed' => 'Lunes détruites',
    ];

    /**
     * Actualités : classement des progressions et baisses (joueurs ou alliances, par période et catégorie),
     * puis les mouvements par typologie. ?type=… affiche la liste complète d'un type.
     */
    public const PALETTE = ['#F5B544', '#5CC8FF', '#A78BFA', '#34D399', '#F472B6', '#FB923C'];

    /** Courbes des 5 premiers de la catégorie sur la période (« course en tête »). */
    private static function raceChart(int $uid, string $kind, string $cat, string $period): array
    {
        $leaders = Stats::ranking($uid, $kind, $cat, 1, 5)['rows'];
        $series = Stats::multiSeries($kind, array_column($leaders, 'id'), $cat, $period);
        $out = [];
        foreach ($leaders as $i => $r) {
            $name = $kind === 'alliance' ? '[' . $r['tag'] . ']' : $r['name'];
            $out[] = ['name' => $name, 'color' => self::PALETTE[$i % 6], 'points' => $series[(int) $r['id']] ?? []];
        }
        return ['range' => $period, 'series' => $out];
    }

    /** /actualites?type=… : liste complète d'un type d'événement. Sans type : la vue de l'univers, qui contient les actualités. */
    public function events(Request $req): Response
    {
        $u = $this->universeOr404($req) ?? throw new NotFound();
        $type = preg_replace('/[^a-z_]/', '', (string) $req->get('type', ''));
        if ($type === '') {
            $q = $req->query;
            unset($q['type']);
            return Response::redirect('/u/' . (int) $u['id'] . ($q ? '?' . http_build_query($q) : '') . '#mouvements', 301);
        }
        $events = Stats::events(['universe_id' => (int) $u['id'], 'types' => [$type]], 300);
        return $this->page('events_list', ['u' => $u, 'events' => $events, 'type' => $type, 'title' => 'Actualités']);
    }

    public function servers(Request $req): Response
    {
        return $this->page('servers', ['universes' => Stats::universes(true), 'title' => 'Serveurs']);
    }

    public function reports(Request $req): Response
    {
        return $this->page('reports', ['reports' => Stats::publicReports(), 'title' => 'Rapports publics']);
    }

    public function report(Request $req): Response
    {
        $r = Db::one(
            'SELECT r.*, u.name AS universe_name FROM report r LEFT JOIN universe u ON u.id = r.universe_id WHERE r.public_id = ?',
            [(string) $req->params['pid']]
        ) ?? throw new NotFound('Rapport introuvable');
        if (!$r['is_public']) {
            $user = Session::user();
            $member = $user && $r['space_id'] && Db::value('SELECT 1 FROM space_member WHERE space_id = ? AND user_id = ?', [(int) $r['space_id'], (int) $user['id']]);
            if (!$member) {
                throw new NotFound('Rapport introuvable');
            }
        }
        $r['data'] = json_decode($r['data'], true) ?: [];
        return $this->page('report', ['r' => $r, 'title' => $r['title'] ?: 'Rapport']);
    }

    public function status(Request $req): Response
    {
        $rows = Db::all(
            "SELECT u.id, u.host, u.name, u.active, f.file, f.last_fetch, f.last_status, f.last_error, f.api_timestamp
             FROM universe u LEFT JOIN fetch_state f ON f.universe_id = u.id AND f.file IN ('players.xml', 'universe.xml', 'highscore.xml?1/0')
             ORDER BY u.community, u.number, f.file"
        );
        $pending = (int) Db::value("SELECT count(*) FROM notification WHERE status = 'pending'");
        return $this->page('status', ['rows' => $rows, 'pending' => $pending, 'title' => 'Statut']);
    }

    public function legal(Request $req): Response
    {
        return $this->page('legal', ['title' => 'Mentions et données']);
    }
}
