<?php use Radar\Core\View; ?>
<?= View::partial('tools/_head', ['tool' => $tool, 'u' => $u]) ?>
<form class="stack" data-tool="loot">
  <div class="card fields">
    <label class="field">Métal<input type="number" data-k="metal" value="0" min="0"></label>
    <label class="field">Cristal<input type="number" data-k="crystal" value="0" min="0"></label>
    <label class="field">Deutérium<input type="number" data-k="deut" value="0" min="0"></label>
    <label class="field">Part pillable<select data-k="ratio"><option value="0.5">50 %</option><option value="0.75">75 % (classe ou inactif selon l'univers)</option><option value="1">100 %</option></select></label>
    <label class="field">Hyperespace (fret)<input type="number" data-k="hyper" value="0" min="0" max="40"></label>
    <label class="field">Vagues successives<input type="number" data-k="waves" value="3" min="1" max="6"></label>
  </div>
  <div class="row"><button type="button" class="primary" data-run>Calculer</button></div>
  <section class="card" data-out hidden></section>
</form>
<?= View::partial('tools/_foot') ?>
