<?php
declare(strict_types=1);

namespace Radar\Service;

use Radar\Collector\EventWriter;
use Radar\Core\Config;
use Radar\Core\Db;
use Radar\Core\Http;
use Radar\Core\Log;

/**
 * Envoie les notifications en attente sur les canaux des utilisateurs.
 */
final class Notifier
{
    public const MAX_ATTEMPTS = 5;

    public function sendPending(int $limit = 200): int
    {
        $rows = Db::all(
            "SELECT n.id, n.attempts, c.type AS channel, c.config, e.type, e.data, e.created_at,
                    p.id AS player_id, p.name AS player_name, a.id AS alliance_id, a.tag AS alliance_tag,
                    u.id AS universe_id, u.name AS universe_name, u.community, au.locale
             FROM notification n
             JOIN app_user au ON au.id = n.user_id
             JOIN alert_channel c ON c.id = n.channel_id
             JOIN event e ON e.id = n.event_id
             JOIN universe u ON u.id = e.universe_id
             LEFT JOIN player p ON p.id = e.player_id
             LEFT JOIN alliance a ON a.id = e.alliance_id
             WHERE n.status = 'pending' AND n.attempts < ?
             ORDER BY n.created_at
             LIMIT ?",
            [self::MAX_ATTEMPTS, $limit]
        );
        $sent = 0;
        foreach ($rows as $r) {
            $msg = self::message($r, (string) ($r['locale'] ?? 'fr'));
            try {
                self::deliver($r['channel'], json_decode($r['config'], true) ?: [], $msg);
                Db::run("UPDATE notification SET status = 'sent', sent_at = now(), attempts = attempts + 1, last_error = NULL WHERE id = ?", [(int) $r['id']]);
                $sent++;
            } catch (\Throwable $e) {
                $failed = (int) $r['attempts'] + 1 >= self::MAX_ATTEMPTS;
                Db::run(
                    'UPDATE notification SET attempts = attempts + 1, last_error = ?, status = ? WHERE id = ?',
                    [mb_substr($e->getMessage(), 0, 500), $failed ? 'failed' : 'pending', (int) $r['id']]
                );
                Log::warn('notification en échec', ['id' => $r['id'], 'channel' => $r['channel'], 'err' => $e->getMessage()]);
            }
        }
        return $sent;
    }

    /** @return array{title:string, text:string, url:string} */
    public static function message(array $r, ?string $lang = null): array
    {
        $lang ??= \Radar\Core\I18n::locale();
        $data = is_array($r['data']) ? $r['data'] : (json_decode((string) $r['data'], true) ?: []);
        $label = \Radar\Core\I18n::t(EventWriter::LABELS[$r['type']] ?? $r['type'], $lang);
        $who = $r['player_name'] ?? ($r['alliance_tag'] ? '[' . $r['alliance_tag'] . ']' : '');
        $detail = \Radar\Core\I18n::t(self::detail($r['type'], $data), $lang);
        $uni = strtoupper((string) $r['community']) . ' · ' . $r['universe_name'];
        $url = Config::appUrl() . ($r['player_id'] ? ub((int) $r['universe_id'], '/joueur/' . $r['player_id']) : ($r['alliance_id'] ? ub((int) $r['universe_id'], '/alliance/' . $r['alliance_id']) : '/'));
        return [
            'title' => "[$uni] $who : $label",
            'text' => trim("$who — $label" . ($detail ? " ($detail)" : '')),
            'url' => $url,
        ];
    }

    public static function detail(string $type, array $d): string
    {
        return match ($type) {
            'name_change' => ($d['old'] ?? '?') . ' → ' . ($d['new'] ?? '?'),
            'planet_relocated' => ($d['from'] ?? '?') . ' → ' . ($d['to'] ?? '?'),
            'moon_new', 'moon_destroyed', 'planet_new', 'planet_destroyed' => (string) ($d['coords'] ?? ''),
            'fleet_loss' => '−' . number_format((int) ($d['points'] ?? 0), 0, ',', ' ') . ' points militaires',
            'rank_milestone' => 'top ' . ($d['top'] ?? '?') . ', rang ' . ($d['rank'] ?? '?'),
            'alliance_join', 'alliance_leave' => isset($d['tag']) ? '[' . $d['tag'] . ']' : '',
            'alliance_rename' => '[' . ($d['old_tag'] ?? '') . '] → [' . ($d['tag'] ?? '') . ']',
            'alliance_recruitment' => !empty($d['open']) ? 'ouvert' : 'fermé',
            'became_inactive' => str_contains((string) ($d['to'] ?? ''), 'I') ? 'plus de 28 jours' : '',
            default => '',
        };
    }

    public static function deliver(string $channel, array $config, array $msg): void
    {
        switch ($channel) {
            case 'discord':
                self::discordSend($config, $msg);
                break;
            case 'telegram':
                $token = Config::get('TELEGRAM_BOT_TOKEN');
                if (!$token || empty($config['chat_id'])) {
                    throw new \RuntimeException('Telegram non configuré');
                }
                $r = Http::postJson('https://api.telegram.org/bot' . $token . '/sendMessage', [
                    'chat_id' => $config['chat_id'],
                    'text' => $msg['text'] . "\n" . $msg['url'],
                    'disable_web_page_preview' => true,
                ]);
                if ($r['status'] !== 200) {
                    throw new \RuntimeException('Telegram HTTP ' . $r['status']);
                }
                break;
            case 'email':
                Mailer::send((string) ($config['email'] ?? ''), $msg['title'], $msg['text'] . "\n\n" . $msg['url'] . "\n\n— Radar Galactique. " . \Radar\Core\I18n::t('Gérez vos alertes :') . ' ' . Config::appUrl() . '/compte');
                break;
            case 'webpush':
                $status = WebPush::ping($config['subscription'] ?? []);
                if ($status === 404 || $status === 410) {
                    throw new \RuntimeException('Abonnement push expiré (HTTP ' . $status . ')');
                }
                if ($status >= 300) {
                    throw new \RuntimeException('Push HTTP ' . $status);
                }
                break;
            default:
                throw new \RuntimeException('Canal inconnu');
        }
    }

    /** Salon Discord : par le bot du site (config.channel) ou, pour les anciens canaux, par webhook. */
    public static function discordSend(array $config, array $msg): void
    {
        if (!empty($config['channel'])) {
            Discord::botPost((string) $config['channel'], $msg);
            return;
        }
        self::discordWebhook((string) ($config['webhook'] ?? ''), $msg);
    }

    /** Valeur de la colonne space.discord_webhook : « bot:<serveur>:<salon> » ou adresse de webhook. */
    public static function spaceDiscord(?string $v): ?array
    {
        $v = (string) $v;
        if (preg_match('/^bot:(\d+):(\d+)(?::(.*))?$/', $v, $m)) {
            return ['guild' => $m[1], 'channel' => $m[2], 'channel_name' => $m[3] ?? ''];
        }
        return $v !== '' ? ['webhook' => $v] : null;
    }

    public static function validDiscordWebhook(string $url): bool
    {
        return (bool) preg_match('#^https://(discord\.com|discordapp\.com|canary\.discord\.com|ptb\.discord\.com)/api/webhooks/\d+/[\w-]+$#', $url);
    }

    public static function discordWebhook(string $url, array $msg): void
    {
        if (!self::validDiscordWebhook($url)) {
            throw new \RuntimeException('Webhook Discord invalide');
        }
        $r = Http::postJson($url, [
            'username' => (string) Config::get('APP_NAME', 'Radar Galactique'),
            'allowed_mentions' => ['parse' => []],
            'embeds' => [[
                'title' => mb_substr($msg['title'], 0, 250),
                'description' => mb_substr($msg['text'], 0, 2000),
                'url' => $msg['url'],
                'color' => 0xF5B544,
            ]],
        ]);
        if ($r['status'] >= 300) {
            throw new \RuntimeException('Discord HTTP ' . $r['status']);
        }
    }
}
