<?php use Radar\Core\View; ?>
<?= View::partial('tools/_head', ['tool' => $tool, 'u' => $u]) ?>
<div class="anom" data-anom data-calc="<?= asset('js/calc.js') ?>" data-worker="<?= asset('js/anomaly-worker.js') ?>">
  <div class="anom-layout">
    <!-- Ta flotte -->
    <section class="card anom-card" data-fleet-card>
      <header class="anom-head">
        <h2><span class="anom-step">1</span>Ta flotte envoyée</h2>
        <button type="button" class="btn ghost small" data-api-toggle aria-expanded="false">Coller l'API</button>
      </header>
      <div class="anom-apibox" data-api-box hidden>
        <textarea data-myapi rows="3" spellcheck="false" placeholder='Export API de ta flotte : {"coords":"…","researches":{…},"ships":{…}}' aria-label="Export API de ta flotte"></textarea>
        <span class="muted small" data-myapi-out aria-live="polite"></span>
      </div>
      <div class="anom-ships" data-ships></div>
      <div class="anom-row3">
        <label class="anom-f"><span>Armes</span><span class="anom-pct"><input type="number" data-k="mw" value="240" min="0" max="600" step="10"><i>%</i></span></label>
        <label class="anom-f"><span>Bouclier</span><span class="anom-pct"><input type="number" data-k="ms" value="230" min="0" max="600" step="10"><i>%</i></span></label>
        <label class="anom-f"><span>Coque</span><span class="anom-pct"><input type="number" data-k="ma" value="260" min="0" max="600" step="10"><i>%</i></span></label>
      </div>
      <p class="muted small anom-hint">Pourcentages du rapport de combat (technologies + bonus).</p>
    </section>

    <!-- La mission -->
    <section class="card anom-card">
      <header class="anom-head">
        <h2><span class="anom-step">2</span>Les vagues ennemies</h2>
        <div class="seg-tabs anom-mode" role="group" aria-label="Vagues ennemies">
          <button type="button" data-mode="known">Connues</button>
          <button type="button" data-mode="est">Estimées</button>
        </div>
        <input type="hidden" data-k="mode" value="known">
      </header>

      <div data-known>
        <div class="anom-extbar" data-extbar hidden>
          <span class="anom-extok" aria-hidden="true">✓</span>
          <span data-extsum></span>
          <button type="button" class="btn ghost small" data-extedit>Modifier</button>
        </div>
        <label class="anom-f anom-paste"><span>Exports API des vagues (un bloc par vague), ou le texte de la mission acceptée</span>
          <textarea data-k="paste" rows="7" spellcheck="false" placeholder="{&quot;coords&quot;:&quot;5:65:11&quot;,&quot;researches&quot;:{…},&quot;ships&quot;:{…}}&#10;&#10;{…}&#10;&#10;ou : Vague 1 · Chasseur léger 6.373 · Croiseur 1.601 …"></textarea></label>
        <p class="anom-parsed" data-parsed aria-live="polite"></p>
      </div>

      <div data-est hidden>
        <div class="anom-row3">
          <label class="anom-f anom-span2"><span>Type de mission</span><select data-k="mission"></select></label>
          <label class="anom-f"><span>Vagues</span><input type="number" data-k="waves" value="10" min="1" max="20"></label>
        </div>
        <label class="anom-f"><span>Force d'une vague</span><span class="anom-pct"><input type="number" data-k="ratio" value="2.9" min="0.1" max="50" step="0.1"><i>% de ta flotte</i></span></label>
      </div>

      <div class="anom-sub" data-etech>
        <span class="anom-subt">Technologies ennemies <small class="muted" data-etech-note></small></span>
        <div class="anom-row3">
          <label class="anom-f"><span>Armes</span><span class="anom-pct"><input type="number" data-k="ew" value="250" min="0" max="600" step="10"><i>%</i></span></label>
          <label class="anom-f"><span>Bouclier</span><span class="anom-pct"><input type="number" data-k="es" value="240" min="0" max="600" step="10"><i>%</i></span></label>
          <label class="anom-f"><span>Coque</span><span class="anom-pct"><input type="number" data-k="ea" value="290" min="0" max="600" step="10"><i>%</i></span></label>
        </div>
      </div>

      <footer class="anom-foot" data-est>
        <label class="anom-f"><span>Précision</span>
          <select data-k="trials"><option value="10">Rapide · 10 missions</option><option value="30" selected>Normale · 30 missions</option><option value="80">Fine · 80 missions</option></select></label>
        <button type="button" class="primary anom-go" data-run>Simuler la mission</button>
      </footer>
      <p class="muted small" data-status aria-live="polite"></p>
    </section>
  </div>

  <!-- Vagues connues : le même simulateur que dans le jeu -->
  <div class="anom-inline" data-inline-sim hidden></div>
  <section class="card anom-out" data-out hidden>
    <div class="anom-kpis" data-kpis></div>
    <div class="table-wrap"><table class="t">
      <caption class="sr-only">Pertes vague par vague</caption>
      <thead><tr><th scope="col">Vague</th><th class="num" scope="col">Ennemi</th><th class="num" scope="col">Pertes moyennes</th><th class="num" scope="col">Sans perte</th><th scope="col">Vaisseaux perdus (moyenne)</th></tr></thead>
      <tbody data-waves></tbody>
    </table></div>
    <p class="small" data-final></p>
  </section>
  <p class="muted small">Une fois la mission acceptée, le jeu montre la composition de chaque vague : colle-la pour simuler exactement ta mission. Avant, le mode « Estimées » s'appuie sur un modèle tiré de vrais combats d'anomalie : une vague vaut un pourcentage fixe de la flotte envoyée, sa formation est tirée parmi celles observées, et tes pertes restent d'une vague à l'autre. Moteur de combat du simulateur du site, vérifié sur 282 combats réels (pertes totales à 2 % près). Rien n'est envoyé au serveur.</p>
</div>
<script src="<?= asset('js/calc.js') ?>" defer></script>
<script src="<?= asset('js/shipicons.js') ?>" defer></script>
<script src="<?= asset('js/anomsim.js') ?>" defer></script>
<script src="<?= asset('js/anomaly.js') ?>" defer></script>
