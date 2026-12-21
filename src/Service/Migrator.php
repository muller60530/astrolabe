<?php
declare(strict_types=1);

namespace Radar\Service;

use Radar\Core\Db;

/**
 * Applique dans l'ordre les fichiers migrations/NNN_*.sql non encore joués.
 */
final class Migrator
{
    public function __construct(private string $dir = RADAR_ROOT . '/migrations')
    {
    }

    /** @return string[] migrations appliquées */
    public function migrate(): array
    {
        Db::run('CREATE TABLE IF NOT EXISTS schema_migration (version TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())');
        $done = array_column(Db::all('SELECT version FROM schema_migration'), 'version');
        $files = glob($this->dir . '/*.sql') ?: [];
        sort($files);
        $applied = [];
        foreach ($files as $file) {
            $version = basename($file, '.sql');
            if (in_array($version, $done, true)) {
                continue;
            }
            $sql = (string) file_get_contents($file);
            Db::transaction(function () use ($sql, $version): void {
                Db::pdo()->exec($sql);
                Db::run('INSERT INTO schema_migration (version) VALUES (?)', [$version]);
            });
            $applied[] = $version;
        }
        return $applied;
    }
}
