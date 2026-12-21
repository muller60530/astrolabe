<?php use Radar\Core\View; ?>
<?= View::partial('tools/_head', ['tool' => $tool, 'u' => $u]) ?>
<form class="stack" data-tool="moon">
  <div class="card fields">
    <label class="field">Diamètre de la lune (km)<input type="number" data-k="size" value="8000" min="1000" max="10000"></label>
    <label class="field">Étoiles de la mort<input type="number" data-k="rips" value="1" min="1" max="10000"></label>
  </div>
  <div class="row"><button type="button" class="primary" data-run>Calculer</button></div>
  <section class="card" data-out hidden></section>
</form>
<?= View::partial('tools/_foot') ?>
