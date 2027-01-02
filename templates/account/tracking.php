<?php
use Radar\Controller\TrackingController as T;
use Radar\Service\UnitIcon;
/**
 * Suivi du compte. Graphiques dessinés par assets/js/tracking.js à partir de #tr-data (pas de script en ligne : CSP).
 * @var array $by @var array $tot @var ?array $prev @var array $chart @var array $rows
 */
$shareBase = $shareBase ?? '/compte/suivi';
$share = $share ?? null;
$qs = fn(array $o = []) => $shareBase . '?' . http_build_query(array_filter(array_merge(
    ['univers' => $uni ?: null, 'jours' => $days, 'type' => $kind ?: null, 'resultat' => $res ?: null, 'q' => $q !== '' ? $q : null,
     'tri' => $sort !== 'date' ? $sort : null, 'ordre' => $dir !== 'desc' ? $dir : null], $o), fn($v) => $v !== null && $v !== ''));
$sign = fn(float $v) => ($v > 0 ? '+' : ($v < 0 ? '−' : '')) . short(abs($v));
/** Montant en MSU, unité écrite (tout le monde ne parle pas en MSU). */
$msu = fn(float $v): string => short($v) . ' MSU';
// Variation par rapport à la période précédente (même durée, juste avant)
$delta = function (?float $now, ?float $before, bool $lowerIsBetter = false, bool $points = false): string {
    if ($now === null || $before === null) {
        return '';
    }
    if ($points) {
        $d = $now - $before;
        $txt = ($d > 0 ? '▲ ' : ($d < 0 ? '▼ ' : '= ')) . nf(abs($d), 0) . ' pt';
    } elseif ($before == 0.0) {
        return '';
    } else {
        $d = ($now - $before) / abs($before) * 100;
        $txt = ($d > 0 ? '▲ ' : ($d < 0 ? '▼ ' : '= ')) . pct(abs($d), abs($d) < 10 ? 1 : 0);
    }
    $good = $lowerIsBetter ? $d < 0 : $d > 0;
    return '<span class="tr-delta ' . ($d == 0 ? '' : ($good ? 'good' : 'bad')) . '" title="Par rapport à la période précédente">' . e($txt) . '</span>';
};
$kindChip = fn(string $k) => '<span class="tr-kind k-' . e($k) . '" title="' . e(T::KINDS[$k] ?? $k) . '"><span class="tr-kind-t">' . e(T::KINDS[$k] ?? $k) . '</span></span>';
$resClass = fn(string $k, ?string $r) => in_array($r, ['loss', 'lost'], true) ? 'bad' : (in_array($r, ['win', 'resources', 'ships', 'darkmatter', 'reward'], true) || $k === 'debris' || $k === 'anomaly' ? 'good' : ($r === 'combat' || $r === 'draw' ? 'warn' : 'muted'));
$uniName = '';
foreach ($universes as $x) {
    if ((int) $x['id'] === $uni) {
        $uniName = $x['name'] ?: ($x['host'] ?: 'Univers inconnu');
    }
}
$periodLabel = $days === '0' ? 'depuis le début' : ($days === 'j' ? 'aujourd\'hui' : 'sur ' . T::PERIODS[$days]);
?>
<div class="head tr-head">
  <div>
    <h1><?= $share ? 'Suivi partagé' . ($share['label'] ? ' — ' . e($share['label']) : '') : 'Suivi du compte' ?></h1>
    <div class="meta">
      <?php if ($player): ?><span>Joueur <strong><?= e($player['name']) ?></strong></span><?php endif; ?>
      <?php if ($uniName !== ''): ?><span>Univers <strong><?= e($uniName) ?></strong></span><?php endif; ?>
      <?php if ($share): ?>
        <span>Lecture seule, sans le détail des rapports<?= $share['expires_at'] ? ' · valable jusqu\'au ' . e(dt($share['expires_at'], 'd/m/Y à H:i')) : '' ?></span>
      <?php else: ?>
        <span>Combats, recyclages et expéditions envoyés par l'extension</span>
        <span><a href="#partage">Partager</a></span>
        <span><a href="/compte">Mon compte</a></span>
      <?php endif; ?>
    </div>
  </div>
  <?php if ($universes): ?>
  <form method="get" action="<?= e($shareBase) ?>" class="tr-period">
    <?php if (count($universes) > 1 && !$share): ?>
      <label class="tr-uni"><span class="sr">Univers</span>
        <select name="univers" class="small" data-autosubmit>
          <?php foreach ($universes as $x): ?><option value="<?= (int) $x['id'] ?>"<?= (int) $x['id'] === $uni ? ' selected' : '' ?>><?= e($x['name'] ?: ($x['host'] ?: 'Univers inconnu')) ?> · <?= nf((int) $x['n']) ?> rapports</option><?php endforeach; ?>
        </select></label>
    <?php else: ?><input type="hidden" name="univers" value="<?= (int) $uni ?>"><?php endif; ?>
    <div class="tabs" role="group" aria-label="Période">
      <?php foreach (T::PERIODS as $k => $l): ?><button type="submit" name="jours" value="<?= e((string) $k) ?>" aria-pressed="<?= (string) $k === $days ? 'true' : 'false' ?>"><?= e($l) ?></button><?php endforeach; ?>
    </div>
  </form>
  <?php endif; ?>
</div>

<?php if (!$universes): ?>
<section class="card tr-empty">
  <div class="tr-empty-ill" aria-hidden="true"><svg viewBox="0 0 64 64" width="64" height="64" fill="none" stroke="currentColor" stroke-width="2"><circle cx="32" cy="32" r="26"/><circle cx="32" cy="32" r="12"/><path d="M32 6v52M6 32h52"/><circle cx="44" cy="22" r="3" fill="currentColor"/></svg></div>
  <div>
    <h2>Ton suivi est encore vide</h2>
    <p class="muted">Cette page dresse le bilan de tes raids, recyclages et expéditions : gains, pertes, rentabilité par jour, adversaires, détail de chaque rapport. Elle se remplit toute seule avec l'extension <strong>Radar Galactique Companion</strong>.</p>
    <ol class="tr-steps">
      <li><strong>Crée un jeton d'extension</strong> dans <a href="/compte">Mon compte</a>, puis colle-le dans les réglages de l'extension.</li>
      <li>Dans l'extension, coche <strong>« J'autorise ces envois »</strong> puis <strong>« Envoi automatique du journal »</strong>.</li>
      <li><strong>Ouvre tes messages dans le jeu</strong> (onglets combats, recyclages, expéditions) : chaque rapport affiché arrive ici en quelques secondes.</li>
    </ol>
    <p><a class="btn primary" href="/compte">Créer un jeton</a></p>
  </div>
</section>
<?= \Radar\Core\View::partial('account/_backup', ['uni' => 0]) ?>
<?php else: ?>

<?php if ((int) $tot['n'] === 0): ?>
  <div class="flash info" role="status">Aucun rapport <?= e($periodLabel) ?>. <a href="<?= e($qs(['jours' => '0', 'page' => null])) ?>">Voir tout l'historique</a>.</div>
<?php endif; ?>


<?php if ($universes && (int) $tot['n'] > 0): ?>
<nav class="tr-nav" aria-label="Sections du suivi">
  <a href="#vue"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg><span>Vue d'ensemble</span></a>
  <?php if (!empty($daily)): ?><a href="#par-jour"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/></svg><span>Jour par jour</span></a><?php endif; ?>
  <a href="#analyses"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12A9 9 0 1 1 12 3v9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/></svg><span>Analyses</span></a>
  <?php if ($exd || $disc): ?><a href="#expeditions"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/></svg><span>Expéditions</span></a><?php endif; ?>
  <?php if (!empty($orx)): ?><a href="#orion"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/></svg><span>Orion</span></a><?php endif; ?>
  <a href="#infocompte"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg><span>Compte</span></a>
  <?php if (!$share && $uni): ?><a href="#partage"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.8 7.6-4.6M8.2 13.2l7.6 4.6"/></svg><span>Partager</span></a><?php endif; ?>
  <?php if (!$share): ?><a href="#sauvegarde"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg><span>Sauvegarde</span></a><?php endif; ?>
  <?php if (!$share): ?><a href="#journal"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg><span>Journal</span><b class="tr-badge"><?= nf((int) $tot['n']) ?></b></a><?php endif; ?>
</nav>
<?php endif; ?>
<h2 class="tr-chapter reveal" id="vue"><span>01</span>Vue d'ensemble</h2>
<!-- Indicateurs -->
<section class="grid tr-kpis reveal" aria-label="Résumé <?= e($periodLabel) ?>">
  <div class="kpi tr-kpi-main"><span class="label">Bilan net</span>
    <span class="value <?= $tot['net'] >= 0 ? 'good' : 'bad' ?>"><?= e($sign($tot['net'])) ?></span>
    <span class="sub"><span>unités standard <?= e($periodLabel) ?></span><?= $delta($tot['net'], $prev['net'] ?? null) ?></span></div>
  <div class="kpi"><span class="label">Gains</span><span class="value"><?= e($msu($tot['gain'])) ?></span>
    <span class="sub"><span><?= $activeDays ? e($msu($tot['gain'] / max(1, $activeDays))) . ' par jour actif' : 'butins, récoltes, trouvailles' ?></span><?= $delta($tot['gain'], $prev['gain'] ?? null) ?></span></div>
  <div class="kpi"><span class="label">Pertes</span><span class="value"><?= e($msu($tot['loss'])) ?></span>
    <span class="sub"><span><?= $tot['stolen'] > 0 ? 'dont ' . e($msu($tot['stolen'])) . ' de butin volé' : 'unités détruites' ?></span><?= $delta($tot['loss'], $prev['loss'] ?? null, true) ?></span></div>
  <div class="kpi"><span class="label">Rentabilité</span><span class="value"><?= $tot['loss'] > 0 ? nf($tot['gain'] / $tot['loss'], 1) . ' ×' : '—' ?></span>
    <span class="sub"><span>gains pour 1 de pertes</span></span></div>
  <div class="kpi"><span class="label">Victoires</span><span class="value"><?= $tot['winrate'] !== null ? pct($tot['winrate'], 0) : '—' ?></span>
    <span class="sub"><span><?= nf((int) $by['combat']['wins']) ?> / <?= nf((int) ($by['combat']['wins'] + $by['combat']['losses'] + $by['combat']['draws'])) ?> combats</span><?= $delta($tot['winrate'], $prev['winrate'] ?? null, false, true) ?></span></div>
  <div class="kpi"><span class="label">Rapports</span><span class="value"><?= nf((int) $tot['n']) ?></span>
    <span class="sub"><span><?= nf($activeDays) ?> <?= $chart['hourly'] ? 'heure(s)' : 'jour(s)' ?> d'activité<?= $tot['darkmatter'] > 0 ? ' · AM ' . e(short($tot['darkmatter'])) : '' ?></span><?= $delta($tot['n'], $prev['n'] ?? null) ?></span></div>
</section>

<!-- Par activité -->
<section class="tr-acts reveal" aria-label="Bilan par activité">
  <?php foreach (T::KINDS as $k => $l): $r = $by[$k]; if ($k === 'wreck' && !$r['n']) continue; ?>
  <a class="card tr-act k-<?= $k ?>" href="<?= e($qs(['type' => $k, 'resultat' => null, 'page' => null])) ?>#journal" title="Voir les <?= e(mb_strtolower($l)) ?> dans le journal">
    <div class="tr-act-h"><span class="tr-dot" aria-hidden="true"></span><h2><?= e($l) ?></h2><span class="muted small"><?= nf((int) $r['n']) ?> rapport(s)</span></div>
    <div class="tr-act-net <?= $r['net'] >= 0 ? 'good' : 'bad' ?>"><?= e($sign($r['net'])) ?> <small class="muted">net</small></div>
    <dl class="tr-act-dl">
      <div><dt>Gains</dt><dd><?= e($msu($r['gain'])) ?></dd></div>
      <?php if ($k === 'combat'): ?>
        <div><dt>Pertes</dt><dd><?= e($msu($r['lost'] + $r['stolen'])) ?></dd></div>
        <div><dt>Bilan</dt><dd><?= nf((int) $r['wins']) ?> V · <?= nf((int) $r['losses']) ?> D<?= $r['draws'] ? ' · ' . nf((int) $r['draws']) . ' N' : '' ?></dd></div>
        <div><dt>Infligé</dt><dd><?= e($msu($r['enemy_lost'])) ?></dd></div>
      <?php elseif ($k === 'debris'): ?>
        <div><dt>Recycleurs</dt><dd><?= nf((int) $r['ships']) ?></dd></div>
        <div><dt>Moyenne</dt><dd><?= $r['n'] ? e($msu($r['gain'] / $r['n'])) : '—' ?></dd></div>
        <div><dt>Débris créés</dt><dd><?= e($msu($by['combat']['debris'])) ?></dd></div>
      <?php elseif ($k === 'anomaly'): ?>
        <div><dt>Ressources</dt><dd><?= e(short($r['metal'] + $r['crystal'] + $r['deuterium'])) ?></dd></div>
        <div><dt>Vaisseaux</dt><dd><?= nf((int) $r['ships']) ?></dd></div>
        <div><dt>Artéfacts</dt><dd><?= nf((int) $r['artifacts']) ?></dd></div>
        <div><dt>XP formes de vie</dt><dd><?= nf((int) $r['lfexp']) ?></dd></div>
      <?php elseif ($k === 'wreck'): ?>
        <div><dt>Vaisseaux récupérés</dt><dd><?= nf((int) $r['ships']) ?></dd></div>
        <div><dt>Valeur</dt><dd><?= e($msu($r['gain'])) ?></dd></div>
        <div><dt>Moyenne</dt><dd><?= $r['n'] ? e($msu($r['gain'] / $r['n'])) : '—' ?></dd></div>
      <?php elseif ($k === 'discovery'): ?>
        <div><dt>Découvertes</dt><dd><?= nf((int) $r['n']) ?></dd></div>
        <div><dt>Artéfacts</dt><dd><?= nf((int) $r['artifacts']) ?></dd></div>
        <div><dt>XP formes de vie</dt><dd><?= nf((int) $r['lfexp']) ?></dd></div>
      <?php else: ?>
        <div><dt>Pertes</dt><dd><?= e($msu($r['lost'])) ?></dd></div>
        <div><dt>Antimatière</dt><dd><?= e(short($r['darkmatter'])) ?></dd></div>
        <div><dt>Vaisseaux</dt><dd><?= nf((int) $r['ships']) ?></dd></div>
      <?php endif; ?>
    </dl>
  </a>
  <?php endforeach; ?>
</section>

<!-- Histogramme -->
<section class="card tr-hist reveal lazy">
  <div class="card-head">
    <h2>Gains et pertes <?= $chart['hourly'] ? 'par heure' : 'par jour' ?></h2>
    <ul class="tr-legend small" aria-label="Légende">
      <?php foreach (T::KINDS as $k => $l): ?><li><i class="sw k-<?= $k ?>"></i><?= e($l) ?></li><?php endforeach; ?>
      <li><i class="sw k-loss"></i>Pertes</li><li><i class="sw k-net"></i>Net cumulé</li>
    </ul>
  </div>
  <div class="chart-wrap" data-bars><p class="muted">Chargement du graphique…</p></div>
  <p class="muted small tr-note">En unités standard : 1 cristal = 1,5 métal, 1 deutérium = 3 métal. Les pertes comptent la valeur des unités détruites et le butin pris chez toi.</p>
</section>

<?php if (!empty($daily)): ?>
<!-- Statistiques par jour -->
<h2 class="tr-chapter reveal" id="par-jour"><span>02</span>Jour par jour</h2>
<section class="card tr-daily reveal">
  <div class="card-head">
    <h2>Statistiques par jour</h2>
    <span class="muted small">heure de Paris · <?= count($daily) ?> jour(s) d'activité</span>
  </div>
  <?php
    // Séries continues (jours vides = 0) sur les 60 derniers jours de la période
    $byDay = [];
    foreach ($daily as $d) { $byDay[$d['d']] = $d; }
    $dates = array_keys($byDay); sort($dates);
    $cont = [];
    if ($dates) {
      $start = max(strtotime($dates[0]), strtotime(end($dates)) - 59 * 86400);
      for ($t = $start; $t <= strtotime(end($dates)); $t += 86400) { $cont[] = date('Y-m-d', $t); }
    }
    $serie = fn(string $k) => array_map(fn($day) => (float) ($byDay[$day]['k'][$k]['gain'] ?? 0), $cont);
    $netSerie = array_map(fn($day) => isset($byDay[$day]) ? $byDay[$day]['gain'] - $byDay[$day]['loss'] : 0.0, $cont);
    /** Histogramme par jour : graduations lisibles, dates, barres arrondies, moyenne 7 j seulement s'il y a assez de jours, infobulle au survol. */
    $evo = function (array $vals, string $col, int $w = 720, int $h = 190, bool $signed = false) use (&$cont): string {
      $n = count($vals); if (!$n) return '';
      $L = 46; $R = 8; $T = 22; $B = 24; $pw = $w - $L - $R; $ph = $h - $T - $B;
      $hi = max(0, ...$vals); $lo = $signed ? min(0, ...$vals) : 0;
      $span = max($hi - $lo, 1); $raw = $span / 4; $mag = 10 ** floor(log10($raw)); $f = $raw / $mag;
      $step = ($f <= 1 ? 1 : ($f <= 2 ? 2 : ($f <= 2.5 ? 2.5 : ($f <= 5 ? 5 : 10)))) * $mag;
      $top = ceil($hi / $step) * $step; $bot = floor($lo / $step) * $step; if ($top == $bot) $top = $bot + $step;
      $Y = fn($v) => round($T + ($top - $v) / ($top - $bot) * $ph, 1);
      $out = '<svg class="tr-evo" viewBox="0 0 ' . $w . ' ' . $h . '" role="img" aria-label="Évolution par jour">';
      for ($v = $bot; $v <= $top + $step / 2; $v += $step) {
        $y = $Y($v);
        $out .= '<line x1="' . $L . '" x2="' . ($w - $R) . '" y1="' . $y . '" y2="' . $y . '" class="' . (abs($v) < $step / 2 ? 'ax' : 'gd') . '"/>';
        $out .= '<text x="' . ($L - 8) . '" y="' . ($y + 4) . '" class="yl">' . e(abs($v) < $step / 2 ? '0' : preg_replace('/,0+(?=\s|$)/u', '', short($v))) . '</text>';
      }
      $out .= '<text x="' . ($L - 8) . '" y="10" class="yl yu">MSU</text>';
      $bw = $pw / $n; $gap = min(6, max(2, $bw * .22)); $z = $Y(0);
      $every = max(1, (int) ceil($n / ($w > 500 ? 12 : 5)));
      foreach ($vals as $i => $v) {
        $x = $L + $i * $bw; $x0 = round($x + $gap / 2, 1); $bwid = round(max(1.5, $bw - $gap), 1);
        $d = date('d/m', strtotime($cont[$i]));
        if ($v != 0) {
          $y1 = $Y($v); $hgt = abs($z - $y1); $r = min(4, $bwid / 2, $hgt);
          if ($v > 0) { $path = 'M' . $x0 . ',' . $z . 'V' . ($y1 + $r) . 'Q' . $x0 . ',' . $y1 . ' ' . ($x0 + $r) . ',' . $y1 . 'H' . ($x0 + $bwid - $r) . 'Q' . ($x0 + $bwid) . ',' . $y1 . ' ' . ($x0 + $bwid) . ',' . ($y1 + $r) . 'V' . $z . 'Z'; }
          else { $path = 'M' . $x0 . ',' . $z . 'V' . ($y1 - $r) . 'Q' . $x0 . ',' . $y1 . ' ' . ($x0 + $r) . ',' . $y1 . 'H' . ($x0 + $bwid - $r) . 'Q' . ($x0 + $bwid) . ',' . $y1 . ' ' . ($x0 + $bwid) . ',' . ($y1 - $r) . 'V' . $z . 'Z'; }
          $out .= '<path class="bar" d="' . $path . '" fill="' . ($v < 0 ? '#e0524a' : $col) . '"/>';
        }
        $out .= '<rect class="hit" x="' . round($x, 1) . '" y="' . $T . '" width="' . round($bw, 1) . '" height="' . $ph . '" data-tip="' . e($d . ' · ' . ($v ? short($v) . ' MSU' : 'aucun')) . '"/>';
        if ($i === $n - 1 || ($i % $every === 0 && $n - 1 - $i >= $every / 2)) $out .= '<text x="' . round($x + $bw / 2, 1) . '" y="' . ($h - 7) . '" class="xl">' . e($d) . '</text>';
      }
      if ($n >= 10) {
        $pts = []; foreach ($vals as $i => $v) { $sl = array_slice($vals, max(0, $i - 6), min(7, $i + 1)); $pts[] = round($L + ($i + .5) * $bw, 1) . ',' . $Y(array_sum($sl) / count($sl)); }
        $out .= '<polyline class="ma" points="' . implode(' ', $pts) . '" fill="none" stroke="#e8f1fa" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
      }
      return $out . '</svg>';
    };
    $evoFrom = function (array $vals, array $dates, string $col) use (&$evo, &$cont): string { $keep = $cont; $cont = $dates; $o = $evo($vals, $col); $cont = $keep; return $o; };
    $trend = function (array $vals): ?float { $n = count($vals); if ($n < 14) return null; $a = array_sum(array_slice($vals, -7)); $b = array_sum(array_slice($vals, -14, 7)); return $b > 0 ? ($a - $b) / $b * 100 : null; };
    $trendHtml = function (?float $p): string { if ($p === null) return ''; $c = $p >= 0 ? 'up' : 'down'; return '<span class="' . $c . '">' . ($p >= 0 ? '▲ +' : '▼ −') . nf(abs(round($p))) . ' %</span> <span class="muted">sur 7 j</span>'; };
    $orion = $serie('anomaly'); $hasOrion = array_sum($orion) > 0;
    $orionN = array_sum(array_map(fn($day) => (int) ($byDay[$day]['k']['anomaly']['n'] ?? 0), $cont));
    $orionActive = count(array_filter($orion));
    $o0 = 0; foreach ($orion as $i => $v) { if ($v > 0) { $o0 = max(0, $i - 1); break; } }
    $orionCont = array_slice($cont, $o0); $orionSerie = array_slice($orion, $o0);
  ?>
  <?php if (count($cont) >= 3): ?>
  <div class="tr-evo-main<?= $hasOrion ? ' split' : '' ?>">
    <div class="tr-evo-card<?= $hasOrion ? ' orion' : '' ?>">
      <div class="tr-ot-head"><strong><?= $hasOrion ? 'Orion' : 'Net du jour' ?></strong>
        <span class="muted small"><?= $hasOrion ? 'récompenses d\'anomalie (MSU, vaisseaux compris)' : 'gains − pertes' ?></span>
        <span class="tr-trend small"><?= $trendHtml($trend($hasOrion ? $orionSerie : $netSerie)) ?></span></div>
      <?= $hasOrion ? $evoFrom($orionSerie, $orionCont, '#e0bd4a') : $evo($netSerie, '#46d483', 720, 190, true) ?>
      <?php if (count($hasOrion ? $orionCont : $cont) >= 10): ?><div class="tr-ot-axis small muted"><span class="tr-key"><i class="bar"></i>par jour <i class="ma"></i>moyenne sur 7 jours</span></div><?php endif; ?>
      <?php if ($hasOrion): ?>
      <div class="tr-ot-kpis small">
        <span>Total : <b><?= e($msu(array_sum($orion))) ?></b></span>
        <span>Moyenne par jour actif : <b><?= e($msu(array_sum($orion) / max(1, $orionActive))) ?></b></span>
        <span>Par récompense : <b><?= e($msu(array_sum($orion) / max(1, $orionN))) ?></b></span>
        <span>Récompenses : <b><?= nf($orionN) ?></b> sur <?= nf($orionActive) ?> jour(s)</span>
      </div>
      <?php endif; ?>
    </div>
    <?php if ($hasOrion): ?>
    <div class="tr-orion-side">
    <div class="tr-evo-card orion tr-orion-ships">
      <div class="tr-ot-head"><strong>Vaisseaux gagnés</strong><span class="muted small">Orion, en MSU</span></div>
      <div data-donut="orionShips" data-unit="msu" data-title="Vaisseaux gagnés avec Orion"></div>
    </div>
    <div class="tr-evo-card orion tr-orion-ships">
      <div class="tr-ot-head"><strong>Ressources gagnées</strong><span class="muted small">Orion</span><span class="seg-tabs tr-valmode" role="group" aria-label="Valeur des ressources"><button type="button" data-valmode="msu" aria-pressed="true" title="Métal 1, cristal 1,5, deutérium 3">MSU</button><button type="button" data-valmode="raw" aria-pressed="false" title="Ressources additionnées telles quelles">Brut</button></span></div>
      <div data-donut="orionResources" data-unit="msu" data-title="Ressources gagnées avec Orion"></div>
    </div>
    </div>
    <?php endif; ?>
  </div>
  <div class="tr-evo-grid">
    <?php foreach (['combat' => ['Combats', '#e76624'], 'debris' => ['Recyclages', '#00a888'], 'expedition' => ['Expéditions', '#338ced']] as $k => [$label, $col]): $v = $serie($k); if (!array_sum($v)) continue; ?>
    <div class="tr-evo-card">
      <div class="tr-ot-head"><strong style="color:<?= $col ?>"><?= e($label) ?></strong><span class="muted small"><?= e($msu(array_sum($v))) ?></span><span class="tr-trend small"><?= $trendHtml($trend($v)) ?></span></div>
      <?= $evo($v, $col, 520, 130) ?>
    </div>
    <?php endforeach; ?>
    <?php if ($hasOrion): ?>
    <div class="tr-evo-card">
      <div class="tr-ot-head"><strong>Net du jour</strong><span class="muted small">gains − pertes</span><span class="tr-trend small"><?= $trendHtml($trend($netSerie)) ?></span></div>
      <?= $evo($netSerie, '#46d483', 520, 130, true) ?>
    </div>
    <?php endif; ?>
  </div>
  <?php endif; ?>
  <details class="tr-fold"><summary>Tableau jour par jour <span class="muted small">(<?= count($daily) ?> jour(s))</span></summary>
  <div class="tr-daily-scroll">
  <table class="t tr-daily-t">
    <thead><tr>
      <th>Jour</th>
      <th class="num">Combats</th><th class="num">Recyclages</th><th class="num">Expéditions</th>
      <th class="num orion">Orion <small>MSU</small></th><th class="num orion">dont vaisseaux <small>MSU</small></th><th class="num orion">Artefacts · XP</th>
      <th class="num">Découvertes</th><th class="num">Pertes <small>MSU</small></th><th class="num">Net <small>MSU</small></th>
    </tr></thead>
    <tbody>
    <?php foreach ($daily as $i => $d):
      $cellK = function ($k) use ($d) { $x = $d['k'][$k] ?? null; return $x ? '<b>' . e(short($x['gain'])) . '</b> <span class="muted">· ' . nf($x['n']) . '</span>' : '<span class="muted">—</span>'; };
      $o = $d['k']['anomaly'] ?? null; $net = $d['gain'] - $d['loss']; ?>
      <tr<?= $i >= 14 ? ' class="tr-omore-row" hidden' : '' ?>>
        <td><?php $ts = strtotime($d['d']); echo e(['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'][(int) date('w', $ts)] . ' ' . date('d/m', $ts)); ?></td>
        <td class="num"><?= $cellK('combat') ?></td>
        <td class="num"><?= $cellK('debris') ?></td>
        <td class="num"><?= $cellK('expedition') ?></td>
        <td class="num orion"><?= $cellK('anomaly') ?></td>
        <td class="num orion"><?= $o && $o['ships'] > 0 ? e(short($o['ships'])) : '<span class="muted">—</span>' ?></td>
        <td class="num orion"><?= $o && ($o['artifacts'] || $o['lfexp']) ? nf($o['artifacts']) . ' · ' . nf($o['lfexp']) : '<span class="muted">—</span>' ?></td>
        <td class="num"><?= $cellK('discovery') ?></td>
        <td class="num"><?= $d['loss'] > 0 ? '<span class="down">' . e(short($d['loss'])) . '</span>' : '<span class="muted">—</span>' ?></td>
        <td class="num"><b class="<?= $net >= 0 ? 'up' : 'down' ?>"><?= ($net >= 0 ? '+' : '−') . e(short(abs($net))) ?></b></td>
      </tr>
    <?php endforeach; ?>
    </tbody>
  </table>
  </div>
  <?php if (count($daily) > 14): ?>
  <button type="button" class="btn ghost small tr-more-btn" data-n="<?= count($daily) - 14 ?>" aria-expanded="false">Voir les <?= count($daily) - 14 ?> jours précédents</button>
  <?php endif; ?>
  </details>
  <p class="muted small tr-note">Montants en MSU (1 cristal = 1,5 métal, 1 deutérium = 3 métal) ; « · n » = nombre de rapports. Orion : récompenses d'anomalie récupérées, vaisseaux comptés à leur coût de construction.</p>
</section>
<?php endif; ?>

<!-- Répartitions -->
<h2 class="tr-chapter reveal" id="analyses"><span>03</span>Analyses</h2>
<section class="tr-donuts reveal lazy" aria-label="Répartitions">
  <div class="card"><h2>Gains par activité</h2><div data-donut="activity" data-unit="msu"></div></div>
  <div class="card"><div class="tr-card-head"><h2>Gains par ressource</h2><span class="seg-tabs tr-valmode" role="group" aria-label="Valeur des ressources"><button type="button" data-valmode="msu" aria-pressed="true" title="Métal 1, cristal 1,5, deutérium 3">MSU</button><button type="button" data-valmode="raw" aria-pressed="false" title="Ressources additionnées telles quelles">Brut</button></span></div><div data-donut="resources" data-unit="msu"></div></div>
  <div class="card"><h2>Résultats d'expédition</h2><div data-donut="expedition" data-unit="count"></div></div>
  <div class="card"><h2>Unités perdues au combat</h2><div data-donut="units" data-unit="msu"></div>
    <?php if ($estimated): ?><p class="muted small tr-note">Certains rapports ne donnent que la valeur totale des pertes : le détail par type est alors estimé à proportion.</p><?php endif; ?>
    <?php if ($by['combat']['n'] > $withRaw && $by['combat']['n'] > 0): ?><p class="muted small tr-note"><?= nf((int) $by['combat']['n'] - $withRaw) ?> combat(s) ancien(s) sans détail des flottes.</p><?php endif; ?>
  </div>
</section>

<div class="tr-cols reveal lazy">
  <!-- Évolution du compte -->
  <section class="card">
    <div class="card-head"><h2>Évolution du compte</h2><?php if ($player): ?><a class="small" href="<?= e(ub((int) $player['universe_id'], '/joueur/' . (int) $player['id'])) ?>">Fiche de <?= e($player['name']) ?> →</a><?php endif; ?></div>
    <?php if (!$player): ?>
      <p class="muted">Ton joueur n'est pas encore relié : il le sera au prochain rapport envoyé par l'extension (version 1.31 ou plus récente).</p>
    <?php elseif (count($scores) < 2): ?>
      <p class="muted">Pas encore assez de relevés de points pour <?= e($player['name']) ?> sur la période.</p>
    <?php else: $f = $scores[0]; $l = $scores[count($scores) - 1]; ?>
      <div class="tr-score-kpis">
        <?php foreach (['total' => 'Points', 'economy' => 'Économie', 'research' => 'Recherche', 'military' => 'Militaire'] as $c => $lb): $dv = (int) $l[$c] - (int) $f[$c]; ?>
        <div><span class="l"><?= e($lb) ?></span><span class="v"><?= e(short((int) $l[$c])) ?></span><span class="s <?= $dv > 0 ? 'good' : ($dv < 0 ? 'bad' : '') ?>"><?= e($sign((float) $dv)) ?></span></div>
        <?php endforeach; $dr = (int) $f['r_total'] - (int) $l['r_total']; ?>
        <div><span class="l">Rang</span><span class="v"><?= nf((int) $l['r_total']) ?></span><span class="s <?= $dr > 0 ? 'good' : ($dr < 0 ? 'bad' : '') ?>"><?= $dr > 0 ? '▲ ' . $dr : ($dr < 0 ? '▼ ' . -$dr : 'stable') ?></span></div>
      </div>
      <div class="chart-wrap" data-scores></div>
    <?php endif; ?>
  </section>

  <!-- Records et adversaires -->
  <section class="card">
    <h2>Faits marquants</h2>
    <?php if (!$records): ?><p class="muted">Rien à signaler sur la période.</p><?php else: ?>
    <ul class="tr-records">
      <?php foreach (['raid' => 'Meilleur raid', 'expe' => 'Meilleure expédition', 'debris' => 'Plus gros recyclage', 'loss' => 'Plus lourde perte'] as $k => $lb): if (empty($records[$k])) continue; $r = $records[$k]; $loss = $k === 'loss'; ?>
      <li><button type="button" class="tr-rec" data-report="<?= (int) $r['id'] ?>">
        <span class="tr-rec-l"><?= e($lb) ?></span>
        <span class="tr-rec-v <?= $loss ? 'bad' : 'good' ?>"><?= e($loss ? '−' . short((float) $r['lost'] - min(0.0, (float) $r['msu'])) : '+' . short((float) $r['msu'])) ?></span>
        <span class="tr-rec-s muted small"><?= e(dt($r['happened_at'], 'd/m H:i')) ?> · <?= e($r['data']['coords'] ?? '') ?><?= !empty($r['data']['note']) ? ' · ' . e($r['data']['note']) : '' ?></span>
      </button></li>
      <?php endforeach; ?>
    </ul>
    <?php endif; ?>
    <?php if ($foes): ?>
    <h3 class="tr-sub">Adversaires</h3>
    <div class="table-wrap"><table class="t tr-foes">
      <thead><tr><th scope="col">Joueur</th><th class="num" scope="col">Combats</th><th class="num hide-sm" scope="col">Victoires</th><th class="num" scope="col">Net <small>MSU</small></th></tr></thead>
      <tbody>
      <?php foreach ($foes as $fo): $fn = (float) $fo['gain'] - (float) $fo['lost']; ?>
        <tr><th scope="row"><a href="<?= e($qs(['type' => 'combat', 'q' => $fo['name'], 'resultat' => null, 'page' => null])) ?>#journal"><?= e($fo['name']) ?></a><?= (int) $fo['defenses'] ? ' <span class="chip bad" title="Combats où tu défendais">' . (int) $fo['defenses'] . ' en défense</span>' : '' ?></th>
          <td class="num"><?= nf((int) $fo['n']) ?></td><td class="num hide-sm"><?= pct((int) $fo['wins'] / max(1, (int) $fo['n']) * 100) ?></td>
          <td class="num <?= $fn >= 0 ? 'good' : 'bad' ?>"><?= e($sign($fn)) ?></td></tr>
      <?php endforeach; ?>
      </tbody>
    </table></div>
    <?php endif; ?>
  </section>
</div>

<?php $heat = $heat ?? ['n' => 0]; if ((int) $heat['n'] >= 3): $DN = ['', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
  $hmax = 1; foreach ($heat['when'] as $row) { foreach ($row as $c) { $hmax = max($hmax, $c['n']); } }
  $gmax = 1; $gals = array_keys($heat['where']); sort($gals); foreach ($heat['where'] as $row) { foreach ($row as $c) { $gmax = max($gmax, $c['n']); } }
  $cell = function (?array $c, int $max, string $title) { if (!$c) { return '<i class="hm-c" title="' . e($title) . ' : aucun combat"></i>'; }
    $a = 0.18 + 0.82 * $c['n'] / $max; $col = $c['net'] >= 0 ? '245,181,68' : '255,120,110';
    return '<i class="hm-c on" style="background:rgba(' . $col . ',' . round($a, 2) . ')" title="' . e($title . ' : ' . $c['n'] . ' combat' . ($c['n'] > 1 ? 's' : '') . ' · net ' . ($c['net'] >= 0 ? '+' : '−') . short(abs($c['net']))) . '"></i>'; }; ?>
<section class="card tr-heat reveal">
  <div class="tr-card-head"><h2>Cartes de chaleur des combats</h2><span class="muted small"><?= nf((int) $heat['n']) ?> combats <?= str_starts_with((string) $heat['since'], '1970') ? 'sur tout l\'historique' : 'depuis le ' . e(dt($heat['since'], 'd/m/Y')) ?> · doré : gagnant, rouge : perdant</span></div>
  <div class="hm-grid">
    <div>
      <h3 class="tr-sub">Quand tu combats</h3>
      <div class="hm hm-when" role="img" aria-label="Combats par jour de la semaine et par heure">
        <span></span><?php for ($h = 0; $h < 24; $h++): ?><span class="hm-x"><?= $h % 3 === 0 ? $h : '' ?></span><?php endfor; ?>
        <?php for ($d = 1; $d <= 7; $d++): ?><span class="hm-y"><?= $DN[$d] ?></span><?php for ($h = 0; $h < 24; $h++): ?><?= $cell($heat['when'][$d][$h] ?? null, $hmax, $DN[$d] . ' ' . $h . ' h') ?><?php endfor; ?><?php endfor; ?>
      </div>
    </div>
    <?php if ($gals): ?>
    <div>
      <h3 class="tr-sub">Où tu combats</h3>
      <div class="hm hm-where" role="img" aria-label="Combats par galaxie et par tranche de 50 systèmes">
        <span></span><?php for ($b = 0; $b < 10; $b++): ?><span class="hm-x"><?= $b * 50 + 1 ?></span><?php endfor; ?>
        <?php foreach ($gals as $g): ?><span class="hm-y">G<?= (int) $g ?></span><?php for ($b = 0; $b < 10; $b++): ?><?= $cell($heat['where'][$g][$b] ?? null, $gmax, 'Galaxie ' . $g . ', systèmes ' . ($b * 50 + 1) . '–' . ($b * 50 + 50)) ?><?php endfor; ?><?php endforeach; ?>
      </div>
    </div>
    <?php endif; ?>
  </div>
</section>
<?php endif; ?>

<?php if ($exd || $disc): $LFN = ['humans' => 'Humains', 'rocktal' => 'Roctas', 'mechas' => 'Mécas', 'kaelesh' => 'Kaeleshs'];
  $SIZE = ['0' => 'Normale', '1' => 'Grande', '2' => 'Très grande'];
  $DTYPE = ['lifeform-xp' => 'Expérience de forme de vie', 'lifeformxp' => 'Expérience de forme de vie', 'lifeform' => 'Nouvelle forme de vie', 'artifacts' => 'Artéfacts', 'nothing' => 'Rien trouvé', 'none' => 'Rien trouvé', 'ship-lost' => 'Vaisseau perdu', 'lost' => 'Vaisseau perdu']; ?>
<!-- Expéditions et découvertes en détail -->
<h2 class="tr-chapter reveal" id="expeditions"><span>04</span>Expéditions</h2>
<section class="card tr-exd reveal">
  <h2>Expéditions en détail</h2>
  <?php if ($exd): $k = $exd['k']; $n = max(1, $k['n']); ?>
  <div class="tr-exd-kpis">
    <div><span class="l">Expéditions</span><span class="v"><?= nf((int) $k['n']) ?></span></div>
    <div><span class="l">Gain moyen</span><span class="v"><?= e($msu($k['gain'] / $n)) ?></span><span class="s muted">par expédition, vaisseaux compris</span></div>
    <div><span class="l">Sans gain</span><span class="v"><?= pct($k['fails'] / $n * 100, 1) ?></span><span class="s muted">rien, retard, pirates, perte</span></div>
    <div><span class="l">Antimatière</span><span class="v"><?= nf((int) $k['dm']) ?></span></div>
    <div><span class="l">Vaisseaux trouvés</span><span class="v"><?= nf((int) $k['ships']) ?></span><span class="s muted"><?= e($msu($k['ships_value'])) ?> en coût</span></div>
    <div><span class="l">Flottes perdues</span><span class="v <?= $k['lostn'] ? 'bad' : '' ?>"><?= nf((int) $k['lostn']) ?></span><?php if ($k['lost']): ?><span class="s muted"><?= e(short($k['lost'])) ?></span><?php endif; ?></div>
    <div><span class="l">Retour</span><span class="v"><?= nf((int) $k['early']) ?> / <?= nf((int) $k['late']) ?></span><span class="s muted">en avance / en retard</span></div>
    <div><span class="l">Objets</span><span class="v"><?= nf((int) $k['items']) ?></span></div>
  </div>
  <div class="tr-exd-grid">
    <?php if ($exd['systems']): ?>
    <div><h3 class="tr-sub">Systèmes visés <span class="muted small">(au moins 2 expéditions, par gain moyen)</span></h3>
      <div class="table-wrap"><table class="t">
        <thead><tr><th scope="col">Système</th><th class="num" scope="col">Exp.</th><th class="num" scope="col">Moyenne <small>MSU</small></th><th class="num hide-sm" scope="col">Total <small>MSU</small></th><th class="num hide-sm" scope="col">Sans gain</th></tr></thead>
        <tbody><?php foreach ($exd['systems'] as $r): ?>
          <tr><th scope="row">[<?= e($r['sys']) ?>:16]</th><td class="num"><?= nf((int) $r['n']) ?></td><td class="num good"><?= e(short((float) $r['avg'])) ?></td>
            <td class="num hide-sm"><?= e(short((float) $r['gain'])) ?></td><td class="num hide-sm"><?= pct((int) $r['fails'] / max(1, (int) $r['n']) * 100) ?></td></tr>
        <?php endforeach; ?></tbody>
      </table></div></div>
    <?php endif; ?>
    <?php if ($exd['found']): ?>
    <div><h3 class="tr-sub">Vaisseaux trouvés</h3>
      <div class="table-wrap"><table class="t">
        <thead><tr><th scope="col">Type</th><th class="num" scope="col">Nombre</th><th class="num" scope="col">Valeur</th></tr></thead>
        <tbody><?php foreach ($exd['found'] as $f): ?><tr><th scope="row"><span class="unit-name"><?= UnitIcon::img($f['id'], 28) ?><?= e($f['label']) ?></span></th><td class="num"><?= nf($f['n']) ?></td><td class="num"><?= e(short($f['value'])) ?></td></tr><?php endforeach; ?></tbody>
      </table></div></div>
    <?php endif; ?>
    <?php if ($exd['sizes']): ?>
    <div><h3 class="tr-sub">Taille des trouvailles</h3>
      <div class="table-wrap"><table class="t">
        <thead><tr><th scope="col">Taille</th><th class="num" scope="col">Nombre</th><th class="num" scope="col">Gain moyen <small>MSU</small></th></tr></thead>
        <tbody><?php foreach ($exd['sizes'] as $r): ?><tr><th scope="row"><?= e($SIZE[$r['s']] ?? 'Taille ' . $r['s']) ?></th><td class="num"><?= nf((int) $r['n']) ?></td><td class="num"><?= e(short((float) $r['avg'])) ?></td></tr><?php endforeach; ?></tbody>
      </table></div></div>
    <?php endif; ?>
    <?php if ($exd['depletion']): ?>
    <div><h3 class="tr-sub">Épuisement de la zone <span class="muted small">(plus il monte, moins on trouve)</span></h3>
      <div class="table-wrap"><table class="t">
        <thead><tr><th scope="col">Niveau</th><th class="num" scope="col">Expéditions</th><th class="num" scope="col">Gain moyen <small>MSU</small></th></tr></thead>
        <tbody><?php foreach ($exd['depletion'] as $r): ?><tr><th scope="row"><?= e((string) $r['d']) ?></th><td class="num"><?= nf((int) $r['n']) ?></td><td class="num"><?= e(short((float) $r['avg'])) ?></td></tr><?php endforeach; ?></tbody>
      </table></div></div>
    <?php endif; ?>
  </div>
  <?php $w = $exd['week'] ?? null; if ($w): $dn = $w['pn'] > 0 ? ($w['n'] - $w['pn']) / $w['pn'] * 100 : null; $avgW = $w['n'] ? $w['gain'] / $w['n'] : 0; $avgP = $w['pn'] ? $w['pgain'] / $w['pn'] : 0; ?>
  <div class="tr-exweek">
    <div><span class="l">Semaine en cours</span><span class="v"><?= nf((int) $w['n']) ?> expé.</span><span class="s muted"><?= e($msu($w['gain'])) ?> · <?= e(short($avgW)) ?> / expé.</span></div>
    <div><span class="l">Semaine précédente</span><span class="v"><?= nf((int) $w['pn']) ?> expé.</span><span class="s muted"><?= e($msu($w['pgain'])) ?> · <?= e(short($avgP)) ?> / expé.</span></div>
    <?php if ($avgP > 0 && $w['n'] > 0): $dv = ($avgW - $avgP) / $avgP * 100; ?><div><span class="l">Gain par expédition</span><span class="v <?= $dv >= 0 ? 'good' : 'bad' ?>"><?= ($dv >= 0 ? '+' : '−') . pct(abs($dv), 0) ?></span><span class="s muted">par rapport à la semaine précédente</span></div><?php endif; ?>
  </div>
  <?php endif; ?>
  <?php if (!empty($exd['outcomes'])): $otot = array_sum(array_column($exd['outcomes'], 'n')) ?: 1; ?>
  <h3 class="tr-sub">Issues</h3>
  <div class="tr-exout" role="list">
    <?php foreach ($exd['outcomes'] as $r): $p = $r['n'] / $otot * 100; ?>
      <div class="tr-exout-row" role="listitem"><span class="lb"><?= e(T::RESULTS[$r['r']] ?? $r['r']) ?></span>
        <span class="bar"><i style="width:<?= number_format(max(1, $p), 1, '.', '') ?>%"></i></span>
        <span class="num"><?= nf((int) $r['n']) ?> · <?= pct($p, 1) ?></span>
        <span class="num muted"><?= (float) $r['gain'] > 0 ? e(short((float) $r['gain'] / max(1, (int) $r['n']))) . ' / expé.' : '' ?></span></div>
    <?php endforeach; ?>
  </div>
  <?php endif; ?>
  <?php if (!empty($exd['days'])): ?>
  <h3 class="tr-sub">Jour par jour</h3>
  <div class="tr-exdays-box"><div class="table-wrap tr-exdays"><table class="t">
    <caption class="sr-only">Expéditions jour par jour</caption>
    <thead><tr><th scope="col">Jour</th><th class="num" scope="col">Expé.</th><th class="num" scope="col">Ressources</th><th class="num" scope="col">Vaisseaux</th><th class="num hide-sm" scope="col">Antimatière</th><th class="num hide-sm" scope="col">Marchand / objet</th><th class="num" scope="col">Sans gain</th><th class="num" scope="col">Gain</th><th class="num hide-sm" scope="col">Par expé.</th></tr></thead>
    <tbody><?php foreach ($exd['days'] as $i => $r): $nn = max(1, (int) $r['n']); ?>
      <tr<?= $i >= 14 ? ' class="tr-omore-row" hidden' : '' ?>><th scope="row"><?= e(dt($r['d'] . 'T12:00:00Z', 'd/m/Y')) ?></th><td class="num"><?= nf((int) $r['n']) ?></td><td class="num"><?= nf((int) $r['res']) ?></td><td class="num"><?= nf((int) $r['ships']) ?></td>
        <td class="num hide-sm"><?= nf((int) $r['dm']) ?></td><td class="num hide-sm"><?= nf((int) $r['other']) ?></td><td class="num"><?= pct((int) $r['fails'] / $nn * 100, 0) ?></td>
        <td class="num <?= (float) $r['gain'] >= 0 ? 'good' : 'bad' ?>"><?= e(short((float) $r['gain'])) ?></td><td class="num hide-sm"><?= e(short((float) $r['gain'] / $nn)) ?></td></tr>
    <?php endforeach; ?></tbody>
  </table></div>
  <?php if (count($exd['days']) > 14): ?><button type="button" class="btn ghost small tr-omore" data-more aria-expanded="false" data-label="Voir les <?= count($exd['days']) - 14 ?> jours de plus">Voir les <?= count($exd['days']) - 14 ?> jours de plus</button><?php endif; ?></div>
  <?php endif; ?>
  <?php if (!$exd['sizes'] && !$exd['depletion']): ?><p class="muted small tr-note">Taille des trouvailles et épuisement : lus dans les données du jeu, disponibles pour les expéditions envoyées par l'extension 1.32 ou plus récente.</p><?php endif; ?>
  <?php endif; ?>
  <?php if ($disc): ?>
  <h3 class="tr-sub">Découvertes de formes de vie</h3>
  <div class="tr-exd-grid">
    <div class="table-wrap"><table class="t">
      <thead><tr><th scope="col">Résultat</th><th class="num" scope="col">Nombre</th><th class="num" scope="col">Artéfacts</th></tr></thead>
      <tbody><?php foreach ($disc['types'] as $r): ?><tr><th scope="row"><?= e($DTYPE[strtolower((string) $r['r'])] ?? (string) $r['r']) ?></th><td class="num"><?= nf((int) $r['n']) ?></td><td class="num"><?= nf((int) $r['art']) ?></td></tr><?php endforeach; ?></tbody>
    </table></div>
    <?php if ($disc['lf']): ?><div class="table-wrap"><table class="t">
      <thead><tr><th scope="col">Forme de vie</th><th class="num" scope="col">Découvertes</th><th class="num" scope="col">XP gagnée</th></tr></thead>
      <tbody><?php foreach ($disc['lf'] as $r): ?><tr><th scope="row"><?= e($LFN[$r['lf']] ?? (string) $r['lf']) ?></th><td class="num"><?= nf((int) $r['n']) ?></td><td class="num good">+<?= nf((int) $r['xp']) ?></td></tr><?php endforeach; ?></tbody>
    </table></div><?php endif; ?>
  </div>
  <?php endif; ?>
</section>
<?php endif; ?>

<?php if (!empty($orx)): $o = $orx['k']; $oc = $orx['c']; $on = max(1, $o['n']); $pts = fn (float $v) => nf(round($v / 1000));
  $oTabs = ['evo' => 'Évolution', 'rewards' => 'Récompenses', 'ships' => 'Vaisseaux', 'res' => 'Ressources', 'missions' => 'Missions', 'combats' => 'Combats', 'days' => 'Jour par jour'];
  $oCount = ['rewards' => count($orx['rewards']), 'ships' => count($orx['ships']), 'missions' => count($orx['missions']), 'combats' => count($orx['combats']), 'days' => count($orx['daily'])];
  $more = fn (int $n, int $keep, string $what) => $n > $keep ? '<button type="button" class="btn ghost small tr-omore" data-more aria-expanded="false" data-label="Voir les ' . ($n - $keep) . ' ' . $what . ' de plus">Voir les ' . ($n - $keep) . ' ' . $what . ' de plus</button>' : ''; ?>
<h2 class="tr-chapter reveal" id="orion"><span>05</span>Orion <?php if (!$share): ?><a class="btn ghost small tr-oexport" href="/compte/suivi/combats-orion.json?univers=<?= (int) $uni ?>" download title="Tous les combats d'anomalie de cet univers, avec les données du jeu (300 derniers)">Exporter les combats (JSON)</a><?php endif; ?></h2>
<!-- Orion : chiffres clés -->
<section class="tr-okpis reveal" aria-label="Orion, chiffres clés">
  <div class="kpi" style="--k:#c9a227"><span class="label">Gain total <small>MSU</small></span><span class="value"><?= e(short($o['gain'])) ?></span><span class="sub"><?= nf((int) $o['n']) ?> récompense(s) sur <?= nf((int) $o['days']) ?> jour(s)</span></div>
  <div class="kpi" style="--k:#338ced"><span class="label">Gain moyen <small>MSU</small></span><span class="value"><?= e(short($o['gain'] / $on)) ?></span><span class="sub">record <?= e($msu($o['best'])) ?></span></div>
  <div class="kpi" style="--k:#e76624"><span class="label">Vaisseaux gagnés</span><span class="value"><?= nf((int) $o['ships']) ?></span><span class="sub"><?= e($msu($o['ships_value'])) ?> au coût de construction</span></div>
  <div class="kpi" style="--k:#00a888"><span class="label">Détruit <small>MSU</small></span><span class="value <?= $oc['destroyed'] > 0 ? 'good' : '' ?>"><?= e(short($oc['destroyed'])) ?></span><span class="sub">chez l'ennemi · <?= nf((int) $oc['n']) ?> combat(s) · <?= $pts($oc['destroyed']) ?> pts</span></div>
  <div class="kpi" style="--k:#eb6263"><span class="label">Pertes en combat <small>MSU</small></span><span class="value <?= $oc['lost'] > 0 ? 'bad' : '' ?>"><?= e(short($oc['lost'])) ?></span><span class="sub"><?= nf((int) $oc['wins']) ?> victoire(s) sur <?= nf((int) $oc['n']) ?></span></div>
  <div class="kpi" style="--k:#a78bfa"><span class="label">Artéfacts · XP</span><span class="value"><?= nf((int) $o['artifacts']) ?></span><span class="sub">+<?= nf((int) $o['lfexp']) ?> XP formes de vie</span></div>
</section>

<?php if (empty($share)): $olinks = $orionLinks ?? []; $odays = $orionDays ?? []; $byDay = []; foreach ($olinks as $l) { $byDay[$l['date']] = $l; } ?>
<!-- Orion : bilan du jour en image, partagé par un lien (liens gardés en archive) -->
<section class="card tr-oshare reveal" id="orion-liens">
  <div class="card-head"><h3>Bilan Orion du jour en image</h3><span class="muted small">Un lien à coller dans Discord : l'image s'affiche en grand</span>
    <a class="btn ghost small" href="/compte/suivi/combats-orion.json?univers=<?= (int) $uni ?>" download title="Tous les combats d'anomalie de cet univers, avec les données du jeu (300 derniers)">Exporter les combats (JSON)</a></div>
  <?php if (!$odays): ?><p class="muted">Aucune activité Orion sur les 60 derniers jours.</p><?php else: ?>
  <form method="post" action="/compte/suivi/orion-lien" class="row tr-oshare-new"><?= csrf_field() ?>
    <input type="hidden" name="univers" value="<?= (int) $uni ?>">
    <label class="field"><span>Jour</span><select name="jour"><?php foreach ($odays as $dd): ?><option value="<?= e($dd) ?>"><?= e(dt($dd . 'T12:00:00Z', 'd/m/Y')) ?><?= isset($byDay[$dd]) ? ' · lien existant' : '' ?></option><?php endforeach; ?></select></label>
    <button type="submit" class="primary">Créer le lien de l'image</button>
    <span class="muted small">Le bilan est figé à la création ; refais-le pour un jour déjà partagé, le lien reste le même et l'image se met à jour.</span>
  </form>
  <?php endif; ?>
  <?php $oauto = null; foreach ($olinks as $l) { if (($l['date'] ?? '') === 'auto') { $oauto = $l; break; } } ?>
  <div class="tr-oshare-auto">
    <?php if ($oauto): $aurl = \Radar\Core\Config::appUrl() . '/orion/' . $oauto['token']; ?>
      <p class="small"><strong>Lien automatique</strong> · toujours le bilan du jour en cours, mis à jour toutes les 5 minutes : colle-le une fois (Discord, profil, signature) sans le refaire chaque jour.</p>
      <div class="row"><input type="text" readonly value="<?= e($aurl) ?>" aria-label="Lien automatique" class="tr-oshare-url">
        <button type="button" class="primary" data-copy="<?= e($aurl) ?>">Copier</button>
        <button type="button" class="btn" data-share-url="<?= e($aurl) ?>" data-share-title="Bilan Orion du jour" hidden>Partager…</button></div>
    <?php else: ?>
      <form method="post" action="/compte/suivi/orion-lien" class="row"><?= csrf_field() ?>
        <input type="hidden" name="univers" value="<?= (int) $uni ?>"><input type="hidden" name="action" value="auto">
        <button type="submit" class="btn">🔗 Partager : lien automatique du jour</button>
        <span class="muted small">Un seul lien qui montre toujours le bilan du jour en cours, sans avoir à le recréer.</span>
      </form>
    <?php endif; ?>
  </div>
  <?php if ($olinks): ?>
  <div class="table-wrap"><table class="t tr-oshare-list">
    <caption class="sr-only">Liens archivés</caption>
    <thead><tr><th scope="col">Jour</th><th scope="col">Lien</th><th class="num hide-sm" scope="col">Gain net</th><th class="num hide-sm" scope="col">Vues</th><th class="hide-sm" scope="col">Mis à jour</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead>
    <tbody><?php foreach ($olinks as $l): $ld = $l['data'] ?? []; $lnet = (float) ($ld['gain'] ?? 0) - (float) ($ld['lost'] ?? 0); $lurl = \Radar\Core\Config::appUrl() . '/orion/' . $l['token']; ?>
      <tr><th scope="row"><?= ($l['date'] ?? '') === 'auto' ? 'Automatique' : e($ld['date'] ?? $l['date']) ?></th>
        <td><a href="/orion/<?= e($l['token']) ?>" target="_blank" rel="noopener"><img class="tr-oshare-thumb" src="/orion/<?= e($l['token']) ?>/image.png?v=<?= e(substr(md5((string) ($l['updated_at'] ?? '')), 0, 8)) ?>" alt="" width="120" height="70" loading="lazy" decoding="async"></a>
          <button type="button" class="btn small" data-copy="<?= e($lurl) ?>">Copier le lien</button></td>
        <td class="num hide-sm <?= $lnet >= 0 ? 'good' : 'bad' ?>"><?= ($lnet >= 0 ? '+' : '−') . e(short(abs($lnet))) ?></td>
        <td class="num hide-sm"><?= nf((int) ($l['views'] ?? 0)) ?></td>
        <td class="hide-sm muted small"><?= e(dt($l['updated_at'] ?? null, 'd/m H:i')) ?></td>
        <td><form method="post" action="/compte/suivi/orion-lien"><?= csrf_field() ?><input type="hidden" name="univers" value="<?= (int) $uni ?>"><input type="hidden" name="action" value="delete"><input type="hidden" name="token" value="<?= e($l['token']) ?>"><button type="submit" class="btn ghost small" title="Retirer le lien" data-confirm="Retirer ce lien ? Il ne fonctionnera plus.">Retirer</button></form></td></tr>
    <?php endforeach; ?></tbody>
  </table></div>
  <?php endif; ?>
</section>
<?php endif; ?>

<!-- Orion : détail en onglets -->
<section class="card tr-orion reveal" data-subtabs="orion">
  <div class="tr-subtabs" role="tablist" aria-label="Détail Orion">
    <?php $first = true; foreach ($oTabs as $k => $lb): ?>
    <button type="button" role="tab" id="ot-<?= $k ?>" aria-controls="op-<?= $k ?>" aria-selected="<?= $first ? 'true' : 'false' ?>" tabindex="<?= $first ? '0' : '-1' ?>"><?= e($lb) ?><?php if (isset($oCount[$k])): ?> <b class="tr-badge"><?= nf($oCount[$k]) ?></b><?php endif; ?></button>
    <?php $first = false; endforeach; ?>
  </div>

  <div class="tr-opanel" role="tabpanel" id="op-evo" aria-labelledby="ot-evo">
    <div class="card-head"><h3>Gains par jour</h3><span class="muted small">Ressources et vaisseaux, en MSU · net cumulé dessous</span></div>
    <div class="chart-wrap" data-ostack="gain"><p class="muted">Chargement du graphique…</p></div>
    <div class="card-head tr-omt"><h3>Détruit chez l'ennemi par jour</h3><span class="muted small">Combats d'anomalie, en MSU · non comptés par le classement du jeu</span></div>
    <div class="chart-wrap" data-ostack="mil"><p class="muted">Chargement du graphique…</p></div>
    <p class="muted small tr-note">Valeur des unités ennemies détruites en combat d'anomalie (en points militaires : ÷ 1 000). Tous combats confondus sur la période : <?= e(short((float) $orx['allDestroyed'])) ?> MSU.</p>
  </div>

  <div class="tr-opanel" role="tabpanel" id="op-rewards" aria-labelledby="ot-rewards" hidden>
    <?php if (!$orx['rewards']): ?><p class="muted">Aucune récompense sur la période.</p><?php else: ?>
    <?php if (!empty($orx['items'])): ?>
    <div class="tr-oitems" aria-label="Objets reçus"><span class="tr-oitems-l">Objets reçus</span>
      <?php foreach ($orx['items'] as $it): ?><span class="tr-oitem"><b><?= e((string) $it['name']) ?></b> ×<?= nf((int) $it['n']) ?></span><?php endforeach; ?>
    </div>
    <?php endif; ?>
    <div class="table-wrap"><table class="t tr-otable">
      <thead><tr><th scope="col">Date</th><th scope="col">Mission</th><th scope="col" class="hide-sm">Message n°</th><th class="num" scope="col">Ressources <small>MSU</small></th><th scope="col">Vaisseaux gagnés</th><th class="num" scope="col">Total <small>MSU</small></th><th scope="col"><span class="sr">Détail</span></th></tr></thead>
      <tbody><?php foreach ($orx['rewards'] as $i => $r): ?>
        <tr class="tr-row<?= $i >= 15 ? ' tr-omore-row' : '' ?>" data-report="<?= $r['id'] ?>"<?= $i >= 15 ? ' hidden' : '' ?>>
          <td class="small nowrap"><?= e(dt($r['at'], 'd/m H:i:s')) ?></td>
          <td class="tr-omission"><?= e($r['mission']) ?><?php if ($r['coords']): ?><span class="muted small"><?= e($r['coords']) ?></span><?php endif; ?></td>
          <td class="small muted hide-sm"><?= e($r['msg']) ?></td>
          <td class="num"><?= $r['res'] ? e(short($r['res'])) : '<span class="muted">—</span>' ?></td>
          <td class="small tr-oships"><?= $r['ships'] ? '<strong>' . nf($r['ships']) . '</strong><span class="muted tr-odetail">' . e($r['detail']) . '</span>' : ($r['items'] ? '' : '<span class="muted">—</span>') ?><?= $r['items'] ? '<span class="tr-oitem small">🎁 ' . e($r['items']) . '</span>' : '' ?></td>
          <td class="num good"><?= e(short($r['gain'])) ?></td>
          <td><button type="button" class="btn ghost small" data-report="<?= $r['id'] ?>">Détail</button></td></tr>
      <?php endforeach; ?></tbody>
      <tfoot><tr><th scope="row" colspan="3">Total (<?= nf(count($orx['rewards'])) ?>)</th><td class="num"><?= e(short(array_sum(array_column($orx['rewards'], 'res')))) ?></td><td><strong><?= nf(array_sum(array_column($orx['rewards'], 'ships'))) ?></strong></td><td class="num"><?= e(short(array_sum(array_column($orx['rewards'], 'gain')))) ?></td><td></td></tr></tfoot>
    </table></div>
    <?= $more(count($orx['rewards']), 15, 'récompenses') ?>
    <p class="muted small tr-note">Une ligne par message de récompense reçu, avec son numéro dans la messagerie du jeu : chaque numéro n'est enregistré qu'une fois.</p>
    <?php endif; ?>
  </div>

  <div class="tr-opanel" role="tabpanel" id="op-ships" aria-labelledby="ot-ships" hidden>
    <?php if (!$orx['ships']): ?><p class="muted">Aucun vaisseau gagné sur la période.</p><?php else: $tv = max(1.0, array_sum(array_column($orx['ships'], 'value'))); $topV = max(array_column($orx['ships'], 'value')); ?>
    <div class="tr-osplit">
      <div><div data-donut="orionShips" data-unit="msu"></div></div>
      <div class="table-wrap"><table class="t tr-otable">
        <thead><tr><th scope="col">Type</th><th class="num" scope="col">Nombre</th><th scope="col" class="tr-obar-h">Valeur <small>MSU</small></th><th class="num hide-sm" scope="col">Récomp.</th><th class="num hide-sm" scope="col">Moy.</th><th class="num hide-sm" scope="col">Record</th></tr></thead>
        <tbody><?php foreach ($orx['ships'] as $f): ?>
          <tr><th scope="row"><span class="unit-name"><?= UnitIcon::img($f['id'], 28) ?><?= e($f['label']) ?></span></th><td class="num"><?= nf($f['n']) ?></td>
            <td><span class="tr-obar"><i style="width:<?= round($f['value'] / $topV * 100, 1) ?>%"></i></span><span class="tr-obar-v"><?= e(short($f['value'])) ?> <small class="muted"><?= pct($f['value'] / $tv * 100, 1) ?></small></span></td>
            <td class="num hide-sm"><?= nf($f['rewards']) ?></td><td class="num hide-sm"><?= nf($f['n'] / max(1, $f['rewards'])) ?></td><td class="num hide-sm"><?= nf($f['best']) ?></td></tr>
        <?php endforeach; ?></tbody>
        <tfoot><tr><th scope="row">Total</th><td class="num"><?= nf(array_sum(array_column($orx['ships'], 'n'))) ?></td><td><?= e(short($tv)) ?></td><td class="hide-sm" colspan="3"></td></tr></tfoot>
      </table></div>
    </div>
    <p class="muted small tr-note">Moyenne et record : par récompense qui contient ce type. Valeur au coût de construction.</p>
    <?php endif; ?>
  </div>

  <div class="tr-opanel" role="tabpanel" id="op-res" aria-labelledby="ot-res" hidden>
    <?php $ores = $orx['res'] ?? []; $rv = array_sum(array_column($ores, 'value')); if ($rv <= 0): ?><p class="muted">Aucune ressource gagnée sur la période.</p><?php else: $rq = max(1.0, array_sum(array_column($ores, 'qty'))); $topR = max(array_column($ores, 'value')); $topQ = max(array_column($ores, 'qty')); $rcol = ['metal' => '#9887ef', 'crystal' => '#e24d8b', 'deuterium' => '#d28e05']; ?>
    <div class="tr-valbar"><span class="seg-tabs tr-valmode" role="group" aria-label="Valeur des ressources"><button type="button" data-valmode="msu" aria-pressed="true" title="Métal 1, cristal 1,5, deutérium 3">MSU</button><button type="button" data-valmode="raw" aria-pressed="false" title="Ressources additionnées telles quelles">Brut</button></span></div>
    <div class="tr-osplit">
      <div><div data-donut="orionResources" data-unit="msu"></div></div>
      <div class="table-wrap"><table class="t tr-otable tr-restable">
        <thead><tr><th scope="col">Ressource</th><th class="num v-msu" scope="col">Quantité</th><th scope="col" class="tr-obar-h"><span class="v-msu">Valeur <small>MSU</small></span><span class="v-raw">Quantité</span></th><th class="num hide-sm" scope="col">Récomp.</th><th class="num hide-sm" scope="col">Moy.</th><th class="num hide-sm" scope="col">Record</th></tr></thead>
        <tbody><?php foreach ($ores as $r): ?>
          <tr><th scope="row"><i class="tr-rsw" style="background:<?= $rcol[$r['key']] ?>"></i><?= e($r['label']) ?></th><td class="num v-msu"><?= e(short($r['qty'])) ?> <small class="muted"><?= pct($r['qty'] / $rq * 100, 1) ?></small></td>
            <td><span class="v-msu"><span class="tr-obar"><i style="width:<?= $topR > 0 ? round($r['value'] / $topR * 100, 1) : 0 ?>%;background:<?= $rcol[$r['key']] ?>"></i></span><span class="tr-obar-v"><?= e(short($r['value'])) ?> <small class="muted"><?= pct($r['value'] / $rv * 100, 1) ?></small></span></span>
              <span class="v-raw"><span class="tr-obar"><i style="width:<?= $topQ > 0 ? round($r['qty'] / $topQ * 100, 1) : 0 ?>%;background:<?= $rcol[$r['key']] ?>"></i></span><span class="tr-obar-v"><?= e(short($r['qty'])) ?> <small class="muted"><?= pct($r['qty'] / $rq * 100, 1) ?></small></span></span></td>
            <td class="num hide-sm"><?= nf($r['n']) ?></td><td class="num hide-sm"><?= $r['n'] ? e(short($r['qty'] / $r['n'])) : '—' ?></td><td class="num hide-sm"><?= $r['best'] ? e(short($r['best'])) : '—' ?></td></tr>
        <?php endforeach; ?></tbody>
        <tfoot><tr><th scope="row">Total</th><td class="num v-msu"><?= e(short($rq)) ?></td><td><span class="v-msu"><?= e(short($rv)) ?> MSU</span><span class="v-raw"><?= e(short($rq)) ?></span></td><td class="hide-sm" colspan="3"></td></tr></tfoot>
      </table></div>
    </div>
    <p class="muted small tr-note">Quantité : ressources reçues, additionnées telles quelles. MSU : chaque ressource ramenée en métal selon sa rareté (cristal × 1,5, deutérium × 3) ; c'est pourquoi les pourcentages diffèrent : 1,52 Md de cristal pèsent 2,28 Md MSU. Le bouton MSU / Brut choisit la valeur des camemberts et des barres (retenu sur cet appareil). Moyenne et record : par récompense qui contient cette ressource.</p>
    <?php endif; ?>
  </div>

  <div class="tr-opanel" role="tabpanel" id="op-missions" aria-labelledby="ot-missions" hidden>
    <?php if (!$orx['missions']): ?><p class="muted">Aucune récompense sur la période.</p><?php else: $topA = max(array_map(fn ($r) => (float) $r['avg'], $orx['missions'])); ?>
    <div class="tr-osplit">
      <div><div data-donut="orionMissions" data-unit="msu"></div></div>
      <div class="table-wrap"><table class="t tr-otable">
        <thead><tr><th scope="col">Mission</th><th class="num" scope="col">Récomp.</th><th scope="col" class="tr-obar-h">Gain moyen <small>MSU</small></th><th class="num hide-sm" scope="col">Total</th><th class="num hide-sm" scope="col">Vaisseaux</th><th class="num hide-sm" scope="col">Record</th></tr></thead>
        <tbody><?php foreach ($orx['missions'] as $r): ?>
          <tr><th scope="row"><?= e((string) $r['m']) ?></th><td class="num"><?= nf((int) $r['n']) ?></td>
            <td><span class="tr-obar"><i style="width:<?= $topA > 0 ? round((float) $r['avg'] / $topA * 100, 1) : 0 ?>%"></i></span><span class="tr-obar-v"><?= e(short((float) $r['avg'])) ?></span></td>
            <td class="num hide-sm"><?= e(short((float) $r['gain'])) ?></td><td class="num hide-sm"><?= nf((int) $r['ships']) ?></td><td class="num hide-sm"><?= e(short((float) $r['best'])) ?></td></tr>
        <?php endforeach; ?></tbody>
      </table></div>
    </div>
    <p class="muted small tr-note">Les barres comparent le gain moyen par récompense : la mission la plus rentable a la barre pleine.</p>
    <?php endif; ?>
  </div>

  <div class="tr-opanel" role="tabpanel" id="op-combats" aria-labelledby="ot-combats" hidden>
    <?php if (!$orx['combats']): ?>
      <p class="muted">Aucun combat Orion reconnu sur la période. Ils apparaissent dès que l'extension envoie leurs rapports de combat (titre « Rapport de combat <em>mission</em> [coordonnées] »).</p>
    <?php else: ?>
    <div class="table-wrap"><table class="t tr-otable">
      <thead><tr><th scope="col">Date</th><th scope="col">Mission</th><th scope="col" class="hide-sm">Lieu</th><th scope="col">Résultat</th><th class="num" scope="col">Détruit <small>MSU</small></th><th class="num" scope="col">Pertes <small>MSU</small></th><th scope="col"><span class="sr">Détail</span></th></tr></thead>
      <tbody><?php foreach ($orx['combats'] as $i => $c): $rc = $c['result'] === 'win' ? 'good' : ($c['result'] === 'loss' ? 'bad' : ''); ?>
        <tr class="tr-row<?= $i >= 15 ? ' tr-omore-row' : '' ?>" data-report="<?= $c['id'] ?>"<?= $i >= 15 ? ' hidden' : '' ?>>
          <td class="small nowrap"><?= e(dt($c['at'], 'd/m H:i')) ?></td><td><?= e($c['mission']) ?></td>
          <td class="small hide-sm"><?= $c['coords'] && $uni && preg_match('/^(\d+):(\d+):(\d+)$/', $c['coords'], $m) ? coords_link($uni, (int) $m[1], (int) $m[2], (int) $m[3]) : e($c['coords']) ?></td>
          <td><span class="chip <?= $rc ?>"><?= e(T::RESULTS[$c['result']] ?? ($c['result'] ?: '—')) ?></span></td>
          <td class="num <?= $c['pts'] > 0 ? 'good' : '' ?>" title="<?= nf(round($c['pts'])) ?> points militaires"><?= $c['pts'] > 0 ? e(short($c['pts'] * 1000)) : '—' ?></td><td class="num <?= $c['lost'] > 0 ? 'bad' : 'muted' ?>"><?= $c['lost'] > 0 ? e(short($c['lost'])) : '—' ?></td>
          <td><button type="button" class="btn ghost small" data-report="<?= $c['id'] ?>">Détail</button></td></tr>
      <?php endforeach; ?></tbody>
    </table></div>
    <?= $more(count($orx['combats']), 15, 'combats') ?>
    <?php endif; ?>
  </div>

  <div class="tr-opanel" role="tabpanel" id="op-days" aria-labelledby="ot-days" hidden>
    <div class="table-wrap"><table class="t tr-otable">
      <thead><tr><th scope="col">Jour</th><th class="num" scope="col">Récomp.</th><th class="num" scope="col">Ressources <small>MSU</small></th><th class="num" scope="col">Vaisseaux</th><th class="num hide-sm" scope="col">Valeur vaisseaux <small>MSU</small></th><th class="num hide-sm" scope="col">Combats</th><th class="num" scope="col">Détruit <small>MSU</small></th></tr></thead>
      <tbody><?php foreach ($orx['daily'] as $i => $d): ?>
        <tr<?= $i >= 14 ? ' class="tr-omore-row" hidden' : '' ?>><th scope="row"><?= e(dt($d['d'] . 'T12:00:00', 'd/m/Y')) ?></th><td class="num"><?= $d['n'] ? nf($d['n']) : '<span class="muted">0</span>' ?></td><td class="num"><?= $d['res'] ? e(short($d['res'])) : '<span class="muted">—</span>' ?></td>
          <td class="num"><?= $d['ships'] ? nf($d['ships']) : '<span class="muted">—</span>' ?></td><td class="num hide-sm"><?= $d['sv'] ? e(short($d['sv'])) : '<span class="muted">—</span>' ?></td>
          <td class="num hide-sm"><?= $d['combats'] ? nf($d['combats']) : '<span class="muted">0</span>' ?></td><td class="num <?= $d['destroyed'] ? 'good' : '' ?>"><?= $d['destroyed'] ? e(short($d['destroyed'])) : '<span class="muted">—</span>' ?></td></tr>
      <?php endforeach; ?></tbody>
    </table></div>
    <?= $more(count($orx['daily']), 14, 'jours') ?>
  </div>
</section>
<?php endif; ?>

<!-- InfoCompte : répartition des points -->
<h2 class="tr-chapter reveal" id="infocompte"><span>06</span>Compte</h2>
<section class="card tr-ic reveal lazy">
  <div class="card-head"><h2>Répartition des points</h2><?php if ($ic): ?><span class="muted small">InfoCompte du <?= e(dt($ic['at'], 'd/m/Y à H:i')) ?><?= $ic['from'] ? ' · progression depuis le ' . e(dt($ic['from'], 'd/m')) : '' ?></span><?php endif; ?></div>
  <?php if (!$ic): ?>
    <p class="muted">Pas encore de relevé. Dans l'extension (Alt+R › Radar Galactique en ligne), coche « Envoyer la répartition de mes points », ouvre la page Empire du jeu puis la vue générale : le relevé part au plus une fois par heure.</p>
  <?php else: $T = $ic['total'] ?: 1; $groups = []; foreach ($ic['cats'] as $k => $c) { $groups[$c['group']][$k] = $c; } ?>
  <div class="tr-ic-grid">
    <div data-donut="points" data-unit="pts"></div>
    <div class="table-wrap"><table class="t tr-ic-t">
      <thead><tr><th scope="col">Catégorie</th><th class="num" scope="col">Points</th><th class="num" scope="col">Part</th><?php if ($ic['from']): ?><th class="num" scope="col">Progression</th><?php endif; ?></tr></thead>
      <?php foreach ($groups as $g => $cats): $gv = array_sum(array_column($cats, 'v')); $gp = $ic['from'] ? $gv - array_sum(array_map(fn($c) => (float) $c['prev'], $cats)) : null; ?>
      <tbody>
        <tr class="tr-ic-g"><th scope="row"><?= e($g) ?></th><td class="num"><?= nf((int) round($gv)) ?></td><td class="num"><?= pct($gv / $T * 100, 1) ?></td><?php if ($ic['from']): ?><td class="num <?= $gp > 0 ? 'good' : ($gp < 0 ? 'bad' : '') ?>"><?= $gp ? e($sign($gp)) : '' ?></td><?php endif; ?></tr>
        <?php foreach ($cats as $k => $c): $d = $c['prev'] !== null ? $c['v'] - $c['prev'] : null; ?>
        <tr><th scope="row" class="sub"><i class="sw" style="background:<?= e($c['color']) ?>"></i><?= e($c['label']) ?><?= $k === 'orion' && !$c['v'] ? ' <span class="muted small">(rien de lu)</span>' : '' ?><?= $k === 'fleet' ? ' <span class="muted small" title="Points officiels moins toutes les autres catégories">(déduite)</span>' : '' ?></th>
          <td class="num"><?= nf((int) round($c['v'])) ?></td><td class="num muted"><?= pct($c['v'] / $T * 100, 1) ?></td><?php if ($ic['from']): ?><td class="num <?= $d > 0 ? 'good' : ($d < 0 ? 'bad' : '') ?>"><?= $d && abs($d) >= 1 ? e($sign($d)) : '' ?></td><?php endif; ?></tr>
        <?php endforeach; ?>
      </tbody>
      <?php endforeach; $dt = $ic['prevTotal'] !== null ? $ic['total'] - $ic['prevTotal'] : null; ?>
      <tfoot>
        <tr><th scope="row">Total</th><td class="num"><b><?= nf((int) round($ic['total'])) ?></b></td><td></td><?php if ($ic['from']): ?><td class="num <?= $dt > 0 ? 'good' : ($dt < 0 ? 'bad' : '') ?>"><?= $dt ? e($sign($dt)) : '' ?></td><?php endif; ?></tr>
        <tr><th scope="row" class="muted">dont indestructibles</th><td class="num muted"><?= nf((int) round($ic['indestructible'])) ?></td><td class="num muted"><?= pct($ic['indestructible'] / $T * 100, 1) ?></td><?php if ($ic['from']): ?><td></td><?php endif; ?></tr>
      </tfoot>
    </table></div>
  </div>
  <p class="muted small tr-note">Orion compte le scanner d'anomalies et les modules du centre de contrôle. Les améliorations « résultats maximums » et « limite de découverte d'anomalies » ne sont pas encore lues : leurs points restent dans la flotte, déduite des points officiels.</p>
  <?php if ($ic['rows']): ?>
  <details class="tr-ic-planets"><summary>Détail par planète et lune (<?= count($ic['rows']) ?>)</summary>
    <div class="table-wrap"><table class="t">
      <thead><tr><th scope="col">Position</th><th class="num" scope="col">Mines</th><th class="num" scope="col">Bâtiments</th><th class="num hide-sm" scope="col">Bât. FDV</th><th class="num hide-sm" scope="col">Rech. FDV</th><th class="num hide-sm" scope="col">Orion</th><th class="num" scope="col">Défense</th><th class="num hide-sm" scope="col">À quai</th><th class="num" scope="col">Total</th></tr></thead>
      <tbody>
      <?php foreach ($ic['rows'] as $r): $rt = $r['mines'] + $r['energy'] + $r['buildings'] + $r['lfBuildings'] + $r['lfResearch'] + ($r['orion'] ?? 0) + $r['defense'] + $r['fleet']; ?>
        <tr><th scope="row">[<?= e($r['coords']) ?>] <?= $r['moon'] ? '<span class="muted">lune</span>' : e($r['name']) ?></th>
          <td class="num"><?= $r['moon'] ? '' : nf((int) round($r['mines'])) ?></td><td class="num"><?= nf((int) round($r['buildings'] + $r['energy'])) ?></td>
          <td class="num hide-sm"><?= $r['moon'] ? '' : nf((int) round($r['lfBuildings'])) ?></td><td class="num hide-sm"><?= $r['moon'] ? '' : nf((int) round($r['lfResearch'])) ?></td><td class="num hide-sm"><?= !empty($r['orion']) ? nf((int) round($r['orion'])) : '' ?></td>
          <td class="num"><?= nf((int) round($r['defense'])) ?></td><td class="num hide-sm"><?= nf((int) round($r['fleet'])) ?></td><td class="num"><b><?= nf((int) round($rt)) ?></b></td></tr>
      <?php endforeach; ?>
      </tbody>
    </table></div>
  </details>
  <?php endif; ?>
  <?php endif; ?>
</section>

<?php if (!$share && $uni): ?>
<!-- Partage -->
<h2 class="tr-chapter reveal" id="partage"><span>07</span>Partager</h2>
<section class="card tr-share">
  <div class="card-head"><h2>Partager ce suivi</h2><span class="muted small">Lecture seule, sans le détail des rapports ni les messages du jeu</span></div>
  <p class="muted small">Quiconque a le lien voit cette page pour l'univers <?= e($uniName) ?> : gains, pertes, graphiques, expéditions, répartition des points et positions de tes planètes. Retire le lien pour couper l'accès.</p>
  <form method="post" action="/compte/suivi/partage" class="row tr-share-new"><?= csrf_field() ?>
    <input type="hidden" name="action" value="create"><input type="hidden" name="univers" value="<?= (int) $uni ?>">
    <label><span class="sr">Nom du lien</span><input type="text" name="label" maxlength="60" placeholder="Nom (ex. pour l'alliance)"></label>
    <label><span class="sr">Durée</span><select name="duree"><option value="1">24 heures</option><option value="7" selected>7 jours</option><option value="30">30 jours</option><option value="0">Sans fin</option></select></label>
    <button type="submit" class="primary">Créer un lien</button>
  </form>
  <?php if ($shares): ?>
  <div class="table-wrap"><table class="t tr-share-list">
    <thead><tr><th scope="col">Lien</th><th class="hide-sm" scope="col">Valable jusqu'au</th><th class="num hide-sm" scope="col">Vues</th><th scope="col"><span class="sr">Actions</span></th></tr></thead>
    <tbody>
    <?php foreach ($shares as $sh): $url = \Radar\Core\Config::appUrl() . '/partage/' . $sh['token']; $expired = $sh['expires_at'] && strtotime($sh['expires_at']) < time(); ?>
      <tr<?= $expired ? ' class="muted"' : '' ?>>
        <td><strong><?= e($sh['label'] ?: 'Lien du ' . dt($sh['created_at'], 'd/m')) ?></strong><br>
          <span class="tr-share-url"><input type="text" readonly value="<?= e($url) ?>" aria-label="Adresse du lien" data-select-all> <button type="button" class="small" data-copy="<?= e($url) ?>">Copier</button></span></td>
        <td class="hide-sm"><?= $sh['expires_at'] ? ($expired ? 'expiré' : e(dt($sh['expires_at'], 'd/m/Y H:i'))) : 'sans fin' ?></td>
        <td class="num hide-sm"><?= nf((int) $sh['views']) ?></td>
        <td class="tr-share-acts">
          <?php if ($discord && !$expired): ?>
          <form method="post" action="/compte/suivi/partage" class="row"><?= csrf_field() ?>
            <input type="hidden" name="action" value="discord"><input type="hidden" name="id" value="<?= (int) $sh['id'] ?>"><input type="hidden" name="univers" value="<?= (int) $uni ?>">
            <?php if (count($discord) > 1): ?><select name="canal" class="small" aria-label="Canal Discord"><?php foreach ($discord as $c): ?><option value="<?= (int) $c['id'] ?>"><?= e($c['label']) ?></option><?php endforeach; ?></select>
            <?php else: ?><input type="hidden" name="canal" value="<?= (int) $discord[0]['id'] ?>"><?php endif; ?>
            <button type="submit" class="small" title="Publie un résumé (7 jours) et le lien dans ton salon Discord">Publier sur Discord</button>
          </form>
          <?php endif; ?>
          <form method="post" action="/compte/suivi/partage"><?= csrf_field() ?>
            <input type="hidden" name="action" value="delete"><input type="hidden" name="id" value="<?= (int) $sh['id'] ?>"><input type="hidden" name="univers" value="<?= (int) $uni ?>">
            <button type="submit" class="small danger" data-confirm="Retirer ce lien ? Il ne fonctionnera plus." data-confirm-title="Retirer le lien" data-confirm-ok="Retirer">Retirer</button>
          </form>
        </td>
      </tr>
    <?php endforeach; ?>
    </tbody>
  </table></div>
  <?php endif; ?>
  <?php if (!$discord): ?><p class="muted small">Pour publier sur Discord : <a href="/discord/bot/ajouter?pour=compte">ajoute le bot Radar Galactique</a> à ton serveur.</p><?php endif; ?>
</section>
<?php endif; ?>

<?php if (!$share): ?>
<!-- Journal détaillé -->
<h2 class="tr-chapter reveal" id="journal"><span>08</span>Journal</h2>
<section class="card">
  <div class="card-head">
    <h2>Journal détaillé <span class="muted small"><?= nf($total) ?> rapport(s)</span></h2>
  </div>
  <form method="get" action="/compte/suivi#journal" class="tr-filter" role="search" aria-label="Filtrer le journal">
    <input type="hidden" name="jours" value="<?= e($days) ?>"><input type="hidden" name="univers" value="<?= (int) $uni ?>">
    <div class="tabs" role="group" aria-label="Type de rapport">
      <a href="<?= e($qs(['type' => null, 'resultat' => null, 'page' => null])) ?>#journal" class="<?= $kind === '' ? 'on' : '' ?>">Tout</a>
      <?php foreach (T::KINDS as $k => $l): ?><a href="<?= e($qs(['type' => $k, 'resultat' => null, 'page' => null])) ?>#journal" class="<?= $kind === $k ? 'on' : '' ?>"><?= e($l) ?> <span class="tr-count"><?= nf((int) $by[$k]['n']) ?></span></a><?php endforeach; ?>
    </div>
    <?php if ($kind): ?><input type="hidden" name="type" value="<?= e($kind) ?>"><?php endif; ?>
    <div class="tr-filter-row">
      <?php if ($kind !== 'debris'): ?>
      <label><span class="sr">Résultat</span><select name="resultat" class="small" data-autosubmit>
        <option value="">Tous les résultats</option>
        <?php foreach (T::RESULTS as $k => $l): if ($k === 'harvest' || ($kind === 'combat' && !in_array($k, ['win', 'loss', 'draw'], true)) || ($kind === 'expedition' && in_array($k, ['win', 'loss', 'draw'], true))) continue; ?>
          <option value="<?= $k ?>"<?= $res === $k ? ' selected' : '' ?>><?= e($l) ?></option><?php endforeach; ?>
      </select></label>
      <?php endif; ?>
      <label class="tr-q"><span class="sr">Coordonnées ou adversaire</span><input type="search" name="q" value="<?= e($q) ?>" placeholder="Coordonnées ou adversaire" class="small"></label>
      <label><span class="sr">Trier par</span><select name="tri" class="small" data-autosubmit>
        <?php foreach (['date' => 'Plus récents', 'gain' => 'Gains', 'pertes' => 'Pertes'] as $k => $l): ?><option value="<?= $k ?>"<?= $sort === $k ? ' selected' : '' ?>><?= e($l) ?></option><?php endforeach; ?>
      </select></label>
      <input type="hidden" name="ordre" value="<?= e($dir) ?>">
      <button type="submit" class="small">Filtrer</button>
      <?php if ($res || $q !== '' || $sort !== 'date'): ?><a class="small" href="<?= e($qs(['resultat' => null, 'q' => null, 'tri' => null, 'ordre' => null, 'page' => null])) ?>#journal">Effacer les filtres</a><?php endif; ?>
    </div>
  </form>

  <?php if (!$rows): ?>
    <p class="muted tr-none">Aucun rapport pour ces filtres.</p>
  <?php else: ?>
  <div class="table-wrap">
  <table class="t tr-journal">
    <thead><tr>
      <?php
      $th = function (string $key, string $label, string $cls = '') use ($sort, $dir, $qs) {
          $on = $sort === $key;
          $next = $on && $dir === 'desc' ? 'asc' : 'desc';
          return '<th scope="col" class="' . $cls . '"' . ($on ? ' aria-sort="' . ($dir === 'asc' ? 'ascending' : 'descending') . '"' : '') . '><a href="' . e($qs(['tri' => $key, 'ordre' => $next, 'page' => null])) . '#journal">'
              . e($label) . ($on ? ($dir === 'asc' ? ' ↑' : ' ↓') : '') . '</a></th>';
      };
      echo $th('date', 'Date');
      ?>
      <th scope="col">Type</th><th scope="col">Résultat</th><th scope="col">Lieu</th><th scope="col" class="hide-sm">Adversaire / détail</th>
      <?= $th('gain', 'Gains (MSU)', 'num') ?><?= $th('pertes', 'Pertes (MSU)', 'num') ?><th scope="col"><span class="sr">Détail</span></th>
    </tr></thead>
    <tbody>
    <?php foreach ($rows as $r): $d = $r['data']; $rk = $r['kind'] === 'debris' ? 'harvest' : ($d['result'] ?? ''); $msu = (float) $r['msu']; ?>
      <tr class="tr-row" data-report="<?= (int) $r['id'] ?>">
        <td class="small nowrap"><?= e(dt($r['happened_at'], 'd/m H:i')) ?></td>
        <td><?= $kindChip($r['kind']) ?></td>
        <td><span class="chip <?= $resClass($r['kind'], $d['result'] ?? null) ?>"><?= e(T::RESULTS[$rk] ?? ($rk ?: '—')) ?></span><?= ($d['side'] ?? '') === 'defender' ? ' <span class="muted small" title="Tu défendais">déf.</span>' : '' ?></td>
        <td class="small"><?= !empty($d['coords']) && $uni && preg_match('/^(\d+):(\d+):(\d+)$/', (string) $d['coords'], $m) ? coords_link($uni, (int) $m[1], (int) $m[2], (int) $m[3]) : e($d['coords'] ?? '') ?></td>
        <td class="small muted hide-sm"><?php
            if ($r['kind'] === 'combat') {
                echo e($d['note'] ?? '');
            } elseif ($r['kind'] === 'debris') {
                echo !empty($d['ships']) ? nf((int) $d['ships']) . ' recycleurs' : '';
            } else {
                echo e(implode(' · ', array_filter([!empty($d['darkmatter']) ? 'AM ' . short((int) $d['darkmatter']) : '', !empty($d['ships']) ? nf((int) $d['ships']) . ' vaisseaux' : ''])));
            } ?></td>
        <td class="num <?= $msu > 0 || !empty($d['darkmatter']) ? 'good' : ($msu < 0 ? 'bad' : 'muted') ?>"><?= $msu != 0.0 ? e($sign($msu)) : (!empty($d['darkmatter']) ? 'AM +' . e(short((int) $d['darkmatter'])) : '—') ?></td>
        <td class="num <?= (float) $r['lost'] > 0 ? 'bad' : 'muted' ?>"><?= (float) $r['lost'] > 0 ? e(short((float) $r['lost'])) : '—' ?></td>
        <td class="num"><button type="button" class="small tr-open" data-report="<?= (int) $r['id'] ?>" aria-label="Détail du rapport du <?= e(dt($r['happened_at'], 'd/m H:i')) ?>">Détail</button></td>
      </tr>
    <?php endforeach; ?>
    </tbody>
  </table>
  </div>
  <?php if ($pages > 1): ?>
  <nav class="pager tr-pager" aria-label="Pages du journal">
    <?php if ($page > 1): ?><a class="btn small" href="<?= e($qs(['page' => 1])) ?>#journal" aria-label="Première page">«</a><a class="btn small" href="<?= e($qs(['page' => $page - 1])) ?>#journal">← Précédente</a><?php endif; ?>
    <span class="muted small">Page <?= $page ?> sur <?= $pages ?> · <?= nf(($page - 1) * T::PER_PAGE + 1) ?>–<?= nf(min($total, $page * T::PER_PAGE)) ?></span>
    <?php if ($page < $pages): ?><a class="btn small" href="<?= e($qs(['page' => $page + 1])) ?>#journal">Suivante →</a><a class="btn small" href="<?= e($qs(['page' => $pages])) ?>#journal" aria-label="Dernière page">»</a><?php endif; ?>
  </nav>
  <?php endif; ?>
  <?php endif; ?>
</section>
<?php endif; ?>

<?php if (!$share): ?>
<h2 class="tr-chapter reveal"><span>·</span>Sauvegarde</h2>
<?= \Radar\Core\View::partial('account/_backup', ['uni' => (int) $uni]) ?>
<?php endif; ?>

<!-- Fenêtre modale du détail d'un rapport (remplie par tracking.js) -->
<div class="rg-modal-back tr-modal-back" data-modal hidden>
  <div class="rg-modal tr-modal" role="dialog" aria-modal="true" aria-labelledby="trm-title" tabindex="-1">
    <div class="tr-modal-h">
      <h2 id="trm-title">Détail du rapport</h2>
      <button type="button" class="tr-close" data-close aria-label="Fermer">×</button>
    </div>
    <div class="tr-modal-b" data-modal-body aria-live="polite"></div>
  </div>
</div>

<script type="application/json" id="tr-data"><?= json_encode($chart, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) ?></script>
<?php endif; ?>
<link rel="stylesheet" href="<?= asset('css/tracking.css') ?>">
<script src="<?= asset('js/tracking.js') ?>" defer></script>
