<?php
use Radar\Repo\Stats;
$b = ub($u);
$isA = $kind === 'alliance';
$cat = $data['cat'];
// Adresse avec seulement ce qui diffère des valeurs par défaut.
$link = function (array $over) use ($b, $isA, $cat, $status, $q, $ally, $page) {
    $all = array_merge(['type' => $isA ? 'alliances' : 'joueurs', 'cat' => $cat, 'statut' => $status, 'q' => $q, 'alliance' => $ally, 'page' => $page], $over);
    $def = ['type' => 'joueurs', 'cat' => 'total', 'statut' => '', 'q' => '', 'alliance' => '', 'page' => 1];
    $all = array_filter($all, fn ($v, $k) => (string) $v !== (string) $def[$k], ARRAY_FILTER_USE_BOTH);
    return $b . '/classement' . ($all ? '?' . http_build_query($all) : '');
};
$pages = max(1, (int) ceil($data['count'] / 100));
$pageList = array_unique(array_filter([1, $page - 2, $page - 1, $page, $page + 1, $page + 2, $pages], fn ($x) => $x >= 1 && $x <= $pages));
sort($pageList);
?>
<div class="crumbs"><a href="<?= $b ?>"><?= e($u['name']) ?></a> › Classement</div>
<div class="head"><div><h1>Classement <?= $isA ? 'des alliances' : 'des joueurs' ?></h1>
  <p class="muted"><?= nf($data['count']) ?> <?= $isA ? 'alliances' : 'joueurs' ?><?= $q !== '' || $ally !== '' || $status !== '' ? ' correspondant aux filtres' : '' ?> · <?= e(Stats::CATEGORIES[$cat]) ?></p></div>
  <div class="seg-tabs" role="group" aria-label="Joueurs ou alliances">
    <a href="<?= e($link(['type' => 'joueurs', 'page' => 1, 'q' => '', 'alliance' => '', 'statut' => ''])) ?>" class="<?= $isA ? '' : 'on' ?>">Joueurs</a>
    <a href="<?= e($link(['type' => 'alliances', 'page' => 1, 'q' => '', 'alliance' => '', 'statut' => ''])) ?>" class="<?= $isA ? 'on' : '' ?>">Alliances</a>
  </div>
</div>

<nav class="cat-tabs" aria-label="Catégorie">
  <?php foreach (Stats::CATEGORIES as $c => $l): ?><a href="<?= e($link(['cat' => $c, 'page' => 1])) ?>" class="cat-<?= e($c) ?><?= $cat === $c ? ' on' : '' ?>"><?= e($l) ?></a><?php endforeach; ?>
</nav>

<form method="get" class="rk-filters card">
  <?php if ($isA): ?><input type="hidden" name="type" value="alliances"><?php endif; ?>
  <?php if ($cat !== 'total'): ?><input type="hidden" name="cat" value="<?= e($cat) ?>"><?php endif; ?>
  <label class="field"><span class="sr"><?= $isA ? 'Tag ou nom' : 'Pseudo' ?></span><input type="search" name="q" value="<?= e($q) ?>" placeholder="<?= $isA ? 'Tag ou nom d\'alliance' : 'Pseudo' ?>"></label>
  <?php if (!$isA): ?>
    <label class="field"><span class="sr">Alliance</span><input type="text" name="alliance" value="<?= e($ally) ?>" placeholder="Tag d'alliance" maxlength="12" style="width:150px"></label>
    <div class="seg-tabs" role="group" aria-label="Statut">
      <?php foreach (['' => 'Tous', 'actifs' => 'Actifs', 'inactifs' => 'Inactifs', 'vacances' => 'Vacances'] as $k => $l): ?>
        <a href="<?= e($link(['statut' => $k, 'page' => 1])) ?>" class="<?= $status === $k ? 'on' : '' ?>"><?= e($l) ?></a>
      <?php endforeach; ?>
    </div>
    <?php if ($status !== ''): ?><input type="hidden" name="statut" value="<?= e($status) ?>"><?php endif; ?>
  <?php endif; ?>
  <button type="submit" class="primary">Filtrer</button>
  <?php if ($q !== '' || $ally !== ''): ?><a class="small" href="<?= e($link(['q' => '', 'alliance' => '', 'page' => 1])) ?>">Effacer les filtres</a><?php endif; ?>
</form>

<section class="card">
  <div class="table-wrap"><table class="t rk-table">
    <thead><tr><th scope="col" class="num">Rang</th><th scope="col" class="num" title="Places gagnées ou perdues en 24 h">±24 h</th>
      <th scope="col"><?= $isA ? 'Alliance' : 'Joueur' ?></th><th scope="col"><?= $isA ? 'Membres' : 'Alliance' ?></th>
      <th scope="col" class="num">Points</th><th scope="col" class="num">24 h</th><th scope="col" class="num">7 jours</th>
      <?php if (!$isA): ?><th scope="col" class="num">Planètes</th><th scope="col" title="Jours où l'économie ou la recherche a progressé">Activité 7 j</th><?php endif; ?></tr></thead>
    <tbody>
    <?php foreach ($data['rows'] as $r):
        $rk = (int) $r['rank']; $rd = $r['rank_ref'] ? (int) $r['rank_ref'] - $rk : 0;
        $wk = $r['week_ref'] !== null ? (int) $r['score'] - (int) $r['week_ref'] : null; ?>
      <tr>
        <td class="num<?= $rk <= 3 ? ' r' . $rk : '' ?>"><?php if ($rk <= 3): ?><span class="medal"><?= $rk ?></span><?php else: ?><?= nf($rk) ?><?php endif; ?></td>
        <td class="num"><?php if ($rd > 0): ?><span class="rk up">▲<?= $rd ?></span><?php elseif ($rd < 0): ?><span class="rk down">▼<?= -$rd ?></span><?php else: ?><span class="rk same">=</span><?php endif; ?></td>
        <?php if ($isA): ?>
          <th scope="row"><a href="<?= $b ?>/alliance/<?= (int) $r['id'] ?>" translate="no">[<?= e($r['tag']) ?>] <?= e($r['name']) ?></a><?php if ($r['open']): ?> <span class="chip good">recrute</span><?php endif; ?></th>
          <td><?= (int) $r['member_count'] ?></td>
        <?php else: [$sl, $sc] = status_label($r['status']); ?>
          <th scope="row"><a href="<?= $b ?>/joueur/<?= (int) $r['id'] ?>" translate="no"><?= e($r['name']) ?></a> <?php if ($sl !== 'Actif'): ?><span class="chip <?= $sc ?>"><?= $sl ?></span><?php endif; ?></th>
          <td><?php if ($r['alliance_id']): ?><a href="<?= e($link(['alliance' => $r['tag'], 'page' => 1])) ?>" translate="no" title="Filtrer sur cette alliance">[<?= e($r['tag']) ?>]</a><?php endif; ?></td>
        <?php endif; ?>
        <td class="num"><strong><?= nf($r['score']) ?></strong></td>
        <td class="num <?= ($r['delta'] ?? 0) > 0 ? 'good' : (($r['delta'] ?? 0) < 0 ? 'bad' : 'muted') ?>"><?= $r['delta'] ? nfs($r['delta']) : '·' ?></td>
        <td class="num <?= $wk > 0 ? 'good' : ($wk < 0 ? 'bad' : 'muted') ?>"><?= $wk ? nfs($wk) : '·' ?></td>
        <?php if (!$isA): ?>
          <td class="num"><?= (int) $r['planets'] ?></td>
          <td><span class="act-row mini-act"><?php foreach ($r['active_days'] as $on): ?><span class="act-day <?= $on ? 'up' : 'flat' ?>"></span><?php endforeach; ?></span></td>
        <?php endif; ?>
      </tr>
    <?php endforeach; ?>
    <?php if (!$data['rows']): ?><tr><td colspan="9" class="muted"><?= $q !== '' || $ally !== '' ? 'Aucun résultat pour ces filtres.' : 'Pas encore de classement : la première collecte est en cours.' ?></td></tr><?php endif; ?>
    </tbody>
  </table></div>
  <?php if ($pages > 1): ?>
  <nav class="pager" aria-label="Pages">
    <?php if ($page > 1): ?><a class="btn small" href="<?= e($link(['page' => $page - 1])) ?>">Précédent</a><?php endif; ?>
    <?php $prev = 0; foreach ($pageList as $pn): ?>
      <?php if ($pn - $prev > 1): ?><span class="muted">…</span><?php endif; ?>
      <a class="btn small<?= $pn === $page ? ' primary' : '' ?>" href="<?= e($link(['page' => $pn])) ?>"<?= $pn === $page ? ' aria-current="page"' : '' ?>><?= $pn ?></a>
    <?php $prev = $pn; endforeach; ?>
    <?php if ($page < $pages): ?><a class="btn small" href="<?= e($link(['page' => $page + 1])) ?>">Suivant</a><?php endif; ?>
  </nav>
  <?php endif; ?>
</section>
