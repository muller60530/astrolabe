<?php
declare(strict_types=1);

namespace Radar\Core;

/**
 * Petit cache fichier pour les requêtes lourdes et peu changeantes (liste des univers…).
 */
final class Cache
{
    public static function remember(string $key, int $ttl, callable $fn): mixed
    {
        $dir = sys_get_temp_dir() . '/radar-cache';
        $file = $dir . '/' . preg_replace('/[^a-z0-9_-]/i', '_', $key) . '.ser';
        if (is_file($file) && filemtime($file) > time() - $ttl) {
            $v = @unserialize((string) file_get_contents($file), ['allowed_classes' => false]);
            if ($v !== false) {
                return $v;
            }
        }
        $v = $fn();
        if (!is_dir($dir)) {
            @mkdir($dir, 0700, true);
        }
        $tmp = $file . '.' . getmypid();
        if (@file_put_contents($tmp, serialize($v)) !== false) {
            @rename($tmp, $file);
        }
        return $v;
    }

    public static function forget(string $key): void
    {
        @unlink(sys_get_temp_dir() . '/radar-cache/' . preg_replace('/[^a-z0-9_-]/i', '_', $key) . '.ser');
    }
}
