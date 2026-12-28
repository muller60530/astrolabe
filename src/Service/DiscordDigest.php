<?php
declare(strict_types=1);

namespace Radar\Service;

use Radar\Core\Config;
use Radar\Core\Db;
use Radar\Core\Log;
use Radar\Repo\Stats;

/**
 * Publication publique dans les salons Discord : le résumé quotidien d'un univers (meilleures progressions,
 * plus fortes baisses, militaire, plus gros combat, événements). Chaque salon abonné choisit l'univers, l'heure
 * et les rubriques. Abonnements rangés dans app_setting (clé « dbot_pub:<salon> »).
 */
final class DiscordDigest
{
    public const PREFIX = 'dbot_pub:';

    /** Rubriques proposées, dans l'ordre d'affichage. */
    public const ITEMS = [
        'top' => 'Meilleures progressions',
        'flop' => 'Plus fortes baisses',
        'military' => 'Progression militaire',
        'economy' => 'Progression économique',
        'research' => 'Progression recherche',
        'alliances' => 'Alliances qui progressent le plus',
        'battle' => 'Plus gros combats',
        'events' => 'Événements (lunes, inactifs, nouveaux joueurs)',
    ];
    public const DEFAULT_ITEMS = ['top', 'flop', 'military', 'battle', 'events'];

    /** @return array<string,mixed> abonnement par défaut */
    public static function defaults(int $universeId, int $userId, string $guild, string $channel, string $channelName): array
    {
        return ['universe_id' => $universeId, 'user_id' => $userId, 'guild' => $guild, 'channel' => $channel, 'channel_name' => $channelName,
            'hour' => 8, 'n' => 5, 'items' => self::DEFAULT_ITEMS, 'last' => null, 'created' => gmdate('c')];
    }

    /** @return list<array<string,mixed>> */
    public static function subscriptions(?int $userId = null): array
    {
        $out = [];
        foreach (Db::all('SELECT key, value FROM app_setting WHERE key LIKE ?', [self::PREFIX . '%']) as $r) {
            $v = json_decode((string) $r['value'], true) ?: [];
            if ($userId === null || (int) ($v['user_id'] ?? 0) === $userId) {
                $out[] = $v + ['key' => $r['key']];
            }
        }
        return $out;
    }

    public static function save(array $sub): void
    {
        unset($sub['key']);
        Db::run('INSERT INTO app_setting (key, value) VALUES (?, CAST(? AS jsonb)) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value',
            [self::PREFIX . $sub['channel'], json_encode($sub, JSON_UNESCAPED_UNICODE)]);
    }

    public static function remove(string $channel, int $userId): void
    {
        Db::run("DELETE FROM app_setting WHERE key = ? AND (value->>'user_id')::bigint = ?", [self::PREFIX . $channel, $userId]);
    }

    /** Message du résumé pour un univers. @return array{title:string,text:string,url:string,fields:list<array>,color:int} */
    public static function message(int $universeId, array $items, int $n): array
    {
        $u = Db::one('SELECT * FROM universe WHERE id = ?', [$universeId]) ?? throw new \RuntimeException('Univers inconnu');
        $n = max(3, min(10, $n));
        $name = strtoupper((string) $u['community']) . ' · ' . $u['name'];
        $sign = fn ($v) => ($v >= 0 ? '+' : '−') . \short(abs((float) $v));
        $line = fn (int $i, array $r) => ($i + 1) . '. **' . ($r['tag'] ?? null ? '[' . $r['tag'] . '] ' : '') . $r['name'] . '** ' . $sign($r['delta'])
            . (isset($r['rank_delta']) && (int) $r['rank_delta'] !== 0 ? ' (' . ((int) $r['rank_delta'] > 0 ? '▲' : '▼') . abs((int) $r['rank_delta']) . ')' : '');
        $list = fn (array $rows) => implode("\n", array_map($line, array_keys($rows), $rows)) ?: '—';
        $fields = [];
        $mv = fn (string $kind, string $cat) => Stats::movers($universeId, $kind, $cat, '24h', max(5, $n));
        if (in_array('top', $items, true) || in_array('flop', $items, true)) {
            $t = $mv('player', 'total');
            if (in_array('top', $items, true)) {
                $fields[] = ['name' => '📈 Top points (24 h)', 'value' => $list(array_slice($t['top'] ?? [], 0, $n)), 'inline' => true];
            }
            if (in_array('flop', $items, true)) {
                $fields[] = ['name' => '📉 Flop points (24 h)', 'value' => $list(array_slice($t['flop'] ?? [], 0, $n)), 'inline' => true];
            }
        }
        foreach (['military' => '⚔️ Militaire', 'economy' => '🏭 Économie', 'research' => '🔬 Recherche'] as $cat => $label) {
            if (in_array($cat, $items, true)) {
                $fields[] = ['name' => $label . ' (24 h)', 'value' => $list(array_slice($mv('player', $cat)['top'] ?? [], 0, $n)), 'inline' => false];
            }
        }
        if (in_array('alliances', $items, true)) {
            $fields[] = ['name' => '🛡️ Alliances (24 h)', 'value' => $list(array_slice($mv('alliance', 'total')['top'] ?? [], 0, $n)), 'inline' => false];
        }
        if (in_array('battle', $items, true)) {
            $b = Stats::battles($universeId, 24);
            usort($b, fn ($x, $y) => $y['value'] <=> $x['value']);
            $who = fn (?array $p) => $p ? ($p['tag'] ? '[' . $p['tag'] . '] ' : '') . $p['name'] : '?';
            $fields[] = ['name' => '💥 Plus gros combats (24 h)', 'value' => $b ? implode("\n", array_map(fn ($x) => ($x['attacker'] ? '**' . $who($x['attacker']) . '** contre ' : '') . '**' . $who($x['defender']) . '** ≈ '
                . \short($x['value'] * 1000) . ' détruits', array_slice($b, 0, min(3, $n)))) : 'Aucun gros combat repéré.', 'inline' => false];
        }
        if (in_array('events', $items, true)) {
            $c = Stats::eventCounts($universeId, 24);
            $bits = [];
            foreach (['moon_new' => 'nouvelle(s) lune(s)', 'moon_destroyed' => 'lune(s) détruite(s)', 'became_inactive' => 'passé(s) inactif(s)', 'player_new' => 'nouveau(x) joueur(s)', 'vacation_on' => 'en vacances', 'name_change' => 'changement(s) de pseudo'] as $k => $lbl) {
                if (!empty($c[$k])) {
                    $bits[] = number_format((float) $c[$k], 0, ',', ' ') . ' ' . $lbl;
                }
            }
            $fields[] = ['name' => '🛰️ Événements (24 h)', 'value' => $bits ? implode(' · ', $bits) : 'Calme plat.', 'inline' => false];
        }
        return [
            'title' => '📡 ' . $name . ' · le résumé des dernières 24 h',
            'text' => 'Classements et événements de l\'univers, relevés par Radar Galactique.',
            'url' => Config::appUrl() . ub($u),
            'fields' => array_map(fn ($f) => ['name' => $f['name'], 'value' => mb_substr($f['value'], 0, 1020), 'inline' => $f['inline']], $fields),
            'color' => 0x5CC8FF,
        ];
    }

    /** Envoi programmé : chaque abonnement à son heure (heure de Paris), une fois par jour. */
    public static function runDue(): int
    {
        if (!Discord::botEnabled()) {
            return 0;
        }
        $tz = new \DateTimeZone('Europe/Paris');
        $now = new \DateTimeImmutable('now', $tz);
        $sent = 0;
        foreach (self::subscriptions() as $s) {
            if ((int) ($s['hour'] ?? 8) !== (int) $now->format('G') || ($s['last'] ?? null) === $now->format('Y-m-d')) {
                continue;
            }
            try {
                Discord::botPost((string) $s['channel'], self::message((int) $s['universe_id'], (array) ($s['items'] ?? self::DEFAULT_ITEMS), (int) ($s['n'] ?? 5)));
                $s['last'] = $now->format('Y-m-d');
                $s['error'] = null;
                $sent++;
            } catch (\Throwable $e) {
                $s['last'] = $now->format('Y-m-d');   // pas de nouvel essai le même jour
                $s['error'] = mb_substr($e->getMessage(), 0, 200);
                Log::warn('résumé discord', ['channel' => $s['channel'], 'err' => $e->getMessage()]);
            }
            self::save($s);
        }
        return $sent;
    }
}
