<?php
declare(strict_types=1);

namespace Radar\Ogame;

use Radar\Core\Config;
use Radar\Core\Http;

final class HttpSource implements Source
{
    private float $lastCall = 0.0;

    public function fetch(string $host, string $file, array $query = [], array $cache = []): array
    {
        if (!preg_match('/^s\d+-[a-z]{2,3}\.ogame\.gameforge\.com$/', $host)) {
            throw new \InvalidArgumentException('Hôte OGame invalide : ' . $host);
        }
        // Politesse : délai minimal entre deux appels (OGAME_MIN_DELAY_MS, 1 s par défaut).
        $delay = Config::int('OGAME_MIN_DELAY_MS', 1000) / 1000;
        $wait = $this->lastCall + $delay - microtime(true);
        if ($wait > 0) {
            usleep((int) ($wait * 1e6));
        }
        $this->lastCall = microtime(true);

        $url = 'https://' . $host . '/api/' . $file . ($query ? '?' . http_build_query($query) : '');
        $headers = [];
        if (!empty($cache['last_modified'])) {
            $headers['If-Modified-Since'] = $cache['last_modified'];
        }
        if (!empty($cache['etag'])) {
            $headers['If-None-Match'] = $cache['etag'];
        }
        $r = Http::request('GET', $url, $headers, null, 120);
        return [
            'status' => $r['status'],
            'body' => $r['status'] === 200 ? $r['body'] : null,
            'last_modified' => $r['headers']['last-modified'] ?? null,
            'etag' => $r['headers']['etag'] ?? null,
            'retry_after' => isset($r['headers']['retry-after']) && ctype_digit($r['headers']['retry-after']) ? (int) $r['headers']['retry-after'] : null,
        ];
    }
}
