<?php use Radar\Core\View; ?>
<?= View::partial('tools/_head', ['tool' => $tool, 'u' => $u]) ?>
<form class="stack sim" data-tool="sim">
  <div class="card fields">
    <?= View::partial('tools/_uni', ['universes' => $universes, 'u' => $u]) ?>
    <label class="field">Nombre de simulations<input type="number" data-k="runs" value="100" min="1" max="1000"></label>
    <label class="field">Défenses reconstruites (%)<input type="number" data-k="rebuild" value="70" min="0" max="100"></label>
    <label class="field">Part pillable (%)<input type="number" data-k="ratio" value="50" min="0" max="100"></label>
  </div>

  <details class="card sim-spy" data-spy-box>
    <summary><strong>Coller un rapport d'espionnage</strong> <span class="muted small">remplit le défenseur : flotte, défense, ressources et technologies</span></summary>
    <textarea data-k="spy" rows="6" spellcheck="false" placeholder="Ouvre le rapport d'espionnage dans OGame, sélectionne tout, copie et colle ici."></textarea>
    <div class="row"><button type="button" data-spy>Lire le rapport</button><span class="muted small" data-spy-out></span></div>
  </details>

  <div class="side-by-side">
    <section class="card stack sim-side att">
      <h2>Attaquant</h2>
      <div class="fields">
        <label class="field">Pseudo (facultatif)<input type="text" data-k="a-name" maxlength="40"></label>
        <label class="field">Armes<input type="number" data-k="a-weapons" value="0" min="0" max="60" step="any"></label>
        <label class="field">Bouclier<input type="number" data-k="a-shield" value="0" min="0" max="60" step="any"></label>
        <label class="field">Protection<input type="number" data-k="a-armor" value="0" min="0" max="60" step="any"></label>
        <label class="field">Hyperespace (fret)<input type="number" data-k="a-hyper" value="0" min="0" max="40"></label>
      </div>
      <p class="muted small">Niveaux de recherche. Avec des bonus de classe ou de formes de vie, mets le pourcentage du rapport divisé par 10 (230 % → 23).</p>
      <div class="unit-grid" data-units="ships" data-side="a"></div>
      <details class="sim-trip">
        <summary>Trajet et deutérium <span class="muted small">(facultatif)</span></summary>
        <div class="fields">
          <label class="field">Départ<input type="text" data-k="from" maxlength="12" placeholder="1:234:5"></label>
          <label class="field">Cible<input type="text" data-k="to" maxlength="12" placeholder="1:240:8"></label>
          <label class="field">Vitesse (%)<input type="number" data-k="speed" value="100" min="5" max="100" step="5"></label>
          <label class="field">Combustion<input type="number" data-k="combustion" value="0" min="0" max="40"></label>
          <label class="field">Impulsion<input type="number" data-k="impulse" value="0" min="0" max="40"></label>
          <label class="field">Hyperespace<input type="number" data-k="hyperspace" value="0" min="0" max="40"></label>
        </div>
      </details>
    </section>
    <section class="card stack sim-side def">
      <h2>Défenseur</h2>
      <div class="fields">
        <label class="field">Pseudo (facultatif)<input type="text" data-k="d-name" maxlength="40"></label>
        <label class="field">Armes<input type="number" data-k="d-weapons" value="0" min="0" max="60" step="any"></label>
        <label class="field">Bouclier<input type="number" data-k="d-shield" value="0" min="0" max="60" step="any"></label>
        <label class="field">Protection<input type="number" data-k="d-armor" value="0" min="0" max="60" step="any"></label>
      </div>
      <div class="fields"><label class="field">Métal<input type="number" data-k="metal" value="0" min="0" inputmode="numeric"></label><label class="field">Cristal<input type="number" data-k="crystal" value="0" min="0" inputmode="numeric"></label><label class="field">Deutérium<input type="number" data-k="deut" value="0" min="0" inputmode="numeric"></label></div>
      <h3>Flotte</h3><div class="unit-grid" data-units="ships" data-side="d"></div>
      <h3>Défense</h3><div class="unit-grid" data-units="def" data-side="d"></div>
    </section>
  </div>
  <div class="row sim-actions">
    <button type="button" class="primary" data-run>Simuler</button>
    <button type="button" data-swap>Échanger les camps</button>
    <button type="button" data-share>Copier le lien</button>
    <button type="button" data-reset>Effacer</button>
  </div>
  <section class="card" data-out hidden></section>
</form>
<?= View::partial('tools/_foot') ?>
