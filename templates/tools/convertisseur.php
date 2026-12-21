<?php use Radar\Core\View; ?>
<?= View::partial('tools/_head', ['tool' => $tool, 'u' => $u]) ?>
<form class="stack" data-tool="convert">
  <div class="card stack">
    <p class="muted small">Reprend automatiquement le dernier combat simulé sur ce navigateur, ou saisis les informations à la main.</p>
    <div class="fields">
      <label class="field">Attaquant<input type="text" data-k="attacker" maxlength="40" placeholder="Pseudo"></label>
      <label class="field">Défenseur<input type="text" data-k="defender" maxlength="40" placeholder="Pseudo"></label>
      <label class="field">Coordonnées<input type="text" data-k="coords" maxlength="12" placeholder="2:488:7"></label>
      <label class="field">Format<select data-k="format"><option value="discord">Discord</option><option value="bbcode">Forum (BBCode)</option><option value="text">Texte brut</option></select></label>
    </div>
    <label class="field">Notes (facultatif)<textarea data-k="notes" maxlength="1000"></textarea></label>
    <div class="row"><button type="button" class="primary" data-run>Générer</button><button type="button" data-copy-out>Copier</button></div>
  </div>
  <section class="card" data-out hidden></section>
</form>
<?= View::partial('tools/_foot') ?>
