<?php
declare(strict_types=1);

namespace Radar\Core;

use Radar\Repo\UserRepo;

/**
 * Session PHP native (fichiers dans var/sessions) et utilisateur connecté.
 */
final class Session
{
    private static ?array $user = null;
    private static bool $loaded = false;
    private static bool $embed = false;

    /**
     * Session « intégrée » : le site ouvert dans la fenêtre de l'extension, par-dessus le jeu (iframe sur ogame).
     * Cookie à part (rg_emb), SameSite=None et partitionné (CHIPS) pour fonctionner dans un cadre d'un autre site ;
     * il n'existe que dans ce cadre, jamais quand le site est ouvert normalement.
     */
    public static function useEmbed(): void
    {
        self::$embed = true;
    }

    public static function embedded(): bool
    {
        if (self::$embed) {
            return true;
        }
        if (!isset($_COOKIE['rg_emb'])) {
            return false;
        }
        // Jamais pour une page ouverte normalement (navigateur sans cookies partitionnés qui renverrait rg_emb partout)
        $dest = (string) ($_SERVER['HTTP_SEC_FETCH_DEST'] ?? '');
        return $dest !== 'document' && ($dest === 'iframe' || !isset($_COOKIE['rg_sid']));
    }

    private static function cookieName(): string
    {
        return self::embedded() ? 'rg_emb' : 'rg_sid';
    }

    public static function start(): void
    {
        if (session_status() === PHP_SESSION_ACTIVE || PHP_SAPI === 'cli') {
            if (PHP_SAPI === 'cli' && !isset($_SESSION)) {
                $_SESSION = [];
            }
            return;
        }
        $dir = Config::get('SESSION_DIR', dirname(__DIR__, 2) . '/var/sessions');
        if (!is_dir($dir)) {
            @mkdir($dir, 0700, true);
        }
        session_save_path($dir);
        session_name(self::cookieName());
        session_set_cookie_params([
            'lifetime' => self::embedded() ? 60 * 60 * 12 : 60 * 60 * 24 * 30,
            'path' => '/',
            'secure' => self::embedded() || str_starts_with(Config::appUrl(), 'https://'),
            'httponly' => true,
            // PHP recopie la valeur telle quelle : « None; Partitioned » ajoute l'attribut CHIPS au cookie
            'samesite' => self::embedded() ? 'None; Partitioned' : 'Lax',
        ]);
        ini_set('session.gc_maxlifetime', (string) (60 * 60 * 24 * 30));
        ini_set('session.use_strict_mode', '1');
        session_start();
    }

    public static function user(): ?array
    {
        if (!self::$loaded) {
            self::$loaded = true;
            if (isset($_COOKIE[self::cookieName()]) || session_status() === PHP_SESSION_ACTIVE) {
                self::start();
                $id = $_SESSION['uid'] ?? null;
                if ($id) {
                    self::$user = (new UserRepo())->find((int) $id);
                }
            }
        }
        return self::$user;
    }

    public static function login(array $user): void
    {
        self::start();
        session_regenerate_id(true);
        $_SESSION['uid'] = (int) $user['id'];
        self::$user = $user;
        self::$loaded = true;
    }

    public static function logout(): void
    {
        self::start();
        $_SESSION = [];
        if (PHP_SAPI !== 'cli') {
            session_destroy();
        }
        self::$user = null;
    }

    public static function flash(string $type, string $message): void
    {
        self::start();
        $_SESSION['_flash'][] = ['type' => $type, 'message' => $message];
    }

    public static function takeFlashes(): array
    {
        if (!isset($_COOKIE[self::cookieName()]) && session_status() !== PHP_SESSION_ACTIVE) {
            return [];
        }
        self::start();
        $f = $_SESSION['_flash'] ?? [];
        unset($_SESSION['_flash']);
        return $f;
    }

    /** Pour les tests et l'API. */
    public static function setUser(?array $user): void
    {
        self::$user = $user;
        self::$loaded = true;
    }
}
