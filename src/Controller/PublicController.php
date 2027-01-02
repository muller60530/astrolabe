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
        // Lien de l'extension : /univers?host=s285-fr.ogame.gameforge.com&p=classement → la page de cet univers
        if ($req->str('host') !== '') {
            $uid = (int) Db::value('SELECT id FROM universe WHERE host = ?', [$req->str('host')]);
            $p = $req->str('p');
            if ($uid) {
                return Response::redirect(ub($uid, in_array($p, ['classement', 'radar', 'galaxie', 'comparer', 'territoires'], true) ? '/' . $p : ''));
            }
        }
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
        $battles = Stats::battles($uid, 24);
        $rising = Stats::risingStars($uid, 5);
        $counts24 = Stats::eventCounts($uid, 24);
        $mv['battles'] = array_slice($battles, 0, 8);
        $mv['rising'] = $rising;
        $mv['viewed'] = Stats::mostViewed($uid);
        $mv['overtakes'] = array_slice(Stats::overtakes($uid, 'player', 100, 30), 0, 6);
        $mv['briefing'] = self::briefing($uid, $battles, $rising, $counts24, Stats::eventCounts($uid, 168));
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
            'counts' => Stats::eventCounts($uid, $hours), 'galaxyCounts' => Stats::eventCounts($uid, 168), 'weekMap' => Stats::weeklyMap($uid),
            'title' => $isHome ? '' : $u['name'],
        ]);
    }

    /** /u/123/… → /fr/dawn/… (301), en gardant la suite de l'adresse et les paramètres. */
    public function legacy(Request $req): Response
    {
        $u = Stats::universe((int) $req->params['uid']) ?? throw new NotFound();
        $rest = isset($req->params['rest']) ? '/' . $req->params['rest'] : '';
        $q = $req->query;
        // Anciennes formes : /galaxie?g=6&s=50 et /radar?depuis=6:50:8
        if ($rest === '/galaxie' && isset($q['g'])) {
            $rest .= '/' . (int) $q['g'] . (isset($q['s']) ? '/' . (int) $q['s'] : '');
            unset($q['g'], $q['s']);
        }
        if ($rest === '/radar' && isset($q['depuis'])) {
            return $this->radarRedirect($u, $q);
        }
        return Response::redirect(ub($u, $rest) . ($q ? '?' . http_build_query($q) : ''), 301);
    }

    /** Réglages du radar par défaut : absents de l'adresse. */
    private const RADAR_DEFAULTS = ['portee' => '30', 'vitesse' => '12000', 'pct' => '100', 'longue' => '1', 'eco' => '0', 'defense' => '1'];

    private function radarRedirect(array $u, array $q): Response
    {
        $from = Calc::coords((string) ($q['depuis'] ?? ''));
        unset($q['depuis']);
        foreach (self::RADAR_DEFAULTS as $k => $v) {
            if (isset($q[$k]) && (string) $q[$k] === $v) {
                unset($q[$k]);
            }
        }
        $path = ub($u, '/radar' . ($from ? '/' . implode(':', $from) : ''));
        return Response::redirect($path . ($q ? '?' . http_build_query($q) : ''), 301);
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
            return Response::redirect(ub($u, '/joueur/' . $res['players'][0]['id']), 302);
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
        $q = $req->str('q', '', 40);
        $ally = $req->str('alliance', '', 12);
        $data = Stats::ranking((int) $u['id'], $kind, $cat, $page, 100, $status, $q, $ally);
        return $this->page('ranking', ['u' => $u, 'kind' => $kind, 'data' => $data, 'page' => $page, 'status' => $status, 'q' => $q, 'ally' => $ally, 'title' => 'Classement']);
    }

    public function player(Request $req): Response
    {
        $u = $this->universeOr404($req) ?? throw new NotFound();
        $p = Stats::player((int) $u['id'], (int) $req->params['id']) ?? throw new NotFound('Joueur introuvable');
        // Compteur de visites (anonyme), sans les robots d'indexation.
        if (!preg_match('/bot|crawl|spider|slurp|preview|monitor/i', (string) ($req->server['HTTP_USER_AGENT'] ?? 'bot'))) {
            Db::run("INSERT INTO player_view (player_id, universe_id, day, n) VALUES (?, ?, current_date, 1)
                     ON CONFLICT (player_id, day) DO UPDATE SET n = player_view.n + 1", [(int) $p['id'], (int) $u['id']]);
        }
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
            'refs' => Stats::refs('player', (int) $p['id']),
            'activeDays' => Stats::activeDays((int) $p['id']),
            'world' => $p['total'] !== null ? Stats::worldRank((int) $p['total']) : null,
            'relocations' => (int) Db::value("SELECT count(*) FROM event WHERE player_id = ? AND type = 'planet_relocated'", [(int) $p['id']]),
            'history' => Stats::history('player', (int) $p['id']),
            'breakdown' => Stats::hourlyBreakdown('player', (int) $p['id'], 168),
            'watching' => $user ? (new UserRepo())->isWatching((int) $user['id'], (int) $p['id'], null) : false,
            'title' => $p['name'],
        ]);
    }

    /**
     * Comparateur : jusqu'à 6 joueurs (ou alliances), courbes sur la période, profil radar par catégorie
     * et tableau des scores. ?ids=1,2,3 ; ?ajout=pseudo ajoute un joueur par son nom.
     */
    public function compare(Request $req): Response
    {
        $u = $this->universeOr404($req) ?? throw new NotFound();
        $uid = (int) $u['id'];
        $kind = $req->get('qui') === 'alliances' ? 'alliance' : 'player';
        $ids = array_values(array_unique(array_filter(array_map('intval', explode(',', (string) $req->get('ids', ''))))));
        $add = trim((string) $req->get('ajout', ''));
        $notFound = null;
        if ($add !== '') {
            $found = $kind === 'alliance'
                ? Db::value("SELECT id FROM alliance WHERE universe_id = ? AND deleted_at IS NULL AND (lower(tag) = lower(?) OR lower(name) = lower(?)) LIMIT 1", [$uid, $add, $add])
                    ?? Db::value("SELECT id FROM alliance WHERE universe_id = ? AND deleted_at IS NULL AND (lower(tag) LIKE lower(?) OR lower(name) LIKE lower(?)) ORDER BY id LIMIT 1", [$uid, $add . '%', $add . '%'])
                : Db::value("SELECT id FROM player WHERE universe_id = ? AND deleted_at IS NULL AND lower(name) = lower(?) LIMIT 1", [$uid, $add])
                    ?? Db::value("SELECT id FROM player WHERE universe_id = ? AND deleted_at IS NULL AND lower(name) LIKE lower(?) ORDER BY length(name) LIMIT 1", [$uid, $add . '%']);
            if ($found) {
                $ids[] = (int) $found;
                $q = ['ids' => implode(',', array_unique($ids))] + ($kind === 'alliance' ? ['qui' => 'alliances'] : []);
                foreach (['cat', 'periode'] as $k) {
                    if ($req->get($k)) {
                        $q[$k] = (string) $req->get($k);
                    }
                }
                return Response::redirect(ub($uid, '/comparer?' . http_build_query($q)), 303);
            }
            $notFound = $add;
        }
        $ids = array_slice($ids, 0, 6);
        $cat = (string) $req->get('cat', 'total');
        $cat = isset(Stats::CATEGORIES[$cat]) ? $cat : 'total';
        $period = (string) $req->get('periode', '30j');
        $period = isset(Stats::PERIODS[$period]) || $period === 'tout' ? $period : '30j';
        $rows = [];
        if ($ids) {
            $rows = $kind === 'alliance'
                ? Db::all("SELECT e.id, '[' || e.tag || '] ' || e.name AS name, e.tag, c.* FROM alliance e JOIN alliance_current c ON c.alliance_id = e.id
                           WHERE e.universe_id = ? AND e.id = ANY (CAST(? AS bigint[]))", [$uid, '{' . implode(',', $ids) . '}'])
                : Db::all("SELECT e.id, e.name, a.tag, e.status, c.* , (SELECT count(*) FROM planet pl WHERE pl.player_id = e.id AND pl.deleted_at IS NULL) AS planets
                           FROM player e JOIN player_current c ON c.player_id = e.id LEFT JOIN alliance a ON a.id = e.alliance_id
                           WHERE e.universe_id = ? AND e.id = ANY (CAST(? AS bigint[]))", [$uid, '{' . implode(',', $ids) . '}']);
            $order = array_flip($ids);
            usort($rows, fn ($a, $b) => $order[(int) $a['id']] <=> $order[(int) $b['id']]);
            foreach ($rows as $i => &$r) {
                $r['color'] = self::PALETTE[$i % 6];
            }
            unset($r);
        }
        $series = Stats::multiSeries($kind, array_column($rows, 'id'), $cat, $period);
        $total = $kind === 'alliance' ? (int) Db::value('SELECT count(*) FROM alliance_current WHERE universe_id = ?', [$uid]) : Stats::playerCount($uid);
        return $this->page('compare', [
            'u' => $u, 'kind' => $kind, 'rows' => $rows, 'ids' => array_column($rows, 'id'), 'cat' => $cat, 'period' => $period,
            'total' => max(1, $total), 'notFound' => $notFound,
            'chart' => ['range' => $period, 'toggle' => true, 'series' => array_map(fn ($r) => [
                'name' => $kind === 'alliance' ? '[' . $r['tag'] . ']' : $r['name'], 'color' => $r['color'], 'points' => $series[(int) $r['id']] ?? []], $rows)],
            'title' => 'Comparer',
        ]);
    }

    /** Carte des territoires : alliance dominante par tranche de 5 systèmes, galaxie par galaxie. */
    public function territories(Request $req): Response
    {
        $u = $this->universeOr404($req) ?? throw new NotFound();
        $t = Stats::territories((int) $u['id'], 5);
        $colors = ['#F5B544', '#5CC8FF', '#A78BFA', '#34D399', '#F472B6', '#FB923C', '#60A5FA', '#2DD4BF', '#FACC15', '#E879F9', '#F87171', '#A3E635'];
        $i = 0;
        foreach ($t['alliances'] as $id => &$a) {
            $a['color'] = $colors[$i++ % 12];
        }
        unset($a);
        return $this->page('territories', ['u' => $u, 'cells' => $t['cells'], 'alliances' => $t['alliances'],
            'focus' => (int) $req->get('alliance', 0), 'title' => 'Territoires']);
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
            'movers' => Stats::allianceMovers((int) $a['id']),
            'share' => Stats::allianceGalaxyShare((int) $a['id']),
            'events' => Stats::events(['alliance_id' => (int) $a['id']], 20),
            'refs' => Stats::refs('alliance', (int) $a['id']),
            'history' => Stats::history('alliance', (int) $a['id']),
            'breakdown' => Stats::hourlyBreakdown('alliance', (int) $a['id'], 168),
            'watching' => $user ? (new UserRepo())->isWatching((int) $user['id'], null, (int) $a['id']) : false,
            'title' => '[' . $a['tag'] . '] ' . $a['name'],
        ]);
    }

    /** Top et flop du jour de l'alliance, en image PNG (Discord, forum), mise en cache 10 minutes. */
    public function allianceTopFlop(Request $req): Response
    {
        $u = $this->universeOr404($req) ?? throw new NotFound();
        $a = Stats::alliance((int) $u['id'], (int) $req->params['id']) ?? throw new NotFound('Alliance introuvable');
        if (!\Radar\Service\TopFlopCard::available()) {
            return Response::notFound('Images indisponibles sur ce serveur');
        }
        $lang = \Radar\Core\I18n::locale();
        $png = \Radar\Core\Cache::remember('al_topflop_' . (int) $a['id'] . '_' . $lang, 600, function () use ($a, $u, $lang): string {
            $cats = [];
            foreach (Stats::allianceMovers((int) $a['id']) as $ck => $rows) {
                $up = array_values(array_filter($rows, fn ($r) => (float) $r['delta'] > 0));
                $down = array_reverse(array_values(array_filter($rows, fn ($r) => (float) $r['delta'] < 0)));
                $cats[] = ['label' => Stats::CATEGORIES[$ck] ?? $ck, 'top' => array_slice($up, 0, 3), 'flop' => array_slice($down, 0, 3)];
            }
            return base64_encode((new \Radar\Service\TopFlopCard())->render(['lang' => $lang, 'tag' => $a['tag'], 'name' => $a['name'], 'universe' => $u['name'],
                'date' => (new \DateTimeImmutable('now', new \DateTimeZone('Europe/Paris')))->format('d/m/Y H:i'), 'cats' => $cats]));
        });
        return new Response((string) base64_decode($png), 200, ['Content-Type' => 'image/png', 'Cache-Control' => 'public, max-age=600']);
    }

    public function galaxy(Request $req): Response
    {
        $u = $this->universeOr404($req) ?? throw new NotFound();
        if ($req->get('g') !== null) {
            $q = $req->query;
            $path = '/galaxie/' . (int) $q['g'] . (isset($q['s']) ? '/' . (int) $q['s'] : '');
            unset($q['g'], $q['s']);
            return Response::redirect(ub($u, $path) . ($q ? '?' . http_build_query($q) : ''), 301);
        }
        $g = max(1, min((int) $u['galaxies'], (int) ($req->params['g'] ?? 1)));
        $s = max(1, min((int) $u['systems'], (int) ($req->params['s'] ?? 1)));
        return $this->page('galaxy', ['u' => $u, 'g' => $g, 's' => $s, 'title' => 'Galaxie ' . $g]);
    }

    public function radar(Request $req): Response
    {
        $u = $this->universeOr404($req) ?? throw new NotFound();
        // Formulaire envoyé sans JavaScript (?depuis=…) : on passe à l'adresse lisible.
        if ($req->get('depuis') !== null) {
            return $this->radarRedirect($u, $req->query);
        }
        $from = Calc::coords((string) ($req->params['from'] ?? ''));
        $range = max(1, min(200, $req->int('portee', 30)));
        $speed = max(100, min(1_000_000, $req->int('vitesse', 12000)));
        $pct = max(10, min(100, $req->int('pct', 100)));
        $long = $req->get('longue') !== '0';
        $minEco = max(0, $req->int('eco', 0));          // points d'économie par planète au minimum
        $undef = $req->get('defense') === '0';          // sans défense uniquement
        $rows = [];
        if ($from) {
            if ($r = $this->limit($req, 'radar', 30, 60)) {
                return $r;
            }
            $rows = Stats::radar($u, $from, $range, $speed, $pct, $long);
            if ($minEco > 0 || $undef) {
                $rows = array_values(array_filter($rows, fn ($r) => (float) $r['potential'] >= $minEco && (!$undef || (int) $r['military'] === 0)));
            }
            // Export CSV des cibles (liste de farm)
            if ($req->get('format') === 'csv') {
                $out = fopen('php://temp', 'w+');
                fputcsv($out, ['coords', 'joueur', 'alliance', 'statut', 'lune', 'pts_eco_planete', 'pts_militaires', 'duree_s', 'inactif_depuis'], ';');
                foreach ($rows as $r) {
                    fputcsv($out, [$r['galaxy'] . ':' . $r['system'] . ':' . $r['position'], $r['player'], $r['tag'] ?? '', $r['status'], $r['moon'] ? 'oui' : 'non',
                        (int) $r['potential'], (int) $r['military'], (int) $r['duration'], $r['inactive_since'] ?? ''], ';');
                }
                rewind($out);
                return new Response("\xEF\xBB\xBF" . stream_get_contents($out), 200, ['Content-Type' => 'text/csv; charset=utf-8',
                    'Content-Disposition' => 'attachment; filename="cibles-' . implode('-', $from) . '.csv"', 'Cache-Control' => 'no-store']);
            }
            $best = max(1e-9, max(array_column($rows, 'score') ?: [0]));
            foreach ($rows as &$r) {
                $r['rel'] = (int) round(100 * $r['score'] / $best);
            }
            unset($r);
        }
        return $this->page('radar', ['u' => $u, 'from' => $from, 'range' => $range, 'speed' => $speed, 'pct' => $pct, 'long' => $long, 'minEco' => $minEco, 'undef' => $undef, 'rows' => $rows, 'title' => 'Radar de cibles']);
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

    /**
     * Le briefing : 3 à 5 faits marquants du jour, tirés des données (aucun texte généré).
     * Chaque fait : ['kind' => up|down|ally|fight|rocket|info, 'who' => [lien, nom]|null, 'text' => phrase fixe, 'value' => chiffre].
     */
    private static function briefing(int $uid, array $battles, array $rising, array $c24, array $c7): array
    {
        $b = ub($uid);
        $out = [];
        $pm = Stats::movers($uid, 'player', 'total', '24h', 5);
        if ($t = $pm['top'][0] ?? null) {
            $out[] = ['kind' => 'up', 'who' => [$b . '/joueur/' . $t['id'], $t['name']], 'text' => 'signe la plus forte progression du jour :',
                'value' => nfs($t['delta']) . ' points' . ($t['pct'] !== null ? ' (' . nfs(round((float) $t['pct'])) . \Radar\Core\I18n::numbers()['pct'] . ')' : '')];
        }
        $am = Stats::movers($uid, 'alliance', 'total', '24h', 5);
        if ($t = $am['top'][0] ?? null) {
            $out[] = ['kind' => 'ally', 'who' => [$b . '/alliance/' . $t['id'], '[' . $t['tag'] . ']'], 'text' => 'est l\'alliance qui progresse le plus :', 'value' => nfs($t['delta']) . ' points'];
        }
        $big = null;
        foreach ($battles as $x) {
            if ($x['attacker'] && ($big === null || $x['value'] > $big['value'])) {
                $big = $x;
            }
        }
        if ($big) {
            $out[] = ['kind' => 'fight', 'who' => [$b . '/joueur/' . $big['attacker']['id'], $big['attacker']['name']], 'text' => 'a probablement remporté le plus gros combat, contre',
                'who2' => [$b . '/joueur/' . $big['defender']['id'], $big['defender']['name']], 'value' => '≈ ' . short($big['value'] * 1000) . ' de ressources détruites (' . nf((int) $big['value']) . ' points militaires)'];
        } elseif ($t = $pm['flop'][0] ?? null) {
            $out[] = ['kind' => 'down', 'who' => [$b . '/joueur/' . $t['id'], $t['name']], 'text' => 'accuse la plus forte baisse du jour :', 'value' => nfs($t['delta']) . ' points'];
        }
        if ($r = $rising[0] ?? null) {
            $out[] = ['kind' => 'rocket', 'who' => [$b . '/joueur/' . $r['id'], $r['name']], 'text' => 'est la fusée de la semaine :', 'value' => nfs(round((float) $r['pct'])) . ' % en 7 jours'];
        }
        $in = $c24['became_inactive'] ?? 0;
        $back = $c24['became_active'] ?? 0;
        $moons = $c7['moon_new'] ?? 0;
        if ($in || $back || $moons) {
            $out[] = ['kind' => 'info', 'who' => null, 'text' => 'Aujourd\'hui :', 'value' => sprintf('%d passages inactifs, %d retours · %d nouvelles lunes en 7 jours', $in, $back, $moons)];
        }
        return $out;
    }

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
            return Response::redirect(ub($u) . ($q ? '?' . http_build_query($q) : '') . '#mouvements', 301);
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
        // Non public : accessible par lien, sauf les rapports d'un espace d'alliance, réservés à ses membres.
        if (!$r['is_public'] && $r['space_id']) {
            $user = Session::user();
            $member = $user && $r['space_id'] && Db::value('SELECT 1 FROM space_member WHERE space_id = ? AND user_id = ?', [(int) $r['space_id'], (int) $user['id']]);
            if (!$member) {
                throw new NotFound('Rapport introuvable');
            }
        }
        $r['data'] = json_decode($r['data'], true) ?: [];
        $hasImage = (bool) Db::value('SELECT image IS NOT NULL FROM report WHERE id = ?', [(int) $r['id']]);
        unset($r['image'], $r['owner_hash']);
        $ua = (string) ($req->header('User-Agent') ?? '');
        if ($ua !== '' && !preg_match('/bot|crawl|spider|preview|discord|slack|telegram|whatsapp|facebook/i', $ua)) {
            Db::run('UPDATE report SET views = views + 1 WHERE id = ?', [(int) $r['id']]);
        }
        if ($r['kind'] === 'combat' && isset($r['data']['battle'])) {
            $url = \Radar\Core\Config::appUrl() . '/r/' . $r['public_id'];
            return $this->page('report_combat', ['r' => $r, 'title' => $r['title'] ?: 'Rapport de combat', 'hasImage' => $hasImage,
                'meta' => ['og:title' => $r['title'] ?: 'Rapport de combat', 'og:type' => 'article', 'og:url' => $url,
                    'og:description' => 'Rapport de combat OGame mis en forme par Radar Galactique.',
                    'og:image' => $hasImage ? $url . '/image.png' : null, 'twitter:card' => $hasImage ? 'summary_large_image' : 'summary']]);
        }
        return $this->page('report', ['r' => $r, 'title' => $r['title'] ?: 'Rapport']);
    }

    /** Image d'aperçu d'un combat partagé (sert aussi d'aperçu dans Discord). */
    public function reportImage(Request $req): Response
    {
        $st = Db::pdo()->prepare('SELECT image FROM report WHERE public_id = ? AND image IS NOT NULL');
        $st->execute([(string) $req->params['pid']]);
        $img = $st->fetchColumn();
        if ($img === false || $img === null) {
            throw new NotFound('Image introuvable');
        }
        $bin = is_resource($img) ? stream_get_contents($img) : (string) $img;
        return new Response($bin, 200, ['Content-Type' => 'image/png', 'Cache-Control' => 'public, max-age=31536000, immutable']);
    }

    /** Statut de la collecte : une ligne par univers, avec la prochaine publication attendue de chaque fichier. */
    public function status(Request $req): Response
    {
        $rows = Db::all(
            "SELECT u.id, u.host, u.name, u.community, u.number, u.active, f.file, f.last_fetch, f.last_status, f.last_error, f.api_timestamp
             FROM universe u LEFT JOIN fetch_state f ON f.universe_id = u.id AND f.file IN ('players.xml', 'universe.xml', 'highscore.xml?1/0')
             WHERE u.active OR f.file IS NOT NULL
             ORDER BY u.community, u.number, f.file"
        );
        $unis = [];
        foreach ($rows as $r) {
            $id = (int) $r['id'];
            $unis[$id] ??= ['u' => $r, 'files' => []];
            if ($r['file']) {
                $key = ['highscore.xml?1/0' => 'highscore', 'players.xml' => 'players', 'universe.xml' => 'universe'][$r['file']];
                $refresh = \Radar\Collector\Collector::GAME_REFRESH[$key === 'highscore' ? 'highscore.xml' : $r['file']];
                $r['next'] = $r['api_timestamp'] ? (int) $r['api_timestamp'] + $refresh : null;
                $unis[$id]['files'][$key] = $r;
            }
        }
        $pending = (int) Db::value("SELECT count(*) FROM notification WHERE status = 'pending'");
        return $this->page('status', ['unis' => $unis, 'pending' => $pending, 'title' => 'Statut']);
    }

    public function legal(Request $req): Response
    {
        return $this->page('legal', ['title' => 'Mentions et données']);
    }
}
