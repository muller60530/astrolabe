<?php
declare(strict_types=1);

namespace Radar\Service;

/**
 * Le plan du site, commun au menu, aux pages d'accueil des espaces et à l'extension (même libellés, mêmes icônes,
 * même ordre) : Univers, Outils (par thème), Mon espace, Réglages.
 * Chaque entrée : [clé, libellé, description, icône, adresse]. L'adresse peut contenir {u} (adresse de l'univers courant).
 */
final class Catalog
{
    public const SPACES = [
        'univers' => ['Univers', 'Classements, galaxie, cibles et actualités de ton univers', 'planet'],
        'outils' => ['Outils', 'Simulateurs et calculateurs, rangés par thème', 'tools'],
        'espace' => ['Mon espace', 'Ton suivi, tes simulations, ton alliance', 'user'],
        'reglages' => ['Réglages', 'Compte, alertes, extension et préférences', 'gear'],
    ];

    /** Pages d'un univers (menu « Univers ») : clé de menu (Admin › Menus), libellé, description, icône, chemin. */
    public const UNIVERS = [
        ['classement', 'Classements', 'Points, progression, top et flop', 'chart', '{u}/classement'],
        ['galaxie', 'Galaxie', 'Systèmes, lunes, champs de débris', 'planet', '{u}/galaxie'],
        ['radar', 'Radar de cibles', 'Joueurs inactifs et rentables autour de toi', 'radar', '{u}/radar'],
        ['territoires', 'Territoires', 'Carte des alliances par galaxie', 'map', '{u}/territoires'],
        ['actualites', 'Actualités', 'Mouvements, combats et changements du jour', 'clock', '{u}#mouvements'],
        ['comparer', 'Comparer', 'Deux joueurs ou alliances côte à côte', 'compare', '{u}/comparer'],
    ];

    /** Outils par thème : adresse /outils/<clé>. */
    public const TOOLS = [
        'Combat' => ['simulateur', 'convertisseur', 'butin', 'repartition', 'lune'],
        'Orion' => ['anomalie'],
        'Économie' => ['amortissement', 'planificateur', 'ferrailleur'],
        'Flotte et colonies' => ['temps-de-vol', 'expedition', 'position'],
    ];
    public const TOOL_ICONS = ['simulateur' => 'swords', 'convertisseur' => 'doc', 'butin' => 'cargo', 'repartition' => 'split', 'lune' => 'moon', 'anomalie' => 'orbit',
        'amortissement' => 'chart', 'planificateur' => 'list', 'ferrailleur' => 'recycle', 'temps-de-vol' => 'clock', 'expedition' => 'rocket', 'position' => 'planet'];

    /** Mon espace (compte connecté). */
    public const ESPACE = [
        ['suivi', 'Suivi du compte', 'Raids, expéditions, Orion : gains, pertes, jour par jour', 'chart', '/compte/suivi'],
        ['simulations', 'Mes simulations', 'Les simulations de combat enregistrées et partagées', 'swords', '/compte/simulations'],
        ['espaces', 'Espaces d\'alliance', 'Cibles partagées, anomalies et rapports de l\'alliance', 'users', '/espaces'],
        ['sauvegarde', 'Sauvegarde', 'Télécharger ou reprendre ton suivi (Radar ou OGame Nexus)', 'save', '/compte/suivi#sauvegarde'],
        ['extension', 'Extension', 'Installer ou mettre à jour Radar Galactique Companion', 'puzzle', '/extension'],
    ];

    /** Réglages : sections de la page Mon compte. */
    public const REGLAGES = [
        ['profil', 'Profil', 'Pseudo, langue, dernières alertes', 'user', '/compte#profil'],
        ['alertes', 'Alertes', 'Discord, Telegram, e-mail, navigateur', 'bell', '/compte#alertes'],
        ['surveillance', 'Surveillance', 'Joueurs et alliances suivis', 'eye', '/compte#surveillance'],
        ['extension', 'Extension et jetons', 'Relier l\'extension à ton compte', 'key', '/compte#extension'],
    ];

    /** Icônes (tracés SVG 24 × 24, trait) partagées par le menu, les tuiles et l'extension. */
    public const ICONS = [
        'planet' => '<circle cx="12" cy="12" r="6"/><path d="M3 15c3 2 15-4 18-8"/>',
        'tools' => '<path d="M14 6a4 4 0 0 0 5 5l-9 9-4-4 9-9z"/>',
        'user' => '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 5-6 8-6s6.5 2 8 6"/>',
        'gear' => '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
        'chart' => '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
        'radar' => '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 12 19 5"/>',
        'map' => '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
        'clock' => '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
        'compare' => '<path d="M4 18l5-6 4 3 7-9"/>',
        'swords' => '<path d="M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2"/><path d="M9.5 6.5 14 2h3v3l-4.5 4.5"/>',
        'doc' => '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h6"/>',
        'cargo' => '<rect x="3" y="7" width="18" height="12" rx="2"/><path d="M8 7V5h8v2M3 12h18"/>',
        'split' => '<path d="M12 3v7M12 10 5 17M12 10l7 7M5 17v4M19 17v4"/>',
        'moon' => '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
        'orbit' => '<circle cx="12" cy="12" r="2.5"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(-25 12 12)"/>',
        'list' => '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
        'recycle' => '<path d="M7 19H4l3-5M17 19h3l-3-5M9 5l3-3 3 3M8 13l-2-3.5L9 5M16 13l2-3.5L15 5M8 19h8"/>',
        'rocket' => '<path d="M5 15c-1.5 1.5-2 5-2 5s3.5-.5 5-2M14 4c3-1 6-1 6-1s0 3-1 6l-7 7-5-5z"/><circle cx="15" cy="9" r="1.5"/>',
        'users' => '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>',
        'save' => '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>',
        'puzzle' => '<path d="M10 4a2 2 0 1 1 4 0v2h4v4h-2a2 2 0 1 0 0 4h2v4h-4v-2a2 2 0 1 0-4 0v2H6v-4H4a2 2 0 1 1 0-4h2V6h4z"/>',
        'bell' => '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10 21h4"/>',
        'eye' => '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
        'key' => '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3M14 9l2 2"/>',
    ];

    public static function svg(string $icon, int $size = 20): string
    {
        $p = self::ICONS[$icon] ?? self::ICONS['tools'];
        return '<svg width="' . $size . '" height="' . $size . '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' . $p . '</svg>';
    }

    /** Outils actifs, par thème : [thème => [[clé, libellé, description, icône, adresse], …]]. */
    public static function tools(?int $uniId = null, bool $admin = false): array
    {
        $all = \Radar\Controller\ToolsController::TOOLS;
        $out = [];
        $seen = [];
        foreach (self::TOOLS as $theme => $keys) {
            foreach ($keys as $k) {
                if (!isset($all[$k]) || (!$admin && !Menus::toolOn($k))) {
                    continue;
                }
                $out[$theme][] = [$k, $all[$k][0], $all[$k][1], self::TOOL_ICONS[$k] ?? 'tools', '/outils/' . $k . ($uniId ? '?u=' . $uniId : '')];
                $seen[$k] = true;
            }
        }
        // Outil ajouté plus tard sans thème : rangé à part, pour ne jamais disparaître du menu
        foreach ($all as $k => $t) {
            if (!isset($seen[$k]) && ($admin || Menus::toolOn($k))) {
                $out['Autres'][] = [$k, $t[0], $t[1], 'tools', '/outils/' . $k . ($uniId ? '?u=' . $uniId : '')];
            }
        }
        return $out;
    }
}
