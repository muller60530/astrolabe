<?php
declare(strict_types=1);

namespace Radar\Core;

/**
 * Configuration lue dans l'environnement (variables Docker) puis dans le fichier .env.
 */
final class Config
{
    private static array $values = [];

    public static function load(string $root): void
    {
        $file = $root . '/.env';
        if (is_file($file)) {
            foreach (file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
                $line = trim($line);
                if ($line === '' || $line[0] === '#' || !str_contains($line, '=')) {
                    continue;
                }
                [$k, $v] = array_map('trim', explode('=', $line, 2));
                $v = trim($v, "\"'");
                if (getenv($k) === false) {
                    self::$values[$k] = $v;
                }
            }
        }
    }

    public static function get(string $key, ?string $default = null): ?string
    {
        $env = getenv($key);
        if ($env !== false && $env !== '') {
            return $env;
        }
        $v = self::$values[$key] ?? null;
        if (($v === null || $v === '') && str_starts_with($key, 'DISCORD_')) {
            // Identifiants Discord saisis dans l'administration quand le .env ne les donne pas
            $v = \Radar\Service\DiscordConf::value($key) ?? $v;
        }
        return $v ?? $default;
    }

    /** Valeur du fichier .env seul (sans repli). */
    public static function raw(string $key): string
    {
        return (string) (self::$values[$key] ?? '');
    }

    public static function int(string $key, int $default): int
    {
        $v = self::get($key);
        return $v === null || $v === '' ? $default : (int) $v;
    }

    public static function bool(string $key, bool $default = false): bool
    {
        $v = self::get($key);
        if ($v === null || $v === '') {
            return $default;
        }
        return in_array(strtolower($v), ['1', 'true', 'yes', 'on'], true);
    }

    /** @return string[] */
    public static function list(string $key, string $default = ''): array
    {
        return array_values(array_filter(array_map('trim', explode(',', (string) self::get($key, $default)))));
    }

    public static function appUrl(): string
    {
        return rtrim((string) self::get('APP_URL', 'http://localhost:8080'), '/');
    }

    public static function set(string $key, string $value): void
    {
        self::$values[$key] = $value;
    }
}
