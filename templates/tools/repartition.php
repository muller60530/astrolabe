<?php use Radar\Core\View; ?>
<?= View::partial('tools/_head', ['tool' => $tool, 'u' => $u]) ?>
<form class="stack" data-tool="split">
  <div class="card fields">
    <label class="field">Métal gagné<input type="number" data-k="metal" value="0" min="0"></label>
    <label class="field">Cristal gagné<input type="number" data-k="crystal" value="0" min="0"></label>
    <label class="field">Deutérium gagné<input type="number" data-k="deut" value="0" min="0"></label>
    <label class="field">Mode de partage<select data-k="mode"><option value="egal">Parts égales</option><option value="contribution">Selon la valeur des flottes engagées</option></select></label>
  </div>
  <section class="card stack">
    <h2>Participants</h2>
    <p class="muted small">Le deutérium dépensé est remboursé avant le partage. « Valeur engagée » sert seulement au mode proportionnel.</p>
    <div data-people class="stack"></div>
    <div class="row"><button type="button" data-add>Ajouter un participant</button></div>
  </section>
  <div class="row"><button type="button" class="primary" data-run>Partager</button></div>
  <section class="card" data-out hidden></section>
</form>
<?= View::partial('tools/_foot') ?>
