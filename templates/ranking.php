<?php
use Radar\Repo\Stats;
$b = '/u/' . (int) $u['id'];
$type = $kind === 'alliance' ? 'alliances' : 'joueurs';
$link = fn(array $q) => $b . '/classement?' . http_build_query(array_merge(['type' => $type, 'cat' => $data['cat'], 'statut' => $status], $q));
$pages = max(1, (int) ceil($data['count'] / 100));
?>
<div class="crumbs"><a href="<?= $b ?>"><?= e($u['name']) ?></a> › Classement</div>
<div class="head"><h1>Classement <?= $kind === 'alliance' ? 'des alliances' : 'des joueurs' ?></h1></div>
<div class="stack">
  <div class="row between">
    <nav class="tabs" aria-label="Type">
      <a href="<?= $b ?>/classement?type=joueurs&cat=<?= e($data['cat']) ?>" class="<?= $kind === 'player' ? 'on' : '' ?>">Joueurs</a>
      <a href="<?= $b ?>/classement?type=alliances&cat=<?= e($data['cat']) ?>" class="<?= $kind === 'alliance' ? 'on' : '' ?>">Alliances</a>
    </nav>
    <?php if ($kind === 'player'): ?>
    <nav class="tabs" aria-label="Statut">
      <?php foreach (['' => 'Tous', 'actifs' => 'Actifs', 'inactifs' => 'Inactifs', 'vacances' => 'Vacances'] as $k => $l): ?>
        <a href="<?= e($link(['statut' => $k, 'page' => 1])) ?>" class="<?= $status === $k ? 'on' : '' ?>"><?= $l ?></a>
      <?php endforeach; ?>
    </nav>
    <?php endif; ?>
  </div>
  <nav class="tabs" aria-label="Catégorie">
    <?php foreach (Stats::CATEGORIES as $c => $l): ?>
      <a href="<?= e($link(['cat' => $c, 'page' => 1])) ?>" class="<?= $data['cat'] === $c ? 'on' : '' ?>"><?= e($l) ?></a>
    <?php endforeach; ?>
  </nav>
  <section class="card">
    <div class="table-wrap"><table class="t">
      <thead><tr><th scope="col" class="num">Rang</th><th scope="col"><?= $kind === 'alliance' ? 'Alliance' : 'Joueur' ?></th><th scope="col"><?= $kind === 'alliance' ? 'Membres' : 'Alliance' ?></th><th scope="col" class="num">Points</th><th scope="col" class="num">24 h</th></tr></thead>
      <tbody>
      <?php foreach ($data['rows'] as $r): ?>
        <tr>
          <td class="num<?= (int) $r['rank'] <= 3 ? ' r' . (int) $r['rank'] : '' ?>"><?php if ((int) $r['rank'] <= 3): ?><span class="medal"><?= (int) $r['rank'] ?></span><?php else: ?><?= nf($r['rank']) ?><?php endif; ?></td>
          <?php if ($kind === 'alliance'): ?>
            <th scope="row"><a href="<?= $b ?>/alliance/<?= (int) $r['id'] ?>" translate="no">[<?= e($r['tag']) ?>] <?= e($r['name']) ?></a></th>
            <td><?= (int) $r['member_count'] ?></td>
          <?php else: [$sl, $sc] = status_label($r['status']); ?>
            <th scope="row"><a href="<?= $b ?>/joueur/<?= (int) $r['id'] ?>" translate="no"><?= e($r['name']) ?></a> <?php if ($sl !== 'Actif'): ?><span class="chip <?= $sc ?>"><?= $sl ?></span><?php endif; ?></th>
            <td><?php if ($r['alliance_id']): ?><a href="<?= $b ?>/alliance/<?= (int) $r['alliance_id'] ?>" translate="no">[<?= e($r['tag']) ?>]</a><?php endif; ?></td>
          <?php endif; ?>
          <td class="num"><?= nf($r['score']) ?></td>
          <td class="num <?= ($r['delta'] ?? 0) > 0 ? 'good' : (($r['delta'] ?? 0) < 0 ? 'bad' : 'muted') ?>"><?= nfs($r['delta']) ?></td>
        </tr>
      <?php endforeach; ?>
      <?php if (!$data['rows']): ?><tr><td colspan="5" class="muted">Pas encore de classement : la première collecte est en cours.</td></tr><?php endif; ?>
      </tbody>
    </table></div>
    <?php if ($pages > 1): ?>
    <nav class="pager" aria-label="Pages">
      <?php if ($page > 1): ?><a class="btn small" href="<?= e($link(['page' => $page - 1])) ?>">Précédent</a><?php endif; ?>
      <span class="muted small">Page <?= $page ?> / <?= $pages ?></span>
      <?php if ($page < $pages): ?><a class="btn small" href="<?= e($link(['page' => $page + 1])) ?>">Suivant</a><?php endif; ?>
    </nav>
    <?php endif; ?>
  </section>
</div>
