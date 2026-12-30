<?php

declare(strict_types=1);

namespace Radar\Service;

use Radar\Core\Config;
use Radar\Core\Db;
use Radar\Core\Log;

/**
 * Changements en galaxie publiés en direct par le bot Discord : nouvelles planètes, planètes disparues,
 * nouvelles lunes, lunes détruites, déménagements.
 *
 * Réglage par résumé d'univers (clé « live » de l'abonnement) : salon, types, alliances suivies, inclusion des
 * changements vus par l'API du jeu. Les événements sont relus dans la table event à partir du dernier envoyé
 * (live.last) et regroupés en un message par passage du worker (toutes les 20 s environ).
 */
final class DiscordLive
{
    public const TYPES = ['planet_new', 'planet_destroyed', 'moon_new', 'moon_destroyed', 'planet_relocated'];
    public const DEFAULT_TYPES = ['planet_new', 'planet_destroyed', 'moon_new', 'moon_destroyed'];

    /** Sources de l'extension (galaxie parcourue, liste des planètes du joueur). */
    private const EXT_SOURCES = ['galaxie', 'extension'];

    private const MAX_LINES = 30;

    private const TXT = [
        'fr' => ['testIntro' => 'Message d\'essai : ce salon recevra les changements de galaxie en direct.', 'testNone' => 'Aucun changement connu pour l\'instant dans cet univers.', 'title' => 'Galaxie · %s', 'more' => '… et %d autre(s) sur le site', 'src' => 'Vu par les joueurs équipés de l\'extension Radar Galactique', 'srcApi' => 'Vu par l\'extension Radar Galactique et l\'API du jeu',
            'planet_new' => 'Nouvelles planètes', 'planet_destroyed' => 'Planètes disparues', 'moon_new' => 'Nouvelles lunes', 'moon_destroyed' => 'Lunes détruites', 'planet_relocated' => 'Planètes déplacées',
            'unknown' => 'joueur inconnu', 'btn' => 'Ouvrir sur Radar Galactique'],
        'en' => ['testIntro' => 'Test message: this channel will receive live galaxy changes.', 'testNone' => 'No change known yet in this universe.', 'title' => 'Galaxy · %s', 'more' => '… and %d more on the site', 'src' => 'Seen by players using the Radar Galactique extension', 'srcApi' => 'Seen by the Radar Galactique extension and the game API',
            'planet_new' => 'New planets', 'planet_destroyed' => 'Planets gone', 'moon_new' => 'New moons', 'moon_destroyed' => 'Moons destroyed', 'planet_relocated' => 'Planets relocated',
            'unknown' => 'unknown player', 'btn' => 'Open on Radar Galactique'],
        'de' => ['testIntro' => 'Testnachricht: Dieser Kanal erhält Galaxie-Änderungen live.', 'testNone' => 'Noch keine Änderung in diesem Universum bekannt.', 'title' => 'Galaxie · %s', 'more' => '… und %d weitere auf der Website', 'src' => 'Gesehen von Spielern mit der Erweiterung Radar Galactique', 'srcApi' => 'Gesehen von der Erweiterung Radar Galactique und der Spiel-API',
            'planet_new' => 'Neue Planeten', 'planet_destroyed' => 'Verschwundene Planeten', 'moon_new' => 'Neue Monde', 'moon_destroyed' => 'Zerstörte Monde', 'planet_relocated' => 'Umgesiedelte Planeten',
            'unknown' => 'unbekannter Spieler', 'btn' => 'Auf Radar Galactique öffnen'],
        'es' => ['testIntro' => 'Mensaje de prueba: este canal recibirá los cambios de la galaxia en directo.', 'testNone' => 'Todavía no hay cambios conocidos en este universo.', 'title' => 'Galaxia · %s', 'more' => '… y %d más en el sitio', 'src' => 'Visto por jugadores con la extensión Radar Galactique', 'srcApi' => 'Visto por la extensión Radar Galactique y la API del juego',
            'planet_new' => 'Planetas nuevos', 'planet_destroyed' => 'Planetas desaparecidos', 'moon_new' => 'Lunas nuevas', 'moon_destroyed' => 'Lunas destruidas', 'planet_relocated' => 'Planetas trasladados',
            'unknown' => 'jugador desconocido', 'btn' => 'Abrir en Radar Galactique'],
    ];

    private const ICO = ['planet_new' => '🟢', 'planet_destroyed' => '🔴', 'moon_new' => '🌙', 'moon_destroyed' => '💥', 'planet_relocated' => '↪️'];

    private static int $at = 0;

    /** Réglage « live » complété des valeurs par défaut. */
    public static function settings(array $sub): array
    {
        $l = (array) ($sub['live'] ?? []);
        // Un salon par type de changement ; ancien format (un salon, une liste de types) converti à la lecture
        $routes = [];
        if (isset($l['routes']) && is_array($l['routes'])) {
            foreach (self::TYPES as $t) {
                if (preg_match('/^\d{5,25}$/', (string) ($l['routes'][$t] ?? ''))) {
                    $routes[$t] = (string) $l['routes'][$t];
                }
            }
        } elseif (!empty($l['channel'])) {
            foreach (array_intersect(self::TYPES, (array) ($l['types'] ?? self::DEFAULT_TYPES)) as $t) {
                $routes[$t] = (string) $l['channel'];
            }
        }
        return [
            'routes' => $routes,
            'channel' => $routes ? (string) reset($routes) : '',
            'types' => array_keys($routes),
            'api' => !empty($l['api']),
            'tags' => array_values(array_filter(array_map('strval', (array) ($l['tags'] ?? [])))),
            'last' => isset($l['last']) ? (int) $l['last'] : null,
            'sent_at' => $l['sent_at'] ?? null,
            'error' => $l['error'] ?? null,
        ];
    }

    /** Dernier événement connu : point de départ quand le direct est activé (rien d'ancien n'est republié). */
    public static function currentMax(): int
    {
        return (int) Db::value('SELECT coalesce(max(id), 0) FROM event');
    }

    /** Publie ce qui est arrivé depuis le dernier passage, pour chaque serveur qui suit sa galaxie en direct. */
    public static function flush(bool $force = false): int
    {
        if (!$force && time() - self::$at < 15) {
            return 0;
        }
        self::$at = time();
        if (!Discord::botEnabled()) {
            return 0;
        }
        $sent = 0;
        foreach (DiscordDigest::subscriptions() as $sub) {
            $l = self::settings($sub);
            if (!$l['routes']) {
                continue;
            }
            try {
                $sent += self::flushOne($sub, $l);
            } catch (\Throwable $e) {
                Log::warn('galaxie en direct discord', ['sub' => $sub['key'], 'err' => $e->getMessage()]);
            }
        }
        return $sent;
    }

    private static function mark(string $key, array $patch): void
    {
        Db::run("UPDATE app_setting SET value = jsonb_set(value, '{live}', coalesce(value->'live', '{}'::jsonb) || CAST(? AS jsonb)) WHERE key = ?",
            [json_encode($patch, JSON_UNESCAPED_UNICODE), $key]);
    }

    private static function flushOne(array $sub, array $l): int
    {
        $uni = (int) $sub['universe_id'];
        if ($l['last'] === null) {
            self::mark($sub['key'], ['last' => self::currentMax()]);
            return 0;
        }
        $rows = Db::all(
            "SELECT e.id, e.type, e.data, p.id AS pid, p.name AS pname, p.status, a.tag
               FROM event e LEFT JOIN player p ON p.id = e.player_id LEFT JOIN alliance a ON a.id = p.alliance_id
              WHERE e.universe_id = ? AND e.id > ? ORDER BY e.id LIMIT 500",
            [$uni, $l['last']]
        );
        if (!$rows) {
            return 0;
        }
        $last = (int) end($rows)['id'];
        $tags = array_map('mb_strtolower', $l['tags']);
        $groups = [];
        $seen = [];
        foreach ($rows as $r) {
            if (!in_array($r['type'], $l['types'], true)) {
                continue;
            }
            $d = json_decode((string) $r['data'], true) ?: [];
            if (!$l['api'] && !in_array((string) ($d['source'] ?? ''), self::EXT_SOURCES, true)) {
                continue;
            }
            if ($tags && !in_array(mb_strtolower((string) $r['tag']), $tags, true)) {
                continue;
            }
            $coords = (string) ($d['coords'] ?? $d['to'] ?? '');
            $dedup = $r['type'] . '|' . $coords . '|' . $r['pid'];
            if (isset($seen[$dedup])) {
                continue;
            }
            $seen[$dedup] = true;
            $groups[$r['type']][] = $r + ['d' => $d];
        }
        if (!$groups) {
            self::mark($sub['key'], ['last' => $last]);
            return 0;
        }
        // Un message par salon, avec les types de changements qui y vont
        $byChannel = [];
        foreach ($groups as $type => $list) {
            $byChannel[$l['routes'][$type]][$type] = $list;
        }
        $sent = 0;
        $errors = [];
        foreach ($byChannel as $channel => $g) {
            try {
                Discord::botPost((string) $channel, self::message($sub, $g));
                $sent++;
            } catch (\Throwable $e) {
                $errors[] = '#' . ($sub['names'][$channel] ?? $channel) . ' : ' . $e->getMessage();
            }
        }
        // On avance quand même : un salon fermé ne doit pas accumuler des centaines de lignes
        self::mark($sub['key'], ['last' => $last] + ($sent ? ['sent_at' => gmdate('c')] : []) + ['error' => $errors ? mb_substr(implode(' · ', $errors), 0, 300) : null]);
        return $sent;
    }

    /**
     * Message d'essai dans chaque salon choisi : les derniers changements connus de l'univers (ou rien s'il n'y en a pas),
     * pour vérifier que le bot peut y écrire. Ne touche pas au point de reprise du direct.
     * @return array{sent:int, errors:list<string>}
     */
    public static function test(array $sub): array
    {
        $l = self::settings($sub);
        if (!$l['routes']) {
            return ['sent' => 0, 'errors' => ['aucun type de changement n\'a de salon']];
        }
        $groups = [];
        foreach (array_keys($l['routes']) as $type) {
            foreach (Db::all("SELECT e.id, e.type, e.data, p.id AS pid, p.name AS pname, p.status, a.tag
                FROM event e LEFT JOIN player p ON p.id = e.player_id LEFT JOIN alliance a ON a.id = p.alliance_id
                WHERE e.universe_id = ? AND e.type = ? ORDER BY e.id DESC LIMIT 2", [(int) $sub['universe_id'], $type]) as $r) {
                $groups[$type][] = $r + ['d' => json_decode((string) $r['data'], true) ?: []];
            }
        }
        $byChannel = [];
        foreach ($l['routes'] as $type => $ch) {
            $byChannel[$ch][$type] = $groups[$type] ?? [];
        }
        $sent = 0;
        $errors = [];
        foreach ($byChannel as $ch => $g) {
            $g = array_filter($g);
            $c = (string) Db::value('SELECT community FROM universe WHERE id = ?', [(int) $sub['universe_id']]);
            $t = self::TXT[isset(self::TXT[$c]) ? $c : 'en'];
            $msg = self::message($sub, $g ?: ['planet_new' => []]);
            $msg['title'] = '🧪 Test · ' . $msg['title'];
            $msg['color'] = 0x5CC8FF;
            $msg['text'] = $t['testIntro'] . "\n\n" . ($g ? $msg['text'] : $t['testNone']);
            try {
                Discord::botPost((string) $ch, $msg);
                $sent++;
            } catch (\Throwable $e) {
                $errors[] = '#' . ($sub['names'][$ch] ?? $ch) . ' : ' . $e->getMessage();
            }
        }
        self::mark($sub['key'], ['error' => $errors ? mb_substr(implode(' · ', $errors), 0, 300) : null] + ($sent ? ['sent_at' => gmdate('c')] : []));
        return ['sent' => $sent, 'errors' => $errors];
    }

    /** Le message : une section par type, une ligne par planète (coordonnées, joueur cliquable, alliance). */
    public static function message(array $sub, array $groups): array
    {
        $u = Db::one('SELECT id, community, name FROM universe WHERE id = ?', [(int) $sub['universe_id']]) ?? ['id' => 0, 'community' => 'fr', 'name' => ''];
        $lang = isset(self::TXT[$u['community']]) ? $u['community'] : 'en';
        $t = self::TXT[$lang];
        $base = Config::appUrl() . ub((int) $u['id']);
        $out = [];
        $n = 0;
        $total = array_sum(array_map('count', $groups));
        $api = false;
        foreach (self::TYPES as $type) {
            if (empty($groups[$type])) {
                continue;
            }
            $lines = [];
            foreach ($groups[$type] as $r) {
                if ($n >= self::MAX_LINES) {
                    break;
                }
                $d = $r['d'];
                $api = $api || !in_array((string) ($d['source'] ?? ''), self::EXT_SOURCES, true);
                $where = $type === 'planet_relocated' ? '`[' . ($d['from'] ?? '?') . ']` → `[' . ($d['to'] ?? '?') . ']`' : '`[' . ($d['coords'] ?? '?') . ']`';
                $who = $r['pid'] ? '[' . self::md((string) $r['pname']) . '](' . $base . '/joueur/' . (int) $r['pid'] . ')' : '*' . $t['unknown'] . '*';
                $extra = ($r['tag'] ? ' [' . self::md((string) $r['tag']) . ']' : '') . (trim((string) $r['status']) !== '' ? ' (' . self::md(trim((string) $r['status'])) . ')' : '');
                $name = $type === 'planet_new' && !empty($d['name']) ? ' · ' . self::md((string) $d['name']) : '';
                $lines[] = $where . ' ' . $who . $extra . $name;
                $n++;
            }
            if ($lines) {
                $out[] = self::ICO[$type] . ' **' . $t[$type] . '** (' . count($groups[$type]) . ")\n" . implode("\n", $lines);
            }
        }
        $text = implode("\n\n", $out);
        if ($total > $n) {
            $text .= "\n\n" . sprintf($t['more'], $total - $n);
        }
        $text .= "\n\n-# " . ($api ? $t['srcApi'] : $t['src']);
        $color = isset($groups['planet_destroyed']) || isset($groups['moon_destroyed']) ? 0xEF6B6B : 0x6ED696;
        return ['title' => sprintf($t['title'], strtoupper((string) $u['community']) . ' ' . $u['name']), 'text' => $text, 'url' => $base . '/actualites', 'color' => $color];
    }

    private static function md(string $s): string
    {
        return addcslashes($s, '*_`~|[]()\\>');
    }
}
