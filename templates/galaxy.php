<?php $b = ub($u); ?>
<div class="crumbs"><a href="<?= $b ?>"><?= e($u['name']) ?></a> › Galaxie</div>
<div class="head">
  <div><h1>Galaxie <?= (int) $g ?></h1><p class="muted">Plusieurs systèmes côte à côte, comme dans le jeu. La barre montre toute la galaxie : clique sur une zone pour t'y rendre. Flèches du clavier pour avancer.</p></div>
  <nav class="tabs" aria-label="Galaxie">
    <?php for ($i = 1; $i <= (int) $u['galaxies']; $i++): ?><a href="<?= $b ?>/galaxie/<?= $i ?>/<?= (int) $s ?>" data-gal="<?= $i ?>" class="<?= $i === $g ? 'on' : '' ?>"><?= $i ?></a><?php endfor; ?>
  </nav>
</div>

<section class="card stack" id="gx" data-src="/api/v1/u/<?= (int) $u['id'] ?>/galaxy/<?= (int) $g ?>" data-base="<?= $b ?>" data-g="<?= (int) $g ?>" data-systems="<?= (int) $u['systems'] ?>" data-s="<?= (int) $s ?>">
  <div>
    <div class="gx-overview" role="group" aria-label="Vue d'ensemble de la galaxie par tranches de 10 systèmes"></div>
    <div class="gx-axis muted small"><span>1</span><span><?= (int) round($u['systems'] / 2) ?></span><span><?= (int) $u['systems'] ?></span></div>
  </div>

  <div class="row between">
    <div class="row">
      <button type="button" data-step="-page" aria-label="Page précédente">◀◀</button>
      <button type="button" data-step="-1" aria-label="Système précédent">◀</button>
      <label class="sr" for="gx-sys">Système</label>
      <input id="gx-sys" type="number" min="1" max="<?= (int) $u['systems'] ?>" value="1" style="width:96px">
      <button type="button" data-step="1" aria-label="Système suivant">▶</button>
      <button type="button" data-step="page" aria-label="Page suivante">▶▶</button>
      <span class="muted small" data-range></span>
    </div>
    <div class="row">
      <label class="layers"><input type="checkbox" data-only-inactive> Inactifs seulement</label>
      <label class="sr" for="gx-hl">Alliance ou joueur à mettre en évidence</label>
      <input id="gx-hl" type="text" data-highlight placeholder="Tag ou pseudo à repérer" maxlength="20" style="width:210px">
    </div>
  </div>

  <div class="gx-legend small muted">
    <span><i class="gx-dot active"></i> Actif</span><span><i class="gx-dot inactive"></i> Inactif</span><span><i class="gx-dot longinactive"></i> Inactif +28 j</span>
    <span><i class="gx-dot vacation"></i> Vacances</span><span><i class="gx-dot banned"></i> Banni</span><span>☾ lune</span><span class="gx-new-l">nouvelle (7 j)</span>
    <span><b class="gx-st inactive">i</b> <b class="gx-st longinactive">I</b> <b class="gx-st vacation">v</b> <b class="gx-st banned">b</b> statut du jeu</span><span><span class="gx-rank">#123</span> rang général</span>
  </div>

  <div class="table-wrap"><div class="gx-grid" aria-live="polite"><p class="muted">Chargement…</p></div></div>
  <p class="muted small" data-galaxy-summary></p>
</section>
<script src="<?= asset('js/galaxy.js') ?>" defer></script>
