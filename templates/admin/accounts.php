<?php
/**
 * Comptes enregistrés (administration).
 * @var array $rows @var int $total @var int $page @var int $per @var array $kpi @var array $me @var string $q @var string $f @var string $sort
 */
$FILTERS = ['tous' => 'Tous', 'nouveaux' => 'Nouveaux (7 j)', 'actifs' => 'Actifs (30 j)', 'extension' => 'Extension liée', 'beta' => 'Bêta-testeurs', 'discord' => 'Discord', 'admin' => 'Admins'];
$SORTS = ['recent' => 'Inscription récente', 'connexion' => 'Dernière connexion', 'extension' => 'Extension utilisée', 'journal' => 'Rapports envoyés', 'nom' => 'Nom'];
$qs = fn (array $over) => '/admin/comptes?' . http_build_query(array_filter(array_merge(['q' => $q, 'filtre' => $f, 'tri' => $sort], $over), fn ($v) => $v !== '' && $v !== null && $v !== 'tous' && $v !== 'recent' && $v !== 1));
$pages = max(1, (int) ceil($total / $per));
?>
<div class="admin-layout">
<?= \Radar\Core\View::partial('admin/_side', ['active' => 'comptes']) ?>
<div class="admin-main">
<div class="head"><div><h1>Comptes enregistrés</h1>
  <p class="muted">Comptes du site (connexion par e-mail ou Discord). L'adresse e-mail n'est visible que des administrateurs.</p></div>
  <a class="btn small" href="/admin/comptes/fusionner">Fusionner des comptes</a> <a class="btn small" href="<?= e(str_replace('/admin/comptes?', '/admin/comptes.csv?', $qs([]))) ?>">Export CSV</a></div>

<section class="grid" aria-label="Chiffres">
  <div class="kpi"><span class="label">Comptes</span><span class="value"><?= nf($kpi['total']) ?></span><span class="sub"><span><?= nf($kpi['new7']) ?> nouveaux sur 7 j</span></span></div>
  <div class="kpi"><span class="label">Actifs sur 30 j</span><span class="value"><?= nf($kpi['active30']) ?></span><span class="sub"><span>dernière connexion</span></span></div>
  <div class="kpi"><span class="label">Extension liée</span><span class="value"><?= nf($kpi['ext']) ?></span><span class="sub"><span>au moins un jeton</span></span></div>
  <div class="kpi"><span class="label">Bêta-testeurs</span><span class="value"><?= nf($kpi['beta']) ?></span><span class="sub"><span><?= nf($kpi['discord']) ?> comptes Discord</span></span></div>
</section>

<section class="card">
  <form method="get" action="/admin/comptes" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px">
    <input type="search" name="q" value="<?= e($q) ?>" placeholder="E-mail, nom, n° ou identifiant Discord" style="flex:1 1 260px;width:auto">
    <select name="filtre" style="width:auto"><?php foreach ($FILTERS as $k => $l): ?><option value="<?= e($k) ?>"<?= $k === $f ? ' selected' : '' ?>><?= e($l) ?></option><?php endforeach; ?></select>
    <select name="tri" style="width:auto"><?php foreach ($SORTS as $k => $l): ?><option value="<?= e($k) ?>"<?= $k === $sort ? ' selected' : '' ?>>Tri : <?= e($l) ?></option><?php endforeach; ?></select>
    <button class="small primary" type="submit">Afficher</button>
    <?php if ($q !== '' || $f !== 'tous' || $sort !== 'recent'): ?><a class="small" href="/admin/comptes">Effacer</a><?php endif; ?>
    <span class="muted small" style="margin-left:auto"><?= nf($total) ?> compte<?= $total > 1 ? 's' : '' ?></span>
  </form>

  <?php if (!$rows): ?><p class="muted">Aucun compte pour ces critères.</p><?php else: ?>
  <div class="table-wrap"><table class="t">
    <thead><tr>
      <th scope="col">Compte</th><th scope="col">Inscrit</th><th scope="col">Dernière connexion</th>
      <th scope="col" class="hide-sm">Extension</th><th scope="col" class="num hide-sm">Rapports</th><th scope="col" class="num hide-sm">Espaces</th><th scope="col" class="num hide-sm">Suivis</th>
      <th scope="col">Accès</th>
    </tr></thead>
    <tbody>
    <?php foreach ($rows as $r): $name = trim((string) $r['display_name']); ?>
      <tr>
        <td><strong><?= e($name !== '' ? $name : ($r['email'] ? strtok((string) $r['email'], '@') : 'Compte n° ' . $r['id'])) ?></strong>
          <?php if ((int) $r['id'] === (int) $me['id']): ?> <span class="muted small">(toi)</span><?php endif; ?>
          <br><span class="muted small"><?= $r['email'] ? e($r['email']) : '—' ?><?= $r['discord_id'] ? ' · Discord' : '' ?> · n° <?= (int) $r['id'] ?></span></td>
        <td title="<?= e(dt($r['created_at'])) ?>"><?= e(dt($r['created_at'], 'd/m/Y')) ?></td>
        <td><?= $r['last_login'] ? '<span title="' . e(dt($r['last_login'])) . '">' . e(ago($r['last_login'])) . '</span>' : '<span class="muted">jamais</span>' ?></td>
        <td class="hide-sm"><?= (int) $r['tokens'] ? nf($r['tokens']) . ' jeton' . ((int) $r['tokens'] > 1 ? 's' : '') . ($r['ext_used'] ? '<br><span class="muted small">utilisée ' . e(ago($r['ext_used'])) . '</span>' : '<br><span class="muted small">jamais utilisée</span>') : '<span class="muted">—</span>' ?></td>
        <td class="num hide-sm"><?= (int) $r['journal'] ? nf($r['journal']) : '<span class="muted">0</span>' ?></td>
        <td class="num hide-sm"><?= (int) $r['spaces'] ? nf($r['spaces']) : '<span class="muted">0</span>' ?></td>
        <td class="num hide-sm"><?= (int) $r['watches'] ? nf($r['watches']) : '<span class="muted">0</span>' ?></td>
        <td>
          <?php if ($r['is_admin']): ?><span class="good" style="font-weight:600">admin</span><br><?php endif; ?>
          <form method="post" action="/admin/comptes/beta" style="display:inline"><?= csrf_field() ?><input type="hidden" name="id" value="<?= (int) $r['id'] ?>">
            <?php if ($r['beta_tester']): ?>
              <span class="good">bêta</span> <button class="small ghost" style="white-space:nowrap" type="submit" name="beta" value="0" title="Retirer l'accès bêta (suivi des bugs, téléchargement de l'extension)" data-confirm="Retirer l'accès bêta de ce compte ?">Retirer</button>
            <?php elseif (!$r['is_admin']): ?>
              <button class="small" type="submit" name="beta" value="1" title="Donner l'accès bêta sans candidature (aucun e-mail envoyé)" style="white-space:nowrap">+ Bêta</button>
            <?php endif; ?>
          </form>
          <form method="post" action="/admin/comptes/jeton" style="display:inline" data-full><?= csrf_field() ?><input type="hidden" name="id" value="<?= (int) $r['id'] ?>">
            <br><button class="small ghost" type="submit" title="Créer un jeton d'extension pour ce compte : affiché une fois, à lui transmettre" style="white-space:nowrap">+ Jeton</button>
            <?php if (!empty($r['email'])): ?><button class="small ghost" type="submit" name="envoyer" value="1" title="Créer un jeton et l'envoyer par e-mail à <?= e((string) $r['email']) ?>" style="white-space:nowrap" data-confirm="Créer un jeton et l'envoyer par e-mail à ce compte ?">✉</button><?php endif; ?>
          </form>
          <?php $isFull = in_array((int) $r['id'], $fullIds ?? [], true); ?>
          <form method="post" action="/admin/comptes/complete" style="display:inline"><?= csrf_field() ?><input type="hidden" name="id" value="<?= (int) $r['id'] ?>"><input type="hidden" name="back" value="<?= e(isset($_SERVER['QUERY_STRING']) && $_SERVER['QUERY_STRING'] !== '' ? '?' . $_SERVER['QUERY_STRING'] : '') ?>">
            <?php if ($isFull): ?>
              <br><span class="good" title="Peut télécharger la version complète (avec alertes)">complète</span> <button class="small ghost" style="white-space:nowrap" type="submit" name="on" value="0" data-confirm="Retirer l'accès à la version complète ?">Retirer</button>
            <?php elseif (!$r['is_admin']): ?>
              <button class="small ghost" type="submit" name="on" value="1" title="Autoriser le téléchargement de la version complète de l'extension (avec alertes)" style="white-space:nowrap">+ Complète</button>
            <?php endif; ?>
          </form>
        </td>
      </tr>
    <?php endforeach; ?>
    </tbody>
  </table></div>
  <?php if ($pages > 1): ?>
  <nav class="row" style="gap:8px;margin-top:12px;justify-content:center" aria-label="Pages">
    <?php if ($page > 1): ?><a class="btn small" href="<?= e($qs(['page' => $page - 1])) ?>">← Précédente</a><?php endif; ?>
    <span class="muted small">page <?= $page ?> / <?= $pages ?></span>
    <?php if ($page < $pages): ?><a class="btn small" href="<?= e($qs(['page' => $page + 1])) ?>">Suivante →</a><?php endif; ?>
  </nav>
  <?php endif; ?>
  <?php endif; ?>
</section>
</div>
</div>
