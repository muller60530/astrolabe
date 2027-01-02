<?php use Radar\Core\View; ?>
<?= View::partial('tools/_head', ['tool' => $tool, 'u' => $u]) ?>
<div class="anom" data-anom data-calc="<?= asset('js/calc.js') ?>" data-worker="<?= asset('js/anomaly-worker.js') ?>">
  <div class="anom-grid">
    <section class="card">
      <h2>Ta flotte envoyée</h2>
      <details class="anom-api"><summary>Coller l'API de ta flotte</summary>
        <textarea data-myapi rows="3" spellcheck="false" placeholder='{"coords":"…","researches":{"109":…},"ships":{…}}' aria-label="Export API de ta flotte"></textarea>
        <span class="muted small" data-myapi-out aria-live="polite"></span></details>
      <div class="anom-ships" data-ships></div>
      <div class="fields anom-tech">
        <label class="field">Armes %<input type="number" data-k="mw" value="240" min="0" max="600" step="10" title="Pourcentage affiché dans le rapport de combat (technologie + bonus)"></label>
        <label class="field">Bouclier %<input type="number" data-k="ms" value="230" min="0" max="600" step="10"></label>
        <label class="field">Coque %<input type="number" data-k="ma" value="260" min="0" max="600" step="10"></label>
      </div>
    </section>
    <section class="card fields">
      <h2>La mission</h2>
      <label class="field">Vagues ennemies
        <select data-k="mode"><option value="known">Connues : je colle la mission acceptée</option><option value="est">Estimées : mission pas encore acceptée</option></select></label>
      <label class="field" data-known>Composition des vagues (API ou texte copié depuis la mission)
        <textarea data-k="paste" rows="6" spellcheck="false" placeholder="Exports API des vagues (un bloc {…} par vague), ou le texte : Vague 1&#10;Chasseur léger 6.373&#10;…"></textarea>
        <span class="muted small" data-parsed aria-live="polite"></span></label>
      <label class="field" data-est>Type de mission<select data-k="mission"></select></label>
      <label class="field" data-est>Force d'une vague (% de ta flotte)<input type="number" data-k="ratio" value="2.9" min="0.1" max="50" step="0.1" title="Valeur d'une vague ennemie, en pourcentage de la valeur de la flotte envoyée. Le type de mission propose la valeur habituelle ; lis-la dans tes rapports pour être précis."></label>
      <label class="field" data-est>Vagues<input type="number" data-k="waves" value="10" min="1" max="20"></label>
      <label class="field">Ennemi : armes %<input type="number" data-k="ew" value="250" min="0" max="600" step="10"></label>
      <label class="field">Ennemi : bouclier %<input type="number" data-k="es" value="240" min="0" max="600" step="10"></label>
      <label class="field">Ennemi : coque %<input type="number" data-k="ea" value="290" min="0" max="600" step="10"></label>
      <label class="field">Précision<select data-k="trials"><option value="10">Rapide (10 missions)</option><option value="30" selected>Normale (30 missions)</option><option value="80">Fine (80 missions)</option></select></label>
      <div class="row"><button type="button" class="primary" data-run>Simuler la mission</button><span class="muted small" data-status aria-live="polite"></span></div>
    </section>
  </div>
  <section class="card" data-out hidden>
    <div class="anom-kpis" data-kpis></div>
    <div class="table-wrap"><table class="t">
      <caption class="sr-only">Pertes vague par vague</caption>
      <thead><tr><th scope="col">Vague</th><th class="num" scope="col">Ennemi</th><th class="num" scope="col">Pertes moyennes</th><th class="num" scope="col">Sans perte</th><th scope="col">Vaisseaux perdus (moyenne)</th></tr></thead>
      <tbody data-waves></tbody>
    </table></div>
    <p class="small" data-final></p>
  </section>
  <p class="muted small">Une fois la mission acceptée, le jeu montre la composition de chaque vague : colle-la pour simuler exactement ta mission. Avant, le mode « Estimées » s'appuie sur un modèle tiré de vrais combats d'anomalie : une vague vaut un pourcentage fixe de la flotte envoyée, sa formation est tirée parmi celles observées, et tes pertes restent d'une vague à l'autre. Comme l'ennemi grandit avec ta flotte, c'est la composition et les technologies qui évitent les pertes, pas le nombre. Moteur de combat du simulateur du site, vérifié sur 282 combats réels (pertes totales à 2 % près). Rien n'est envoyé au serveur.</p>
</div>
<script src="<?= asset('js/calc.js') ?>" defer></script>
<script src="<?= asset('js/anomaly.js') ?>" defer></script>
