<?php use Radar\Service\Catalog; use Radar\Service\Menus;
$TI = ['Combat' => 'swords', 'Orion' => 'orbit', 'Économie' => 'chart', 'Flotte et colonies' => 'rocket', 'Autres' => 'tools']; ?>
<div class="head"><div><h1>Outils</h1><div class="meta"><span>Tous les calculs se font dans ton navigateur. Dans le jeu, l'extension ouvre les mêmes outils par-dessus la page.</span></div></div></div>
<div class="hub">
<?php foreach ($themes as $theme => $list): ?>
  <section>
    <h2 class="hub-theme"><span class="mm-ic"><?= Catalog::svg($TI[$theme] ?? 'tools', 16) ?></span><?= e($theme) ?></h2>
    <div class="hub-grid">
      <?php foreach ($list as [$k, $l, $d, $ic, $href]): $off = !Menus::toolOn($k); ?>
      <a class="hub-tile<?= $off ? ' menu-off' : '' ?>" href="<?= e($href) ?>"<?= $off ? ' title="Masqué pour les visiteurs (Admin › Menus du site)"' : '' ?>>
        <span class="mm-ic"><?= Catalog::svg($ic, 20) ?></span>
        <span><b><?= e($l) ?><?= $off ? ' · masqué' : '' ?></b><small><?= e($d) ?></small></span>
      </a>
      <?php endforeach; ?>
    </div>
  </section>
<?php endforeach; ?>
</div>
