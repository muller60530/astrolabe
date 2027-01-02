<?php use Radar\Service\Catalog; use Radar\Service\Menus; use Radar\Service\UnitIcon;
// Illustration de chaque outil (charte Atlas spatial) ; pictogramme à défaut
$UI = ['simulateur' => 207, 'convertisseur' => 210, 'butin' => 203, 'repartition' => 213, 'lune' => 214, 'anomalie' => 'explorateur', 'amortissement' => 'collecteur', 'planificateur' => 217, 'ferrailleur' => 209, 'temps-de-vol' => 215, 'expedition' => 219, 'position' => 208];
$TI = ['Combat' => 'swords', 'Orion' => 'orbit', 'Économie' => 'chart', 'Flotte et colonies' => 'rocket', 'Autres' => 'tools']; ?>
<div class="head"><div><h1>Outils</h1><div class="meta"><span>Tous les calculs se font dans ton navigateur. Dans le jeu, l'extension ouvre les mêmes outils par-dessus la page.</span></div></div></div>
<div class="hub">
<?php foreach ($themes as $theme => $list): ?>
  <section>
    <h2 class="hub-theme"><span class="mm-ic"><?= Catalog::svg($TI[$theme] ?? 'tools', 16) ?></span><?= e($theme) ?></h2>
    <div class="hub-grid">
      <?php foreach ($list as [$k, $l, $d, $ic, $href]): $off = !Menus::toolOn($k); ?>
      <a class="hub-tile<?= $off ? ' menu-off' : '' ?>" href="<?= e($href) ?>"<?= $off ? ' title="Masqué pour les visiteurs (Admin › Menus du site)"' : '' ?>>
        <?php if (isset($UI[$k])): ?><span class="hub-art"><?= UnitIcon::img($UI[$k], 52) ?></span><?php else: ?><span class="mm-ic"><?= Catalog::svg($ic, 20) ?></span><?php endif; ?>
        <span><b><?= e($l) ?><?= $off ? ' · masqué' : '' ?></b><small><?= e($d) ?></small></span>
      </a>
      <?php endforeach; ?>
    </div>
  </section>
<?php endforeach; ?>
</div>
