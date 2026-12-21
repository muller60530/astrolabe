<?php use Radar\Core\View; ?>
<?= View::partial('tools/_head', ['tool' => $tool, 'u' => $u]) ?>
<form class="stack" data-tool="flight">
  <div class="card fields">
    <?= View::partial('tools/_uni', ['universes' => $universes, 'u' => $u]) ?>
    <label class="field">Départ<input type="text" data-k="from" placeholder="1:100:8" value="1:100:8"></label>
    <label class="field">Arrivée<input type="text" data-k="to" placeholder="1:120:8" value="1:120:8"></label>
    <label class="field">Mission<select data-k="mission"><option value="war">Attaque, espionnage</option><option value="peace">Transport, stationnement</option></select></label>
    <label class="field">Combustion<input type="number" data-k="combustion" value="10" min="0" max="40"></label>
    <label class="field">Impulsion<input type="number" data-k="impulse" value="7" min="0" max="40"></label>
    <label class="field">Hyperespace (propulsion)<input type="number" data-k="hyperspace" value="5" min="0" max="40"></label>
    <label class="field">Bonus de vitesse de classe (%)<input type="number" data-k="classBonus" value="0" min="0" max="100"></label>
  </div>
  <section class="card stack"><h2>Flotte</h2><div class="unit-grid" data-units="ships" data-side="f"></div></section>
  <div class="row"><button type="button" class="primary" data-run>Calculer</button></div>
  <section class="card" data-out hidden></section>
</form>
<?= View::partial('tools/_foot') ?>
