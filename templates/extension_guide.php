<?php
/**
 * Guide en ligne de l'extension (version publique) : chaque fonction, captures à l'appui.
 * Les captures viennent de l'extension réelle chargée sur des pages du jeu.
 */
$g = fn (string $n) => asset('img/guide/' . $n . '.webp');
$t = fn (string $n) => asset('img/toolkit/' . $n . '.webp');
/** Chaque rubrique : [id, onglet, icône, titre, accroche, étapes[], images[[src, légende, large?]]] */
$sections = [
    ['demarrer', 'Démarrer', 'rocket', 'Prise en main en deux minutes',
        'Une fois l\'extension installée, recharge une page du jeu : un guide s\'ouvre et te présente l\'essentiel. Tu pourras le rouvrir à tout moment.',
        [
            ['Le bouton « Radar »', 'En bas à droite de chaque page du jeu. Il ouvre le panneau de réglages ; le raccourci <kbd>Alt</kbd> + <kbd>R</kbd> fait la même chose.'],
            ['Le guide de bienvenue', 'Trois étapes : ce que fait l\'extension, l\'apparence et les fonctions essentielles, puis la liaison au site (facultative). Bouton « Guide » du panneau pour le revoir.'],
            ['Les encadrés « Radar »', 'Ils s\'ajoutent dans les pages du jeu (messages, galaxie, vue d\'ensemble, Orion). Un clic sur leur titre les ouvre ou les ferme ; ils se souviennent de ton choix.'],
            ['Tout se règle', 'Dans le panneau, chaque fonction a son interrupteur, rangé par thème. Garde seulement ce qui te sert.'],
        ],
        [[$g('bienvenue'), 'Le guide de bienvenue, au premier lancement', false], [$g('essentiels'), 'Étape 2 : apparence et fonctions essentielles', false], [$g('reglages'), 'Le panneau de réglages (Alt + R)', false], [$g('bouton'), 'Le bouton Radar, en bas à droite du jeu', false]]],
    ['espionnage', 'Espionnage', 'eye', 'Tes rapports deviennent une liste de cibles',
        'Ouvre la messagerie, onglet Espionnage : chaque rapport gagne une ligne compacte avec le butin, les transporteurs nécessaires, la flotte et la défense.',
        [
            ['La barre de tri et de filtres', 'En haut de la liste : nombre de cibles, butin total, cibles « à nu ». Trie par butin, garde les ressources seules, masque les cibles déjà attaquées.'],
            ['Une ligne par rapport', 'Colonnes titrées : la cible avec son état écrit en clair (À nu, Défendue, Flotte, Non vue), le butin et les grands transporteurs (GT) nécessaires, la flotte et la défense, l\'activité du joueur et l\'âge du rapport. Clic sur un titre de colonne pour trier.'],
            ['Attaquer en un clic', 'Le bouton « Attaquer » ouvre la page d\'envoi préremplie (cible, mission, transporteurs) : c\'est toi qui cliques sur « Envoyer ». Le bouton « Enchaîner N raids » ouvre les cibles affichées l\'une après l\'autre, avec un panneau Suivant / Passer sur la page d\'envoi. Le lien « 2e » sous le butin prépare la deuxième vague sur ce qu\'il restera après le premier raid. + ajoute la cible à ta liste ; ⋯ affiche les boutons du jeu (simulateur, partage, favori).'],
            ['Au clavier', 'Survole un rapport : <kbd>A</kbd> prépare l\'attaque, <kbd>S</kbd> ouvre le simulateur prérempli avec ton compte.'],
        ],
        [[$g('espionnage'), 'Rapports d\'espionnage enrichis et barre de filtres', true], [$t('espionnage'), 'Le tableau des cibles, trié par contenu et par ancienneté', true]]],
    ['galaxie', 'Galaxie et anomalies', 'planet', 'La galaxie, lisible et répertoriée',
        'Sous chaque système, l\'encadré « Radar · Galaxie » regroupe trois onglets : les anomalies Orion vues, les changements depuis la carte publique et le balayage guidé.',
        [
            ['Anomalies', 'Chaque système que tu affiches est relu : position, PvE ou PvP, niveau, difficulté et heure de disparition. Filtre par type, niveau et galaxie ; trie par distance, niveau ou disparition.'],
            ['Balayage guidé', 'Choisis une galaxie et une plage de systèmes, puis passe au suivant avec la touche <kbd>N</kbd>. Les systèmes vus dans l\'heure sont sautés. C\'est toi qui charges chaque page : rien n\'est parcouru tout seul.'],
            ['Changements', 'Planètes parties, nouvelles ou passées à un autre joueur depuis la dernière carte publique du jeu.'],
            ['Phalange', 'En tête de l\'encadré : si le système est sous la phalange d\'une de tes lunes, ou la plus proche et sa distance (portée = niveau² − 1). Ouvre une fois la page Installations de tes lunes.'],
            ['Phalanges ennemies', 'Chaque lune espionnée avec une phalange est retenue : alerte rouge quand le système est à sa portée, et dans la synthèse (Alt + C) la liste de tes planètes observables.'],
            ['Ne pas sonder', 'Bouton « 🚫 Ne pas sonder » dans la fiche d\'un joueur : il est signalé dans la galaxie et les rapports, et la sonde demande confirmation. Liste partageable avec ton alliance.'],
            ['Avec ton alliance', 'En option, les anomalies que tu vois et la liste « Ne pas sonder » sont partagées avec ton espace d\'alliance, et tu vois les leurs.'],
            ['Dans le tableau du jeu', 'Débris en chiffres, rang des joueurs et des alliances, joueurs marqués en couleur, système précédent / suivant au clavier.'],
        ],
        [[$g('anomalies'), 'Répertoire des anomalies Orion', true], [$g('balayage'), 'Balayage guidé : une page par appui sur N', true], [$t('galaxie'), 'Débris, rangs et marques de couleur dans la galaxie', true]]],
    ['orion', 'Orion', 'star', 'Choisir les anomalies qui rapportent',
        'Dans le centre de contrôle Orion, chaque résultat du scanner affiche sa rentabilité en MSU par lithium, et chaque mission ce qu\'elle t\'a vraiment rapporté.',
        [
            ['Scanner', 'Au-dessus de chaque résultat : MSU par lithium, MSU totaux pour le lithium dépensé, et durée en production de lithium (ouvre une fois l\'onglet « Production de lithium »).'],
            ['Tri', 'Ordre du jeu, MSU / lithium ou MSU total, et « Livraisons d\'abord ». Les réglages fixent la cible de ratio et le nombre de résultats mis en avant.'],
            ['Livraisons', 'Le nombre de grands ou petits transporteurs pour ramener la récompense, avec le bonus de fret de ton hyperespace.'],
            ['Missions', 'Le gain réel en MSU, vaisseaux compris à leur coût de construction, comparé au coût de récupération affiché par le jeu.'],
        ],
        [[$g('orion-scanner'), 'Scanner : rentabilité et tri', true], [$g('orion-mission'), 'Mission : gain réel en MSU par lithium', true]]],
    ['flotte', 'Flotte', 'rocket', 'Tout régler dès la première étape',
        'Le panneau d\'envoi rassemble destination, mission, vitesse, chargement et consommation. Les raccourcis préparent, tu valides.',
        [
            ['Modèles d\'expédition', 'Enregistre tes flottes d\'expédition et rappelle-les en un clic, cible [g:s:16] et mission Expédition comprises.'],
            ['Collecte guidée', 'Transporteurs, cible, mission Transport, tout le chargement sauf ta réserve, puis planète suivante.'],
            ['Réserve par planète', 'Ressources et vaisseaux à garder sur place, respectés par le bouton « Tous » du jeu et par le panneau.'],
            ['Fleetsave', 'Sous les vitesses : arrivée et retour à la vitesse choisie, et au survol de chaque vitesse. Indique « Revenir vers 07:30 » : Radar propose la vitesse qui ramène ta flotte juste après, un clic la règle.'],
            ['Clavier', 'Touches <kbd>1</kbd> à <kbd>0</kbd> pour les missions ; flèches dans les champs (<kbd>Maj</kbd> ×10, <kbd>Ctrl</kbd> ×100).'],
        ],
        [[$t('flotte'), 'Le panneau d\'envoi de flotte', true]]],
    ['empire', 'Empire et InfoCompte', 'grid', 'Ton compte, point par point',
        'Ouvre une fois la page Empire du jeu : l\'extension lit toutes tes planètes d\'un coup.',
        [
            ['Empire', 'Ressources à quai, production par jour, temps avant entrepôt plein, prochaines mines les plus rentables.'],
            ['InfoCompte', 'Tes points répartis par catégorie, par planète et par lune, formes de vie et Orion compris, avec leur progression.'],
            ['Plan de développement', 'Mines, plasma et colonies classés par amortissement, avec ce qu\'il manque pour chacun.'],
            ['Synthèse', '<kbd>Alt</kbd> + <kbd>C</kbd> ouvre la synthèse du compte : points, production, technologies clés, flotte.'],
        ],
        [[$t('infocompte'), 'InfoCompte : répartition et progression des points', true], [$t('constructions'), 'Liste de constructions prévues', true]]],
    ['suivi', 'Suivi en ligne', 'chart', 'Gains et pertes, jour par jour',
        'Facultatif : relie l\'extension à ton compte radargalactique.com pour suivre tes combats, recyclages, expéditions et récompenses Orion.',
        [
            ['1. Crée un jeton', 'Sur le site, Mon compte › Extension : crée un jeton personnel et copie-le.'],
            ['2. Colle-le dans l\'extension', 'Panneau Radar › « Radar Galactique en ligne » : colle le jeton, « Enregistrer et tester », puis coche l\'autorisation d\'envoi.'],
            ['3. Choisis ce qui part', 'Envoi automatique du journal, position de tes planètes, systèmes parcourus, InfoCompte : chaque envoi a sa case, toutes décochées au départ.'],
            ['4. Consulte et partage', 'Mon compte › Suivi : bilan, graphiques par jour, expéditions en détail. Un lien de partage en lecture seule, retiré quand tu veux.'],
        ],
        [[$t('suivi'), 'Le suivi du compte sur le site', true], [$t('expeditions'), 'Expéditions en détail', true]]],
];
$keys = [
    ['Alt + R', 'Ouvrir ou fermer le panneau Radar'], ['Alt + C', 'Synthèse du compte'], ['Échap', 'Fermer le panneau'],
    ['A / S', 'Sur un rapport d\'espionnage : attaquer / simuler'], ['N', 'Balayage guidé : système suivant'],
    ['A / D', 'Galaxie : système précédent / suivant'], ['Espace', 'Galaxie : continuer dans le même sens'],
    ['1 … 0', 'Envoi de flotte : choisir la mission'], ['↑ ↓', 'Dans un champ de vaisseaux : ±1 (Maj ±10, Ctrl ±100)'],
];
?>
<link rel="stylesheet" href="<?= asset('css/toolkit.css') ?>">

<section class="gd-hero">
  <span class="tk-eyebrow">Guide en ligne · Radar Galactique Companion</span>
  <h1>Bien utiliser <span class="tk-grad">l'extension</span></h1>
  <p class="tk-lead">Chaque fonction expliquée pas à pas, avec des captures de l'extension dans le jeu. L'extension prépare, tu valides : aucune action n'est faite à ta place.</p>
  <p class="tk-cta-row"><a class="btn primary tk-cta" href="#demarrer">Commencer</a> <a class="btn tk-cta" href="/extension">Télécharger</a></p>
</section>

<div data-tabs aria-label="Rubriques du guide">
<?php foreach ($sections as $si => [$id, $tab, $ico, $title, $lead, $steps, $imgs]): ?>
  <section class="gd-sec" id="<?= e($id) ?>" data-tab="<?= e($tab) ?>" data-tab-icon="<?= e($ico) ?>">
    <header class="gd-head">
      <h2><?= e($title) ?></h2>
      <p><?= e($lead) ?></p>
    </header>
    <div class="gd-body">
      <ol class="gd-steps">
        <?php foreach ($steps as $n => [$st, $sd]): ?>
          <li><span class="gd-n"><?= $n + 1 ?></span><div><strong><?= e($st) ?></strong><p><?= $sd ?></p></div></li>
        <?php endforeach; ?>
      </ol>
      <div class="gd-shots">
        <?php foreach ($imgs as $k => [$src, $cap, $wide]): ?>
          <figure class="gd-shot<?= $wide ? ' wide' : '' ?>">
            <img <?= $si ? 'data-src' : 'src' ?>="<?= $src ?>" alt="<?= e($cap) ?>" loading="lazy">
            <figcaption><?= e($cap) ?></figcaption>
          </figure>
        <?php endforeach; ?>
      </div>
    </div>
  </section>
<?php endforeach; ?>
  <section class="gd-sec" id="raccourcis" data-tab="Raccourcis" data-tab-icon="key">
    <header class="gd-head"><h2>Raccourcis clavier</h2><p>Ils ne se déclenchent jamais pendant que tu tapes dans un champ, et chacun se coupe dans les réglages.</p></header>
    <div class="gd-keys">
      <?php foreach ($keys as [$k, $d]): ?><div><kbd><?= e($k) ?></kbd><span><?= e($d) ?></span></div><?php endforeach; ?>
    </div>
  </section>
  <section class="gd-sec" id="donnees" data-tab="Tes données" data-tab-icon="shield">
    <header class="gd-head"><h2>Ce qui reste chez toi, ce qui part</h2><p>Par défaut, l'extension n'envoie rien : tout est rangé dans ton navigateur.</p></header>
    <div class="gd-keys gd-data">
      <div><strong>Gardé dans le navigateur</strong><span>Rapports lus, cibles, réglages, répertoire des anomalies, marques de couleur, liste de constructions.</span></div>
      <div><strong>Envoyé seulement si tu l'actives</strong><span>Journal (combats, recyclages, expéditions, Orion), position de tes planètes, systèmes parcourus, InfoCompte, anomalies et liste « Ne pas sonder » partagées avec ton alliance : avec ton jeton et ton accord, case par case.</span></div>
      <div><strong>Vérification de version</strong><span>Si tu la coches, une lecture par jour du numéro de version sur le site, sans aucune donnée du jeu.</span></div>
      <div><strong>Tout effacer</strong><span>Panneau Radar › Données et sauvegarde ; sur le site, Mon compte › Supprimer.</span></div>
    </div>
  </section>
</div>
