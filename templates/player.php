<?php
use Radar\Core\Csrf;
use Radar\Core\View;
use Radar\Repo\Stats;
$b = ub($u);
[$sl, $sc] = status_label($p['status']);
$home = $planets[0] ?? null;
$kpis = ['total', 'economy', 'research', 'military', 'honor'];
$max = 1;
foreach ($activity as $row) { $max = max($max, max($row)); }
$days = [1 => 'Lun', 2 => 'Mar', 3 => 'Mer', 4 => 'Jeu', 5 => 'Ven', 6 => 'Sam', 7 => 'Dim'];
?>
<div class="crumbs"><a href="<?= $b ?>"><?= e($u['name']) ?></a> › <a href="<?= $b ?>/classement">Joueurs</a> › <?= e($p['name']) ?> · dernier relevé <?= e(ago($p['ts'] ?? null)) ?></div>

<section class="head">
  <div>
    <div class="title-row">
      <h1><?= e($p['name']) ?></h1>
      <button type="button" class="chip share-link" data-copy="<?= e(\Radar\Core\Config::appUrl() . strtok((string) ($_SERVER['REQUEST_URI'] ?? ''), '?#')) ?>" title="Copier le lien de cette fiche">🔗 Copier le lien</button>
      <?php if ($p['alliance_id']): ?><a class="chip ally" href="<?= $b ?>/alliance/<?= (int) $p['alliance_id'] ?>" translate="no">[<?= e($p['alliance_tag']) ?>] <?= e($p['alliance_name']) ?></a><?php endif; ?>
      <span class="chip <?= $sc ?>"><?= $sl ?></span>
      <?php if ($p['deleted_at']): ?><span class="chip bad">Compte supprimé</span><?php endif; ?>
    </div>
    <div class="meta">
      <span>Rang général <strong><?= nf($p['r_total']) ?></strong> / <?= nf($count) ?></span>
      <span>Suivi depuis <?= e(dt($p['first_seen'], 'd/m/Y')) ?></span>
      <?php if ($names): ?><span>Ancien pseudo : <strong><?= e($names[0]['old_name']) ?></strong></span><?php endif; ?>
      <?php if ($home): ?><span>Première planète <?= (int) $home['galaxy'] ?>:<?= (int) $home['system'] ?>:<?= (int) $home['position'] ?></span><?php endif; ?>
    </div>
  </div>
  <div class="row">
    <form method="post" action="<?= $b ?>/surveiller" class="inline">
      <input type="hidden" name="_csrf" value="<?= e(Csrf::token()) ?>">
      <input type="hidden" name="player_id" value="<?= (int) $p['id'] ?>">
      <button type="submit" class="<?= $watching ? 'primary' : 'btn outline-amber' ?>" aria-pressed="<?= $watching ? 'true' : 'false' ?>">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10 21h4"/></svg>
        <?= $watching ? 'Surveillé' : 'Surveiller' ?>
      </button>
    </form>
    <a class="btn" href="<?= $b ?>/comparer?ids=<?= (int) $p['id'] ?>">Comparer</a>
    <?php if ($home): ?><a class="btn" href="<?= $b ?>/radar/<?= (int) $home['galaxy'] ?>:<?= (int) $home['system'] ?>:<?= (int) $home['position'] ?>">Inactifs autour</a><?php endif; ?>
  </div>
</section>

<div class="pl-top">
  <section class="card pl-card" aria-label="Fiche">
    <h2>Fiche</h2>
    <dl class="pl-fields">
      <dt>Statut</dt><dd><span class="chip <?= $sc ?>"><?= $sl ?></span></dd>
      <dt>Activité 7 jours</dt><dd><span class="act-row" aria-label="Jours avec progression de l'économie ou de la recherche">
        <?php foreach ($activeDays as $d => $st): ?><span class="act-day <?= $st ?>" title="<?= e(dt($d . ' 12:00', 'd/m')) ?> : <?= $st === 'up' ? 'progression' : ($st === 'flat' ? 'aucune progression' : 'pas de relevé') ?>"><?= (int) substr($d, 8, 2) ?></span><?php endforeach; ?></span></dd>
      <?php if ($world): ?><dt>Classement mondial</dt><dd><strong>#<?= nf($world['rank']) ?></strong> <span class="muted small">sur <?= nf($world['of']) ?> joueurs suivis</span></dd><?php endif; ?>
      <?php if ($names): ?><dt>Ancien pseudo</dt><dd translate="no"><?= e($names[0]['old_name']) ?></dd><?php endif; ?>
      <dt>Alliance</dt><dd><?php if ($p['alliance_id']): ?><a href="<?= $b ?>/alliance/<?= (int) $p['alliance_id'] ?>" translate="no">[<?= e($p['alliance_tag']) ?>]</a><?php else: ?><span class="muted">aucune</span><?php endif; ?></dd>
      <dt>Planètes</dt><dd><?= count($planets) ?> <span class="muted small">dont <?= count(array_filter($planets, fn ($x) => $x['moon_size'] || $x['moon_game_id'])) ?> avec lune</span></dd>
      <dt>Vaisseaux</dt><dd><?= $p['ships'] !== null ? nf($p['ships']) : '—' ?></dd>
      <dt>Déplacements</dt><dd><?= $relocations ?: '<span class="muted">aucun</span>' ?></dd>
      <dt>1er relevé</dt><dd><?= e(dt($p['first_seen'], 'd/m/Y')) ?></dd>
      <dt>ID OGame</dt><dd><?= (int) $p['game_id'] ?></dd>
    </dl>
  </section>
  <?= View::partial('partials/scoreboard', ['cur' => $p, 'refs' => $refs, 'id' => 'pl']) ?>
</div>

<div data-tabs aria-label="Sections de la fiche" style="margin-top:20px">
  <div data-tab="Progression" data-tab-icon="chart" id="progression">
    <section class="card" data-chart data-src="/api/v1/u/<?= (int) $u['id'] ?>/players/<?= (int) $p['id'] ?>/series">
      <div class="card-head">
        <div><h2>Progression des points</h2><div class="chart-tip" aria-live="polite"></div></div>
        <div class="row">
          <label class="sr" for="chart-cat">Catégorie</label>
          <select id="chart-cat" data-chart-cat class="small">
            <?php foreach (Stats::CATEGORIES as $c => $l): ?><option value="<?= $c ?>"><?= e($l) ?></option><?php endforeach; ?>
          </select>
          <div class="tabs" role="group" aria-label="Période">
            <button type="button" data-range="24h">24 h</button><button type="button" data-range="7j">7 j</button>
            <button type="button" data-range="30j" aria-pressed="true">30 j</button><button type="button" data-range="tout">Tout</button>
          </div>
        </div>
      </div>
      <div data-chart-box><p class="muted">Chargement du graphique…</p></div>
      <noscript><p class="muted">Le graphique nécessite JavaScript ; les valeurs sont disponibles dans l'API.</p></noscript>
    </section>

    <section class="card">
      <h2>Créneaux de progression</h2>
      <p class="muted small">Heures (Paris) où l'économie ou la recherche ont augmenté entre deux relevés, sur 4 semaines. C'est un indicateur statistique, pas une preuve de connexion.</p>
      <div class="table-wrap">
        <div class="heat" role="img" aria-label="Carte des créneaux de progression par jour et par heure">
          <span></span><?php for ($h = 0; $h < 24; $h++): ?><span><?= $h % 3 === 0 ? $h . 'h' : '' ?></span><?php endfor; ?>
          <?php foreach ($activity as $d => $row): ?>
            <span><?= $days[$d] ?></span>
            <?php foreach ($row as $n): $l = $n === 0 ? 0 : (int) ceil(3 * $n / $max); ?><span class="c l<?= $l ?>" title="<?= $n ?>"></span><?php endforeach; ?>
          <?php endforeach; ?>
        </div>
      </div>
      <div class="legend">Rare <span class="c heat-l0" style="background:rgba(245,181,68,.06)"></span><span class="c" style="background:rgba(245,181,68,.3)"></span><span class="c" style="background:rgba(245,181,68,.6)"></span><span class="c" style="background:rgba(245,181,68,.95)"></span> Fréquent</div>
    </section>

    <?= View::partial('partials/minis', ['src' => '/api/v1/u/' . (int) $u['id'] . '/players/' . (int) $p['id'] . '/series']) ?>
    <?= View::partial('partials/hourly', ['rows' => $breakdown]) ?>
    <?= View::partial('partials/history', ['h' => $history]) ?>

    </div>
  <div data-tab="Planètes et lunes" data-tab-icon="planet" id="planetes">
    <section class="card">
      <div class="card-head"><h2>Planètes et lunes</h2><?php if ($home): ?><a class="small" href="<?= e(ub($u, '/galaxie/' . (int) $home['galaxy'] . '/' . (int) $home['system']) . '?repere=' . rawurlencode($p['name']) . '#p=' . (int) $home['system'] . '-' . (int) $home['position']) ?>">Voir dans la galaxie</a><?php endif; ?></div>
      <div class="table-wrap"><table class="t">
        <thead><tr><th scope="col">Coordonnées</th><th scope="col">Nom</th><th scope="col">Lune</th><th scope="col">Vue depuis</th><th scope="col">Événement récent</th></tr></thead>
        <tbody>
        <?php foreach ($planets as $pl): ?>
          <tr><th scope="row" class="coords"><?= coords_link($u, (int) $pl['galaxy'], (int) $pl['system'], (int) $pl['position'], $p['name']) ?></th>
            <td><?= e($pl['name']) ?></td><td><?= $pl['moon_size'] ? 'Oui (' . nf($pl['moon_size']) . ' km)' : ($pl['moon_game_id'] ? 'Oui' : 'Non') ?></td>
            <td class="muted"><?= e(ago($pl['first_seen'])) ?></td>
            <td class="small"><?= $pl['recent_event'] ? e(\Radar\Collector\EventWriter::LABELS[$pl['recent_event']] ?? '') : '' ?></td></tr>
        <?php endforeach; ?>
        <?php if (!$planets): ?><tr><td colspan="5" class="muted">Aucune planète connue.</td></tr><?php endif; ?>
        </tbody>
      </table></div>
    </section>
  </div>
  <div data-tab="Historique" data-tab-icon="clock" id="historique">
    <section class="card"><h2>Journal</h2><?= View::partial('partials/events', ['events' => $events, 'uid' => (int) $u['id']]) ?></section>
    <section class="card">
      <h2>Alliances successives</h2>
      <ul class="feed">
        <?php foreach ($memberships as $m): ?>
          <li class="row between"><span><?php if ($m['aid']): ?><a href="<?= $b ?>/alliance/<?= (int) $m['aid'] ?>" translate="no">[<?= e($m['tag']) ?>] <?= e($m['name']) ?></a><?php else: ?>[<?= e($m['tag']) ?>] <?= e($m['name']) ?><?php endif; ?></span>
            <span class="muted small"><?= $m['left_at'] ? e(dt($m['joined_at'], 'd/m/y')) . ' → ' . e(dt($m['left_at'], 'd/m/y')) : 'depuis ' . e(dt($m['joined_at'], 'd/m/y')) ?></span></li>
        <?php endforeach; ?>
        <?php if (!$memberships): ?><li class="muted">Sans alliance.</li><?php endif; ?>
      </ul>
    </section>
    <?php if ($names): ?>
    <section class="card"><h2>Pseudos précédents</h2>
      <ul class="feed"><?php foreach ($names as $n): ?><li class="row between"><span><?= e($n['old_name']) ?> → <?= e($n['new_name']) ?></span><span class="muted small"><?= e(dt($n['changed_at'], 'd/m/y')) ?></span></li><?php endforeach; ?></ul>
    </section>
    <?php endif; ?>
  </div>
</div>
<script src="<?= asset('js/chart.js') ?>" defer></script>
