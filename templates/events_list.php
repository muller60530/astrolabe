<?php use Radar\Collector\EventWriter; use Radar\Core\View; $b = '/u/' . (int) $u['id']; ?>
<div class="crumbs"><a href="<?= $b ?>"><?= e($u['name']) ?></a> › <a href="<?= $b ?>/actualites">Actualités</a> › <span><?= e(EventWriter::LABELS[$type] ?? $type) ?></span></div>
<div class="head"><h1><?= e(EventWriter::LABELS[$type] ?? 'Actualités de l\'univers') ?></h1></div>
<div class="cols">
  <div class="main"><section class="card"><?= View::partial('partials/events', ['events' => $events, 'uid' => (int) $u['id'], 'showWho' => true]) ?></section></div>
  <aside class="side"><section class="card"><h2>Types d'événements</h2>
    <nav class="stack small" aria-label="Types d'événements">
      <a href="<?= $b ?>/actualites">‹ Retour aux actualités</a>
      <?php foreach (EventWriter::LABELS as $k => $l): ?><a href="<?= $b ?>/actualites?type=<?= $k ?>" class="<?= $type === $k ? 'warn' : '' ?>"<?= $type === $k ? ' aria-current="page"' : '' ?>><?= e($l) ?></a><?php endforeach; ?>
    </nav></section></aside>
</div>
