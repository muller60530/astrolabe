<?php $base = \Radar\Core\Config::appUrl(); ?>
<div class="head"><div><h1>Mes simulations</h1><div class="meta"><span>Simulations de combat enregistrées depuis l'extension ou le site (50 au plus). Un lien partagé s'ouvre sans compte.</span></div></div>
  <a class="btn primary" href="/outils/simulateur">Nouvelle simulation</a></div>
<?php if (!$sims): ?>
<section class="card tr-empty"><div><h2>Aucune simulation enregistrée</h2><p class="muted">Dans le simulateur (dans le jeu ou sur le site), « 💾 Enregistrer » la range ici ; « 🔗 Partager » donne un lien court pour ton alliance.</p></div></section>
<?php else: ?>
<div class="sims">
  <?php foreach ($sims as $s): $d = $s['data'] ?? []; $atts = is_array($d['atts'] ?? null) ? $d['atts'] : []; $nA = 0; foreach ($atts as $a) { $nA += array_sum(array_map('intval', (array) ($a['units'] ?? []))); } $nD = array_sum(array_map('intval', (array) ($d['def']['units'] ?? [])));
    $link = $base . '/outils/simulateur#partage=' . $uid . '.' . $s['id']; ?>
  <article class="card sim-item">
    <div class="sim-main">
      <span class="mm-ic"><?= \Radar\Service\Catalog::svg('swords', 18) ?></span>
      <div><strong><?= e((string) $s['name']) ?></strong>
        <div class="muted small"><?= e(date('d/m/Y H:i', (int) $s['at'])) ?><?= !empty($d['info']['coords']) ? ' · ' . e((string) $d['info']['coords']) : '' ?> · <?= count($atts) ?> attaquant<?= count($atts) > 1 ? 's' : '' ?> · <?= nf($nA) ?> contre <?= nf($nD) ?> unités<?= !empty($s['host']) ? ' · ' . e(explode('.', (string) $s['host'])[0]) : '' ?></div>
        <?php if (!empty($s['shared'])): ?><div class="small"><span class="chip good">Partagée</span> <button type="button" class="btn ghost small" data-copy="<?= e($link) ?>">Copier le lien</button></div><?php endif; ?>
      </div>
    </div>
    <div class="row sim-act">
      
      <a class="btn small" href="/outils/simulateur#mienne=<?= e($s['id']) ?>">Ouvrir</a>
      <form method="post"><?= csrf_field() ?><input type="hidden" name="id" value="<?= e($s['id']) ?>"><input type="hidden" name="action" value="<?= empty($s['shared']) ? 'share' : 'unshare' ?>"><button type="submit" class="btn small"><?= empty($s['shared']) ? 'Partager' : 'Arrêter le partage' ?></button></form>
      <form method="post"><?= csrf_field() ?><input type="hidden" name="id" value="<?= e($s['id']) ?>"><input type="hidden" name="action" value="delete"><button type="submit" class="btn ghost small" data-confirm="Supprimer « <?= e((string) $s['name']) ?> » ?">Supprimer</button></form>
    </div>
  </article>
  <?php endforeach; ?>
</div>
<?php endif; ?>
