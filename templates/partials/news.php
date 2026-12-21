<?php
use Radar\Collector\EventWriter;
use Radar\Controller\PublicController as PC;
use Radar\Core\View;
$b = ub($u);
$sum = fn (array $types, array $c) => array_sum(array_map(fn ($t) => $c[$t] ?? 0, $types));
$actus = function (string $p) use ($b, $kind, $period, $cat, $n) {
    $all = ['qui' => $kind === 'alliance' ? 'alliances' : 'joueurs', 'periode' => $period, 'cat' => $cat, 'n' => $n, 'actus' => $p];
    $def = ['qui' => 'joueurs', 'periode' => '24h', 'cat' => 'total', 'n' => 10, 'actus' => '24h'];
    $all = array_filter($all, fn ($v, $k) => (string) $v !== (string) $def[$k], ARRAY_FILTER_USE_BOTH);
    return $b . ($all ? '?' . http_build_query($all) : '') . '#mouvements';
};

/** Bloc à onglets : $groups = [clé => [titre, types]] */
$uid = (int) $u['id'];
$gxGroups = [];
foreach (PC::NEWS_GALAXY as $t => $l) {
    $gxGroups[$t] = [$l, [$t]];
}
$tabbed = function (string $id, array $groups, array $counts) use ($lists, $b, $uid) { ?>
  <div class="ntabs" role="tablist" aria-label="Catégories">
    <?php $first = true; foreach ($groups as $key => [$label, $types]): $c = array_sum(array_map(fn ($t) => $counts[$t] ?? 0, $types)); ?>
      <button type="button" role="tab" id="t-<?= $id ?>-<?= $key ?>" aria-controls="p-<?= $id ?>-<?= $key ?>" aria-selected="<?= $first ? 'true' : 'false' ?>" tabindex="<?= $first ? '0' : '-1' ?>">
        <?= e($label) ?> <span class="cnt<?= $c ? ' has' : '' ?>"><?= nf($c) ?></span></button>
    <?php $first = false; endforeach; ?>
  </div>
  <?php $first = true; foreach ($groups as $key => [$label, $types]): ?>
    <div role="tabpanel" id="p-<?= $id ?>-<?= $key ?>" aria-labelledby="t-<?= $id ?>-<?= $key ?>"<?= $first ? '' : ' hidden' ?>>
      <?= View::partial('partials/events', ['events' => $lists[$key], 'uid' => $uid, 'showWho' => true]) ?>
      <p class="small more">
        <?php foreach ($types as $t): ?><a href="<?= $b ?>/actualites?type=<?= e($t) ?>"><?= e(EventWriter::LABELS[$t] ?? $t) ?> : liste complète</a><?php endforeach; ?>
      </p>
    </div>
  <?php $first = false; endforeach; ?>
<?php };
?>
<div class="news-head" id="mouvements">
  <h2>Mouvements</h2>
  <div class="seg-tabs" role="group" aria-label="Période des mouvements">
    <a href="<?= e($actus('24h')) ?>" class="<?= $hours === 24 ? 'on' : '' ?>">24 h</a>
    <a href="<?= e($actus('7j')) ?>" class="<?= $hours === 168 ? 'on' : '' ?>">7 jours</a>
    <a href="<?= e($actus('30j')) ?>" class="<?= $hours === 720 ? 'on' : '' ?>">30 jours</a>
  </div>
</div>

<section class="card activity" aria-labelledby="h-activity">
  <div class="card-head"><h3 id="h-activity">Activité de l'univers <span class="muted small">· événements par jour, <?= count($activity['labels']) ?> jours</span></h3></div>
  <?php $pal = ['Joueurs' => '#5CC8FF', 'Alliances' => '#A78BFA', 'Galaxie' => '#F472B6']; ?>
  <div data-bars="<?= e(json_encode(['labels' => $activity['labels'], 'series' => array_map(fn ($k, $v) => ['name' => $k, 'color' => $pal[$k], 'values' => $v], array_keys($activity['series']), $activity['series'])], JSON_UNESCAPED_UNICODE)) ?>"><p class="muted small">Chargement du graphique…</p></div>
</section>

<div class="news-grid">
  <section class="card news-card players" aria-labelledby="h-players">
    <div class="news-title"><h3 id="h-players">Joueurs</h3>
      <span class="total"><?= nf($sum(array_merge(...array_column(PC::NEWS_PLAYERS, 1)), $counts)) ?></span></div>
    <?php $tabbed('pl', PC::NEWS_PLAYERS, $counts); ?>
  </section>

  <section class="card news-card alliances" aria-labelledby="h-alliances">
    <div class="news-title"><h3 id="h-alliances">Alliances</h3>
      <span class="total"><?= nf($sum(array_merge(...array_column(PC::NEWS_ALLIANCES, 1)), $counts)) ?></span></div>
    <?php $tabbed('al', PC::NEWS_ALLIANCES, $counts); ?>
  </section>

  <section class="card news-card galaxy" aria-labelledby="h-galaxy">
    <div class="news-title"><h3 id="h-galaxy">Galaxie</h3><span class="muted small">7 derniers jours</span></div>
    <div class="gx-tiles">
      <?php foreach (PC::NEWS_GALAXY as $t => $label): ?>
        <div class="gx-tile t-<?= e($t) ?>"><span class="v"><?= nf($galaxyCounts[$t] ?? 0) ?></span><span class="l"><?= e($label) ?></span></div>
      <?php endforeach; ?>
    </div>
    <?php $gxTotal = array_sum(array_intersect_key($galaxyCounts, PC::NEWS_GALAXY)); ?>
    <?php if ($gxTotal > 0): ?><?php $tabbed('gx', $gxGroups, $galaxyCounts); ?><?php endif; ?>
    <?php $wm = $weekMap ?? null; if ($wm && $wm['planets'] > 0): $gmax = max(array_column($wm['galaxies'], 'n') ?: [1]); ?>
    <div class="weekmap">
      <h4>Carte de la semaine<?php if ($wm['at']): ?> <span class="muted small">· publiée le <?= e(dt(date('c', $wm['at']), 'd/m H:i')) ?></span><?php endif; ?></h4>
      <div class="wm-kpis">
        <div><b><?= nf($wm['planets']) ?></b><span>planètes</span></div>
        <div><b><?= nf($wm['moons']) ?></b><span>lunes</span></div>
        <div><b><?= nf($wm['systems']) ?></b><span>systèmes habités</span></div>
        <div><b><?= nf($wm['owners']) ?></b><span>joueurs présents</span></div>
      </div>
      <div class="wm-gal" role="list" aria-label="Planètes par galaxie">
        <?php foreach ($wm['galaxies'] as $g): ?>
          <a role="listitem" href="<?= e($b . '/galaxie/' . $g['g'] . '/1') ?>" class="wm-bar" title="<?= nf($g['n']) ?> planètes, <?= nf($g['moons']) ?> lunes">
            <span class="wm-fill" style="height:<?= max(6, (int) round(100 * $g['n'] / $gmax)) ?>%"></span>
            <span class="wm-n"><?= nf($g['n']) ?></span><span class="wm-g">G<?= (int) $g['g'] ?></span></a>
        <?php endforeach; ?>
      </div>
      <?php if ($wm['moonKings']): ?>
        <p class="small wm-kings"><span class="muted">Le plus de lunes :</span>
        <?php foreach ($wm['moonKings'] as $i => $k): ?><?= $i ? ' · ' : '' ?><a href="<?= e($b . '/joueur/' . (int) $k['id']) ?>" translate="no"><?= e($k['name']) ?></a> <b><?= (int) $k['moons'] ?></b><?php endforeach; ?></p>
      <?php endif; ?>
      <?php if ($gxTotal === 0): ?>
        <p class="muted small">Les nouvelles planètes, lunes et déménagements apparaîtront dès la carte suivante, comparée à celle-ci<?php if ($wm['next']): ?> (attendue vers le <?= e(dt(date('c', $wm['next']), 'd/m')) ?>)<?php endif; ?>.</p>
      <?php endif; ?>
    </div>
    <?php endif; ?>
    <p class="muted small">La carte des planètes est publiée par le jeu une fois par semaine.</p>
  </section>
</div>
