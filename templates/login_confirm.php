<?php /** @var string $t */ ?>
<section class="card" style="max-width:460px;margin:40px auto;text-align:center">
  <h1 style="margin-top:0">Connexion</h1>
  <p>Clique sur le bouton pour te connecter à Radar Galactique.</p>
  <form method="post" action="/connexion/lien" data-full>
    <input type="hidden" name="t" value="<?= e($t) ?>">
    <button class="primary" type="submit" style="font-size:16px;padding:10px 26px">Me connecter</button>
  </form>
  <p class="muted small" style="margin-top:14px">Lien valable 30 minutes, une seule fois.</p>
</section>
