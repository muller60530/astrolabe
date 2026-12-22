<?php use Radar\Core\View; ?>
<?= View::partial('tools/_head', ['tool' => $tool, 'u' => $u]) ?>
<div class="cv cv2" data-converter>
  <section class="card cv2-in">
    <div class="cv2-in-row">
      <textarea data-cv="text" rows="2" spellcheck="false" placeholder="Colle la clé API du combat (cr-fr-…), ou le texte du rapport (Ctrl+A, Ctrl+C dans le jeu). Depuis le jeu, le bouton « Convertir » de l'extension remplit tout seul."></textarea>
      <div class="cv2-in-acts">
        <button type="button" data-cv="example">Exemple</button>
        <button type="button" data-cv="from-sim" hidden>Dernière simulation</button>
        <button type="button" data-cv="clear">Effacer</button>
      </div>
    </div>
    <div class="cv-warn" data-cv="warnings" hidden></div>
  </section>

  <div class="cv2-main">
    <section class="card cv2-preview" data-cv="out" hidden>
      <div class="cv2-bar">
        <div class="seg-tabs" role="tablist">
          <button type="button" role="tab" data-fmt="image" aria-selected="true">Image</button>
          <button type="button" role="tab" data-fmt="discord" aria-selected="false">Discord</button>
          <button type="button" role="tab" data-fmt="bbcode" aria-selected="false">Forum</button>
          <button type="button" role="tab" data-fmt="text" aria-selected="false">Texte</button>
        </div>
        <div class="row">
          <button type="button" class="primary" data-cv="copy">Copier</button>
          <button type="button" data-cv="download" hidden>Télécharger</button>
          <a class="btn" data-cv="to-sim" href="/outils/simulateur">Simuler</a>
        </div>
      </div>
      <pre class="out cv-pre" data-cv="pre" translate="no" hidden></pre>
      <div class="cv-img" data-cv="img"><canvas data-cv="canvas" aria-label="Aperçu de l'image du combat"></canvas></div>
      <span class="muted small" data-cv="count"></span>
    </section>

    <aside class="cv2-side">
      <section class="card cv2-recap" data-cv="recap" hidden></section>

      <section class="card stack" data-cv="opts" hidden>
        <h2 class="cv2-h">Design</h2>
        <div class="cv-skins" role="radiogroup" aria-label="Design" data-cv="skins"></div>
        <div class="cv2-grid">
          <label class="field">Disposition<select data-o="layout"><option value="full">Complète</option><option value="losses">Pertes seulement</option><option value="summary">Résumé</option></select></label>
          <label class="field">Langue<select data-o="lang"><option value="fr">Français</option><option value="en">English</option><option value="de">Deutsch</option><option value="es">Español</option></select></label>
        </div>
        <div class="cv2-checks">
          <label class="check"><input type="checkbox" data-o="showBalance" checked> Bilan</label>
          <label class="check"><input type="checkbox" data-o="hideCoords"> Masquer les coordonnées</label>
          <label class="check"><input type="checkbox" data-o="hideTech"> Masquer les technologies</label>
          <label class="check"><input type="checkbox" data-o="anonymize"> Masquer les pseudos</label>
        </div>
        <details class="cv2-more">
          <summary>Calculs : univers, recyclage, fret</summary>
          <div class="cv2-grid">
            <?= View::partial('tools/_uni', ['universes' => $universes, 'u' => $u]) ?>
            <label class="field">Débris recyclés par<select data-o="recycler"><option value="attacker">l'attaquant</option><option value="defender">le défenseur</option><option value="none">personne</option></select></label>
            <label class="field">Deutérium du trajet<input type="number" data-o="fuel" min="0" value="0" inputmode="numeric"></label>
            <label class="field">Technologie hyperespace<input type="number" data-o="hyperTech" min="0" max="40" value="0" inputmode="numeric"></label>
            <label class="field">Fret des recycleurs (+ %)<input type="number" data-o="cargoRec" min="0" step="any" value="0" inputmode="decimal"></label>
            <label class="field">Fret des faucheurs (+ %)<input type="number" data-o="cargoReap" min="0" step="any" value="0" inputmode="decimal"></label>
          </div>
          <p class="muted small">Depuis le jeu, l'extension remplit ton niveau d'hyperespace et tes bonus de fret.</p>
        </details>
        <label class="field">Commentaire<textarea data-o="notes" rows="2" maxlength="500" placeholder="Facultatif"></textarea></label>
      </section>

      <section class="card stack" data-cv="save" hidden>
        <h2 class="cv2-h">Partager</h2>
        <label class="field">Titre<input type="text" data-cv="title" maxlength="120"></label>
        <label class="field">Visibilité<select data-cv="public"><option value="0">Seulement avec le lien</option><option value="1">Public (liste des rapports)</option></select></label>
        <div class="row"><button type="button" class="primary" data-cv="share">Obtenir le lien</button><span class="small" data-cv="share-out"></span></div>
        <p class="muted small">Enregistré tel qu'affiché : un pseudo masqué n'est pas envoyé.</p>
        <div data-cv="mine"></div>
      </section>
    </aside>
  </div>

  <details class="card stack cv2-edit" data-cv="edit" hidden>
    <summary><strong>Corriger les données lues</strong> <span class="muted small">camps, vaisseaux, butin, débris</span></summary>
    <div class="cv-sides" data-cv="sides"></div>
    <div class="fields cv-summary">
      <label class="field">Issue<select data-b="winner"><option value="">Déduite des pertes</option><option value="attacker">Victoire de l'attaquant</option><option value="defender">Victoire du défenseur</option><option value="draw">Match nul</option></select></label>
      <label class="field">Tours<input type="number" data-b="rounds" min="0" max="6"></label>
      <label class="field">Butin métal<input type="number" data-b="loot.metal" min="0" inputmode="numeric"></label>
      <label class="field">Butin cristal<input type="number" data-b="loot.crystal" min="0" inputmode="numeric"></label>
      <label class="field">Butin deutérium<input type="number" data-b="loot.deuterium" min="0" inputmode="numeric"></label>
      <label class="field">Butin (% de la cible)<input type="number" data-b="lootPct" min="0" max="100" placeholder="50"></label>
      <label class="field">Débris métal<input type="number" data-b="debris.metal" min="0" placeholder="calculé" inputmode="numeric"></label>
      <label class="field">Débris cristal<input type="number" data-b="debris.crystal" min="0" placeholder="calculé" inputmode="numeric"></label>
      <label class="field">Chance de lune (%)<input type="number" data-b="moonChance" min="0" max="100" placeholder="calculée"></label>
      <label class="field check"><input type="checkbox" data-b="moonCreated"> Une lune s'est formée</label>
    </div>
  </details>
</div>
<?php if (\Radar\Core\Session::user()): ?><input type="hidden" name="_csrf" value="<?= e(\Radar\Core\Csrf::token()) ?>"><?php endif; ?>
<script src="<?= asset('js/calc.js') ?>" defer></script>
<script src="<?= asset('js/report.js') ?>" defer></script>
<script src="<?= asset('js/converter.js') ?>" defer></script>
