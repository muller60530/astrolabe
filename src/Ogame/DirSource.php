<?php
declare(strict_types=1);

namespace Radar\Ogame;

/**
 * Source locale : <dir>/<hôte>/<fichier>[_<category>_<type>].xml
 * Utilisée par la démo et les tests, sans réseau.
 */
final class DirSource implements Source
{
    public function __construct(private string $dir)
    {
    }

    public function fetch(string $host, string $file, array $query = [], array $cache = []): array
    {
        $name = basename($file, '.xml');
        if (isset($query['category'], $query['type'])) {
            $name .= '_' . (int) $query['category'] . '_' . (int) $query['type'];
        }
        if (isset($query['id'])) {
            $name .= '_' . (int) $query['id'];
        }
        $path = $this->dir . '/' . basename($host) . '/' . $name . '.xml';
        if (!is_file($path)) {
            return ['status' => 404, 'body' => null, 'last_modified' => null, 'etag' => null];
        }
        $etag = md5_file($path);
        if (($cache['etag'] ?? null) === $etag) {
            return ['status' => 304, 'body' => null, 'last_modified' => null, 'etag' => $etag];
        }
        return ['status' => 200, 'body' => (string) file_get_contents($path), 'last_modified' => null, 'etag' => $etag];
    }
}
