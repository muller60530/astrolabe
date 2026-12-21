<?php
/**
 * Tableau des 12 classements (+ vaisseaux) avec rang, évolution du rang, points et écart,
 * pour plusieurs périodes en onglets. $cur = ligne actuelle, $refs = Stats::refs(), $id = préfixe unique.
 */
use Radar\Repo\Stats;
$ico = ['total' => ['★', 'amber'], 'economy' => ['⛏', 'steel'], 'research' => ['⚗', 'green'], 'military' => ['⚔', 'red'],
    'military_built' => ['⚒', 'red'], 'military_destroyed' => ['✖', 'red'], 'military_lost' => ['☠', 'red'], 'honor' => ['♛', 'orange'],
    'lifeform' => ['❋', 'violet'], 'lifeform_economy' => ['⚙', 'violet'], 'lifeform_technology' => ['⌬', 'violet'], 'lifeform_discoveries' => ['✦', 'violet']];
$periods = ['jour' => 'Aujourd\'hui', '24h' => '24 h', '7j' => '7 jours', '30j' => '30 jours'];
$id = $id ?? 'sb';
?>
<section class="card scoreboard">
  <div class="card-head"><h2>Classements</h2>
    <div class="ntabs sb-tabs" role="tablist" aria-label="Période de comparaison">
      <?php $first = true; foreach ($periods as $k => $l): ?>
        <button type="button" role="tab" id="t-<?= $id ?>-<?= $k ?>" aria-controls="p-<?= $id ?>-<?= $k ?>" aria-selected="<?= $first ? 'true' : 'false' ?>" tabindex="<?= $first ? '0' : '-1' ?>"><?= e($l) ?></button>
      <?php $first = false; endforeach; ?>
    </div>
  </div>
  <?php $first = true; foreach ($periods as $k => $l): $ref = $refs[$k] ?? null; ?>
    <div role="tabpanel" id="p-<?= $id ?>-<?= $k ?>" aria-labelledby="t-<?= $id ?>-<?= $k ?>"<?= $first ? '' : ' hidden' ?>>
      <p class="muted small sb-since"><?php if ($ref): ?>Comparé au relevé du <?= e(dt($ref['at'], strlen($ref['at']) > 10 ? 'd/m/Y H:i' : 'd/m/Y')) ?><?php else: ?>Pas encore de relevé de comparaison.<?php endif; ?></p>
      <div class="sb-grid">
        <?php foreach (Stats::CATEGORIES as $c => $label): [$sym, $col] = $ico[$c];
            $v = $cur[$c]; $r = $cur['r_' . $c];
            $dv = $ref && $ref[$c] !== null && $v !== null ? (int) $v - (int) $ref[$c] : null;
            $dr = $ref && $ref['r_' . $c] && $r ? (int) $ref['r_' . $c] - (int) $r : null; ?>
          <div class="sb-tile">
            <span class="sb-ico ic-<?= $col ?>" aria-hidden="true"><?= $sym ?></span>
            <div class="sb-body">
              <span class="sb-label"><?= e($label) ?></span>
              <span class="sb-val"><?= $v !== null ? nf($v) : '—' ?></span>
              <span class="sb-d <?= $dv > 0 ? 'good' : ($dv < 0 ? 'bad' : 'muted') ?>"><?= $dv === null ? '—' : ($dv === 0 ? '=' : nfs($dv)) ?></span>
            </div>
            <div class="sb-rank">
              <span class="sb-r">#<?= $r ? nf($r) : '—' ?></span>
              <span class="sb-rd <?= $dr > 0 ? 'good' : ($dr < 0 ? 'bad' : 'muted') ?>"><?= $dr === null ? '' : ($dr > 0 ? '▲' . $dr : ($dr < 0 ? '▼' . -$dr : '=')) ?></span>
            </div>
          </div>
        <?php endforeach; ?>
        <?php if (array_key_exists('ships', $cur) && $cur['ships'] !== null): $dv = $ref && $ref['ships'] !== null ? (int) $cur['ships'] - (int) $ref['ships'] : null; ?>
          <div class="sb-tile">
            <span class="sb-ico ic-cyan" aria-hidden="true">➤</span>
            <div class="sb-body"><span class="sb-label">Vaisseaux</span><span class="sb-val"><?= nf($cur['ships']) ?></span>
              <span class="sb-d <?= $dv > 0 ? 'good' : ($dv < 0 ? 'bad' : 'muted') ?>"><?= $dv === null ? '—' : ($dv === 0 ? '=' : nfs($dv)) ?></span></div>
            <div class="sb-rank"><span class="sb-r muted small">nombre</span></div>
          </div>
        <?php endif; ?>
      </div>
    </div>
  <?php $first = false; endforeach; ?>
</section>
