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
    <section class="card">
      <div class="card-head">
        <?php $since = !empty($stats['first_import']) ? time() - strtotime($stats['first_import'] . ' UTC') : 86400; ?>
        <h2><?= $since < 86400 ? 'Progressions depuis le premier relevé' : 'Progressions sur 24 h' ?><?php if ($since < 86400): ?> <span class="muted small">(<?= e(ago($stats['first_import'])) ?>)</span><?php endif; ?></h2>
        <nav class="tabs" aria-label="Catégorie">
          <?php foreach (['total', 'economy', 'research', 'military', 'military_destroyed', 'honor'] as $c): ?>
            <a href="<?= $b ?>?cat=<?= $c ?>" class="<?= $cat === $c ? 'on' : '' ?>"><?= e(Stats::CATEGORIES[$c]) ?></a>
          <?php endforeach; ?>
        </nav>
      </div>
      <div class="side-by-side">
        <?php foreach (['top' => 'Meilleures', 'flop' => 'Plus fortes baisses'] as $k => $label): ?>
        <div>
          <h3><?= $label ?></h3>
          <table class="t"><thead><tr><th scope="col">Joueur</th><th scope="col" class="num">Écart</th><th scope="col" class="num">Points</th></tr></thead><tbody>
          <?php foreach ($tf[$k] as $r): ?>
            <tr><td><a href="<?= $b ?>/joueur/<?= (int) $r['id'] ?>" translate="no"><?= e($r['name']) ?></a></td>
              <td class="num <?= $r['delta'] >= 0 ? 'good' : 'bad' ?>"><?= nfs($r['delta']) ?></td>
              <td class="num muted"><?= nf($r['score']) ?></td></tr>
          <?php endforeach; ?>
          <?php if (!$tf[$k]): ?><tr><td colspan="3" class="muted"><?= $k === 'flop' ? 'Aucune baisse sur 24 h.' : 'Disponible après le deuxième relevé des classements (moins d\'une heure).' ?></td></tr><?php endif; ?>
          </tbody></table>
        </div>
        <?php endforeach; ?>
      </div>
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
    <section class="card">
      <div class="card-head"><h2>Actualités</h2><a class="small" href="<?= $b ?>/actualites">Tout voir</a></div>
      <?= \Radar\Core\View::partial('partials/events', ['events' => $events, 'uid' => (int) $u['id'], 'showWho' => true]) ?>
    </section>
  </aside>
</div>
