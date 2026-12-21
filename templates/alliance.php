<?php
use Radar\Core\Csrf;
use Radar\Core\View;
use Radar\Repo\Stats;
$b = '/u/' . (int) $u['id'];
$totalPlanets = array_sum(array_column($share, 'n')) ?: 1;
?>
<div class="crumbs"><a href="<?= $b ?>"><?= e($u['name']) ?></a> › <a href="<?= $b ?>/classement?type=alliances">Alliances</a> › [<?= e($a['tag']) ?>]</div>
<section class="head">
  <div>
    <div class="title-row">
      <h1>[<?= e($a['tag']) ?>] <?= e($a['name']) ?></h1>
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

<section class="grid">
  <?php foreach (['total', 'economy', 'research', 'military'] as $k): $d = $a['d_' . $k]; ?>
    <div class="kpi"><span class="label"><?= e(Stats::CATEGORIES[$k]) ?></span><span class="value"><?= nf($a[$k]) ?></span>
      <span class="sub"><span class="<?= $d > 0 ? 'good' : ($d < 0 ? 'bad' : '') ?>"><?= nfs($d) ?> / 24 h</span><span>rang <?= nf($a['r_' . $k]) ?></span></span></div>
  <?php endforeach; ?>
</section>

<div class="cols" style="margin-top:24px">
  <div class="main">
    <section class="card" data-chart data-src="/api/v1<?= $b ?>/alliances/<?= (int) $a['id'] ?>/series">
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
    <section class="card">
      <h2>Membres</h2>
      <div class="table-wrap"><table class="t">
        <thead><tr><th scope="col" class="num">Rang</th><th scope="col">Joueur</th><th scope="col">Statut</th><th scope="col" class="num">Points</th><th scope="col" class="num">24 h</th><th scope="col" class="num">Militaire</th><th scope="col">Membre depuis</th></tr></thead>
        <tbody>
        <?php foreach ($members as $m): [$sl, $sc] = status_label($m['status']); ?>
          <tr><td class="num"><?= nf($m['r_total']) ?></td><th scope="row"><a href="<?= $b ?>/joueur/<?= (int) $m['id'] ?>" translate="no"><?= e($m['name']) ?></a></th>
            <td><span class="chip <?= $sc ?>"><?= $sl ?></span></td><td class="num"><?= nf($m['total']) ?></td>
            <td class="num <?= ($m['d_total'] ?? 0) > 0 ? 'good' : (($m['d_total'] ?? 0) < 0 ? 'bad' : 'muted') ?>"><?= nfs($m['d_total']) ?></td>
            <td class="num"><?= nf($m['military']) ?></td><td class="muted small"><?= e(dt($m['joined_at'], 'd/m/y')) ?></td></tr>
        <?php endforeach; ?>
        </tbody>
      </table></div>
    </section>
  </div>
  <aside class="side">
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
  </aside>
</div>
<script src="<?= asset('js/chart.js') ?>" defer></script>
