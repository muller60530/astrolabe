<?php
$sid = (int) $s['id'];
$isAdmin = in_array($s['role'], ['owner', 'admin'], true);
$metrics = ['total' => 'Points', 'economy' => 'Économie', 'research' => 'Recherche', 'military' => 'Militaire', 'members' => 'Membres'];
?>
<div class="crumbs"><a href="/espaces">Espaces</a> › <?= e($s['name']) ?></div>
<div class="head">
  <div><h1><?= e($s['name']) ?></h1>
    <div class="meta"><span><?= e($s['universe_name']) ?></span><?php if ($s['alliance_tag']): ?><span><a href="<?= e(ub((int) $s['universe_id'], '/alliance/' . (int) $s['alliance_id'])) ?>" translate="no">[<?= e($s['alliance_tag']) ?>] <?= e($s['alliance_name']) ?></a></span><?php endif; ?>
      <span><?= count($members) ?> membres</span><?php if ($isAdmin): ?><span>Code d'invitation <strong data-copy><?= e($s['invite_code']) ?></strong></span><?php endif; ?></div></div>
  <?php if ($s['role'] !== 'owner'): ?><form method="post" action="/espaces/<?= $sid ?>/quitter"><?= csrf_field() ?><button type="submit" class="small">Quitter l'espace</button></form><?php endif; ?>
</div>

<div data-tabs aria-label="Sections de l'espace">
  <section class="card" id="cibles" data-tab="Cibles" data-tab-icon="rocket">
    <div class="card-head"><h2>Cibles partagées</h2><span class="muted small">Réserve une cible avant de partir pour éviter les doublons.</span></div>
    <form method="post" action="/espaces/<?= $sid ?>/cibles" class="fields" style="margin-bottom:14px"><?= csrf_field() ?>
      <label class="field">Coordonnées<input type="text" name="coords" required placeholder="2:488:7" pattern="\d{1,2}:\d{1,3}:\d{1,2}"></label>
      <label class="field">Lune<select name="moon"><option value="0">Non</option><option value="1">Oui</option></select></label>
      <label class="field">Butin estimé<input type="number" name="loot" min="0" step="1000"></label>
      <label class="field">Note<input type="text" name="note" maxlength="200"></label>
      <button type="submit" class="primary">Ajouter</button>
    </form>
    <div class="table-wrap"><table class="t">
      <thead><tr><th scope="col">Cible</th><th scope="col">Joueur</th><th scope="col" class="num">Butin</th><th scope="col">Espionnée</th><th scope="col">Réservation</th><th scope="col"><span class="sr">Actions</span></th></tr></thead>
      <tbody>
      <?php foreach ($targets as $t): $mine = $t['claimed_name'] !== null && (int) $t['claimed_by'] === (int) $user['id']; [$sl, $sc] = status_label($t['player_status']); ?>
        <tr>
          <th scope="row" class="coords"><?= coords_link((int) $s['universe_id'], (int) $t['galaxy'], (int) $t['system'], (int) $t['position'], $t['player_name'] ?? null) ?><?= $t['is_moon'] ? ' <span class="muted small">lune</span>' : '' ?>
            <?php if ($t['note']): ?><div class="muted small"><?= e($t['note']) ?></div><?php endif; ?></th>
          <td><?php if ($t['player_id']): ?><a href="<?= e(ub((int) $s['universe_id'], '/joueur/' . (int) $t['player_id'])) ?>" translate="no"><?= e($t['player_name']) ?></a> <span class="chip <?= $sc ?>"><?= $sl ?></span><?php else: ?><span class="muted"><?= e($t['target_name'] ?? '—') ?></span><?php endif; ?></td>
          <td class="num"><?= $t['loot'] ? nf($t['loot']) : '—' ?></td>
          <td class="muted small"><?= $t['spied_at'] ? e(ago($t['spied_at'])) : '—' ?></td>
          <td><?php if ($t['claimed_name']): ?><span class="chip <?= $mine ? 'good' : 'warn' ?>"><?= $mine ? 'Par toi' : e($t['claimed_name']) ?></span> <span class="muted small">jusqu'à <?= e(dt($t['claimed_until'], 'H\hi')) ?></span><?php else: ?><span class="chip good">Libre</span><?php endif; ?></td>
          <td class="num">
            <form method="post" action="/espaces/<?= $sid ?>/cibles/<?= (int) $t['id'] ?>" class="inline"><?= csrf_field() ?>
              <?php if (!$t['claimed_name'] || $mine): ?><input type="hidden" name="minutes" value="90"><button class="small" name="action" value="claim"><?= $mine ? 'Prolonger' : 'Réserver 1 h 30' ?></button><?php endif; ?>
              <?php if ($mine || ($t['claimed_name'] && $isAdmin)): ?><button class="small" name="action" value="release">Libérer</button><?php endif; ?>
              <?php if ($isAdmin || (int) $t['created_by'] === (int) $user['id']): ?><button class="small danger" name="action" value="delete" aria-label="Supprimer la cible">×</button><?php endif; ?>
            </form>
          </td>
        </tr>
      <?php endforeach; ?>
      <?php if (!$targets): ?><tr><td colspan="6" class="muted">Aucune cible. Ajoute-en ici ou depuis l'extension, directement depuis un rapport d'espionnage.</td></tr><?php endif; ?>
      </tbody>
    </table></div>
  </section>

  <section class="card" id="objectifs" data-tab="Objectifs" data-tab-icon="trophy">
    <h2>Objectifs</h2>
    <?php if (!$s['alliance_id']): ?><p class="muted small">Associe un tag d'alliance à la création de l'espace pour suivre la progression automatiquement.</p><?php endif; ?>
    <div class="stack">
    <?php foreach ($objectives as $o): ?>
      <div>
        <div class="row between"><strong><?= e($o['title']) ?></strong>
          <span class="muted small"><?= e($metrics[$o['metric']]) ?> : <?= nf($o['current']) ?> / <?= nf($o['target_value']) ?><?= $o['deadline'] ? ' · avant le ' . e(dt($o['deadline'], 'd/m/Y')) : '' ?>
          <?php if ($isAdmin): ?><form method="post" action="/espaces/<?= $sid ?>/objectifs/<?= (int) $o['id'] ?>/supprimer" class="inline"><?= csrf_field() ?><button class="small danger" aria-label="Supprimer l'objectif">×</button></form><?php endif; ?></span></div>
        <div class="bar" role="progressbar" aria-valuenow="<?= (int) $o['progress'] ?>" aria-valuemin="0" aria-valuemax="100"><span style="width:<?= (int) $o['progress'] ?>%"></span></div>
      </div>
    <?php endforeach; ?>
    <?php if (!$objectives): ?><p class="muted">Aucun objectif.</p><?php endif; ?>
    </div>
    <?php if ($isAdmin): ?>
    <form method="post" action="/espaces/<?= $sid ?>/objectifs" class="fields" style="margin-top:14px"><?= csrf_field() ?>
      <label class="field">Objectif<input type="text" name="title" required maxlength="120" placeholder="Top 10 avant février"></label>
      <label class="field">Mesure<select name="metric"><?php foreach ($metrics as $k => $l): ?><option value="<?= $k ?>"><?= $l ?></option><?php endforeach; ?></select></label>
      <label class="field">Valeur cible<input type="number" name="target" required min="0"></label>
      <label class="field">Échéance<input type="date" name="deadline"></label>
      <button type="submit">Ajouter</button>
    </form>
    <?php endif; ?>
  </section>
<div data-tab="Membres et rapports" data-tab-icon="users" id="membres">
  <section class="card">
    <h2>Membres</h2>
    <ul class="feed">
    <?php foreach ($members as $m): ?>
      <li class="row between"><span><?= e($m['display_name'] ?: 'Membre') ?><?= $m['game_name'] ? ' <span class="muted small">(' . e($m['game_name']) . ')</span>' : '' ?></span>
        <span class="small"><?= e(['owner' => 'Propriétaire', 'admin' => 'Responsable', 'member' => 'Membre'][$m['role']]) ?>
        <?php if ($s['role'] === 'owner' && $m['role'] !== 'owner'): ?>
          <form method="post" action="/espaces/<?= $sid ?>/reglages" class="inline"><?= csrf_field() ?><input type="hidden" name="action" value="role"><input type="hidden" name="user_id" value="<?= (int) $m['user_id'] ?>"><input type="hidden" name="role" value="<?= $m['role'] === 'admin' ? 'member' : 'admin' ?>"><button class="small"><?= $m['role'] === 'admin' ? 'Rétrograder' : 'Promouvoir' ?></button></form>
        <?php endif; ?>
        <?php if ($isAdmin && $m['role'] === 'member'): ?>
          <form method="post" action="/espaces/<?= $sid ?>/reglages" class="inline"><?= csrf_field() ?><input type="hidden" name="action" value="kick"><input type="hidden" name="user_id" value="<?= (int) $m['user_id'] ?>"><button class="small danger" aria-label="Retirer ce membre">×</button></form>
        <?php endif; ?></span></li>
    <?php endforeach; ?>
    </ul>
  </section>
  <section class="card">
    <h2>Rapports de l'espace</h2>
    <ul class="feed">
      <?php foreach ($reports as $r): ?><li><a href="/r/<?= e($r['public_id']) ?>"><?= e($r['title'] ?: 'Rapport') ?></a> <span class="muted small"><?= e(ago($r['created_at'])) ?></span></li><?php endforeach; ?>
      <?php if (!$reports): ?><li class="muted small">Partage un rapport depuis l'extension en choisissant cet espace.</li><?php endif; ?>
    </ul>
  </section>
</div>
  <?php if ($isAdmin): ?>
  <section class="card" id="reglages" data-tab="Réglages" data-tab-icon="gear">
    <h2>Réglages</h2>
    <?php $dc = \Radar\Service\Notifier::spaceDiscord($s['discord_webhook'] ?? null); ?>
    <div class="stack">
      <strong>Salon Discord de l'alliance</strong>
      <?php if ($dc && isset($dc['channel'])): ?><p class="small">Relié par le bot : <strong>#<?= e($dc['channel_name'] ?: $dc['channel']) ?></strong></p><?php elseif ($dc): ?><p class="small muted">Relié par webhook.</p><?php endif; ?>
      <?php if (\Radar\Service\Discord::botEnabled()): ?><a class="btn primary" href="/discord/bot/ajouter?pour=espace-<?= $sid ?>"><?= $dc ? 'Changer de salon' : 'Ajouter le bot au serveur de l\'alliance' ?></a><?php endif; ?>
      <details class="small"><summary>Ou par webhook</summary>
      <form method="post" action="/espaces/<?= $sid ?>/reglages" class="stack"><?= csrf_field() ?><input type="hidden" name="action" value="webhook">
      <label>Webhook Discord de l'alliance<input type="url" name="webhook" value="<?= e($dc && isset($dc['webhook']) ? $dc['webhook'] : '') ?>" placeholder="https://discord.com/api/webhooks/…"></label>
      <button type="submit">Enregistrer</button></form>
      </details>
    </div>
    <form method="post" action="/espaces/<?= $sid ?>/reglages" style="margin-top:12px"><?= csrf_field() ?><input type="hidden" name="action" value="code"><button type="submit" class="small">Changer le code d'invitation</button></form>
    <?php if ($s['role'] === 'owner'): ?>
    <form method="post" action="/espaces/<?= $sid ?>/reglages" class="stack" style="margin-top:12px"><?= csrf_field() ?><input type="hidden" name="action" value="delete">
      <label>Supprimer l'espace : tape son nom<input type="text" name="confirm" autocomplete="off"></label><button type="submit" class="danger small">Supprimer l'espace</button></form>
    <?php endif; ?>
  </section>
  <?php endif; ?>
</div>
