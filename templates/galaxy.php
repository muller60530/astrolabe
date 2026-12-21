<?php $b = '/u/' . (int) $u['id']; ?>
<div class="crumbs"><a href="<?= $b ?>"><?= e($u['name']) ?></a> › Galaxie</div>
<div class="head">
  <div><h1>Galaxie <?= (int) $g ?></h1><p class="muted">Chaque colonne est un système, chaque ligne une position (1 à 15). Survole une case pour voir la planète, clique pour ouvrir la fiche du joueur.</p></div>
  <nav class="tabs" aria-label="Galaxie">
    <?php for ($i = 1; $i <= (int) $u['galaxies']; $i++): ?><a href="<?= $b ?>/galaxie?g=<?= $i ?>" class="<?= $i === $g ? 'on' : '' ?>"><?= $i ?></a><?php endfor; ?>
  </nav>
</div>
<section class="card stack">
  <div class="row between">
    <fieldset class="layers" style="border:0;padding:0;margin:0">
      <legend class="sr">Calques</legend>
      <label><input type="checkbox" data-layer="active" checked> <span class="swatch" style="background:#5CC8FF"></span> Actifs</label>
      <label><input type="checkbox" data-layer="inactive" checked> <span class="swatch" style="background:#F5B544"></span> Inactifs</label>
      <label><input type="checkbox" data-layer="vacation" checked> <span class="swatch" style="background:#8A93A8"></span> Vacances</label>
      <label><input type="checkbox" data-layer="moon"> <span class="swatch" style="background:#FFFFFF"></span> Lunes</label>
      <label><input type="checkbox" data-layer="recent"> <span class="swatch" style="background:#7EE6A6"></span> Nouvelles (7 j)</label>
    </fieldset>
    <label class="field" style="min-width:200px">Mettre une alliance en évidence
      <input type="text" data-highlight placeholder="Tag, ex. NOVA" maxlength="12"></label>
  </div>
  <div class="galaxy-wrap">
    <canvas id="galaxy" width="1200" height="330" data-src="/api/v1<?= $b ?>/galaxy/<?= (int) $g ?>" data-base="<?= $b ?>" aria-label="Carte de la galaxie <?= (int) $g ?>" role="img"></canvas>
    <div class="galaxy-tip" hidden></div>
  </div>
  <p class="muted small" data-galaxy-summary></p>
</section>
<script src="<?= asset('js/galaxy.js') ?>" defer></script>
