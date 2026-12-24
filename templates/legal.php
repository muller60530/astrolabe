<?php use Radar\Core\Config; ?>
<h1>Mentions et données</h1>
<div data-tabs="pills" aria-label="Rubriques">
<section class="card" data-tab="Site de fans non officiel">
  <h2>Site de fans non officiel</h2>
  <p><?= e($appName) ?> n'est ni édité ni approuvé par Gameforge. OGame est une marque de Gameforge 4D GmbH. Les statistiques viennent uniquement de l'API publique mise à disposition par le jeu ; aucune page du jeu n'est lue automatiquement et aucune action n'est faite à la place d'un joueur.</p>
</section>
<section class="card" data-tab="Données des joueurs">
  <h2>Données des joueurs</h2>
  <p>Les pseudonymes, classements, alliances et coordonnées sont des données publiques du jeu. La « carte des créneaux de progression » est un indicateur statistique calculé à partir des écarts de points publiés toutes les heures ; ce n'est pas un relevé de connexion.</p>
</section>
<section class="card" data-tab="Ton compte">
  <h2>Ton compte</h2>
  <ul>
    <li>Données conservées : ton adresse e-mail ou ton identifiant Discord, ton nom d'affichage, tes listes de surveillance, tes canaux d'alerte, tes jetons d'extension (stockés sous forme chiffrée par hachage) et le journal d'expéditions que tu choisis d'envoyer depuis l'extension.</li>
    <li>Aucun traceur publicitaire, aucune revente de données. Un cookie de session sert uniquement à te garder connecté.</li>
    <li>Le pays proposé sur la page des univers est déduit de ton adresse IP grâce à une base locale (<a href="https://db-ip.com" rel="noopener">IP Geolocation by DB-IP</a>, licence CC BY 4.0). L'adresse n'est ni enregistrée ni transmise. Deux cookies retiennent ton dernier univers et ton pays choisi.</li>
    <li>Tu peux supprimer ton compte et toutes ces données à tout moment depuis la page « Mon compte ».</li>
  </ul>
</section>
<section class="card" data-tab="Avant-première de l'extension">
  <h2>Avant-première de l'extension</h2>
  <p>Sur la page <a href="/toolkit">Extension</a>, tu peux laisser ton adresse e-mail (et, si tu veux, ton navigateur et ton univers) pour être prévenu de la sortie de l'extension. L'adresse n'est gardée qu'après un clic sur le lien de confirmation ; sans confirmation, elle est effacée sous 7 jours. Elle sert uniquement à l'annonce de sortie, n'est ni vendue ni transmise, et chaque e-mail contient un lien qui l'efface immédiatement.</p>
  <p>Une candidature de bêta-testeur ajoute ton pseudo, ton univers et, si tu le donnes, ta façon de jouer. Ces réponses servent uniquement à choisir les bêta-testeurs ; la décision t'est envoyée par e-mail, et le même lien de désinscription efface tout.</p>
</section>

<section class="card" data-tab="Contact">
  <h2>Contact</h2>
  <p><?= e(Config::get('CONTACT_EMAIL', (string) Config::get('MAIL_FROM', ''))) ?></p>
  <p class="muted small">Code source sous licence AGPL-3.0.</p>
</section>
</div>
