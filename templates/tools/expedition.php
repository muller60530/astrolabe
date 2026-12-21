<?php use Radar\Core\View; ?>
<?= View::partial('tools/_head', ['tool' => $tool, 'u' => $u]) ?>
<form class="stack" data-tool="expedition">
  <div class="card fields">
    <?= View::partial('tools/_uni', ['universes' => $universes, 'u' => $u]) ?>
    <label class="field">Score du premier joueur<input type="number" data-k="top" value="0" min="0"></label>
    <label class="field">Hyperespace (fret)<input type="number" data-k="hyper" value="0" min="0" max="40"></label>
    <label class="field">Multiplicateur de l'univers<input type="number" data-k="mult" value="1" min="0" step="0.1"></label>
  </div>
  <section class="card stack"><h2>Flotte envoyée</h2><div class="unit-grid" data-units="ships" data-side="f"></div></section>
  <div class="row"><button type="button" class="primary" data-run>Calculer</button></div>
  <p class="muted small">Barème de base publié par la communauté, à vérifier selon les réglages et les bonus de ton univers (classe Explorateur, éclaireur dans la flotte, événements).</p>
  <section class="card" data-out hidden></section>
</form>
<?= View::partial('tools/_foot') ?>
