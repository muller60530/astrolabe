<?php
$kinds = ['spy' => 'Rapport d\'espionnage', 'combat' => 'Rapport de combat', 'expedition' => 'Expédition', 'recycle' => 'Recyclage', 'simulation' => 'Simulation'];
$d = $r['data'];
$scalar = fn($v) => is_scalar($v) || $v === null;
?>
<div class="crumbs"><a href="/rapports">Rapports</a> › <?= e($r['public_id']) ?></div>
<div class="head"><div><h1><?= e($r['title'] ?: $kinds[$r['kind']] ?? 'Rapport') ?></h1>
  <div class="meta"><span><?= e($kinds[$r['kind']] ?? $r['kind']) ?></span><?php if ($r['universe_name']): ?><span><?= e($r['universe_name']) ?></span><?php endif; ?><span>Partagé <?= e(ago($r['created_at'])) ?></span></div></div></div>
<section class="card">
  <?php if (isset($d['text']) && is_string($d['text'])): ?>
    <pre class="out"><?= e($d['text']) ?></pre>
  <?php endif; ?>
  <table class="t"><tbody>
  <?php foreach ($d as $k => $v): if ($k === 'text') continue; ?>
    <tr><th scope="row"><?= e((string) $k) ?></th><td><?php if ($scalar($v)): ?><?= is_numeric($v) ? nf($v) : e((string) $v) ?><?php else: ?>
      <table class="t"><tbody><?php foreach ((array) $v as $k2 => $v2): ?><tr><td><?= e((string) $k2) ?></td><td class="num"><?= $scalar($v2) ? (is_numeric($v2) ? nf($v2) : e((string) $v2)) : e(json_encode($v2, JSON_UNESCAPED_UNICODE)) ?></td></tr><?php endforeach; ?></tbody></table>
    <?php endif; ?></td></tr>
  <?php endforeach; ?>
  </tbody></table>
</section>
