<?php /** @var array $u @var string $token @var ?bool $mailed */
$who = ($u['display_name'] ?? '') !== '' ? $u['display_name'] : (($u['email'] ?? '') !== '' ? $u['email'] : 'compte n° ' . (int) $u['id']); ?>
<div class="admin-layout">
<?= \Radar\Core\View::partial('admin/_side', ['active' => 'comptes']) ?>
<div class="admin-main">
  <div class="head"><div><h1>Jeton d'extension créé</h1>
    <div class="meta"><span>Pour <?= e((string) $who) ?><?= !empty($u['email']) && ($u['display_name'] ?? '') !== '' ? ' · ' . e((string) $u['email']) : '' ?></span></div></div></div>
  <section class="card">
    <?php if ($mailed === true): ?><p class="flash ok">Jeton envoyé par e-mail à <?= e((string) $u['email']) ?>.</p>
    <?php elseif ($mailed === false): ?><p class="flash error">L'e-mail n'a pas pu partir : transmets le jeton toi-même.</p><?php endif; ?>
    <p>Copie ce jeton maintenant : <strong>il ne sera plus affiché</strong>. Le joueur le colle dans l'extension : panneau Radar (Alt + R) › <em>Compte en ligne</em> › jeton, puis <em>Enregistrer</em>.</p>
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:12px 0">
      <code id="tok" translate="no" style="font-size:15px;padding:8px 12px;border-radius:8px;background:rgba(0,0,0,.3);user-select:all;word-break:break-all"><?= e($token) ?></code>
      <button type="button" class="primary small" onclick="navigator.clipboard.writeText(document.getElementById('tok').textContent).then(() => { this.textContent = 'Copié ✓'; })">Copier</button>
    </div>
    <p class="muted small">Transmets-le en privé (message direct), jamais dans un salon public : il donne accès au compte depuis l'extension. Le joueur peut le supprimer dans Mon compte › Extension.</p>
    <p><a class="btn small" href="/admin/comptes">← Retour aux comptes</a></p>
  </section>
</div>
</div>
