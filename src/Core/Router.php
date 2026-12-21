<?php
declare(strict_types=1);

namespace Radar\Core;

/**
 * Routeur minimal : motifs du type /u/{uni}/joueur/{id:\d+}.
 */
final class Router
{
    /** @var array<int, array{0:string,1:string,2:callable|array}> */
    private array $routes = [];

    public function add(string $methods, string $pattern, callable|array $handler): void
    {
        foreach (explode('|', $methods) as $m) {
            $this->routes[] = [strtoupper($m), $this->compile($pattern), $handler];
        }
    }

    public function get(string $p, callable|array $h): void
    {
        $this->add('GET', $p, $h);
    }

    public function post(string $p, callable|array $h): void
    {
        $this->add('POST', $p, $h);
    }

    private function compile(string $pattern): string
    {
        $regex = preg_replace_callback('#\{(\w+)(?::([^}]+))?\}#', function (array $m): string {
            $re = $m[2] ?? '[^/]+';
            return '(?P<' . $m[1] . '>' . $re . ')';
        }, rtrim($pattern, '/') ?: '/');
        return '#^' . $regex . '$#u';
    }

    public function dispatch(Request $req): Response
    {
        $allowed = false;
        foreach ($this->routes as [$method, $regex, $handler]) {
            if (!preg_match($regex, $req->path, $m)) {
                continue;
            }
            $allowed = true;
            if ($method !== $req->method && !($method === 'GET' && $req->method === 'HEAD')) {
                continue;
            }
            $req->params = array_filter($m, 'is_string', ARRAY_FILTER_USE_KEY);
            if (is_array($handler)) {
                [$class, $action] = $handler;
                $handler = [new $class(), $action];
            }
            return $handler($req);
        }
        if ($allowed) {
            return new Response('Méthode non autorisée', 405);
        }
        return $req->wantsJson() ? Response::json(['error' => 'not_found'], 404) : Response::notFound();
    }
}
