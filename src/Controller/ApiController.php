<?php
declare(strict_types=1);

namespace Radar\Controller;

use Radar\Collector\EventWriter;
use Radar\Core\Db;
use Radar\Core\Request;
use Radar\Core\Response;
use Radar\Ogame\Calc;
use Radar\Repo\SpaceRepo;
use Radar\Repo\Stats;
use Radar\Repo\UserRepo;
use Radar\Service\Notifier;
use Radar\Service\ReportApi;
use Radar\Service\ReportApiError;
use Radar\Core\Session;

/**
 * API JSON v1 : lecture publique (limitée en débit) et endpoints authentifiés pour l'extension.
 */
final class ApiController extends Base
{
    private function guard(Request $req, int $limit = 120): ?Response
    {
        return $this->limit($req, 'api', $limit, 60);
    }

    private function uni(Request $req): array
    {
        return Stats::universe((int) $req->params['uid']) ?? throw new NotFound('univers inconnu');
    }

    private static function pub(array $u): array
    {
        return [
            'id' => (int) $u['id'], 'host' => $u['host'], 'community' => $u['community'], 'number' => (int) $u['number'],
            'name' => $u['name'], 'speed' => (int) $u['speed'], 'fleet_speed_war' => (int) $u['speed_fleet_war'],
            'fleet_speed_peaceful' => (int) $u['speed_fleet_peaceful'], 'fleet_speed_holding' => (int) $u['speed_fleet_holding'],
            'galaxies' => (int) $u['galaxies'], 'systems' => (int) $u['systems'], 'donut_galaxy' => (bool) $u['donut_galaxy'],
            'donut_system' => (bool) $u['donut_system'], 'debris_factor' => (float) $u['debris_factor'],
            'debris_factor_def' => (float) $u['debris_factor_def'], 'deut_save_factor' => (float) $u['deut_save_factor'],
            'top_score' => $u['top_score'] !== null ? (int) $u['top_score'] : null, 'active' => (bool) $u['active'],
        ];
    }

    // --------------------------------------------------------------- Public
    public function universes(Request $req): Response
    {
        return $this->guard($req) ?? Response::json(['universes' => array_map([self::class, 'pub'], Stats::universes(true))]);
    }

    public function universeByHost(Request $req): Response
    {
        if ($r = $this->guard($req)) {
            return $r;
        }
        $u = Db::one('SELECT * FROM universe WHERE host = ?', [$req->str('host', '', 80)]);
        return $u ? Response::json(self::pub($u)) : Response::json(['error' => 'not_tracked'], 404);
    }

    public function search(Request $req): Response
    {
        if ($r = $this->guard($req, 60)) {
            return $r;
        }
        return Response::json(Stats::search((int) $this->uni($req)['id'], $req->str('q', '', 60), 15));
    }

    public function player(Request $req): Response
    {
        if ($r = $this->guard($req)) {
            return $r;
        }
        $u = $this->uni($req);
        $p = Stats::player((int) $u['id'], (int) $req->params['id']) ?? throw new NotFound();
        $out = ['id' => (int) $p['id'], 'game_id' => (int) $p['game_id'], 'name' => $p['name'], 'status' => $p['status'],
            'alliance' => $p['alliance_id'] ? ['id' => (int) $p['alliance_id'], 'tag' => $p['alliance_tag']] : null, 'scores' => []];
        foreach (array_keys(Stats::CATEGORIES) as $c) {
            $out['scores'][$c] = ['points' => $p[$c] === null ? null : (int) $p[$c], 'rank' => $p['r_' . $c] === null ? null : (int) $p['r_' . $c], 'delta_24h' => $p['d_' . $c] === null ? null : (int) $p['d_' . $c]];
        }
        $out['planets'] = array_map(fn($pl) => ['coords' => $pl['galaxy'] . ':' . $pl['system'] . ':' . $pl['position'], 'name' => $pl['name'], 'moon' => $pl['moon_size'] !== null || $pl['moon_game_id'] !== null], Stats::planets((int) $p['id']));
        return Response::json($out);
    }

    public function series(Request $req): Response
    {
        if ($r = $this->guard($req)) {
            return $r;
        }
        $kind = str_contains($req->path, '/alliances/') ? 'alliance' : 'player';
        $u = $this->uni($req);
        $id = (int) $req->params['id'];
        $belongs = $kind === 'alliance'
            ? Db::value('SELECT 1 FROM alliance WHERE id = ? AND universe_id = ?', [$id, (int) $u['id']])
            : Db::value('SELECT 1 FROM player WHERE id = ? AND universe_id = ?', [$id, (int) $u['id']]);
        if (!$belongs) {
            throw new NotFound();
        }
        $range = in_array($req->get('range'), ['24h', '7j', '30j', 'tout'], true) ? $req->get('range') : '30j';
        if ($req->get('cat') === 'all') {
            return Response::json(['range' => $range, 'all' => Stats::seriesAll($kind, $id, $range)], 200, ['Cache-Control' => 'public, max-age=300']);
        }
        return Response::json(['series' => Stats::series($kind, $id, (string) $req->get('cat', 'total'), $range)], 200, ['Cache-Control' => 'public, max-age=300']);
    }

    public function galaxy(Request $req): Response
    {
        if ($r = $this->guard($req)) {
            return $r;
        }
        $u = $this->uni($req);
        $g = max(1, min((int) $u['galaxies'], (int) $req->params['g']));
        $rows = Stats::galaxy((int) $u['id'], $g);
        // Court cache navigateur : une planète repérée par l'extension doit apparaître vite sur la carte
        return Response::json(['galaxy' => $g, 'systems' => (int) $u['systems'], 'planets' => $rows], 200, ['Cache-Control' => 'public, max-age=30']);
    }

    public function ranking(Request $req): Response
    {
        if ($r = $this->guard($req)) {
            return $r;
        }
        $u = $this->uni($req);
        $kind = $req->get('type') === 'alliances' ? 'alliance' : 'player';
        return Response::json(Stats::ranking((int) $u['id'], $kind, (string) $req->get('cat', 'total'), max(1, $req->int('page', 1)), 100, (string) $req->get('statut', '')));
    }

    public function events(Request $req): Response
    {
        if ($r = $this->guard($req)) {
            return $r;
        }
        $u = $this->uni($req);
        $rows = Stats::events(['universe_id' => (int) $u['id']], min(200, max(1, $req->int('limit', 50))));
        foreach ($rows as &$e) {
            $e['data'] = json_decode($e['data'], true);
            $e['label'] = EventWriter::LABELS[$e['type']] ?? $e['type'];
        }
        return Response::json(['events' => $rows]);
    }

    /** Qui occupe ces coordonnées ? (utilisé par l'extension sur un rapport d'espionnage) */
    public function byCoords(Request $req): Response
    {
        if ($r = $this->guard($req, 240)) {
            return $r;
        }
        $u = $this->uni($req);
        $c = Calc::coords($req->str('c', '', 12));
        if (!$c) {
            return Response::json(['error' => 'coords'], 422);
        }
        $row = Db::one(
            'SELECT pl.name AS planet, COALESCE(pl.moon_size, CASE WHEN pl.moon_game_id IS NOT NULL THEN 0 END) AS moon_size, p.id, p.name, p.status, a.tag, c.economy, c.military, c.r_total
             FROM planet pl JOIN player p ON p.id = pl.player_id LEFT JOIN alliance a ON a.id = p.alliance_id LEFT JOIN player_current c ON c.player_id = p.id
             WHERE pl.universe_id = ? AND pl.galaxy = ? AND pl.system = ? AND pl.position = ? AND pl.deleted_at IS NULL',
            [(int) $u['id'], $c[0], $c[1], $c[2]]
        );
        return Response::json(['player' => $row]);
    }

    public function radar(Request $req): Response
    {
        if ($r = $this->guard($req, 30)) {
            return $r;
        }
        $u = $this->uni($req);
        $from = Calc::coords($req->str('from', '', 12));
        if (!$from) {
            return Response::json(['error' => 'from'], 422);
        }
        return Response::json(['targets' => Stats::radar($u, $from, max(1, min(200, $req->int('range', 30))), max(100, $req->int('speed', 12000)), max(10, min(100, $req->int('pct', 100))))]);
    }

    // ---------------------------------------------------------- Authentifié
    private function me(Request $req, bool $write = false): array
    {
        return $this->apiUser($req, $write) ?? throw new Unauthenticated();
    }

    public function whoami(Request $req): Response
    {
        $u = $this->me($req);
        return Response::json(['id' => (int) $u['id'], 'name' => $u['display_name'], 'spaces' => array_map(
            fn($s) => ['id' => (int) $s['id'], 'name' => $s['name'], 'universe_id' => (int) $s['universe_id'], 'role' => $s['role']],
            SpaceRepo::mine((int) $u['id'])
        )]);
    }

    public function notifications(Request $req): Response
    {
        $u = $this->me($req);
        $rows = (new UserRepo())->notifications((int) $u['id'], 20);
        $out = [];
        // Alerte d'attaque relayée par l'extension il y a moins de 10 min : en tête (c'est elle que la notification push affiche)
        $relay = json_decode((string) Db::value('SELECT value FROM app_setting WHERE key = ?', ['relay_last:' . (int) $u['id']]), true);
        if (is_array($relay) && time() - (int) ($relay['at'] ?? 0) < 600) {
            $out[] = ['id' => 0, 'title' => (string) $relay['title'], 'text' => (string) $relay['text'], 'url' => (string) $relay['url'], 'at' => date('c', (int) $relay['at'])];
        }
        foreach ($rows as $r) {
            $m = Notifier::message($r + ['data' => $r['data']], (string) ($u['locale'] ?? 'fr'));
            $out[] = ['id' => (int) $r['event_id'], 'title' => $m['title'], 'text' => $m['text'], 'url' => $m['url'], 'at' => $r['created_at']];
        }
        return Response::json(['notifications' => $out]);
    }

    /** Journal (expéditions, combats, recyclages) envoyé par l'extension, par lots, sans doublon. */
    public function journalPush(Request $req): Response
    {
        $u = $this->me($req, true);
        if ($r = $this->limit($req, 'journal', 60, 60)) {
            return $r;
        }
        $entries = array_slice((array) ($req->json()['entries'] ?? []), 0, 100);
        // Pas de dates dans le futur (horloge du navigateur) : au plus maintenant + 1 h
        $n = 0;
        $dup = 0;
        foreach ($entries as $e) {
            if (!is_array($e) || !in_array($e['kind'] ?? '', ['expedition', 'combat', 'debris', 'discovery', 'anomaly', 'wreck'], true)) {
                continue;
            }
            // Les anciennes versions de l'extension prenaient des rapports d'espionnage (bâtiment « Dock spatial ») pour des épaves
            if ($e['kind'] === 'wreck' && !preg_match('/[ée]pave s.est form[ée]e|wreck(age)? (has )?formed|wreckage (has been|was) created/iu', (string) ($e['raw']['_text'] ?? ''))) {
                continue;
            }
            $cid = mb_substr((string) ($e['id'] ?? ''), 0, 80);
            $at = (int) ($e['at'] ?? 0);
            if ($cid === '' || $at <= 0 || $at > time() + 3600) {
                continue;
            }
            $uid = isset($e['host']) ? Db::value('SELECT id FROM universe WHERE host = ?', [(string) $e['host']]) : null;
            $d = array_intersect_key((array) ($e['data'] ?? []), array_flip(['result', 'side', 'metal', 'crystal', 'deuterium', 'ships', 'darkmatter', 'coords', 'lost', 'enemyLost', 'debris', 'note',
                'type', 'size', 'depletion', 'item', 'nav', 'shipsFound', 'shipsLost', 'expedition', 'espionage', 'lifeform', 'lfExp', 'artifacts', 'artifactsSize', 'known', 'food', 'shipsValue', 'lfExpBy', 'items', 'dock', 'dockPlace']));
            // Objets de la boutique reçus (récompenses Orion) : [{name, n, img}], au plus 20, image seulement depuis le CDN du jeu
            if (isset($d['items'])) {
                $d['items'] = array_values(array_filter(array_map(fn ($it) => is_array($it) && trim((string) ($it['name'] ?? '')) !== '' ? [
                    'name' => mb_substr(trim((string) $it['name']), 0, 60),
                    'n' => max(1, min(1000000, (int) ($it['n'] ?? 1))),
                    'img' => preg_match('~^https://[a-z0-9.-]+\.ogame\.gameforge\.com/cdn/img/item-images/[0-9a-f]{20,64}\.png$~', (string) ($it['img'] ?? '')) ? (string) $it['img'] : '',
                ] : null, array_slice((array) $d['items'], 0, 20))));
                if (!$d['items']) unset($d['items']);
            }
            foreach (['dock', 'dockPlace'] as $k) if (isset($d[$k])) $d[$k] = mb_substr((string) $d[$k], 0, 30);
            // Vaisseaux par type (trouvés en expédition, perdus au combat) : { identifiant : nombre }
            foreach (['shipsFound', 'shipsLost'] as $k) {
                if (isset($d[$k])) {
                    $m = [];
                    foreach ((array) $d[$k] as $id => $cnt) {
                        if (ctype_digit((string) $id) && (int) $id >= 200 && (int) $id < 600 && is_numeric($cnt) && (int) $cnt > 0) {
                            $m[(string) (int) $id] = (int) $cnt;
                        }
                    }
                    $d[$k] = $m;
                }
            }
            if (isset($d['lfExpBy'])) {
                $m = [];
                foreach ((array) $d['lfExpBy'] as $lf => $cnt) {
                    if (preg_match('/^(humans|rocktal|mechas|kaelesh|lf[1-4])$/', (string) $lf) && is_numeric($cnt) && $cnt > 0) {
                        $m[(string) $lf] = (int) $cnt;
                    }
                }
                $d['lfExpBy'] = $m;
            }
            foreach (['expedition', 'espionage', 'known'] as $k) {
                if (isset($d[$k])) {
                    $d[$k] = (bool) $d[$k];
                }
            }
            foreach (['type', 'nav', 'lifeform', 'artifactsSize', 'item'] as $k) {
                if (isset($d[$k])) {
                    $d[$k] = is_scalar($d[$k]) ? mb_substr((string) $d[$k], 0, 40) : null;
                }
            }
            // Valeur des vaisseaux reçus recalculée ici (coût de construction en unités standard), sans se fier au client
            if (isset($d['shipsFound']) && is_array($d['shipsFound'])) {
                $d['shipsValue'] = TrackingController::shipsMsu($d['shipsFound']);
            }
            foreach (['metal', 'crystal', 'deuterium', 'ships', 'darkmatter', 'lost', 'enemyLost', 'debris', 'size', 'depletion', 'lfExp', 'artifacts', 'food', 'shipsValue'] as $k) {
                if (isset($d[$k])) {
                    $d[$k] = is_numeric($d[$k]) ? (int) round((float) $d[$k]) : 0;
                }
            }
            foreach (['result', 'side', 'coords', 'note'] as $k) {
                if (isset($d[$k])) {
                    $d[$k] = mb_substr((string) $d[$k], 0, 80);
                }
            }
            $data = json_encode($d, JSON_UNESCAPED_UNICODE);
            $pid = isset($e['pid']) && is_numeric($e['pid']) ? (int) $e['pid'] : null;
            $raw = isset($e['raw']) && is_array($e['raw']) ? json_encode($e['raw'], JSON_UNESCAPED_UNICODE) : null;
            if ($raw !== null && strlen($raw) > 65000) {
                $raw = null;
            }
            if (strlen((string) $data) > 4000) {
                continue;
            }
            // Rapport partagé par un autre joueur (alliance, amis) : pas le mien, jamais dans ma rentabilité
            $rawA = is_array($e['raw'] ?? null) ? $e['raw'] : [];
            if (!empty($rawA['_shared']) || preg_match('/partag[ée]|shared|geteilt|compartid|condivis|gedeeld|udost/iu', (string) ($rawA['_title'] ?? ''))
                || array_filter(array_keys($rawA), fn ($k) => stripos((string) $k, 'shar') !== false)) {
                continue;
            }
            if ($e['kind'] === 'combat' && $uid && is_array($rawA['fleets'] ?? null)) {
                $mine = Db::value('SELECT game_player_id FROM account_link WHERE user_id = ? AND universe_id = ?', [(int) $u['id'], (int) $uid]);
                if ($mine && !array_filter($rawA['fleets'], fn ($f) => is_array($f) && (string) ($f['player']['id'] ?? '') === (string) $mine)) {
                    continue;
                }
            }
            // Rapport d'espionnage pris pour une expédition ou une récolte (anciennes versions de l'extension) : refusé
            if (in_array($e['kind'], ['expedition', 'debris'], true) && is_array($e['raw'] ?? null)
                && (isset($e['raw']['counterespionagechance']) || isset($e['raw']['fleetvalue']) || isset($e['raw']['loot']))) {
                continue;
            }
            // Récompense Orion reprise d'une sauvegarde OGame Nexus (identifiant « nx- ») : ignorée si Radar a déjà
            // la récompense de cette anomalie (mêmes coordonnées, à 15 min près), pour ne pas la compter deux fois.
            if ($e['kind'] === 'anomaly' && str_contains($cid, ':nx-') && ($d['coords'] ?? '') !== '' && Db::value(
                "SELECT 1 FROM journal_entry WHERE user_id = ? AND kind = 'anomaly' AND client_id NOT LIKE '%:nx-%' AND data->>'coords' = ?
                   AND happened_at BETWEEN to_timestamp(?) - interval '15 minutes' AND to_timestamp(?) + interval '15 minutes' LIMIT 1",
                [(int) $u['id'], (string) $d['coords'], $at, $at]
            )) {
                $dup++;
                continue;
            }
            // Doublon : le même événement déjà reçu sous un autre identifiant (autre message du jeu, autre navigateur…)
            // = même compte, même type, même heure (à 2 s près) et mêmes données, ou même rapport de combat (clé du jeu).
            $key = is_string($d['key'] ?? null) ? $d['key'] : '';
            if (Db::value(
                "SELECT 1 FROM journal_entry WHERE user_id = ? AND kind = ? AND client_id <> ?
                   AND happened_at BETWEEN to_timestamp(?) - interval '2 seconds' AND to_timestamp(?) + interval '2 seconds'
                   AND (data = CAST(? AS jsonb) OR (? <> '' AND data->>'key' = ?)) LIMIT 1",
                [(int) $u['id'], $e['kind'], $cid, $at, $at, $data, $key, $key]
            ) || \Radar\Service\JournalDup::exists((int) $u['id'], (string) $e['kind'], $cid, (int) $at, (string) $data)) {
                $dup++;
                continue;
            }
            $n += Db::run(
                'INSERT INTO journal_entry (user_id, universe_id, client_id, kind, happened_at, data, game_player_id, raw) VALUES (?, ?, ?, ?, to_timestamp(?), CAST(? AS jsonb), ?, CAST(? AS jsonb))
                 ON CONFLICT (user_id, client_id) DO UPDATE SET raw = EXCLUDED.raw, data = EXCLUDED.data, game_player_id = coalesce(EXCLUDED.game_player_id, journal_entry.game_player_id)
                 WHERE journal_entry.raw IS NULL AND EXCLUDED.raw IS NOT NULL',
                [(int) $u['id'], $uid ? (int) $uid : null, $cid, $e['kind'], $at, $data, $pid, $raw]
            )->rowCount();
        }
        return Response::json(['stored' => $n, 'duplicates' => $dup]);
    }

    /**
     * Planètes et lunes du joueur, lues par l'extension dans la liste des planètes du jeu : la carte est à jour
     * sans attendre l'API publique (nouvelle colonie, déménagement, lune). Seul le compte de jeu relié à ce
     * compte Radar Galactique (account_link, fixé au premier envoi) peut écrire, et seulement ses propres planètes.
     */
    /** InfoCompte : répartition des points par catégorie et par planète (extension, réglage « icSync »). */
    public function infoComptePush(Request $req): Response
    {
        $u = $this->me($req, true);
        if ($r = $this->limit($req, 'infocompte', 12, 3600)) {
            return $r;
        }
        $j = $req->json();
        $uni = Db::one('SELECT id FROM universe WHERE host = ?', [(string) ($j['host'] ?? '')]);
        $total = is_numeric($j['total'] ?? null) ? (float) $j['total'] : 0.0;
        if (!$uni || $total <= 0 || !is_array($j['tot'] ?? null)) {
            return Response::json(['error' => 'Données incomplètes.'], 422);
        }
        $num = fn($v) => is_numeric($v) ? round(max(0.0, (float) $v), 1) : 0.0;
        $tot = [];
        foreach (self::IC_CATS as $k) {
            $tot[$k] = $num($j['tot'][$k] ?? 0);
        }
        $rows = [];
        foreach (array_slice((array) ($j['rows'] ?? []), 0, 60) as $r) {
            if (!is_array($r) || !preg_match('/^\d{1,2}:\d{1,3}:\d{1,2}$/', (string) ($r['coords'] ?? ''))) {
                continue;
            }
            $row = ['coords' => (string) $r['coords'], 'moon' => !empty($r['moon']), 'name' => mb_substr(trim((string) ($r['name'] ?? '')), 0, 40)];
            foreach (['mines', 'energy', 'buildings', 'lfBuildings', 'lfResearch', 'orion', 'defense', 'fleet'] as $k) {
                $row[$k] = $num($r[$k] ?? 0);
            }
            $rows[] = $row;
        }
        $data = ['tot' => $tot, 'official' => $num($j['official'] ?? 0), 'indestructible' => $num($j['indestructible'] ?? 0), 'docked' => $num($j['docked'] ?? 0), 'rows' => $rows];
        $at = is_numeric($j['at'] ?? null) ? min(time(), (int) ((float) $j['at'] / 1000)) : time();
        $uid = (int) $uni['id'];
        // Un relevé par heure : le plus récent remplace celui de la même heure
        Db::run("DELETE FROM account_points WHERE user_id = ? AND universe_id = ? AND date_trunc('hour', taken_at) = date_trunc('hour', to_timestamp(?))", [(int) $u['id'], $uid, $at]);
        Db::run('INSERT INTO account_points (user_id, universe_id, game_player_id, taken_at, total, data) VALUES (?, ?, ?, to_timestamp(?), ?, CAST(? AS jsonb))',
            [(int) $u['id'], $uid, is_numeric($j['pid'] ?? null) ? (int) $j['pid'] : null, $at, $total, json_encode($data)]);
        return Response::json(['stored' => 1]);
    }

    /** Catégories InfoCompte acceptées. */
    public const IC_CATS = ['mines', 'energy', 'buildings', 'lfBuildings', 'lfResearch', 'research', 'fleet', 'defense', 'moons', 'orion'];

    public function planetsPush(Request $req): Response
    {
        $u = $this->me($req, true);
        if ($r = $this->limit($req, 'planets', 20, 3600)) {
            return $r;
        }
        $j = $req->json();
        $uni = Db::one('SELECT id, galaxies, systems FROM universe WHERE host = ?', [(string) ($j['host'] ?? '')]);
        $gid = is_numeric($j['pid'] ?? null) ? (int) $j['pid'] : 0;
        $list = array_slice((array) ($j['planets'] ?? []), 0, 30);
        if (!$uni || $gid <= 0 || !$list) {
            return Response::json(['error' => 'Données incomplètes.'], 422);
        }
        $uid = (int) $uni['id'];
        $link = Db::value('SELECT game_player_id FROM account_link WHERE user_id = ? AND universe_id = ?', [(int) $u['id'], $uid]);
        if ($link === null || $link === false) {
            $taken = Db::value('SELECT user_id FROM account_link WHERE universe_id = ? AND game_player_id = ?', [$uid, $gid]);
            if ($taken) {
                return Response::json(['error' => 'Ce compte de jeu est déjà relié à un autre compte Radar Galactique.'], 409);
            }
            Db::run('INSERT INTO account_link (user_id, universe_id, game_player_id) VALUES (?, ?, ?)', [(int) $u['id'], $uid, $gid]);
        } elseif ((int) $link !== $gid) {
            return Response::json(['error' => 'Ce compte Radar Galactique est relié à un autre joueur de cet univers.'], 409);
        }
        $player = Db::one('SELECT id FROM player WHERE universe_id = ? AND game_id = ?', [$uid, $gid]);
        if (!$player) {
            return Response::json(['stored' => 0, 'note' => 'Joueur pas encore connu de la carte : il le sera à la prochaine mise à jour de l\'API du jeu.']);
        }
        $pid = (int) $player['id'];
        $seen = [];
        $events = [];
        foreach ($list as $p) {
            $pg = is_numeric($p['id'] ?? null) ? (int) $p['id'] : 0;
            $g = (int) ($p['g'] ?? 0);
            $s = (int) ($p['s'] ?? 0);
            $pos = (int) ($p['p'] ?? 0);
            if ($pg <= 0 || $g < 1 || $g > (int) $uni['galaxies'] || $s < 1 || $s > (int) $uni['systems'] || $pos < 1 || $pos > 15) {
                continue;
            }
            $name = mb_substr(trim((string) ($p['name'] ?? '')), 0, 40);
            $moonId = is_numeric($p['moonId'] ?? null) ? (int) $p['moonId'] : null;
            $moonName = $moonId ? mb_substr(trim((string) ($p['moonName'] ?? '')), 0, 40) : null;
            $old = Db::one('SELECT id, player_id, galaxy, system, position, moon_game_id, deleted_at FROM planet WHERE universe_id = ? AND game_id = ?', [$uid, $pg]);
            if ($old && $old['player_id'] !== null && (int) $old['player_id'] !== $pid) {
                continue;   // planète d'un autre joueur : jamais modifiée par ce compte
            }
            $id = (int) Db::value(
                'INSERT INTO planet (universe_id, game_id, player_id, name, galaxy, system, position, moon_game_id, moon_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                 ON CONFLICT (universe_id, game_id) DO UPDATE SET player_id = EXCLUDED.player_id, name = EXCLUDED.name, galaxy = EXCLUDED.galaxy,
                   system = EXCLUDED.system, position = EXCLUDED.position, moon_game_id = EXCLUDED.moon_game_id,
                   moon_name = coalesce(EXCLUDED.moon_name, planet.moon_name), last_seen = now(), deleted_at = NULL, ext_seen_at = now()
                 RETURNING id',
                [$uid, $pg, $pid, $name, $g, $s, $pos, $moonId, $moonName]
            );
            $seen[] = $pg;
            $coords = "$g:$s:$pos";
            $refs = ['player_id' => $pid, 'planet_id' => $id];
            if (!$old || $old['deleted_at'] !== null) {
                $events[] = ['type' => 'planet_new', 'refs' => $refs, 'data' => ['coords' => $coords, 'name' => $name, 'source' => 'extension']];
                if ($moonId) {
                    $events[] = ['type' => 'moon_new', 'refs' => $refs, 'data' => ['coords' => $coords, 'source' => 'extension']];
                }
            } else {
                $oc = $old['galaxy'] . ':' . $old['system'] . ':' . $old['position'];
                if ($oc !== $coords && !self::undoRelocation($id, $oc, $coords)) {
                    $events[] = ['type' => 'planet_relocated', 'refs' => $refs, 'data' => ['from' => $oc, 'to' => $coords, 'source' => 'extension']];
                }
                if ($old['moon_game_id'] === null && $moonId) {
                    $events[] = ['type' => 'moon_new', 'refs' => $refs, 'data' => ['coords' => $coords, 'source' => 'extension']];
                }
            }
        }
        // La liste du jeu est complète : une planète de ce joueur absente de la liste n'existe plus (abandonnée)
        $gone = 0;
        if (count($seen) === count($list) && $seen) {
            $in = implode(',', array_map('intval', $seen));
            $gone = Db::run("UPDATE planet SET deleted_at = now(), ext_seen_at = now() WHERE universe_id = ? AND player_id = ? AND deleted_at IS NULL AND game_id NOT IN ($in)", [$uid, $pid])->rowCount();
        }
        (new \Radar\Collector\EventWriter())->write($uid, $events);
        if ($events || $gone) {
            Stats::galaxyChanged($uid, ...range(1, (int) $uni['galaxies']));
        }
        return Response::json(['stored' => count($seen), 'removed' => $gone, 'events' => count($events)]);
    }

    /**
     * Système vu en galaxie par l'extension (option du joueur) : met à jour la carte sans attendre l'API hebdomadaire.
     * Garde-fous : joueurs déjà connus seulement, une planète ne change jamais de propriétaire par ce biais,
     * une position vue vide retire la planète que la carte y plaçait (abandon, déménagement).
     */
    public function galaxyPush(Request $req): Response
    {
        $u = $this->me($req, true);
        if ($r = $this->limit($req, 'galaxy:' . (int) $u['id'], 900, 3600)) {
            return $r;
        }
        $j = $req->json();
        $uni = Db::one('SELECT id, galaxies, systems FROM universe WHERE host = ?', [(string) ($j['host'] ?? '')]);
        $g = (int) ($j['g'] ?? 0);
        $s = (int) ($j['s'] ?? 0);
        if (!$uni || $g < 1 || $g > (int) $uni['galaxies'] || $s < 1 || $s > (int) $uni['systems']) {
            return Response::json(['error' => 'Système invalide.'], 422);
        }
        $uid = (int) $uni['id'];
        $rows = array_slice((array) ($j['positions'] ?? []), 0, 15);
        // Système mal étiqueté : le jeu change les champs galaxie/système avant de remplacer les lignes, l'extension peut
        // alors envoyer les planètes d'un autre système sous ces coordonnées. Signe : les planètes déjà connues de la carte
        // sont toutes (ou presque) ailleurs. On refuse tout l'envoi (ni déplacement, ni disparition, ni nouvelle planète).
        $ids = array_values(array_filter(array_map(fn ($p) => is_numeric($p['planetId'] ?? null) ? (int) $p['planetId'] : 0, $rows)));
        if ($ids) {
            $in = implode(',', $ids);
            $known = Db::all("SELECT galaxy, system FROM planet WHERE universe_id = ? AND deleted_at IS NULL AND game_id IN ($in)", [$uid]);
            $away = count(array_filter($known, fn ($k) => (int) $k['galaxy'] !== $g || (int) $k['system'] !== $s));
            if ($known && $away > 0 && $away * 2 >= count($known)) {
                return Response::json(['stored' => 0, 'ignored' => 'stale', 'note' => 'Système encore en cours de chargement : envoi ignoré.']);
            }
        }
        $seenPos = [];
        $events = [];
        $n = 0;
        foreach ($rows as $p) {
            $pos = (int) ($p['p'] ?? 0);
            $pg = is_numeric($p['planetId'] ?? null) ? (int) $p['planetId'] : 0;
            $plg = is_numeric($p['playerId'] ?? null) ? (int) $p['playerId'] : 0;
            if ($pos < 1 || $pos > 15 || $pg <= 0 || $plg <= 0) {
                continue;
            }
            $seenPos[$pos] = true;
            $player = Db::one('SELECT id FROM player WHERE universe_id = ? AND game_id = ?', [$uid, $plg]);
            $pname = mb_substr(trim((string) ($p['playerName'] ?? '')), 0, 40);
            if (!$player && $pname !== '' && !str_contains($pname, '…')) {
                // Joueur pas encore dans l'API publique (nouveau compte) : référencé depuis la galaxie, l'API complétera la fiche
                $player = ['id' => Db::value('INSERT INTO player (universe_id, game_id, name) VALUES (?, ?, ?)
                    ON CONFLICT (universe_id, game_id) DO UPDATE SET deleted_at = NULL RETURNING id', [$uid, $plg, $pname])];
                $events[] = ['type' => 'player_new', 'refs' => ['player_id' => (int) $player['id']], 'data' => ['name' => $pname, 'source' => 'galaxie']];
            }
            if (!$player) {
                continue;
            }
            $pid = (int) $player['id'];
            $name = mb_substr(trim((string) ($p['name'] ?? '')), 0, 40);
            $moonId = is_numeric($p['moonId'] ?? null) ? (int) $p['moonId'] : null;
            $old = Db::one('SELECT id, player_id, galaxy, system, position, moon_game_id, deleted_at FROM planet WHERE universe_id = ? AND game_id = ?', [$uid, $pg]);
            if ($old && $old['player_id'] !== null && (int) $old['player_id'] !== $pid) {
                continue;   // jamais de changement de propriétaire par ce biais
            }
            $id = (int) Db::value(
                'INSERT INTO planet (universe_id, game_id, player_id, name, galaxy, system, position, moon_game_id, ext_seen_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, now())
                 ON CONFLICT (universe_id, game_id) DO UPDATE SET player_id = EXCLUDED.player_id, name = CASE WHEN EXCLUDED.name <> \'\' THEN EXCLUDED.name ELSE planet.name END,
                   galaxy = EXCLUDED.galaxy, system = EXCLUDED.system, position = EXCLUDED.position, moon_game_id = EXCLUDED.moon_game_id,
                   moon_size = CASE WHEN EXCLUDED.moon_game_id IS NULL THEN NULL WHEN planet.moon_game_id IS DISTINCT FROM EXCLUDED.moon_game_id THEN NULL ELSE planet.moon_size END,
                   moon_name = CASE WHEN EXCLUDED.moon_game_id IS NULL OR planet.moon_game_id IS DISTINCT FROM EXCLUDED.moon_game_id THEN NULL ELSE planet.moon_name END,
                   last_seen = now(), deleted_at = NULL, ext_seen_at = now()
                 RETURNING id',
                [$uid, $pg, $pid, $name, $g, $s, $pos, $moonId]
            );
            $n++;
            $coords = "$g:$s:$pos";
            $refs = ['player_id' => $pid, 'planet_id' => $id];
            if (!$old || $old['deleted_at'] !== null) {
                $events[] = ['type' => 'planet_new', 'refs' => $refs, 'data' => ['coords' => $coords, 'name' => $name, 'source' => 'galaxie']];
            } else {
                $oc = $old['galaxy'] . ':' . $old['system'] . ':' . $old['position'];
                if ($oc !== $coords && !self::undoRelocation($id, $oc, $coords)) {
                    $events[] = ['type' => 'planet_relocated', 'refs' => $refs, 'data' => ['from' => $oc, 'to' => $coords, 'source' => 'galaxie']];
                }
                if ($old['moon_game_id'] === null && $moonId) {
                    $events[] = ['type' => 'moon_new', 'refs' => $refs, 'data' => ['coords' => $coords, 'source' => 'galaxie']];
                } elseif ($old['moon_game_id'] !== null && !$moonId && !empty($p['moonChecked'])) {
                    $events[] = ['type' => 'moon_destroyed', 'refs' => $refs, 'data' => ['coords' => $coords, 'source' => 'galaxie']];
                }
            }
        }
        // Positions vues vides : la planète que la carte y plaçait n'y est plus (abandon, déménagement)
        $removed = 0;
        $alive = Db::all('SELECT id, player_id, position FROM planet WHERE universe_id = ? AND galaxy = ? AND system = ? AND deleted_at IS NULL', [$uid, $g, $s]);
        // Système entièrement vide alors que la carte en connaît plusieurs : sans doute vu pendant le chargement, rien n'est retiré
        if (!$seenPos && count($alive) > 2) {
            $alive = [];
        }
        foreach ($alive as $old) {
            $pos = (int) $old['position'];
            if (isset($seenPos[$pos]) || !in_array($pos, array_map('intval', (array) ($j['empty'] ?? [])), true)) {
                continue;
            }
            Db::run('UPDATE planet SET deleted_at = now(), ext_seen_at = now() WHERE id = ?', [(int) $old['id']]);
            $events[] = ['type' => 'planet_destroyed', 'refs' => ['player_id' => $old['player_id'] !== null ? (int) $old['player_id'] : null, 'planet_id' => (int) $old['id']], 'data' => ['coords' => "$g:$s:$pos", 'source' => 'galaxie']];
            $removed++;
        }
        if ($events || $removed) {
            Stats::galaxyChanged($uid, $g);
        }
        Db::run('INSERT INTO galaxy_obs (universe_id, galaxy, system, user_id, planets) VALUES (?, ?, ?, ?, ?) ON CONFLICT (universe_id, galaxy, system) DO UPDATE SET user_id = EXCLUDED.user_id, seen_at = now(), planets = EXCLUDED.planets', [$uid, $g, $s, (int) $u['id'], $n]);
        (new \Radar\Collector\EventWriter())->write($uid, $events);
        return Response::json(['stored' => $n, 'removed' => $removed, 'events' => count($events)]);
    }

    /** Retour à la position d'avant un déplacement récent (moins de 6 h) : c'était une erreur de lecture, l'événement est retiré. */
    private static function undoRelocation(int $planetId, string $from, string $to): bool
    {
        return Db::run("DELETE FROM event WHERE type = 'planet_relocated' AND planet_id = ? AND data->>'from' = ? AND data->>'to' = ? AND created_at > now() - interval '30 days'",
            [$planetId, $to, $from])->rowCount() > 0;
    }

    /**
     * Positions occupées parmi une liste (extension : anomalies Orion surveillées, sans planète devant elles).
     * Répond, pour chaque position où une planète est connue de la carte, le joueur et depuis quand elle est connue.
     */
    /**
     * Relais d'alerte (extension complète) : une attaque vue par l'extension sur l'ordinateur part tout de suite vers les
     * canaux vérifiés du compte (Discord, Telegram, notification push du téléphone, e-mail pour la première seulement),
     * pour être prévenu loin de l'ordinateur ou quand le navigateur du téléphone est en arrière-plan.
     */
    public function attackRelay(Request $req): Response
    {
        $u = $this->me($req, true);
        if ($r = $this->limit($req, 'relay:' . (int) $u['id'], 90, 3600)) {
            return $r;
        }
        $j = $req->json();
        $host = (string) ($j['host'] ?? '');
        $uni = Db::one('SELECT id, name, community FROM universe WHERE host = ?', [$host]);
        $label = mb_substr(trim((string) ($j['label'] ?? 'Attaque en approche')), 0, 120);
        $details = mb_substr(trim((string) ($j['details'] ?? '')), 0, 300);
        $repeat = !empty($j['repeat']);
        $tag = $uni ? '[' . strtoupper((string) $uni['community']) . ' · ' . $uni['name'] . '] ' : '';
        $msg = ['title' => '⚠ ' . $tag . $label . ($repeat ? ' (rappel)' : ''), 'text' => '⚠ ' . $label . ($details !== '' ? ' — ' . $details : ''),
            'url' => preg_match('/^s\d+-[a-z]{2}\.ogame\.gameforge\.com$/', $host) ? 'https://' . $host . '/game/index.php?page=ingame&component=overview' : Config::appUrl()];
        // Dernière alerte relayée : lue par la notification push du téléphone (le signal push ne transporte rien)
        Db::run("INSERT INTO app_setting (key, value) VALUES (?, CAST(? AS jsonb)) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value",
            ['relay_last:' . (int) $u['id'], json_encode($msg + ['at' => time()], JSON_UNESCAPED_UNICODE)]);
        $sent = 0; $errs = [];
        foreach (Db::all('SELECT type, config FROM alert_channel WHERE user_id = ? AND verified', [(int) $u['id']]) as $c) {
            if ($c['type'] === 'email' && $repeat) {
                continue;
            }
            try {
                $m2 = $c['type'] === 'email' ? ['title' => ltrim(str_replace('⚠ ', '', $msg['title'])), 'text' => ltrim(str_replace('⚠ ', '', $msg['text'])), 'url' => $msg['url']] : $msg;
                Notifier::deliver((string) $c['type'], json_decode((string) $c['config'], true) ?: [], $m2);
                $sent++;
            } catch (\Throwable $e) {
                $errs[] = $c['type'] . ' : ' . $e->getMessage();
            }
        }
        return Response::json(['ok' => true, 'sent' => $sent, 'errors' => $errs]);
    }

    public function occupied(Request $req): Response
    {
        $u = $this->me($req, true);
        if ($r = $this->limit($req, 'occ:' . (int) $u['id'], 120, 3600)) {
            return $r;
        }
        $j = $req->json();
        $uni = Db::one('SELECT id FROM universe WHERE host = ?', [(string) ($j['host'] ?? '')]);
        if (!$uni) {
            return Response::json(['occupied' => (object) []]);
        }
        $co = array_values(array_filter(array_map('strval', array_slice((array) ($j['coords'] ?? []), 0, 300)), fn ($c) => preg_match('/^\d{1,2}:\d{1,3}:\d{1,2}$/', $c)));
        $out = [];
        if ($co) {
            $vals = implode(',', array_map(function ($c) {
                [$g, $s, $p] = array_map('intval', explode(':', $c));
                return "($g,$s,$p)";
            }, $co));
            foreach (Db::all("SELECT pl.galaxy, pl.system, pl.position, pl.name, pl.first_seen, p.name AS player, a.tag
                FROM planet pl JOIN (VALUES $vals) v(g, s, p) ON pl.galaxy = v.g AND pl.system = v.s AND pl.position = v.p
                LEFT JOIN player p ON p.id = pl.player_id LEFT JOIN alliance a ON a.id = p.alliance_id
                WHERE pl.universe_id = ? AND pl.deleted_at IS NULL", [(int) $uni['id']]) as $r) {
                $out[$r['galaxy'] . ':' . $r['system'] . ':' . $r['position']] = ['player' => (string) $r['player'], 'tag' => (string) $r['tag'], 'name' => (string) $r['name'],
                    'since' => strtotime((string) $r['first_seen']) * 1000];
            }
        }
        return Response::json(['occupied' => (object) $out]);
    }

    /**
     * Lien à usage unique pour ouvrir son suivi dans la fenêtre de l'extension (par-dessus le jeu), sans redemander la connexion.
     * Valable 2 minutes, une seule fois ; seulement vers les pages du compte.
     */
    public function embedLink(Request $req): Response
    {
        $u = $this->me($req, true);
        if ($r = $this->limit($req, 'embed:' . (int) $u['id'], 60, 3600)) {
            return $r;
        }
        $j = $req->json();
        $path = (string) ($j['path'] ?? '/compte/suivi');
        if (!preg_match('#^/compte/suivi(\?[A-Za-z0-9=&_%.-]*)?(\#[a-z0-9-]*)?$#', $path)) {
            $path = '/compte/suivi';
        }
        if (!str_contains($path, 'univers=') && ($host = (string) ($j['host'] ?? '')) !== '') {
            $uni = Db::value('SELECT id FROM universe WHERE host = ?', [$host]);
            if ($uni) {
                $path = preg_replace('/^([^#]*)/', '$1' . (str_contains($path, '?') ? '&' : '?') . 'univers=' . (int) $uni, $path, 1);
            }
        }
        $code = bin2hex(random_bytes(20));
        Db::run('INSERT INTO app_setting (key, value) VALUES (?, CAST(? AS jsonb))', ['embed_code:' . $code, json_encode(['user_id' => (int) $u['id'], 'path' => $path, 'exp' => time() + 120])]);
        Db::run("DELETE FROM app_setting WHERE key LIKE 'embed_code:%' AND (value->>'exp')::bigint < ?", [time() - 600]);
        return Response::json(['url' => \Radar\Core\Config::appUrl() . '/embed/' . $code]);
    }

    /** Tableau de bord de l'extension : le résumé du suivi de cet univers (hôte du jeu), pour le compte du jeton. */
    public function dashboard(Request $req): Response
    {
        $u = $this->me($req);
        if ($r = $this->limit($req, 'dashboard', 60, 60)) {
            return $r;
        }
        $uni = (int) Db::value('SELECT id FROM universe WHERE host = ?', [$req->str('host')]);
        if (!$uni) {
            return Response::json(['error' => 'Univers inconnu.'], 404);
        }
        return Response::json(\Radar\Controller\TrackingController::dashboard((int) $u['id'], $uni) + ['site' => \Radar\Core\Config::appUrl() . '/compte/suivi?univers=' . $uni]);
    }

    /**
     * Simulations de combat enregistrées (simulateur de l'extension et du site) : 50 au plus par compte, gardées
     * dans app_setting (« sims:<compte> »). GET : la liste ; POST {name, data} : ajoute ; POST {delete: id} : retire.
     */
    public function sims(Request $req): Response
    {
        $u = $this->me($req, $req->method === 'POST');
        $key = 'sims:' . (int) $u['id'];
        $list = json_decode((string) Db::value('SELECT value FROM app_setting WHERE key = ?', [$key]), true);
        $list = is_array($list) ? $list : [];
        if ($req->method === 'POST') {
            if ($r = $this->limit($req, 'sims', 30, 60)) {
                return $r;
            }
            $j = $req->json();
            if (isset($j['share'])) {
                // Partage (alliance, Discord) : la simulation devient lisible par son lien court, sans compte
                $url = null;
                foreach ($list as &$x) {
                    if (($x['id'] ?? '') === (string) $j['share']) {
                        $x['shared'] = true;
                        $url = \Radar\Core\Config::appUrl() . '/outils/simulateur#partage=' . (int) $u['id'] . '.' . $x['id'];
                    }
                }
                unset($x);
                if (!$url) {
                    return Response::json(['error' => 'Simulation introuvable.'], 404);
                }
                Db::run('UPDATE app_setting SET value = CAST(? AS jsonb) WHERE key = ?', [json_encode($list, JSON_UNESCAPED_UNICODE), $key]);
                return Response::json(['sims' => $list, 'url' => $url]);
            }
            if (isset($j['delete'])) {
                $list = array_values(array_filter($list, fn ($x) => ($x['id'] ?? '') !== (string) $j['delete']));
            } else {
                $data = $j['data'] ?? null;
                $enc = json_encode($data, JSON_UNESCAPED_UNICODE);
                if (!is_array($data) || strlen((string) $enc) > 20000) {
                    return Response::json(['error' => 'Simulation trop grosse ou illisible.'], 422);
                }
                $name = mb_substr(trim((string) ($j['name'] ?? '')), 0, 80) ?: 'Simulation du ' . date('d/m H:i');
                array_unshift($list, ['id' => bin2hex(random_bytes(6)), 'name' => $name, 'at' => time(), 'host' => mb_substr((string) ($j['host'] ?? ''), 0, 80), 'data' => $data]);
                $list = array_slice($list, 0, 50);
            }
            Db::run('INSERT INTO app_setting (key, value) VALUES (?, CAST(? AS jsonb)) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value', [$key, json_encode($list, JSON_UNESCAPED_UNICODE)]);
        }
        return Response::json(['sims' => $list]);
    }

    /** Simulation partagée : lisible par tous avec son lien (compte.identifiant), seulement si son auteur l'a partagée. */
    public function simShared(Request $req): Response
    {
        if ($r = $this->limit($req, 'sim-shared', 60, 60)) {
            return $r;
        }
        if (!preg_match('/^(\d+)\.([0-9a-f]{12})$/', $req->str('k'), $m)) {
            return Response::json(['error' => 'Lien invalide.'], 422);
        }
        $list = json_decode((string) Db::value('SELECT value FROM app_setting WHERE key = ?', ['sims:' . (int) $m[1]]), true);
        foreach (is_array($list) ? $list : [] as $x) {
            if (($x['id'] ?? '') === $m[2] && !empty($x['shared'])) {
                $by = Db::value('SELECT display_name FROM app_user WHERE id = ?', [(int) $m[1]]);
                return Response::json(['name' => $x['name'], 'at' => $x['at'], 'by' => $by, 'data' => $x['data']]);
            }
        }
        return Response::json(['error' => 'Simulation introuvable ou plus partagée.'], 404);
    }

    public function journalList(Request $req): Response
    {
        $u = $this->me($req);
        $days = max(1, min(90, $req->int('days', 7)));
        $rows = Db::all(
            "SELECT client_id AS id, kind, extract(epoch FROM happened_at)::bigint AS at, data FROM journal_entry
             WHERE user_id = ? AND happened_at > now() - make_interval(days => ?) ORDER BY happened_at DESC LIMIT 1000",
            [(int) $u['id'], $days]
        );
        foreach ($rows as &$r) {
            $r['data'] = json_decode($r['data'], true);
        }
        return Response::json(['entries' => $rows]);
    }

    public function spaceTargets(Request $req): Response
    {
        $u = $this->me($req);
        $s = SpaceRepo::forMember((int) $req->params['id'], (int) $u['id']) ?? throw new NotFound();
        $rows = array_map(fn($t) => [
            'id' => (int) $t['id'], 'coords' => $t['galaxy'] . ':' . $t['system'] . ':' . $t['position'], 'moon' => (bool) $t['is_moon'],
            'name' => $t['target_name'] ?? $t['player_name'], 'loot' => $t['loot'] !== null ? (int) $t['loot'] : null,
            'note' => $t['note'], 'spied_at' => $t['spied_at'], 'claimed_by' => $t['claimed_name'],
            'mine' => $t['claimed_name'] !== null && (int) $t['claimed_by'] === (int) $u['id'], 'claimed_until' => $t['claimed_until'],
            'player_status' => $t['player_status'],
        ], SpaceRepo::targets((int) $s['id']));
        return Response::json(['space' => ['id' => (int) $s['id'], 'name' => $s['name']], 'targets' => $rows]);
    }

    /**
     * Anomalies Orion partagées dans un espace d'alliance (option de l'extension, coupée par défaut).
     * Rangées dans app_setting (clé « space:<id>:anomalies »), fusionnées par position ; les expirées sont retirées.
     * Un membre envoie ce que sa galaxie lui a montré ; tous les membres lisent la liste commune.
     */
    public function spaceAnomalies(Request $req): Response
    {
        $u = $this->me($req);
        $s = SpaceRepo::forMember((int) $req->params['id'], (int) $u['id']) ?? throw new NotFound();
        $key = 'space:' . (int) $s['id'] . ':anomalies';
        $all = json_decode((string) (Db::value('SELECT value::text FROM app_setting WHERE key = ?', [$key]) ?? '{}'), true) ?: [];
        $now = time() * 1000;
        $all = array_filter($all, fn($a) => is_array($a) && (empty($a['exp']) || $a['exp'] > $now) && ($a['t'] ?? 0) > $now - 3 * 86400000);
        return Response::json(['space' => ['id' => (int) $s['id'], 'name' => $s['name']], 'anomalies' => (object) $all]);
    }

    public function spaceAnomaliesPush(Request $req): Response
    {
        $u = $this->me($req, true);
        $s = SpaceRepo::forMember((int) $req->params['id'], (int) $u['id']) ?? throw new NotFound();
        if ($r = $this->limit($req, 'anoms', 60, 3600)) {
            return $r;
        }
        $j = $req->json();
        $now = time() * 1000;
        $add = [];
        foreach (array_slice((array) ($j['anomalies'] ?? []), 0, 400, true) as $c => $a) {
            if (!preg_match('/^\d{1,2}:\d{1,3}:\d{1,2}$/', (string) $c) || !is_array($a)) {
                continue;
            }
            $exp = isset($a['exp']) && is_numeric($a['exp']) ? (int) $a['exp'] : null;
            if ($exp !== null && ($exp < $now || $exp > $now + 7 * 86400000)) {
                continue;
            }
            $add[(string) $c] = ['lvl' => (int) ($a['lvl'] ?? 0), 'pvp' => !empty($a['pvp']), 'stars' => min(5, (int) ($a['stars'] ?? 0)),
                'name' => mb_substr((string) ($a['name'] ?? ''), 0, 40), 'exp' => $exp, 't' => min($now, (int) ($a['t'] ?? $now)), 'by' => mb_substr((string) ($u['display_name'] ?: 'membre'), 0, 30)];
        }
        // Systèmes vus sans anomalie : celles qu'on y connaissait ont disparu
        $gone = array_filter(array_map('strval', array_slice((array) ($j['emptySystems'] ?? []), 0, 600)), fn($x) => preg_match('/^\d{1,2}:\d{1,3}$/', $x));
        $key = 'space:' . (int) $s['id'] . ':anomalies';
        Db::pdo()->beginTransaction();
        $cur = json_decode((string) (Db::value('SELECT value::text FROM app_setting WHERE key = ? FOR UPDATE', [$key]) ?? '{}'), true) ?: [];
        foreach ($cur as $c => $a) {
            [$g, $sy] = explode(':', $c);
            if (in_array($g . ':' . $sy, $gone, true) && !isset($add[$c]) || (!empty($a['exp']) && $a['exp'] < $now)) {
                unset($cur[$c]);
            }
        }
        $cur = array_replace($cur, $add);
        if (count($cur) > 3000) {
            uasort($cur, fn($x, $y) => ($y['t'] ?? 0) <=> ($x['t'] ?? 0));
            $cur = array_slice($cur, 0, 3000, true);
        }
        Db::run('INSERT INTO app_setting (key, value) VALUES (?, CAST(? AS jsonb)) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value', [$key, json_encode((object) $cur, JSON_UNESCAPED_UNICODE)]);
        Db::pdo()->commit();
        return Response::json(['stored' => count($add), 'total' => count($cur)]);
    }

    /** Liste « Ne pas sonder » d'un espace d'alliance (app_setting « space:<id>:nospy »), par identifiant de joueur. */
    public function spaceNoSpy(Request $req): Response
    {
        $u = $this->me($req);
        $s = SpaceRepo::forMember((int) $req->params['id'], (int) $u['id']) ?? throw new NotFound();
        $all = json_decode((string) (Db::value('SELECT value::text FROM app_setting WHERE key = ?', ['space:' . (int) $s['id'] . ':nospy']) ?? '{}'), true) ?: [];
        return Response::json(['space' => ['id' => (int) $s['id'], 'name' => $s['name']], 'players' => (object) $all]);
    }

    public function spaceNoSpyPush(Request $req): Response
    {
        $u = $this->me($req, true);
        $s = SpaceRepo::forMember((int) $req->params['id'], (int) $u['id']) ?? throw new NotFound();
        if ($r = $this->limit($req, 'nospy', 120, 3600)) {
            return $r;
        }
        $j = $req->json();
        $key = 'space:' . (int) $s['id'] . ':nospy';
        Db::pdo()->beginTransaction();
        $cur = json_decode((string) (Db::value('SELECT value::text FROM app_setting WHERE key = ? FOR UPDATE', [$key]) ?? '{}'), true) ?: [];
        foreach (array_slice((array) ($j['add'] ?? []), 0, 100) as $p) {
            if (!is_array($p) || !preg_match('/^\d{1,12}$/', (string) ($p['id'] ?? ''))) {
                continue;
            }
            $cur[(string) $p['id']] = ['name' => mb_substr((string) ($p['name'] ?? ''), 0, 40), 'reason' => mb_substr((string) ($p['reason'] ?? ''), 0, 80),
                't' => time() * 1000, 'by' => mb_substr((string) ($u['display_name'] ?: 'membre'), 0, 30)];
        }
        foreach (array_slice((array) ($j['remove'] ?? []), 0, 100) as $id) {
            unset($cur[(string) $id]);
        }
        if (count($cur) > 2000) {
            $cur = array_slice($cur, -2000, null, true);
        }
        Db::run('INSERT INTO app_setting (key, value) VALUES (?, CAST(? AS jsonb)) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value', [$key, json_encode((object) $cur, JSON_UNESCAPED_UNICODE)]);
        Db::pdo()->commit();
        return Response::json(['players' => (object) $cur]);
    }

    public function spaceTargetPush(Request $req): Response
    {
        $u = $this->me($req, true);
        $s = SpaceRepo::forMember((int) $req->params['id'], (int) $u['id']) ?? throw new NotFound();
        if ($r = $this->limit($req, 'target-push', 120, 60)) {
            return $r;
        }
        $j = $req->json();
        $c = Calc::coords((string) ($j['coords'] ?? ''));
        if (!$c) {
            return Response::json(['error' => 'coords'], 422);
        }
        $report = isset($j['report']) && is_array($j['report']) ? array_intersect_key($j['report'], array_flip(['metal', 'crystal', 'deuterium', 'fleet', 'defense', 'player', 'activity'])) : null;
        $id = SpaceRepo::upsertTarget((int) $s['id'], (int) $u['id'], $c, !empty($j['moon']), [
            'name' => isset($j['name']) ? mb_substr((string) $j['name'], 0, 60) : null,
            'note' => isset($j['note']) ? mb_substr((string) $j['note'], 0, 200) : null,
            'loot' => isset($j['loot']) ? max(0, (int) $j['loot']) : null,
            'report' => $report,
            'spied_at' => isset($j['spied_at']) ? gmdate('c', (int) $j['spied_at']) : null,
        ]);
        return Response::json(['id' => $id]);
    }

    public function spaceTargetAction(Request $req): Response
    {
        $u = $this->me($req, true);
        $s = SpaceRepo::forMember((int) $req->params['id'], (int) $u['id']) ?? throw new NotFound();
        $res = SpaceRepo::targetAction((int) $s['id'], (int) $req->params['tid'], (int) $u['id'], (string) ($req->json()['action'] ?? ''), in_array($s['role'], ['owner', 'admin'], true), (int) ($req->json()['minutes'] ?? 90));
        return $res === true ? Response::json(['ok' => true]) : Response::json(['error' => $res], 409);
    }

    /** Partage d'un rapport (espionnage, combat, simulation) : page publique ou réservée à un espace. */
    public function shareReport(Request $req): Response
    {
        $u = $this->me($req, true);
        if ($r = $this->limit($req, 'report', 30, 600)) {
            return $r;
        }
        $j = $req->json();
        $kind = (string) ($j['kind'] ?? '');
        if (!in_array($kind, ['spy', 'combat', 'expedition', 'recycle', 'simulation'], true) || !is_array($j['data'] ?? null)) {
            return Response::json(['error' => 'invalid'], 422);
        }
        $data = json_encode($j['data'], JSON_UNESCAPED_UNICODE);
        if (strlen((string) $data) > 60000) {
            return Response::json(['error' => 'too_large'], 413);
        }
        $spaceId = null;
        if (!empty($j['space_id'])) {
            $s = SpaceRepo::forMember((int) $j['space_id'], (int) $u['id']) ?? throw new NotFound();
            $spaceId = (int) $s['id'];
        }
        $uid = isset($j['host']) ? Db::value('SELECT id FROM universe WHERE host = ?', [(string) $j['host']]) : null;
        $pid = substr(strtr(base64_encode(random_bytes(9)), '+/', '-_'), 0, 12);
        $apiKey = isset($j['api_key']) && preg_match('/^(sr|cr|rr|mr)-[a-z]{2,3}-\d+-[a-f0-9]{20,64}$/i', (string) $j['api_key']) ? (string) $j['api_key'] : null;
        // Même rapport (clé du jeu) déjà partagé par ce compte au même endroit : on renvoie le lien existant, pas de doublon
        if ($apiKey !== null) {
            $old = Db::value('SELECT public_id FROM report WHERE created_by = ? AND lower(api_key) = lower(?) AND space_id IS NOT DISTINCT FROM ? ORDER BY id LIMIT 1', [(int) $u['id'], $apiKey, $spaceId]);
            if ($old) {
                return Response::json(['id' => $old, 'url' => \Radar\Core\Config::appUrl() . '/r/' . $old, 'existing' => true], 200);
            }
        }
        Db::run(
            'INSERT INTO report (public_id, universe_id, kind, title, api_key, data, is_public, space_id, created_by) VALUES (?, ?, ?, ?, ?, CAST(? AS jsonb), ?, ?, ?)',
            [$pid, $uid ? (int) $uid : null, $kind, mb_substr((string) ($j['title'] ?? ''), 0, 120), $apiKey, $data, $spaceId === null && !empty($j['public']), $spaceId, (int) $u['id']]
        );
        return Response::json(['id' => $pid, 'url' => \Radar\Core\Config::appUrl() . '/r/' . $pid], 201);
    }

    /**
     * Lecture de clés de rapport (cr-, rr-, sr-, mr-) : ?cles=cr-fr-285-…,rr-fr-285-…
     * Répond { enabled, items: [{ key, kind, battle|harvest|spy }] , errors: { key: code } }.
     */
    public function reportKeys(Request $req): Response
    {
        if ($r = $this->limit($req, 'report-keys', 60, 600)) {
            return $r;
        }
        $keys = array_slice(ReportApi::keys((string) $req->get('cles', '')), 0, 12);
        if (!$keys) {
            return Response::json(['error' => 'bad_key'], 422);
        }
        $items = $errors = [];
        foreach ($keys as $k) {
            try {
                $items[] = ReportApi::get($k);
            } catch (ReportApiError $e) {
                $errors[$k] = $e->getMessage();
            }
        }
        return Response::json(['enabled' => ReportApi::enabled(), 'items' => $items, 'errors' => (object) $errors]);
    }

    /**
     * Enregistre un combat mis en forme, sans compte obligatoire. Le navigateur reçoit un jeton de propriétaire
     * (gardé chez lui) pour pouvoir le supprimer ; seul son empreinte est stockée.
     */
    public function shareCombat(Request $req): Response
    {
        if ($r = $this->limit($req, 'share-combat', 20, 600)) {
            return $r;
        }
        $j = $req->json();
        $battle = $j['battle'] ?? null;
        if (!is_array($battle) || !is_array($battle['participants'] ?? null) || !$battle['participants']) {
            return Response::json(['error' => 'invalid'], 422);
        }
        $payload = ['battle' => $battle, 'opts' => is_array($j['opts'] ?? null) ? $j['opts'] : [], 'harvests' => is_array($j['harvests'] ?? null) ? array_slice($j['harvests'], 0, 20) : []];
        $data = json_encode($payload, JSON_UNESCAPED_UNICODE);
        if ($data === false || strlen($data) > 80000) {
            return Response::json(['error' => 'too_large'], 413);
        }
        $image = null;
        if (is_string($j['image'] ?? null) && str_starts_with($j['image'], 'data:image/png;base64,')) {
            $bin = base64_decode(substr($j['image'], 22), true);
            if ($bin !== false && strlen($bin) <= 2500000 && str_starts_with($bin, "\x89PNG")) {
                $image = $bin;
            }
        }
        $skin = preg_match('/^[a-z]{2,12}$/', (string) ($j['skin'] ?? '')) ? (string) $j['skin'] : 'nuit';
        $user = Session::user();
        $owner = $user && \Radar\Core\Csrf::check($req) ? (int) $user['id'] : null;
        $uid = isset($j['host']) ? Db::value('SELECT id FROM universe WHERE host = ?', [(string) $j['host']]) : null;
        if (!$uid && !empty($j['universe_id'])) {
            $uid = Db::value('SELECT id FROM universe WHERE id = ?', [(int) $j['universe_id']]);
        }
        $pid = substr(strtr(base64_encode(random_bytes(9)), '+/', '-_'), 0, 12);
        $token = bin2hex(random_bytes(18));
        $apiKey = isset($j['api_key']) && preg_match(ReportApi::KEY_RX, (string) $j['api_key']) ? strtolower((string) $j['api_key']) : null;
        $pdo = Db::pdo();
        $st = $pdo->prepare('INSERT INTO report (public_id, universe_id, kind, title, api_key, data, is_public, created_by, owner_hash, image, skin)
            VALUES (?, ?, \'combat\', ?, ?, CAST(? AS jsonb), ?, ?, ?, ?, ?)');
        $st->bindValue(1, $pid);
        $st->bindValue(2, $uid ? (int) $uid : null, $uid ? \PDO::PARAM_INT : \PDO::PARAM_NULL);
        $st->bindValue(3, mb_substr(trim((string) ($j['title'] ?? '')), 0, 120));
        $st->bindValue(4, $apiKey);
        $st->bindValue(5, $data);
        $st->bindValue(6, !empty($j['public']), \PDO::PARAM_BOOL);
        $st->bindValue(7, $owner, $owner ? \PDO::PARAM_INT : \PDO::PARAM_NULL);
        $st->bindValue(8, hash('sha256', $token));
        $st->bindValue(9, $image, $image === null ? \PDO::PARAM_NULL : \PDO::PARAM_LOB);
        $st->bindValue(10, $skin);
        $st->execute();
        return Response::json(['id' => $pid, 'url' => \Radar\Core\Config::appUrl() . '/r/' . $pid, 'token' => $token], 201);
    }

    /** Suppression par le propriétaire : jeton reçu à l'enregistrement, ou compte qui l'a créé. */
    public function deleteCombat(Request $req): Response
    {
        $pid = (string) $req->params['pid'];
        $row = Db::one('SELECT id, owner_hash, created_by FROM report WHERE public_id = ?', [$pid]);
        if (!$row) {
            return Response::json(['error' => 'not_found'], 404);
        }
        $token = (string) ($req->json()['token'] ?? '');
        $user = Session::user();
        $ok = ($token !== '' && $row['owner_hash'] && hash_equals((string) $row['owner_hash'], hash('sha256', $token)))
            || ($user && $row['created_by'] && (int) $row['created_by'] === (int) $user['id'] && \Radar\Core\Csrf::check($req));
        if (!$ok) {
            return Response::json(['error' => 'forbidden'], 403);
        }
        Db::run('DELETE FROM report WHERE id = ?', [(int) $row['id']]);
        return Response::json(['ok' => true]);
    }

    /**
     * Planètes connues du joueur qui possède une planète à ces coordonnées (carte publique du jeu, hebdomadaire).
     * ?host=s285-fr.ogame.gameforge.com&c=2:490:8 → { player, planets[], map_at, universe }
     */
    /**
     * Danger autour des anomalies Orion (extension, onglet Scanner / Missions).
     * GET ?host=&cs=5:372,5:379&range=10&top=100&me=<id joueur jeu>&ally=<id alliance jeu>
     * Pour chaque système : joueurs qui y ont une planète, et top militaires (rang <= top) à ±range systèmes.
     * Le joueur lui-même et son alliance sont ignorés. Données publiques (API OGame) uniquement.
     */
    public function orionDanger(Request $req): Response
    {
        if ($r = $this->guard($req, 60)) {
            return $r;
        }
        $u = Db::one('SELECT id, systems, donut_system FROM universe WHERE host = ?', [$req->str('host', '', 80)]);
        if (!$u) {
            return Response::json(['error' => 'not_tracked'], 404);
        }
        $range = max(0, min(50, $req->int('range', 10)));
        $top = max(1, min(1000, $req->int('top', 100)));
        $me = $req->int('me', 0);
        $ally = $req->int('ally', 0);
        $systems = max(1, (int) $u['systems']);
        $out = [];
        foreach (array_slice(array_unique(explode(',', $req->str('cs', '', 400))), 0, 20) as $c) {
            if (!preg_match('/^(\d{1,2}):(\d{1,3})$/', $c, $m)) {
                continue;
            }
            [$g, $sys] = [(int) $m[1], (int) $m[2]];
            // Plage de systèmes, avec bouclage si l'univers est circulaire
            $list = [];
            for ($d = -$range; $d <= $range; $d++) {
                $x = $sys + $d;
                if ($x < 1 || $x > $systems) {
                    if (!$u['donut_system']) {
                        continue;
                    }
                    $x = (($x - 1) % $systems + $systems) % $systems + 1;
                }
                $list[$x] = true;
            }
            $in = implode(',', array_keys($list) ?: [0]);
            $rows = Db::all("SELECT pl.game_id, pl.name, pl.status, a.tag AS ally_tag, pc.r_military, pc.military,
                    min(least(abs(p.system - ?), ? - abs(p.system - ?))) AS dist, bool_or(p.system = ?) AS here, bool_or((p.moon_size IS NOT NULL OR p.moon_game_id IS NOT NULL) AND p.system = ?) AS moon_here
                FROM planet p JOIN player pl ON pl.id = p.player_id
                LEFT JOIN alliance a ON a.id = pl.alliance_id
                LEFT JOIN player_current pc ON pc.player_id = pl.id
                WHERE p.universe_id = ? AND p.galaxy = ? AND p.system IN ($in) AND p.deleted_at IS NULL
                  AND pl.game_id <> ? AND (a.game_id IS NULL OR a.game_id <> ?)
                GROUP BY pl.game_id, pl.name, pl.status, a.tag, pc.r_military, pc.military",
                [$sys, $u['donut_system'] ? $systems : 100000, $sys, $sys, $sys, (int) $u['id'], $g, $me, $ally]);
            $here = $near = [];
            foreach ($rows as $r) {
                $p = ['id' => (int) $r['game_id'], 'name' => $r['name'], 'status' => $r['status'], 'ally' => $r['ally_tag'],
                    'rank' => $r['r_military'] === null ? null : (int) $r['r_military'], 'moon' => $r['moon_here'] === true || $r['moon_here'] === 't', 'dist' => (int) $r['dist']];
                $isTop = $p['rank'] !== null && $p['rank'] <= $top;
                $inactive = (bool) preg_match('/[iIvb]/', (string) $r['status']);   // inactif, vacances, banni : pas une menace
                if ($r['here'] === true || $r['here'] === 't') {
                    $p['top'] = $isTop && !$inactive;
                    $here[] = $p;
                } elseif ($isTop && !$inactive) {
                    $near[] = $p;
                }
            }
            usort($here, fn($a, $b) => ($a['rank'] ?? PHP_INT_MAX) <=> ($b['rank'] ?? PHP_INT_MAX));
            usort($near, fn($a, $b) => ($a['rank'] ?? PHP_INT_MAX) <=> ($b['rank'] ?? PHP_INT_MAX));
            $sysTop = count(array_filter($here, fn($p) => $p['top']));
            $out["$g:$sys"] = ['level' => $sysTop > 0 ? 'danger' : (count($near) ? 'warning' : 'safe'),
                'system_top' => $sysTop, 'range_top' => count($near), 'here' => array_slice($here, 0, 15), 'near' => array_slice($near, 0, 15)];
        }
        return Response::json(['range' => $range, 'top' => $top, 'systems' => $out]);
    }

    public function playerPlanetsAt(Request $req): Response
    {
        if ($r = $this->guard($req, 60)) {
            return $r;
        }
        $u = Db::one('SELECT id, galaxies, systems, donut_galaxy, donut_system FROM universe WHERE host = ?', [$req->str('host', '', 80)]);
        if (!$u || !preg_match('/^(\d{1,2}):(\d{1,3}):(\d{1,2})$/', $req->str('c', '', 12), $m)) {
            return Response::json(['error' => 'not_tracked'], 404);
        }
        $pl = Db::one('SELECT player_id FROM planet WHERE universe_id = ? AND galaxy = ? AND system = ? AND position = ? AND deleted_at IS NULL',
            [(int) $u['id'], (int) $m[1], (int) $m[2], (int) $m[3]]);
        $mapAt = Db::value("SELECT COALESCE(to_char(to_timestamp(api_timestamp) AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"'), to_char(last_ok AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"'))
            FROM fetch_state WHERE universe_id = ? AND file = 'universe.xml'", [(int) $u['id']]);
        if (!$pl) {
            return Response::json(['player' => null, 'planets' => [], 'map_at' => $mapAt, 'universe' => self::pub(Db::one('SELECT * FROM universe WHERE id = ?', [(int) $u['id']]))]);
        }
        $p = Stats::player((int) $u['id'], (int) $pl['player_id']);
        $rows = Stats::planets((int) $p['id']);
        // Planète mère : la première créée, donc le plus petit identifiant du jeu
        $ids = array_filter(array_map(fn($x) => (int) $x['game_id'], $rows), fn($id) => $id > 0);
        $homeId = $ids ? min($ids) : 0;
        // Lune : taille connue (carte publique) ou lune vue en galaxie par l'extension (identifiant sans taille)
        $planets = array_map(fn($x) => ['coords' => $x['galaxy'] . ':' . $x['system'] . ':' . $x['position'], 'name' => $x['name'],
            'moon' => $x['moon_size'] !== null || $x['moon_game_id'] !== null,
            'moon_size' => $x['moon_size'] !== null ? (int) $x['moon_size'] : null, 'home' => $homeId > 0 && (int) $x['game_id'] === $homeId,
            'first_seen' => $x['first_seen'], 'recent' => $x['recent_event']],
            $rows);
        $scores = [];
        foreach (['total', 'economy', 'research', 'military', 'military_built', 'military_destroyed', 'military_lost', 'honor'] as $c) {
            if (array_key_exists($c, $p)) {
                $scores[$c] = ['points' => $p[$c] === null ? null : (int) $p[$c], 'rank' => $p['r_' . $c] === null ? null : (int) $p['r_' . $c], 'delta_24h' => ($p['d_' . $c] ?? null) === null ? null : (int) $p['d_' . $c]];
            }
        }
        // Dernière progression des points (approche de l'activité, à l'heure près)
        $lastMove = Db::value("SELECT max(ts) FROM (SELECT ts, total, lag(total) OVER (ORDER BY ts) AS prev FROM score_hourly WHERE player_id = ? AND ts > now() - interval '7 days') x WHERE total IS DISTINCT FROM prev AND prev IS NOT NULL", [(int) $p['id']]);
        $events = array_map(fn($e) => ['type' => $e['type'], 'at' => $e['created_at'], 'data' => json_decode((string) ($e['data'] ?? 'null'), true)],
            Stats::events(['universe_id' => (int) $u['id'], 'player_id' => (int) $p['id']], 12));
        return Response::json(['player' => ['id' => (int) $p['id'], 'game_id' => (int) $p['game_id'], 'name' => $p['name'], 'status' => $p['status'],
                'alliance' => $p['alliance_id'] ? ['tag' => $p['alliance_tag'], 'name' => $p['alliance_name']] : null,
                'url' => \Radar\Core\Config::appUrl() . \Radar\Repo\Universes::base((int) $u['id']) . '/joueur/' . (int) $p['id'],
                'last_progress' => $lastMove, 'scores' => $scores],
            'planets' => $planets, 'events' => $events, 'map_at' => $mapAt,
            'universe' => self::pub(Db::one('SELECT * FROM universe WHERE id = ?', [(int) $u['id']]))], 200, ['Cache-Control' => 'public, max-age=300']);
    }
}
