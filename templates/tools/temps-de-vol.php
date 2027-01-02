<?php use Radar\Core\View; ?>
<div class="crumbs"><a href="/outils<?= $u ? '?u=' . (int) $u['id'] : '' ?>">Outils</a> › <?= e($tool[0]) ?></div>
<div class="head"><div><h1><?= e($tool[0]) ?></h1><p class="muted"><?= e($tool[1]) ?></p></div></div>
<div class="sim3 fly" data-flight>
  <div class="sim3-bar">
    <div class="sim3-bar-l">
      <div class="seg-tabs fly-prof" role="group" aria-label="Profil utilisé pour le calcul">
        <button type="button" data-prof="me" aria-selected="true" title="Tes technologies, ta classe, ta flotte">🛡 Moi</button>
        <button type="button" data-prof="enemy" aria-selected="false" title="Technologies, classe et flotte de l'ennemi (rapport d'espionnage)">⚔ Ennemi <span data-enemy-name></span></button>
      </div>
      <span class="fly-clock" data-clock title="Heure de ton ordinateur, utilisée pour les heures d'arrivée et de retour"></span>
      <span class="fly-route" data-route></span>
    </div>
    <div class="sim3-bar-r">
      <button type="button" data-act="swap" title="Échanger le départ et l'arrivée">⇄ Inverser</button>
      <button type="button" data-act="clear">Vider la flotte</button>
      <button type="button" data-act="share" title="Copier le lien de ce calcul">🔗 Partager</button>
    </div>
  </div>

  <div class="sim3-grid">
    <section class="card">
      <h2 class="sim3-band">Trajet</h2>
      <div class="sim3-rows">
        <label class="field">Départ<input type="text" data-k="from" placeholder="1:100:8" value="1:100:8" spellcheck="false"></label>
        <label class="field">Arrivée<input type="text" data-k="to" placeholder="1:120:8" value="1:120:8" spellcheck="false"></label>
        <label class="field">Mission<select data-k="mission">
          <option value="war">Hostile (attaque, espionnage)</option>
          <option value="peace">Pacifique (transport, recyclage)</option>
          <option value="hold">Stationnement (expédition, allié)</option>
        </select></label>
        <label class="field">Heure de départ<input type="datetime-local" step="1" data-k="depart" title="Vide = maintenant"></label>
      </div>
      <p class="fly-dist small muted" data-dist></p>
      <h2 class="sim3-band">Flotte</h2>
      <div class="unit-grid" data-ships></div>
      <p class="fly-dist small muted" data-fleetsum></p>
    </section>

    <section class="card">
      <h2 class="sim3-band">Technologies et classe</h2>
      <div class="sim3-rows">
        <label class="field">Réacteur à combustion<input type="number" data-k="combustion" value="10" min="0" max="40" inputmode="numeric"></label>
        <label class="field">Réacteur à impulsion<input type="number" data-k="impulse" value="7" min="0" max="40" inputmode="numeric"></label>
        <label class="field">Propulsion hyperespace<input type="number" data-k="hyperspace" value="5" min="0" max="40" inputmode="numeric"></label>
        <label class="field">Technologie hyperespace (fret)<input type="number" data-k="hypertech" value="0" min="0" max="40" inputmode="numeric"></label>
        <label class="field">Classe<select data-k="cls">
          <option value="">Aucune, Explorateur</option>
          <option value="collector">Collecteur</option>
          <option value="general">Général</option>
        </select></label>
        <label class="field" data-show="collector general">Bonus de classe (%)<input type="number" data-k="clsPct" value="100" min="0" max="300" inputmode="numeric" title="100 % = bonus de base ; les formes de vie peuvent l'augmenter"></label>
        <label class="field" data-show="general">Réduction de deutérium (%)<input type="number" data-k="genFuel" value="25" min="0" max="50" inputmode="numeric" title="Général : 25 % de base, jusqu'à 50 % avec les formes de vie"></label>
        <label class="field">Classe d'alliance<select data-k="ally">
          <option value="">Aucune</option>
          <option value="trader">Marchands (+10 % transporteurs)</option>
          <option value="warrior">Guerriers (+10 % vers un membre)</option>
        </select></label>
      </div>
      <details class="sim2-more">
        <summary>Bonus des formes de vie, vitesse imposée</summary>
        <div class="sim3-rows">
          <label class="field">Vitesse (% pour tous)<input type="number" data-k="lfSpeed" value="0" min="0" max="500" step="0.01" inputmode="decimal"></label>
          <label class="field">Fret (% pour tous)<input type="number" data-k="lfCargo" value="0" min="0" max="500" step="0.01" inputmode="decimal"></label>
          <label class="field">Consommation (−% pour tous)<input type="number" data-k="lfFuel" value="0" min="0" max="90" step="0.01" inputmode="decimal"></label>
          <label class="field">Vitesse de la flotte imposée<input type="number" data-k="forceSpeed" min="0" placeholder="calculée" inputmode="numeric"></label>
        </div>
        <p class="small muted">Valeurs de la fiche « Bonus » du jeu. Elles s'ajoutent aux propulsions, comme dans le jeu.</p>
      </details>
    </section>

    <aside class="sim3-aside">
      <section class="card sim3-box fly-spy">
        <h2 class="sim3-band">Rapport d'espionnage de l'ennemi</h2>
        <p class="small muted">Remplit le profil « Ennemi » : propulsions, technologie hyperespace, classe, flotte et planète de départ. Tes propres réglages restent dans « Moi ».</p>
        <textarea data-spy-text rows="3" spellcheck="false" placeholder="Rapport copié depuis le jeu, ou sa clé API sr-…"></textarea>
        <label class="check"><input type="checkbox" data-spy-ships checked> Prendre aussi ses vaisseaux</label>
        <div class="row"><button type="button" data-spy-read>Lire le rapport</button><button type="button" class="btn ghost" data-spy-reset title="Vide le rapport et remet le profil Ennemi à zéro (tes réglages « Moi » restent)">Vider</button><span class="small muted" data-spy-out></span></div>
      </section>
      <section class="card sim3-box">
        <h2 class="sim3-band">Univers</h2>
        <div class="sim3-rows">
          <?= View::partial('tools/_uni', ['universes' => $universes, 'u' => $u]) ?>
        </div>
        <p class="fly-dist small muted" data-unisum></p>
      </section>
      <section class="card sim3-box">
        <h2 class="sim3-band">Vaisseaux</h2>
        <div class="fly-speeds" data-shipspeeds></div>
      </section>
    </aside>
  </div>

  <section class="card fly-out">
    <div class="fly-tabs seg-tabs" role="tablist" data-ftabs>
      <button type="button" role="tab" data-ftab="enemy" aria-selected="false">⚔ Flotte ennemie</button>
      <button type="button" role="tab" data-ftab="speeds" aria-selected="true">Vitesses</button>
      <button type="button" role="tab" data-ftab="arrive" aria-selected="false">Arriver à une heure</button>
      <button type="button" role="tab" data-ftab="save" aria-selected="false">Fleetsave : revenir à une heure</button>
      <button type="button" role="tab" data-ftab="recall" aria-selected="false">Rappel</button>
    </div>
    <div class="fly-panel" data-fpanel="enemy" hidden>
      <p class="small muted">Une flotte ennemie arrive (ou est arrivée) : avec son départ (sa planète) et ta planète en arrivée, Radar retrouve sa vitesse, l'heure où elle est partie et <b>l'heure où elle sera de retour chez lui</b>.</p>
      <div class="fly-inline">
        <label class="field">Arrivée de sa flotte<input type="datetime-local" step="1" data-k="enArr"></label>
        <label class="field">Vue pour la première fois à<input type="datetime-local" step="1" data-k="enSeen" title="Heure où elle est apparue dans ta liste des événements (= son départ, à quelques secondes près). Facultatif."></label>
        <label class="field">Retour ralenti par (s)<input type="number" data-k="enStay" value="0" min="0" max="86400" inputmode="numeric" title="Temps passé sur place : 0 pour une attaque, durée de stationnement sinon"></label>
      </div>
      <div data-out-enemy></div>
    </div>
    <div class="fly-panel" data-fpanel="speeds"></div>
    <div class="fly-panel" data-fpanel="arrive" hidden>
      <div class="fly-inline">
        <label class="field">Arrivée voulue<input type="datetime-local" step="1" data-k="wantArr"></label>
      </div>
      <div data-out-arrive></div>
    </div>
    <div class="fly-panel" data-fpanel="save" hidden>
      <div class="fly-inline">
        <label class="field">Retour voulu<input type="datetime-local" step="1" data-k="wantRet"></label>
        <label class="field">Tolérance (min)<input type="number" data-k="tol" value="5" min="0" max="240" inputmode="numeric"></label>
        <label class="field">Chercher<select data-k="scope">
          <option value="all">Partout</option>
          <option value="sys">Dans ma galaxie</option>
          <option value="pos">Dans mon système</option>
        </select></label>
      </div>
      <div data-out-save></div>
    </div>
    <div class="fly-panel" data-fpanel="recall" hidden>
      <div class="fly-inline">
        <label class="field">Rappel à<input type="datetime-local" step="1" data-k="recallAt"></label>
        <label class="field">ou retour voulu<input type="datetime-local" step="1" data-k="recallRet"></label>
      </div>
      <div data-out-recall></div>
    </div>
  </section>
  <p class="small muted">Heures calculées sur l'horloge de ton ordinateur : si elle diffère de celle du jeu, compare avec l'heure affichée en haut du jeu. Formules du jeu (propulsions, classe, alliance, formes de vie), consommation selon l'univers.</p>
</div>
<script src="<?= asset('js/calc.js') ?>" defer></script>
<script src="<?= asset('js/report.js') ?>" defer></script>
<script src="<?= asset('js/flight.js') ?>" defer></script>
