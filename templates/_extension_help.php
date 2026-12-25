<?php /** Aide commune : installer et mettre à jour l'extension (pages /extension, lien personnel, compte). */ ?>
<div data-tabs="pills" aria-label="Aide" style="margin-top:20px">
  <section class="card" id="installer" data-tab="Installer (première fois)">
    <div class="card-head"><h2>Installer (première fois)</h2></div>
    <p><strong>Chrome, Edge, Opera, Brave</strong></p>
    <ol>
      <li>Décompresse le fichier dans un dossier que tu gardes (par exemple <code>Documents/Radar</code>).</li>
      <li>Ouvre <code>chrome://extensions</code> (ou <code>edge://extensions</code>) et active le <em>Mode développeur</em>.</li>
      <li>Clique sur <em>Charger l'extension non empaquetée</em> et choisis ce dossier.</li>
      <li>Recharge la page du jeu : le bouton <strong>Radar</strong> apparaît en bas à droite, et un guide s'ouvre au premier lancement.</li>
    </ol>
    <p><strong>Firefox</strong></p>
    <ol>
      <li>Ouvre <code>about:debugging#/runtime/this-firefox</code>.</li>
      <li>Clique sur <em>Charger un module complémentaire temporaire</em> et choisis le fichier .zip.</li>
      <li>Firefox retire les modules temporaires à sa fermeture : recharge-le après chaque redémarrage, en attendant la version signée.</li>
    </ol>
  </section>
  <section class="card" id="mettre-a-jour" data-tab="Mettre à jour">
    <div class="card-head"><h2>Mettre à jour</h2></div>
    <p>Une extension installée de cette façon ne se met pas à jour toute seule. Pour être prévenu, active <em>Radar › Mise à jour › Vérifier chaque jour</em> : le bouton Radar affiche alors « Mise à jour ».</p>
    <ol>
      <li>Télécharge la nouvelle version (page Extension du site, ou « Mon compte › Extension »).</li>
      <li>Décompresse-la <strong>à la place</strong> de l'ancien dossier (remplace les fichiers).</li>
      <li>Dans <code>chrome://extensions</code>, clique sur <strong>↻</strong> (Recharger) sous Radar Galactique Companion, puis recharge la page du jeu.</li>
    </ol>
    <p class="muted small">Tes réglages, ta liste de cibles et ton jeton sont gardés : ils sont rangés par le navigateur, pas dans le dossier. Ne clique pas sur « Supprimer » : ça les effacerait.</p>
  </section>
</div>
