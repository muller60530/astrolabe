<?php
use Radar\Controller\BetaController as B;
/** @var array $r @var array $comments @var array $files @var bool $admin */
[$sl, $sc] = B::STATUS[$r['status']] ?? [$r['status'], ''];
$byComment = [];
foreach ($files as $f) { $byComment[(int) ($f['comment_id'] ?? 0)][] = $f; }
$imgs = fn (array $list) => implode('', array_map(fn ($f) => '<a href="/beta/fichier/' . (int) $f['id'] . '" target="_blank" rel="noopener" class="bt-img"><img src="/beta/fichier/' . (int) $f['id'] . '" alt="Capture jointe" loading="lazy"></a>', $list));
?>
<link rel="stylesheet" href="<?= asset('css/beta.css') ?>">
<div class="crumbs"><a href="/beta">Bêta-test</a> › #<?= (int) $r['id'] ?></div>
<div class="head">
  <div><h1><?= e($r['title']) ?></h1>
    <div class="meta"><span class="bt-status <?= e($sc) ?>"><?= e($sl) ?><?= $r['status'] === 'corrige' && $r['fixed_in'] ? ' en ' . e($r['fixed_in']) : '' ?></span>
      <span><?= e(B::KINDS[$r['kind']] ?? $r['kind']) ?><?= $r['kind'] === 'bug' ? ' · ' . e(B::SEVERITY[$r['severity']] ?? '') : '' ?></span>
      <span><?= e(B::AREAS[$r['area']] ?? $r['area']) ?></span>
      <span><?= $admin ? e($r['author']) . ' · ' : '' ?><?= e(dt($r['created_at'], 'd/m/Y H:i')) ?></span></div></div>
</div>
<div class="cols">
<div class="main">
  <section class="card bt-body">
    <h2>Description</h2>
    <div class="bt-text"><?= nl2br(e($r['body'])) ?></div>
    <?php if ($r['steps']): ?><h3>Étapes pour le reproduire</h3><div class="bt-text"><?= nl2br(e($r['steps'])) ?></div><?php endif; ?>
    <?php if (!empty($byComment[0])): ?><div class="bt-imgs"><?= $imgs($byComment[0]) ?></div><?php endif; ?>
  </section>

  <section class="card" id="echanges">
    <h2>Échanges</h2>
    <?php if (!$comments): ?><p class="muted small">Pas encore de réponse. L'équipe lit chaque signalement ; tu seras prévenu par e-mail.</p><?php endif; ?>
    <?php foreach ($comments as $c): ?>
      <div class="bt-msg<?= $c['is_admin'] ? ' team' : '' ?>">
        <div class="small muted"><strong><?= $c['is_admin'] ? 'Équipe Radar' : e($c['author']) ?></strong> · <?= e(dt($c['created_at'], 'd/m/Y H:i')) ?></div>
        <div class="bt-text"><?= nl2br(e($c['body'])) ?></div>
        <?php if (!empty($byComment[(int) $c['id']])): ?><div class="bt-imgs"><?= $imgs($byComment[(int) $c['id']]) ?></div><?php endif; ?>
      </div>
    <?php endforeach; ?>
    <form method="post" action="/beta/<?= (int) $r['id'] ?>/message" enctype="multipart/form-data" class="bt-form bt-reply"><?= csrf_field() ?>
      <label class="bt-field"><span class="sr">Message</span><textarea name="message" rows="3" maxlength="6000" placeholder="<?= $admin ? 'Réponse au testeur' : 'Ajouter une précision, répondre à l\'équipe' ?>"></textarea></label>
      <div class="row bt-reply-row">
        <label class="small"><span class="sr">Capture d'écran</span><input type="file" name="capture" accept="image/png,image/jpeg,image/webp"></label>
        <?php if ($admin): ?>
          <select name="statut" class="small" aria-label="État"><?php foreach (B::STATUS as $k => [$l]): ?><option value="<?= e($k) ?>"<?= $k === $r['status'] ? ' selected' : '' ?>><?= e($l) ?></option><?php endforeach; ?></select>
          <input type="text" name="corrige_en" maxlength="20" placeholder="Corrigé en (version)" class="small" value="<?= e((string) $r['fixed_in']) ?>">
        <?php endif; ?>
        <button type="submit" class="primary">Envoyer</button>
      </div>
    </form>
  </section>
</div>
<aside class="side">
  <section class="card bt-facts">
    <h2>Détails</h2>
    <dl>
      <div><dt>Version</dt><dd><?= e((string) ($r['version'] ?: '—')) ?></dd></div>
      <div><dt>Navigateur</dt><dd><?= e((string) ($r['browser'] ?: '—')) ?></dd></div>
      <div><dt>Page</dt><dd><?= e((string) ($r['page_url'] ?: '—')) ?></dd></div>
      <div><dt>Mis à jour</dt><dd><?= e(dt($r['updated_at'], 'd/m/Y H:i')) ?></dd></div>
    </dl>
  </section>
</aside>
</div>
