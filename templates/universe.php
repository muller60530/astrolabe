<?php use Radar\Repo\Stats; $b = ub($u); ?>
<?php if (!empty($isHome)): ?>
<div class="crumbs"><?= e(strtoupper($u['community'])) ?> · <?= e($u['name']) ?><?php if (\Radar\Service\Menus::on('univers')): ?> · <a href="/univers">Changer d'univers</a><?php endif; ?></div>
<?php else: ?>
<div class="crumbs"><?php if (\Radar\Service\Menus::on('univers')): ?><a href="/univers">Univers</a> › <?php endif; ?><?= e($u['name']) ?></div>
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

<?php if (!empty($briefing)): $ico = ['up' => '▲', 'down' => '▼', 'ally' => '⬢', 'fight' => '⚔', 'rocket' => '➚', 'info' => '●']; ?>
<section class="briefing" aria-labelledby="h-brief">
  <h2 id="h-brief"><span class="pulse" aria-hidden="true"></span> Le briefing <span class="muted small">· <?= e(dt(date('c'), 'd/m H:i')) ?></span></h2>
  <ul>
    <?php foreach ($briefing as $f): ?>
      <li class="bf bf-<?= e($f['kind']) ?>"><span class="bf-ico" aria-hidden="true"><?= $ico[$f['kind']] ?></span>
        <span class="bf-txt"><?php if ($f['who']): ?><a href="<?= e($f['who'][0]) ?>" translate="no"><?= e($f['who'][1]) ?></a> <?php endif; ?><span><?= e($f['text']) ?></span>
        <?php if (!empty($f['who2'])): ?> <a href="<?= e($f['who2'][0]) ?>" translate="no"><?= e($f['who2'][1]) ?></a> <?php endif; ?>
        <strong><?= e($f['value']) ?></strong></span></li>
    <?php endforeach; ?>
  </ul>
  <?php if (\Radar\Service\Discord::botEnabled()): ?>
    <div class="bf-bot"><span class="bf-bot-ico" aria-hidden="true">🤖</span><span>Ce briefing chaque matin dans votre Discord : <strong>top et flop des points, militaire, plus gros combats, lunes</strong>.</span>
      <a class="btn small dbot-add" href="/discord/bot/ajouter?pour=univers-<?= (int) $u['id'] ?>">Ajouter le bot <?= e($u['name']) ?></a></div>
  <?php elseif (($me = \Radar\Core\Session::user()) && !empty($me['is_admin'])): ?>
    <div class="bf-bot"><span class="bf-bot-ico" aria-hidden="true">🤖</span><span><strong>Bot Discord pas encore activé</strong> (visible par les administrateurs seulement) : il manque <code>DISCORD_CLIENT_ID</code>, <code>DISCORD_CLIENT_SECRET</code> ou <code>DISCORD_BOT_TOKEN</code> dans le fichier <code>.env</code> du serveur.</span></div>
  <?php endif; ?>
</section>
<?php endif; ?>

<div data-tabs aria-label="Sections de l'univers" style="margin-top:20px">
<div data-tab="Classements" data-tab-icon="trophy" id="classements">
<div class="cols">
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
  <section class="card rocket">
      <div class="card-head"><h2>Fusées de la semaine</h2></div>
      <p class="muted small">Plus forte progression en % sur 7 jours, parmi la moitié haute du classement.</p>
      <table class="t"><tbody>
      <?php foreach ($rising as $i => $r): ?>
        <tr><td class="num muted"><?= $i + 1 ?></td><th scope="row"><a href="<?= $b ?>/joueur/<?= (int) $r['id'] ?>" translate="no"><?= e($r['name']) ?></a><?php if ($r['tag']): ?> <span class="muted small" translate="no">[<?= e($r['tag']) ?>]</span><?php endif; ?></th>
          <td class="num good"><strong><?= nfs(round((float) $r['pct'])) ?> %</strong></td></tr>
      <?php endforeach; ?>
      </tbody></table>
      <?php if (empty($rising)): ?><p class="muted small">Disponible quand l'univers aura quelques jours d'historique.</p><?php endif; ?>
    </section>
    <section class="card viewed">
      <div class="card-head"><h2>Les plus consultés</h2><span class="muted small">7 jours</span></div>
      <?php if (empty($viewed)): ?><p class="muted small">Les fiches les plus visitées apparaîtront ici.</p><?php else: ?>
      <table class="t"><tbody>
      <?php foreach ($viewed as $i => $v): ?>
        <tr><td class="num muted"><?= $i + 1 ?></td><th scope="row"><a href="<?= $b ?>/joueur/<?= (int) $v['id'] ?>" translate="no"><?= e($v['name']) ?></a><?php if ($v['tag']): ?> <span class="muted small" translate="no">[<?= e($v['tag']) ?>]</span><?php endif; ?></th>
          <td class="num muted small">#<?= nf($v['rank']) ?></td><td class="num"><strong><?= nf($v['views']) ?></strong> <span class="muted small">vues</span></td></tr>
      <?php endforeach; ?>
      </tbody></table>
      <?php endif; ?>
    </section>
  </aside>
</div>

</div>
<div data-tab="Tendances" data-tab-icon="chart" id="tendances">
<div class="insights">
    <section class="card overtakes">
    <div class="card-head"><h2>Dépassements en vue</h2></div>
    <?php if (empty($overtakes)): ?><p class="muted small">Aucun dépassement prévu dans le top 100 d'ici 30 jours, au rythme actuel.</p><?php else: ?>
    <ol>
      <?php foreach ($overtakes as $o): $d = $o['days']; ?>
        <li>
          <div class="ot-who"><a href="<?= $b ?>/joueur/<?= (int) $o['chaser']['id'] ?>" translate="no"><?= e($o['chaser']['name']) ?></a>
            <span class="arr" aria-hidden="true">➜</span> <span class="muted small">doublera</span>
            <a href="<?= $b ?>/joueur/<?= (int) $o['target']['id'] ?>" translate="no"><?= e($o['target']['name']) ?></a>
            <span class="chip small-chip">#<?= (int) $o['target']['rank'] ?></span></div>
          <div class="ot-meta"><?= $d < 1 ? 'dans moins d\'un jour' : 'dans ' . (int) round($d) . ' j' ?> · vers le <?= e(dt($o['date'], 'd/m')) ?> · écart <?= nf($o['gap']) ?> points ·
            <a href="<?= $b ?>/comparer?ids=<?= (int) $o['target']['id'] ?>,<?= (int) $o['chaser']['id'] ?>&amp;periode=7j">comparer</a></div>
          <div class="ot-bar" aria-hidden="true"><span style="width: <?= max(4, (int) round(100 * (1 - min(30, $d) / 30))) ?>%"></span></div>
        </li>
      <?php endforeach; ?>
    </ol>
    <?php endif; ?>
    <p class="muted small">Pronostic : rythme moyen des 7 derniers jours, prolongé tel quel.</p>
  </section>
  <section class="card fights">
    <div class="card-head"><h2>Combats probables · 24 h</h2></div>
    <?php if (!$battles): ?><p class="muted small">Aucun combat repéré dans les classements des dernières 24 h.</p><?php else: ?>
    <ol class="fight-list">
      <?php foreach ($battles as $f): ?>
        <li class="conf-<?= e($f['confidence']) ?>">
          <div class="fl-who">
            <?php if ($f['attacker']): ?><a href="<?= $b ?>/joueur/<?= (int) $f['attacker']['id'] ?>" translate="no"><?= e($f['attacker']['name']) ?></a><?php else: ?><span class="muted">Adversaire inconnu</span><?php endif; ?>
            <span class="vs" aria-hidden="true">⚔</span>
            <a href="<?= $b ?>/joueur/<?= (int) $f['defender']['id'] ?>" translate="no"><?= e($f['defender']['name']) ?></a>
          </div>
          <div class="fl-meta"><span class="bad">≈ <?= e(short($f['value'] * 1000)) ?> détruits</span><?php if ($f['attacker_loss']): ?> · <span class="muted">pertes de l'attaquant ≈ <?= e(short($f['attacker_loss'] * 1000)) ?></span><?php endif; ?> · <?= e(dt($f['at'], 'H:i')) ?></div>
        </li>
      <?php endforeach; ?>
    </ol>
    <?php endif; ?>
    <p class="muted small">Estimation : à la même heure, l'un perd des points militaires et l'autre en détruit autant. Attaques groupées, expéditions et missiles peuvent fausser l'association.</p>
  </section>
</div>

</div>
<div data-tab="Mouvements" data-tab-icon="clock" id="actualites">
<?= \Radar\Core\View::partial('partials/news', compact('u', 'kind', 'cat', 'period', 'n', 'lists', 'hours', 'counts', 'galaxyCounts', 'weekMap', 'activity')) ?>
<script src="<?= asset('js/charts.js') ?>" defer></script>
</div>
</div>
