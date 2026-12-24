<?php
/** @var array $d @var array $files @var ?array $user @var bool $allowed */
$kb = fn (int $b) => nf(round($b / 1024)) . ' Ko';
?>
<div class="head"><div>
  <h1>Radar Galactique Companion</h1>
  <p class="muted"><a href="/extension/guide">Guide en ligne, captures à l'appui →</a><br>Extension pour OGame · version <strong><?= e((string) $d['version']) ?></strong><?= !empty($d['at']) ? ' du ' . e(date('d/m/Y', strtotime((string) $d['at']))) : '' ?></p>
</div></div>

<?php if (!empty($d['notes'])): ?>
<section class="card"><div class="card-head"><h2>Nouveautés</h2></div><p><?= nl2br(e((string) $d['notes'])) ?></p></section>
<?php endif; ?>

<section class="card" style="margin-top:16px">
  <div class="card-head"><h2>Télécharger</h2></div>
  <?php if (!$user): ?>
    <p>L'extension est en bêta. <a href="/connexion?retour=%2Fextension">Connecte-toi</a> avec un compte bêta-testeur pour la télécharger, ou <a href="/toolkit#beta">demande à participer</a>.</p>
  <?php elseif (!$allowed): ?>
    <p>L'extension est en bêta, réservée aux bêta-testeurs. <a href="/toolkit#beta">Demande à participer</a> : tu recevras un e-mail dès que c'est accepté.</p>
  <?php elseif (!$files): ?>
    <p class="muted">Aucun fichier publié pour l'instant.</p>
  <?php else: ?>
    <div class="grid">
    <?php foreach ($files as $k => $f): ?>
      <a class="kpi" href="/extension/telecharger/<?= e($k) ?>" style="text-decoration:none">
        <span class="label"><?= e($f['label']) ?></span>
        <span class="value" style="font-size:18px"><?= e($f['nav']) ?></span>
        <span class="sub"><span>Fichier .zip · <?= e($kb((int) $f['size'])) ?></span></span>
      </a>
    <?php endforeach; ?>
    </div>
    <p class="muted small">La version complète a en plus les alertes d'attaque. Prends une seule des deux.</p>
  <?php endif; ?>
</section>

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
      <li>Télécharge la nouvelle version ci-dessus.</li>
      <li>Décompresse-la <strong>à la place</strong> de l'ancien dossier (remplace les fichiers).</li>
      <li>Dans <code>chrome://extensions</code>, clique sur <strong>↻</strong> (Recharger) sous Radar Galactique Companion, puis recharge la page du jeu.</li>
    </ol>
    <p class="muted small">Tes réglages, ta liste de cibles et ton jeton sont gardés : ils sont rangés par le navigateur, pas dans le dossier. Ne clique pas sur « Supprimer » : ça les effacerait.</p>
  </section>
</div>
