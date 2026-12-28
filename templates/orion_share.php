<?php $d = $link['data'] ?? []; $net = (float) ($d['gain'] ?? 0) - (float) ($d['lost'] ?? 0); ?>
<div class="head"><div><h1 translate="no"><?= e($title) ?></h1>
  <div class="meta"><?php if ($u): ?><span translate="no"><?= e(strtoupper((string) $u['community']) . ' · ' . $u['name']) ?></span><?php endif; ?>
    <span class="<?= $net >= 0 ? 'good' : 'bad' ?>">Gain net <?= ($net >= 0 ? '+' : '−') . e(short(abs($net))) ?> MSU</span>
    <span><?= nf((int) ($d['rewards'] ?? 0)) ?> récompense(s) · <?= nf((int) ($d['battles'] ?? 0)) ?> combat(s)</span>
    <span><?= nf((int) ($link['views'] ?? 0)) ?> vues</span></div></div></div>
<figure class="orion-share card">
  <img src="<?= e($img) ?>" width="1200" alt="<?= e($title . ' · ' . $desc) ?>" loading="eager" decoding="async">
</figure>
<div class="row orion-share-actions">
  <a class="btn primary" href="<?= e($img) ?>" download="bilan-orion-<?= e($link['date'] ?? '') ?>.png">Télécharger l'image</a>
  <button type="button" class="btn" data-copy="<?= e(\Radar\Core\Config::appUrl() . '/orion/' . $link['token']) ?>">Copier le lien</button>
  <a class="btn ghost" href="/">Radar Galactique</a>
</div>
<p class="muted small">Colle le lien dans Discord : l'image s'affiche en grand. Valeurs en MSU, vaisseaux au coût de construction.</p>
