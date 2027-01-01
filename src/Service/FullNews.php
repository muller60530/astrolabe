<?php

declare(strict_types=1);

namespace Radar\Service;

/**
 * Nouveautés de la version complète de l'extension, pour l'e-mail d'annonce (Admin › Version complète).
 * Une rubrique = [icône, titre, [lignes]]. À compléter à chaque série de nouveautés.
 */
final class FullNews
{
    public const SECTIONS = [
        ['🔔', 'Alertes qui ne dorment plus', [
            'Alerte d\'attaque répétée toutes les minutes (son et notification) tant que tu n\'as pas cliqué « Vu » : plus d\'attaque ratée parce que tu étais occupé ailleurs.',
            'Surveillance des missions Orion réveillée chaque minute par l\'extension, même onglet caché ou Chrome en arrière-plan. L\'onglet du jeu n\'est plus mis en veille par Chrome.',
            'Anomalies : seules tes missions en cours sont surveillées (la page Orion fait foi). Alerte dès qu\'une planète apparaît devant une anomalie libre.',
            'Nouveau : champs de débris surveillés. Clique sur ◎ dans la case des débris en galaxie, et Radar t\'alerte quand le champ disparaît, baisse (recyclage), apparaît ou grossit (combat). Journal horodaté.',
        ]],
        ['⚔', 'Flotte ennemie : son retour à la seconde', [
            'Bouton ⏱ sur chaque flotte ennemie de la liste des événements et de la phalange.',
            'Il ouvre le calculateur de temps de vol du site prérempli : sa vitesse retrouvée, l\'heure de son départ et l\'heure de son retour chez lui, avec compte à rebours.',
            'Vaisseaux repris quand le jeu les montre, sinon vitesse de la flotte : les heures restent exactes.',
        ]],
        ['📡', 'Phalange', [
            'Journal des changements à chaque scan, sans AntiGame : nouvelles flottes, vaisseaux ajoutés ou retirés, rappels, flottes qui rejoignent une attaque groupée.',
            'Boutons Journal, Exporter, Vider dans la fenêtre de phalange, touche R pour rafraîchir, petit son quand quelque chose bouge.',
            'Rafraîchissement automatique facultatif (de 1 s à 1 min, coupé par défaut).',
        ]],
        ['🪐', 'Joueurs et galaxie relus en arrière-plan', [
            'En ouvrant le bloc des planètes d\'un joueur ou sa fiche, chaque système est relu tout seul : activité de chaque planète et de sa lune (* ou minutes), lunes apparues ou détruites, planètes parties.',
            'Ces relevés mettent à jour la carte en ligne, et le bot Discord publie les planètes et lunes nouvelles ou disparues.',
        ]],
        ['✨', 'Confort', [
            'Nouvelle fenêtre de réglages : rubriques à gauche, recherche, plus de saut quand les comptes à rebours tournent.',
            'Tableau d\'espionnage redessiné : âge exact en direct, bouton espionner, couleurs bandit / honorable, totaux.',
            'Tes statistiques en ligne dans le jeu (bouton 📊 Stats, Alt + S ou clic sur ton pseudo).',
            'Nombres avec des points (18.452.310) partout, mises à jour vérifiées toutes les heures.',
        ]],
        ['🧭', 'Sur radargalactique.com', [
            'Temps de vol refait : profils Moi / Ennemi, lecture d\'un rapport d\'espionnage, onglets Flotte ennemie, Arriver à une heure, Fleetsave (cibles et vitesses qui reviennent à l\'heure voulue) et Rappel.',
            'Simulateur et outils réparés, valeurs MSU ou brutes au choix dans le suivi, lunes relevées par l\'extension affichées sur les fiches.',
            'Rentabilité juste : les rapports partagés par ton alliance ou tes amis ne sont plus comptés dans ton suivi.',
        ]],
    ];

    /** @return array{html: string, text: string, subject: string} */
    public static function mail(string $name, string $version, string $intro, string $base): array
    {
        $esc = fn ($s) => htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8');
        $link = $base . '/extension#complete';
        $secs = '';
        foreach (self::SECTIONS as [$icon, $title, $lines]) {
            $li = '';
            foreach ($lines as $l) {
                $li .= '<tr><td style="padding:0 0 8px 0;vertical-align:top;width:16px;color:#ff9600;font-size:14px;line-height:20px">•</td>'
                    . '<td style="padding:0 0 8px 0;color:#c9d4e2;font-size:14px;line-height:20px">' . $esc($l) . '</td></tr>';
            }
            $secs .= '<tr><td style="padding:0 0 18px 0">'
                . '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#111a27;border:1px solid #1f2d40;border-radius:12px">'
                . '<tr><td style="padding:16px 18px 6px 18px;font-size:16px;font-weight:700;color:#ffffff"><span style="font-size:18px">' . $icon . '</span>&nbsp; ' . $esc($title) . '</td></tr>'
                . '<tr><td style="padding:4px 18px 10px 18px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0">' . $li . '</table></td></tr>'
                . '</table></td></tr>';
        }
        $introHtml = $intro !== '' ? '<p style="margin:0 0 18px 0;color:#c9d4e2;font-size:15px;line-height:22px">' . nl2br($esc($intro)) . '</p>' : '';
        $html = '<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark light"><title>Radar Galactique ' . $esc($version) . '</title></head>'
            . '<body style="margin:0;padding:0;background:#070b12;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">'
            . '<div style="display:none;max-height:0;overflow:hidden;opacity:0">Version complète ' . $esc($version) . ' : alertes en arrière-plan, flotte ennemie, phalange, champs de débris surveillés…</div>'
            . '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#070b12"><tr><td align="center" style="padding:28px 12px">'
            . '<table role="presentation" width="600" cellspacing="0" cellpadding="0" style="width:100%;max-width:600px">'
            // En-tête
            . '<tr><td style="padding:0 0 18px 0"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:linear-gradient(135deg,#1a1205,#0d1522 55%,#0a1220);border:1px solid #2a3a52;border-radius:16px">'
            . '<tr><td style="padding:26px 26px 8px 26px;font-size:13px;letter-spacing:.12em;text-transform:uppercase;color:#ff9600;font-weight:700">Radar Galactique · version complète</td></tr>'
            . '<tr><td style="padding:0 26px 6px 26px;font-size:28px;line-height:34px;font-weight:800;color:#ffffff">La ' . $esc($version) . ' est disponible</td></tr>'
            . '<tr><td style="padding:0 26px 24px 26px;font-size:15px;line-height:22px;color:#9fb0c4">Bonjour ' . $esc($name) . ', voici tout ce qui a changé dans ta version de l\'extension.</td></tr>'
            . '<tr><td style="padding:0 26px 26px 26px"><a href="' . $esc($link) . '" style="display:inline-block;background:#ff9600;color:#1b1200;text-decoration:none;font-weight:800;font-size:15px;padding:12px 22px;border-radius:10px">Télécharger la ' . $esc($version) . ' →</a></td></tr>'
            . '</table></td></tr>'
            . '<tr><td>' . $introHtml . '</td></tr>'
            . $secs
            // Installation
            . '<tr><td style="padding:0 0 18px 0"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0d1522;border:1px dashed #2f4361;border-radius:12px">'
            . '<tr><td style="padding:16px 18px 4px 18px;font-size:15px;font-weight:700;color:#ffffff">Mettre à jour en 1 minute</td></tr>'
            . '<tr><td style="padding:4px 18px 16px 18px;color:#c9d4e2;font-size:14px;line-height:22px">'
            . '1. Télécharge le fichier de ton navigateur sur <a href="' . $esc($link) . '" style="color:#ffb547">ta page Extension</a>.<br>'
            . '2. Décompresse-le <b>dans le même dossier</b> que la version installée (remplace les fichiers).<br>'
            . '3. Dans le panneau Radar (Alt + R) › Mise à jour : <b>Appliquer la mise à jour</b>. Firefox : about:debugging › Recharger.<br>'
            . '4. Recharge l\'onglet du jeu (F5). Tes réglages et ton jeton sont gardés.</td></tr>'
            . '</table></td></tr>'
            // Pied
            . '<tr><td style="padding:6px 4px 0 4px;color:#5f7189;font-size:12px;line-height:18px;text-align:center">'
            . 'Tu reçois cet e-mail parce que ton compte Radar Galactique a accès à la version complète. Elle t\'est réservée : merci de ne pas la partager.<br>'
            . '<a href="' . $esc($base) . '" style="color:#7f93a8">radargalactique.com</a></td></tr>'
            . '</table></td></tr></table></body></html>';
        $text = "Radar Galactique · version complète $version disponible\n\nBonjour $name,\n\n" . ($intro !== '' ? $intro . "\n\n" : '');
        foreach (self::SECTIONS as [, $title, $lines]) {
            $text .= strtoupper($title) . "\n";
            foreach ($lines as $l) {
                $text .= " - $l\n";
            }
            $text .= "\n";
        }
        $text .= "Mettre à jour : télécharge le fichier sur $link, décompresse-le dans le même dossier que la version installée, puis « Appliquer la mise à jour » dans le panneau Radar (Alt + R) et F5.\n\nRadar Galactique";
        return ['html' => $html, 'text' => $text, 'subject' => 'Radar Galactique : la version complète ' . $version . ' est disponible'];
    }
}
