<?php
/** Historique en tableau : jour par jour et heure par heure, avec les écarts. $h = Stats::history(). */
$cols = ['total' => 'Points', 'economy' => 'Économie', 'research' => 'Recherche', 'military' => 'Militaire', 'lifeform' => 'Formes de vie', 'honor' => 'Honneur'];
$table = function (array $rows, bool $hourly) use ($cols) {
    if (!$rows) { echo '<p class="muted small">Pas encore de relevé.</p>'; return; } ?>
  <div class="table-wrap"><table class="t hist-table">
    <thead><tr><th scope="col"><?= $hourly ? 'Heure' : 'Jour' ?></th><?php foreach ($cols as $c => $l): ?><th scope="col" class="num"><?= e($l) ?></th><?php endforeach; ?><th scope="col" class="num">Rang</th></tr></thead>
    <tbody>
    <?php foreach ($rows as $i => $r): $prev = $rows[$i + 1] ?? null; ?>
      <tr><th scope="row"><?= e(dt($r['at'], $hourly ? 'd/m H:i' : 'd/m/Y')) ?></th>
        <?php foreach ($cols as $c => $l): $d = $prev && $r[$c] !== null && $prev[$c] !== null ? (int) $r[$c] - (int) $prev[$c] : null; ?>
          <td class="num"><?= $r[$c] !== null ? nf($r[$c]) : '—' ?><?php if ($d): ?><br><span class="small <?= $d > 0 ? 'good' : 'bad' ?>"><?= nfs($d) ?></span><?php endif; ?></td>
        <?php endforeach; ?>
        <?php $dr = $prev && $prev['r_total'] && $r['r_total'] ? (int) $prev['r_total'] - (int) $r['r_total'] : 0; ?>
        <td class="num">#<?= nf($r['r_total']) ?><?php if ($dr): ?> <span class="small <?= $dr > 0 ? 'good' : 'bad' ?>"><?= $dr > 0 ? '▲' . $dr : '▼' . -$dr ?></span><?php endif; ?></td></tr>
    <?php endforeach; ?>
    </tbody></table></div>
<?php };
?>
<section class="card">
  <div class="card-head"><h2>Historique</h2>
    <div class="ntabs" role="tablist" aria-label="Historique">
      <button type="button" role="tab" id="t-h-d" aria-controls="p-h-d" aria-selected="true" tabindex="0">Jour par jour</button>
      <button type="button" role="tab" id="t-h-h" aria-controls="p-h-h" aria-selected="false" tabindex="-1">Points en direct</button>
    </div>
  </div>
  <div role="tabpanel" id="p-h-d" aria-labelledby="t-h-d"><?php $table($h['daily'], false); ?></div>
  <div role="tabpanel" id="p-h-h" aria-labelledby="t-h-h" hidden><p class="muted small">Chaque relevé publié par le jeu (toutes les heures) quand le score a changé.</p><?php $table($h['hourly'], true); ?></div>
</section>
