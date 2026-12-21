<?php
declare(strict_types=1);

namespace Radar\Ogame;

use Radar\Core\Config;
use Radar\Core\Http;

/**
 * Liste de tous les univers OGame, lue dans l'API publique du lobby de Gameforge
 * (celle qu'affiche l'écran de choix d'univers). Repli : universes.xml d'un univers connu de la communauté.
 */
final class Lobby
{
    public const URL = 'https://lobby.ogame.gameforge.com/api/servers';

    /**
     * @param string[] $communities codes de langue (fr, de, en…) ; ['all'] pour tout prendre
     * @return array<int, array{host:string, community:string, number:int, name:string, closed:bool}>
     */
    public static function servers(array $communities): array
    {
        $r = Http::request('GET', Config::get('OGAME_LOBBY_URL', self::URL), ['Accept' => 'application/json'], null, 60);
        if ($r['status'] !== 200) {
            throw new \RuntimeException('Lobby OGame : HTTP ' . $r['status']);
        }
        return self::parse($r['body'], $communities);
    }

    /** Séparé de servers() pour être testé sans réseau. */
    public static function parse(string $json, array $communities): array
    {
        $data = json_decode($json, true);
        if (!is_array($data)) {
            throw new \RuntimeException('Lobby OGame : réponse illisible');
        }
        $all = in_array('all', $communities, true);
        $out = [];
        foreach ($data as $s) {
            if (!is_array($s) || !isset($s['language'], $s['number'])) {
                continue;
            }
            $lang = strtolower((string) $s['language']);
            $num = (int) $s['number'];
            if ($num <= 0 || !preg_match('/^[a-z]{2,3}$/', $lang) || (!$all && !in_array($lang, $communities, true))) {
                continue;
            }
            $out[] = [
                'host' => sprintf('s%d-%s.ogame.gameforge.com', $num, $lang),
                'community' => $lang,
                'number' => $num,
                'name' => (string) ($s['name'] ?? ''),
                'closed' => !empty($s['serverClosed']) || !empty($s['endDate']),
                // Champs facultatifs du lobby : absents ou mal formés = inconnus.
                'online' => isset($s['playersOnline']) && is_numeric($s['playersOnline']) ? (int) $s['playersOnline'] : null,
                'players' => isset($s['playerCount']) && is_numeric($s['playerCount']) ? (int) $s['playerCount'] : null,
                'opened' => self::date($s['opened'] ?? $s['startDate'] ?? null),
                'category' => is_string($s['settings']['serverCategory'] ?? null) ? strtolower($s['settings']['serverCategory']) : null,
                'recommended' => !empty($s['prefered']),
                'signup_closed' => !empty($s['signupClosed']),
            ];
        }
        return $out;
    }

    private static function date(mixed $v): ?string
    {
        if (!is_string($v) || $v === '') {
            return null;
        }
        $t = strtotime($v);
        return $t ? gmdate('c', $t) : null;
    }
}
