<?php
declare(strict_types=1);

namespace Radar\Service;

use Radar\Core\Db;

/**
 * Doublons « proches » du journal : le même rapport reçu deux fois sous deux identifiants différents
 * (deux messages du jeu pour la même récompense, deux versions de l'extension, deux navigateurs), avec
 * une heure ou des champs annexes légèrement différents. Empreinte = ce qui fait la valeur du rapport
 * (lieu, résultat, ressources, vaisseaux, pertes) ; doublon = même compte, même type, même empreinte
 * à moins de WINDOW d'écart. Les rapports sans aucune valeur (expédition « rien ») ne sont jamais concernés.
 */
final class JournalDup
{
    public const WINDOW = '15 minutes';

    /** Combats : fenêtre courte (deux vrais combats au même endroit avec les mêmes pertes en 3 min, c'est exclu). */
    private static function win(string $kind): string
    {
        return "(CASE WHEN $kind = 'combat' THEN interval '3 minutes' ELSE interval '" . self::WINDOW . "' END)";
    }
    private const KINDS = "('anomaly', 'expedition', 'discovery', 'debris', 'combat', 'wreck')";

    /** Partie « valeur » de l'empreinte (sans le lieu) : sert aussi à savoir si le rapport vaut quelque chose. */
    public static function value(string $d): string
    {
        $f = fn (string $k) => "coalesce($d->>'$k', '')";
        return "concat_ws('|', {$f('result')}, {$f('metal')}, {$f('crystal')}, {$f('deuterium')}, {$f('darkmatter')}, {$f('ships')}, {$f('shipsValue')},"
            . " coalesce(($d->'shipsFound')::text, ''), {$f('artifacts')}, {$f('lfExp')}, {$f('enemyLost')}, {$f('lost')}, coalesce(($d->'shipsLost')::text, ''))";
    }

    public static function print(string $d): string
    {
        return "(coalesce($d->>'coords', '') || '#' || " . self::value($d) . ')';
    }

    /** Valeur non nulle : au moins un chiffre de 1 à 9 hors résultat (« win », « nothing »…). */
    public static function meaningful(string $d): string
    {
        return '(' . self::value($d) . " ~ '[1-9]')";
    }

    /** Ce rapport (données JSON, heure en secondes) a-t-il déjà été reçu sous un autre identifiant ? */
    public static function exists(int $user, string $kind, string $clientId, int $at, string $json): bool
    {
        if (!in_array($kind, ['anomaly', 'expedition', 'discovery', 'debris', 'combat', 'wreck'], true)) {
            return false;
        }
        return (bool) Db::value(
            "SELECT 1 FROM journal_entry j, (SELECT CAST(? AS jsonb) AS data) n
              WHERE j.user_id = ? AND j.kind = ? AND j.client_id <> ?
                AND j.happened_at BETWEEN to_timestamp(?) - " . self::win('j.kind') . ' AND to_timestamp(?) + ' . self::win('j.kind') . "
                AND " . self::meaningful('n.data') . ' AND ' . self::print('j.data') . ' = ' . self::print('n.data') . ' LIMIT 1',
            [$json, $user, $kind, $clientId, $at, $at]
        );
    }

    /** Identifiants des doublons à retirer (le premier reçu est gardé). */
    public static function idsSql(): string
    {
        $fp = self::print('data');
        return "SELECT id FROM (
              SELECT id, kind, happened_at, lag(happened_at) OVER (PARTITION BY user_id, kind, $fp ORDER BY happened_at, id) AS prev
              FROM journal_entry WHERE kind IN " . self::KINDS . ' AND ' . self::meaningful('data') . '
            ) x WHERE prev IS NOT NULL AND happened_at - prev <= ' . self::win('kind');
    }

    /** Nombre de doublons par type, pour l'aperçu de l'administration. */
    public static function count(): array
    {
        return Db::all('SELECT kind, count(*) AS n, count(DISTINCT user_id) AS users FROM journal_entry WHERE id IN (' . self::idsSql() . ') GROUP BY kind ORDER BY 2 DESC');
    }
}
