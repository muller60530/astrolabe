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
  <?php endif; ?>
</section>

<?= \Radar\Core\View::partial('_extension_help') ?>
