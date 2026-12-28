<?php
declare(strict_types=1);

namespace Radar\Service;

use Radar\Controller\TrackingController;
use Radar\Core\Db;

/**
 * Liens vers l'image « Bilan Orion du jour » : un lien par joueur, univers et jour, gardé en archive.
 * Rangé dans app_setting, clé « orion_card:<jeton> » :
 *   {user_id, universe_id, date (AAAA-MM-JJ), created_at, updated_at, views, data (données figées de l'image)}
 * Les données sont figées à la création ; « Mettre à jour » les recalcule (journée pas encore finie).
 */
final class OrionShare
{
    private const PREFIX = 'orion_card:';
    private const MAX = 400;   // liens gardés par joueur

    public static function valid(string $token): bool
    {
        return (bool) preg_match('/^[a-f0-9]{16}$/', $token);
    }

    public static function find(string $token): ?array
    {
        if (!self::valid($token)) {
            return null;
        }
        $v = json_decode((string) Db::value('SELECT value FROM app_setting WHERE key = ?', [self::PREFIX . $token]), true);
        return is_array($v) ? $v + ['token' => $token] : null;
    }

    /** Liens d'un joueur, du jour le plus récent au plus ancien. */
    public static function list(int $userId, ?int $universeId = null): array
    {
        $out = [];
        foreach (Db::all("SELECT key, value FROM app_setting WHERE key LIKE ? AND (value->>'user_id')::bigint = ?", [self::PREFIX . '%', $userId]) as $r) {
            $v = json_decode((string) $r['value'], true) ?: [];
            if ($universeId === null || (int) ($v['universe_id'] ?? 0) === $universeId) {
                $out[] = $v + ['token' => substr((string) $r['key'], strlen(self::PREFIX))];
            }
        }
        usort($out, fn ($a, $b) => [$b['date'] ?? '', $b['created_at'] ?? ''] <=> [$a['date'] ?? '', $a['created_at'] ?? '']);
        return $out;
    }

    /** Crée le lien du jour, ou met à jour ses données s'il existe déjà. Renvoie le jeton. */
    public static function save(int $userId, int $universeId, string $date): string
    {
        $now = gmdate('c');
        $data = TrackingController::orionDay($userId, $universeId, $date);
        foreach (self::list($userId, $universeId) as $l) {
            if (($l['date'] ?? '') === $date) {
                $l['data'] = $data;
                $l['updated_at'] = $now;
                $tok = $l['token'];
                unset($l['token']);
                Db::run('UPDATE app_setting SET value = CAST(? AS jsonb) WHERE key = ?', [json_encode($l, JSON_UNESCAPED_UNICODE), self::PREFIX . $tok]);
                return $tok;
            }
        }
        if (count(self::list($userId)) >= self::MAX) {
            throw new \RuntimeException('Trop de liens : retire d\'anciens bilans.');
        }
        $tok = bin2hex(random_bytes(8));
        Db::run('INSERT INTO app_setting (key, value) VALUES (?, CAST(? AS jsonb))', [self::PREFIX . $tok, json_encode([
            'user_id' => $userId, 'universe_id' => $universeId, 'date' => $date, 'created_at' => $now, 'updated_at' => $now, 'views' => 0, 'data' => $data,
        ], JSON_UNESCAPED_UNICODE)]);
        return $tok;
    }

    public static function remove(int $userId, string $token): void
    {
        if (self::valid($token)) {
            Db::run("DELETE FROM app_setting WHERE key = ? AND (value->>'user_id')::bigint = ?", [self::PREFIX . $token, $userId]);
        }
    }

    public static function countView(string $token): void
    {
        if (self::valid($token)) {
            Db::run("UPDATE app_setting SET value = jsonb_set(value, '{views}', to_jsonb(coalesce((value->>'views')::int, 0) + 1)) WHERE key = ?", [self::PREFIX . $token]);
        }
    }

    /** Image du lien (mise en cache tant que ses données ne changent pas). */
    public static function png(array $link): string
    {
        $u = Db::one('SELECT name, community FROM universe WHERE id = ?', [(int) $link['universe_id']]) ?? ['name' => '', 'community' => 'fr'];
        $lang = isset(\Radar\Core\I18n::LANGS[(string) $u['community']]) ? (string) $u['community'] : 'en';
        $dir = dirname(__DIR__, 2) . '/var/cache/orion';
        $file = $dir . '/' . $link['token'] . '-' . substr(md5((string) ($link['updated_at'] ?? '') . $lang . filemtime(__DIR__ . '/OrionCard.php')), 0, 10) . '.png';
        if (is_file($file)) {
            return (string) file_get_contents($file);
        }
        $png = (new OrionCard())->render(($link['data'] ?? []) + ['lang' => $lang, 'universe' => strtoupper((string) $u['community']) . ' · ' . $u['name']]);
        if (is_dir($dir) || @mkdir($dir, 0775, true)) {
            foreach (glob($dir . '/' . $link['token'] . '-*.png') ?: [] as $old) {
                @unlink($old);
            }
            @file_put_contents($file, $png);
        }
        return $png;
    }
}
