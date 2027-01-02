<?php
declare(strict_types=1);

namespace Radar\Core;

final class Response
{
    public function __construct(
        public string $body = '',
        public int $status = 200,
        public array $headers = [],
        /** Corps envoyé au fil de l'eau (gros exports) : appelé à la place de l'écho du corps. */
        public ?\Closure $stream = null
    ) {
    }

    public static function html(string $body, int $status = 200): self
    {
        return new self($body, $status, ['Content-Type' => 'text/html; charset=utf-8']);
    }

    public static function json(mixed $data, int $status = 200, array $headers = []): self
    {
        return new self(
            json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR),
            $status,
            ['Content-Type' => 'application/json; charset=utf-8'] + $headers
        );
    }

    public static function redirect(string $to, int $status = 303): self
    {
        // Redirections internes uniquement : on refuse les URL absolues vers d'autres hôtes.
        if (!str_starts_with($to, '/') || str_starts_with($to, '//')) {
            if (!str_starts_with($to, Config::appUrl()) && !str_starts_with($to, 'https://discord.com/')) {
                $to = '/';
            }
        }
        return new self('', $status, ['Location' => $to]);
    }

    public static function notFound(string $message = 'Page introuvable'): self
    {
        return self::html(View::render('error', ['code' => 404, 'message' => $message]), 404);
    }

    public function send(): void
    {
        http_response_code($this->status);
        $defaults = [
            'X-Content-Type-Options' => 'nosniff',
            'Referrer-Policy' => 'strict-origin-when-cross-origin',
            'X-Frame-Options' => 'DENY',
            'Permissions-Policy' => 'camera=(), microphone=(), geolocation=()',
            'Content-Security-Policy' => "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; worker-src 'self'; manifest-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self' https://discord.com",
        ];
        // Fenêtre de l'extension par-dessus le jeu : seul le jeu (et le site) peut afficher ces pages dans un cadre
        if (Session::embedded()) {
            unset($defaults['X-Frame-Options']);
            $defaults['Content-Security-Policy'] = str_replace("frame-ancestors 'none'", "frame-ancestors 'self' https://*.ogame.gameforge.com", $defaults['Content-Security-Policy']);
        }
        if (str_starts_with(Config::appUrl(), 'https://')) {
            $defaults['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains';
        }
        foreach ($this->headers + $defaults as $k => $v) {
            header($k . ': ' . $v);
        }
        if ($this->stream) {
            ($this->stream)();
            return;
        }
        echo $this->body;
    }
}
