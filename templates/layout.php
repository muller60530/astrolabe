<?php
use Radar\Core\Session;
$user = Session::user();
$flashes = Session::takeFlashes();
$universe = $universe ?? null;
?><!doctype html>
<html lang="<?= e($lang ?? 'fr') ?>">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title><?= e(($title ?? '') !== '' ? \Radar\Core\I18n::t($title) . ' · ' . $appName : $appName) ?></title>
<meta name="description" content="<?= e(\Radar\Core\I18n::t('Statistiques, historique et outils pour les joueurs d\'OGame. Site de fans non officiel.')) ?>">
<meta name="theme-color" content="#0B1020">
<link rel="icon" href="<?= asset('img/icon.svg') ?>" type="image/svg+xml">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="stylesheet" href="<?= asset('css/app.css') ?>">
<?php $dictFile = RADAR_ROOT . '/lang/' . ($lang ?? 'fr') . '.json'; ?>
<script src="/i18n.js?lang=<?= e($lang ?? 'fr') ?>&amp;v=<?= is_file($dictFile) ? substr(md5((string) filemtime($dictFile)), 0, 8) : '0' ?>" defer></script>
<script src="<?= asset('js/i18n.js') ?>" defer></script>
<script src="<?= asset('js/smooth.js') ?>" defer></script>
<script src="<?= asset('js/app.js') ?>" defer></script>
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
      <a class="uni-chip" href="/univers" title="Changer d'univers"><?= e(strtoupper($universe['community'])) ?> · <?= e($universe['name']) ?></a>
      <form class="search" action="<?= e(ub($universe, '/recherche')) ?>" method="get" role="search">
        <label class="sr" for="q">Rechercher</label>
        <input id="q" type="search" name="q" placeholder="Joueur, alliance, coordonnées…" value="<?= e($q ?? '') ?>" autocomplete="off" data-suggest="/api/v1/u/<?= (int) $universe['id'] ?>/search">
        <div class="suggest" hidden></div>
      </form>
    <?php else: ?>
      <span class="grow"></span>
    <?php endif; ?>
    <nav aria-label="Navigation principale" class="nav">
      <?php if ($universe): $b = ub($universe); ?>
        <a href="<?= $b ?>/classement">Classements</a>
        <a href="<?= $b ?>/galaxie">Galaxie</a>
        <a href="<?= $b ?>/territoires">Territoires</a>
        <a href="<?= $b ?>/radar">Radar</a>
        <a href="<?= $b ?>#mouvements">Actualités</a>
        <a href="<?= $b ?>/comparer">Comparer</a>
      <?php endif; ?>
        <a href="/univers">Univers</a>
      <a href="/outils<?= $universe ? '?u=' . (int) $universe['id'] : '' ?>">Outils</a>
      <?php if ($user): ?>
        <a href="/espaces">Espaces</a>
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
  <?= $content ?>
</main>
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
