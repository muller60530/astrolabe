<?php
use Radar\Repo\Stats;
$b = '/u/' . (int) $u['id'];
$isA = $kind === 'alliance';
$qs = fn (array $over) => $b . '/comparer?' . http_build_query(array_filter(array_merge(['qui' => $isA ? 'alliances' : null, 'ids' => implode(',', $ids), 'cat' => $cat, 'periode' => $period], $over), fn ($v) => $v !== null && $v !== ''));
$without = fn (int $id) => $qs(['ids' => implode(',', array_diff($ids, [$id]))]);
// Profil : position dans chaque classement, ramenée à 100 (100 = premier, 0 = dernier).
$axes = Stats::CATEGORIES;
$radar = ['axes' => array_values($axes), 'series' => array_map(fn ($r) => [
    'name' => $isA ? '[' . $r['tag'] . ']' : $r['name'], 'color' => $r['color'],
    'values' => array_map(fn ($k) => $r['r_' . $k] ? round(100 * (1 - ((int) $r['r_' . $k] - 1) / $total), 1) : 0, array_keys($axes)),
], $rows)];
?>
<div class="crumbs"><a href="<?= $b ?>"><?= e($u['name']) ?></a> › Comparer</div>
<div class="head"><div><h1>Comparer</h1><p class="muted">Jusqu'à 6 <?= $isA ? 'alliances' : 'joueurs' ?> côte à côte : courbes, profil et scores.</p></div>
  <div class="seg-tabs" role="group" aria-label="Joueurs ou alliances">
    <a href="<?= $b ?>/comparer" class="<?= $isA ? '' : 'on' ?>">Joueurs</a>
    <a href="<?= $b ?>/comparer?qui=alliances" class="<?= $isA ? 'on' : '' ?>">Alliances</a>
  </div>
</div>

<section class="card cmp-pick">
  <div class="cmp-chips">
    <?php foreach ($rows as $r): ?>
      <span class="cmp-chip" style="--c: <?= e($r['color']) ?>"><span class="sw"></span>
        <a href="<?= $b ?>/<?= $isA ? 'alliance' : 'joueur' ?>/<?= (int) $r['id'] ?>" translate="no"><?= e($r['name']) ?></a><?php if (!$isA && $r['tag']): ?> <span class="muted small" translate="no">[<?= e($r['tag']) ?>]</span><?php endif; ?>
        <a class="x" href="<?= e($without((int) $r['id'])) ?>" aria-label="Retirer">×</a></span>
    <?php endforeach; ?>
    <?php if (count($rows) < 6): ?>
    <form method="get" action="<?= $b ?>/comparer" class="cmp-add">
      <?php if ($isA): ?><input type="hidden" name="qui" value="alliances"><?php endif; ?>
      <input type="hidden" name="ids" value="<?= e(implode(',', $ids)) ?>">
      <input type="hidden" name="cat" value="<?= e($cat) ?>"><input type="hidden" name="periode" value="<?= e($period) ?>">
      <label class="sr" for="cmp-add"><?= $isA ? 'Tag ou nom d\'alliance' : 'Pseudo du joueur' ?></label>
      <input id="cmp-add" type="text" name="ajout" placeholder="<?= $isA ? 'Ajouter une alliance (tag ou nom)' : 'Ajouter un joueur (pseudo)' ?>" autocomplete="off" required>
      <button type="submit" class="primary">Ajouter</button>
    </form>
    <?php endif; ?>
  </div>
  <?php if ($notFound): ?><p class="bad small">Aucun résultat pour « <span translate="no"><?= e($notFound) ?></span> ».</p><?php endif; ?>
</section>

<?php if (!$rows): ?>
  <section class="card cmp-empty"><h2>Choisis qui comparer</h2>
    <p class="muted">Ajoute un premier <?= $isA ? 'tag d\'alliance' : 'pseudo' ?> ci-dessus, ou clique sur « Comparer » depuis une fiche.</p></section>
<?php else: ?>
<div class="cmp-grid">
  <section class="card">
    <div class="card-head"><h2>Évolution</h2>
      <div class="seg-tabs" role="group" aria-label="Période">
        <?php foreach (Stats::PERIODS + ['tout' => 'Tout'] as $k => $l): ?><a href="<?= e($qs(['periode' => $k])) ?>" class="<?= $period === $k ? 'on' : '' ?>"><?= e($l) ?></a><?php endforeach; ?>
      </div>
    </div>
    <nav class="cat-tabs" aria-label="Catégorie">
      <?php foreach (Stats::CATEGORIES as $k => $l): ?><a href="<?= e($qs(['cat' => $k])) ?>" class="cat-<?= e($k) ?><?= $cat === $k ? ' on' : '' ?>"><?= e($l) ?></a><?php endforeach; ?>
    </nav>
    <div data-lines="<?= e(json_encode($chart, JSON_UNESCAPED_UNICODE)) ?>"><p class="muted small">Chargement du graphique…</p></div>
  </section>
  <section class="card">
    <div class="card-head"><h2>Profil</h2></div>
    <p class="muted small">Position dans chaque classement : 100 = premier de l'univers, 0 = dernier.</p>
    <div data-radar="<?= e(json_encode($radar, JSON_UNESCAPED_UNICODE)) ?>"></div>
  </section>
</div>

<section class="card" style="margin-top:18px">
  <div class="card-head"><h2>Scores et rangs</h2></div>
  <div class="table-wrap"><table class="t cmp-table">
    <thead><tr><th scope="col">Catégorie</th><?php foreach ($rows as $r): ?><th scope="col" class="num" style="--c: <?= e($r['color']) ?>"><span class="sw"></span> <span translate="no"><?= e($isA ? '[' . $r['tag'] . ']' : $r['name']) ?></span></th><?php endforeach; ?></tr></thead>
    <tbody>
    <?php foreach (Stats::CATEGORIES as $k => $l):
        $best = $k === 'military_lost' ? null : max(array_map(fn ($r) => (int) $r[$k], $rows)); ?>
      <tr><th scope="row"><?= e($l) ?></th>
        <?php foreach ($rows as $r): ?>
          <td class="num<?= count($rows) > 1 && (int) $r[$k] === $best && $best > 0 ? ' best' : '' ?>">
            <strong><?= nf($r[$k]) ?></strong>
            <span class="muted small">#<?= nf($r['r_' . $k]) ?></span>
            <?php if ($r['d_' . $k]): ?><span class="small <?= $r['d_' . $k] > 0 ? 'good' : 'bad' ?>"><?= nfs($r['d_' . $k]) ?></span><?php endif; ?>
          </td>
        <?php endforeach; ?></tr>
    <?php endforeach; ?>
    <?php if (!$isA): ?>
      <tr><th scope="row">Planètes</th><?php foreach ($rows as $r): ?><td class="num"><?= nf($r['planets']) ?></td><?php endforeach; ?></tr>
      <tr><th scope="row">Statut</th><?php foreach ($rows as $r): ?><?php [$sl, $sc] = status_label((string) $r['status']); ?><td class="num"><span class="chip <?= $sc ?>"><?= e($sl) ?></span></td><?php endforeach; ?></tr>
    <?php endif; ?>
    </tbody>
  </table></div>
  <p class="muted small">Le petit chiffre coloré est l'écart sur 24 h.</p>
</section>
<?php endif; ?>
<script src="<?= asset('js/charts.js') ?>" defer></script>
