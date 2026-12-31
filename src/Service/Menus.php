<?php
declare(strict_types=1);

namespace Radar\Service;

use Radar\Core\Db;

/**
 * Menus du site activables par un administrateur (réglage « menus » de app_setting).
 * Un menu désactivé disparaît de la navigation (haut de page et barre du bas sur mobile) ;
 * ses pages restent joignables par leur adresse, et toujours visibles des administrateurs dans le menu,
 * marquées « masqué », pour qu'ils puissent les vérifier.
 */
final class Menus
{
    /** clé => [libellé, actif par défaut] */
    public const ALL = [
        'classement' => ['Classements', true],
        'galaxie' => ['Galaxie', true],
        'territoires' => ['Territoires', true],
        'radar' => ['Radar', true],
        'actualites' => ['Actualités', true],
        'comparer' => ['Comparer', true],
        'univers' => ['Univers (liste et changement d\'univers)', false],
        'outils' => ['Outils', false],
        'espaces' => ['Espaces', true],
        'toolkit' => ['Extension (page de présentation et inscription)', true],
        'installer' => ['Installer l\'appli', true],
    ];

    private static ?array $state = null;

    /** Chaque outil (page /outils/…) s'active aussi à part : clés « outil.<adresse> », actives par défaut. */
    public static function toolKeys(): array
    {
        return array_map(fn ($slug) => 'outil.' . $slug, array_keys(\Radar\Controller\ToolsController::TOOLS));
    }

    /** Toutes les clés enregistrées : menus puis outils. */
    public static function keys(): array
    {
        return array_merge(array_keys(self::ALL), self::toolKeys());
    }

    public static function toolOn(string $slug): bool
    {
        return self::on('outil.' . $slug);
    }

    /** @return array<string,bool> */
    public static function state(): array
    {
        if (self::$state !== null) {
            return self::$state;
        }
        $saved = [];
        try {
            $saved = json_decode((string) Db::value("SELECT value FROM app_setting WHERE key = 'menus'"), true) ?: [];
        } catch (\Throwable $e) {
            $saved = [];
        }
        $s = [];
        foreach (self::ALL as $k => [, $def]) {
            $s[$k] = array_key_exists($k, $saved) ? (bool) $saved[$k] : $def;
        }
        foreach (self::toolKeys() as $k) {
            $s[$k] = array_key_exists($k, $saved) ? (bool) $saved[$k] : true;
        }
        return self::$state = $s;
    }

    public static function on(string $key): bool
    {
        return self::state()[$key] ?? true;
    }

    /** @param array<string,bool> $s */
    public static function save(array $s): void
    {
        $clean = [];
        foreach (self::keys() as $k) {
            $clean[$k] = !empty($s[$k]);
        }
        Db::run("INSERT INTO app_setting (key, value) VALUES ('menus', CAST(? AS jsonb)) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value", [json_encode($clean)]);
        self::$state = $clean;
    }
}
