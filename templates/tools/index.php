<h1>Outils</h1>
<p class="muted">Tous les calculs se font dans ton navigateur. Les mêmes formules servent dans l'extension Companion.</p>
<div class="grid wide">
<?php foreach ($tools as $slug => [$name, $desc]): ?>
  <a class="card uni-card" href="/outils/<?= $slug ?><?= isset($req) && $req->get('u') ? '?u=' . (int) $req->get('u') : '' ?>"><strong><?= e($name) ?></strong><span class="muted small"><?= e($desc) ?></span></a>
<?php endforeach; ?>
</div>
