<?php
/** Page du lien personnel de téléchargement. @var array $d @var array $files @var bool $invalid @var string $q @var string $player */
$kb = fn (int $b) => nf(round($b / 1024)) . ' Ko';
?>
<div class="head"><div>
  <h1>Radar Galactique Companion</h1>
  <p class="muted">Extension pour OGame · version <strong><?= e((string) $d['version']) ?></strong> · <a href="/extension/guide">guide en ligne →</a></p>
</div></div>

<section class="card">
  <div class="card-head"><h2>Télécharger</h2></div>
  <?php if ($invalid): ?>
    <p>Ce lien n'est plus valable : il a expiré (30 jours), ou l'accès bêta a été retiré.</p>
    <p>Bêta-testeur ? <a href="/connexion?retour=%2Fcompte%23extension">Connecte-toi</a> avec l'adresse e-mail de ta candidature : la dernière version est dans « Mon compte › Extension ».</p>
  <?php elseif (!$files): ?>
    <p class="muted">Aucun fichier publié pour l'instant.</p>
  <?php else: ?>
    <p>Bonjour<?= ($player ?? '') !== '' ? ' ' . e($player) : '' ?>, voici l'extension. Ce lien t'est réservé : ne le partage pas.</p>
    <div class="grid">
    <?php foreach ($files as $k => $f): ?>
      <a class="kpi" href="/extension/acces/<?= e($k) ?>?<?= e($q) ?>" rel="nofollow noreferrer" style="text-decoration:none">
        <span class="label"><?= e($f['label']) ?></span>
        <span class="value" style="font-size:18px"><?= e($f['nav']) ?></span>
        <span class="sub"><span>Fichier .zip · <?= e($kb((int) $f['size'])) ?></span></span>
      </a>
    <?php endforeach; ?>
    </div>
    <p class="muted small" style="margin-top:10px">Les versions suivantes : connecte-toi sur le site avec la même adresse e-mail (lien de connexion, sans mot de passe), puis « Mon compte › Extension ».</p>
  <?php endif; ?>
</section>
<?php if (!$invalid): ?><?= \Radar\Core\View::partial('_extension_help') ?><?php endif; ?>
