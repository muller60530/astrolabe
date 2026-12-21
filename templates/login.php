<div class="cols">
<section class="card main" style="max-width:520px">
  <h1>Connexion</h1>
  <?php if (!empty($sent)): ?>
    <p>Si l'adresse <strong><?= e($email) ?></strong> est valide, un lien de connexion vient d'y être envoyé. Il est valable 20 minutes.</p>
    <p class="muted small">Pense à regarder dans les indésirables.</p>
  <?php else: ?>
    <p class="muted">Pas de mot de passe : tu reçois un lien de connexion par e-mail. Le compte est créé à la première connexion.</p>
    <?php if (!empty($error)): ?><div class="flash error" role="alert"><?= e($error) ?></div><?php endif; ?>
    <form method="post" action="/connexion" class="stack">
      <?= csrf_field() ?>
      <label>Adresse e-mail<input type="email" name="email" required autocomplete="email" maxlength="190"></label>
      <button type="submit" class="primary">Recevoir le lien</button>
    </form>
    <?php if (!empty($discord)): ?>
      <p class="muted" style="margin-top:18px">ou</p>
      <a class="btn" href="/connexion/discord">Se connecter avec Discord</a>
    <?php endif; ?>
  <?php endif; ?>
</section>
</div>
