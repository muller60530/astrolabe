<?php
declare(strict_types=1);

namespace Radar\Core;

/**
 * Gabarits PHP : chaque gabarit reçoit ses variables et s'insère dans layout.php.
 * Toute valeur affichée passe par e() (échappement HTML).
 */
final class View
{
    public static string $dir = '';
    private static array $shared = [];

    public static function share(string $key, mixed $value): void
    {
        self::$shared[$key] = $value;
    }

    public static function shared(string $key, mixed $default = null): mixed
    {
        return self::$shared[$key] ?? $default;
    }

    public static function partial(string $name, array $vars = []): string
    {
        $file = self::$dir . '/' . $name . '.php';
        if (!is_file($file)) {
            throw new \RuntimeException('Gabarit introuvable : ' . $name);
        }
        extract(self::$shared + $vars, EXTR_SKIP);
        ob_start();
        try {
            include $file;
        } catch (\Throwable $e) {
            ob_end_clean();
            throw $e;
        }
        return (string) ob_get_clean();
    }

    public static function render(string $name, array $vars = [], string $layout = 'layout'): string
    {
        $content = self::partial($name, $vars);
        if ($layout === '') {
            return $content;
        }
        return self::partial($layout, $vars + ['content' => $content]);
    }

    public static function page(string $name, array $vars = [], int $status = 200): Response
    {
        return Response::html(self::render($name, $vars), $status);
    }
}
