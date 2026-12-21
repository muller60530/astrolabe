<h1>Statut de la collecte</h1>
<p class="muted">Dernier passage sur l'API publique pour les fichiers principaux de chaque univers. Notifications en attente : <strong><?= (int) $pending ?></strong>.</p>
<section class="card"><div class="table-wrap"><table class="t">
  <thead><tr><th scope="col">Univers</th><th scope="col">Fichier</th><th scope="col">Dernière vérification</th><th scope="col">Données du</th><th scope="col">Résultat</th></tr></thead>
  <tbody>
  <?php foreach ($rows as $r): ?>
    <tr><th scope="row"><?= e($r['name'] ?: $r['host']) ?><?= $r['active'] ? '' : ' <span class="muted small">(arrêté)</span>' ?></th>
      <td class="small"><?= e(str_replace('highscore.xml?1/0', 'classement général', (string) $r['file'])) ?></td>
      <td><?= e(ago($r['last_fetch'])) ?></td>
      <td><?= $r['api_timestamp'] ? e(dt(gmdate('c', (int) $r['api_timestamp']))) : '—' ?></td>
      <td class="<?= $r['last_error'] ? 'bad' : 'good' ?> small"><?= $r['last_error'] ? e($r['last_error']) : ($r['last_status'] ? 'OK (' . (int) $r['last_status'] . ')' : '—') ?></td></tr>
  <?php endforeach; ?>
  </tbody>
</table></div></section>
