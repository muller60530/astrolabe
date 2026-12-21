<?php use Radar\Core\View; ?>
<?= View::partial('tools/_head', ['tool' => $tool, 'u' => $u]) ?>
<form class="stack" data-tool="position">
  <div class="card fields">
    <?= View::partial('tools/_uni', ['universes' => $universes, 'u' => $u]) ?>
    <label class="field">Planète de référence<input type="text" data-k="home" value="1:250:8" placeholder="G:SSS:P"></label>
    <label class="field">Systèmes autour<input type="number" data-k="range" value="20" min="1" max="200"></label>
    <label class="field">Positions voulues<input type="text" data-k="positions" value="8,9,7" placeholder="8,9,7"></label>
  </div>
  <div class="row"><button type="button" class="primary" data-run>Chercher les positions libres</button></div>
  <p class="muted small">Tailles et températures indicatives par position. Nécessite un univers suivi pour connaître les positions occupées.</p>
  <section class="card" data-out hidden></section>
</form>
<?= View::partial('tools/_foot') ?>
