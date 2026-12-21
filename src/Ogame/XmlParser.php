<?php
declare(strict_types=1);

namespace Radar\Ogame;

/**
 * Lecture des fichiers XML de l'API publique OGame.
 * Chaque méthode renvoie des tableaux simples, sans dépendre de la base.
 */
final class XmlParser
{
    /** Types de classement : numéro API → colonne en base. */
    public const SCORE_TYPES = [
        0 => 'total',
        1 => 'economy',
        2 => 'research',
        3 => 'military',
        4 => 'military_lost',
        5 => 'military_built',
        6 => 'military_destroyed',
        7 => 'honor',
        8 => 'lifeform',
        9 => 'lifeform_economy',
        10 => 'lifeform_technology',
        11 => 'lifeform_discoveries',
    ];

    private static function load(string $xml): \SimpleXMLElement
    {
        $prev = libxml_use_internal_errors(true);
        // LIBXML_NONET : aucune ressource externe n'est chargée.
        $doc = simplexml_load_string($xml, \SimpleXMLElement::class, LIBXML_NONET | LIBXML_COMPACT | LIBXML_PARSEHUGE);
        libxml_use_internal_errors($prev);
        if ($doc === false) {
            throw new \RuntimeException('XML illisible');
        }
        return $doc;
    }

    public static function timestamp(string $xml): ?int
    {
        if (preg_match('/timestamp="(\d+)"/', substr($xml, 0, 500), $m)) {
            return (int) $m[1];
        }
        return null;
    }

    /** @return array<int, array{number:int, host:string}> */
    public static function universes(string $xml): array
    {
        $out = [];
        foreach (self::load($xml)->universe as $u) {
            $href = (string) $u['href'];
            $host = parse_url($href, PHP_URL_HOST) ?: '';
            if ($host === '') {
                continue;
            }
            $out[] = ['number' => (int) $u['id'], 'host' => $host];
        }
        return $out;
    }

    public static function serverData(string $xml): array
    {
        $d = self::load($xml);
        $get = static fn(string $k, $default = null) => isset($d->{$k}) ? (string) $d->{$k} : $default;
        $all = [];
        foreach ($d->children() as $child) {
            $all[$child->getName()] = (string) $child;
        }
        return [
            'name' => $get('name', ''),
            'number' => (int) $get('number', 0),
            'language' => $get('language'),
            'timezone' => $get('timezone'),
            'speed' => max(1, (int) $get('speed', 1)),
            'speed_fleet_peaceful' => max(1, (int) $get('speedFleetPeaceful', $get('speedFleet', 1))),
            'speed_fleet_war' => max(1, (int) $get('speedFleetWar', $get('speedFleet', 1))),
            'speed_fleet_holding' => max(1, (int) $get('speedFleetHolding', $get('speedFleet', 1))),
            'galaxies' => max(1, (int) $get('galaxies', 9)),
            'systems' => max(1, (int) $get('systems', 499)),
            'donut_galaxy' => $get('donutGalaxy', '1') === '1',
            'donut_system' => $get('donutSystem', '1') === '1',
            'debris_factor' => (float) $get('debrisFactor', 0.3),
            'debris_factor_def' => (float) $get('debrisFactorDef', 0),
            'deut_save_factor' => (float) $get('globalDeuteriumSaveFactor', 1),
            'top_score' => $get('topScore') !== null ? (int) (float) $get('topScore') : null,
            'settings' => $all,
        ];
    }

    /** @return array<int, array{id:int, name:string, status:string, alliance:?int}> */
    public static function players(string $xml): array
    {
        $out = [];
        foreach (self::load($xml)->player as $p) {
            $id = (int) $p['id'];
            $out[$id] = [
                'id' => $id,
                'name' => (string) $p['name'],
                'status' => (string) ($p['status'] ?? ''),
                'alliance' => isset($p['alliance']) && (string) $p['alliance'] !== '' ? (int) $p['alliance'] : null,
            ];
        }
        return $out;
    }

    /** @return array<int, array> */
    public static function alliances(string $xml): array
    {
        $out = [];
        foreach (self::load($xml)->alliance as $a) {
            $id = (int) $a['id'];
            $members = [];
            foreach ($a->player as $p) {
                $members[] = (int) $p['id'];
            }
            $out[$id] = [
                'id' => $id,
                'name' => (string) $a['name'],
                'tag' => (string) $a['tag'],
                'founder' => isset($a['founder']) ? (int) $a['founder'] : null,
                'found_date' => isset($a['foundDate']) ? (int) $a['foundDate'] : null,
                'homepage' => isset($a['homepage']) ? (string) $a['homepage'] : null,
                'logo' => isset($a['logo']) ? (string) $a['logo'] : null,
                'open' => isset($a['open']) ? ((string) $a['open'] === '1') : null,
                'members' => $members,
            ];
        }
        return $out;
    }

    /** @return array<int, array> planètes indexées par identifiant de jeu */
    public static function universe(string $xml): array
    {
        $out = [];
        foreach (self::load($xml)->planet as $p) {
            $coords = array_map('intval', explode(':', (string) $p['coords']));
            if (count($coords) !== 3) {
                continue;
            }
            $moon = $p->moon ?? null;
            $id = (int) $p['id'];
            $out[$id] = [
                'id' => $id,
                'player' => (int) $p['player'],
                'name' => (string) $p['name'],
                'galaxy' => $coords[0],
                'system' => $coords[1],
                'position' => $coords[2],
                'moon_id' => $moon !== null && isset($moon['id']) ? (int) $moon['id'] : null,
                'moon_name' => $moon !== null && isset($moon['name']) ? (string) $moon['name'] : null,
                'moon_size' => $moon !== null && isset($moon['size']) ? (int) $moon['size'] : null,
            ];
        }
        return $out;
    }

    /**
     * @return array{category:int, type:int, rows: array<int, array{id:int, position:int, score:int, ships:?int}>}
     */
    public static function highscore(string $xml): array
    {
        $d = self::load($xml);
        $category = (int) $d['category'];
        $type = (int) $d['type'];
        $rows = [];
        $nodes = $category === 2 ? $d->alliance : $d->player;
        foreach ($nodes as $p) {
            $id = (int) $p['id'];
            $rows[$id] = [
                'id' => $id,
                'position' => (int) $p['position'],
                'score' => (int) (float) $p['score'],
                'ships' => isset($p['ships']) ? (int) $p['ships'] : null,
            ];
        }
        return ['category' => $category, 'type' => $type, 'rows' => $rows];
    }
}
