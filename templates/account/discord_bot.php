<?php
/** @var array<string,string> $guilds @var string $gid @var list<array{id:string,name:string,category:string}> $channels @var ?string $error @var string $for @var array<int,string> $unis */
$unis ??= [];
$forLabel = $for === 'compte' ? 'ton compte (alertes, suivi, combats)' : (str_starts_with($for, 'univers-') ? 'le résumé quotidien de l\'univers (top, flop, combats, événements)' : 'l\'espace d\'alliance');
?>
<div class="crumbs"><a href="<?= $for === 'compte' ? '/compte#alertes' : (str_starts_with($for, 'univers-') ? '/discord/bot/publications' : '/espaces/' . e(substr($for, 7))) ?>"><?= $for === 'compte' ? 'Mon compte' : (str_starts_with($for, 'univers-') ? 'Publications Discord' : 'Espace d\'alliance') ?></a> › Bot Discord</div>
<section class="card dbot">
  <div class="dbot-head">
    <span class="dbot-logo" aria-hidden="true"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M20.3 4.4A19.6 19.6 0 0 0 15.4 3l-.6 1.3a18 18 0 0 0-5.6 0L8.6 3a19.5 19.5 0 0 0-4.9 1.5C.6 9.1-.3 13.6.1 18.1a19.8 19.8 0 0 0 6 3l1.3-2.1c-.7-.3-1.4-.6-2-1l.5-.4a14 14 0 0 0 12.2 0l.5.4c-.6.4-1.3.7-2 1l1.3 2.1a19.7 19.7 0 0 0 6-3c.5-5.2-.9-9.7-3.6-13.7ZM8 15.4c-1.2 0-2.2-1.1-2.2-2.4S6.8 10.6 8 10.6s2.2 1.1 2.2 2.4-1 2.4-2.2 2.4Zm8 0c-1.2 0-2.2-1.1-2.2-2.4s1-2.4 2.2-2.4 2.2 1.1 2.2 2.4-1 2.4-2.2 2.4Z"/></svg></span>
    <div><h1>Choisis le salon</h1><p class="muted">Le bot Radar Galactique publiera dans ce salon pour <?= e($forLabel) ?>.</p></div>
  </div>
  <?php if (count($guilds) > 1): ?>
    <nav class="dbot-guilds" aria-label="Serveurs">
      <?php foreach ($guilds as $id => $name): ?><a href="/discord/bot/salon?serveur=<?= e($id) ?>" class="<?= (string) $id === (string) $gid ? 'on' : '' ?>"><?= e($name) ?></a><?php endforeach; ?>
      <a href="/discord/bot/ajouter?pour=<?= e($for) ?>" class="add">+ Autre serveur</a>
    </nav>
  <?php endif; ?>
  <?php if ($error): ?>
    <p class="flash error"><?= e($error) ?></p>
    <p><a class="btn primary" href="/discord/bot/ajouter?pour=<?= e($for) ?>">Ajouter le bot à nouveau</a></p>
  <?php elseif (!$channels): ?>
    <p class="muted">Aucun salon écrit visible par le bot sur <strong><?= e($guilds[$gid]) ?></strong>.</p>
  <?php else: ?>
    <form method="post" action="/discord/bot/salon" class="stack">
      <?= csrf_field() ?><input type="hidden" name="serveur" value="<?= e($gid) ?>">
      <div class="dbot-list" role="radiogroup" aria-label="Salons de <?= e($guilds[$gid]) ?>">
        <?php $cat = null; foreach ($channels as $i => $c): ?>
          <?php if ($c['category'] !== $cat): $cat = $c['category']; ?><div class="dbot-cat"><?= e($cat ?: 'Sans catégorie') ?></div><?php endif; ?>
          <label class="dbot-ch"><input type="radio" name="salon" value="<?= e($c['id']) ?>" <?= $i === 0 ? 'checked' : '' ?>><span><b>#</b><?= e($c['name']) ?></span></label>
        <?php endforeach; ?>
      </div>
      <?php if (!str_starts_with($for, 'espace-') && $unis): ?>
      <label class="field dbot-usage"><span>Ce salon servira à</span>
        <select name="usage">
          <option value="compte" <?= $for === 'compte' ? 'selected' : '' ?>>Mon compte : alertes, suivi, rapports de combat</option>
          <optgroup label="Résumé quotidien d'un univers (top, flop, combats…)">
            <?php foreach ($unis as $id => $nm): ?><option value="univers-<?= (int) $id ?>" <?= $for === 'univers-' . $id ? 'selected' : '' ?>><?= e($nm) ?></option><?php endforeach; ?>
          </optgroup>
        </select></label>
      <?php endif; ?>
      <div class="row"><button class="primary" type="submit">Relier ce salon</button><span class="muted small"><?= str_starts_with($for, 'univers-') ? 'Un premier résumé y sera publié tout de suite.' : 'Un message de test y sera publié pour vérifier les droits du bot.' ?></span></div>
    </form>
  <?php endif; ?>
</section>
