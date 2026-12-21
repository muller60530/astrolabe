<?php
use Radar\Repo\Stats;
$b = ub($u);
// Valeurs par défaut absentes de l'adresse : /fr/dawn?periode=7j plutôt que ?qui=joueurs&periode=7j&cat=total&n=10.
$q = function (array $over) use ($b, $kind, $period, $cat, $n) {
    $all = array_merge(['qui' => $kind === 'alliance' ? 'alliances' : 'joueurs', 'periode' => $period, 'cat' => $cat, 'n' => $n], $over);
    $def = ['qui' => 'joueurs', 'periode' => '24h', 'cat' => 'total', 'n' => 10];
    $all = array_filter($all, fn ($v, $k) => (string) $v !== (string) $def[$k], ARRAY_FILTER_USE_BOTH);
    return $b . ($all ? '?' . http_build_query($all) : '') . '#classement';
};
$link = $kind === 'alliance' ? 'alliance' : 'joueur';
$table = function (array $rows, bool $up) use ($b, $link, $kind) { ?>
  <?php if (!$rows): ?>
    <p class="muted small mv-empty"><?= $up ? 'Aucune progression sur cette période.' : 'Aucune baisse sur cette période.' ?></p>
  <?php else: ?>
  <div class="table-wrap"><table class="t mv-table">
    <thead><tr><th scope="col" class="num">#</th><th scope="col"><?= $kind === 'alliance' ? 'Alliance' : 'Joueur' ?></th><th scope="col" class="num">Rang</th><th scope="col" class="num">Points</th><th scope="col" class="num">Écart</th><th scope="col" class="num">%</th></tr></thead>
    <tbody>
    <?php foreach ($rows as $i => $r): $rd = (int) $r['rank_delta']; ?>
      <tr class="<?= $up && $i < 3 ? 'r' . ($i + 1) : '' ?>">
        <td class="num"><?php if ($up && $i < 3): ?><span class="medal"><?= $i + 1 ?></span><?php else: ?><span class="muted"><?= $i + 1 ?></span><?php endif; ?></td>
        <th scope="row"><a href="<?= $b ?>/<?= $link ?>/<?= (int) $r['id'] ?>" translate="no"><?= $kind === 'alliance' ? '[' . e($r['tag']) . '] ' . e($r['name']) : e($r['name']) ?></a><?php if ($kind !== 'alliance' && $r['tag']): ?> <span class="muted small" translate="no">[<?= e($r['tag']) ?>]</span><?php endif; ?></th>
        <td class="num"><?= nf($r['rank']) ?> <?php if ($rd > 0): ?><span class="rk up" title="Places gagnées">▲<?= $rd ?></span><?php elseif ($rd < 0): ?><span class="rk down" title="Places perdues">▼<?= -$rd ?></span><?php else: ?><span class="rk same">=</span><?php endif; ?></td>
        <td class="num"><?= nf($r['score']) ?></td>
        <td class="num <?= $up ? 'good' : 'bad' ?>"><strong><?= nfs($r['delta']) ?></strong></td>
        <td class="num <?= $up ? 'good' : 'bad' ?>"><?= $r['pct'] !== null ? ($r['pct'] > 0 ? '+' : '−') . number_format(abs((float) $r['pct']), abs((float) $r['pct']) < 10 ? 1 : 0, ',', ' ') . ' %' : '—' ?></td>
      </tr>
    <?php endforeach; ?>
    </tbody></table></div>
  <?php endif; ?>
<?php };
?>
<div class="mv-bar">
  <div class="seg-tabs" role="group" aria-label="Joueurs ou alliances">
    <a href="<?= e($q(['qui' => 'joueurs'])) ?>" class="<?= $kind === 'player' ? 'on' : '' ?>" data-mv>Joueurs</a>
    <a href="<?= e($q(['qui' => 'alliances'])) ?>" class="<?= $kind === 'alliance' ? 'on' : '' ?>" data-mv>Alliances</a>
  </div>
  <div class="seg-tabs" role="group" aria-label="Période">
    <?php foreach (Stats::PERIODS as $k => $l): ?><a href="<?= e($q(['periode' => $k])) ?>" class="<?= $period === $k ? 'on' : '' ?>" data-mv><?= e($l) ?></a><?php endforeach; ?>
  </div>
  <div class="seg-tabs small-tabs" role="group" aria-label="Nombre de lignes">
    <a href="<?= e($q(['n' => 10])) ?>" class="<?= $n === 10 ? 'on' : '' ?>" data-mv>Top 10</a>
    <a href="<?= e($q(['n' => 25])) ?>" class="<?= $n === 25 ? 'on' : '' ?>" data-mv>Top 25</a>
  </div>
</div>
<nav class="cat-tabs" aria-label="Catégorie de classement">
  <?php foreach (Stats::CATEGORIES as $k => $l): ?><a href="<?= e($q(['cat' => $k])) ?>" class="cat-<?= e($k) ?><?= $cat === $k ? ' on' : '' ?>"<?= $cat === $k ? ' aria-current="true"' : '' ?> data-mv><?= e($l) ?></a><?php endforeach; ?>
</nav>
<div class="race">
  <div class="race-head"><h3>Course en tête <span class="muted small">· les 5 premiers en <?= e(Stats::CATEGORIES[$cat]) ?>, <?= e(Stats::PERIODS[$period]) ?></span></h3></div>
  <div class="race-chart" data-lines="<?= e(json_encode($race + ['title' => 'Évolution des points des 5 premiers', 'toggle' => true], JSON_UNESCAPED_UNICODE)) ?>"><p class="muted small">Chargement du graphique…</p></div>
</div>
<div class="mv-cols">
  <section class="mv-col up" aria-labelledby="mv-up"><h3 id="mv-up"><span class="arrow" aria-hidden="true">▲</span> Meilleures progressions</h3><?php $table($movers['top'], true); ?></section>
  <section class="mv-col down" aria-labelledby="mv-down"><h3 id="mv-down"><span class="arrow" aria-hidden="true">▼</span> Plus fortes baisses</h3><?php $table($movers['flop'], false); ?></section>
</div>
<p class="muted small mv-note"><?php if ($movers['since']): ?>Comparé au relevé du <?= e(dt($movers['since'], strlen($movers['since']) > 10 ? 'd/m/Y H:i' : 'd/m/Y')) ?>. <?php endif; ?>Classements publiés par le jeu toutes les heures.</p>
