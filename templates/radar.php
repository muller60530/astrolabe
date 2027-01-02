<?php
use Radar\Ogame\Calc;
$b = ub($u);
$durs = array_map(fn ($r) => (int) $r['duration'], $rows);
$maxDur = $durs ? max($durs) : 1;
$undefended = count(array_filter($rows, fn ($r) => (int) $r['military'] === 0));
$moons = count(array_filter($rows, fn ($r) => $r['moon']));
// Radar : angle = décalage en systèmes (gauche / droite), distance au centre = temps de vol.
$S = 520; $C = $S / 2; $Rmax = 220;
$pt = function (array $r) use ($C, $Rmax, $range, $maxDur) {
    $ang = deg2rad(-90 + 150 * max(-1, min(1, $r['dsys'] / max(1, $range))) + ((int) $r['position'] - 8) * 1.2);
    $rad = 18 + ($Rmax - 18) * sqrt(max(0, (int) $r['duration']) / max(1, $maxDur));
    return [$C + cos($ang) * $rad, $C + sin($ang) * $rad];
};
?>
<div class="crumbs"><a href="<?= $b ?>"><?= e($u['name']) ?></a> › Radar</div>
<div class="head"><div><h1>Radar de cibles</h1>
  <p class="muted">Les joueurs inactifs autour de ta planète, classés par rentabilité : ce qu'ils ont produit, rapporté au temps de vol. Le jeu ne publie pas leurs ressources : espionne toujours avant d'attaquer.</p></div></div>

<section class="card radar-form">
  <form method="get" class="fields" id="rd-form" data-base="<?= e($b) ?>/radar">
    <label class="field big">Ta planète (G:SSS:P)<input type="text" name="depuis" value="<?= e($from ? implode(':', $from) : '') ?>" placeholder="3:200:9" required pattern="\d{1,2}:\d{1,3}:\d{1,2}" id="rd-from" autocomplete="off"></label>
    <label class="field">Portée (systèmes)<input type="number" name="portee" value="<?= (int) $range ?>" min="1" max="200"></label>
    <label class="field">Vaisseau le plus lent
      <select name="vitesse">
        <?php foreach ([202, 203, 204, 206, 219] as $sid): $sp = Calc::SHIPS[$sid][1]; ?>
          <option value="<?= $sp ?>" <?= $speed === $sp ? 'selected' : '' ?>><?= e(Calc::SHIPS[$sid][0]) ?> (<?= nf($sp) ?>, sans technologie)</option>
        <?php endforeach; ?>
        <?php if (!in_array($speed, array_column(Calc::SHIPS, 1), true)): ?><option value="<?= (int) $speed ?>" selected>Vitesse <?= nf($speed) ?></option><?php endif; ?>
      </select></label>
    <label class="field">Vitesse de flotte<select name="pct"><?php for ($i = 100; $i >= 10; $i -= 10): ?><option value="<?= $i ?>" <?= $pct === $i ? 'selected' : '' ?>><?= $i ?> %</option><?php endfor; ?></select></label>
    <label class="field">Inactifs de longue durée<select name="longue"><option value="1" <?= $long ? 'selected' : '' ?>>Inclus</option><option value="0" <?= !$long ? 'selected' : '' ?>>Exclus</option></select></label>
    <label class="field">Pts éco / planète au minimum<input type="number" name="eco" value="<?= (int) ($minEco ?? 0) ?>" min="0" step="1000" title="Écarte les petites cibles : points d'économie du joueur divisés par ses planètes"></label>
    <label class="field">Défense<select name="defense"><option value="1" <?= empty($undef) ? 'selected' : '' ?>>Toutes les cibles</option><option value="0" <?= !empty($undef) ? 'selected' : '' ?>>Sans défense uniquement</option></select></label>
    <button class="primary" type="submit">Lancer le radar</button>
  </form>
  <div class="rd-recent" id="rd-recent" data-from="<?= e($from ? implode(':', $from) : '') ?>" hidden><span class="muted small">Tes dernières planètes :</span></div>
  <p class="muted small" style="margin:8px 0 0">Vitesse de base, sans technologie. Avec tes propulsions, mets la vitesse réelle (écran Flotte du jeu) dans l'adresse avec <code>vitesse=</code>.</p>
</section>

<?php if ($from): ?>
<section class="grid rd-kpis" aria-label="Résumé">
  <div class="kpi"><span class="label">Cibles</span><span class="value"><?= nf(count($rows)) ?></span><span class="sub"><span>dans ±<?= (int) $range ?> systèmes</span></span></div>
  <div class="kpi"><span class="label">Sans défense</span><span class="value good"><?= nf($undefended) ?></span><span class="sub"><span>0 point militaire</span></span></div>
  <div class="kpi"><span class="label">Plus proche</span><span class="value"><?= $durs ? e(Calc::formatDuration(min($durs))) : '—' ?></span><span class="sub"><span>aller simple</span></span></div>
  <div class="kpi"><span class="label">Avec lune</span><span class="value"><?= nf($moons) ?></span><span class="sub"><span>champ de débris possible</span></span></div>
</section>

<div class="rd-layout">
  <section class="card rd-scope" aria-labelledby="h-scope">
    <h2 id="h-scope">Autour de <?= e(implode(':', $from)) ?></h2>
    <svg viewBox="0 0 <?= $S ?> <?= $S ?>" class="rd-svg" role="img" aria-label="Carte radar des cibles">
      <defs>
        <radialGradient id="rdbg" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#173057"/><stop offset="100%" stop-color="#0B1020"/></radialGradient>
        <linearGradient id="rdsweep" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#34D399" stop-opacity="0"/><stop offset="100%" stop-color="#34D399" stop-opacity=".35"/></linearGradient>
      </defs>
      <circle cx="<?= $C ?>" cy="<?= $C ?>" r="<?= $Rmax + 18 ?>" fill="url(#rdbg)"/>
      <?php foreach ([0.25, 0.5, 0.75, 1] as $f): $rr = 18 + ($Rmax - 18) * sqrt($f); ?>
        <circle cx="<?= $C ?>" cy="<?= $C ?>" r="<?= round($rr, 1) ?>" class="ring"/>
        <text x="<?= $C + 4 ?>" y="<?= round($C - $rr - 4, 1) ?>" class="ringlabel"><?= e(Calc::formatDuration((int) round($maxDur * $f))) ?></text>
      <?php endforeach; ?>
      <line x1="<?= $C ?>" y1="<?= $C - $Rmax - 18 ?>" x2="<?= $C ?>" y2="<?= $C + $Rmax + 18 ?>" class="axis"/>
      <line x1="<?= $C - $Rmax - 18 ?>" y1="<?= $C ?>" x2="<?= $C + $Rmax + 18 ?>" y2="<?= $C ?>" class="axis"/>
      <text x="<?= $C - $Rmax ?>" y="<?= $C - 6 ?>" class="ringlabel">− <?= (int) $range ?> syst.</text>
      <text x="<?= $C + $Rmax ?>" y="<?= $C - 6 ?>" class="ringlabel" text-anchor="end">+ <?= (int) $range ?> syst.</text>
      <g class="sweep"><path d="M<?= $C ?>,<?= $C ?> L<?= $C + $Rmax + 18 ?>,<?= $C ?> A<?= $Rmax + 18 ?>,<?= $Rmax + 18 ?> 0 0,0 <?= round($C + ($Rmax + 18) * cos(deg2rad(-35)), 1) ?>,<?= round($C + ($Rmax + 18) * sin(deg2rad(-35)), 1) ?> Z" fill="url(#rdsweep)"/></g>
      <?php foreach (array_reverse($rows, true) as $i => $r): [$x, $y] = $pt($r); $sz = 4 + 9 * $r['rel'] / 100; $long = str_contains((string) $r['status'], 'I'); ?>
        <a href="#rd-<?= $i ?>" class="blip<?= (int) $r['military'] > 0 ? ' armed' : '' ?><?= $long ? ' long' : '' ?>" data-row="rd-<?= $i ?>">
          <circle cx="<?= round($x, 1) ?>" cy="<?= round($y, 1) ?>" r="<?= round($sz, 1) ?>"/>
          <?php if ($r['moon']): ?><circle cx="<?= round($x, 1) ?>" cy="<?= round($y, 1) ?>" r="<?= round($sz + 3.5, 1) ?>" class="moonring"/><?php endif; ?>
          <title translate="no"><?= e($r['player'] . ' · ' . $r['galaxy'] . ':' . $r['system'] . ':' . $r['position'] . ' · ' . Calc::formatDuration((int) $r['duration'])) ?></title>
        </a>
      <?php endforeach; ?>
      <circle cx="<?= $C ?>" cy="<?= $C ?>" r="7" class="home"/>
    </svg>
    <div class="rd-legend small">
      <span><i class="lg in"></i> Inactif</span><span><i class="lg long"></i> Inactif +28 j</span><span><i class="lg armed"></i> A des points militaires</span><span><i class="lg moon"></i> Lune</span>
      <span class="muted">Taille = rentabilité · distance au centre = temps de vol</span>
    </div>
  </section>

  <section class="card rd-list" aria-labelledby="h-list">
    <h2 id="h-list"><?= count($rows) ?> cible<?= count($rows) > 1 ? 's' : '' ?>, de la plus rentable à la moins rentable
      <?php if ($rows): $qs = $_GET; $qs['format'] = 'csv'; ?><a class="btn ghost small rd-csv" href="?<?= e(http_build_query($qs)) ?>" download>Exporter (CSV)</a><?php endif; ?></h2>
    <?php if (!$rows): ?><p class="muted">Aucun inactif dans cette zone. Élargis la portée.</p><?php endif; ?>
    <ol class="rd-cards">
      <?php foreach ($rows as $i => $r): [$sl, $sc] = status_label($r['status']); $coords = $r['galaxy'] . ':' . $r['system'] . ':' . $r['position']; ?>
        <li id="rd-<?= $i ?>" class="rd-card">
          <span class="rd-rank"><?= $i + 1 ?></span>
          <div class="rd-main">
            <div class="rd-top">
              <button type="button" class="rd-coords" data-copy="<?= e($coords) ?>" title="Copier les coordonnées"><?= e($coords) ?></button>
              <?php if ($r['moon']): ?><span class="chip ally">☾ lune</span><?php endif; ?>
              <a href="<?= $b ?>/joueur/<?= (int) $r['pid'] ?>" translate="no" class="rd-player"><?= e($r['player']) ?></a><?php if ($r['tag']): ?> <span class="muted small" translate="no">[<?= e($r['tag']) ?>]</span><?php endif; ?>
              <span class="chip <?= $sc ?>"><?= $sl ?></span>
              <?php if ($r['inactive_since']): ?><span class="muted small">depuis <?= e(age($r['inactive_since'])) ?></span><?php endif; ?>
            </div>
            <div class="rd-bar" title="Rentabilité relative"><span style="width: <?= max(3, (int) $r['rel']) ?>%"></span></div>
            <div class="rd-facts">
              <span title="Points d'économie du joueur répartis sur ses planètes">⛏ <strong><?= nf($r['potential']) ?></strong> pts éco / planète</span>
              <span class="<?= (int) $r['military'] > 0 ? 'warn' : 'good' ?>"><?= (int) $r['military'] > 0 ? '⚠ ' . nf($r['military']) . ' pts militaires' : '✓ sans défense' ?></span>
              <span>⏱ <strong><?= e(Calc::formatDuration((int) $r['duration'])) ?></strong> <span class="muted"><?= $r['dsys'] === 0 ? 'même système' : (abs($r['dsys']) . ' syst.') ?></span></span>
              <a class="small" href="<?= e(ub($u, '/galaxie/' . (int) $r['galaxy'] . '/' . (int) $r['system']) . '?repere=' . rawurlencode($r['player']) . '#p=' . (int) $r['system'] . '-' . (int) $r['position']) ?>">voir dans la galaxie</a>
            </div>
          </div>
          <span class="rd-rel"><?= (int) $r['rel'] ?></span>
        </li>
      <?php endforeach; ?>
    </ol>
  </section>
</div>
<?php endif; ?>
<script src="<?= asset('js/radar.js') ?>" defer></script>
