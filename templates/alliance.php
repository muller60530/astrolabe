<?php
use Radar\Core\Csrf;
use Radar\Core\View;
use Radar\Repo\Stats;
$b = ub($u);
$totalPlanets = array_sum(array_column($share, 'n')) ?: 1;
?>
<div class="crumbs"><a href="<?= $b ?>"><?= e($u['name']) ?></a> › <a href="<?= $b ?>/classement?type=alliances">Alliances</a> › [<?= e($a['tag']) ?>]</div>
<section class="head">
  <div>
    <div class="title-row">
      <h1>[<?= e($a['tag']) ?>] <?= e($a['name']) ?></h1>
      <button type="button" class="chip share-link" data-copy="<?= e(\Radar\Core\Config::appUrl() . strtok((string) ($_SERVER['REQUEST_URI'] ?? ''), '?#')) ?>" title="Copier le lien de cette fiche">🔗 Copier le lien</button>
      <?php if ($a['open'] !== null): ?><span class="chip <?= $a['open'] ? 'good' : 'muted' ?>">Recrutement <?= $a['open'] ? 'ouvert' : 'fermé' ?></span><?php endif; ?>
      <?php if ($a['deleted_at']): ?><span class="chip bad">Dissoute</span><?php endif; ?>
    </div>
    <div class="meta">
      <span>Rang <strong><?= nf($a['r_total']) ?></strong></span>
      <span><strong><?= (int) $a['member_count'] ?></strong> membres</span>
      <?php if ($a['found_date']): ?><span>Fondée le <?= e(dt($a['found_date'], 'd/m/Y')) ?></span><?php endif; ?>
      <?php if ($a['homepage'] && preg_match('#^https?://#', $a['homepage'])): ?><span><a href="<?= e($a['homepage']) ?>" rel="nofollow noopener" target="_blank">Site de l'alliance</a></span><?php endif; ?>
    </div>
  </div>
  <div class="row">
  <form method="post" action="<?= $b ?>/surveiller" class="inline">
    <input type="hidden" name="_csrf" value="<?= e(Csrf::token()) ?>"><input type="hidden" name="alliance_id" value="<?= (int) $a['id'] ?>">
    <button type="submit" class="<?= $watching ? 'primary' : 'btn outline-amber' ?>" aria-pressed="<?= $watching ? 'true' : 'false' ?>"><?= $watching ? 'Surveillée' : 'Surveiller l\'alliance' ?></button>
  </form>
  <a class="btn" href="<?= $b ?>/comparer?qui=alliances&amp;ids=<?= (int) $a['id'] ?>">Comparer</a>
  </div>
</section>

<?= \Radar\Core\View::partial('partials/scoreboard', ['cur' => $a, 'refs' => $refs, 'id' => 'al']) ?>

<div data-tabs aria-label="Sections de l'alliance" style="margin-top:20px">
  <div data-tab="Progression" data-tab-icon="chart" id="progression">
    <section class="card" data-chart data-src="/api/v1/u/<?= (int) $u['id'] ?>/alliances/<?= (int) $a['id'] ?>/series">
      <div class="card-head">
        <div><h2>Progression de l'alliance</h2><div class="chart-tip" aria-live="polite"></div></div>
        <div class="row">
          <label class="sr" for="chart-cat">Catégorie</label>
          <select id="chart-cat" data-chart-cat><?php foreach (Stats::CATEGORIES as $c => $l): ?><option value="<?= $c ?>"><?= e($l) ?></option><?php endforeach; ?></select>
          <div class="tabs" role="group" aria-label="Période"><button type="button" data-range="7j">7 j</button><button type="button" data-range="30j" aria-pressed="true">30 j</button><button type="button" data-range="tout">Tout</button></div>
        </div>
      </div>
      <div data-chart-box><p class="muted">Chargement…</p></div>
    </section>
    <?= \Radar\Core\View::partial('partials/minis', ['src' => '/api/v1/u/' . (int) $u['id'] . '/alliances/' . (int) $a['id'] . '/series']) ?>
    <?= \Radar\Core\View::partial('partials/hourly', ['rows' => $breakdown]) ?>
    <?= \Radar\Core\View::partial('partials/history', ['h' => $history]) ?>
    </div>
  <?php $mv = $movers ?? []; if (array_filter($mv)): $CAT = \Radar\Repo\Stats::CATEGORIES;
    // Texte prêt à coller dans Discord (gras et listes Markdown)
    $dtxt = '**[' . $a['tag'] . '] Top & flop du jour** · ' . $u['name'] . "\n";
    foreach ($mv as $ck => $rows) { if (!$rows) continue; $top = array_slice(array_filter($rows, fn ($r) => (float) $r['delta'] > 0), 0, 3); $flop = array_slice(array_reverse(array_filter($rows, fn ($r) => (float) $r['delta'] < 0)), 0, 3);
      if (!$top && !$flop) continue; $dtxt .= "\n__" . ($CAT[$ck] ?? $ck) . "__\n";
      foreach ($top as $r) $dtxt .= '🟢 ' . $r['name'] . ' +' . nf((float) $r['delta']) . "\n";
      foreach ($flop as $r) $dtxt .= '🔴 ' . $r['name'] . ' −' . nf(abs((float) $r['delta'])) . "\n"; }
    $dtxt .= "\n" . \Radar\Core\Config::appUrl() . strtok((string) ($_SERVER['REQUEST_URI'] ?? ''), '?#') . '#topflop'; ?>
  <div data-tab="Top et flop du jour" data-tab-icon="chart" id="topflop">
    <section class="card">
      <div class="card-head"><h2>Top et flop des membres sur 24 h</h2><span class="row" style="gap:6px"><a class="btn small" href="<?= $b ?>/alliance/<?= (int) $a['id'] ?>/top-flop.png" target="_blank" rel="noopener" title="Image du top et flop, à partager sur Discord ou un forum">Image</a><button type="button" class="btn small" data-copy="<?= e(\Radar\Core\Config::appUrl() . $b . '/alliance/' . (int) $a['id'] . '/top-flop.png') ?>" title="Copie le lien de l'image : Discord l'affiche directement">Copier le lien de l'image</button><button type="button" class="btn small" data-copy="<?= e($dtxt) ?>" title="Copie un résumé prêt à coller dans Discord">Copier pour Discord</button></span></div>
      <div class="al-tf">
        <?php foreach ($mv as $ck => $rows): if (!$rows) continue; $top = array_slice(array_filter($rows, fn ($r) => (float) $r['delta'] > 0), 0, 5); $flop = array_slice(array_reverse(array_filter($rows, fn ($r) => (float) $r['delta'] < 0)), 0, 5); ?>
        <div class="al-tf-col">
          <h3><?= e($CAT[$ck] ?? $ck) ?></h3>
          <ol class="al-tf-list">
            <?php foreach ($top as $r): ?><li><a href="<?= $b ?>/joueur/<?= (int) $r['id'] ?>" translate="no"><?= e($r['name']) ?></a><span class="good">+<?= e(short((float) $r['delta'])) ?><?= $r['pct'] !== null ? ' <small>(' . e(nfs((float) $r['pct'])) . ' %)</small>' : '' ?></span></li><?php endforeach; ?>
            <?php if (!$top): ?><li class="muted small">Aucune progression</li><?php endif; ?>
          </ol>
          <ol class="al-tf-list flop">
            <?php foreach ($flop as $r): ?><li><a href="<?= $b ?>/joueur/<?= (int) $r['id'] ?>" translate="no"><?= e($r['name']) ?></a><span class="bad">−<?= e(short(abs((float) $r['delta']))) ?><?= $r['pct'] !== null ? ' <small>(' . e(nfs((float) $r['pct'])) . ' %)</small>' : '' ?></span></li><?php endforeach; ?>
          </ol>
        </div>
        <?php endforeach; ?>
      </div>
      <p class="muted small">Points gagnés ou perdus depuis 24 h, d'après les classements du jeu (mis à jour toutes les heures).</p>
    </section>
  </div>
  <?php endif; ?>
  <div data-tab="Membres" data-tab-icon="users" id="membres">
    <section class="card">
      <?php $tot = max(1, array_sum(array_map(fn ($m) => (int) $m['total'], $members)));
            $inact = count(array_filter($members, fn ($m) => preg_match('/[iI]/', (string) $m['status'])));
            $vac = count(array_filter($members, fn ($m) => str_contains((string) $m['status'], 'v'))); ?>
      <div class="card-head"><h2>Membres <span class="muted small">· <?= count($members) ?></span></h2>
        <span class="small"><span class="chip muted"><?= $inact ?> inactifs</span> <span class="chip warn"><?= $vac ?> en vacances</span></span></div>
      <div class="table-wrap"><table class="t members-table">
        <thead><tr><th scope="col" class="num">Rang</th><th scope="col">Joueur</th><th scope="col">Statut</th><th scope="col" class="num">Points</th><th scope="col" title="Part des points de l'alliance">Part</th>
          <th scope="col" class="num">24 h</th><th scope="col" class="num">Éco</th><th scope="col" class="num">Recherche</th><th scope="col" class="num">Militaire</th><th scope="col" class="num">Vaisseaux</th>
          <th scope="col" class="num">Planètes</th><th scope="col">Activité 7 j</th><th scope="col">Membre depuis</th></tr></thead>
        <tbody>
        <?php foreach ($members as $m): [$sl, $sc] = status_label($m['status']); $pctOf = 100 * (int) $m['total'] / $tot; ?>
          <tr><td class="num"><?= nf($m['r_total']) ?></td><th scope="row"><a href="<?= $b ?>/joueur/<?= (int) $m['id'] ?>" translate="no"><?= e($m['name']) ?></a></th>
            <td><span class="chip <?= $sc ?>"><?= $sl ?></span></td><td class="num"><strong><?= nf($m['total']) ?></strong></td>
            <td><span class="share"><span style="width: <?= round($pctOf, 1) ?>%"></span></span> <span class="muted small"><?= pct($pctOf, $pctOf < 10 ? 1 : 0) ?></span></td>
            <td class="num <?= ($m['d_total'] ?? 0) > 0 ? 'good' : (($m['d_total'] ?? 0) < 0 ? 'bad' : 'muted') ?>"><?= $m['d_total'] ? nfs($m['d_total']) : '·' ?></td>
            <td class="num"><?= nf($m['economy']) ?></td><td class="num"><?= nf($m['research']) ?></td><td class="num"><?= nf($m['military']) ?></td><td class="num"><?= nf($m['ships']) ?></td>
            <td class="num"><?= (int) $m['planets'] ?><?php if ($m['moons']): ?> <span class="muted small">☾<?= (int) $m['moons'] ?></span><?php endif; ?></td>
            <td><span class="act-row mini-act"><?php foreach ($m['active_days'] as $on): ?><span class="act-day <?= $on ? 'up' : 'flat' ?>"></span><?php endforeach; ?></span></td>
            <td class="muted small"><?= e(dt($m['joined_at'], 'd/m/y')) ?></td></tr>
        <?php endforeach; ?>
        </tbody>
      </table></div>
    </section>
  </div>
  <div data-tab="Galaxies et événements" data-tab-icon="clock" id="evenements">
    <section class="card">
      <h2>Répartition par galaxie</h2>
      <div class="stack">
      <?php foreach ($share as $s): $pct = (int) round(100 * $s['n'] / $totalPlanets); ?>
        <div><div class="row between small"><span>Galaxie <?= (int) $s['galaxy'] ?></span><span class="muted"><?= (int) $s['n'] ?> planètes · <?= $pct ?> %</span></div>
          <div class="bar"><span style="width:<?= $pct ?>%"></span></div></div>
      <?php endforeach; ?>
      </div>
    </section>
    <section class="card"><h2>Arrivées, départs et événements</h2><?= View::partial('partials/events', ['events' => $events, 'uid' => (int) $u['id'], 'showWho' => true]) ?></section>
  </div>
</div>
<script src="<?= asset('js/chart.js') ?>" defer></script>
