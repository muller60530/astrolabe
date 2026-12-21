<?php
/** Grille de petits graphiques : toutes les catégories d'un coup, par groupe. Clic = ouvre la catégorie dans le grand graphique. */
$groups = [
    'Principaux' => ['total' => ['Général', '#F5B544'], 'economy' => ['Économie', '#8B97AD'], 'research' => ['Recherche', '#34D399'], 'military' => ['Militaire', '#FF8A7A']],
    'Militaire et honneur' => ['military_built' => ['Militaire construit', '#FB923C'], 'military_destroyed' => ['Militaire détruit', '#F472B6'], 'military_lost' => ['Militaire perdu', '#F87171'], 'honor' => ['Honneur', '#FBBF24'], 'ships' => ['Vaisseaux', '#5CC8FF']],
    'Formes de vie' => ['lifeform' => ['Formes de vie', '#A78BFA'], 'lifeform_economy' => ['FdV économie', '#C4B5FD'], 'lifeform_technology' => ['FdV technologie', '#8B5CF6'], 'lifeform_discoveries' => ['FdV découvertes', '#E879F9']],
];
?>
<section class="card minis" data-minis data-src="<?= e($src) ?>" aria-labelledby="h-minis">
  <div class="card-head"><h2 id="h-minis">Toutes les catégories</h2>
    <div class="seg-tabs" role="group" aria-label="Période">
      <a href="#" data-mrange="24h">24 h</a><a href="#" data-mrange="7j">7 jours</a><a href="#" data-mrange="30j" class="on">30 jours</a><a href="#" data-mrange="tout">Tout</a>
    </div>
  </div>
  <p class="muted small">Clique sur une catégorie pour l'ouvrir en grand.</p>
  <?php foreach ($groups as $g => $cats): ?>
    <h3 class="minis-group"><?= e($g) ?></h3>
    <div class="minis-grid">
      <?php foreach ($cats as $c => [$label, $color]): ?>
        <button type="button" class="mini" data-cat="<?= e($c) ?>" style="--c: <?= e($color) ?>">
          <span class="mini-head"><span class="mini-l"><?= e($label) ?></span><span class="mini-d"></span></span>
          <span class="mini-v">…</span>
          <span class="mini-chart" aria-hidden="true"></span>
        </button>
      <?php endforeach; ?>
    </div>
  <?php endforeach; ?>
</section>
<script src="<?= asset('js/minis.js') ?>" defer></script>
