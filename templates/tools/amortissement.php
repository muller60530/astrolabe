<?php use Radar\Core\View; ?>
<?= View::partial('tools/_head', ['tool' => $tool, 'u' => $u]) ?>
<div class="amort" data-amort>
  <div class="amort-grid">
    <section class="card fields">
      <h2>Empire</h2>
      <label class="field">Planètes<input type="number" data-k="planets" value="10" min="1" max="30"></label>
      <label class="field">Position moyenne<input type="number" data-k="pos" value="8" min="1" max="15" title="Bonus de position : métal en 6 à 10 (jusqu'à +35 % en 8), cristal en 1 à 3"></label>
      <label class="field">Température max. moyenne (°C)<input type="number" data-k="temp" value="20" min="-130" max="260" title="Plus c'est froid, plus le deutérium produit ; plus c'est chaud, plus les satellites produisent"></label>
      <label class="field">Astrophysique<input type="number" data-k="astro" value="15" min="0" max="40"></label>
      <label class="field">Technologie plasma<input type="number" data-k="plasma" value="12" min="0" max="40"></label>
    </section>
    <section class="card fields">
      <h2>Mines (niveau moyen)</h2>
      <label class="field">Mine de métal<input type="number" data-k="metal" value="30" min="0" max="80"></label>
      <label class="field">Mine de cristal<input type="number" data-k="crystal" value="26" min="0" max="80"></label>
      <label class="field">Synthétiseur de deutérium<input type="number" data-k="deut" value="25" min="0" max="80"></label>
      <label class="field">Énergie
        <select data-k="energy">
          <option value="sat">Comptée en satellites solaires</option>
          <option value="none">Ignorée</option>
        </select></label>
    </section>
    <section class="card fields">
      <h2>Bonus</h2>
      <label class="field">Classe
        <select data-k="cls"><option value="">Aucune, Général, Explorateur</option><option value="collector">Collecteur (+25 %)</option></select></label>
      <label class="field">Officiers
        <select data-k="staff"><option value="0">Aucun</option><option value="geo">Géologue (+10 %)</option><option value="all">État-major complet (+12 %)</option></select></label>
      <label class="field">Formes de vie : métal %<input type="number" data-k="lfM" value="0" min="0" max="500" step="0.1"></label>
      <label class="field">Formes de vie : cristal %<input type="number" data-k="lfC" value="0" min="0" max="500" step="0.1"></label>
      <label class="field">Formes de vie : deutérium %<input type="number" data-k="lfD" value="0" min="0" max="500" step="0.1"></label>
    </section>
    <section class="card fields">
      <h2>Valeur des ressources</h2>
      <label class="field">Taux d'échange (métal:cristal:deutérium)
        <select data-k="rate">
          <option value="3:2:1">3:2:1</option>
          <option value="2.5:1.5:1">2,5:1,5:1</option>
          <option value="2:1:1">2:1:1</option>
          <option value="custom">Autre…</option>
        </select></label>
      <div class="row" data-custom hidden>
        <label class="field">Métal<input type="number" data-k="rM" value="3" min="0.1" step="0.1"></label>
        <label class="field">Cristal<input type="number" data-k="rC" value="2" min="0.1" step="0.1"></label>
        <label class="field">Deut.<input type="number" data-k="rD" value="1" min="0.1" step="0.1"></label>
      </div>
      <?= View::partial('tools/_uni', ['universes' => $universes, 'u' => $u]) ?>
    </section>
  </div>
  <section class="card">
    <div class="card-head"><h2>Meilleurs investissements</h2><span class="muted small" data-sum></span></div>
    <div class="table-wrap"><table class="t amort-t">
      <caption class="sr-only">Améliorations classées par temps d'amortissement</caption>
      <thead><tr><th scope="col">Amélioration</th><th class="num" scope="col">Coût (MSU)</th><th class="num" scope="col">Gain / jour (MSU)</th><th class="num" scope="col">Amorti en</th></tr></thead>
      <tbody data-best></tbody>
    </table></div>
  </section>
  <section class="card">
    <div class="card-head"><h2>Plan : les 20 prochaines améliorations</h2><span class="muted small">Toujours la plus rentable d'abord, en tenant compte de chaque niveau pris</span></div>
    <ol class="amort-plan" data-plan></ol>
  </section>
  <p class="muted small">Formules du jeu (production, bonus de position, plasma, classe, officiers), vitesse d'économie de l'univers. Les bonus de formes de vie se saisissent en pourcentage total par ressource. Une nouvelle colonie compte l'astrophysique manquante, le vaisseau de colonisation et des mines montées au niveau moyen. Rien n'est envoyé au serveur.</p>
</div>
<script src="<?= asset('js/amort.js') ?>" defer></script>
