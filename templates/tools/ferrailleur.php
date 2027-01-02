<?php use Radar\Core\View; ?>
<?= View::partial('tools/_head', ['tool' => $tool, 'u' => $u]) ?>
<div class="scrap" data-scrap data-calc="<?= asset('js/calc.js') ?>">
  <section class="card scrap-box scrap-src">
    <h2>Où vendre</h2>
    <label class="field">Planète<select data-k="planet"><option value="">Saisie libre</option></select></label>
    <label class="field">Taux du ferrailleur<span class="anom-pct"><input type="number" data-k="rate" value="35" min="1" max="100" step="1"><i>%</i></span></label>
    <p class="muted small">Le taux est celui que le ferrailleur affiche dans le jeu (il monte quand tu marchandes). Chaque unité rend ce pourcentage de son coût, dans les mêmes ressources.</p>
    <p class="muted small" data-src-note></p>
  </section>
  <section class="card scrap-box scrap-goal">
    <h2>Objectif</h2>
    <label class="field">Il me faut<span class="row"><input type="number" data-k="need" value="0" min="0" step="1000000"><select data-k="res"><option value="metal">de métal</option><option value="crystal" selected>de cristal</option><option value="deuterium">de deutérium</option><option value="msu">MSU (toutes ressources)</option></select></span></label>
    <div class="row"><button type="button" class="primary" data-opt>Choisir les unités</button><button type="button" class="btn" data-all>Tout vendre</button><button type="button" class="btn ghost" data-clear>Vider</button></div>
    <p class="muted small">Les unités choisies sont celles qui rendent le plus de la ressource demandée pour la plus petite valeur sacrifiée, dans la limite de ce qui est à quai.</p>
  </section>
  <section class="card scrap-units">
    <h2>Unités à vendre</h2>
    <div class="scrap-grid" data-units></div>
  </section>
  <section class="card scrap-out" data-out>
    <h2>Ce que tu reçois</h2>
    <div class="scrap-kpis" data-kpis></div>
    <div data-store></div>
  </section>
</div>
<script src="<?= asset('js/calc.js') ?>" defer></script>
<script src="<?= asset('js/shipicons.js') ?>" defer></script>
<script src="<?= asset('js/scrap.js') ?>" defer></script>
