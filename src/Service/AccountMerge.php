<?php

declare(strict_types=1);

namespace Radar\Service;

use Radar\Core\Db;

/**
 * Fusion de comptes (Admin › Comptes › Fusionner) : tout ce qui appartient aux comptes « sources » passe au compte gardé
 * (liens de jeu, journal, jetons, surveillances, espaces, alertes, bots, rapports…), puis les sources sont supprimées.
 * Quand le compte gardé a déjà l'équivalent (même univers lié, même rapport, même joueur surveillé…), c'est le sien qui reste.
 * Tout se fait dans une transaction : en cas d'erreur, rien n'est changé.
 */
final class AccountMerge
{
    /** Tables simples : [table, colonne] déplacées sans conflit possible. */
    private const SIMPLE = [
        ['account_points', 'user_id'], ['alert_channel', 'user_id'], ['api_token', 'user_id'], ['bug_comment', 'user_id'],
        ['bug_report', 'user_id'], ['galaxy_obs', 'user_id'], ['share_link', 'user_id'], ['site_visitor', 'user_id'],
        ['space', 'owner_id'], ['space_objective', 'created_by'], ['space_target', 'created_by'], ['space_target', 'claimed_by'],
        ['report', 'created_by'],
    ];
    /** Tables à contrainte d'unicité : [table, colonnes qui, avec le compte, rendent la ligne unique]. */
    private const UNIQUE = [
        ['account_link', ['universe_id']], ['journal_entry', ['client_id']], ['space_member', ['space_id']],
        ['watch', ['player_id', 'alliance_id']], ['notification', ['event_id', 'channel_id']],
    ];

    /** Ce qui serait déplacé, par table (aperçu avant fusion). */
    public static function preview(array $sources): array
    {
        $ids = '{' . implode(',', array_map('intval', $sources)) . '}';
        $out = [];
        foreach (array_merge(array_map(fn ($t) => [$t[0], 'user_id'], self::UNIQUE), self::SIMPLE) as [$t, $c]) {
            if (!self::exists($t, $c)) {
                continue;
            }
            $n = (int) Db::value("SELECT count(*) FROM $t WHERE $c = ANY(CAST(? AS int[]))", [$ids]);
            if ($n) {
                $out[$t . ($c !== 'user_id' ? ' (' . $c . ')' : '')] = $n;
            }
        }
        return $out;
    }

    /** Fusionne $sources dans $target. Renvoie le nombre de lignes déplacées par table. */
    public static function merge(int $target, array $sources): array
    {
        $sources = array_values(array_filter(array_map('intval', $sources), fn ($s) => $s > 0 && $s !== $target));
        if (!$sources || !Db::value('SELECT 1 FROM app_user WHERE id = ?', [$target])) {
            throw new \InvalidArgumentException('Comptes invalides.');
        }
        $moved = [];
        $pdo = Db::pdo();
        $pdo->beginTransaction();
        try {
            foreach ($sources as $s) {
                if (!Db::value('SELECT 1 FROM app_user WHERE id = ?', [$s])) {
                    continue;
                }
                // Tables à unicité : ce que le compte gardé a déjà l'emporte, le reste passe chez lui
                foreach (self::UNIQUE as [$t, $cols]) {
                    if (!self::exists($t, 'user_id')) {
                        continue;
                    }
                    $same = implode(' AND ', array_map(fn ($c) => "x.$c IS NOT DISTINCT FROM $t.$c", $cols));
                    $n = Db::run("UPDATE $t SET user_id = ? WHERE user_id = ? AND NOT EXISTS (SELECT 1 FROM $t x WHERE x.user_id = ? AND $same)", [$target, $s, $target])->rowCount();
                    Db::run("DELETE FROM $t WHERE user_id = ?", [$s]);
                    $moved[$t] = ($moved[$t] ?? 0) + $n;
                }
                foreach (self::SIMPLE as [$t, $c]) {
                    if (!self::exists($t, $c)) {
                        continue;
                    }
                    $n = Db::run("UPDATE $t SET $c = ? WHERE $c = ?", [$target, $s])->rowCount();
                    if ($n) {
                        $moved[$t] = ($moved[$t] ?? 0) + $n;
                    }
                }
                // Réglages qui citent le compte : bots et résumés Discord ({"user_id": …}), accès à la version complète
                $n = Db::run("UPDATE app_setting SET value = jsonb_set(value, '{user_id}', to_jsonb(?::bigint)) WHERE jsonb_typeof(value) = 'object' AND value->>'user_id' = ?", [$target, (string) $s])->rowCount();
                if ($n) {
                    $moved['app_setting'] = ($moved['app_setting'] ?? 0) + $n;
                }
                $full = array_map('intval', (array) (json_decode((string) Db::value("SELECT value FROM app_setting WHERE key = 'full_ext_users'"), true) ?: []));
                if (in_array($s, $full, true)) {
                    $full = array_values(array_unique(array_merge(array_diff($full, [$s]), [$target])));
                    Db::run("UPDATE app_setting SET value = CAST(? AS jsonb) WHERE key = 'full_ext_users'", [json_encode($full)]);
                }
                // Fiche du compte : ce qui manque au compte gardé est repris (e-mail, Discord, bêta, soutien) ; les droits d'admin ne se transmettent pas
                $src = Db::one('SELECT email, discord_id, display_name, beta_tester, supporter, last_login FROM app_user WHERE id = ?', [$s]);
                Db::run('UPDATE app_user SET email = NULL, discord_id = NULL WHERE id = ?', [$s]);
                Db::run('UPDATE app_user SET email = coalesce(email, ?), discord_id = coalesce(discord_id, ?), display_name = coalesce(nullif(display_name, \'\'), ?),
                           beta_tester = beta_tester OR ?, supporter = supporter OR ?, last_login = GREATEST(last_login, CAST(? AS timestamptz)) WHERE id = ?',
                    [$src['email'], $src['discord_id'], $src['display_name'], (bool) $src['beta_tester'] ? 't' : 'f', (bool) $src['supporter'] ? 't' : 'f', $src['last_login'], $target]);
                Db::run('DELETE FROM app_user WHERE id = ?', [$s]);
                $moved['comptes supprimés'] = ($moved['comptes supprimés'] ?? 0) + 1;
            }
            $pdo->commit();
        } catch (\Throwable $e) {
            $pdo->rollBack();
            throw $e;
        }
        return $moved;
    }

    private static function exists(string $t, string $c): bool
    {
        static $cache = [];
        return $cache["$t.$c"] ??= (bool) Db::value('SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = ? AND column_name = ?', [$t, $c]);
    }
}
