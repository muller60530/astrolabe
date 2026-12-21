<?php
declare(strict_types=1);

namespace Radar\Core;

use PDO;
use PDOStatement;

/**
 * Accès PostgreSQL : une seule connexion PDO, requêtes préparées partout.
 */
final class Db
{
    private static ?PDO $pdo = null;

    public static function pdo(): PDO
    {
        if (self::$pdo === null) {
            $dsn = sprintf(
                'pgsql:host=%s;port=%s;dbname=%s',
                Config::get('DB_HOST', '127.0.0.1'),
                Config::get('DB_PORT', '5432'),
                Config::get('DB_NAME', 'astrolabe')
            );
            self::$pdo = new PDO($dsn, Config::get('DB_USER', 'astrolabe'), Config::get('DB_PASSWORD', ''), [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES => false,
            ]);
            self::$pdo->exec("SET TIME ZONE 'UTC'");
        }
        return self::$pdo;
    }

    public static function reset(): void
    {
        self::$pdo = null;
    }

    public static function run(string $sql, array $params = []): PDOStatement
    {
        $st = self::pdo()->prepare($sql);
        foreach ($params as $k => $v) {
            $name = is_int($k) ? $k + 1 : (str_starts_with($k, ':') ? $k : ':' . $k);
            $type = match (true) {
                is_int($v) => PDO::PARAM_INT,
                is_bool($v) => PDO::PARAM_BOOL,
                $v === null => PDO::PARAM_NULL,
                default => PDO::PARAM_STR,
            };
            $st->bindValue($name, $v, $type);
        }
        $st->execute();
        return $st;
    }

    public static function all(string $sql, array $params = []): array
    {
        return self::run($sql, $params)->fetchAll();
    }

    public static function one(string $sql, array $params = []): ?array
    {
        $row = self::run($sql, $params)->fetch();
        return $row === false ? null : $row;
    }

    public static function value(string $sql, array $params = []): mixed
    {
        $v = self::run($sql, $params)->fetchColumn();
        return $v === false ? null : $v;
    }

    public static function transaction(callable $fn): mixed
    {
        $pdo = self::pdo();
        if ($pdo->inTransaction()) {
            return $fn();
        }
        $pdo->beginTransaction();
        try {
            $result = $fn();
            $pdo->commit();
            return $result;
        } catch (\Throwable $e) {
            $pdo->rollBack();
            throw $e;
        }
    }

    /**
     * Insertion en masse par paquets (COPY n'est pas disponible via PDO sans extension).
     * @param string[] $columns
     * @param array<int, array<int, mixed>> $rows
     */
    public static function bulkInsert(string $table, array $columns, array $rows, string $suffix = '', int $chunk = 500): void
    {
        foreach (array_chunk($rows, $chunk) as $part) {
            $place = [];
            $params = [];
            foreach ($part as $row) {
                $place[] = '(' . implode(',', array_fill(0, count($columns), '?')) . ')';
                foreach ($row as $v) {
                    $params[] = $v;
                }
            }
            $sql = sprintf('INSERT INTO %s (%s) VALUES %s %s', $table, implode(',', $columns), implode(',', $place), $suffix);
            self::run($sql, $params);
        }
    }
}
