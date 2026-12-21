<section class="hero">
  <h1>Toutes les statistiques d'OGame, et les outils qui vont avec</h1>
  <p>Historique des joueurs et des alliances heure par heure, carte de la galaxie, radar de cibles, alertes sur Discord ou Telegram et outils de calcul. Choisis ton univers pour commencer.</p>
</section>

<?php
$byCommunity = [];
foreach ($universes as $u) {
    $byCommunity[$u['community']][] = $u;
}
?>
<?php if (!$universes): ?>
  <div class="card">
    <h2>Aucun univers suivi pour l'instant</h2>
    <p class="muted">L'administrateur ajoute des univers avec la commande <code>bin/radar universe:add s166-fr.ogame.gameforge.com</code>.</p>
  </div>
<?php endif; ?>

<?php foreach ($byCommunity as $cc => $list): ?>
  <h2><?= e(strtoupper($cc)) ?></h2>
  <div class="grid wide">
    <?php foreach ($list as $u): ?>
      <a class="card uni-card" href="/u/<?= (int) $u['id'] ?>">
        <strong><?= e($u['name'] ?: $u['host']) ?></strong>
        <span class="muted small">Univers <?= (int) $u['number'] ?> · éco x<?= (int) $u['speed'] ?> · flotte x<?= (int) $u['speed_fleet_war'] ?> · <?= (int) $u['galaxies'] ?> galaxies</span>
        <span class="small"><?= nf($u['players']) ?> joueurs · <?= $u['active'] ? 'mis à jour ' . e(ago($u['last_fetch'])) : '<span class="muted">archivé</span>' ?></span>
      </a>
    <?php endforeach; ?>
  </div>
<?php endforeach; ?>

<section class="grid wide" style="margin-top:28px">
  <div class="card"><h3>Alertes</h3><p class="muted">Surveille un joueur ou une alliance : passage inactif, lune créée, planète déplacée, perte de flotte… prévenu sur Discord, Telegram, par e-mail ou dans le navigateur.</p></div>
  <div class="card"><h3>Espaces alliance</h3><p class="muted">Liste de cibles partagée avec réservation, objectifs collectifs et rapports, branchés sur le salon Discord de l'alliance.</p></div>
  <div class="card"><h3>Extension Companion</h3><p class="muted">Simulateur prérempli depuis tes rapports, temps de vol et journal d'expéditions, directement à côté du jeu. Lecture seule : aucune action n'est envoyée au jeu.</p></div>
</section>
