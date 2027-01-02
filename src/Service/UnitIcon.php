<?php

declare(strict_types=1);

namespace Radar\Service;

/**
 * Icônes des unités (charte « Atlas spatial ») : /assets/img/units/{3d|flat}/{taille}/{id}.webp.
 * 3D pour les cartes (48 px et plus), plat pour les listes et tableaux.
 */
final class UnitIcon
{
    /** Unités disponibles : vaisseaux, défenses, missiles, classes et formes de vie. */
    public const IDS = [202, 203, 204, 205, 206, 207, 208, 209, 210, 211, 212, 213, 214, 215, 217, 218, 219,
        401, 402, 403, 404, 405, 406, 407, 408, 502, 503,
        'general', 'collecteur', 'explorateur', 'humains', 'rocktal', 'mecas', 'kaelesh'];

    public static function has(int|string $id): bool
    {
        return in_array(is_numeric($id) ? (int) $id : $id, self::IDS, true);
    }

    /** Balise <img> ; chaîne vide si l'unité n'a pas d'icône. */
    public static function img(int|string $id, int $px = 24, string $alt = '', ?string $style = null): string
    {
        if (!self::has($id)) {
            return '';
        }
        $style ??= $px >= 48 ? '3d' : 'flat';
        [$a, $b] = $style === '3d' ? [64, 128] : [32, 64];
        $one = $px * 2 <= $a ? $a : $b;
        $base = '/assets/img/units/' . $style . '/';
        $srcset = $base . $a . '/' . $id . '.webp ' . $a . 'w, ' . $base . $b . '/' . $id . '.webp ' . $b . 'w';
        return '<img class="unit-ic" src="' . $base . $one . '/' . $id . '.webp" srcset="' . $srcset . '" sizes="' . $px . 'px"'
            . ' width="' . $px . '" height="' . $px . '" alt="' . htmlspecialchars($alt, ENT_QUOTES) . '" loading="lazy" decoding="async">';
    }
}
