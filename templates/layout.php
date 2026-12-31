<?php
use Radar\Core\Session;
$user = Session::user();
$flashes = Session::takeFlashes();
$universe = $universe ?? null;
?><!doctype html>
<html lang="<?= e($lang ?? 'fr') ?>"<?= Session::embedded() ? ' class="rg-embed"' : '' ?>>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
  <?php if (!empty($noindex)): ?><meta name="robots" content="noindex, nofollow"><?php endif; ?>
<title><?= e(($title ?? '') !== '' ? \Radar\Core\I18n::t($title) . ' · ' . $appName : $appName) ?></title>
<meta name="description" content="<?= e(\Radar\Core\I18n::t('Statistiques, historique et outils pour les joueurs d\'OGame. Site de fans non officiel.')) ?>">
<?php foreach (($meta ?? []) as $mk => $mv): if ($mv === null || $mv === '') continue; ?>
<meta <?= str_starts_with($mk, 'twitter:') ? 'name' : 'property' ?>="<?= e($mk) ?>" content="<?= e((string) $mv) ?>">
<?php endforeach; ?>
<meta name="theme-color" content="#0D1326">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Radar">
<link rel="icon" href="<?= asset('img/icon.svg') ?>" type="image/svg+xml">
<link rel="icon" href="/assets/img/icon-192.png" sizes="192x192" type="image/png">
<link rel="apple-touch-icon" href="/assets/img/apple-touch-icon.png">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="stylesheet" href="<?= asset('css/app.css') ?>">
<?php $dictFile = RADAR_ROOT . '/lang/' . ($lang ?? 'fr') . '.json'; ?>
<script src="/i18n.js?lang=<?= e($lang ?? 'fr') ?>&amp;v=<?= is_file($dictFile) ? substr(md5((string) filemtime($dictFile)), 0, 8) : '0' ?>" defer></script>
<script src="<?= asset('js/i18n.js') ?>" defer></script>
<script src="<?= asset('js/smooth.js') ?>" defer></script>
<script src="<?= asset('js/app.js') ?>" defer></script>
<script src="<?= asset('js/tabs.js') ?>" defer></script>
<script src="<?= asset('js/async.js') ?>" defer></script>
</head>
<body>
<a class="skip" href="#contenu">Aller au contenu</a>
<header class="top">
  <div class="wrap top-row">
    <a class="brand" href="/">
      <svg width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="14" cy="14" r="11"/><circle cx="14" cy="14" r="5"/><path d="M14 3v22M3 14h22M6.5 6.5l15 15"/></svg>
      <span><?= e($appName) ?></span>
    </a>
    <?php if ($universe): ?>
      <?php if (\Radar\Service\Menus::on('univers') || ($user && !empty($user['is_admin']))): ?>
      <a class="uni-chip" href="/univers" title="Changer d'univers"><?= e(strtoupper($universe['community'])) ?> · <?= e($universe['name']) ?></a>
      <?php else: ?>
      <a class="uni-chip" href="<?= e(ub($universe)) ?>"><?= e(strtoupper($universe['community'])) ?> · <?= e($universe['name']) ?></a>
      <?php endif; ?>
      <form class="search" action="<?= e(ub($universe, '/recherche')) ?>" method="get" role="search">
        <label class="sr" for="q">Rechercher</label>
        <input id="q" type="search" name="q" placeholder="Joueur, alliance, coordonnées…" value="<?= e($q ?? '') ?>" autocomplete="off" data-suggest="/api/v1/u/<?= (int) $universe['id'] ?>/search">
        <div class="suggest" hidden></div>
      </form>
    <?php else: ?>
      <span class="grow"></span>
    <?php endif; ?>
    <?php if ($universe): ?><button type="button" class="icon-btn" data-toggle="search-open" aria-label="Rechercher" aria-expanded="false"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg></button><?php endif; ?>
    <button type="button" class="icon-btn" data-toggle="menu-open" aria-label="Menu" aria-expanded="false"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>
    <nav aria-label="Navigation principale" class="nav">
      <?php
        // Menus activables par l'administration : masqué = absent pour tous ; un administrateur le voit, marqué « masqué ».
        $isAdm = $user && !empty($user['is_admin']);
        $mn = function (string $k, string $href, string $label, string $extra = '') use ($isAdm): string {
            $on = \Radar\Service\Menus::on($k);
            if (!$on && !$isAdm) {
                return '';
            }
            return '<a href="' . e($href) . '"' . $extra . ($on ? '' : ' class="menu-off" title="Masqué pour les visiteurs (Admin › Menus du site)"') . '>' . e($label) . '</a>';
        };
      ?>
      <?php if ($universe): $b = ub($universe); ?>
        <?= $mn('classement', $b . '/classement', 'Classements') ?>
        <?= $mn('galaxie', $b . '/galaxie', 'Galaxie') ?>
        <?= $mn('territoires', $b . '/territoires', 'Territoires') ?>
        <?= $mn('radar', $b . '/radar', 'Radar') ?>
        <?= $mn('actualites', $b . '#mouvements', 'Actualités') ?>
        <?= $mn('comparer', $b . '/comparer', 'Comparer') ?>
      <?php endif; ?>
      <?= $mn('univers', '/univers', 'Univers') ?>
      <?= $mn('outils', '/outils' . ($universe ? '?u=' . (int) $universe['id'] : ''), 'Outils') ?>
      <?= $mn('toolkit', '/toolkit', 'Extension') ?>
      <?php if (\Radar\Service\Menus::on('installer')): ?><a href="#" class="install-btn" data-install hidden>Installer l'appli</a><?php endif; ?>
      <?php if ($user): ?>
        <?= $mn('espaces', '/espaces', 'Espaces') ?>
        <?php if (\Radar\Controller\BetaController::allowed($user)): ?><a href="/beta">Bêta</a><?php endif; ?>
        <?php if ($user['is_admin']): ?><a href="/admin">Admin</a><?php endif; ?>
        <a href="/compte" class="btn small">Mon compte</a>
      <?php else: ?>
        <a href="/connexion" class="btn small primary">Se connecter</a>
      <?php endif; ?>
    </nav>
  </div>
</header>
<main id="contenu" class="wrap">
  <?php foreach ($flashes as $f): ?>
    <div class="flash <?= e($f['type']) ?>" role="status"><?= e($f['message']) ?></div>
  <?php endforeach; ?>
  <?php
    // Mise à jour de la version complète annoncée par l'administrateur : bandeau pour les comptes qui y ont accès, jusqu'au clic « Vu »
    $fnU = Session::user();
    $fn = $fnU && \Radar\Controller\ExtensionController::fullAllowed($fnU) ? \Radar\Controller\ExtensionController::fullNotice() : null;
    if ($fn && (($_COOKIE['rg_fn'] ?? '') !== (string) $fn['version'])):
  ?>
    <div class="flash info full-notice" role="status" data-v="<?= e((string) $fn['version']) ?>">
      <strong>Version complète <?= e((string) $fn['version']) ?> disponible.</strong> <?= e((string) ($fn['message'] ?? '')) ?>
      <a href="/extension#complete">Télécharger et installer →</a>
      <button type="button" class="btn small" onclick="document.cookie='rg_fn='+encodeURIComponent(this.parentNode.dataset.v)+';path=/;max-age=31536000;SameSite=Lax';this.parentNode.remove()">Vu</button>
    </div>
  <?php endif; ?>
  <?= $content ?>
</main>
<?php
$path = (string) parse_url((string) ($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH);
$ico = [
    'home' => '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/>',
    'rank' => '<path d="M5 20V10M12 20V4M19 20v-7"/>',
    'galaxy' => '<circle cx="12" cy="12" r="3"/><ellipse cx="12" cy="12" rx="10" ry="4.5"/>',
    'radar' => '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 12 19 5"/>',
    'compare' => '<path d="M4 18l5-6 4 3 7-9"/>',
    'list' => '<path d="M4 6h16M4 12h16M4 18h10"/>',
    'tools' => '<path d="M14 6a4 4 0 0 0 5 5l-9 9-4-4 9-9z"/>',
    'user' => '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 5-6 8-6s6.5 2 8 6"/>',
];
$M = fn (string $k) => \Radar\Service\Menus::on($k);
$items = $universe ? array_values(array_filter([
    [ub($universe), 'Accueil', 'home'], $M('classement') ? [ub($universe, '/classement'), 'Classement', 'rank'] : null, $M('galaxie') ? [ub($universe, '/galaxie'), 'Galaxie', 'galaxy'] : null,
    $M('radar') ? [ub($universe, '/radar'), 'Radar', 'radar'] : null, $M('comparer') ? [ub($universe, '/comparer'), 'Comparer', 'compare'] : null,
    [$user ? '/compte' : '/connexion', $user ? 'Compte' : 'Connexion', 'user'],
])) : array_values(array_filter([$M('univers') ? ['/univers', 'Univers', 'list'] : null, $M('outils') ? ['/outils', 'Outils', 'tools'] : null, [$user ? '/compte' : '/connexion', $user ? 'Compte' : 'Connexion', 'user']]));
?>
<nav class="bottom-bar" aria-label="Navigation rapide" style="grid-template-columns: repeat(<?= count($items) ?>, 1fr)">
  <?php foreach ($items as $i => [$href, $label, $k]):
      $on = $i === 0 ? $path === $href : str_starts_with($path, $href); ?>
    <a href="<?= e($href) ?>" class="<?= $on ? 'on' : '' ?>"<?= $on ? ' aria-current="page"' : '' ?>><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><?= $ico[$k] ?></svg><?= e($label) ?></a>
  <?php endforeach; ?>
</nav>
<footer class="foot">
  <div class="wrap foot-row">
    <span><?= e($appName) ?> est un site de fans non officiel, sans lien avec Gameforge. OGame est une marque de Gameforge 4D GmbH.</span>
    <nav aria-label="Liens de pied de page">
      <a href="/serveurs">Serveurs</a> · <a href="/rapports">Rapports publics</a> · <a href="/statut">Statut</a> · <a href="/mentions">Mentions et données</a>
    </nav>
    <nav aria-label="Langue" class="langs">
      <?php foreach (\Radar\Core\I18n::LANGS as $code => $label): ?>
        <a href="?lang=<?= $code ?>" hreflang="<?= $code ?>" lang="<?= $code ?>" translate="no" class="<?= ($lang ?? 'fr') === $code ? 'on' : '' ?>"><?= e($label) ?></a>
      <?php endforeach; ?>
    </nav>
  </div>
</footer>
</body>
</html>
