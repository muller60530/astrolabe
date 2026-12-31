<?php $d = $r['data']; $o = $d['opts'] ?? []; ?>
<div class="crumbs"><a href="/rapports">Rapports</a> › <?= e($r['public_id']) ?></div>
<div class="head"><div><h1 translate="no"><?= e($r['title'] ?: 'Rapport de combat') ?></h1>
  <div class="meta"><span>Rapport de combat</span><?php if ($r['universe_name']): ?><span><?= e($r['universe_name']) ?></span><?php endif; ?><span>Partagé <?= e(ago($r['created_at'])) ?></span><span><?= nf((int) $r['views']) ?> vues</span><?php if ($r['api_key']): ?><span class="good">Lu avec la clé API du jeu</span><?php endif; ?></div></div></div>

<div class="cr-view cv3" data-combat-view>
  <div class="cr-stage" data-cr-stage></div>
  <div class="cr-tools card stack cv3-side-lite">
    <div class="cv-skins" role="radiogroup" aria-label="Design" data-cr-skins></div>
    <div class="row">
      <button type="button" class="primary" data-cr="link">Copier le lien</button>
      <button type="button" data-cr="discord">Copier pour Discord</button>
      <button type="button" data-cr="bbcode">Copier pour un forum</button>
      <button type="button" data-cr="png">Télécharger l'image</button>
      <button type="button" data-cr="edit">Modifier une copie</button>
      <?php if (\Radar\Service\Menus::toolOn('simulateur')): ?><a class="btn" data-cr="sim" href="/outils/simulateur">Rejouer dans le simulateur</a><?php endif; ?>
    </div>
  </div>
</div>
<script type="application/json" id="combat-data"><?= json_encode(['battle' => $d['battle'], 'harvests' => $d['harvests'] ?? [], 'opts' => $o + ['skin' => $r['skin'] ?: 'nuit']], JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) ?></script>
<script src="<?= asset('js/calc.js') ?>" defer></script>
<script src="<?= asset('js/report.js') ?>" defer></script>
<script src="<?= asset('js/report-view.js') ?>" defer></script>
