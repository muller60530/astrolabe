<?php use Radar\Core\View; ?>
<?= View::partial('tools/_head', ['tool' => $tool, 'u' => $u]) ?>
<p class="sim-switch"><a href="#" data-sim-switch>Ancien simulateur (rapports collés, vagues)</a></p>
<div class="sim-radar" data-radar-sim hidden></div>
<?= csrf_field() ?>
<div class="sim2 sim3" data-simulator>
  <!-- Barre d'actions, toujours visible -->
  <div class="sim3-bar">
    <div class="sim3-bar-l">
      <button type="button" data-act="wave" hidden>Vague suivante ›</button>
      <span class="sim3-wave" data-wave-label></span>
      <button type="button" data-act="swap" title="Échanger l'attaquant A1 et le défenseur D1">⇄ Échanger</button>
      <button type="button" data-act="reset">Tout effacer</button>
    </div>
    <div class="sim3-bar-r">
      <button type="button" data-act="share" title="Copier le lien de cette simulation">🔗 Partager</button>
      <button type="button" class="primary sim3-go" data-act="run">Simuler</button>
    </div>
  </div>

  <div class="sim3-grid">
    <section class="card sim2-side att" data-side="attackers"></section>
    <section class="card sim2-side def" data-side="defenders"></section>

    <aside class="sim3-aside">
      <section class="card sim3-box">
        <h2 class="sim3-band">Réglages</h2>
        <div class="sim3-rows">
          <?= View::partial('tools/_uni', ['universes' => $universes, 'u' => $u]) ?>
          <label class="field">Simulations<input type="number" data-set="runs" value="100" min="1" max="1000"></label>
          <label class="field">Pillage<select data-set="plunder"><option value="50">50 %</option><option value="75">75 %</option><option value="100">100 %</option></select></label>
          <label class="field">Débris flotte (%)<input type="number" data-set="df" min="0" max="100" placeholder="univers"></label>
          <label class="field">Débris défense (%)<input type="number" data-set="dfd" min="0" max="100" placeholder="univers"></label>
          <label class="field">Défenses reconstruites (%)<input type="number" data-set="rebuild" value="70" min="0" max="100"></label>
        </div>
        <div class="sim3-checks">
          <label class="check"><input type="checkbox" data-set="debrisDeut"> Deutérium dans les débris</label>
          <label class="check"><input type="checkbox" data-set="rapidfire" checked> Tirs rapides</label>
          <label class="check"><input type="checkbox" data-set="attRecycle" checked> Les attaquants recyclent le champ</label>
          <label class="check" title="Bonus de la classe Général appliqué à ses vaisseaux"><input type="checkbox" data-set="generalBonus" checked> Général : +2 niveaux de combat</label>
        </div>
      </section>

      <section class="card sim3-box sim-spy">
        <h2 class="sim3-band">Rapport d'espionnage</h2>
        <p class="small muted">Remplit le défenseur D1 : flotte, défense, ressources, technologies.</p>
        <textarea data-spy-text rows="4" spellcheck="false" placeholder="Rapport copié depuis le jeu, ou sa clé API sr-…"></textarea>
        <div class="row"><button type="button" data-spy-read>Lire le rapport</button><span class="small muted" data-spy-out></span></div>
      </section>
    </aside>
  </div>

  <section class="card sim3-out" data-out hidden></section>
</div>
<script src="<?= asset('js/calc.js') ?>" defer></script>
<script src="<?= asset('js/report.js') ?>" defer></script>
<script src="<?= asset('js/shipicons.js') ?>" defer></script>
<script src="<?= asset('js/combatsim.js') ?>" defer></script>
<script src="<?= asset('js/simlink.js') ?>" defer></script>
<script src="<?= asset('js/sim.js') ?>" defer data-worker="<?= asset('js/sim-worker.js') ?>" data-calc="<?= asset('js/calc.js') ?>"></script>
