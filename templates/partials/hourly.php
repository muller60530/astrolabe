<?php
/**
 * Progression heure par heure, avec la répartition des points gagnés par type d'activité.
 * $rows = Stats::hourlyBreakdown(), du plus récent au plus ancien.
 */
$types = ['eco' => ['Bâtiments', 'Économie (mines, bâtiments)'], 'research' => ['Recherche', 'Recherche'], 'fleet' => ['Flotte', 'Points militaires construits, le nombre de vaisseaux ayant augmenté'],
    'defense' => ['Défense', 'Points militaires construits sans nouveau vaisseau : très probablement de la défense'], 'lf' => ['Formes de vie', 'Formes de vie']];
?>
<section class="card hourly" data-hourly aria-labelledby="h-hourly">
  <div class="card-head"><h2 id="h-hourly">Progression heure par heure</h2>
    <div class="seg-tabs" role="group" aria-label="Période">
      <a href="#" data-hrange="24" class="on">24 h</a><a href="#" data-hrange="48">48 h</a><a href="#" data-hrange="168">7 jours</a>
    </div>
  </div>
  <?php if (!$rows): ?>
    <p class="muted">Pas encore de progression enregistrée : il faut au moins deux relevés horaires.</p>
  <?php else: ?>
  <div class="hr-summary">
    <div class="hr-bar" data-sumbar aria-hidden="true"></div>
    <div class="hr-legend" data-sumlegend></div>
    <div class="hr-clock-wrap"><span class="muted small">Heures où le score a bougé (heure de Paris)</span><div class="hr-clock" data-clock></div></div>
  </div>
  <div class="table-wrap"><table class="t hr-table">
    <thead><tr><th scope="col">Relevé</th><th scope="col" class="num">Points</th><th scope="col" class="hr-split-h">Répartition</th>
      <?php foreach ($types as $k => [$l, $tip]): ?><th scope="col" class="num" title="<?= e($tip) ?>"><i class="hr-sw t-<?= $k ?>"></i><?= e($l) ?><?= $k === 'defense' || $k === 'fleet' ? '*' : '' ?></th><?php endforeach; ?>
      <th scope="col" class="num">Vaisseaux</th><th scope="col" class="num">Pertes</th><th scope="col" class="num">Rang</th></tr></thead>
    <tbody>
    <?php foreach ($rows as $r):
        $age = (int) floor((time() - strtotime($r['at'])) / 3600);
        $pos = array_sum(array_map(fn ($k) => max(0, $r[$k]), array_keys($types))); ?>
      <tr data-age="<?= $age ?>" data-h="<?= (int) dt($r['at'], 'G') ?>" <?php foreach ($types as $k => $_): ?>data-<?= $k ?>="<?= (int) $r[$k] ?>" <?php endforeach; ?>data-total="<?= (int) $r['total'] ?>"<?= $age >= 24 ? ' hidden' : '' ?>>
        <th scope="row"><?= e(dt($r['at'], 'd/m H:i')) ?><?php if ($r['gap'] > 1): ?> <span class="muted small" title="Aucun changement dans les heures précédentes">· <?= (int) $r['gap'] ?> h</span><?php endif; ?></th>
        <td class="num"><strong class="<?= $r['total'] > 0 ? 'good' : ($r['total'] < 0 ? 'bad' : 'muted') ?>"><?= $r['total'] ? nfs($r['total']) : '=' ?></strong></td>
        <td class="hr-split"><?php if ($pos > 0): ?><span class="hr-bar small-bar"><?php foreach ($types as $k => [$l, $_]): if ($r[$k] > 0): ?><span class="t-<?= $k ?>" style="width: <?= round(100 * $r[$k] / $pos, 1) ?>%" title="<?= e($l) ?> : +<?= nf($r[$k]) ?>"></span><?php endif; endforeach; ?></span><?php endif; ?></td>
        <?php foreach ($types as $k => $_): ?><td class="num <?= $r[$k] > 0 ? '' : 'muted' ?>"><?= $r[$k] ? nfs($r[$k]) : '·' ?></td><?php endforeach; ?>
        <td class="num <?= $r['ships'] > 0 ? 'good' : ($r['ships'] < 0 ? 'bad' : 'muted') ?>"><?= $r['ships'] ? nfs($r['ships']) : '·' ?></td>
        <td class="num <?= $r['lost'] ? 'bad' : 'muted' ?>"><?= $r['lost'] ? '−' . nf($r['lost']) : '·' ?></td>
        <td class="num">#<?= nf($r['rank']) ?><?php if ($r['rank_d']): ?> <span class="small <?= $r['rank_d'] > 0 ? 'good' : 'bad' ?>"><?= $r['rank_d'] > 0 ? '▲' . $r['rank_d'] : '▼' . -$r['rank_d'] ?></span><?php endif; ?></td>
      </tr>
    <?php endforeach; ?>
    </tbody>
  </table></div>
  <p class="muted small">* Le jeu ne publie pas les points de flotte et de défense séparément. Les points militaires construits sont attribués à la <strong>flotte</strong> quand le nombre de vaisseaux augmente dans l'heure, sinon à la <strong>défense</strong>. Une heure sans ligne = score inchangé.</p>
  <?php endif; ?>
</section>
<script src="<?= asset('js/hourly.js') ?>" defer></script>
