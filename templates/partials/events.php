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
          <?php if ($ev['player_name']): ?><a href="/u/<?= (int) $u ?>/joueur/<?= (int) $ev['player_id'] ?>"><?= e($ev['player_name']) ?></a> · <?php elseif ($ev['alliance_tag']): ?><a href="/u/<?= (int) $u ?>/alliance/<?= (int) $ev['alliance_id'] ?>">[<?= e($ev['alliance_tag']) ?>]</a> · <?php endif; ?>
        <?php endif; ?>
        <?= e(EventWriter::LABELS[$ev['type']] ?? $ev['type']) ?><?= $detail !== '' ? ' : ' . e($detail) : '' ?>
      </div>
      <div class="when"><?= e(dt($ev['created_at'], 'd/m H\hi')) ?> · <?= e(ago($ev['created_at'])) ?></div>
    </div>
  </li>
  <?php endforeach; ?>
</ol>
<?php endif; ?>
