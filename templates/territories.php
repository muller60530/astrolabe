<?php
$b = '/u/' . (int) $u['id'];
$G = (int) $u['galaxies'];
$width = 5;
$nb = (int) ceil((int) $u['systems'] / $width);
$max = 1;
foreach ($cells as $row) {
    foreach ($row as $c) {
        $max = max($max, array_sum($c));
    }
}
$W = 1200; $L = 46; $cw = ($W - $L - 8) / $nb; $ch = 30; $H = $G * ($ch + 6) + 26;
$tagOf = fn (int $id) => $id === 0 ? 'sans alliance' : (isset($alliances[$id]) ? '[' . $alliances[$id]['tag'] . ']' : 'autre alliance');
// Présence par galaxie, pour le tableau.
$perGalaxy = [];
foreach ($cells as $g => $row) {
    foreach ($row as $c) {
        foreach ($c as $aid => $n) {
            $perGalaxy[$aid][$g] = ($perGalaxy[$aid][$g] ?? 0) + $n;
        }
    }
}
?>
<div class="crumbs"><a href="<?= $b ?>"><?= e($u['name']) ?></a> › Territoires</div>
<div class="head"><div><h1>Territoires</h1>
  <p class="muted">Qui tient quelle zone de l'univers : chaque case regroupe <?= $width ?> systèmes, colorée par l'alliance qui y a le plus de planètes. Plus la case est vive, plus la zone est peuplée.</p></div></div>

<section class="card terr">
  <nav class="terr-legend" aria-label="Alliances">
    <a href="<?= $b ?>/territoires" class="tl<?= $focus ? '' : ' on' ?>"><span class="sw all"></span>Toutes</a>
    <?php foreach ($alliances as $id => $a): ?>
      <a href="<?= $b ?>/territoires?alliance=<?= (int) $id ?>" class="tl<?= $focus === (int) $id ? ' on' : '' ?>" style="--c: <?= e($a['color']) ?>">
        <span class="sw"></span><span translate="no">[<?= e($a['tag']) ?>]</span> <span class="muted small"><?= nf($a['planets']) ?></span></a>
    <?php endforeach; ?>
    <span class="tl static"><span class="sw other"></span>Autres alliances</span>
    <span class="tl static"><span class="sw none"></span>Sans alliance</span>
  </nav>
  <div class="terr-map">
    <svg viewBox="0 0 <?= $W ?> <?= $H ?>" role="img" aria-label="Carte des territoires par galaxie">
      <?php for ($g = 1; $g <= $G; $g++): $y = ($g - 1) * ($ch + 6); ?>
        <text x="<?= $L - 10 ?>" y="<?= $y + $ch / 2 + 5 ?>" text-anchor="end" class="gl">G<?= $g ?></text>
        <?php for ($k = 0; $k < $nb; $k++):
            $c = $cells[$g][$k] ?? [];
            $x = $L + $k * $cw;
            $s1 = $k * $width + 1; $s2 = min((int) $u['systems'], $s1 + $width - 1);
            $tot = array_sum($c);
            if (!$tot) { ?>
              <rect x="<?= round($x, 1) ?>" y="<?= $y ?>" width="<?= round($cw - 1, 1) ?>" height="<?= $ch ?>" class="empty"/>
            <?php continue; }
            arsort($c);
            $dom = (int) array_key_first($c);
            if ($focus) {
                $n = $c[$focus] ?? 0;
                $fill = $n ? $alliances[$focus]['color'] ?? '#F5B544' : '#1F2947';
                $op = $n ? 0.35 + 0.65 * min(1, $n / max(1, $tot)) : 0.6;
            } else {
                $fill = $dom === 0 ? '#3A4566' : ($alliances[$dom]['color'] ?? '#6B7593');
                $op = 0.3 + 0.7 * sqrt($tot / $max);
            }
            $tip = 'G' . $g . ' · systèmes ' . $s1 . '–' . $s2 . ' : ' . implode(', ', array_map(fn ($aid, $n) => $tagOf((int) $aid) . ' ' . $n, array_keys(array_slice($c, 0, 4, true)), array_slice($c, 0, 4, true)));
        ?>
          <a href="<?= $b ?>/galaxie?g=<?= $g ?>&amp;s=<?= $s1 ?>"><rect x="<?= round($x, 1) ?>" y="<?= $y ?>" width="<?= round($cw - 1, 1) ?>" height="<?= $ch ?>" fill="<?= e($fill) ?>" fill-opacity="<?= round($op, 2) ?>" rx="2"><title translate="no"><?= e($tip) ?></title></rect></a>
        <?php endfor; ?>
      <?php endfor; ?>
      <?php foreach ([1, 100, 200, 300, 400, 499] as $s): if ($s > (int) $u['systems']) continue; ?>
        <text x="<?= round($L + ($s - 1) / $width * $cw, 1) ?>" y="<?= $H - 6 ?>" class="sl" text-anchor="middle"><?= $s ?></text>
      <?php endforeach; ?>
    </svg>
  </div>
  <p class="muted small">Survole une case pour voir les alliances présentes, clique pour l'ouvrir dans la galaxie. Clique sur une alliance pour n'afficher qu'elle. Carte mise à jour une fois par semaine par le jeu.</p>
</section>

<?php if ($alliances): ?>
<section class="card" style="margin-top:18px">
  <div class="card-head"><h2>Présence par galaxie</h2></div>
  <div class="table-wrap"><table class="t terr-table">
    <thead><tr><th scope="col">Alliance</th><?php for ($g = 1; $g <= $G; $g++): ?><th scope="col" class="num">G<?= $g ?></th><?php endfor; ?><th scope="col" class="num">Total</th></tr></thead>
    <tbody>
    <?php foreach ($alliances as $id => $a): $rowMax = max(1, max($perGalaxy[$id] ?? [0])); ?>
      <tr><th scope="row"><a href="<?= $b ?>/alliance/<?= (int) $id ?>" translate="no" style="color: <?= e($a['color']) ?>">[<?= e($a['tag']) ?>]</a> <span class="muted small" translate="no"><?= e($a['name']) ?></span></th>
        <?php for ($g = 1; $g <= $G; $g++): $n = $perGalaxy[$id][$g] ?? 0; ?>
          <td class="num" style="background: color-mix(in srgb, <?= e($a['color']) ?> <?= (int) round(45 * $n / $rowMax) ?>%, transparent)"><?= $n ?: '·' ?></td>
        <?php endfor; ?>
        <td class="num"><strong><?= nf($a['planets']) ?></strong></td></tr>
    <?php endforeach; ?>
    </tbody>
  </table></div>
</section>
<?php endif; ?>
