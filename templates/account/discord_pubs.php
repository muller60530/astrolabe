<?php
use Radar\Service\DiscordDigest;
/** @var list<array> $subs @var array<int,string> $names @var array<string,array> $chans */
$action ??= '/discord/bot/publications';
$admin ??= null;   // depuis l'admin : choix de l'univers et du propriétaire en plus
$ico = ['top' => '📈', 'flop' => '📉', 'military' => '⚔️', 'economy' => '🏭', 'research' => '🔬', 'alliances' => '🛡️', 'battle' => '💥', 'events' => '🛰️'];
?>
<?php if (!$admin): ?>
<div class="crumbs"><a href="/compte#alertes">Mon compte</a> › Publications Discord</div>
<div class="head"><div><h1>Publications Discord</h1><div class="meta"><span>Le résumé quotidien d'un univers, en image, publié par le bot. Chaque rubrique va dans le salon de ton choix.</span></div></div></div>
<?php endif; ?>
<?php if (!$subs && !$admin): ?>
  <section class="card dbot-empty"><p>Aucun univers relié. Ouvre la page d'un univers et clique sur <strong>Ajouter le bot</strong> sous le briefing.</p></section>
<?php endif; ?>
<div class="dpubs">
<?php foreach ($subs as $s): $ch = $chans[$s['guild']] ?? []; $err = $ch['error'] ?? null; ?>
  <div class="dpub-wrap">
  <form method="get" action="<?= e($admin ? '/admin/bots/regler' : '/discord/bot/publications') ?>" class="dpub-refresh">
    <?php if ($admin): ?><input type="hidden" name="cle" value="<?= e($s['key']) ?>"><?php endif; ?>
    <button type="submit" class="ghost small" title="Relire les salons du serveur Discord (après en avoir créé un)">↻ Actualiser la liste des salons</button>
  </form>
  <form method="post" action="<?= e($action) ?>" class="card dpub">
    <?= csrf_field() ?><input type="hidden" name="abonnement" value="<?= e($s['key']) ?>">
    <div class="dpub-head"><div><h2><?= e($names[(int) $s['universe_id']] ?? 'Univers') ?></h2><p class="muted small">Serveur Discord : <?= e($s['guild_name'] ?? $s['guild']) ?><?= !empty($s['sent_at']) ? ' · dernier envoi le ' . e(dt($s['sent_at'], 'd/m à H:i')) : (!empty($s['last']) ? ' · dernier envoi le ' . e(date('d/m', strtotime($s['last']))) : '') ?></p></div>
      <?php if (!empty($s['error'])): ?><span class="chip bad" title="<?= e($s['error']) ?>">Échec du dernier envoi<?= !empty($s['tries']) ? ' · essai ' . (int) $s['tries'] . '/4' : '' ?></span><?php else: ?><span class="chip good">Actif</span><?php endif; ?></div>
    <?php if (!empty($s['error'])): ?><p class="bad small">Discord a répondu : <?= e($s['error']) ?></p><?php endif; ?>
    <?php if ($err): ?><p class="flash error"><?= e($err) ?></p><?php endif; ?>
    <p class="muted small">Un salon manque ? Le bot doit pouvoir le voir : dans Discord, Modifier le salon › Permissions, donne au rôle du bot « Voir le salon », « Envoyer des messages » et « Intégrer des liens », puis actualise la liste.</p>
    <div class="dpub-set">
      <?php if ($admin): ?>
      <label class="field">Univers<select name="univers"><?php foreach ($names as $id => $nm): ?><option value="<?= (int) $id ?>" <?= (int) $s['universe_id'] === (int) $id ? 'selected' : '' ?>><?= e($nm) ?></option><?php endforeach; ?></select></label>
      <label class="field">Propriétaire (e-mail ou n° de compte)<input name="proprietaire" value="<?= e($admin['owner'] ?? '') ?>" placeholder="laisser tel quel"></label>
      <?php endif; ?>
      <label class="field">Heure d'envoi<select name="heure"><?php for ($h = 0; $h < 24; $h++): ?><option value="<?= $h ?>" <?= (int) ($s['hour'] ?? 8) === $h ? 'selected' : '' ?>><?= $h ?> h 00</option><?php endfor; ?></select></label>
      <label class="field">Taille des classements<select name="nombre"><?php foreach ([3, 5, 10] as $n): ?><option value="<?= $n ?>" <?= (int) ($s['n'] ?? 5) === $n ? 'selected' : '' ?>>Top <?= $n ?></option><?php endforeach; ?></select></label>
    </div>
    <div class="dpub-routes" role="table" aria-label="Salon de chaque rubrique">
      <div class="dpub-rh" role="row"><span role="columnheader">Rubrique</span><span role="columnheader">Salon</span></div>
      <?php foreach (DiscordDigest::ITEMS as $k => $lbl): $cur = (string) ($s['routes'][$k] ?? ''); ?>
        <label class="dpub-r<?= $cur ? ' on' : '' ?>" role="row"><span role="cell"><i aria-hidden="true"><?= $ico[$k] ?></i><?= e($lbl) ?></span>
          <select name="salons[<?= e($k) ?>]" role="cell" onchange="this.closest('.dpub-r').classList.toggle('on', !!this.value)">
            <option value="">— pas publié</option>
            <?php if ($err && $cur): ?><option value="<?= e($cur) ?>" selected>#<?= e($s['names'][$cur] ?? $cur) ?></option><?php endif; ?>
            <?php $cat = null; foreach (array_filter($ch, 'is_int', ARRAY_FILTER_USE_KEY) as $c): if ($c['category'] !== $cat): if ($cat !== null) echo '</optgroup>'; $cat = $c['category']; ?><optgroup label="<?= e($cat ?: 'Sans catégorie') ?>"><?php endif; ?>
              <option value="<?= e($c['id']) ?>" <?= $c['id'] === $cur ? 'selected' : '' ?>>#<?= e($c['name']) ?></option>
            <?php endforeach; if ($cat !== null) echo '</optgroup>'; ?>
          </select></label>
      <?php endforeach; ?>
    </div>
    <p class="muted small">Les rubriques d'un même salon partent ensemble dans une seule image.</p>
    <?php $lv = \Radar\Service\DiscordLive::settings($s); $lvLbl = ['planet_new' => '🟢 Nouvelles planètes', 'planet_destroyed' => '🔴 Planètes disparues', 'moon_new' => '🌙 Nouvelles lunes', 'moon_destroyed' => '💥 Lunes détruites', 'planet_relocated' => '↪️ Planètes déplacées']; ?>
    <div class="dpub-keys dpub-live">
      <h3>Galaxie en direct <span class="muted small">· publié dès que l'extension repère un changement en galaxie</span></h3>
      <?php if (!empty($lv['error'])): ?><p class="bad small">Dernier envoi refusé par Discord : <?= e($lv['error']) ?></p><?php elseif (!empty($lv['sent_at'])): ?><p class="muted small">Dernier envoi le <?= e(dt($lv['sent_at'], 'd/m à H:i')) ?></p><?php endif; ?>
      <div class="dpub-routes" role="table" aria-label="Salon de chaque type de changement">
        <div class="dpub-rh" role="row"><span role="columnheader">Changement</span><span role="columnheader">Salon</span></div>
        <?php foreach ($lvLbl as $k => $lbl): $cur = (string) ($lv['routes'][$k] ?? ''); ?>
          <label class="dpub-r<?= $cur ? ' on' : '' ?>" role="row"><span role="cell"><?= e($lbl) ?></span>
            <select name="live_salons[<?= e($k) ?>]" role="cell" onchange="this.closest('.dpub-r').classList.toggle('on', !!this.value)">
              <option value="">— pas publié</option>
              <?php if ($err && $cur): ?><option value="<?= e($cur) ?>" selected>#<?= e($s['names'][$cur] ?? $cur) ?></option><?php endif; ?>
              <?php $cat = null; foreach (array_filter($ch, 'is_int', ARRAY_FILTER_USE_KEY) as $c): if ($c['category'] !== $cat): if ($cat !== null) echo '</optgroup>'; $cat = $c['category']; ?><optgroup label="<?= e($cat ?: 'Sans catégorie') ?>"><?php endif; ?>
                <option value="<?= e($c['id']) ?>" <?= $c['id'] === $cur ? 'selected' : '' ?>>#<?= e($c['name']) ?></option>
              <?php endforeach; if ($cat !== null) echo '</optgroup>'; ?>
            </select></label>
        <?php endforeach; ?>
      </div>
      <p class="muted small">Les changements qui vont dans un même salon partent ensemble dans un seul message.</p>
      <div class="row"><button name="action" value="tester-direct" title="Enregistre puis publie un message d'essai dans chaque salon choisi">🧪 Enregistrer et tester la galaxie en direct</button></div>
      <div class="dpub-set">
        <label class="field"><span>Seulement ces alliances (tags, facultatif)</span><input name="live_tags" value="<?= e(implode(' ', $lv['tags'])) ?>" placeholder="ex. NOVA HELL — vide = tout l'univers"></label>
        <label class="dpub-kch"><input type="checkbox" name="live_api" value="1" <?= $lv['api'] ? 'checked' : '' ?>> Ajouter les changements vus par l'API du jeu (mise à jour hebdomadaire : beaucoup de lignes d'un coup)</label>
      </div>
    </div>
    <div class="dpub-keys">
      <h3>Rapports collés <span class="muted small">· clés sr-… et cr-… collées dans un salon, ou commandes /espionnage et /combat</span></h3>
      <?php foreach (['spy' => ['🔭', 'Espionnage'], 'combat' => ['💥', 'Combat']] as $kind => [$i, $lbl]):
        $mode = $s['keys'][$kind] ?? 'all'; $sel = is_array($mode) ? array_map('strval', $mode) : []; $m = is_array($mode) ? 'some' : $mode; ?>
      <div class="dpub-k" data-k>
        <label class="field"><span><i aria-hidden="true"><?= $i ?></i> <?= e($lbl) ?></span>
          <select name="cles_<?= $kind ?>" onchange="this.closest('[data-k]').querySelector('.dpub-kc').hidden = this.value !== 'some'">
            <option value="all" <?= $m === 'all' ? 'selected' : '' ?>>Dans tous les salons</option>
            <option value="some" <?= $m === 'some' ? 'selected' : '' ?>>Seulement dans les salons choisis</option>
            <option value="off" <?= $m === 'off' ? 'selected' : '' ?>>Désactivé</option>
          </select></label>
        <div class="dpub-kc" <?= $m === 'some' ? '' : 'hidden' ?>>
          <?php foreach (array_filter($ch, 'is_int', ARRAY_FILTER_USE_KEY) as $c): ?>
            <label class="dpub-kch"><input type="checkbox" name="cles_salons_<?= $kind ?>[]" value="<?= e($c['id']) ?>" <?= in_array($c['id'], $sel, true) ? 'checked' : '' ?>> #<?= e($c['name']) ?></label>
          <?php endforeach; ?>
          <?php if ($err): foreach ($sel as $cid): ?><label class="dpub-kch"><input type="checkbox" name="cles_salons_<?= $kind ?>[]" value="<?= e($cid) ?>" checked> #<?= e($s['names'][$cid] ?? $cid) ?></label><?php endforeach; endif; ?>
        </div>
      </div>
      <?php endforeach; ?>
    </div>
    <div class="row"><button class="primary" name="action" value="enregistrer">Enregistrer</button><button name="action" value="tester">Publier maintenant</button>
      <button class="ghost" name="action" value="supprimer" onclick="return confirm('Arrêter le résumé de cet univers sur ce serveur ?')">Arrêter</button></div>
  </form>
  </div>
<?php endforeach; ?>
</div>
<?php if ($subs && !$admin): ?><p class="small muted" style="margin-top:14px">Relier un autre univers ou un autre serveur : bouton <strong>Ajouter le bot</strong> sur la page de l'univers.</p><?php endif; ?>
