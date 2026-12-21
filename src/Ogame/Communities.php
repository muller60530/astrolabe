<?php
declare(strict_types=1);

namespace Radar\Ogame;

/**
 * Communautés OGame (code du lobby Gameforge) : nom affiché et couleur de repère.
 */
final class Communities
{
    public const NAMES = [
        'ar' => 'Argentine', 'ba' => 'Balkans', 'br' => 'Brésil', 'cz' => 'Tchéquie', 'de' => 'Allemagne', 'dk' => 'Danemark',
        'en' => 'International', 'es' => 'Espagne', 'fi' => 'Finlande', 'fr' => 'France', 'gr' => 'Grèce',
        'hr' => 'Croatie', 'hu' => 'Hongrie', 'it' => 'Italie', 'jp' => 'Japon', 'mx' => 'Mexique', 'nl' => 'Pays-Bas',
        'no' => 'Norvège', 'pl' => 'Pologne', 'pt' => 'Portugal', 'ro' => 'Roumanie', 'ru' => 'Russie', 'se' => 'Suède',
        'si' => 'Slovénie', 'sk' => 'Slovaquie', 'tr' => 'Turquie', 'tw' => 'Taïwan', 'us' => 'États-Unis', 'yu' => 'Serbie',
    ];

    /** Couleurs fixes pour les pays les plus fréquents, teinte calculée pour les autres. */
    private const HUES = ['fr' => 218, 'de' => 42, 'en' => 192, 'es' => 6, 'it' => 145, 'pl' => 340, 'pt' => 160, 'br' => 120,
        'us' => 265, 'mx' => 25, 'nl' => 28, 'tr' => 0, 'cz' => 230, 'ru' => 250];

    public static function name(string $code): string
    {
        return self::NAMES[$code] ?? strtoupper($code);
    }

    public static function hue(string $code): int
    {
        return self::HUES[$code] ?? (int) (crc32($code) % 360);
    }

    public const CATEGORIES = ['balanced' => 'Équilibré', 'miner' => 'Économie', 'fleeter' => 'Combat'];
}
