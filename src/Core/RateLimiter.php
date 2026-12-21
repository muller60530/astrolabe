<?php
declare(strict_types=1);

namespace Radar\Core;

/**
 * Limitation de débit à fenêtre fixe, dans Redis si disponible, sinon dans PostgreSQL.
 */
final class RateLimiter
{
    private static ?\Redis $redis = null;
    private static bool $tried = false;

    public static function redis(): ?\Redis
    {
        if (!self::$tried) {
            self::$tried = true;
            $host = Config::get('REDIS_HOST');
            if ($host && class_exists(\Redis::class)) {
                try {
                    $r = new \Redis();
                    $r->connect($host, Config::int('REDIS_PORT', 6379), 1.0);
                    self::$redis = $r;
                } catch (\Throwable) {
                    self::$redis = null;
                }
            }
        }
        return self::$redis;
    }

    /** @return bool true si la requête est acceptée */
    public static function hit(string $key, int $limit, int $windowSeconds): bool
    {
        $bucket = intdiv(time(), $windowSeconds);
        $k = 'rl:' . $key . ':' . $bucket;
        $r = self::redis();
        if ($r) {
            $n = $r->incr($k);
            if ($n === 1) {
                $r->expire($k, $windowSeconds + 5);
            }
            return $n <= $limit;
        }
        $n = (int) Db::value(
            "INSERT INTO rate_limit (key, hits, expires_at) VALUES (:k, 1, now() + make_interval(secs => :w))
             ON CONFLICT (key) DO UPDATE SET hits = rate_limit.hits + 1 RETURNING hits",
            ['k' => $k, 'w' => $windowSeconds + 5]
        );
        if (random_int(1, 200) === 1) {
            Db::run('DELETE FROM rate_limit WHERE expires_at < now()');
        }
        return $n <= $limit;
    }
}
