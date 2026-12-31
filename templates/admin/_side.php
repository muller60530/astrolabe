<?php
/**
 * Navigation latérale de l'administration, commune à toutes ses pages.
 * @var string $active  clé de l'entrée en cours ('tableau', 'beta', 'audience'…)
 */
$pending = (int) \Radar\Core\Db::value("SELECT count(*) FROM waitlist WHERE beta = 'pending' AND confirmed_at IS NOT NULL");
$bugs = (int) (\Radar\Core\Db::value("SELECT count(*) FROM bug_report WHERE status IN ('nouveau', 'confirme')") ?? 0);
$errs = (int) \Radar\Core\Db::value('SELECT count(DISTINCT universe_id) FROM fetch_state WHERE last_error IS NOT NULL');
$nAcc = (int) \Radar\Core\Db::value('SELECT count(*) FROM app_user');
$hasAudience = method_exists(\Radar\Controller\AdminController::class, 'audience');
$I = [
    'tableau' => '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
    'audience' => '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    'comptes' => '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>',
    'beta' => '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    'bugs' => '<path d="M8 6a4 4 0 0 1 8 0M6 10h12v4a6 6 0 0 1-12 0zM2 13h4M18 13h4M4 7l3 3M20 7l-3 3M12 10v10"/>',
    'export' => '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
    'univers' => '<circle cx="12" cy="12" r="6"/><path d="M3 15c3 2 15-4 18-8"/>',
    'pays' => '<path d="M4 21V4M4 4h13l-2 4 2 4H4"/>',
    'positions' => '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
    'stockage' => '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
    'menus' => '<path d="M4 6h16M4 12h16M4 18h10"/>',
    'extension' => '<path d="M9 3h6v4h-6zM5 7h14v4a7 7 0 0 1-14 0zM12 18v3"/>',
    'bots' => '<rect x="4" y="7" width="16" height="12" rx="3"/><path d="M12 3v4M9 12h.01M15 12h.01M9 16h6"/>',
    'full' => '<path d="M12 2l3 6 6 .9-4.5 4.3 1 6.3L12 16.6 6.5 19.5l1-6.3L3 8.9 9 8z"/>',
    'discord' => '<path d="M8 8.5c2.6-1 5.4-1 8 0M7 16c3 1.3 7 1.3 10 0M6.5 7.5C5 10 4.5 13 5 16l2.5 2 1-2M17.5 7.5C19 10 19.5 13 19 16l-2.5 2-1-2"/><circle cx="9.5" cy="12.5" r="1"/><circle cx="14.5" cy="12.5" r="1"/>',
];
$groups = [
    'Pilotage' => [['tableau', 'Tableau de bord', '/admin#tableau', null], $hasAudience ? ['audience', 'Audience du site', '/admin/audience', null] : null],
    'Joueurs' => [['comptes', 'Comptes', '/admin/comptes', $nAcc], ['beta', 'Bêta-testeurs', '/admin#beta', $pending], ['bugs', 'Bugs et idées', '/beta', $bugs], ['export', 'Export avant-première', '/admin/toolkit.csv', null]],
    'Collecte' => [['univers', 'Univers', '/admin#univers', $errs ?: null], ['pays', 'Pays suivis', '/admin#pays', null], ['stockage', 'Stockage', '/admin#stockage', null], ['positions', 'Positions libres', '/admin/positions-libres', null]],
    'Site' => [['menus', 'Menus du site', '/admin#menus', null], ['discord', 'Bot Discord', '/admin#discord', \Radar\Service\Discord::botEnabled() ? null : '!'], ['bots', 'Bots branchés', '/admin/bots', null], ['extension', 'Extension', '/extension', null], ['full', 'Version complète', '/admin/version-complete', null]],
];
?>
<aside class="admin-side" data-tabs-menu="admin-panels" aria-label="Administration">
  <a class="admin-brand" href="/admin#tableau"><span>Administration</span></a>
  <?php foreach ($groups as $g => $items): ?>
  <div class="admin-group"><span class="admin-gl"><?= e($g) ?></span>
    <?php foreach (array_filter($items) as [$k, $l, $href, $n]): ?>
      <a href="<?= e($href) ?>" class="<?= $k === $active ? 'on' : '' ?>"<?= $k === $active ? ' aria-current="page"' : '' ?>>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><?= $I[$k] ?></svg>
        <span><?= e($l) ?></span><?php if ($n): ?><b class="tab-count<?= $k === 'univers' || $n === '!' ? ' bad' : '' ?>"><?= is_int($n) ? nf($n) : e($n) ?></b><?php endif; ?>
      </a>
    <?php endforeach; ?>
  </div>
  <?php endforeach; ?>
</aside>
