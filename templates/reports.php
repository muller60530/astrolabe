<?php $kinds = ['spy' => 'Espionnage', 'combat' => 'Combat', 'expedition' => 'Expédition', 'recycle' => 'Recyclage', 'simulation' => 'Simulation']; ?>
<h1>Rapports publics</h1>
<p class="muted">Rapports partagés volontairement par les joueurs depuis l'extension ou le simulateur.</p>
<section class="card"><table class="t">
  <thead><tr><th scope="col">Titre</th><th scope="col">Type</th><th scope="col">Univers</th><th scope="col">Publié</th></tr></thead>
  <tbody>
  <?php foreach ($reports as $r): ?>
    <tr><th scope="row"><a href="/r/<?= e($r['public_id']) ?>"><?= e($r['title'] ?: 'Rapport ' . $r['public_id']) ?></a></th><td><?= e($kinds[$r['kind']] ?? $r['kind']) ?></td><td><?= e($r['universe_name'] ?? '—') ?></td><td class="muted"><?= e(ago($r['created_at'])) ?></td></tr>
  <?php endforeach; ?>
  <?php if (!$reports): ?><tr><td colspan="4" class="muted">Aucun rapport public pour l'instant.</td></tr><?php endif; ?>
  </tbody>
</table></section>
