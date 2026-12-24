<?php
/** @var int $days @var array $cur @var array $prev @var array $daily @var array $pages @var array $refs */
$delta = function (float $a, float $b): string {
    if ($b <= 0) return '';
    $p = ($a - $b) / $b * 100;
    return '<span class="' . ($p >= 0 ? 'good' : 'bad') . '">' . ($p >= 0 ? '▲ +' : '▼ −') . nf(abs(round($p))) . ' %</span>';
};
$visits = max(1, (int) $cur['visits']);
$totViews = max(1, (int) $cur['views']);
// Histogramme : visiteurs (barres) et pages vues (ligne), une seule échelle (des nombres)
$vals = array_values($daily); $dates = array_keys($daily); $n = count($vals);
$w = 960; $h = 210; $L = 44; $R = 8; $T = 10; $B = 24; $pw = $w - $L - $R; $ph = $h - $T - $B;
$hi = max(1, ...array_map(fn ($d) => max($d['views'], $d['visits']), $vals));
$raw = $hi / 4; $mag = 10 ** floor(log10($raw)); $f = $raw / $mag;
$step = ($f <= 1 ? 1 : ($f <= 2 ? 2 : ($f <= 5 ? 5 : 10))) * $mag; $step = max(1, $step); $top = ceil($hi / $step) * $step;
$Y = fn ($v) => round($T + ($top - $v) / $top * $ph, 1);
$bw = $pw / max(1, $n); $gap = min(6, max(1, $bw * .25)); $every = max(1, (int) ceil($n / 12));
?>
<style>
.au-chart { width: 100%; height: auto; display: block; }
.au-chart .gd { stroke: rgba(255,255,255,.06); } .au-chart .ax { stroke: rgba(255,255,255,.28); }
.au-chart text { fill: #8ea3b8; font-size: 11px; } .au-chart .yl { text-anchor: end; } .au-chart .xl { text-anchor: middle; }
.au-chart rect.v { fill: #338ced; } .au-chart rect.hit { fill: transparent; } .au-chart rect.hit:hover { fill: rgba(255,255,255,.05); }
.au-chart polyline { fill: none; stroke: #f5b544; stroke-width: 2; stroke-linejoin: round; }
.au-key { display: flex; gap: 16px; font-size: 13px; color: var(--muted, #8ea3b8); margin-top: 6px; }
.au-key i { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 6px; vertical-align: -1px; }
.au-bar { position: relative; } .au-bar span.b { position: absolute; inset: 3px auto 3px 0; background: rgba(51,140,237,.18); border-radius: 3px; z-index: 0; }
.au-bar > :not(.b) { position: relative; z-index: 1; }
.au-two { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); gap: 16px; margin-top: 16px; }
@media (max-width: 900px) { .au-two { grid-template-columns: 1fr; } }
</style>

<div class="admin-layout">
<?= \Radar\Core\View::partial('admin/_side', ['active' => 'audience']) ?>
<div class="admin-main">
<div class="head"><div><h1>Audience du site</h1>
  <p class="muted">mesure anonyme, sans cookie ni adresse IP stockée ; robots, API, administration et « ne pas suivre » exclus.</p></div></div>

<div class="row" role="group" aria-label="Période" style="gap:6px;flex-wrap:wrap;margin-bottom:14px">
  <?php foreach ([1 => "Aujourd'hui", 7 => '7 jours', 30 => '30 jours', 90 => '90 jours', 365 => '1 an'] as $d => $l): ?>
    <a class="btn small<?= $d === $days ? ' primary' : '' ?>" href="/admin/audience?jours=<?= $d ?>"><?= e($l) ?></a>
  <?php endforeach; ?>
</div>

<section class="grid" aria-label="Chiffres">
  <div class="kpi"><span class="label">Visiteurs uniques</span><span class="value"><?= nf((int) $cur['visits']) ?></span><span class="sub"><?= $delta((float) $cur['visits'], (float) $prev['visits']) ?> <span class="muted">par jour, additionnés</span></span></div>
  <div class="kpi"><span class="label">Pages vues</span><span class="value"><?= nf((int) $cur['views']) ?></span><span class="sub"><?= $delta((float) $cur['views'], (float) $prev['views']) ?> <span class="muted"><?= nf(round($cur['views'] / $visits, 1)) ?> par visiteur</span></span></div>
  <div class="kpi"><span class="label">Comptes connectés</span><span class="value"><?= nf((int) $cur['users']) ?></span><span class="sub"><?= $delta((float) $cur['users'], (float) $prev['users']) ?> <span class="muted">distincts sur la période</span></span></div>
  <div class="kpi"><span class="label">Nouveaux comptes</span><span class="value"><?= nf((int) $cur['signups']) ?></span><span class="sub"><?= $delta((float) $cur['signups'], (float) $prev['signups']) ?></span></div>
  <div class="kpi"><span class="label">Sur mobile</span><span class="value"><?= nf(round($cur['mobile'] / $visits * 100)) ?> %</span><span class="sub"><span class="muted"><?= nf(round($cur['bounce'] / $visits * 100)) ?> % n'ont vu qu'une page</span></span></div>
</section>

<section class="card" style="margin-top:16px">
  <div class="card-head"><h2>Par jour</h2></div>
  <?php if ($cur['views'] > 0): ?>
  <svg class="au-chart" viewBox="0 0 <?= $w ?> <?= $h ?>" role="img" aria-label="Visiteurs et pages vues par jour">
    <?php for ($v = 0; $v <= $top + $step / 2; $v += $step): $y = $Y($v); ?>
      <line x1="<?= $L ?>" x2="<?= $w - $R ?>" y1="<?= $y ?>" y2="<?= $y ?>" class="<?= $v ? 'gd' : 'ax' ?>"/>
      <text x="<?= $L - 8 ?>" y="<?= $y + 4 ?>" class="yl"><?= e(short($v)) ?></text>
    <?php endfor; ?>
    <?php $pts = []; foreach ($vals as $i => $d): $x = $L + $i * $bw; $pts[] = round($x + $bw / 2, 1) . ',' . $Y($d['views']); ?>
      <?php if ($d['visits']): ?><rect class="v" x="<?= round($x + $gap / 2, 1) ?>" y="<?= $Y($d['visits']) ?>" width="<?= round(max(1, $bw - $gap), 1) ?>" height="<?= round($Y(0) - $Y($d['visits']), 1) ?>" rx="2"/><?php endif; ?>
      <rect class="hit" x="<?= round($x, 1) ?>" y="<?= $T ?>" width="<?= round($bw, 1) ?>" height="<?= $ph ?>"><title><?= e(date('d/m', strtotime($dates[$i]))) ?> : <?= nf($d['visits']) ?> visiteurs, <?= nf($d['views']) ?> pages, <?= nf($d['users']) ?> connectés</title></rect>
      <?php if ($i === $n - 1 || ($i % $every === 0 && $n - 1 - $i >= $every / 2)): ?><text x="<?= round($x + $bw / 2, 1) ?>" y="<?= $h - 7 ?>" class="xl"><?= e(date('d/m', strtotime($dates[$i]))) ?></text><?php endif; ?>
    <?php endforeach; ?>
    <?php if ($n > 1): ?><polyline points="<?= implode(' ', $pts) ?>"/><?php endif; ?>
  </svg>
  <div class="au-key"><span><i style="background:#338ced"></i>visiteurs uniques</span><span><i style="background:#f5b544;height:2px;vertical-align:3px"></i>pages vues</span></div>
  <?php else: ?><p class="muted">Pas encore de visite enregistrée sur la période.</p><?php endif; ?>
</section>

<div class="au-two">
  <section class="card">
    <div class="card-head"><h2>Pages les plus consultées</h2></div>
    <?php if (!$pages): ?><p class="muted">Aucune page vue sur la période.</p><?php else: ?>
    <div class="table-wrap"><table class="t">
      <thead><tr><th scope="col">Page</th><th class="num" scope="col">Vues</th><th class="num" scope="col">Part</th></tr></thead>
      <tbody>
      <?php foreach ($pages as $p): $pc = $p['views'] / $totViews * 100; ?>
        <tr class="au-bar"><td><span class="b" style="width:<?= round($pc / ($pages[0]['views'] / $totViews * 100) * 100, 1) ?>%"></span><code><?= e($p['path']) ?></code></td>
          <td class="num"><?= nf((int) $p['views']) ?></td><td class="num muted"><?= nf(round($pc, 1)) ?> %</td></tr>
      <?php endforeach; ?>
      </tbody></table></div>
    <p class="muted small">Les adresses sont regroupées par modèle (<code>:n</code> = un numéro, <code>:id</code> = un identifiant).</p>
    <?php endif; ?>
  </section>
  <section class="card">
    <div class="card-head"><h2>Provenance</h2></div>
    <?php if (!$refs): ?><p class="muted">Aucun site d'origine connu (accès direct, favoris ou extension).</p><?php else: ?>
    <div class="table-wrap"><table class="t">
      <thead><tr><th scope="col">Site</th><th class="num" scope="col">Arrivées</th></tr></thead>
      <tbody><?php foreach ($refs as $r): ?><tr><td><?= e($r['host']) ?></td><td class="num"><?= nf((int) $r['n']) ?></td></tr><?php endforeach; ?></tbody>
    </table></div>
    <?php endif; ?>
  </section>
</div>
</div>
</div>
