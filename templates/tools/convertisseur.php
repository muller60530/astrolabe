<?php use Radar\Core\View; ?>
<div class="crumbs"><a href="/outils<?= $u ? '?u=' . (int) $u['id'] : '' ?>">Outils</a> › <?= e($tool[0]) ?></div>
<div class="cv cv2 cv3" data-converter>
  <header class="cv3-hero">
    <span class="cv3-badge"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2M9.5 17.5 21 6V3h-3L6.5 14.5M11 19l-6-6M8 16l-4 4M5 21l-2-2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>Analyse de combat</span>
    <div class="cv3-hero-t"><h1><?= e($tool[0]) ?></h1><p><?= e($tool[1]) ?></p></div>
  </header>

  <section class="card cv3-in">
    <div class="cv3-in-head"><label for="cv-text" class="cv3-lbl">Rapport de combat</label><span class="muted small">Clé API (cr-fr-…) ou texte du rapport</span></div>
    <div class="cv3-field">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="8" cy="15" r="4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="m10.8 12.2 8.7-8.7M16 7l2.5 2.5M18.5 4.5 21 7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
      <textarea id="cv-text" data-cv="text" rows="1" spellcheck="false" placeholder="cr-fr-285-a1b2c3d4…  ou Ctrl+A, Ctrl+C sur le rapport dans le jeu, puis Ctrl+V ici"></textarea>
    </div>
    <div class="cv3-acts">
      <button type="button" data-cv="paste"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="4" width="12" height="17" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M9 4h6v3H9z" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>Coller</button>
      <button type="button" data-cv="example">Exemple</button>
      <button type="button" data-cv="from-sim" hidden>Dernière simulation</button>
      <button type="button" class="ghost" data-cv="clear">Effacer</button>
    </div>
    <div class="cv-warn" data-cv="warnings" hidden></div>
  </section>

  <section class="cv3-empty" data-cv="empty">
    <h2>Trois étapes</h2>
    <ol class="cv3-steps">
      <li><b>1</b><div><strong>Ouvre le rapport de combat</strong><p>Dans la messagerie du jeu, survole la zone « API » du rapport et copie la clé. Le texte complet du rapport marche aussi.</p></div></li>
      <li><b>2</b><div><strong>Colle-le ci-dessus</strong><p>La lecture est immédiate : camps, pertes, butin, débris et chance de lune. Les rapports de recyclage se collent à la suite.</p></div></li>
      <li><b>3</b><div><strong>Choisis le rendu et partage</strong><p>Image, Discord, forum ou texte, avec un design au choix. Un lien de partage garde le rapport en ligne.</p></div></li>
    </ol>
    <p class="cv3-empty-cta"><button type="button" class="primary" data-cv="example2">Essayer avec un exemple</button> <span class="muted small">Depuis le jeu, le bouton « Convertir » de l'extension remplit tout seul.</span></p>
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

    <aside class="cv2-side cv3-side card" data-cv="tabs" hidden>
      <div class="cv3-tabs" role="tablist">
        <button type="button" role="tab" data-tab="sum" aria-selected="true">Bilan</button>
        <button type="button" role="tab" data-tab="set" aria-selected="false">Réglages</button>
        <button type="button" role="tab" data-tab="links" aria-selected="false">Rapports <span class="cv3-count" data-cv="links-n" hidden></span></button>
        <button type="button" role="tab" data-tab="share" aria-selected="false">Partager</button>
      </div>
      <section class="cv2-recap cv3-pane is-on" data-pane="sum" data-cv="recap" hidden></section>
    <section class="cv3-opts cv3-pane" data-pane="set" data-cv="opts" hidden>
      <div class="cv3-set">
        <label class="field">Débris recyclés par<select data-o="recycler"><option value="attacker">l'attaquant</option><option value="defender">le défenseur</option><option value="none">personne</option><option value="reports">selon les rapports de recyclage</option></select></label>
        <label class="field">Disposition<select data-o="layout"><option value="full">Complète</option><option value="losses">Pertes seulement</option><option value="summary">Résumé</option></select></label>
        <label class="field">Langue du rendu<select data-o="lang"><option value="fr">Français</option><option value="en">English</option><option value="de">Deutsch</option><option value="es">Español</option></select></label>
        <label class="field cv3-note">Commentaire<input type="text" data-o="notes" maxlength="500" placeholder="Facultatif, affiché sous le rapport"></label>
      </div>
      <div class="cv3-block">
        <div class="cv3-bh"><h2 class="cv2-h">Titre du rapport</h2><button type="button" class="cv3-legend-btn" data-cv="legend-btn" aria-expanded="false">Légende</button></div>
        <input type="text" class="cv3-tpl" data-o="titleTpl" maxlength="160" placeholder="Vide : « Attaquant contre Défenseur »" spellcheck="false">
        <div class="cv3-legend" data-cv="legend" hidden>
          <code>{{att}}</code> attaquant · <code>{{def}}</code> défenseur · <code>{{td}}</code> pertes totales · <code>{{tda}}</code> pertes attaquant · <code>{{tdd}}</code> pertes défenseur ·
          <code>{{loot}}</code> butin · <code>{{debris}}</code> débris · <code>{{gain}}</code> bilan attaquant · <code>{{gaind}}</code> bilan défenseur · <code>{{coords}}</code> · <code>{{date}}</code> · <code>{{moon}}</code> · <code>{{rounds}}</code>
        </div>
        <div class="cv3-tplbar"><span class="muted small">Modèles</span>
          <button type="button" data-tpl="[TOT: {{td}}] {{att}} vs. {{def}} (A: {{tda}}, D: {{tdd}})">Classique</button>
          <button type="button" data-tpl="{{att}} vs {{def}} · {{td}}">Compact</button>
          <button type="button" data-tpl="{{att}} vs {{def}} · bilan {{gain}}">Profit</button>
          <button type="button" data-tpl="Raid {{coords}} · butin {{loot}}">Raid</button>
          <button type="button" data-tpl="">Aucun</button>
        </div>
        <p class="cv3-tplprev" data-cv="tplprev"></p>
      </div>
      <div class="cv3-block">
        <div class="cv3-bh"><h2 class="cv2-h">Design de l'image</h2></div>
        <div class="cv-skins cv3-skins" role="radiogroup" aria-label="Design" data-cv="skins"></div>
      </div>
      <div class="cv3-block">
        <div class="cv3-bh"><h2 class="cv2-h">Options</h2><span class="cv3-mini"><button type="button" data-cv="all">Tout</button><button type="button" data-cv="none">Aucun</button></span></div>
        <div class="cv3-toggles">
          <label class="cv3-tg"><input type="checkbox" data-o="advanced" checked><span>Résumé avancé</span></label>
          <label class="cv3-tg"><input type="checkbox" data-o="showBalance" checked><span>Afficher le bilan</span></label>
          <label class="cv3-tg"><input type="checkbox" data-o="showMoon" checked><span>Afficher la chance de lune</span></label>
          <label class="cv3-tg"><input type="checkbox" data-o="showTags" checked><span>Afficher les tags d'alliance</span></label>
          <label class="cv3-tg"><input type="checkbox" data-o="merge" checked><span>Fusionner les flottes d'un même joueur</span></label>
          <label class="cv3-tg"><input type="checkbox" data-o="autoFuel"><span>Calculer le deutérium du trajet</span></label>
          <label class="cv3-tg"><input type="checkbox" data-o="hideTime"><span>Masquer l'heure</span></label>
          <label class="cv3-tg"><input type="checkbox" data-o="hideCoords"><span>Masquer les coordonnées</span></label>
          <label class="cv3-tg"><input type="checkbox" data-o="hideTech"><span>Masquer les technologies</span></label>
          <label class="cv3-tg"><input type="checkbox" data-o="anonymize"><span>Masquer les pseudos</span></label>
        </div>
      </div>
      <details class="cv2-more cv3-block">
        <summary>Calculs : univers, trajet, recyclage, fret</summary>
        <div class="cv3-set">
          <?= View::partial('tools/_uni', ['universes' => $universes, 'u' => $u]) ?>
          <label class="field">Deutérium du trajet (à ajouter)<input type="number" data-o="fuel" min="0" value="0" inputmode="numeric"></label>
          <label class="field">Vitesse de la flotte<select data-o="speedPct"><?php for ($v = 100; $v >= 10; $v -= 10): ?><option value="<?= $v ?>"><?= $v ?> %</option><?php endfor; ?></select></label>
          <label class="field">Réacteur à combustion<input type="number" data-o="combustion" min="0" max="40" value="0" inputmode="numeric"></label>
          <label class="field">Réacteur à impulsion<input type="number" data-o="impulse" min="0" max="40" value="0" inputmode="numeric"></label>
          <label class="field">Propulsion hyperespace<input type="number" data-o="hyperdrive" min="0" max="40" value="0" inputmode="numeric"></label>
          <label class="field">Technologie hyperespace<input type="number" data-o="hyperTech" min="0" max="40" value="0" inputmode="numeric"></label>
          <label class="field">Fret des recycleurs (+ %)<input type="number" data-o="cargoRec" min="0" step="any" value="0" inputmode="decimal"></label>
          <label class="field">Fret des faucheurs (+ %)<input type="number" data-o="cargoReap" min="0" step="any" value="0" inputmode="decimal"></label>
        </div>
        <p class="muted small">Depuis le jeu, l'extension remplit ton niveau d'hyperespace et tes bonus de fret.</p>
      </details>
    </section>

      <section class="cv3-pane cv3-links" data-pane="links" data-cv="links" hidden>
        <p class="muted small cv3-links-intro">Ajoute les autres rapports du même combat : colle une clé (ou plusieurs) puis Entrée. Les raids suivants acceptent aussi le texte du rapport.</p>
        <div class="cv3-lk" data-link="recA"><h3>Attaquants · recyclages</h3><input type="text" placeholder="rr-fr-…" spellcheck="false"><ul></ul></div>
        <div class="cv3-lk" data-link="mis"><h3>Attaquants · missiles</h3><input type="text" placeholder="mr-fr-…" spellcheck="false"><ul></ul></div>
        <div class="cv3-lk" data-link="raid"><h3>Attaquants · raids suivants</h3><textarea rows="1" placeholder="cr-fr-… ou texte du rapport" spellcheck="false"></textarea><ul></ul></div>
        <div class="cv3-lk" data-link="recD"><h3>Défenseurs · recyclages</h3><input type="text" placeholder="rr-fr-…" spellcheck="false"><ul></ul></div>
      </section>
      <section class="stack cv3-pane cv3-share" data-pane="share" data-cv="save" hidden>
        <h2 class="cv2-h">Partager</h2>
        <label class="field">Titre<input type="text" data-cv="title" maxlength="120"></label>
        <label class="field">Visibilité<select data-cv="public"><option value="0">Seulement avec le lien</option><option value="1">Public (liste des rapports)</option></select></label>
        <div class="row"><button type="button" class="primary" data-cv="share">Obtenir le lien</button><span class="small" data-cv="share-out"></span></div>
        <p class="muted small">Enregistré tel qu'affiché : un pseudo masqué n'est pas envoyé.</p>
        <div class="cv3-dpub">
          <h3 class="cv2-h">Publier sur Discord</h3>
          <?php if (!empty($discord)): ?>
            <div class="row"><select data-cv="dchan" aria-label="Salon Discord"><?php foreach ($discord as $c): ?><option value="<?= (int) $c['id'] ?>"><?= e($c['label']) ?></option><?php endforeach; ?></select>
            <button type="button" data-cv="dpub">Publier</button></div>
            <span class="small" data-cv="dpub-out"></span>
          <?php elseif (\Radar\Core\Session::user()): ?>
            <p class="small muted"><a href="/discord/bot/ajouter?pour=compte">Ajoute le bot Radar Galactique</a> à ton serveur : le rapport y sera publié avec son image en un clic.</p>
          <?php else: ?>
            <p class="small muted"><a href="/connexion?retour=/outils/convertisseur">Connecte-toi</a> pour publier dans ton salon Discord avec le bot.</p>
          <?php endif; ?>
        </div>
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
