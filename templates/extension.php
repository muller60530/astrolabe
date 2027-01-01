<?php
/** @var array $d @var array $files @var ?array $user @var bool $allowed @var ?array $full */
$kb = fn (int $b) => nf(round($b / 1024)) . ' Ko';
?>
<div class="head"><div>
  <h1>Radar Galactique Companion</h1>
  <p class="muted"><a href="/extension/guide">Guide en ligne, captures à l'appui →</a><br>Extension pour OGame · version <strong><?= e((string) $d['version']) ?></strong><?= !empty($d['at']) ? ' du ' . e(date('d/m/Y', strtotime((string) $d['at']))) : '' ?></p>
</div></div>

<?php if (empty($full) && !empty($d['notes'])): ?>
<section class="card"><div class="card-head"><h2>Nouveautés</h2></div><p><?= nl2br(e((string) $d['notes'])) ?></p></section>
<?php endif; ?>

<?php if (empty($full)): ?>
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
  <?php endif; ?>
</section>
<?php endif; ?>

<?php if (!empty($full)): $fd = $full['d']; ?>
<section class="card" id="complete" style="margin-top:16px;border-color:rgba(245,181,68,.45)">
  <div class="card-head"><h2>Version complète <span class="muted small">· avec les alertes · réservée</span></h2></div>
  <?php if (!$full['files']): ?>
    <p class="muted">Aucune version complète publiée pour l'instant.</p>
  <?php else: ?>
    <p>Version <strong><?= e((string) $fd['version']) ?></strong><?= !empty($fd['at']) ? ' du ' . e(date('d/m/Y à H:i', strtotime((string) $fd['at']))) : '' ?>. Ton compte a accès à la version complète : c'est la seule à installer (elle contient tout ce que la version publique propose, plus les alertes, la phalange, les relevés en arrière-plan et les envois directs). Ne la partage pas : elle n'est pas soumise à l'examen ToolDev.</p>
    <?php if (!empty($fd['notes'])): ?><p class="muted small"><?= nl2br(e((string) $fd['notes'])) ?></p><?php endif; ?>
    <div class="grid">
    <?php foreach ($full['files'] as $k => $f): ?>
      <a class="kpi" href="/extension/complete/<?= e($k) ?>" style="text-decoration:none">
        <span class="label">Version complète</span>
        <span class="value" style="font-size:18px"><?= e($f['nav']) ?></span>
        <span class="sub"><span>Fichier .zip · <?= e($kb((int) $f['size'])) ?></span></span>
      </a>
    <?php endforeach; ?>
    </div>
    <details style="margin-top:12px"><summary><strong>Mettre à jour une version déjà installée</strong></summary>
      <ol class="small" style="margin:8px 0 0 18px;line-height:1.7">
        <li>Télécharge le fichier de ton navigateur et décompresse-le <strong>dans le même dossier</strong> que la version installée (remplace les fichiers).</li>
        <li><strong>Chrome, Edge, Opera, Brave</strong> : dans le panneau Radar (Alt + R), bouton <strong>Appliquer la mise à jour</strong> ; ou page <code>chrome://extensions</code>, bouton ↻ de Radar Galactique. Tes réglages et ton jeton sont gardés.</li>
        <li><strong>Firefox</strong> : <code>about:debugging</code> › Ce Firefox › Radar Galactique › <strong>Recharger</strong>.</li>
        <li>Recharge l'onglet du jeu (F5).</li>
      </ol>
    </details>
    <details style="margin-top:8px"><summary><strong>Installer sur Orion (iPhone, iPad, Mac)</strong></summary>
      <ol class="small" style="margin:8px 0 0 18px;line-height:1.7">
        <li>Installe <a href="https://kagi.com/orion/" target="_blank" rel="noopener">Orion</a> (App Store ou Mac), télécharge ici le fichier <strong>Orion</strong> et garde-le dans Fichiers (ne le décompresse pas).</li>
        <li>iPhone / iPad : Réglages d'Orion › Avancé › active <strong>Extensions Chrome</strong> et <strong>Firefox</strong>. Mac : Orion › Réglages › Avancé › « Autoriser l'installation d'extensions tierces ».</li>
        <li>Menu ⋯ › <strong>Extensions</strong> › bouton <strong>+</strong> › <strong>Installer depuis un fichier</strong> (Mac : Outils › Extensions › Installer depuis un fichier) et choisis le .zip.</li>
        <li>Ouvre le jeu : la pastille Radar apparaît en bas à droite. Prise en charge encore partielle chez Orion : les notifications et certaines relectures en arrière-plan peuvent manquer, surtout sur iPhone.</li>
      </ol>
    </details>
  <?php endif; ?>
</section>
<?php endif; ?>

<?= \Radar\Core\View::partial('_extension_help') ?>
