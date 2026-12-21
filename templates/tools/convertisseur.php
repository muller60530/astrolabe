<?php use Radar\Core\View; ?>
<?= View::partial('tools/_head', ['tool' => $tool, 'u' => $u]) ?>
<div class="cv" data-converter>
  <section class="card stack cv-in">
    <div class="cv-in-head">
      <h2>1. Colle ton rapport</h2>
      <div class="row">
        <button type="button" data-cv="example">Exemple</button>
        <button type="button" data-cv="from-sim" hidden>Dernière simulation</button>
        <button type="button" data-cv="clear">Effacer</button>
      </div>
    </div>
    <textarea data-cv="text" rows="9" spellcheck="false" placeholder="Colle la clé API du combat (cr-fr-…) et, si tu veux, celles des recyclages (rr-fr-…). Ou le texte du rapport : ouvre-le dans OGame, sélectionne tout (Ctrl+A), copie (Ctrl+C) et colle ici."></textarea>
    <p class="muted small">Les clés API se trouvent sous le bouton « API » d'un rapport dans le jeu. Tu peux en coller plusieurs : le combat, puis les recyclages qui ont suivi. Un texte collé est lu dans ton navigateur et n'est envoyé nulle part. Français, anglais, allemand et espagnol sont reconnus. Tu peux aussi écrire une simple liste sous chaque camp, par exemple « Attaquant Pseudo [1:2:3] » puis « Faucheur 1200 ».</p>
    <div class="cv-warn" data-cv="warnings" hidden></div>
  </section>

  <section class="card stack" data-cv="edit" hidden>
    <div class="cv-in-head"><h2>2. Vérifie ce que j'ai lu</h2><span class="muted small">Tout est modifiable.</span></div>
    <div class="cv-sides" data-cv="sides"></div>
    <div class="fields cv-summary">
      <label class="field">Issue<select data-b="winner"><option value="">Déduite des pertes</option><option value="attacker">Victoire de l'attaquant</option><option value="defender">Victoire du défenseur</option><option value="draw">Match nul</option></select></label>
      <label class="field">Tours<input type="number" data-b="rounds" min="0" max="6"></label>
      <label class="field">Butin métal<input type="number" data-b="loot.metal" min="0" inputmode="numeric"></label>
      <label class="field">Butin cristal<input type="number" data-b="loot.crystal" min="0" inputmode="numeric"></label>
      <label class="field">Butin deutérium<input type="number" data-b="loot.deuterium" min="0" inputmode="numeric"></label>
      <label class="field">Débris métal<input type="number" data-b="debris.metal" min="0" placeholder="calculé" inputmode="numeric"></label>
      <label class="field">Débris cristal<input type="number" data-b="debris.crystal" min="0" placeholder="calculé" inputmode="numeric"></label>
      <label class="field">Chance de lune (%)<input type="number" data-b="moonChance" min="0" max="100" placeholder="calculée"></label>
      <label class="field check"><input type="checkbox" data-b="moonCreated"> Une lune s'est formée</label>
    </div>
  </section>

  <section class="card stack" data-cv="opts" hidden>
    <div class="cv-in-head"><h2>3. Présentation</h2></div>
    <div class="cv-skins" role="radiogroup" aria-label="Design" data-cv="skins"></div>
    <div class="fields">
      <label class="field">Disposition<select data-o="layout"><option value="full">Complète</option><option value="losses">Pertes seulement</option><option value="summary">Résumé</option></select></label>
      <label class="field">Langue du rapport<select data-o="lang"><option value="fr">Français</option><option value="en">English</option><option value="de">Deutsch</option><option value="es">Español</option></select></label>
      <?= View::partial('tools/_uni', ['universes' => $universes, 'u' => $u]) ?>
      <label class="field">Champ de débris recyclé par<select data-o="recycler"><option value="attacker">l'attaquant</option><option value="defender">le défenseur</option><option value="none">personne</option></select></label>
      <label class="field">Deutérium du trajet<input type="number" data-o="fuel" min="0" value="0" inputmode="numeric"></label>
    </div>
    <div class="row cv-checks">
      <label class="check"><input type="checkbox" data-o="hideCoords"> Masquer les coordonnées</label>
      <label class="check"><input type="checkbox" data-o="hideTech"> Masquer les technologies</label>
      <label class="check"><input type="checkbox" data-o="anonymize"> Masquer les pseudos</label>
      <label class="check"><input type="checkbox" data-o="showBalance" checked> Afficher le bilan</label>
    </div>
    <label class="field">Commentaire (facultatif)<textarea data-o="notes" rows="2" maxlength="500"></textarea></label>
  </section>

  <section class="card stack" data-cv="out" hidden>
    <div class="cv-in-head">
      <h2>4. Copie et partage</h2>
      <div class="seg-tabs" role="tablist">
        <button type="button" role="tab" data-fmt="discord" aria-selected="true">Discord</button>
        <button type="button" role="tab" data-fmt="bbcode" aria-selected="false">Forum</button>
        <button type="button" role="tab" data-fmt="text" aria-selected="false">Texte</button>
        <button type="button" role="tab" data-fmt="image" aria-selected="false">Image</button>
      </div>
    </div>
    <pre class="out cv-pre" data-cv="pre" translate="no"></pre>
    <div class="cv-img" data-cv="img" hidden><canvas data-cv="canvas" aria-label="Aperçu de l'image du combat"></canvas></div>
    <div class="row">
      <button type="button" class="primary" data-cv="copy">Copier</button>
      <button type="button" data-cv="download" hidden>Télécharger l'image</button>
      <a class="btn" data-cv="to-sim" href="/outils/simulateur">Rejouer dans le simulateur</a>
      <span class="muted small" data-cv="count"></span>
    </div>
  </section>

  <section class="card stack" data-cv="save" hidden>
    <div class="cv-in-head"><h2>5. Enregistrer et partager</h2></div>
    <p class="muted small">Le combat est enregistré tel qu'il s'affiche, avec les options de masquage choisies plus haut : un pseudo masqué n'est pas envoyé. Tu obtiens un lien avec un aperçu qui s'affiche dans Discord.</p>
    <div class="fields">
      <label class="field">Titre<input type="text" data-cv="title" maxlength="120"></label>
      <label class="field">Visibilité<select data-cv="public"><option value="0">Seulement avec le lien</option><option value="1">Public (liste des rapports)</option></select></label>
    </div>
    <div class="row"><button type="button" class="primary" data-cv="share">Enregistrer et obtenir le lien</button><span class="small" data-cv="share-out"></span></div>
    <div data-cv="mine"></div>
  </section>
</div>
<?php if (\Radar\Core\Session::user()): ?><input type="hidden" name="_csrf" value="<?= e(\Radar\Core\Csrf::token()) ?>"><?php endif; ?>
<script src="<?= asset('js/calc.js') ?>" defer></script>
<script src="<?= asset('js/report.js') ?>" defer></script>
<script src="<?= asset('js/converter.js') ?>" defer></script>
