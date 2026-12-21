<?php
declare(strict_types=1);

namespace Radar\Ogame;

/**
 * D'où viennent les fichiers XML : l'API réelle (HttpSource) ou un dossier local (DirSource, démo et tests).
 */
interface Source
{
    /**
     * @param array{last_modified?:?string, etag?:?string} $cache
     * @return array{status:int, body:?string, last_modified:?string, etag:?string}
     */
    public function fetch(string $host, string $file, array $query = [], array $cache = []): array;
}
