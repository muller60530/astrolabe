<?php
declare(strict_types=1);

namespace Radar\Repo;

use Radar\Core\Db;

final class UserRepo
{
    public function find(int $id): ?array
    {
        return Db::one('SELECT * FROM app_user WHERE id = ?', [$id]);
    }

    public function byEmail(string $email): ?array
    {
        return Db::one('SELECT * FROM app_user WHERE lower(email) = lower(?)', [$email]);
    }

    public function findOrCreateByEmail(string $email): array
    {
        $u = $this->byEmail($email);
        if ($u) {
            return $u;
        }
        $name = explode('@', $email)[0];
        return Db::one('INSERT INTO app_user (email, display_name) VALUES (lower(?), ?) RETURNING *', [$email, mb_substr($name, 0, 40)]);
    }

    public function findOrCreateByDiscord(string $discordId, string $name): array
    {
        $u = Db::one('SELECT * FROM app_user WHERE discord_id = ?', [$discordId]);
        if ($u) {
            return $u;
        }
        return Db::one('INSERT INTO app_user (discord_id, display_name) VALUES (?, ?) RETURNING *', [$discordId, mb_substr($name, 0, 40)]);
    }

    public function touchLogin(int $id): void
    {
        Db::run('UPDATE app_user SET last_login = now(), locale = ? WHERE id = ?', [\Radar\Core\I18n::locale(), $id]);
    }

    // ---------------------------------------------------- Liens de connexion
    public function createLoginToken(string $email): string
    {
        $token = bin2hex(random_bytes(32));
        Db::run(
            "INSERT INTO login_token (email, token_hash, expires_at) VALUES (lower(?), ?, now() + interval '30 minutes')",
            [$email, hash('sha256', $token)]
        );
        return $token;
    }

    /** Lien encore valable ? (sans le consommer : lecture seule) */
    public function peekLoginToken(string $token): bool
    {
        return (bool) Db::value('SELECT 1 FROM login_token WHERE token_hash = ? AND used_at IS NULL AND expires_at > now()', [hash('sha256', $token)]);
    }

    public function consumeLoginToken(string $token): ?string
    {
        $row = Db::one(
            'UPDATE login_token SET used_at = now() WHERE token_hash = ? AND used_at IS NULL AND expires_at > now() RETURNING email',
            [hash('sha256', $token)]
        );
        return $row['email'] ?? null;
    }

    // ---------------------------------------------------- Jetons d'API
    public function createApiToken(int $userId, string $name): string
    {
        $token = 'rg_' . bin2hex(random_bytes(24));
        Db::run('INSERT INTO api_token (user_id, name, token_hash, prefix) VALUES (?, ?, ?, ?)', [$userId, mb_substr($name, 0, 60), hash('sha256', $token), substr($token, 0, 12)]);
        return $token;
    }

    public function userFromApiToken(string $token): ?array
    {
        if (!str_starts_with($token, 'rg_')) {
            return null;
        }
        $row = Db::one('SELECT t.id AS token_id, u.* FROM api_token t JOIN app_user u ON u.id = t.user_id WHERE t.token_hash = ?', [hash('sha256', $token)]);
        if ($row) {
            Db::run("UPDATE api_token SET last_used = now() WHERE id = ? AND (last_used IS NULL OR last_used < now() - interval '5 minutes')", [(int) $row['token_id']]);
        }
        return $row;
    }

    public function apiTokens(int $userId): array
    {
        return Db::all('SELECT id, name, prefix, last_used, created_at FROM api_token WHERE user_id = ? ORDER BY created_at DESC', [$userId]);
    }

    public function deleteApiToken(int $userId, int $id): void
    {
        Db::run('DELETE FROM api_token WHERE id = ? AND user_id = ?', [$id, $userId]);
    }

    // ---------------------------------------------------- Surveillance
    public function watches(int $userId): array
    {
        return Db::all(
            'SELECT w.*, p.name AS player_name, a.tag AS alliance_tag, a.name AS alliance_name, u.name AS universe_name
             FROM watch w JOIN universe u ON u.id = w.universe_id
             LEFT JOIN player p ON p.id = w.player_id LEFT JOIN alliance a ON a.id = w.alliance_id
             WHERE w.user_id = ? ORDER BY w.created_at DESC',
            [$userId]
        );
    }

    public function isWatching(int $userId, ?int $playerId, ?int $allianceId): bool
    {
        if ($playerId) {
            return (bool) Db::value('SELECT 1 FROM watch WHERE user_id = ? AND player_id = ?', [$userId, $playerId]);
        }
        return (bool) Db::value('SELECT 1 FROM watch WHERE user_id = ? AND alliance_id = ?', [$userId, $allianceId]);
    }

    public function watchCount(int $userId): int
    {
        return (int) Db::value('SELECT count(*) FROM watch WHERE user_id = ?', [$userId]);
    }

    public function channels(int $userId): array
    {
        return Db::all('SELECT * FROM alert_channel WHERE user_id = ? ORDER BY created_at', [$userId]);
    }

    public function notifications(int $userId, int $limit = 30): array
    {
        return Db::all(
            "SELECT DISTINCT ON (e.id) e.id AS event_id, e.type, e.data, e.created_at, e.universe_id, p.id AS player_id, p.name AS player_name,
                    a.id AS alliance_id, a.tag AS alliance_tag, u.name AS universe_name, u.community
             FROM notification n JOIN event e ON e.id = n.event_id JOIN universe u ON u.id = e.universe_id
             LEFT JOIN player p ON p.id = e.player_id LEFT JOIN alliance a ON a.id = e.alliance_id
             WHERE n.user_id = ? AND n.created_at > now() - interval '30 days'
             ORDER BY e.id DESC LIMIT ?",
            [$userId, $limit]
        );
    }
}
