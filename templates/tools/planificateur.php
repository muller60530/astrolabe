<?php use Radar\Core\View; ?>
<?= View::partial('tools/_head', ['tool' => $tool, 'u' => $u]) ?>
<div class="plan" data-planner>
  <section class="card fields plan-add">
    <h2>Ajouter au panier</h2>
    <label class="field">Bâtiment ou recherche<select data-k="item"></select></label>
    <label class="field">Du niveau<input type="number" data-k="from" value="0" min="0" max="80"></label>
    <label class="field">Au niveau<input type="number" data-k="to" value="1" min="1" max="80"></label>
    <label class="field">Nombre de planètes<input type="number" data-k="times" value="1" min="1" max="30" title="Pour un bâtiment à construire sur plusieurs planètes ; ignoré pour une recherche"></label>
    <div class="row"><button type="button" class="primary" data-add>Ajouter</button><button type="button" class="btn" data-add-all title="Ajoute sur le nombre de planètes de ton empire (réglage ci-dessous)">Pour toutes les planètes</button></div>
  </section>
  <section class="card">
    <div class="card-head"><h2>Panier</h2><button type="button" class="btn ghost small" data-clear>Vider le panier</button></div>
    <div class="table-wrap"><table class="t plan-t">
      <caption class="sr-only">Constructions et recherches prévues</caption>
      <thead><tr><th scope="col">Élément</th><th class="num" scope="col">Métal</th><th class="num" scope="col">Cristal</th><th class="num" scope="col">Deutérium</th><th class="num hide-sm" scope="col">MSU</th><th scope="col"><span class="sr-only">Retirer</span></th></tr></thead>
      <tbody data-cart></tbody>
      <tfoot data-total></tfoot>
    </table></div>
    <p class="muted small" data-empty>Le panier est vide : choisis un élément et ses niveaux, puis « Ajouter ».</p>
  </section>
  <section class="card fields plan-prod">
    <h2>Pour réunir les ressources</h2>
    <label class="field">Planètes de l'empire<input type="number" data-k="planets" value="10" min="1" max="30"></label>
    <label class="field">Production métal / jour<input type="number" data-k="pM" value="0" min="0" step="1000"></label>
    <label class="field">Production cristal / jour<input type="number" data-k="pC" value="0" min="0" step="1000"></label>
    <label class="field">Production deutérium / jour<input type="number" data-k="pD" value="0" min="0" step="1000"></label>
    <label class="field">Déjà disponible : métal<input type="number" data-k="hM" value="0" min="0" step="1000"></label>
    <label class="field">Déjà disponible : cristal<input type="number" data-k="hC" value="0" min="0" step="1000"></label>
    <label class="field">Déjà disponible : deutérium<input type="number" data-k="hD" value="0" min="0" step="1000"></label>
    <label class="field">Taux d'échange<select data-k="rate"><option value="3:2:1">3:2:1</option><option value="2.5:1.5:1">2,5:1,5:1</option><option value="2:1:1">2:1:1</option></select></label>
    <p class="plan-eta" data-eta aria-live="polite"></p>
  </section>
  <p class="muted small">Coûts du jeu niveau par niveau (arrondis comme en jeu). Le panier reste dans ton navigateur ; rien n'est envoyé au serveur.</p>
</div>
<script src="<?= asset('js/planner.js') ?>" defer></script>
