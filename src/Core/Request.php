<?php
declare(strict_types=1);

namespace Radar\Core;

final class Request
{
    public array $params = [];
    private ?array $json = null;

    public function __construct(
        public readonly string $method,
        public readonly string $path,
        public readonly array $query,
        public readonly array $post,
        public readonly array $server,
        public readonly array $cookies,
        public readonly string $body = ''
    ) {
    }

    public static function fromGlobals(): self
    {
        $uri = $_SERVER['REQUEST_URI'] ?? '/';
        $path = parse_url($uri, PHP_URL_PATH) ?: '/';
        $path = '/' . trim(rawurldecode($path), '/');
        return new self(
            strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET'),
            $path,
            $_GET,
            $_POST,
            $_SERVER,
            $_COOKIE,
            (string) file_get_contents('php://input')
        );
    }

    public function get(string $key, mixed $default = null): mixed
    {
        return $this->query[$key] ?? $default;
    }

    public function input(string $key, mixed $default = null): mixed
    {
        if (array_key_exists($key, $this->post)) {
            return $this->post[$key];
        }
        $json = $this->json();
        return $json[$key] ?? $default;
    }

    public function str(string $key, string $default = '', int $max = 500): string
    {
        $v = $this->input($key, $this->get($key, $default));
        if (!is_scalar($v)) {
            return $default;
        }
        return mb_substr(trim((string) $v), 0, $max);
    }

    public function int(string $key, int $default = 0): int
    {
        $v = $this->input($key, $this->get($key));
        return is_numeric($v) ? (int) $v : $default;
    }

    public function json(): array
    {
        if ($this->json === null) {
            $ct = $this->server['CONTENT_TYPE'] ?? '';
            $decoded = str_contains($ct, 'json') && $this->body !== '' ? json_decode($this->body, true) : null;
            $this->json = is_array($decoded) ? $decoded : [];
        }
        return $this->json;
    }

    public function header(string $name): ?string
    {
        $key = 'HTTP_' . strtoupper(str_replace('-', '_', $name));
        if ($name === 'Content-Type') {
            return $this->server['CONTENT_TYPE'] ?? null;
        }
        return $this->server[$key] ?? null;
    }

    public function ip(): string
    {
        // Le proxy inverse (Caddy/Nginx) est la seule source de confiance pour X-Forwarded-For.
        if (Config::bool('TRUST_PROXY') && !empty($this->server['HTTP_X_FORWARDED_FOR'])) {
            $parts = explode(',', $this->server['HTTP_X_FORWARDED_FOR']);
            return trim(end($parts));
        }
        return $this->server['REMOTE_ADDR'] ?? '0.0.0.0';
    }

    public function isHtmx(): bool
    {
        return ($this->server['HTTP_HX_REQUEST'] ?? '') === 'true';
    }

    public function wantsJson(): bool
    {
        return str_starts_with($this->path, '/api/') || str_contains($this->server['HTTP_ACCEPT'] ?? '', 'application/json');
    }
}
