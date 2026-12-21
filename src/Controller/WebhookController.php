<?php
declare(strict_types=1);

namespace Radar\Controller;

use Radar\Core\Config;
use Radar\Core\Db;
use Radar\Core\Http;
use Radar\Core\Request;
use Radar\Core\Response;
use Radar\Service\Discord;

/**
 * Points d'entrée appelés par Discord et Telegram.
 */
final class WebhookController extends Base
{
    public function discord(Request $req): Response
    {
        $sig = (string) $req->header('X-Signature-Ed25519');
        $ts = (string) $req->header('X-Signature-Timestamp');
        if (!Discord::verify($sig, $ts, $req->body)) {
            return new Response('signature invalide', 401);
        }
        $payload = json_decode($req->body, true);
        if (!is_array($payload)) {
            return new Response('', 400);
        }
        return Response::json(Discord::handle($payload));
    }

    /** Liaison Telegram : l'utilisateur ouvre t.me/<bot>?start=<code>, le bot reçoit « /start <code> ». */
    public function telegram(Request $req): Response
    {
        $secret = (string) Config::get('TELEGRAM_WEBHOOK_SECRET', '');
        if ($secret === '' || !hash_equals($secret, (string) $req->header('X-Telegram-Bot-Api-Secret-Token'))) {
            return new Response('', 401);
        }
        $u = json_decode($req->body, true);
        $text = (string) ($u['message']['text'] ?? '');
        $chat = $u['message']['chat']['id'] ?? null;
        if ($chat !== null && preg_match('/^\/start\s+([a-f0-9]{16})$/', $text, $m)) {
            $ok = Db::run(
                "UPDATE alert_channel SET verified = TRUE, config = jsonb_build_object('chat_id', CAST(? AS text))
                 WHERE type = 'telegram' AND NOT verified AND config->>'code' = ? AND created_at > now() - interval '1 day'",
                [(string) $chat, $m[1]]
            )->rowCount();
            $token = Config::get('TELEGRAM_BOT_TOKEN');
            if ($token) {
                Http::postJson('https://api.telegram.org/bot' . $token . '/sendMessage', [
                    'chat_id' => $chat,
                    'text' => $ok ? 'C\'est relié : tu recevras ici les alertes ' . Config::get('APP_NAME', 'Radar Galactique') . '.' : 'Code inconnu ou expiré. Recommence depuis ton compte.',
                ]);
            }
        }
        return Response::json(['ok' => true]);
    }
}
