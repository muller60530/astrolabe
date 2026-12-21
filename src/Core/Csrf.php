<?php
declare(strict_types=1);

namespace Radar\Core;

final class Csrf
{
    public static function token(): string
    {
        Session::start();
        if (empty($_SESSION['_csrf'])) {
            $_SESSION['_csrf'] = bin2hex(random_bytes(32));
        }
        return $_SESSION['_csrf'];
    }

    public static function check(Request $req): bool
    {
        Session::start();
        $sent = (string) ($req->post['_csrf'] ?? $req->header('X-CSRF-Token') ?? '');
        return $sent !== '' && !empty($_SESSION['_csrf']) && hash_equals($_SESSION['_csrf'], $sent);
    }
}
