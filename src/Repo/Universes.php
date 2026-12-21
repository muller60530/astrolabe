<?php
declare(strict_types=1);

namespace Radar\Repo;

use Radar\Core\Db;

/**
 * Adresses lisibles des univers : /fr/dawn, /de/ishtar, /fr/166 pour un univers sans nom.
 * Deux univers de la même communauté avec le même nom : le numéro est ajouté (/fr/dawn-285).
 */
final class Universes
{
    /** @var array<int, array{cc:string, slug:string}>|null */
    private static ?array $byId = null;
    /** @var array<string, int> "cc/slug" => id */
    private static array $bySlug = [];

    public static function slugify(string $s): string
    {
        $s = strtolower(trim(iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $s) ?: $s));
        return trim((string) preg_replace('/[^a-z0-9]+/', '-', $s), '-');
    }

    private static function load(): void
    {
        if (self::$byId !== null) {
            return;
        }
        self::$byId = [];
        $rows = Db::all('SELECT id, community, number, name FROM universe ORDER BY id');
        $count = [];
        foreach ($rows as $r) {
            $base = self::slugify((string) $r['name']) ?: (string) $r['number'];
            $count[$r['community'] . '/' . $base] = ($count[$r['community'] . '/' . $base] ?? 0) + 1;
        }
        foreach ($rows as $r) {
            $base = self::slugify((string) $r['name']) ?: (string) $r['number'];
            $slug = $count[$r['community'] . '/' . $base] > 1 && !ctype_digit($base) ? $base . '-' . $r['number'] : $base;
            self::$byId[(int) $r['id']] = ['cc' => (string) $r['community'], 'slug' => $slug];
            self::$bySlug[$r['community'] . '/' . $slug] = (int) $r['id'];
            // Le numéro marche toujours : /fr/285 mène aussi à Dawn.
            self::$bySlug[$r['community'] . '/' . $r['number']] ??= (int) $r['id'];
        }
    }

    /** Début d'adresse d'un univers, sans barre finale : « /fr/dawn ». */
    public static function base(array|int $u): string
    {
        self::load();
        $id = is_array($u) ? (int) $u['id'] : $u;
        $x = self::$byId[$id] ?? null;
        return $x ? '/' . $x['cc'] . '/' . $x['slug'] : '/u/' . $id;
    }

    public static function idFor(string $cc, string $slug): ?int
    {
        self::load();
        return self::$bySlug[strtolower($cc) . '/' . strtolower($slug)] ?? null;
    }

    public static function forget(): void
    {
        self::$byId = null;
        self::$bySlug = [];
    }
}
