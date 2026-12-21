<?php use Radar\Core\View; ?>
<?= View::partial('tools/_head', ['tool' => $tool, 'u' => $u]) ?>
<form class="stack" data-tool="sim">
  <div class="card fields">
    <?= View::partial('tools/_uni', ['universes' => $universes, 'u' => $u]) ?>
    <label class="field">Nombre de simulations<input type="number" data-k="runs" value="20" min="1" max="200"></label>
    <label class="field">Défenses reconstruites<input type="number" data-k="rebuild" value="70" min="0" max="100"> </label>
    <label class="field">Part pillable (%)<input type="number" data-k="ratio" value="50" min="0" max="100"></label>
  </div>
  <div class="side-by-side">
    <section class="card stack">
      <h2>Attaquant</h2>
      <div class="fields"><label class="field">Armes<input type="number" data-k="a-weapons" value="0" min="0" max="40"></label><label class="field">Bouclier<input type="number" data-k="a-shield" value="0" min="0" max="40"></label><label class="field">Protection<input type="number" data-k="a-armor" value="0" min="0" max="40"></label><label class="field">Hyperespace (fret)<input type="number" data-k="a-hyper" value="0" min="0" max="40"></label></div>
      <div class="unit-grid" data-units="ships" data-side="a"></div>
    </section>
    <section class="card stack">
      <h2>Défenseur</h2>
      <div class="fields"><label class="field">Armes<input type="number" data-k="d-weapons" value="0" min="0" max="40"></label><label class="field">Bouclier<input type="number" data-k="d-shield" value="0" min="0" max="40"></label><label class="field">Protection<input type="number" data-k="d-armor" value="0" min="0" max="40"></label></div>
      <div class="fields"><label class="field">Métal<input type="number" data-k="metal" value="0" min="0"></label><label class="field">Cristal<input type="number" data-k="crystal" value="0" min="0"></label><label class="field">Deutérium<input type="number" data-k="deut" value="0" min="0"></label></div>
      <h3>Flotte</h3><div class="unit-grid" data-units="ships" data-side="d"></div>
      <h3>Défense</h3><div class="unit-grid" data-units="def" data-side="d"></div>
    </section>
  </div>
  <div class="row"><button type="button" class="primary" data-run>Simuler</button><button type="button" data-reset>Effacer</button></div>
  <section class="card" data-out hidden></section>
</form>
<?= View::partial('tools/_foot') ?>
