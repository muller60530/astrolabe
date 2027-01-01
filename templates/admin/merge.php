<?php
/** @var ?array $target @var array $sources @var array $preview @var string $q @var array $found */
$acc = fn (array $u) => e(trim((string) ($u['display_name'] ?? '')) ?: ((string) ($u['email'] ?? '') ?: 'Discord ' . ($u['discord_id'] ?? '?'))) . ' <span class="muted small">n° ' . (int) $u['id'] . '</span>';
$qs = fn (array $over) => '/admin/comptes/fusionner?' . http_build_query(array_merge(['garder' => $target['id'] ?? '', 'fondre' => implode(',', array_column($sources, 'id')), 'q' => $q], $over));
?>
<div class="admin-layout">
<?= \Radar\Core\View::partial('admin/_side', ['active' => 'accounts']) ?>
<div class="admin-main">
<div class="crumbs"><a href="/admin/comptes">Comptes</a> › Fusionner</div>
<div class="head"><div><h1>Fusionner des comptes</h1><p class="muted">Un joueur a plusieurs comptes (e-mail et Discord, ancienne adresse…) : tout ce qu'ils contiennent passe sur le compte gardé, puis les autres sont supprimés.</p></div></div>

<section class="card">
  <div class="card-head"><h2>1. Trouver les comptes</h2></div>
  <form method="get" action="/admin/comptes/fusionner" class="row" style="gap:8px;flex-wrap:wrap">
    <input type="hidden" name="garder" value="<?= e((string) ($target['id'] ?? '')) ?>"><input type="hidden" name="fondre" value="<?= e(implode(',', array_column($sources, 'id'))) ?>">
    <input type="search" name="q" value="<?= e($q) ?>" placeholder="Nom, e-mail, identifiant Discord ou n° de compte" style="min-width:320px">
    <button type="submit">Chercher</button>
  </form>
  <?php if ($found): ?>
  <div class="table-wrap" style="margin-top:10px"><table class="t">
    <thead><tr><th>Compte</th><th>E-mail</th><th>Discord</th><th></th></tr></thead>
    <tbody><?php foreach ($found as $u): $isT = ($target['id'] ?? 0) === (int) $u['id']; $isS = in_array((int) $u['id'], array_map('intval', array_column($sources, 'id')), true); ?>
      <tr><td><?= $acc($u) ?></td><td class="muted"><?= e((string) $u['email']) ?></td><td class="muted"><?= e((string) $u['discord_id']) ?></td>
        <td class="num" style="white-space:nowrap">
          <?php if ($isT): ?><span class="good small">compte gardé</span><?php else: ?><a class="btn small" href="<?= e($qs(['garder' => (int) $u['id'], 'fondre' => implode(',', array_diff(array_map('intval', array_column($sources, 'id')), [(int) $u['id']]))])) ?>">Garder celui-ci</a><?php endif; ?>
          <?php if (!$isT && !$isS): ?><a class="btn small" href="<?= e($qs(['fondre' => implode(',', array_merge(array_map('intval', array_column($sources, 'id')), [(int) $u['id']]))])) ?>">+ À fondre</a><?php endif; ?>
          <?php if ($isS): ?><span class="warn small">à fondre</span><?php endif; ?>
        </td></tr>
    <?php endforeach; ?></tbody>
  </table></div>
  <?php elseif ($q !== ''): ?><p class="muted small">Aucun compte trouvé.</p><?php endif; ?>
</section>

<section class="card" style="margin-top:16px">
  <div class="card-head"><h2>2. Vérifier</h2></div>
  <div class="grid-2" style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
    <div>
      <h3 class="small muted" style="margin:0 0 6px">Compte gardé</h3>
      <?php if ($target): ?>
        <p><strong><?= $acc($target) ?></strong><?= $target['is_admin'] ? ' <span class="tag">admin</span>' : '' ?><br><span class="small muted"><?= e((string) $target['email']) ?> · Discord <?= e((string) ($target['discord_id'] ?: '—')) ?> · <?= (int) $target['journal'] ?> entrées de journal · univers : <?= e((string) ($target['unis'] ?: '—')) ?></span></p>
      <?php else: ?><p class="muted small">Cherche un compte puis « Garder celui-ci ».</p><?php endif; ?>
    </div>
    <div>
      <h3 class="small muted" style="margin:0 0 6px">Comptes fondus puis supprimés</h3>
      <?php foreach ($sources as $u): ?>
        <p style="margin:0 0 6px"><strong><?= $acc($u) ?></strong> <a class="small" href="<?= e($qs(['fondre' => implode(',', array_diff(array_map('intval', array_column($sources, 'id')), [(int) $u['id']]))])) ?>">retirer</a><br><span class="small muted"><?= e((string) $u['email']) ?> · Discord <?= e((string) ($u['discord_id'] ?: '—')) ?> · <?= (int) $u['journal'] ?> entrées · univers : <?= e((string) ($u['unis'] ?: '—')) ?></span></p>
      <?php endforeach; ?>
      <?php if (!$sources): ?><p class="muted small">Ajoute au moins un compte « à fondre ».</p><?php endif; ?>
    </div>
  </div>
  <?php if ($preview): ?>
    <p class="small" style="margin-top:10px"><strong>Sera déplacé :</strong> <?= e(implode(' · ', array_map(fn ($t, $n) => $t . ' ' . nf($n), array_keys($preview), $preview))) ?>.</p>
  <?php endif; ?>
  <p class="small muted">Si le compte gardé a déjà l'équivalent (même univers lié, même rapport, même joueur surveillé), c'est le sien qui reste. E-mail, Discord, accès bêta et version complète manquants lui sont ajoutés ; les droits d'administrateur ne se transmettent pas. Tout se fait d'un bloc : en cas d'erreur, rien ne change.</p>
</section>

<?php if ($target && $sources): ?>
<section class="card" style="margin-top:16px;border-color:rgba(255,122,107,.45)">
  <div class="card-head"><h2>3. Fusionner</h2></div>
  <form method="post" action="/admin/comptes/fusionner" class="stack">
    <?= csrf_field() ?>
    <input type="hidden" name="garder" value="<?= (int) $target['id'] ?>">
    <?php foreach ($sources as $u): ?><input type="hidden" name="fondre[]" value="<?= (int) $u['id'] ?>"><?php endforeach; ?>
    <label class="check"><input type="checkbox" name="confirmer" value="1" required> Je confirme : <?= count($sources) ?> compte(s) seront supprimés après le transfert, c'est définitif.</label>
    <div class="row"><button class="danger" type="submit" data-confirm="Fusionner définitivement <?= count($sources) ?> compte(s) dans le n° <?= (int) $target['id'] ?> ?">Fusionner dans le n° <?= (int) $target['id'] ?></button></div>
  </form>
</section>
<?php endif; ?>
</div>
</div>
