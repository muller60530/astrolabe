<?php
/** @var array $users @var array $admins @var array $latest @var ?array $notice */
?>
<div class="admin-layout">
<?= \Radar\Core\View::partial('admin/_side', ['active' => 'full']) ?>
<div class="admin-main">
<div class="head"><div><h1>Version complète</h1><p class="muted">Dernière version publiée : <strong><?= e((string) $latest['version']) ?></strong><?= !empty($latest['at']) ? ' du ' . e(date('d/m/Y à H:i', strtotime((string) $latest['at']))) : '' ?></p></div></div>

<section class="card">
  <div class="card-head"><h2>Prévenir les utilisateurs</h2></div>
  <?php if ($notice): ?>
    <p class="small">Bandeau en cours : version <strong><?= e((string) $notice['version']) ?></strong> depuis le <?= e(date('d/m/Y à H:i', strtotime((string) $notice['at']))) ?><?= !empty($notice['message']) ? ' · « ' . e((string) $notice['message']) . ' »' : '' ?>.
      <?php if ((string) $notice['version'] !== (string) $latest['version']): ?><span class="warn">Une version plus récente a été publiée depuis.</span><?php endif; ?></p>
  <?php endif; ?>
  <form method="post" action="/admin/version-complete" class="stack">
    <?= csrf_field() ?>
    <label class="field">Message (facultatif, affiché dans le bandeau et l'e-mail)
      <textarea name="message" rows="3" maxlength="600" placeholder="Ex. : Bonne année ! Cette version apporte…">Bonne année ! Cette version est la plus grosse mise à jour de la version complète : voici tout ce qu'elle apporte.</textarea></label>
    <label class="check"><input type="checkbox" name="mail" value="1"> Envoyer aussi l'e-mail des nouveautés (modèle illustré) aux <?= count($users) ?> compte(s) ayant accès et aux administrateurs (toi compris)</label>
    <p class="small"><a href="/admin/version-complete/apercu" target="_blank" rel="noopener" onclick="this.href='/admin/version-complete/apercu?m='+encodeURIComponent(this.closest('form').message.value)">Voir l'aperçu de l'e-mail →</a> · le contenu des nouveautés se modifie dans <code>src/Service/FullNews.php</code>.</p>
    <p class="small muted">Le bandeau apparaît sur le site, en haut de chaque page, pour les comptes de la version complète, jusqu'à ce qu'ils cliquent « Vu ». L'extension complète vérifie aussi seule la dernière version et affiche « mise à jour disponible » dans son panneau.</p>
    <div class="row"><button class="primary" type="submit">Prévenir de la version <?= e((string) $latest['version']) ?></button>
      <button class="btn" type="submit" name="action" value="test" title="L'e-mail des nouveautés, à ton adresse seulement">M'envoyer un essai</button>
      <?php if ($notice): ?><button class="btn" type="submit" name="action" value="retirer" formnovalidate>Retirer le bandeau</button><?php endif; ?></div>
  </form>
</section>

<section class="card" style="margin-top:16px">
  <div class="card-head"><h2>Comptes ayant accès (<?= count($users) ?>)</h2><a class="small" href="/admin/comptes">Donner ou retirer l'accès →</a></div>
  <div class="table-wrap"><table class="t">
    <thead><tr><th>Compte</th><th>E-mail</th><th>Dernière connexion</th></tr></thead>
    <tbody>
    <?php foreach ($users as $u): ?>
      <tr><td><?= e((string) $u['display_name']) ?></td><td class="muted"><?= e((string) $u['email']) ?></td><td class="muted"><?= $u['last_login'] ? e(date('d/m/Y H:i', strtotime((string) $u['last_login']))) : '—' ?></td></tr>
    <?php endforeach; ?>
    <?php if (!$users): ?><tr><td colspan="3" class="muted">Aucun compte (les administrateurs y ont toujours accès).</td></tr><?php endif; ?>
    </tbody>
  </table></div>
  <p class="small muted">Administrateurs (accès d'office) : <?= e(implode(', ', array_map(fn ($a) => (string) $a['display_name'], $admins))) ?>.</p>
</section>
</div>
</div>
