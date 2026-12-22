<?php use Radar\Core\View; ?>
<?= View::partial('tools/_head', ['tool' => $tool, 'u' => $u]) ?>
<div class="sim2" data-simulator>
  <section class="card sim2-settings">
    <div class="fields">
      <?= View::partial('tools/_uni', ['universes' => $universes, 'u' => $u]) ?>
      <label class="field">Simulations<input type="number" data-set="runs" value="100" min="1" max="1000"></label>
      <label class="field">Pillage<select data-set="plunder"><option value="50">50 %</option><option value="75">75 %</option><option value="100">100 %</option></select></label>
      <label class="field">Débris flotte (%)<input type="number" data-set="df" min="0" max="100" placeholder="univers"></label>
      <label class="field">Débris défense (%)<input type="number" data-set="dfd" min="0" max="100" placeholder="univers"></label>
      <label class="field">Défenses reconstruites (%)<input type="number" data-set="rebuild" value="70" min="0" max="100"></label>
    </div>
    <div class="row sim2-checks">
      <label class="check"><input type="checkbox" data-set="debrisDeut"> Deutérium dans les débris</label>
      <label class="check"><input type="checkbox" data-set="rapidfire" checked> Tirs rapides</label>
      <label class="check"><input type="checkbox" data-set="attRecycle" checked> Les attaquants recyclent le champ</label>
      <label class="check" title="Bonus de la classe Général appliqué à ses vaisseaux"><input type="checkbox" data-set="generalBonus" checked> Général : +2 niveaux de recherche de combat</label>
    </div>
  </section>

  <details class="card sim-spy">
    <summary><strong>Coller un rapport d'espionnage</strong> <span class="muted small">remplit le défenseur D1 : flotte, défense, ressources, technologies</span></summary>
    <textarea data-spy-text rows="5" spellcheck="false" placeholder="Rapport d'espionnage copié depuis le jeu (ou sa clé API sr-…)."></textarea>
    <div class="row"><button type="button" data-spy-read>Lire le rapport</button><span class="small muted" data-spy-out></span></div>
  </details>

  <div class="sim2-sides">
    <section class="card sim2-side att" data-side="attackers"></section>
    <section class="card sim2-side def" data-side="defenders"></section>
  </div>

  <div class="row sim-actions">
    <button type="button" class="primary" data-act="run">Simuler</button>
    <button type="button" data-act="wave" hidden>Vague suivante</button>
    <button type="button" data-act="swap">Échanger A1 et D1</button>
    <button type="button" data-act="share">Copier le lien</button>
    <button type="button" data-act="reset">Tout effacer</button>
    <span class="small muted" data-wave-label></span>
  </div>
  <section class="card" data-out hidden></section>
</div>
<script src="<?= asset('js/calc.js') ?>" defer></script>
<script src="<?= asset('js/report.js') ?>" defer></script>
<script src="<?= asset('js/sim.js') ?>" defer data-worker="<?= asset('js/sim-worker.js') ?>" data-calc="<?= asset('js/calc.js') ?>"></script>
