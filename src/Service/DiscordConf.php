<?php
declare(strict_types=1);

namespace Radar\Service;

use Radar\Core\Config;
use Radar\Core\Db;

/**
 * Identifiants de l'application Discord saisis par l'administrateur (Admin › Bot Discord),
 * pour ne pas avoir à modifier le fichier .env du serveur. Le .env reste prioritaire s'il est rempli.
 * Le secret OAuth et le jeton du bot sont chiffrés (clé dérivée du mot de passe de la base, absent de la base).
 */
final class DiscordConf
{
    public const KEYS = ['DISCORD_CLIENT_ID', 'DISCORD_CLIENT_SECRET', 'DISCORD_PUBLIC_KEY', 'DISCORD_BOT_TOKEN'];
    private const SECRET = ['DISCORD_CLIENT_SECRET', 'DISCORD_BOT_TOKEN'];
    private const SETTING = 'discord_conf';
    private static ?array $cache = null;

    public static function value(string $key): ?string
    {
        if (!in_array($key, self::KEYS, true)) {
            return null;
        }
        if (self::$cache === null) {
            self::$cache = [];
            try {
                $raw = json_decode((string) Db::value('SELECT value FROM app_setting WHERE key = ?', [self::SETTING]), true) ?: [];
                foreach (self::KEYS as $k) {
                    if (isset($raw[$k]) && $raw[$k] !== '') {
                        self::$cache[$k] = in_array($k, self::SECRET, true) ? self::open((string) $raw[$k]) : (string) $raw[$k];
                    }
                }
            } catch (\Throwable) {
                // base indisponible : pas de bot
            }
        }
        return self::$cache[$key] ?? null;
    }

    /** Enregistre les valeurs données ; un champ secret laissé vide garde l'ancienne valeur. */
    public static function save(array $in): void
    {
        $raw = json_decode((string) Db::value('SELECT value FROM app_setting WHERE key = ?', [self::SETTING]), true) ?: [];
        foreach (self::KEYS as $k) {
            $v = trim((string) ($in[$k] ?? ''));
            if (in_array($k, self::SECRET, true)) {
                if ($v !== '') {
                    $raw[$k] = self::seal($v);
                }
            } else {
                $raw[$k] = preg_replace('/[^0-9a-fA-F]/', '', $v);
            }
        }
        Db::run('INSERT INTO app_setting (key, value) VALUES (?, CAST(? AS jsonb)) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value',
            [self::SETTING, json_encode($raw)]);
        self::$cache = null;
    }

    /** Où chaque valeur est prise : .env, admin ou absente. @return array<string,string> */
    public static function sources(): array
    {
        $out = [];
        foreach (self::KEYS as $k) {
            $env = getenv($k);
            $out[$k] = ($env !== false && $env !== '') || Config::raw($k) !== '' ? 'env' : (self::value($k) !== null ? 'admin' : 'none');
        }
        return $out;
    }

    private static function key(): string
    {
        return sodium_crypto_generichash('radar-discord-conf|' . (string) Config::get('DB_PASSWORD', ''), '', SODIUM_CRYPTO_SECRETBOX_KEYBYTES);
    }

    private static function seal(string $v): string
    {
        $n = random_bytes(SODIUM_CRYPTO_SECRETBOX_NONCEBYTES);
        return base64_encode($n . sodium_crypto_secretbox($v, $n, self::key()));
    }

    private static function open(string $b): ?string
    {
        $d = base64_decode($b, true);
        if ($d === false || strlen($d) <= SODIUM_CRYPTO_SECRETBOX_NONCEBYTES) {
            return null;
        }
        $v = sodium_crypto_secretbox_open(substr($d, SODIUM_CRYPTO_SECRETBOX_NONCEBYTES), substr($d, 0, SODIUM_CRYPTO_SECRETBOX_NONCEBYTES), self::key());
        return $v === false ? null : $v;
    }
}
