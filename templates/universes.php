<?php
use Radar\Ogame\Communities;

/** Classe de couleur selon la vitesse d'économie. */
$speedClass = function (int $s): string {
    return 'sp-' . match (true) { $s <= 1 => 1, $s <= 3 => 2, $s <= 5 => 3, $s <= 7 => 4, $s <= 9 => 5, default => 6 };
};
$sel = null;
foreach ($countries as $c) {
    if ($c['code'] === $selected) {
        $sel = $c;
    }
}
$cats = [];
foreach ($cards as $u) {
    if ($u['category'] && isset(Communities::CATEGORIES[$u['category']])) {
        $cats[$u['category']] = true;
    }
}
?>
<section class="uni-hero" <?php if ($sel): ?>style="--hue: <?= (int) $sel['hue'] ?>"<?php endif; ?>>
  <div class="uni-hero-text">
    <p class="eyebrow"><?= $sel ? e($sel['name']) : 'Tous les pays' ?><?php if ($detected && $selected === $detected): ?> · <span>ta région</span><?php endif; ?></p>
    <h1>Choisis ton univers</h1>
    <p>Classements heure par heure, carte de la galaxie, radar de cibles et alertes, pour chaque univers OGame.</p>
  </div>
  <div class="uni-kpis">
    <div class="ukpi k1"><span class="v"><?= nf($totals['universes']) ?></span><span class="l">univers</span></div>
    <div class="ukpi k2"><span class="v"><?= nf($totals['players']) ?></span><span class="l">joueurs</span></div>
    <?php if ($totals['online']): ?><div class="ukpi k3"><span class="v"><span class="live" aria-hidden="true"></span><?= nf($totals['online']) ?></span><span class="l">en ligne</span></div><?php endif; ?>
    <div class="ukpi k4"><span class="v"><?= nf($totals['events']) ?></span><span class="l">activité 24 h</span></div>
  </div>
</section>

<nav class="country-bar" aria-label="Pays">
  <?php foreach ($countries as $c): ?>
    <a href="/univers?pays=<?= e($c['code']) ?>" class="country<?= $c['code'] === $selected ? ' on' : '' ?>" style="--hue: <?= (int) $c['hue'] ?>"<?= $c['code'] === $selected ? ' aria-current="page"' : '' ?>>
      <span class="cc" translate="no"><?= e(strtoupper($c['code'])) ?></span>
      <span class="cn"><?= e($c['name']) ?></span>
      <span class="cnt"><?= (int) $c['count'] ?></span>
      <?php if ($c['code'] === $detected): ?><span class="here" title="Ta région">●</span><?php endif; ?>
    </a>
  <?php endforeach; ?>
  <?php if (count($countries) > 1): ?>
    <a href="/univers?pays=tous" class="country all<?= $selected === 'tous' ? ' on' : '' ?>"<?= $selected === 'tous' ? ' aria-current="page"' : '' ?>><span class="cn">Tous les pays</span><span class="cnt"><?= array_sum(array_column($countries, 'count')) ?></span></a>
  <?php endif; ?>
</nav>

<?php if (!$cards): ?>
  <div class="card"><h2>Aucun univers suivi pour l'instant</h2><p class="muted">Les univers apparaissent ici après la première découverte (page Admin).</p></div>
<?php else: ?>
<div class="uni-tools" id="uni-tools" hidden>
  <label class="search-in"><span class="sr">Filtrer par nom ou numéro</span>
    <input type="search" id="uf-q" placeholder="Nom ou numéro d'univers" autocomplete="off"></label>
  <div class="seg" role="group" aria-label="Vitesse d'économie">
    <span class="seg-l">Éco</span>
    <button type="button" class="tog sp-1" data-speed="1-1" aria-pressed="false">x1</button>
    <button type="button" class="tog sp-2" data-speed="2-3" aria-pressed="false">x2–3</button>
    <button type="button" class="tog sp-3" data-speed="4-5" aria-pressed="false">x4–5</button>
    <button type="button" class="tog sp-4" data-speed="6-7" aria-pressed="false">x6–7</button>
    <button type="button" class="tog sp-5" data-speed="8-9" aria-pressed="false">x8–9</button>
    <button type="button" class="tog sp-6" data-speed="10-99" aria-pressed="false">x10+</button>
  </div>
  <?php if ($cats): ?>
  <div class="seg" role="group" aria-label="Type d'univers">
    <?php foreach (Communities::CATEGORIES as $k => $label): if (!isset($cats[$k])) continue; ?>
      <button type="button" class="tog cat-<?= e($k) ?>" data-cat="<?= e($k) ?>" aria-pressed="false"><?= e($label) ?></button>
    <?php endforeach; ?>
  </div>
  <?php endif; ?>
  <div class="seg" role="group" aria-label="Autres filtres">
    <button type="button" class="tog" data-flag="new" aria-pressed="false">Récents (moins de 6 mois)</button>
    <button type="button" class="tog" data-flag="open" aria-pressed="false">Inscriptions ouvertes</button>
  </div>
  <label class="sort"><span>Trier</span>
    <select id="uf-sort">
      <option value="players">Plus de joueurs</option>
      <option value="online">Plus de joueurs en ligne</option>
      <option value="recent">Plus récents</option>
      <option value="old">Plus anciens</option>
      <option value="speed">Plus rapides</option>
      <option value="number">Numéro</option>
    </select></label>
  <span class="muted small" id="uf-count" aria-live="polite"></span>
  <button type="button" class="small" id="uf-reset" hidden>Tout afficher</button>
</div>

<div class="uni-grid" id="uni-grid">
<?php foreach ($cards as $u):
    $players = max((int) $u['players'], (int) $u['lobby_players']);
    $tot = max(1, (int) $u['active_n'] + (int) $u['inactive_n'] + (int) $u['vacation_n']);
    $opened = $u['opened_at'] ?: null;
    $openedTs = $opened ? strtotime($opened) : 0;
    $isNew = $openedTs && $openedTs > time() - 183 * 86400;
    $collecting = (int) $u['players'] === 0 && $u['active'];
?>
  <a class="ucard <?= $speedClass((int) $u['speed']) ?>" href="/u/<?= (int) $u['id'] ?>"
     data-name="<?= e(mb_strtolower($u['name'] . ' ' . $u['number'])) ?>" data-number="<?= (int) $u['number'] ?>"
     data-players="<?= $players ?>" data-online="<?= (int) $u['players_online'] ?>" data-opened="<?= $openedTs ?: (int) $u['number'] ?>"
     data-speed="<?= (int) $u['speed'] ?>" data-cat="<?= e((string) $u['category']) ?>" data-new="<?= $isNew ? 1 : 0 ?>" data-open="<?= $u['signup_closed'] ? 0 : 1 ?>">
    <div class="ucard-top">
      <div>
        <strong class="uname"><?= e($u['name'] ?: $u['host']) ?></strong>
        <span class="unum"><?php if ($selected === 'tous'): ?><span class="cc mini" style="--hue: <?= Communities::hue($u['community']) ?>" translate="no"><?= e(strtoupper($u['community'])) ?></span> <?php endif; ?>Univers <?= (int) $u['number'] ?><?php if ($opened): ?> · ouvert il y a <?= e(age($opened)) ?><?php endif; ?></span>
      </div>
      <span class="speed-badge" title="Vitesse d'économie">x<?= (int) $u['speed'] ?></span>
    </div>
    <div class="badges">
      <?php if ($isNew): ?><span class="b b-new">Nouveau</span><?php endif; ?>
      <?php if ($u['recommended']): ?><span class="b b-rec">Recommandé</span><?php endif; ?>
      <?php if ($u['category'] && isset(Communities::CATEGORIES[$u['category']])): ?><span class="b cat-<?= e($u['category']) ?>"><?= e(Communities::CATEGORIES[$u['category']]) ?></span><?php endif; ?>
      <?php if ($u['signup_closed']): ?><span class="b b-closed">Inscriptions fermées</span><?php endif; ?>
      <?php if (!$u['active']): ?><span class="b b-closed">archivé</span><?php endif; ?>
    </div>
    <?php if ($collecting): ?>
      <div class="collecting"><span class="pulse" aria-hidden="true"></span>Première collecte en cours</div>
    <?php else: ?>
    <div class="ustats">
      <div><span class="v"><?= nf($players) ?></span><span class="l">joueurs</span></div>
      <?php if ($u['players_online'] !== null): ?><div class="on"><span class="v"><span class="live" aria-hidden="true"></span><?= nf((int) $u['players_online']) ?></span><span class="l">en ligne</span></div><?php endif; ?>
      <div><span class="v"><?= nf((int) $u['events_24h']) ?></span><span class="l">activité 24 h</span></div>
    </div>
    <div class="ubar" role="img" aria-label="<?= nf($u['active_n']) ?> actifs, <?= nf($u['inactive_n']) ?> inactifs, <?= nf($u['vacation_n']) ?> en vacances">
      <span class="a" style="width: <?= round(100 * $u['active_n'] / $tot, 1) ?>%"></span><span class="i" style="width: <?= round(100 * $u['inactive_n'] / $tot, 1) ?>%"></span><span class="va" style="width: <?= round(100 * $u['vacation_n'] / $tot, 1) ?>%"></span>
    </div>
    <div class="ulegend"><span class="a"><?= nf($u['active_n']) ?> actifs</span><span class="i"><?= nf($u['inactive_n']) ?> inactifs</span><span class="va"><?= nf($u['vacation_n']) ?> vacances</span></div>
    <?php if ($u['top']): ?>
    <ol class="podium">
      <?php foreach ($u['top'] as $t): ?>
        <li class="r<?= (int) $t['r_total'] ?>"><span class="medal"><?= (int) $t['r_total'] ?></span><span class="pn" translate="no"><?= e($t['name']) ?><?php if ($t['tag']): ?> <span class="muted">[<?= e($t['tag']) ?>]</span><?php endif; ?></span><span class="pts"><?= short((int) $t['total']) ?></span></li>
      <?php endforeach; ?>
    </ol>
    <?php endif; ?>
    <?php endif; ?>
    <div class="ufoot">
      <span class="chip-s eco">éco x<?= (int) $u['speed'] ?></span>
      <span class="chip-s fleet">flotte x<?= (int) $u['speed_fleet_war'] ?></span>
      <span class="chip-s gal"><?= (int) $u['galaxies'] ?> galaxies</span>
      <span class="chip-s deb">débris <?= (int) round(100 * (float) $u['debris_factor']) ?> %</span>
    </div>
  </a>
<?php endforeach; ?>
</div>
<p class="muted small" id="uf-empty" hidden>Aucun univers ne correspond à ces filtres.</p>
<?php endif; ?>

<p class="muted small geo-note">Le pays proposé vient de ton adresse IP, recherchée sur ce serveur sans être enregistrée (<a href="https://db-ip.com" rel="noopener">IP Geolocation by DB-IP</a>). Tu peux en choisir un autre dans la barre : il est retenu pour tes prochaines visites.</p>
