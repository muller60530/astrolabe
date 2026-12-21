<?php
use Radar\Collector\EventWriter;
use Radar\Service\Notifier;
/** @var array $events */
$uid = $uid ?? null;
$dots = ['fleet_loss' => 'bad', 'banned' => 'bad', 'moon_destroyed' => 'bad', 'planet_destroyed' => 'bad', 'player_deleted' => 'bad', 'alliance_dissolved' => 'bad',
    'rank_milestone' => 'good', 'became_active' => 'good', 'vacation_off' => 'good', 'player_new' => 'good',
    'planet_relocated' => 'amber', 'became_inactive' => 'amber', 'vacation_on' => 'amber', 'name_change' => 'amber'];
?>
<?php if (!$events): ?>
  <p class="muted">Aucun événement pour l'instant.</p>
<?php else: ?>
<ol class="feed">
  <?php foreach ($events as $ev):
      $d = json_decode((string) $ev['data'], true) ?: [];
      $detail = Notifier::detail($ev['type'], $d);
      $u = $uid ?? $ev['universe_id']; ?>
  <li>
    <span class="dot <?= e($dots[$ev['type']] ?? '') ?>" aria-hidden="true"></span>
    <div>
      <div>
        <?php if (!empty($showWho)): ?>
          <?php if ($ev['player_name']): ?><a href="<?= e(ub((int) $u, '/joueur/' . (int) $ev['player_id'])) ?>" translate="no"><?= e($ev['player_name']) ?></a> <span aria-hidden="true">·</span> <?php elseif ($ev['alliance_tag']): ?><a href="<?= e(ub((int) $u, '/alliance/' . (int) $ev['alliance_id'])) ?>" translate="no">[<?= e($ev['alliance_tag']) ?>]</a> <span aria-hidden="true">·</span> <?php endif; ?>
        <?php endif; ?>
        <span><?= e(EventWriter::LABELS[$ev['type']] ?? $ev['type']) ?></span><?php if ($detail !== ''): ?> <span class="muted">(<span><?= e($detail) ?></span>)</span><?php endif; ?>
      </div>
      <div class="when"><?= e(dt($ev['created_at'], 'd/m H:i')) ?> · <span><?= e(ago($ev['created_at'])) ?></span></div>
    </div>
  </li>
  <?php endforeach; ?>
</ol>
<?php endif; ?>
