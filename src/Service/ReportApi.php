<?php
declare(strict_types=1);

namespace Radar\Service;

use Radar\Core\Config;
use Radar\Core\Db;

/**
 * Rapports lus avec leur clé API (bouton « API » d'un rapport dans le jeu) : cr- combat, rr- recyclage, sr- espionnage, mr- missiles.
 *
 * L'API des rapports de Gameforge n'est pas publique : chaque requête demande une clé d'accès accordée sur le forum
 * des développeurs (sous-forum « Submissions & API Requests »). Elle se règle dans .env : OGAME_REPORT_API_KEY.
 * Sans elle, la lecture des clés est désactivée et le site le dit clairement.
 *
 * Un rapport ne change jamais : il est gardé en base dès la première lecture, la même clé ne coûte qu'une requête.
 * Forme de la réponse (API v1) : { RESULT_CODE: 1000, RESULT_DATA: { generic, attackers, defenders, rounds } } pour un combat.
 */
final class ReportApi
{
    public const KEY_RX = '/\b(cr|sr|rr|mr)-([a-z]{2,3})-(\d{1,4})-([a-f0-9]{40})\b/i';
    private const PATHS = ['cr' => 'combat/report', 'sr' => 'spy/report', 'rr' => 'recycle/report', 'mr' => 'missile/report'];

    /** Relais public de l'API des rapports (ogame-api, même réponse que Gameforge), utilisé sans clé d'accès à nous. */
    private const RELAY = 'https://ogapi.faw-kes.de/v1/report/';

    public static function enabled(): bool
    {
        return (string) Config::get('OGAME_REPORT_API_KEY', '') !== '' || Config::get('OGAME_REPORT_RELAY', '1') !== '0';
    }

    /** Toutes les clés trouvées dans un texte, dans l'ordre, sans doublon. */
    public static function keys(string $text): array
    {
        preg_match_all(self::KEY_RX, $text, $m);
        return array_values(array_unique(array_map('strtolower', $m[0])));
    }

    /**
     * Rapport normalisé pour l'interface. Lève ReportApiError ('no_access', 'bad_key', 'not_found', 'unreachable', 'api_<code>').
     */
    public static function get(string $key): array
    {
        if (!preg_match(self::KEY_RX, $key, $m) || strtolower($m[0]) !== strtolower($key)) {
            throw new ReportApiError('bad_key');
        }
        $key = strtolower($key);
        [$type, $cc, $num] = [strtolower($m[1]), strtolower($m[2]), (int) $m[3]];
        $raw = self::cached($key) ?? self::fetch($key, $type, $cc, $num);
        $host = "s$num-$cc.ogame.gameforge.com";
        $uid = Db::value('SELECT id FROM universe WHERE host = ?', [$host]);
        $out = match ($type) {
            'cr' => self::combat($raw),
            'rr' => self::harvest($raw),
            'sr' => self::spy($raw),
            default => ['kind' => 'missile', 'raw' => $raw],
        };
        return $out + ['key' => $key, 'host' => $host, 'universe_id' => $uid ? (int) $uid : null];
    }

    private static function cached(string $key): ?array
    {
        $j = Db::value('SELECT data FROM report_api_cache WHERE api_key = ?', [$key]);
        return $j ? json_decode((string) $j, true) : null;
    }

    private static function fetch(string $key, string $type, string $cc, int $num): array
    {
        $access = (string) Config::get('OGAME_REPORT_API_KEY', '');
        if ($access === '' && Config::get('OGAME_REPORT_RELAY', '1') === '0') {
            throw new ReportApiError('no_access');
        }
        $id = substr($key, strrpos($key, '-') + 1);
        // Clé d'accès Gameforge si on en a une, sinon le relais public ogame-api (réponse identique)
        $url = $access !== ''
            ? sprintf('https://s%d-%s.ogame.gameforge.com/api/v1/%s?%s', $num, $cc, self::PATHS[$type], http_build_query(['api_key' => $access, $type . '_id' => $id]))
            : self::RELAY . rawurlencode($key) . '/1';
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 12, CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_USERAGENT => 'RadarGalactique/1.0 (+' . Config::appUrl() . ')',
            CURLOPT_HTTPHEADER => ['Accept: application/json'],
        ]);
        $body = curl_exec($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        curl_close($ch);
        if ($body === false || $status >= 500 || $status === 0) {
            throw new ReportApiError('unreachable');
        }
        $j = json_decode((string) $body, true);
        if (!is_array($j)) {
            throw new ReportApiError($status === 404 ? 'not_found' : 'unreachable');
        }
        $code = (int) ($j['RESULT_CODE'] ?? 0);
        if ($code !== 1000 || !is_array($j['RESULT_DATA'] ?? null)) {
            throw new ReportApiError($status === 404 ? 'not_found' : 'api_' . $code);
        }
        Db::run('INSERT INTO report_api_cache (api_key, kind, data) VALUES (?, ?, CAST(? AS jsonb)) ON CONFLICT (api_key) DO NOTHING',
            [$key, $type, json_encode($j['RESULT_DATA'], JSON_UNESCAPED_UNICODE)]);
        return $j['RESULT_DATA'];
    }

    /** Combat → même forme que RadarReport.parse() côté navigateur. */
    public static function combat(array $d): array
    {
        $g = $d['generic'] ?? [];
        $people = [];
        $index = ['attacker' => [], 'defender' => []];
        foreach (['attacker' => $d['attackers'] ?? [], 'defender' => $d['defenders'] ?? []] as $role => $fleets) {
            foreach ((array) $fleets as $idx => $f) {
                $owner = (string) ($f['fleet_owner'] ?? '?');
                $k = $role . '|' . $owner;
                $people[$k] ??= [
                    'role' => $role, 'name' => $owner, 'tag' => (string) ($f['fleet_owner_alliance_tag'] ?? ''), 'id' => (int) ($f['fleet_owner_id'] ?? 0),
                    'coords' => (string) ($f['fleet_owner_coordinates'] ?? ''),
                    'tech' => ['weapons' => (int) ($f['fleet_weapon_percentage'] ?? 0), 'shields' => (int) ($f['fleet_shield_percentage'] ?? 0), 'armour' => (int) ($f['fleet_armor_percentage'] ?? 0)],
                    'start' => [], 'end' => [], 'destroyed' => false,
                ];
                foreach ((array) ($f['fleet_composition'] ?? []) as $u) {
                    $id = (int) $u['ship_type'];
                    $people[$k]['start'][$id] = ($people[$k]['start'][$id] ?? 0) + (int) $u['count'];
                    $people[$k]['end'][$id] = 0;
                }
                $index[$role][(string) ($f['fleet_index'] ?? $idx)] = $k;
            }
        }
        $rounds = (array) ($d['rounds'] ?? []);
        if ($rounds) {
            usort($rounds, fn($a, $b) => ($a['round_number'] ?? 0) <=> ($b['round_number'] ?? 0));
            $last = end($rounds);
            foreach (['attacker' => 'attacker_ships', 'defender' => 'defender_ships'] as $role => $field) {
                foreach ((array) ($last[$field] ?? []) as $u) {
                    $k = $index[$role][(string) ($u['owner'] ?? '')] ?? array_values($index[$role])[0] ?? null;
                    if ($k !== null) {
                        $id = (int) $u['ship_type'];
                        $people[$k]['end'][$id] = ($people[$k]['end'][$id] ?? 0) + (int) $u['count'];
                    }
                }
            }
        } else {
            foreach ($people as &$p) {
                $p['end'] = $p['start'];
            }
            unset($p);
        }
        $winner = strtolower((string) ($g['winner'] ?? ''));
        return [
            'kind' => 'combat',
            'battle' => [
                'date' => (string) ($g['event_time'] ?? ''),
                'rounds' => (int) ($g['combat_rounds'] ?? count($rounds)),
                'winner' => in_array($winner, ['attacker', 'defender', 'draw'], true) ? $winner : null,
                'participants' => array_values($people),
                'loot' => ['metal' => (int) ($g['loot_metal'] ?? 0), 'crystal' => (int) ($g['loot_crystal'] ?? 0), 'deuterium' => (int) ($g['loot_deuterium'] ?? 0)],
                'debris' => ['metal' => (int) ($g['debris_metal'] ?? 0), 'crystal' => (int) ($g['debris_crystal'] ?? 0), 'deuterium' => (int) ($g['debris_deuterium'] ?? 0)],
                'moonChance' => (int) ($g['moon_chance'] ?? 0),
                'moonCreated' => (bool) ($g['moon_created'] ?? false),
                'lostUnits' => ['attacker' => (int) ($g['units_lost_attackers'] ?? 0), 'defender' => (int) ($g['units_lost_defenders'] ?? 0)],
                'repaired' => [], 'warnings' => [], 'source' => 'api',
                'coords' => (string) ($g['combat_coordinates'] ?? ''),
            ],
        ];
    }

    public static function harvest(array $d): array
    {
        $g = $d['generic'] ?? [];
        return ['kind' => 'harvest', 'harvest' => [
            'date' => (string) ($g['event_time'] ?? ''), 'coords' => (string) ($g['coordinates'] ?? ''),
            'metal' => (int) ($g['metal_retrieved'] ?? 0), 'crystal' => (int) ($g['crystal_retrieved'] ?? 0), 'deuterium' => (int) ($g['deuterium_retrieved'] ?? 0),
            'fieldMetal' => (int) ($g['metal_in_debris_field'] ?? 0), 'fieldCrystal' => (int) ($g['crystal_in_debris_field'] ?? 0),
            'recyclers' => (int) ($g['recycler_count'] ?? 0), 'capacity' => (int) ($g['recycler_capacity'] ?? 0),
            'reapers' => (int) ($g['reaper_count'] ?? 0), 'pathfinders' => (int) ($g['pathfinder_count'] ?? 0),
            'owner' => (string) ($g['owner_name'] ?? ''), 'tag' => (string) ($g['owner_alliance_tag'] ?? ''),
        ]];
    }

    /** Espionnage → même forme que RadarReport.parseSpy() (sert au simulateur). */
    public static function spy(array $d): array
    {
        $g = $d['generic'] ?? [];
        $det = $d['details'] ?? [];
        $units = [];
        foreach ((array) ($det['ships'] ?? []) as $s) {
            $units[(int) $s['ship_type']] = (int) $s['count'];
        }
        foreach ((array) ($det['defense'] ?? $det['defence'] ?? []) as $s) {
            $units[(int) ($s['defense_type'] ?? $s['ship_type'] ?? 0)] = (int) $s['count'];
        }
        $tech = [];
        $map = [109 => 'weapons', 110 => 'shield', 111 => 'armor', 115 => 'combustion', 117 => 'impulse', 118 => 'hyperspace', 114 => 'hyperTech', 106 => 'espionage', 108 => 'computer', 124 => 'astro'];
        foreach ((array) ($det['research'] ?? []) as $r) {
            if (isset($map[(int) $r['research_type']])) {
                $tech[$map[(int) $r['research_type']]] = (int) $r['level'];
            }
        }
        $res = $det['resources'] ?? [];
        return ['kind' => 'spy', 'spy' => [
            'name' => (string) ($g['defender_name'] ?? ''), 'coords' => (string) ($g['defender_planet_coordinates'] ?? ''),
            'resources' => ['metal' => (int) ($res['metal'] ?? 0), 'crystal' => (int) ($res['crystal'] ?? 0), 'deuterium' => (int) ($res['deuterium'] ?? 0)],
            'units' => $units, 'tech' => $tech, 'found' => count($units) + count($tech) + 1,
            'lootPercentage' => (int) ($g['loot_percentage'] ?? 50), 'activity' => $g['activity'] ?? null,
            'date' => (string) ($g['event_time'] ?? ''), 'tag' => (string) ($g['defender_alliance_tag'] ?? ''),
            'moon' => (int) ($g['defender_planet_type'] ?? 1) === 3, 'planet' => (string) ($g['defender_planet_name'] ?? ''),
            'class' => (string) ($g['defender_character_class_id'] ?? $g['defender_character_class'] ?? ''),
            'population' => (int) ($res['population'] ?? 0),
        ]];
    }
}
