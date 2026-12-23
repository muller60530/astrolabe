<?php
use Radar\Controller\TrackingController as T;
/** @var array $by @var array $daily @var array $rows */
$net = array_sum(array_map(fn($r) => $r['net_msu'], $by));
$gain = array_sum(array_map(fn($r) => $r['gain_msu'], $by));
$lost = array_sum(array_map(fn($r) => (float) $r['lost'], $by));
$qs = fn(array $o = []) => '/compte/suivi?' . http_build_query(array_filter(array_merge(['jours' => $days, 'univers' => $uni ?: null, 'type' => $kind ?: null, 'q' => $q ?: null], $o), fn($v) => $v !== null && $v !== ''));
$sign = fn(float $v) => ($v > 0 ? '+' : ($v < 0 ? '−' : '')) . short(abs($v));
$res = fn(array $d) => implode(' · ', array_filter([
    !empty($d['metal']) ? 'M ' . ($d['metal'] < 0 ? '−' : '') . short(abs((int) $d['metal'])) : '',
    !empty($d['crystal']) ? 'C ' . ($d['crystal'] < 0 ? '−' : '') . short(abs((int) $d['crystal'])) : '',
    !empty($d['deuterium']) ? 'D ' . ($d['deuterium'] < 0 ? '−' : '') . short(abs((int) $d['deuterium'])) : '',
]));
$labels = ['win' => 'Victoire', 'loss' => 'Défaite', 'draw' => 'Nul', 'resources' => 'Ressources', 'ships' => 'Vaisseaux', 'darkmatter' => 'Antimatière', 'combat' => 'Combat (pirates)', 'delay' => 'Retard', 'lost' => 'Flotte perdue', 'nothing' => 'Rien'];
?>
<div class="head"><div><h1>Suivi du compte</h1>
  <div class="meta"><span>Rapports de combat, recyclages et expéditions envoyés par l'extension</span><span><a href="/compte">Mon compte</a></span></div></div>
  <form method="get" action="/compte/suivi" class="row">
    <?php if (count($universes) > 1): ?><label class="sr" for="tr-u">Univers</label><select id="tr-u" name="univers" class="small" onchange="this.form.submit()">
      <?php foreach ($universes as $x): ?><option value="<?= (int) $x['id'] ?>"<?= (int) $x['id'] === $uni ? ' selected' : '' ?>><?= e($x['name'] ?: ($x['host'] ?: 'Univers inconnu')) ?></option><?php endforeach; ?>
    </select><?php else: ?><input type="hidden" name="univers" value="<?= (int) $uni ?>"><?php endif; ?>
    <div class="tabs" role="group" aria-label="Période">
      <?php foreach (T::PERIODS as $k => $l): ?><button type="submit" name="jours" value="<?= e((string) $k) ?>"<?= (string) $k === $days ? ' aria-pressed="true"' : '' ?>><?= e($l) ?></button><?php endforeach; ?>
    </div>
  </form>
</div>

<?php if (!$universes): ?>
<section class="card">
  <h2>Rien pour l'instant</h2>
  <p>Le suivi se remplit avec l'extension Radar Galactique Companion :</p>
  <ol>
    <li>dans « Mon compte », crée un jeton d'extension et colle-le dans les réglages de l'extension ;</li>
    <li>coche « J'autorise ces envois », puis « Envoi automatique du journal » ;</li>
    <li>ouvre tes messages dans le jeu (combats, recyclages, expéditions) : chaque rapport affiché arrive ici.</li>
  </ol>
</section>
<?php else: ?>

<section class="grid tr-kpis" aria-label="Résumé">
  <div class="kpi"><span class="label">Bilan net</span><span class="value <?= $net >= 0 ? 'good' : 'bad' ?>"><?= e($sign($net)) ?></span><span class="sub"><span>unités standard (métal)</span></span></div>
  <div class="kpi"><span class="label">Gains</span><span class="value good"><?= e(short($gain)) ?></span><span class="sub"><span>butins, récoltes, expéditions</span></span></div>
  <div class="kpi"><span class="label">Pertes</span><span class="value bad"><?= e(short($lost)) ?></span><span class="sub"><span>valeur des unités perdues au combat</span></span></div>
  <div class="kpi"><span class="label">Antimatière</span><span class="value"><?= e(short((float) $by['expedition']['darkmatter'])) ?></span><span class="sub"><span>trouvée en expédition</span></span></div>
</section>

<section class="card">
  <h2>Gains et pertes par activité</h2>
  <table class="t">
    <thead><tr><th scope="col">Activité</th><th class="num" scope="col">Rapports</th><th class="num" scope="col">Métal</th><th class="num" scope="col">Cristal</th><th class="num" scope="col">Deutérium</th><th class="num" scope="col">Pertes</th><th class="num" scope="col">Net (USM)</th><th scope="col">Détail</th></tr></thead>
    <tbody>
    <?php foreach (T::KINDS as $k => $l): $r = $by[$k]; ?>
      <tr>
        <th scope="row"><a href="<?= e($qs(['type' => $k, 'page' => null])) ?>#journal"><?= e($l) ?></a></th>
        <td class="num"><?= nf((int) $r['n']) ?></td>
        <td class="num"><?= e(nfs((int) $r['metal'])) ?></td><td class="num"><?= e(nfs((int) $r['crystal'])) ?></td><td class="num"><?= e(nfs((int) $r['deuterium'])) ?></td>
        <td class="num"><?= (int) $r['lost'] ? nf((int) $r['lost']) : '—' ?></td>
        <td class="num <?= $r['net_msu'] >= 0 ? 'good' : 'bad' ?>"><b><?= e($sign((float) $r['net_msu'])) ?></b></td>
        <td class="small muted"><?php if ($k === 'combat'): ?><?= nf((int) $r['wins']) ?> victoire(s), <?= nf((int) $r['losses']) ?> défaite(s)<?= (int) $r['enemy_lost'] ? ' · pertes infligées ' . e(short((float) $r['enemy_lost'])) : '' ?><?= (int) $r['debris'] ? ' · débris créés ' . e(short((float) $r['debris'])) : '' ?>
          <?php elseif ($k === 'debris'): ?><?= (int) $r['ships'] ? nf((int) $r['ships']) . ' recycleurs envoyés' : '' ?>
          <?php else: ?><?= (int) $r['ships'] ? nf((int) $r['ships']) . ' vaisseaux trouvés · ' : '' ?><?= nf((int) $r['expe_nothing']) ?> sans rien · <?= nf((int) $r['expe_lost']) ?> flotte(s) perdue(s)<?php endif; ?></td>
      </tr>
    <?php endforeach; ?>
    </tbody>
  </table>
  <p class="muted small">Unités standard : 1 cristal = 1,5 métal, 1 deutérium = 3 métal. Le butin pris par un attaquant quand tu défends compte en négatif.</p>
</section>

<section class="card">
  <h2>Rentabilité par jour</h2>
  <?php if (!$daily): ?><p class="muted">Pas de rapport sur la période.</p><?php else:
    $max = 1.0; foreach ($daily as $d) { $max = max($max, $d['combat'] + $d['debris'] + $d['expedition'], $d['lost']); }
    $n = count($daily); $W = 760; $H = 200; $bw = max(4, min(36, ($W - 40) / $n - 4)); $mid = 120; $sc = ($mid - 10) / $max; $sc2 = ($H - $mid - 10) / $max; $i = 0; ?>
  <svg class="tr-chart" viewBox="0 0 <?= $W ?> <?= $H + 18 ?>" role="img" aria-label="Gains et pertes par jour">
    <line x1="30" x2="<?= $W ?>" y1="<?= $mid ?>" y2="<?= $mid ?>" class="axis"/>
    <?php foreach ($daily as $day => $d): $x = 34 + $i * (($W - 40) / $n); $y = $mid;
      foreach (['expedition', 'debris', 'combat'] as $k): $v = max(0.0, $d[$k]); if (!$v) continue; $h = $v * $sc; $y -= $h; ?>
      <rect x="<?= round($x, 1) ?>" y="<?= round($y, 1) ?>" width="<?= round($bw, 1) ?>" height="<?= round($h, 1) ?>" class="b-<?= $k ?>"><title><?= e(date('d/m', strtotime($day))) ?> · <?= e(T::KINDS[$k]) ?> <?= e(short($v)) ?></title></rect>
      <?php endforeach; if ($d['lost'] > 0): ?>
      <rect x="<?= round($x, 1) ?>" y="<?= $mid ?>" width="<?= round($bw, 1) ?>" height="<?= round($d['lost'] * $sc2, 1) ?>" class="b-lost"><title><?= e(date('d/m', strtotime($day))) ?> · pertes <?= e(short($d['lost'])) ?></title></rect>
      <?php endif; if ($n <= 31 || $i % (int) ceil($n / 15) === 0): ?><text x="<?= round($x + $bw / 2, 1) ?>" y="<?= $H + 14 ?>" class="lbl"><?= e(date('d/m', strtotime($day))) ?></text><?php endif; $i++; ?>
    <?php endforeach; ?>
  </svg>
  <div class="tr-legend small"><span><i class="b-expedition"></i>Expéditions</span><span><i class="b-debris"></i>Recyclages</span><span><i class="b-combat"></i>Butins</span><span><i class="b-lost"></i>Pertes</span></div>
  <?php endif; ?>
</section>

<section class="card">
  <h2>Évolution du compte</h2>
  <?php if (!$player): ?>
    <p class="muted">Le joueur n'est pas encore relié : il le sera au prochain rapport envoyé par l'extension 1.31 ou plus récente.</p>
  <?php elseif (!$scores): ?>
    <p class="muted">Pas encore de points relevés pour <?= e($player['name']) ?> sur la période.</p>
  <?php else: $f = $scores[0]; $l = $scores[count($scores) - 1]; ?>
    <div class="grid tr-kpis">
      <?php foreach (['total' => 'Points', 'economy' => 'Économie', 'research' => 'Recherche', 'military' => 'Militaire'] as $c => $lb): $dv = (int) $l[$c] - (int) $f[$c]; ?>
      <div class="kpi"><span class="label"><?= e($lb) ?></span><span class="value"><?= e(short((int) $l[$c])) ?></span><span class="sub"><span class="<?= $dv >= 0 ? 'good' : 'bad' ?>"><?= e($sign((float) $dv)) ?></span></span></div>
      <?php endforeach; ?>
      <div class="kpi"><span class="label">Rang</span><span class="value"><?= nf((int) $l['r_total']) ?></span><span class="sub"><?php $dr = (int) $f['r_total'] - (int) $l['r_total']; ?><span class="<?= $dr >= 0 ? 'good' : 'bad' ?>"><?= $dr > 0 ? '▲ ' . $dr : ($dr < 0 ? '▼ ' . -$dr : '=') ?></span></span></div>
    </div>
    <p class="small"><a href="<?= e(ub((int) $player['universe_id'], '/joueur/' . (int) $player['id'])) ?>">Graphique détaillé de <?= e($player['name']) ?></a></p>
  <?php endif; ?>
</section>

<section class="card" id="journal">
  <div class="card-head"><h2>Journal détaillé <span class="muted small"><?= nf($total) ?> rapport(s)</span></h2>
    <form method="get" action="/compte/suivi#journal" class="tr-filter">
      <input type="hidden" name="jours" value="<?= e($days) ?>"><input type="hidden" name="univers" value="<?= (int) $uni ?>">
      <select name="type" class="small"><option value="">Tout</option><?php foreach (T::KINDS as $k => $l): ?><option value="<?= $k ?>"<?= $k === $kind ? ' selected' : '' ?>><?= e($l) ?></option><?php endforeach; ?></select>
      <input type="search" name="q" value="<?= e($q) ?>" placeholder="Coordonnées ou adversaire" class="small">
      <button type="submit" class="small">Filtrer</button>
    </form></div>
  <table class="t">
    <thead><tr><th scope="col">Date</th><th scope="col">Type</th><th scope="col">Résultat</th><th scope="col">Lieu</th><th scope="col">Ressources</th><th class="num" scope="col">Pertes</th><th scope="col">Note</th></tr></thead>
    <tbody>
    <?php foreach ($rows as $r): $d = $r['data']; $v = T::msu(['metal' => $d['metal'] ?? 0, 'crystal' => $d['crystal'] ?? 0, 'deuterium' => $d['deuterium'] ?? 0]); ?>
      <tr>
        <td class="small"><?= e(dt($r['happened_at'], 'd/m H:i')) ?></td>
        <td><?= e(T::KINDS[$r['kind']] ?? $r['kind']) ?></td>
        <td class="<?= in_array($d['result'] ?? '', ['loss', 'lost'], true) ? 'bad' : (in_array($d['result'] ?? '', ['win', 'resources', 'ships', 'darkmatter'], true) || $r['kind'] === 'debris' ? 'good' : '') ?>"><?= e($r['kind'] === 'debris' ? 'Récolte' : ($labels[$d['result'] ?? ''] ?? ($d['result'] ?? ''))) ?></td>
        <td class="small"><?= !empty($d['coords']) && $uni && preg_match('/^(\d+):(\d+):(\d+)$/', (string) $d['coords'], $m) ? coords_link($uni, (int) $m[1], (int) $m[2], (int) $m[3]) : e($d['coords'] ?? '') ?></td>
        <td class="small <?= $v < 0 ? 'bad' : '' ?>"><?= e($res($d)) ?><?= !empty($d['darkmatter']) ? ' · AM ' . e(short((int) $d['darkmatter'])) : '' ?><?= $r['kind'] === 'expedition' && !empty($d['ships']) ? ' · ' . nf((int) $d['ships']) . ' vaisseaux' : '' ?></td>
        <td class="num small"><?= !empty($d['lost']) ? e(short((int) $d['lost'])) : '' ?></td>
        <td class="small muted"><?= e($d['note'] ?? '') ?></td>
      </tr>
    <?php endforeach; ?>
    <?php if (!$rows): ?><tr><td colspan="7" class="muted">Aucun rapport pour ces filtres.</td></tr><?php endif; ?>
    </tbody>
  </table>
  <?php if ($total > 100): ?><div class="row" style="margin-top:10px">
    <?php if ($page > 1): ?><a class="btn small" href="<?= e($qs(['page' => $page - 1])) ?>#journal">← Plus récents</a><?php endif; ?>
    <span class="muted small">Page <?= $page ?> / <?= (int) ceil($total / 100) ?></span>
    <?php if ($page * 100 < $total): ?><a class="btn small" href="<?= e($qs(['page' => $page + 1])) ?>#journal">Plus anciens →</a><?php endif; ?>
  </div><?php endif; ?>
</section>
<?php endif; ?>

<style>
.tr-kpis { grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); margin-bottom: 18px; }
.tr-chart { width: 100%; height: auto; max-height: 260px; }
.tr-filter { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.tr-filter select, .tr-filter input, .tr-filter button { width: auto; margin: 0; }
.tr-filter input[type=search] { min-width: 220px; }
.tr-chart .axis { stroke: var(--line, #2a3440); }
.tr-chart .lbl { font-size: 10px; fill: var(--muted, #8b98a5); text-anchor: middle; }
.b-expedition { fill: #4f9de0; background: #4f9de0; } .b-debris { fill: #3cb98c; background: #3cb98c; } .b-combat { fill: #e5a43b; background: #e5a43b; } .b-lost { fill: #d4574b; background: #d4574b; }
.tr-legend { display: flex; gap: 14px; flex-wrap: wrap; margin-top: 6px; } .tr-legend i { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 5px; vertical-align: -1px; }
</style>
