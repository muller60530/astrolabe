<?php
use Radar\Service\DiscordDigest;
/** @var list<array> $subs @var array<int,string> $names */
?>
<div class="crumbs"><a href="/compte#alertes">Mon compte</a> › Publications Discord</div>
<div class="head"><div><h1>Publications Discord</h1><div class="meta"><span>Résumé quotidien d'un univers publié par le bot dans tes salons</span></div></div></div>
<?php if (!$subs): ?>
  <section class="card dbot-empty"><p>Aucun salon abonné. Ouvre la page d'un univers et clique sur <strong>Ajouter le bot</strong> sous le briefing.</p></section>
<?php endif; ?>
<div class="dpubs">
<?php foreach ($subs as $s): $sel = (array) ($s['items'] ?? DiscordDigest::DEFAULT_ITEMS); ?>
  <form method="post" action="/discord/bot/publications" class="card dpub">
    <?= csrf_field() ?><input type="hidden" name="salon" value="<?= e($s['channel']) ?>">
    <div class="dpub-head"><div><h2>#<?= e($s['channel_name']) ?></h2><p class="muted small"><?= e($names[(int) $s['universe_id']] ?? 'Univers') ?><?= !empty($s['last']) ? ' · dernier envoi le ' . e(date('d/m', strtotime($s['last']))) : '' ?></p></div>
      <?php if (!empty($s['error'])): ?><span class="chip bad" title="<?= e($s['error']) ?>">Échec du dernier envoi</span><?php else: ?><span class="chip good">Actif</span><?php endif; ?></div>
    <div class="dpub-set">
      <label class="field">Heure d'envoi<select name="heure"><?php for ($h = 0; $h < 24; $h++): ?><option value="<?= $h ?>" <?= (int) ($s['hour'] ?? 8) === $h ? 'selected' : '' ?>><?= $h ?> h 00</option><?php endfor; ?></select></label>
      <label class="field">Taille des classements<select name="nombre"><?php foreach ([3, 5, 10] as $n): ?><option value="<?= $n ?>" <?= (int) ($s['n'] ?? 5) === $n ? 'selected' : '' ?>>Top <?= $n ?></option><?php endforeach; ?></select></label>
    </div>
    <fieldset class="dpub-items"><legend>Rubriques</legend>
      <?php foreach (DiscordDigest::ITEMS as $k => $lbl): ?><label class="cv3-tg"><input type="checkbox" name="rubriques[]" value="<?= e($k) ?>" <?= in_array($k, $sel, true) ? 'checked' : '' ?>><span><?= e($lbl) ?></span></label><?php endforeach; ?>
    </fieldset>
    <div class="row"><button class="primary" name="action" value="enregistrer">Enregistrer</button><button name="action" value="tester">Publier maintenant</button>
      <button class="ghost" name="action" value="supprimer" onclick="return confirm('Arrêter le résumé dans ce salon ?')">Arrêter</button></div>
  </form>
<?php endforeach; ?>
</div>
