<?php
declare(strict_types=1);

namespace Radar\Collector;

use Radar\Core\Config;
use Radar\Core\Db;
use Radar\Core\Log;
use Radar\Ogame\Source;
use Radar\Ogame\XmlParser;

/**
 * Importe les fichiers de l'API d'un univers et produit les événements.
 *
 * Ordre : serverData → alliances → players → universe → highscore (joueurs puis alliances).
 * Lors du tout premier import d'un fichier, aucun événement n'est émis (sinon chaque joueur serait « nouveau »).
 */
final class Collector
{
    /**
     * Intervalle minimal entre deux téléchargements de chaque fichier, en secondes.
     * Les classements sont publiés toutes les heures, les listes de joueurs et d'alliances une fois par jour,
     * la carte de l'univers une fois par semaine : on reste sobre envers les serveurs du jeu.
     */
    public const INTERVALS = [
        'serverData.xml' => 86400,
        'alliances.xml' => 3 * 3600,
        'players.xml' => 3 * 3600,
        'universe.xml' => 6 * 3600,
        'highscore.xml' => 3600,
    ];

    /**
     * Délai minimal de rafraîchissement côté jeu (forum ToolDev, fil 310) : le fichier est régénéré
     * à la première requête qui suit « timestamp + délai ». Avant, le jeu renvoie la même version.
     */
    public const GAME_REFRESH = [
        'serverData.xml' => 86400,
        'alliances.xml' => 86400,
        'players.xml' => 86400,
        'universe.xml' => 7 * 86400,
        'highscore.xml' => 3600,
    ];

    /** Marge après l'heure prévue, et délai avant de réessayer si le fichier n'a pas encore changé. */
    private const REFRESH_MARGIN = 120;
    private const RETRY_AFTER = 900;

    private array $events = [];
    /** Serveur injoignable pendant ce passage : on n'essaie pas ses autres fichiers. */
    private bool $unreachable = false;

    public function __construct(private Source $source, private bool $force = false)
    {
    }

    /** Ajoute un univers à suivre et importe ses réglages. */
    public function addUniverse(string $host): array
    {
        if (!preg_match('/^s(\d+)-([a-z]{2,3})\.ogame\.gameforge\.com$/', $host, $m)) {
            throw new \InvalidArgumentException('Hôte attendu : sNNN-xx.ogame.gameforge.com');
        }
        Db::run(
            'INSERT INTO universe (community, number, host) VALUES (?, ?, ?) ON CONFLICT (host) DO UPDATE SET active = TRUE',
            [$m[2], (int) $m[1], $host]
        );
        $u = Db::one('SELECT * FROM universe WHERE host = ?', [$host]);
        $this->collectServerData($u, true);
        return Db::one('SELECT * FROM universe WHERE id = ?', [$u['id']]);
    }

    /** Découvre les univers d'une communauté à partir d'un serveur de la communauté. */
    public function discover(string $seedHost): array
    {
        $r = $this->source->fetch($seedHost, 'universes.xml');
        if ($r['status'] !== 200 || $r['body'] === null) {
            throw new \RuntimeException('universes.xml indisponible sur ' . $seedHost);
        }
        $added = [];
        foreach (XmlParser::universes($r['body']) as $u) {
            try {
                $added[] = $this->addUniverse($u['host'])['host'];
            } catch (\Throwable $e) {
                Log::warn('univers ignoré', ['host' => $u['host'], 'err' => $e->getMessage()]);
            }
        }
        return $added;
    }

    /**
     * Synchronise la liste des univers suivis avec le lobby de Gameforge :
     * ajoute les nouveaux, réactive ceux qui rouvrent, arrête la collecte de ceux qui ferment (l'historique reste).
     * En cas d'échec du lobby, repli sur universes.xml d'un univers déjà connu de chaque communauté.
     * @param string[] $communities
     * @return array{added:string[], closed:string[], source:string}
     */
    /**
     * Communautés suivies : le choix fait dans /admin s'il existe, sinon OGAME_COMMUNITIES du fichier .env.
     * « all » = toutes, y compris les pays qui ouvriront plus tard.
     */
    public static function communities(): array
    {
        $v = Db::value("SELECT value->>'list' FROM app_setting WHERE key = 'communities'");
        if (is_string($v)) {
            $list = json_decode($v, true);
            if (is_array($list)) {
                return array_values(array_filter($list, 'is_string'));
            }
        }
        return Config::list('OGAME_COMMUNITIES', 'fr');
    }

    public function syncUniverses(array $communities): array
    {
        $added = [];
        $closed = [];
        try {
            // Le lobby est lu en entier pour que /admin puisse proposer tous les pays, avec leur nombre d'univers ouverts.
            $everything = \Radar\Ogame\Lobby::servers(['all']);
            $counts = [];
            foreach ($everything as $s) {
                if (!$s['closed']) {
                    $counts[$s['community']] = ($counts[$s['community']] ?? 0) + 1;
                }
            }
            ksort($counts);
            Db::run("INSERT INTO app_setting (key, value) VALUES ('lobby_communities', jsonb_build_object('counts', CAST(? AS jsonb), 'at', now()))
                     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value", [json_encode((object) $counts)]);
            $all = in_array('all', $communities, true);
            $servers = array_values(array_filter($everything, fn ($s) => $all || in_array($s['community'], $communities, true)));
            $source = 'lobby';
        } catch (\Throwable $e) {
            Log::warn('lobby OGame indisponible, repli sur universes.xml', ['err' => $e->getMessage()]);
            $servers = [];
            $source = 'universes.xml';
            foreach (array_diff($communities, ['all']) as $cc) {
                $seed = Db::value('SELECT host FROM universe WHERE community = ? ORDER BY active DESC, number DESC LIMIT 1', [$cc])
                    ?? sprintf('s1-%s.ogame.gameforge.com', $cc);
                try {
                    $r = $this->source->fetch($seed, 'universes.xml');
                    foreach ($r['body'] ? XmlParser::universes($r['body']) : [] as $u) {
                        if (preg_match('/^s(\d+)-([a-z]{2,3})\./', $u['host'], $m)) {
                            $servers[] = ['host' => $u['host'], 'community' => $m[2], 'number' => (int) $m[1], 'name' => '', 'closed' => false];
                        }
                    }
                } catch (\Throwable $e2) {
                    Log::warn('universes.xml indisponible', ['seed' => $seed, 'err' => $e2->getMessage()]);
                }
            }
        }
        $known = [];
        foreach (Db::all('SELECT host, active FROM universe') as $row) {
            $known[$row['host']] = (bool) $row['active'];
        }
        foreach ($servers as $s) {
            if ($s['closed']) {
                if (($known[$s['host']] ?? false) === true) {
                    Db::run('UPDATE universe SET active = FALSE, updated_at = now() WHERE host = ?', [$s['host']]);
                    $closed[] = $s['host'];
                }
                continue;
            }
            if (!isset($known[$s['host']])) {
                try {
                    $this->addUniverse($s['host']);
                    if ($s['name'] !== '') {
                        Db::run("UPDATE universe SET name = ? WHERE host = ? AND name = ''", [$s['name'], $s['host']]);
                    }
                    $added[] = $s['host'];
                } catch (\Throwable $e) {
                    Log::warn('univers non ajouté', ['host' => $s['host'], 'err' => $e->getMessage()]);
                }
            }
        }
        // Informations du lobby (joueurs en ligne, date d'ouverture, catégorie…), y compris pour les univers ajoutés à l'instant.
        foreach ($servers as $s) {
            if (isset($s['online']) || isset($s['opened'])) {
                Db::run('UPDATE universe SET players_online = ?, lobby_players = ?, opened_at = COALESCE(CAST(? AS timestamptz), opened_at),
                                    category = COALESCE(?, category), recommended = ?, signup_closed = ?, lobby_at = now()
                             WHERE host = ?',
                    [$s['online'], $s['players'] ?? null, $s['opened'] ?? null, $s['category'] ?? null,
                     !empty($s['recommended']), !empty($s['signup_closed']), $s['host']]);
            }
        }
        // Univers des communautés suivies que le lobby ne liste plus (fermés, fusionnés ou mal saisis) : collecte arrêtée.
        if ($source === 'lobby' && $servers) {
            $listed = array_column($servers, 'host');
            $all = in_array('all', $communities, true);
            foreach (Db::all('SELECT host, community FROM universe WHERE active') as $row) {
                if (($all || in_array($row['community'], $communities, true)) && !in_array($row['host'], $listed, true)
                    && !str_starts_with($row['host'], 's999-')) {
                    Db::run('UPDATE universe SET active = FALSE, updated_at = now() WHERE host = ?', [$row['host']]);
                    $closed[] = $row['host'];
                }
            }
        }
        Log::info('liste des univers synchronisée', ['source' => $source, 'ajoutés' => count($added), 'fermés' => count($closed)]);
        return ['added' => $added, 'closed' => $closed, 'source' => $source];
    }

    /** Collecte tout ce qui est dû pour tous les univers actifs. */
    public function runAll(): array
    {
        $stats = [];
        $digestAt = time();
        foreach (Db::all('SELECT * FROM universe WHERE active ORDER BY id') as $u) {
            // Collecte longue (beaucoup d'univers) : les résumés Discord de l'heure partent quand même à temps
            if (time() - $digestAt >= 60) {
                $digestAt = time();
                try {
                    \Radar\Service\DiscordDigest::runDue();
                    \Radar\Service\DiscordLive::flush();
                } catch (\Throwable $e) {
                    Log::error('résumés discord', ['err' => $e->getMessage()]);
                }
            }
            try {
                $stats[$u['host']] = $this->collectUniverse($u);
            } catch (\Throwable $e) {
                Log::error('collecte en échec', ['host' => $u['host'], 'err' => $e->getMessage()]);
                $stats[$u['host']] = ['error' => $e->getMessage()];
            }
        }
        return $stats;
    }

    public function collectUniverse(array $u): array
    {
        $this->events = [];
        $this->unreachable = false;
        $done = [];
        if ($this->collectServerData($u)) {
            $done[] = 'serverData';
            $u = Db::one('SELECT * FROM universe WHERE id = ?', [$u['id']]);
        }
        if ($this->step($u, 'alliances.xml', fn(string $xml, bool $initial) => $this->importAlliances($u, $xml, $initial))) {
            $done[] = 'alliances';
        }
        if ($this->step($u, 'players.xml', fn(string $xml, bool $initial) => $this->importPlayers($u, $xml, $initial))) {
            $done[] = 'players';
        }
        if ($this->step($u, 'universe.xml', fn(string $xml, bool $initial) => $this->importPlanets($u, $xml, $initial))) {
            $done[] = 'universe';
        }
        if ($this->collectHighscores($u)) {
            $done[] = 'highscore';
        }
        $n = (new EventWriter())->write((int) $u['id'], $this->events);
        return ['files' => $done, 'events' => $n];
    }

    // ---------------------------------------------------------------------
    // Planification et cache
    // ---------------------------------------------------------------------

    private function state(int $uid, string $key): ?array
    {
        return Db::one('SELECT * FROM fetch_state WHERE universe_id = ? AND file = ?', [$uid, $key]);
    }

    private function due(?array $state, string $file): bool
    {
        if ($this->force || $state === null || $state['last_fetch'] === null) {
            return true;
        }
        $last = strtotime($state['last_fetch'] . ' UTC');
        // Après une erreur : nouvel essai dans 5, 10, 20, 40 puis 60 min (ou le délai demandé par le serveur).
        if ($state['last_error'] !== null) {
            return time() - $last >= self::retryDelay($state);
        }
        $apiTs = $state['api_timestamp'] !== null ? (int) $state['api_timestamp'] : null;
        // Version connue sans erreur : on attend l'heure où le jeu publiera la suivante, puis on réessaie toutes les 15 min.
        if ($apiTs !== null && $state['last_error'] === null && isset(self::GAME_REFRESH[$file])) {
            return time() >= $apiTs + self::GAME_REFRESH[$file] + self::REFRESH_MARGIN && time() - $last >= self::RETRY_AFTER;
        }
        return $last + (self::INTERVALS[$file] ?? 3600) <= time();
    }

    /** Délai avant un nouvel essai après une erreur, en secondes. */
    public static function retryDelay(array $state): int
    {
        $n = max(1, (int) ($state['fail_count'] ?? 1));
        return max((int) ($state['retry_after'] ?? 0), min(3600, 300 * 2 ** min($n - 1, 4)));
    }

    private function saveState(int $uid, string $key, array $r, ?int $apiTs, ?string $error = null): void
    {
        Db::run(
            'INSERT INTO fetch_state (universe_id, file, api_timestamp, last_modified, etag, last_fetch, last_status, last_error, fail_count, last_ok, retry_after)
             VALUES (:u, :f, :ts, :lm, :et, now(), :st, :err, CASE WHEN CAST(:err AS text) IS NULL THEN 0 ELSE 1 END,
                     CASE WHEN CAST(:err AS text) IS NULL THEN now() END, :ra)
             ON CONFLICT (universe_id, file) DO UPDATE SET
               api_timestamp = COALESCE(EXCLUDED.api_timestamp, fetch_state.api_timestamp),
               last_modified = COALESCE(EXCLUDED.last_modified, fetch_state.last_modified),
               etag = COALESCE(EXCLUDED.etag, fetch_state.etag),
               last_fetch = now(), last_status = EXCLUDED.last_status, last_error = EXCLUDED.last_error,
               fail_count = CASE WHEN EXCLUDED.last_error IS NULL THEN 0 ELSE fetch_state.fail_count + 1 END,
               last_ok = CASE WHEN EXCLUDED.last_error IS NULL THEN now() ELSE fetch_state.last_ok END,
               retry_after = EXCLUDED.retry_after',
            ['u' => $uid, 'f' => $key, 'ts' => $apiTs, 'lm' => $r['last_modified'] ?? null, 'et' => $r['etag'] ?? null, 'st' => $r['status'] ?? 0, 'err' => $error, 'ra' => $r['retry_after'] ?? null]
        );
    }

    /**
     * Télécharge un fichier s'il est dû et nouveau, puis appelle $import.
     * @return bool true si le fichier a été importé
     */
    private function step(array $u, string $file, callable $import, array $query = [], ?string $key = null): bool
    {
        $key ??= $file;
        $uid = (int) $u['id'];
        $state = $this->state($uid, $key);
        if ($this->unreachable || !$this->due($state, $file)) {
            return false;
        }
        try {
            $r = $this->source->fetch($u['host'], $file, $query, $state ?? []);
        } catch (\Throwable $e) {
            $this->saveState($uid, $key, ['status' => 0], null, $e->getMessage());
            Log::warn('serveur injoignable, univers ignoré pour ce passage', ['host' => $u['host'], 'file' => $key, 'err' => $e->getMessage()]);
            $this->unreachable = true;
            return false;
        }
        if ($r['status'] !== 200 || $r['body'] === null) {
            $this->saveState($uid, $key, $r, null, $r['status'] === 304 ? null : 'HTTP ' . $r['status']);
            // Serveur surchargé ou en maintenance : on ne lui demande plus rien pendant ce passage.
            if (in_array($r['status'], [429, 502, 503, 504], true)) {
                $this->unreachable = true;
                Log::warn('serveur du jeu indisponible, univers remis à plus tard', ['host' => $u['host'], 'file' => $key, 'status' => $r['status']]);
            }
            return false;
        }
        $ts = XmlParser::timestamp($r['body']);
        if (!$this->force && $state && $ts !== null && (int) $state['api_timestamp'] === $ts) {
            $this->saveState($uid, $key, $r, $ts);
            return false;
        }
        $initial = $state === null || $state['api_timestamp'] === null;
        try {
            Db::transaction(fn() => $import($r['body'], $initial, $ts));
        } catch (\RuntimeException $e) {
            // Fichier refusé (contenu inattendu) : on garde l'ancienne version et on réessaiera.
            $this->saveState($uid, $key, $r, null, $e->getMessage());
            return false;
        }
        $this->saveState($uid, $key, $r, $ts);
        Log::info('fichier importé', ['host' => $u['host'], 'file' => $key]);
        return true;
    }

    private function event(string $type, array $refs = [], array $data = []): void
    {
        $this->events[] = ['type' => $type, 'refs' => $refs, 'data' => $data];
    }

    // ---------------------------------------------------------------------
    // serverData
    // ---------------------------------------------------------------------

    private function collectServerData(array $u, bool $force = false): bool
    {
        $before = $this->force;
        $this->force = $this->force || $force;
        try {
            return $this->step($u, 'serverData.xml', function (string $xml) use ($u): void {
                $d = XmlParser::serverData($xml);
                Db::run(
                    'UPDATE universe SET name = :name, language = :lang, timezone = :tz, speed = :speed,
                       speed_fleet_peaceful = :sfp, speed_fleet_war = :sfw, speed_fleet_holding = :sfh,
                       galaxies = :gal, systems = :sys, donut_galaxy = :dg, donut_system = :ds,
                       debris_factor = :df, debris_factor_def = :dfd, deut_save_factor = :dsf, top_score = :top,
                       settings = CAST(:settings AS jsonb), updated_at = now()
                     WHERE id = :id',
                    [
                        'name' => $d['name'], 'lang' => $d['language'], 'tz' => $d['timezone'], 'speed' => $d['speed'],
                        'sfp' => $d['speed_fleet_peaceful'], 'sfw' => $d['speed_fleet_war'], 'sfh' => $d['speed_fleet_holding'],
                        'gal' => $d['galaxies'], 'sys' => $d['systems'], 'dg' => $d['donut_galaxy'], 'ds' => $d['donut_system'],
                        'df' => (string) $d['debris_factor'], 'dfd' => (string) $d['debris_factor_def'], 'dsf' => (string) $d['deut_save_factor'],
                        'top' => $d['top_score'], 'settings' => json_encode($d['settings'], JSON_UNESCAPED_UNICODE), 'id' => (int) $u['id'],
                    ]
                );
            });
        } finally {
            $this->force = $before;
        }
    }

    // ---------------------------------------------------------------------
    // Alliances
    // ---------------------------------------------------------------------

    private function importAlliances(array $u, string $xml, bool $initial): void
    {
        $uid = (int) $u['id'];
        $incoming = XmlParser::alliances($xml);
        $existing = [];
        foreach (Db::all('SELECT id, game_id, name, tag, open, deleted_at FROM alliance WHERE universe_id = ?', [$uid]) as $row) {
            $existing[(int) $row['game_id']] = $row;
        }
        foreach ($incoming as $gid => $a) {
            $old = $existing[$gid] ?? null;
            $found = $a['found_date'] ? gmdate('c', $a['found_date']) : null;
            $row = Db::one(
                'INSERT INTO alliance (universe_id, game_id, name, tag, founder_game_id, found_date, homepage, logo, open, member_count, last_seen, deleted_at)
                 VALUES (:u, :g, :n, :t, :f, :fd, :h, :l, :o, :mc, now(), NULL)
                 ON CONFLICT (universe_id, game_id) DO UPDATE SET name = EXCLUDED.name, tag = EXCLUDED.tag,
                   founder_game_id = EXCLUDED.founder_game_id, found_date = EXCLUDED.found_date, homepage = EXCLUDED.homepage,
                   logo = EXCLUDED.logo, open = EXCLUDED.open, member_count = EXCLUDED.member_count, last_seen = now(), deleted_at = NULL
                 RETURNING id',
                ['u' => $uid, 'g' => $gid, 'n' => $a['name'], 't' => $a['tag'], 'f' => $a['founder'], 'fd' => $found,
                 'h' => $a['homepage'], 'l' => $a['logo'], 'o' => $a['open'], 'mc' => count($a['members'])]
            );
            $aid = (int) $row['id'];
            if ($initial) {
                continue;
            }
            if ($old === null || $old['deleted_at'] !== null) {
                $this->event('alliance_new', ['alliance_id' => $aid], ['tag' => $a['tag'], 'name' => $a['name']]);
                continue;
            }
            if ($old['tag'] !== $a['tag'] || $old['name'] !== $a['name']) {
                $this->event('alliance_rename', ['alliance_id' => $aid], ['old_tag' => $old['tag'], 'old_name' => $old['name'], 'tag' => $a['tag'], 'name' => $a['name']]);
            }
            $oldOpen = $old['open'] === null ? null : (bool) $old['open'];
            if ($a['open'] !== null && $oldOpen !== null && $oldOpen !== $a['open']) {
                $this->event('alliance_recruitment', ['alliance_id' => $aid], ['open' => $a['open']]);
            }
        }
        foreach ($existing as $gid => $old) {
            if (!isset($incoming[$gid]) && $old['deleted_at'] === null) {
                Db::run('UPDATE alliance SET deleted_at = now(), member_count = 0 WHERE id = ?', [(int) $old['id']]);
                if (!$initial) {
                    $this->event('alliance_dissolved', ['alliance_id' => (int) $old['id']], ['tag' => $old['tag'], 'name' => $old['name']]);
                }
            }
        }
    }

    // ---------------------------------------------------------------------
    // Joueurs
    // ---------------------------------------------------------------------

    private function importPlayers(array $u, string $xml, bool $initial): void
    {
        $uid = (int) $u['id'];
        $incoming = XmlParser::players($xml);
        $allianceMap = [];
        foreach (Db::all('SELECT id, game_id, tag, name FROM alliance WHERE universe_id = ?', [$uid]) as $a) {
            $allianceMap[(int) $a['game_id']] = $a;
        }
        $existing = [];
        foreach (Db::all('SELECT id, game_id, name, status, alliance_id, deleted_at, extract(epoch FROM first_seen)::bigint AS since FROM player WHERE universe_id = ?', [$uid]) as $p) {
            $existing[(int) $p['game_id']] = $p;
        }
        // Date du fichier : un joueur référencé depuis la galaxie après cette date n'y est pas encore, il n'est pas supprimé
        $fileTs = preg_match('/timestamp="(\d+)"/', substr($xml, 0, 400), $tm) ? (int) $tm[1] : time();
        $allianceById = [];
        foreach ($allianceMap as $a) {
            $allianceById[(int) $a['id']] = $a;
        }

        $rows = [];
        foreach ($incoming as $gid => $p) {
            $aid = $p['alliance'] !== null && isset($allianceMap[$p['alliance']]) ? (int) $allianceMap[$p['alliance']]['id'] : null;
            $rows[] = [$uid, $gid, $p['name'], $p['status'], $aid];
        }
        Db::bulkInsert(
            'player',
            ['universe_id', 'game_id', 'name', 'status', 'alliance_id'],
            $rows,
            'ON CONFLICT (universe_id, game_id) DO UPDATE SET name = EXCLUDED.name, status = EXCLUDED.status,
               alliance_id = EXCLUDED.alliance_id, last_seen = now(), deleted_at = NULL'
        );
        $ids = [];
        foreach (Db::all('SELECT id, game_id FROM player WHERE universe_id = ?', [$uid]) as $p) {
            $ids[(int) $p['game_id']] = (int) $p['id'];
        }

        foreach ($incoming as $gid => $p) {
            $pid = $ids[$gid];
            $old = $existing[$gid] ?? null;
            $newAid = $p['alliance'] !== null && isset($allianceMap[$p['alliance']]) ? (int) $allianceMap[$p['alliance']]['id'] : null;
            if ($old === null || $old['deleted_at'] !== null) {
                if ($newAid !== null) {
                    $this->openMembership($pid, $newAid, $allianceById[$newAid] ?? null, $initial);
                }
                if (!$initial) {
                    $this->event('player_new', ['player_id' => $pid], ['name' => $p['name']]);
                }
                continue;
            }
            if ($old['name'] !== $p['name']) {
                Db::run('INSERT INTO name_history (player_id, old_name, new_name) VALUES (?, ?, ?)', [$pid, $old['name'], $p['name']]);
                if (!$initial) {
                    $this->event('name_change', ['player_id' => $pid], ['old' => $old['name'], 'new' => $p['name']]);
                }
            }
            if ($old['status'] !== $p['status'] && !$initial) {
                foreach (StatusDiff::events($old['status'], $p['status']) as $type) {
                    $this->event($type, ['player_id' => $pid], ['from' => $old['status'], 'to' => $p['status']]);
                }
            }
            $oldAid = $old['alliance_id'] !== null ? (int) $old['alliance_id'] : null;
            if ($oldAid !== $newAid) {
                Db::run('UPDATE membership_history SET left_at = now() WHERE player_id = ? AND left_at IS NULL', [$pid]);
                if ($oldAid !== null && !$initial) {
                    $a = $allianceById[$oldAid] ?? null;
                    $this->event('alliance_leave', ['player_id' => $pid, 'alliance_id' => $oldAid], ['tag' => $a['tag'] ?? null]);
                }
                if ($newAid !== null) {
                    $this->openMembership($pid, $newAid, $allianceById[$newAid] ?? null, $initial);
                    if (!$initial) {
                        $a = $allianceById[$newAid] ?? null;
                        $this->event('alliance_join', ['player_id' => $pid, 'alliance_id' => $newAid], ['tag' => $a['tag'] ?? null]);
                    }
                }
            }
        }
        foreach ($existing as $gid => $old) {
            if (!isset($incoming[$gid]) && $old['deleted_at'] === null && (int) $old['since'] < $fileTs) {
                Db::run('UPDATE player SET deleted_at = now() WHERE id = ?', [(int) $old['id']]);
                Db::run('UPDATE membership_history SET left_at = now() WHERE player_id = ? AND left_at IS NULL', [(int) $old['id']]);
                if (!$initial) {
                    $this->event('player_deleted', ['player_id' => (int) $old['id']], ['name' => $old['name']]);
                }
            }
        }
    }

    private function openMembership(int $pid, int $aid, ?array $alliance, bool $initial): void
    {
        $open = Db::value('SELECT id FROM membership_history WHERE player_id = ? AND left_at IS NULL', [$pid]);
        if ($open) {
            return;
        }
        // Au premier import, la date d'arrivée réelle est inconnue : on la laisse à maintenant.
        Db::run(
            'INSERT INTO membership_history (player_id, alliance_id, alliance_tag, alliance_name) VALUES (?, ?, ?, ?)',
            [$pid, $aid, $alliance['tag'] ?? null, $alliance['name'] ?? null]
        );
    }

    // ---------------------------------------------------------------------
    // Planètes et lunes
    // ---------------------------------------------------------------------

    private function importPlanets(array $u, string $xml, bool $initial): void
    {
        $uid = (int) $u['id'];
        $incoming = XmlParser::universe($xml);
        $playerIds = [];
        foreach (Db::all('SELECT id, game_id FROM player WHERE universe_id = ?', [$uid]) as $p) {
            $playerIds[(int) $p['game_id']] = (int) $p['id'];
        }
        $existing = [];
        foreach (Db::all('SELECT id, game_id, player_id, galaxy, system, position, moon_game_id, moon_size, deleted_at FROM planet WHERE universe_id = ?', [$uid]) as $row) {
            $existing[(int) $row['game_id']] = $row;
        }
        // Planètes relevées par l'extension du joueur depuis moins de 8 jours : plus fraîches que ce fichier, gardées telles quelles
        $fresh = [];
        foreach (Db::all("SELECT game_id FROM planet WHERE universe_id = ? AND ext_seen_at > now() - interval '8 days'", [$uid]) as $row) {
            $fresh[(int) $row['game_id']] = true;
        }
        $rows = [];
        foreach ($incoming as $gid => $p) {
            if (isset($fresh[$gid])) {
                continue;
            }
            $rows[] = [$uid, $gid, $playerIds[$p['player']] ?? null, $p['name'], $p['galaxy'], $p['system'], $p['position'], $p['moon_id'], $p['moon_name'], $p['moon_size']];
        }
        Db::bulkInsert(
            'planet',
            ['universe_id', 'game_id', 'player_id', 'name', 'galaxy', 'system', 'position', 'moon_game_id', 'moon_name', 'moon_size'],
            $rows,
            'ON CONFLICT (universe_id, game_id) DO UPDATE SET player_id = EXCLUDED.player_id, name = EXCLUDED.name,
               galaxy = EXCLUDED.galaxy, system = EXCLUDED.system, position = EXCLUDED.position,
               moon_game_id = EXCLUDED.moon_game_id, moon_name = EXCLUDED.moon_name, moon_size = EXCLUDED.moon_size,
               last_seen = now(), deleted_at = NULL'
        );
        if ($initial) {
            foreach ($existing as $gid => $old) {
                if (!isset($incoming[$gid]) && $old['deleted_at'] === null && !isset($fresh[$gid])) {
                    Db::run('UPDATE planet SET deleted_at = now() WHERE id = ?', [(int) $old['id']]);
                }
            }
            return;
        }
        $ids = [];
        foreach (Db::all('SELECT id, game_id FROM planet WHERE universe_id = ?', [$uid]) as $row) {
            $ids[(int) $row['game_id']] = (int) $row['id'];
        }
        foreach ($incoming as $gid => $p) {
            if (isset($fresh[$gid])) {
                continue;
            }
            $old = $existing[$gid] ?? null;
            $pid = $playerIds[$p['player']] ?? null;
            $coords = $p['galaxy'] . ':' . $p['system'] . ':' . $p['position'];
            $refs = ['player_id' => $pid, 'planet_id' => $ids[$gid] ?? null];
            if ($old === null || $old['deleted_at'] !== null) {
                $this->event('planet_new', $refs, ['coords' => $coords, 'name' => $p['name']]);
                if ($p['moon_id']) {
                    $this->event('moon_new', $refs, ['coords' => $coords, 'size' => $p['moon_size']]);
                }
                continue;
            }
            $oldCoords = $old['galaxy'] . ':' . $old['system'] . ':' . $old['position'];
            if ($oldCoords !== $coords) {
                $this->event('planet_relocated', $refs, ['from' => $oldCoords, 'to' => $coords]);
            }
            if ($old['moon_game_id'] === null && $p['moon_id'] !== null) {
                $this->event('moon_new', $refs, ['coords' => $coords, 'size' => $p['moon_size']]);
            } elseif ($old['moon_game_id'] !== null && $p['moon_id'] === null) {
                $this->event('moon_destroyed', $refs, ['coords' => $coords]);
            }
        }
        foreach ($existing as $gid => $old) {
            if (!isset($incoming[$gid]) && $old['deleted_at'] === null && !isset($fresh[$gid])) {
                Db::run('UPDATE planet SET deleted_at = now() WHERE id = ?', [(int) $old['id']]);
                $coords = $old['galaxy'] . ':' . $old['system'] . ':' . $old['position'];
                $this->event('planet_destroyed', ['player_id' => $old['player_id'] !== null ? (int) $old['player_id'] : null, 'planet_id' => (int) $old['id']], ['coords' => $coords]);
            }
        }
    }

    // ---------------------------------------------------------------------
    // Classements
    // ---------------------------------------------------------------------

    private function collectHighscores(array $u): bool
    {
        $imported = false;
        foreach ([1 => 'player', 2 => 'alliance'] as $category => $kind) {
            $files = [];
            $any = false;
            foreach (XmlParser::SCORE_TYPES as $type => $col) {
                $key = 'highscore.xml?' . $category . '/' . $type;
                $got = null;
                $ok = $this->step($u, 'highscore.xml', function (string $xml, bool $initial, ?int $ts) use (&$got, $category, $type, $u): void {
                    $data = XmlParser::highscore($xml);
                    // Le serveur renvoie parfois un autre classement que celui demandé (cache) : on l'écarte.
                    if ($data['category'] !== $category || $data['type'] !== $type) {
                        Log::warn('classement inattendu ignoré', ['host' => $u['host'], 'demandé' => "$category/$type", 'reçu' => $data['category'] . '/' . $data['type']]);
                        throw new \RuntimeException('classement inattendu');
                    }
                    $got = ['data' => $data, 'ts' => $ts];
                }, ['category' => $category, 'type' => $type], $key);
                if ($ok && $got !== null) {
                    $files[$col] = $got;
                    $any = true;
                }
            }
            if (!$any) {
                continue;
            }
            $imported = true;
            $new = Db::transaction(fn() => (new ScoreWriter())->write($u, $kind, $files));
            array_push($this->events, ...$new);
        }
        return $imported;
    }

    public function events(): array
    {
        return $this->events;
    }
}
