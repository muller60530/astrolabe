<?php
declare(strict_types=1);

namespace Radar\Core;

/**
 * Journal applicatif sur la sortie d'erreur (récupéré par Docker) au format une ligne JSON.
 */
final class Log
{
    public static bool $quiet = false;

    public static function info(string $msg, array $ctx = []): void
    {
        self::write('info', $msg, $ctx);
    }

    public static function warn(string $msg, array $ctx = []): void
    {
        self::write('warn', $msg, $ctx);
    }

    public static function error(string $msg, array $ctx = []): void
    {
        self::write('error', $msg, $ctx);
    }

    private static function write(string $level, string $msg, array $ctx): void
    {
        if (self::$quiet && $level === 'info') {
            return;
        }
        $line = json_encode(['t' => gmdate('c'), 'level' => $level, 'msg' => $msg] + ($ctx ? ['ctx' => $ctx] : []), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        file_put_contents('php://stderr', $line . PHP_EOL);
    }
}
