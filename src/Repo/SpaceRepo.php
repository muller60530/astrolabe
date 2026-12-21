<?php
declare(strict_types=1);

namespace Radar\Repo;

use Radar\Core\Db;

final class SpaceRepo
{
    public static function newCode(): string
    {
        $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        $code = '';
        for ($i = 0; $i < 10; $i++) {
            $code .= $alphabet[random_int(0, strlen($alphabet) - 1)];
        }
        return $code;
    }

    public static function mine(int $userId): array
    {
        return Db::all(
            'SELECT s.*, m.role, u.name AS universe_name, a.tag AS alliance_tag,
                    (SELECT count(*) FROM space_member x WHERE x.space_id = s.id) AS member_count,
                    (SELECT count(*) FROM space_target t WHERE t.space_id = s.id) AS target_count
             FROM space_member m JOIN space s ON s.id = m.space_id JOIN universe u ON u.id = s.universe_id
             LEFT JOIN alliance a ON a.id = s.alliance_id WHERE m.user_id = ? ORDER BY s.name',
            [$userId]
        );
    }

    public static function forMember(int $spaceId, int $userId): ?array
    {
        return Db::one(
            'SELECT s.*, m.role, u.name AS universe_name, u.host, a.tag AS alliance_tag, a.name AS alliance_name
             FROM space s JOIN space_member m ON m.space_id = s.id AND m.user_id = ? JOIN universe u ON u.id = s.universe_id
             LEFT JOIN alliance a ON a.id = s.alliance_id WHERE s.id = ?',
            [$userId, $spaceId]
        );
    }

    public static function members(int $spaceId): array
    {
        return Db::all(
            "SELECT m.*, u.display_name FROM space_member m JOIN app_user u ON u.id = m.user_id WHERE m.space_id = ?
             ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, m.joined_at",
            [$spaceId]
        );
    }

    public static function targets(int $spaceId): array
    {
        return Db::all(
            "SELECT t.*, cu.display_name AS claimed_name, cr.display_name AS creator_name,
                    pl.player_id, p.name AS player_name, p.status AS player_status
             FROM space_target t
             JOIN space s ON s.id = t.space_id
             LEFT JOIN app_user cu ON cu.id = t.claimed_by AND t.claimed_until > now()
             LEFT JOIN app_user cr ON cr.id = t.created_by
             LEFT JOIN planet pl ON pl.universe_id = s.universe_id AND pl.galaxy = t.galaxy AND pl.system = t.system AND pl.position = t.position AND pl.deleted_at IS NULL
             LEFT JOIN player p ON p.id = pl.player_id
             WHERE t.space_id = ?
             ORDER BY (t.claimed_until > now()) NULLS FIRST, t.loot DESC NULLS LAST, t.updated_at DESC",
            [$spaceId]
        );
    }

    /** Ajoute ou met à jour une cible (depuis le site ou l'extension). */
    public static function upsertTarget(int $spaceId, int $userId, array $c, bool $moon, array $data): int
    {
        return (int) Db::value(
            'INSERT INTO space_target (space_id, galaxy, system, position, is_moon, target_name, note, loot, report, spied_at, created_by)
             VALUES (:s, :g, :sy, :p, :m, :n, :note, :loot, CAST(:rep AS jsonb), :spied, :u)
             ON CONFLICT (space_id, galaxy, system, position, is_moon) DO UPDATE SET
               target_name = COALESCE(EXCLUDED.target_name, space_target.target_name),
               note = COALESCE(EXCLUDED.note, space_target.note),
               loot = COALESCE(EXCLUDED.loot, space_target.loot),
               report = COALESCE(EXCLUDED.report, space_target.report),
               spied_at = COALESCE(EXCLUDED.spied_at, space_target.spied_at),
               updated_at = now()
             RETURNING id',
            [
                's' => $spaceId, 'g' => $c[0], 'sy' => $c[1], 'p' => $c[2], 'm' => $moon,
                'n' => $data['name'] ?? null, 'note' => $data['note'] ?? null, 'loot' => $data['loot'] ?? null,
                'rep' => isset($data['report']) ? json_encode($data['report'], JSON_UNESCAPED_UNICODE) : null,
                'spied' => $data['spied_at'] ?? null, 'u' => $userId,
            ]
        );
    }

    /** @return true|string true si l'action a réussi, sinon le message d'erreur */
    public static function targetAction(int $spaceId, int $targetId, int $userId, string $action, bool $isAdmin, int $minutes = 90): bool|string
    {
        $t = Db::one('SELECT * FROM space_target WHERE id = ? AND space_id = ?', [$targetId, $spaceId]);
        if (!$t) {
            return 'Cible introuvable.';
        }
        $claimedByOther = $t['claimed_by'] !== null && (int) $t['claimed_by'] !== $userId && $t['claimed_until'] !== null && strtotime($t['claimed_until'] . ' UTC') > time();
        switch ($action) {
            case 'claim':
                if ($claimedByOther) {
                    return 'Cible déjà réservée par un autre membre.';
                }
                $minutes = max(10, min(24 * 60, $minutes));
                Db::run('UPDATE space_target SET claimed_by = ?, claimed_until = now() + make_interval(mins => ?), updated_at = now() WHERE id = ?', [$userId, $minutes, $targetId]);
                return true;
            case 'release':
                if ($claimedByOther && !$isAdmin) {
                    return 'Seul le membre qui a réservé, ou un responsable, peut libérer cette cible.';
                }
                Db::run('UPDATE space_target SET claimed_by = NULL, claimed_until = NULL, updated_at = now() WHERE id = ?', [$targetId]);
                return true;
            case 'delete':
                if (!$isAdmin && (int) $t['created_by'] !== $userId) {
                    return 'Seul l\'auteur ou un responsable peut supprimer cette cible.';
                }
                Db::run('DELETE FROM space_target WHERE id = ?', [$targetId]);
                return true;
        }
        return 'Action inconnue.';
    }

    public static function metricValue(array $space, string $metric): ?int
    {
        if (!$space['alliance_id']) {
            return null;
        }
        if ($metric === 'members') {
            return (int) Db::value('SELECT member_count FROM alliance WHERE id = ?', [(int) $space['alliance_id']]);
        }
        $v = Db::value("SELECT {$metric} FROM alliance_current WHERE alliance_id = ?", [(int) $space['alliance_id']]);
        return $v === null ? null : (int) $v;
    }

    public static function objectives(array $space): array
    {
        $rows = Db::all('SELECT * FROM space_objective WHERE space_id = ? ORDER BY done, deadline NULLS LAST, created_at', [(int) $space['id']]);
        foreach ($rows as &$o) {
            $cur = self::metricValue($space, $o['metric']);
            $o['current'] = $cur;
            $start = $o['start_value'] !== null ? (int) $o['start_value'] : 0;
            $span = (int) $o['target_value'] - $start;
            $o['progress'] = $cur === null ? null : ($span <= 0 ? 100 : max(0, min(100, (int) round(100 * ($cur - $start) / $span))));
        }
        unset($o);
        return $rows;
    }
}
