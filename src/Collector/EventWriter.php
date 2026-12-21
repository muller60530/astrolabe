<?php
declare(strict_types=1);

namespace Radar\Collector;

use Radar\Core\Db;

/**
 * Enregistre les événements puis crée les notifications des utilisateurs qui surveillent les entités concernées.
 */
final class EventWriter
{
    /** Libellés affichés, partagés avec les gabarits et les notifications. */
    public const LABELS = [
        'player_new' => 'Nouveau joueur',
        'player_deleted' => 'Compte supprimé',
        'name_change' => 'Changement de pseudo',
        'became_inactive' => 'Passage inactif',
        'became_active' => 'Retour d\'activité',
        'vacation_on' => 'Mode vacances activé',
        'vacation_off' => 'Sortie du mode vacances',
        'banned' => 'Bannissement',
        'unbanned' => 'Fin de bannissement',
        'outlaw' => 'Hors-la-loi',
        'alliance_join' => 'Arrivée dans une alliance',
        'alliance_leave' => 'Départ d\'une alliance',
        'alliance_new' => 'Nouvelle alliance',
        'alliance_dissolved' => 'Alliance dissoute',
        'alliance_rename' => 'Alliance renommée',
        'alliance_recruitment' => 'Recrutement modifié',
        'planet_new' => 'Nouvelle planète',
        'planet_destroyed' => 'Planète abandonnée ou détruite',
        'planet_relocated' => 'Planète déplacée',
        'moon_new' => 'Lune créée',
        'moon_destroyed' => 'Lune détruite',
        'fleet_loss' => 'Perte de flotte',
        'rank_milestone' => 'Palier de classement',
    ];

    /** Types proposés par défaut dans une liste de surveillance. */
    public const DEFAULT_WATCH = [
        'became_inactive', 'became_active', 'vacation_on', 'vacation_off', 'name_change',
        'alliance_join', 'alliance_leave', 'planet_relocated', 'moon_new', 'moon_destroyed', 'fleet_loss', 'banned',
    ];

    /**
     * Changements d'activité d'un joueur. Visibles dans les actualités publiques, mais sans alerte
     * (Discord, Telegram, e-mail, navigateur) tant que l'équipe ToolDev d'OGame ne l'a pas validé :
     * ALERTS_ACTIVITY=1 dans .env les réactive.
     */
    public const ACTIVITY_TYPES = ['became_inactive', 'became_active', 'vacation_on', 'vacation_off'];

    /** Types d'événements qui peuvent déclencher une alerte. */
    public static function alertable(): array
    {
        $all = array_keys(self::LABELS);
        return \Radar\Core\Config::bool('ALERTS_ACTIVITY') ? $all : array_values(array_diff($all, self::ACTIVITY_TYPES));
    }

    /** @param array<int, array{type:string, refs:array, data:array}> $events */
    public function write(int $universeId, array $events): int
    {
        if (!$events) {
            return 0;
        }
        $n = 0;
        foreach ($events as $ev) {
            $refs = $ev['refs'];
            $id = (int) Db::value(
                'INSERT INTO event (universe_id, type, player_id, alliance_id, planet_id, data) VALUES (?, ?, ?, ?, ?, CAST(? AS jsonb)) RETURNING id',
                [$universeId, $ev['type'], $refs['player_id'] ?? null, $refs['alliance_id'] ?? null, $refs['planet_id'] ?? null, json_encode($ev['data'], JSON_UNESCAPED_UNICODE)]
            );
            $n++;
            $this->fanOut($id, $ev['type'], $refs['player_id'] ?? null, $refs['alliance_id'] ?? null);
        }
        return $n;
    }

    /**
     * Une notification par canal de chaque utilisateur concerné, plus une entrée « dans le site » (channel_id NULL).
     */
    private function fanOut(int $eventId, string $type, ?int $playerId, ?int $allianceId): void
    {
        if (($playerId === null && $allianceId === null) || !in_array($type, self::alertable(), true)) {
            return;
        }
        // Un joueur surveillé, ou un membre d'une alliance surveillée.
        Db::run(
            "WITH params AS (
                SELECT CAST(:pid AS bigint) AS pid, CAST(:aid AS bigint) AS aid, CAST(:type AS text) AS type, CAST(:eid AS bigint) AS eid
            ), targets AS (
                SELECT DISTINCT w.user_id FROM watch w
                CROSS JOIN params x
                LEFT JOIN player p ON p.id = x.pid
                WHERE (x.type = ANY (w.event_types) OR cardinality(w.event_types) = 0)
                  AND ((w.player_id IS NOT NULL AND w.player_id = x.pid)
                    OR (w.alliance_id IS NOT NULL AND (w.alliance_id = x.aid OR w.alliance_id = p.alliance_id)))
            )
            INSERT INTO notification (user_id, event_id, channel_id, status)
            SELECT t.user_id, x.eid, c.id, 'pending' FROM targets t CROSS JOIN params x JOIN alert_channel c ON c.user_id = t.user_id AND c.verified
            UNION ALL
            SELECT t.user_id, x.eid, NULL, 'sent' FROM targets t CROSS JOIN params x
            ON CONFLICT DO NOTHING",
            ['pid' => $playerId, 'aid' => $allianceId, 'type' => $type, 'eid' => $eventId]
        );
    }
}
