<?php
/** @var list<array> $subs @var array<int,string> $names @var array $chans @var string $action @var array $admin */
$s = $subs[0];
?>
<div class="admin-layout">
<?= \Radar\Core\View::partial('admin/_side', ['active' => 'bots']) ?>
<div class="admin-main">
  <div class="head"><div><h1>Réglages du bot · <?= e($s['guild_name'] ?? $s['guild']) ?></h1>
    <div class="meta"><span><a href="/admin/bots">← Bots branchés</a> · résumé de <?= e($names[(int) $s['universe_id']] ?? 'univers') ?> · tu modifies les réglages à la place du propriétaire</span></div></div></div>
  <?= \Radar\Core\View::partial('account/discord_pubs', ['subs' => $subs, 'names' => $names, 'chans' => $chans, 'action' => $action, 'admin' => $admin]) ?>
</div>
</div>
