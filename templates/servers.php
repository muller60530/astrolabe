<h1>Serveurs suivis</h1>
<p class="muted">Réglages lus dans l'API publique de chaque univers (<code>serverData.xml</code>).</p>
<section class="card"><div class="table-wrap"><table class="t">
  <thead><tr><th scope="col">Univers</th><th scope="col">Communauté</th><th scope="col" class="num">Éco</th><th scope="col" class="num">Flotte (guerre / paix / stationnement)</th><th scope="col" class="num">Galaxies</th><th scope="col" class="num">Débris</th><th scope="col">Galaxie / système circulaires</th><th scope="col" class="num">Joueurs</th><th scope="col">Collecte</th></tr></thead>
  <tbody>
  <?php foreach ($universes as $u): ?>
    <tr><th scope="row"><a href="/u/<?= (int) $u['id'] ?>"><?= e($u['name'] ?: $u['host']) ?></a> <span class="muted small"><?= (int) $u['number'] ?></span></th>
      <td><?= e(strtoupper($u['community'])) ?></td><td class="num">x<?= (int) $u['speed'] ?></td>
      <td class="num">x<?= (int) $u['speed_fleet_war'] ?> / x<?= (int) $u['speed_fleet_peaceful'] ?> / x<?= (int) $u['speed_fleet_holding'] ?></td>
      <td class="num"><?= (int) $u['galaxies'] ?></td><td class="num"><?= (int) round((float) $u['debris_factor'] * 100) ?> %</td>
      <td><?= $u['donut_galaxy'] ? 'oui' : 'non' ?> / <?= $u['donut_system'] ? 'oui' : 'non' ?></td>
      <td class="num"><?= nf($u['players']) ?></td><td class="small <?= $u['active'] ? '' : 'muted' ?>"><?= $u['active'] ? e(ago($u['last_fetch'])) : 'arrêtée' ?></td></tr>
  <?php endforeach; ?>
  </tbody>
</table></div></section>
