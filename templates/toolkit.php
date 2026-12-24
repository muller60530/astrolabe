<?php
/**
 * Page teaser de l'extension Radar Galactique Companion et inscription en avant-première.
 * @var int $count @var string $done
 */
use Radar\Controller\ToolkitController as TK;

$img = fn (string $n) => asset('img/toolkit/' . $n . '.webp');
$features = [
    ['espionnage', 'Espionnage', 'Tes rapports deviennent une liste de cibles', 'Chaque rapport d\'espionnage lu est classé : butin, pillage, âge, flotte et défense. Les cibles sont rangées par contenu (ressources seules, avec défense, avec flotte, vides) et par ancienneté. L\'attaque et le simulateur s\'ouvrent préremplis avec ton compte.',
        ['Tri par butin, récence, distance', 'Cibles « à nu » repérées d\'un coup d\'œil', 'Nombre de transporteurs calculé pour chaque raid']],
    ['galaxie', 'Galaxie', 'La galaxie, lisible en un coup d\'œil', 'Les champs de débris en chiffres, le rang de chaque joueur et de chaque alliance, les lignes colorées selon le statut. Marque tes amis, tes cibles et tes ennemis en couleur depuis la fiche d\'un joueur : ils ressortent partout.',
        ['Débris en chiffres, seuil de mise en valeur', 'Joueurs et alliances marqués en six couleurs', 'Système précédent / suivant au clavier']],
    ['flotte', 'Envoi de flotte', 'Tout régler dès la première étape', 'Un panneau d\'envoi complet, inspiré des meilleurs outils : destination, mission, vitesse, chargement et consommation sur un seul écran. Enregistre tes flottes d\'expédition en modèles, prépare la collecte de tes ressources planète après planète, garde une réserve sur chaque planète.',
        ['Modèles d\'expédition en un clic', 'Collecte guidée vers la planète de ton choix', 'C\'est toujours toi qui cliques sur « Envoyer »']],
    ['infocompte', 'Empire et InfoCompte', 'Ton compte, point par point', 'La page Empire du jeu lue d\'un coup : ressources de toutes les planètes, temps avant entrepôt plein, prochaines mines rentables. InfoCompte répartit tes points par catégorie, par planète et par lune — formes de vie et Orion compris — et suit leur progression.',
        ['Points par catégorie, planète et lune', 'Liste de constructions avec ce qui manque', 'Progression jour après jour']],
    ['suivi', 'Suivi du compte', 'Gains et pertes, enfin chiffrés', 'Si tu le souhaites, tes rapports de combat, de recyclage, d\'expédition et tes récompenses Orion rejoignent ton espace Radar Galactique : bilan net, rentabilité, graphiques par jour, adversaires, expéditions en détail. Partage ton suivi par un simple lien.',
        ['Rentabilité de chaque activité', 'Expéditions : systèmes visés, tailles, vaisseaux trouvés', 'Partage en lecture seule, retiré quand tu veux']],
];
?>
<link rel="stylesheet" href="<?= asset('css/toolkit.css') ?>">

<section class="tk-hero">
  <div class="tk-hero-txt">
    <span class="tk-eyebrow">Bientôt disponible · Chrome et Firefox</span>
    <h1>Radar Galactique <span class="tk-grad">Companion</span></h1>
    <p class="tk-lead">L'extension qui met Radar Galactique dans ton jeu OGame&nbsp;: tes cibles, ta galaxie, tes flottes, ton empire et le bilan de ton compte, au bon endroit, au bon moment.</p>
    <ul class="tk-points">
      <li>Gratuite, sans publicité</li>
      <li>Chaque fonction s'active et se coupe une à une</li>
      <li>Rien ne part de ton navigateur sans ton accord</li>
    </ul>
    <p class="tk-cta-row"><a class="btn primary tk-cta" href="#inscription">Être prévenu de la sortie</a> <a class="btn tk-cta" href="#beta">Devenir bêta-testeur</a> <a class="btn ghost tk-cta" href="/extension/guide">Voir le guide</a>
      <?php if ($count >= 20): ?><span class="muted small"><?= nf($count) ?> joueurs déjà inscrits</span><?php endif; ?></p>
  </div>
  <figure class="tk-hero-shot">
    <img src="<?= $img('suivi') ?>" alt="Suivi du compte : bilan net, gains, pertes et rentabilité par activité" width="1200" height="884" fetchpriority="high">
  </figure>
</section>

<div data-tabs aria-label="Sections de la page">
<div data-tab="Fonctions" data-tab-icon="grid" id="fonctions">
<div data-tabs="pills" aria-label="Fonctions">
<?php foreach ($features as $i => [$k, $tag, $title, $text, $bullets]): ?>
<section class="tk-feat" id="f-<?= e($k) ?>" data-tab="<?= e($tag) ?>">
  <div class="tk-feat-txt">
    <span class="tk-tag"><?= e($tag) ?></span>
    <h2><?= e($title) ?></h2>
    <p><?= e($text) ?></p>
    <ul class="tk-checks"><?php foreach ($bullets as $b): ?><li><?= e($b) ?></li><?php endforeach; ?></ul>
  </div>
  <figure class="tk-shot">
    <img <?= $i ? 'data-src' : 'src' ?>="<?= $img($k) ?>" alt="<?= e($tag . ' — ' . $title) ?>" loading="lazy">
    <?php if ($k === 'infocompte'): ?><img class="tk-shot-sub" data-src="<?= $img('constructions') ?>" alt="Liste de constructions prévues" loading="lazy"><?php endif; ?>
    <?php if ($k === 'suivi'): ?><img class="tk-shot-sub" data-src="<?= $img('expeditions') ?>" alt="Expéditions en détail" loading="lazy"><?php endif; ?>
  </figure>
</section>
<?php endforeach; ?>
</div>
</div>

<section class="tk-rules" data-tab="Principes" data-tab-icon="shield" id="principes">
  <h2>Pensée pour jouer dans les règles</h2>
  <div class="tk-rules-grid">
    <div><strong>Toi aux commandes</strong><span>L'extension prépare, tu valides. Aucun envoi de flotte, aucune construction n'est lancé à ta place.</span></div>
    <div><strong>Tout est réglable</strong><span>Chaque fonction a son interrupteur. Garde seulement ce qui te sert.</span></div>
    <div><strong>Tes données restent chez toi</strong><span>Par défaut, rien n'est envoyé. Le suivi en ligne demande ton accord et un jeton personnel, révocable à tout moment.</span></div>
    <div><strong>Code lisible</strong><span>Le code de l'extension n'est pas obscurci : chacun peut vérifier ce qu'elle fait.</span></div>
  </div>
</section>

<section class="tk-signup card" id="inscription" data-tab="Être prévenu" data-tab-icon="bell">
  <div class="tk-signup-txt">
    <h2>Sois prévenu en avant-première</h2>
    <p class="muted">Laisse ton adresse : tu recevras un seul e-mail, le jour de la sortie, avec les liens d'installation pour ton navigateur. Pas de lettre d'information, pas de revente.</p>
    <?php if ($done === '1'): ?>
      <p class="tk-done">✉ Presque fini : ouvre l'e-mail que nous venons d'envoyer et clique sur le lien pour confirmer.</p>
    <?php elseif ($done === '2'): ?>
      <p class="tk-done">✓ Inscription confirmée. À très vite dans le jeu&nbsp;!</p>
    <?php endif; ?>
  </div>
  <form method="post" action="/toolkit#inscription" class="tk-form"><?= csrf_field() ?>
    <label class="tk-field"><span>Adresse e-mail</span><input type="email" name="email" required autocomplete="email" maxlength="200" placeholder="toi@exemple.fr"></label>
    <div class="tk-row">
      <label class="tk-field"><span>Navigateur</span>
        <select name="navigateur"><?php foreach (TK::BROWSERS as $v => $l): ?><option value="<?= e($v) ?>"><?= e($l) ?></option><?php endforeach; ?></select></label>
      <label class="tk-field"><span>Univers <em class="muted">(facultatif)</em></span><input type="text" name="univers" maxlength="60" placeholder="ex. Dawn, Zibal…"></label>
    </div>
    <label class="tk-hp" aria-hidden="true">Ne pas remplir <input type="text" name="site" tabindex="-1" autocomplete="off"></label>
    <label class="check tk-consent"><input type="checkbox" name="accord" value="1" required> <span>J'accepte de recevoir l'annonce de sortie de l'extension. Je peux me désinscrire à tout moment par le lien présent dans chaque e-mail.</span></label>
    <button type="submit" class="primary tk-submit">M'inscrire</button>
    <p class="muted small">Ton adresse sert uniquement à cette annonce, puis elle est effacée si tu le demandes. Voir <a href="/mentions">Mentions et données</a>.</p>
  </form>
</section>

<section class="tk-signup tk-beta card" id="beta" data-tab="Bêta-testeur" data-tab-icon="star">
  <div class="tk-signup-txt">
    <span class="tk-tag">Places limitées</span>
    <h2>Deviens bêta-testeur</h2>
    <p class="muted">Utilise l'extension avant tout le monde sur ton vrai compte et aide-nous à la peaufiner. Les candidatures sont examinées une à une : on choisit des joueurs de profils et d'univers variés.</p>
    <p class="small">Déjà bêta-testeur ? <a href="/extension">Télécharger la dernière version et la marche à suivre pour l'installer ou la mettre à jour →</a></p>
    <ul class="tk-checks">
      <li>Accès à la version de test avant la sortie</li>
      <li>Ton avis compte : chaque retour est lu</li>
      <li>Réponse par e-mail, acceptée ou non</li>
    </ul>
    <?php if ($done === '3'): ?>
      <p class="tk-done">✉ Presque fini : confirme ton adresse avec le lien reçu par e-mail. Ta candidature sera ensuite examinée.</p>
    <?php elseif ($done === '4'): ?>
      <p class="tk-done">✓ Candidature confirmée : elle est en cours d'examen. Tu auras la réponse par e-mail.</p>
    <?php endif; ?>
  </div>
  <form method="post" action="/toolkit#beta" class="tk-form"><?= csrf_field() ?>
    <input type="hidden" name="beta" value="1">
    <label class="tk-field"><span>Adresse e-mail</span><input type="email" name="email" required autocomplete="email" maxlength="200" placeholder="toi@exemple.fr"></label>
    <div class="tk-row">
      <label class="tk-field"><span>Pseudo en jeu</span><input type="text" name="pseudo" required maxlength="40" autocomplete="nickname"></label>
      <label class="tk-field"><span>Univers et pays</span><input type="text" name="univers" required maxlength="60" placeholder="ex. Dawn (FR)"></label>
    </div>
    <label class="tk-field"><span>Navigateur</span>
      <select name="navigateur"><?php foreach (TK::BROWSERS as $v => $l): ?><option value="<?= e($v) ?>"><?= e($l) ?></option><?php endforeach; ?></select></label>
    <label class="tk-field"><span>Ta façon de jouer <em class="muted">(facultatif)</em></span>
      <textarea name="motivation" rows="3" maxlength="600" placeholder="Raideur, mineur, expéditions, alliance… et les outils que tu utilises déjà"></textarea></label>
    <label class="tk-hp" aria-hidden="true">Ne pas remplir <input type="text" name="site" tabindex="-1" autocomplete="off"></label>
    <label class="check tk-consent"><input type="checkbox" name="accord" value="1" required> <span>J'accepte d'être contacté par e-mail au sujet de la bêta et de la sortie de l'extension. Je peux me désinscrire à tout moment.</span></label>
    <button type="submit" class="primary tk-submit">Proposer ma candidature</button>
    <p class="muted small">Candidature soumise à validation. Tes réponses servent uniquement à choisir les bêta-testeurs.</p>
  </form>
</section>

<section class="tk-faq" id="faq" data-tab="Questions" data-tab-icon="help">
  <h2>Questions fréquentes</h2>
  <details><summary>Quand sort l'extension&nbsp;?</summary><p>Elle est en test sur de vrais comptes. Les inscrits sont prévenus en premier, dès qu'elle est publiée sur les boutiques de Chrome et de Firefox.</p></details>
  <details><summary>Est-elle autorisée par le jeu&nbsp;?</summary><p>Elle suit les règles des outils tiers d'OGame : pas d'action automatique à ta place, fonctions activables une à une, code non obscurci. Elle est soumise à la validation de l'équipe du jeu.</p></details>
  <details><summary>Faut-il un compte Radar Galactique&nbsp;?</summary><p>Non. L'extension fonctionne seule, dans ton navigateur. Le compte n'est utile que pour le suivi en ligne, que tu actives si tu le souhaites.</p></details>
  <details><summary>Comment devenir bêta-testeur&nbsp;?</summary><p>Propose ta candidature avec le formulaire ci-dessus et confirme ton adresse. Chaque candidature est examinée ; tu reçois la réponse par e-mail, et la version de test si elle est acceptée.</p></details>
  <details><summary>Combien coûte-t-elle&nbsp;?</summary><p>Rien. Elle est gratuite et sans publicité.</p></details>
</section>
</div>
