<?php
use Radar\Ogame\Communities;
/** « dans 3 h », « dans 2 j », ou « imminente » quand l'heure est passée. */
$next = function (?int $ts): string {
    if (!$ts) {
        return '—';
    }
    $d = $ts - time();
    if ($d <= 0) {
        return 'imminente';
    }
    return $d < 3600 ? 'dans ' . max(1, (int) round($d / 60)) . ' min' : ($d < 172800 ? 'dans ' . (int) round($d / 3600) . ' h' : 'dans ' . (int) round($d / 86400) . ' j');
};
$cols = ['highscore' => ['Classements', 'toutes les heures'], 'players' => ['Joueurs et alliances', 'une fois par jour'], 'universe' => ['Carte des planètes', 'une fois par semaine']];
?>
<div class="head"><div><h1>Statut de la collecte</h1>
  <p class="muted">Notifications en attente : <strong><?= (int) $pending ?></strong>.</p></div></div>

<section class="card status-explain">
  <h2>À quel rythme les données changent</h2>
  <p>Ce n'est pas le site qui décide : <strong>le jeu publie lui-même ses fichiers à un rythme fixe</strong>. Les demander plus souvent renvoie simplement la même version. Le collecteur attend donc l'heure de la prochaine publication, puis la récupère dans le quart d'heure.</p>
  <div class="grid">
    <?php foreach ($cols as $k => [$label, $rate]): ?>
      <div class="kpi"><span class="label"><?= e($label) ?></span><span class="value small-v"><?= e($rate) ?></span></div>
    <?php endforeach; ?>
  </div>
</section>

<section class="card" style="margin-top:18px"><div class="table-wrap"><table class="t status-table">
  <thead><tr><th scope="col">Univers</th>
    <?php foreach ($cols as $k => [$label, $rate]): ?><th scope="col"><?= e($label) ?> <span class="muted small">· <?= e($rate) ?></span></th><?php endforeach; ?>
  </tr></thead>
  <tbody>
  <?php foreach ($unis as $id => $x): $u = $x['u']; ?>
    <tr><th scope="row">
        <span class="cc mini" style="--hue: <?= Communities::hue((string) $u['community']) ?>" translate="no"><?= e(strtoupper((string) $u['community'])) ?></span>
        <a href="<?= e(ub((int) $id)) ?>"><?= e($u['name'] ?: $u['host']) ?></a> <span class="muted small"><?= (int) $u['number'] ?></span>
        <?= $u['active'] ? '' : ' <span class="muted small">(arrêté)</span>' ?></th>
      <?php foreach ($cols as $k => $_): $f = $x['files'][$k] ?? null; ?>
        <td>
          <?php if (!$f): ?><span class="muted">en attente</span>
          <?php else: ?>
            <div class="st-line"><span class="dot-s <?= $f['last_error'] ? 'bad' : 'good' ?>" title="<?= e($f['last_error'] ?: 'OK') ?>"></span>
              <strong><?= $f['api_timestamp'] ? e(dt(gmdate('c', (int) $f['api_timestamp']), 'd/m H:i')) : '—' ?></strong></div>
            <div class="muted small">prochaine : <?= e($next($f['next'])) ?><?php if ($f['last_error']): ?> · <span class="bad"><?= e($f['last_error']) ?></span><?php endif; ?></div>
          <?php endif; ?>
        </td>
      <?php endforeach; ?>
    </tr>
  <?php endforeach; ?>
  </tbody>
</table></div></section>
