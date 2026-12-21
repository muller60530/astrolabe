<?php
declare(strict_types=1);

namespace Radar\Service;

use Radar\Core\Config;
use Radar\Core\Http;

/**
 * Push web sans contenu chiffré : le serveur envoie un signal (VAPID), puis le service worker
 * va chercher les notifications récentes sur /api/v1/me/notifications avec le cookie de session.
 * Cela évite de chiffrer le contenu (RFC 8291) et ne fait transiter aucune donnée par le service de push.
 */
final class WebPush
{
    public static function b64u(string $s): string
    {
        return rtrim(strtr(base64_encode($s), '+/', '-_'), '=');
    }

    public static function generateKeys(): array
    {
        $key = openssl_pkey_new(['curve_name' => 'prime256v1', 'private_key_type' => OPENSSL_KEYTYPE_EC]);
        openssl_pkey_export($key, $pem);
        $d = openssl_pkey_get_details($key);
        $pub = "\x04" . str_pad($d['ec']['x'], 32, "\0", STR_PAD_LEFT) . str_pad($d['ec']['y'], 32, "\0", STR_PAD_LEFT);
        return ['public' => self::b64u($pub), 'private' => base64_encode($pem)];
    }

    public static function enabled(): bool
    {
        return (bool) Config::get('VAPID_PUBLIC_KEY') && (bool) Config::get('VAPID_PRIVATE_KEY_PEM_B64');
    }

    /** Convertit une signature ECDSA DER en r||s (64 octets) attendue par JWT ES256. */
    private static function derToRaw(string $der): string
    {
        $pos = 2;
        if ((ord($der[1]) & 0x80) !== 0) {
            $pos += ord($der[1]) & 0x7f;
        }
        $parts = [];
        for ($i = 0; $i < 2; $i++) {
            $pos++;                         // 0x02
            $len = ord($der[$pos++]);
            $int = substr($der, $pos, $len);
            $pos += $len;
            $parts[] = str_pad(ltrim($int, "\0"), 32, "\0", STR_PAD_LEFT);
        }
        return $parts[0] . $parts[1];
    }

    public static function jwt(string $endpoint): string
    {
        $origin = parse_url($endpoint, PHP_URL_SCHEME) . '://' . parse_url($endpoint, PHP_URL_HOST);
        $header = self::b64u(json_encode(['typ' => 'JWT', 'alg' => 'ES256']));
        $claims = self::b64u(json_encode([
            'aud' => $origin,
            'exp' => time() + 12 * 3600,
            'sub' => 'mailto:' . Config::get('MAIL_FROM', 'admin@localhost'),
        ]));
        $key = openssl_pkey_get_private(base64_decode((string) Config::get('VAPID_PRIVATE_KEY_PEM_B64')));
        if ($key === false) {
            throw new \RuntimeException('Clé VAPID invalide');
        }
        openssl_sign($header . '.' . $claims, $sig, $key, OPENSSL_ALGO_SHA256);
        return $header . '.' . $claims . '.' . self::b64u(self::derToRaw($sig));
    }

    /** @return int statut HTTP du service de push (201 = accepté, 404/410 = abonnement expiré) */
    public static function ping(array $subscription): int
    {
        $endpoint = (string) ($subscription['endpoint'] ?? '');
        if (!preg_match('#^https://[a-z0-9.-]+/#i', $endpoint)) {
            throw new \InvalidArgumentException('Abonnement push invalide');
        }
        $r = Http::request('POST', $endpoint, [
            'Authorization' => 'vapid t=' . self::jwt($endpoint) . ', k=' . Config::get('VAPID_PUBLIC_KEY'),
            'TTL' => '86400',
            'Urgency' => 'normal',
            'Content-Length' => '0',
        ], '', 15);
        return $r['status'];
    }
}
