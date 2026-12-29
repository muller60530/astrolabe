<?php
declare(strict_types=1);

namespace Radar\Service;

use Radar\Core\Config;
use Radar\Core\Db;
use Radar\Core\Log;
use Radar\Repo\Stats;

/**
 * Publication publique dans les salons Discord : le résumé quotidien d'un univers, en image.
 * Un abonnement = un univers sur un serveur Discord ; chaque rubrique choisit son salon (ou n'est pas publiée).
 * Les rubriques d'un même salon partent ensemble, dans une seule image.
 * Rangé dans app_setting, clé « dbot_pub:<serveur>:<univers> ».
 */
final class DiscordDigest
{
    public const PREFIX = 'dbot_pub:';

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
    private const ICONS = ['top' => '📈', 'flop' => '📉', 'military' => '⚔️', 'economy' => '🏭', 'research' => '🔬', 'alliances' => '🛡️', 'battle' => '💥', 'events' => '🛰️'];
    private const COLORS = ['top' => [70, 212, 131], 'flop' => [255, 122, 122], 'military' => [255, 157, 74], 'economy' => [245, 196, 70],
        'research' => [92, 200, 255], 'alliances' => [167, 139, 250], 'battle' => [199, 139, 255], 'events' => [92, 200, 255]];

    /** Nouvel abonnement : toutes les rubriques par défaut dans le salon choisi. */
    public static function defaults(int $universeId, int $userId, string $guild, string $guildName, string $channel, string $channelName): array
    {
        return ['universe_id' => $universeId, 'user_id' => $userId, 'guild' => $guild, 'guild_name' => $guildName,
            'hour' => 8, 'n' => 5, 'routes' => array_fill_keys(self::DEFAULT_ITEMS, $channel), 'names' => [$channel => $channelName],
            'last' => null, 'created' => gmdate('c')];
    }

    /** Anciens abonnements (un salon, une liste de rubriques) ramenés au format « une rubrique → un salon ». */
    private static function normalize(array $v): array
    {
        if (!isset($v['routes']) && isset($v['channel'])) {
            $v['routes'] = array_fill_keys((array) ($v['items'] ?? self::DEFAULT_ITEMS), (string) $v['channel']);
            $v['names'] = [(string) $v['channel'] => (string) ($v['channel_name'] ?? '')];
        }
        $v['routes'] = array_filter((array) ($v['routes'] ?? []), fn ($c, $k) => isset(self::ITEMS[$k]) && preg_match('/^\d{5,25}$/', (string) $c), ARRAY_FILTER_USE_BOTH);
        $v['names'] = (array) ($v['names'] ?? []);
        return $v;
    }

    /** @return list<array<string,mixed>> */
    public static function subscriptions(?int $userId = null): array
    {
        $out = [];
        foreach (Db::all('SELECT key, value FROM app_setting WHERE key LIKE ?', [self::PREFIX . '%']) as $r) {
            $v = self::normalize(json_decode((string) $r['value'], true) ?: []);
            if ($userId === null || (int) ($v['user_id'] ?? 0) === $userId) {
                $out[] = $v + ['key' => $r['key']];
            }
        }
        return $out;
    }

    public static function keyOf(array $sub): string
    {
        return self::PREFIX . $sub['guild'] . ':' . (int) $sub['universe_id'];
    }

    /**
     * Rapports collés (espionnage « spy », combat « combat ») : le bot répond-il dans ce salon ?
     * Réglage du serveur pour cet univers : 'all' (partout, par défaut), 'off', ou liste d'identifiants de salons.
     */
    public static function keysAllowed(string $guild, int $universeId, string $kind, string $channel, string $parent = ''): bool
    {
        $v = json_decode((string) Db::value('SELECT value FROM app_setting WHERE key = ?', ['dbot_pub:' . $guild . ':' . $universeId]), true);
        $mode = is_array($v) ? ($v['keys'][$kind] ?? 'all') : 'all';
        if ($mode === 'all') {
            return true;
        }
        // Fil de discussion : suit le réglage du salon qui le contient
        return is_array($mode) && (in_array($channel, array_map('strval', $mode), true) || ($parent !== '' && in_array($parent, array_map('strval', $mode), true)));
    }

    public static function find(string $key, int $userId): ?array
    {
        foreach (self::subscriptions($userId) as $s) {
            if ($s['key'] === $key) {
                return $s;
            }
        }
        return null;
    }

    public static function save(array $sub): void
    {
        $old = $sub['key'] ?? null;
        unset($sub['key'], $sub['channel'], $sub['channel_name'], $sub['items']);
        $key = self::keyOf($sub);
        $prev = json_decode((string) Db::value('SELECT value FROM app_setting WHERE key = ?', [$key]), true);
        if ($old !== $key) {
            if ($old) {
                Db::run('DELETE FROM app_setting WHERE key = ?', [$old]);   // ancienne clé par salon
            }
            if ($prev) {
                // Même univers déjà relié sur ce serveur : on complète ses rubriques sans écraser celles déjà placées
                $prev = self::normalize($prev);
                $sub['routes'] = $prev['routes'] + $sub['routes'];
                $sub['names'] = $prev['names'] + ($sub['names'] ?? []);
                $sub['hour'] = $prev['hour'] ?? $sub['hour'];
                $sub['n'] = $prev['n'] ?? $sub['n'];
            }
        }
        Db::run('INSERT INTO app_setting (key, value) VALUES (?, CAST(? AS jsonb)) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value',
            [$key, json_encode($sub, JSON_UNESCAPED_UNICODE)]);
    }

    public static function remove(string $key, int $userId): void
    {
        Db::run("DELETE FROM app_setting WHERE key = ? AND (value->>'user_id')::bigint = ?", [$key, $userId]);
    }

    /** Rubriques groupées par salon. @return array<string, list<string>> */
    public static function byChannel(array $sub): array
    {
        $out = [];
        foreach (array_keys(self::ITEMS) as $k) {
            if (!empty($sub['routes'][$k])) {
                $out[(string) $sub['routes'][$k]][] = $k;
            }
        }
        return $out;
    }

    /** Publie l'abonnement : un message par rubrique (son image et sa liste), chacun dans son salon. @return list<string> erreurs */
    public static function publish(array $sub, ?string $onlyChannel = null): array
    {
        $errors = [];
        $img = DigestImage::available();
        foreach (array_keys(self::ITEMS) as $it) {
            $channel = (string) ($sub['routes'][$it] ?? '');
            if ($channel === '' || ($onlyChannel !== null && $onlyChannel !== $channel)) {
                continue;
            }
            try {
                $m = self::build((int) $sub['universe_id'], [$it], (int) ($sub['n'] ?? 5));
                $sec = $m['image']['sections'][0] ?? null;
                if (!$sec) {
                    continue;
                }
                // Titre et liste en texte (lisibles même sans l'image), image du panneau en dessous
                $msg = ['title' => self::ICONS[$it] . ' ' . $sec['title'] . ' · ' . $m['image']['universe'], 'text' => $m['fields'][0]['value'] ?? '',
                    'url' => $m['msg']['url'], 'color' => ($sec['color'][0] << 16) | ($sec['color'][1] << 8) | $sec['color'][2]];
                if ($img) {
                    Discord::botPostImage($channel, $msg, (new DigestImage())->render($m['image'] + ['title' => $sec['title']]), $it . '-' . date('Ymd') . '.png');
                } else {
                    Discord::botPost($channel, $msg);
                }
                usleep(400000);   // un petit écart entre deux messages (limite de débit de Discord)
            } catch (\Throwable $e) {
                $errors[] = self::ITEMS[$it] . ' (#' . ($sub['names'][$channel] ?? $channel) . ') : ' . $e->getMessage();
            }
        }
        return $errors;
    }

    /** Données du résumé : message court, image et champs de repli. */
    public static function build(int $universeId, array $items, int $n): array
    {
        $u = Db::one('SELECT * FROM universe WHERE id = ?', [$universeId]) ?? throw new \RuntimeException('Univers inconnu');
        $n = max(3, min(10, $n));
        // Langue de l'univers : textes et écriture des nombres (fr, en, de, es ; anglais pour les autres communautés)
        $lang = isset(\Radar\Core\I18n::LANGS[(string) $u['community']]) ? (string) $u['community'] : 'en';
        $t = fn (string $x) => \Radar\Core\I18n::t($x, $lang);
        \Radar\Core\I18n::setLocale($lang);
        try {
            return self::buildIn($u, $items, $n, $lang, $t);
        } finally {
            \Radar\Core\I18n::setLocale(null);
        }
    }

    private static function buildIn(array $u, array $items, int $n, string $lang, \Closure $t): array
    {
        $universeId = (int) $u['id'];
        $uname = strtoupper((string) $u['community']) . ' · ' . $u['name'];
        $sign = fn ($v) => ($v >= 0 ? '+' : '−') . \short(abs((float) $v));
        $chg = fn (array $r) => isset($r['rank_delta']) && (int) $r['rank_delta'] !== 0 ? ((int) $r['rank_delta'] > 0 ? '▲' : '▼') . abs((int) $r['rank_delta']) : '';
        $rows = fn (array $list, int $k) => array_map(fn ($r) => ['name' => (string) $r['name'], 'tag' => (string) ($r['tag'] ?? ''), 'value' => $sign($r['delta']), 'change' => $chg($r)], array_slice($list, 0, $k));
        $mv = fn (string $kind, string $cat) => Stats::movers($universeId, $kind, $cat, '24h', max(5, $n));
        $sections = [];
        $summary = [];
        $total = null;
        foreach ($items as $it) {
            $col = self::COLORS[$it];
            switch ($it) {
                case 'top':
                case 'flop':
                    $total ??= $mv('player', 'total');
                    $list = $total[$it] ?? [];
                    $sections[] = ['kind' => 'rank', 'title' => $t(($it === 'top' ? 'Top' : 'Flop') . ' points · 24 h'), 'color' => $col, 'rows' => $rows($list, $n)];
                    if ($r = $list[0] ?? null) {
                        $summary[] = ($it === 'top' ? '📈 ' : '📉 ') . '**' . $r['name'] . '** ' . $sign($r['delta']);
                    }
                    break;
                case 'military':
                case 'economy':
                case 'research':
                    $list = $mv('player', $it)['top'] ?? [];
                    $sections[] = ['kind' => 'rank', 'title' => $t(['military' => 'Militaire', 'economy' => 'Économie', 'research' => 'Recherche'][$it] . ' · 24 h'), 'color' => $col, 'rows' => $rows($list, min($n, 5))];
                    if ($r = $list[0] ?? null) {
                        $summary[] = ['military' => '⚔️ ', 'economy' => '🏭 ', 'research' => '🔬 '][$it] . '**' . $r['name'] . '** ' . $sign($r['delta']);
                    }
                    break;
                case 'alliances':
                    $list = $mv('alliance', 'total')['top'] ?? [];
                    $sections[] = ['kind' => 'rank', 'title' => $t('Alliances · 24 h'), 'color' => $col,
                        'rows' => array_map(fn ($r) => ['name' => (string) $r['name'], 'tag' => (string) $r['tag'], 'value' => $sign($r['delta']), 'change' => $chg($r)], array_slice($list, 0, min($n, 5)))];
                    break;
                case 'battle':
                    $b = Stats::battles($universeId, 24);
                    usort($b, fn ($x, $y) => $y['value'] <=> $x['value']);
                    $who = fn (?array $p) => $p ? ($p['tag'] ? '[' . $p['tag'] . '] ' : '') . $p['name'] : '';
                    $sections[] = ['kind' => 'battle', 'title' => $t('Plus gros combats · 24 h'), 'color' => $col,
                        'rows' => array_map(fn ($x) => ['a' => $who($x['attacker']), 'd' => $who($x['defender']), 'value' => \short($x['value'] * 1000)], array_slice($b, 0, 3))];
                    if ($x = $b[0] ?? null) {
                        $summary[] = '💥 **' . ($x['attacker'] ? $x['attacker']['name'] . '** ' . $t('contre') . ' **' : '') . $x['defender']['name'] . '** ≈ ' . \short($x['value'] * 1000);
                    }
                    break;
                case 'events':
                    $c = Stats::eventCounts($universeId, 24);
                    $chips = [];
                    foreach (['moon_new' => 'lunes', 'moon_destroyed' => 'lunes détruites', 'became_inactive' => 'inactifs', 'player_new' => 'nouveaux', 'vacation_on' => 'vacances', 'name_change' => 'pseudos'] as $k => $l) {
                        if (!empty($c[$k])) {
                            $chips[] = ['n' => nf((float) $c[$k]), 'label' => $t($l)];
                        }
                    }
                    $sections[] = ['kind' => 'chips', 'title' => $t('Événements · 24 h'), 'color' => $col, 'rows' => $chips ?: [['n' => '0', 'label' => $t('calme plat')]]];
                    break;
            }
        }
        $tz = new \DateTimeZone('Europe/Paris');
        return [
            'msg' => ['title' => '📡 ' . $uname . ' · ' . $t('le résumé des dernières 24 h'), 'text' => implode("\n", $summary) ?: $t('Classements et événements de l\'univers.'),
                'url' => Config::appUrl() . ub($u), 'color' => 0x5CC8FF],
            'image' => ['lang' => $lang, 'universe' => $uname, 'title' => $t('Le résumé des dernières 24 h'), 'date' => (new \DateTimeImmutable('now', $tz))->format('d/m/Y · H:i'), 'sections' => $sections],
            'fields' => array_map(fn ($s) => ['name' => $s['title'], 'value' => mb_substr(implode($s['kind'] === 'chips' ? ' · ' : "\n", array_map(fn ($r, $i) => $s['kind'] === 'chips' ? '**' . $r['n'] . '** ' . $r['label']
                : ($s['kind'] === 'battle' ? '**' . trim(($r['a'] ? $r['a'] . '** ' . $t('contre') . ' **' : '') . $r['d']) . '** ≈ ' . $r['value'] . ' ' . $t('détruits')
                : '`' . str_pad((string) ($i + 1), 2, ' ', STR_PAD_LEFT) . '` ' . ($r['tag'] ? '[' . $r['tag'] . '] ' : '') . '**' . $r['name'] . '** ' . $r['value'] . ($r['change'] ? ' ' . $r['change'] : '')), $s['rows'], array_keys($s['rows']))) ?: '—', 0, 1020), 'inline' => false], $sections),
        ];
    }

    /** Envoi programmé : chaque abonnement à son heure (heure de Paris), une fois par jour. */
    public static function runDue(): int
    {
        if (!Discord::botEnabled()) {
            return 0;
        }
        $now = new \DateTimeImmutable('now', new \DateTimeZone('Europe/Paris'));
        $today = $now->format('Y-m-d');
        $sent = 0;
        foreach (self::subscriptions() as $s) {
            // À partir de l'heure choisie et jusqu'au soir : un passage manqué (collecte longue, redémarrage) est rattrapé.
            if ((int) $now->format('G') < (int) ($s['hour'] ?? 8) || (int) $now->format('G') >= 23 || ($s['last'] ?? null) === $today) {
                continue;
            }
            // En cas d'échec : nouvel essai toutes les 15 minutes, 4 essais au plus dans la journée.
            $tries = ($s['try_day'] ?? null) === $today ? (int) ($s['tries'] ?? 0) : 0;
            if ($tries >= 4 || ($tries > 0 && time() - (int) ($s['try_at'] ?? 0) < 900)) {
                continue;
            }
            $s['try_day'] = $today;
            $s['tries'] = $tries + 1;
            $s['try_at'] = time();
            try {
                $err = self::publish($s);
            } catch (\Throwable $e) {
                $err = [$e->getMessage()];
            }
            $s['error'] = $err ? mb_substr(implode(' · ', $err), 0, 300) : null;
            if ($err) {
                Log::warn('résumé discord', ['sub' => $s['key'], 'essai' => $s['tries'], 'err' => $s['error']]);
            } else {
                $s['last'] = $today;
                $s['sent_at'] = $now->format('c');
                $sent++;
            }
            self::save($s);
        }
        return $sent;
    }
}
