<h1>Outils</h1>
<p class="muted">Tous les calculs se font dans ton navigateur. Les mêmes formules servent dans l'extension Companion.</p>
<div class="grid wide">
<?php foreach ($tools as $slug => [$name, $desc]): ?>
  <?php $off = !\Radar\Service\Menus::toolOn($slug); ?>
  <a class="card uni-card<?= $off ? ' menu-off' : '' ?>" href="/outils/<?= $slug ?><?= isset($req) && $req->get('u') ? '?u=' . (int) $req->get('u') : '' ?>"<?= $off ? ' title="Masqué pour les visiteurs (Admin › Menus du site)"' : '' ?>><strong><?= e($name) ?><?= $off ? ' · masqué' : '' ?></strong><span class="muted small"><?= e($desc) ?></span></a>
<?php endforeach; ?>
</div>
