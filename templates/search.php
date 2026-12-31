<?php $b = ub($u); ?>
<div class="crumbs"><a href="<?= $b ?>"><?= e($u['name']) ?></a> › Recherche</div>
<h1>Résultats pour « <?= e($q) ?> »</h1>
<?php if (!$res['players'] && !$res['alliances'] && !$res['planets']): ?>
  <p class="muted">Aucun résultat. Essaie un pseudo partiel, un tag d'alliance ou des coordonnées (1:234:8).</p>
<?php endif; ?>
<div class="stack">
<?php if ($res['planets']): ?>
  <section class="card"><h2>Coordonnées</h2>
    <table class="t"><tbody>
    <?php foreach ($res['planets'] as $p): ?>
      <tr><td class="coords"><?= coords_link($u, (int) $p['galaxy'], (int) $p['system'], (int) $p['position']) ?></td><td><?= e($p['name']) ?></td>
        <td><?php if ($p['pid']): ?><a href="<?= $b ?>/joueur/<?= (int) $p['pid'] ?>" translate="no"><?= e($p['player_name']) ?></a><?php endif; ?></td>
        <td><?= !empty($p['moon_size']) || !empty($p['moon_game_id']) ? 'Lune' : '' ?></td></tr>
    <?php endforeach; ?>
    </tbody></table>
  </section>
<?php endif; ?>
<?php if ($res['players']): ?>
  <section class="card"><h2>Joueurs</h2>
    <div class="table-wrap"><table class="t"><thead><tr><th scope="col">Pseudo</th><th scope="col">Alliance</th><th scope="col">Statut</th><th scope="col" class="num">Rang</th><th scope="col" class="num">Points</th></tr></thead><tbody>
    <?php foreach ($res['players'] as $p): [$sl, $sc] = status_label($p['status']); ?>
      <tr><th scope="row"><a href="<?= $b ?>/joueur/<?= (int) $p['id'] ?>" translate="no"><?= e($p['name']) ?></a><?php if ($p['old_match']): ?> <span class="muted small">(ancien pseudo : <?= e($p['old_match']) ?>)</span><?php endif; ?></th>
        <td><?= $p['tag'] ? '[' . e($p['tag']) . ']' : '' ?></td><td><span class="chip <?= $sc ?>"><?= $sl ?></span></td>
        <td class="num"><?= nf($p['r_total']) ?></td><td class="num"><?= nf($p['total']) ?></td></tr>
    <?php endforeach; ?>
    </tbody></table></div>
  </section>
<?php endif; ?>
<?php if ($res['alliances']): ?>
  <section class="card"><h2>Alliances</h2>
    <table class="t"><thead><tr><th scope="col">Alliance</th><th scope="col" class="num">Membres</th><th scope="col" class="num">Rang</th><th scope="col" class="num">Points</th></tr></thead><tbody>
    <?php foreach ($res['alliances'] as $a): ?>
      <tr><th scope="row"><a href="<?= $b ?>/alliance/<?= (int) $a['id'] ?>" translate="no">[<?= e($a['tag']) ?>] <?= e($a['name']) ?></a></th>
        <td class="num"><?= (int) $a['member_count'] ?></td><td class="num"><?= nf($a['r_total']) ?></td><td class="num"><?= nf($a['total']) ?></td></tr>
    <?php endforeach; ?>
    </tbody></table>
  </section>
<?php endif; ?>
</div>
