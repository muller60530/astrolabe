<?php use Radar\Repo\Stats; $b = '/u/' . (int) $u['id']; ?>
<?php if (!empty($isHome)): ?>
<div class="crumbs"><?= e(strtoupper($u['community'])) ?> · <?= e($u['name']) ?> · <a href="/univers">Changer d'univers</a></div>
<?php else: ?>
<div class="crumbs"><a href="/univers">Univers</a> › <?= e($u['name']) ?></div>
<?php endif; ?>
<div class="head">
  <div>
    <h1><?= e($u['name']) ?> <span class="muted small"><?= e(strtoupper($u['community'])) ?> · univers <?= (int) $u['number'] ?></span></h1>
    <div class="meta">
      <span>Économie x<strong><?= (int) $u['speed'] ?></strong></span>
      <span>Flotte x<strong><?= (int) $u['speed_fleet_war'] ?></strong></span>
      <span><strong><?= (int) $u['galaxies'] ?></strong> galaxies de <?= (int) $u['systems'] ?> systèmes</span>
      <span>Champ de débris <strong><?= (int) round((float) $u['debris_factor'] * 100) ?> %</strong></span>
      <span>Scores du <?= e(dt($stats['last_scores'] ?? null)) ?></span>
    </div>
  </div>
</div>

<section class="grid" aria-label="Population">
  <div class="kpi"><span class="label">Inscrits</span><span class="value"><?= nf($stats['registered'] ?? 0) ?></span></div>
  <div class="kpi"><span class="label">Actifs</span><span class="value"><?= nf($stats['active'] ?? 0) ?></span></div>
  <div class="kpi"><span class="label">Inactifs</span><span class="value"><?= nf($stats['inactive'] ?? 0) ?></span></div>
  <div class="kpi"><span class="label">Vacances</span><span class="value"><?= nf($stats['vacation'] ?? 0) ?></span></div>
  <div class="kpi"><span class="label">Alliances</span><span class="value"><?= nf($stats['alliances'] ?? 0) ?></span></div>
</section>

<div class="cols" style="margin-top:24px">
  <div class="main">
    <section class="card news-rank" id="classement" aria-labelledby="h-classement">
      <div class="card-head"><h2 id="h-classement">Classement : top et baisses</h2><a class="small" href="<?= $b ?>/classement">Classement complet</a></div>
      <div id="movers"><?= \Radar\Core\View::partial('partials/movers', compact('u', 'kind', 'cat', 'period', 'n', 'movers', 'race')) ?></div>
    </section>
  </div>
  <aside class="side">
    <section class="card">
      <div class="card-head"><h2>Top 10</h2><a class="small" href="<?= $b ?>/classement">Classement complet</a></div>
      <table class="t"><tbody>
      <?php foreach ($top as $r): ?>
        <tr class="<?= (int) $r['rank'] <= 3 ? 'r' . (int) $r['rank'] : '' ?>"><td class="num muted"><?php if ((int) $r['rank'] <= 3): ?><span class="medal"><?= (int) $r['rank'] ?></span><?php else: ?><?= (int) $r['rank'] ?><?php endif; ?></td><th scope="row"><a href="<?= $b ?>/joueur/<?= (int) $r['id'] ?>" translate="no"><?= e($r['name']) ?></a><?php if ($r['tag']): ?> <span class="muted small">[<?= e($r['tag']) ?>]</span><?php endif; ?></th><td class="num"><?= nf($r['score']) ?></td></tr>
      <?php endforeach; ?>
      <?php if (!$top): ?><tr><td class="muted">Classement en cours d'import.</td></tr><?php endif; ?>
      </tbody></table>
    </section>
    <section class="card">
      <div class="card-head"><h2>Alliances</h2><a class="small" href="<?= $b ?>/classement?type=alliances">Toutes</a></div>
      <table class="t"><tbody>
      <?php foreach ($topAlliances as $r): ?>
        <tr class="<?= (int) $r['rank'] <= 3 ? 'r' . (int) $r['rank'] : '' ?>"><td class="num muted"><?php if ((int) $r['rank'] <= 3): ?><span class="medal"><?= (int) $r['rank'] ?></span><?php else: ?><?= (int) $r['rank'] ?><?php endif; ?></td><th scope="row"><a href="<?= $b ?>/alliance/<?= (int) $r['id'] ?>" translate="no">[<?= e($r['tag']) ?>] <?= e($r['name']) ?></a></th><td class="num"><?= nf($r['score']) ?></td></tr>
      <?php endforeach; ?>
      </tbody></table>
    </section>
  </aside>
</div>

<?= \Radar\Core\View::partial('partials/news', compact('u', 'kind', 'cat', 'period', 'n', 'lists', 'hours', 'counts', 'galaxyCounts', 'activity')) ?>
<script src="<?= asset('js/charts.js') ?>" defer></script>
