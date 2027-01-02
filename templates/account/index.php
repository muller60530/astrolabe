<?php
use Radar\Collector\EventWriter;
use Radar\Core\View;
use Radar\Service\Notifier;
$types = ['discord' => 'Discord', 'telegram' => 'Telegram', 'email' => 'E-mail', 'webpush' => 'Navigateur'];
?>
<div class="head"><div><h1>Mon compte</h1><div class="meta"><span><?= e($user['email'] ?? 'Connexion Discord') ?></span><span>Inscrit le <?= e(dt($user['created_at'], 'd/m/Y')) ?></span><?php if ($user['supporter']): ?><span class="chip good">Soutien</span><?php endif; ?></div></div>
  <form method="post" action="/deconnexion"><?= csrf_field() ?><button type="submit">Se déconnecter</button></form></div>

<section class="hub" aria-label="Mon espace">
  <div class="hub-grid">
    <?php foreach (\Radar\Service\Catalog::ESPACE as [$k, $l, $d, $ic, $href]): if ($k === 'espaces' && !\Radar\Service\Menus::on('espaces') && empty($user['is_admin'])) continue; ?>
    <a class="hub-tile" href="<?= e($href) ?>"><span class="mm-ic"><?= \Radar\Service\Catalog::svg($ic, 20) ?></span><span><b><?= e($l) ?></b><small><?= e($d) ?></small></span></a>
    <?php endforeach; ?>
  </div>
</section>

<h2 class="hub-theme" style="margin-top:1.6rem"><span class="mm-ic"><?= \Radar\Service\Catalog::svg('gear', 16) ?></span>Réglages</h2>
<div data-tabs="side" aria-label="Réglages du compte">

<section class="card" id="alertes" data-tab="Alertes" data-tab-icon="bell" data-tab-group="Alertes">
  <h2>Canaux d'alerte</h2>
  <p class="muted small">Les événements de ta liste de surveillance sont envoyés sur chaque canal actif.</p>
  <table class="t channels"><tbody>
  <?php foreach ($channels as $c): $cfg = json_decode($c['config'], true) ?: []; ?>
    <tr>
      <th scope="row"><?= e($types[$c['type']] ?? $c['type']) ?> <span class="muted small"><?= e($c['label']) ?></span></th>
      <td><?php if ($c['verified']): ?><span class="chip good">Actif</span><?php elseif ($c['type'] === 'telegram' && $telegramBot): ?>
        <a class="btn small" href="https://t.me/<?= e($telegramBot) ?>?start=<?= e($cfg['code'] ?? '') ?>" target="_blank" rel="noopener">Ouvrir Telegram pour relier</a><?php else: ?><span class="chip warn">En attente</span><?php endif; ?></td>
      <td class="num ch-acts">
        <?php if ($c['verified']): ?><form method="post" action="/compte/canaux/<?= (int) $c['id'] ?>/tester" class="inline"><?= csrf_field() ?><button class="small" type="submit">Tester</button></form><?php endif; ?>
        <form method="post" action="/compte/canaux/<?= (int) $c['id'] ?>/supprimer" class="inline"><?= csrf_field() ?><button class="small danger" type="submit" data-confirm-title="Retirer ce canal ?" data-confirm="Tu ne recevras plus d'alertes sur ce canal." data-confirm-ok="Retirer">Retirer</button></form>
      </td>
    </tr>
  <?php endforeach; ?>
  <?php if (!$channels): ?><tr><td class="muted">Aucun canal : ajoute-en un pour recevoir les alertes.</td></tr><?php endif; ?>
  </tbody></table>

  <div class="side-by-side" style="margin-top:16px">
    <div class="stack card dbot-card">
      <h3>Bot Discord</h3>
      <?php if (\Radar\Service\Discord::botEnabled()): ?>
        <p class="small">Ajoute le bot <strong>Radar Galactique</strong> à ton serveur : le site publie lui-même tes alertes, ton suivi et tes rapports de combat dans le salon choisi.</p>
        <a class="btn primary dbot-add" href="/discord/bot/ajouter?pour=compte">Ajouter le bot à un serveur</a>
        <a class="small" href="/discord/bot/publications">Résumés quotidiens d'univers publiés par le bot</a>
        <?php if (array_filter($channels, fn ($c) => $c['type'] === 'discord' && !empty((json_decode((string) $c['config'], true) ?: [])['guild']))): ?><a class="small" href="/discord/bot/salon">Relier un autre salon d'un serveur déjà ajouté</a><?php endif; ?>
      <?php else: ?><p class="muted small">Le bot n'est pas encore activé sur le site.</p><?php endif; ?>
      <details class="small"><summary>Ou par webhook (ancienne méthode)</summary>
        <form method="post" action="/compte/canaux" class="stack" style="margin-top:8px">
          <?= csrf_field() ?><input type="hidden" name="type" value="discord">
          <label>Adresse du webhook<input type="url" name="webhook" required placeholder="https://discord.com/api/webhooks/…"></label>
          <label>Nom<input type="text" name="label" maxlength="60" placeholder="Salon #alertes"></label>
          <button type="submit">Ajouter le webhook</button>
        </form>
      </details>
    </div>
    <div class="stack card">
      <h3>Autres canaux</h3>
      <?php if ($telegramBot): ?><form method="post" action="/compte/canaux"><?= csrf_field() ?><input type="hidden" name="type" value="telegram"><button type="submit">Relier Telegram</button></form><?php endif; ?>
      <?php if (!empty($user['email'])): ?><form method="post" action="/compte/canaux"><?= csrf_field() ?><input type="hidden" name="type" value="email"><button type="submit">Recevoir par e-mail</button></form><?php endif; ?>
      <?php if ($vapid): ?><button type="button" data-webpush="<?= e($vapid) ?>">Activer les notifications du navigateur</button><span class="muted small" data-webpush-status></span><?php endif; ?>
    </div>
  </div>
</section>

<section class="card" id="surveillance" data-tab="Surveillance" data-tab-icon="eye" data-tab-group="Alertes">
  <h2>Liste de surveillance <span class="muted small"><?= count($watches) ?> / <?= (int) $maxWatch ?></span></h2>
  <?php if (!$watches): ?><p class="muted">Ouvre la fiche d'un joueur ou d'une alliance et clique sur « Surveiller ».</p><?php endif; ?>
  <div class="stack">
  <?php foreach ($watches as $w): $sel = trim((string) $w['event_types'], '{}'); $sel = $sel === '' ? [] : explode(',', $sel); ?>
    <details class="card">
      <summary><strong><?= $w['player_id'] ? e($w['player_name']) : '[' . e($w['alliance_tag']) . '] ' . e($w['alliance_name']) ?></strong>
        <span class="muted small"> · <?= e($w['universe_name']) ?> · <?= count($sel) ?: 'tous les' ?> type(s) d'événement</span></summary>
      <form method="post" action="/compte/surveillance/<?= (int) $w['id'] ?>" class="stack" style="margin-top:12px">
        <?= csrf_field() ?>
        <div class="unit-grid">
          <?php foreach (EventWriter::LABELS as $k => $l): if (!in_array($k, EventWriter::alertable(), true)) continue; ?><label style="flex-direction:row;align-items:center"><input type="checkbox" name="types[]" value="<?= $k ?>" <?= in_array($k, $sel, true) ? 'checked' : '' ?>> <?= e($l) ?></label><?php endforeach; ?>
        </div>
        <div class="row">
          <a class="btn small" href="<?= e(ub((int) $w['universe_id'], $w['player_id'] ? '/joueur/' . (int) $w['player_id'] : '/alliance/' . (int) $w['alliance_id'])) ?>">Ouvrir la fiche</a>
          <button class="small primary" type="submit" name="action" value="save">Enregistrer</button>
          <button class="small danger" type="submit" name="action" value="delete">Ne plus surveiller</button>
        </div>
      </form>
    </details>
  <?php endforeach; ?>
  </div>
</section>

<?php if (\Radar\Controller\BetaController::allowed($user)): ?>
<section class="card" id="beta" data-tab="Bêta-test" data-tab-icon="star" data-tab-group="Extension">
  <h2>Bêta-test</h2>
  <p class="muted">Tu fais partie des bêta-testeurs : signale un bug, propose une idée ou pose une question, et suis l'avancement de chaque signalement.</p>
  <p class="row"><a class="btn primary" href="/beta/nouveau">Signaler un bug</a> <a class="btn" href="/beta">Mes signalements</a></p>
</section>
<?php endif; ?>

<section class="card" id="extension" data-tab="Extension et jetons" data-tab-icon="key" data-tab-group="Extension">
  <h2>Extension Companion</h2>
  <p class="muted small">Crée un jeton et colle-le dans les réglages de l'extension. Il donne accès à ton journal, tes espaces et le partage de rapports ; jamais à ton compte de jeu.</p>
  <?php if (\Radar\Controller\ExtensionController::fullAllowed($user)): $xd = \Radar\Controller\ExtensionController::latestFull(); $xf = \Radar\Controller\ExtensionController::filesFull(); ?>
  <div id="telecharger" style="margin:4px 0 16px">
    <h3 style="margin:0 0 8px">Télécharger · version complète <?= e((string) $xd['version']) ?></h3>
    <?php if (!$xf): ?><p class="muted small">Aucune version complète publiée pour l'instant.</p><?php else: ?>
    <p class="row" style="gap:8px;flex-wrap:wrap"><?php foreach ($xf as $k => $f): ?><a class="btn small<?= $k === array_key_first($xf) ? ' primary' : '' ?>" href="/extension/complete/<?= e($k) ?>"><?= e($f['nav']) ?> · <?= nf(round($f['size'] / 1024)) ?> Ko</a><?php endforeach; ?>
      <a class="small" href="/extension#complete">Installer, mettre à jour →</a></p>
    <?php endif; ?>
  </div>
  <?php elseif (\Radar\Controller\BetaController::allowed($user)): $xd = \Radar\Controller\ExtensionController::latest(); $xf = \Radar\Controller\ExtensionController::files($xd); ?>
  <div id="telecharger" style="margin:4px 0 16px">
    <h3 style="margin:0 0 8px">Télécharger · version <?= e((string) $xd['version']) ?></h3>
    <?php if (!$xf): ?><p class="muted small">Aucun fichier publié pour l'instant.</p><?php else: ?>
    <p class="row" style="gap:8px;flex-wrap:wrap"><?php foreach ($xf as $k => $f): ?><a class="btn small<?= $k === array_key_first($xf) ? ' primary' : '' ?>" href="/extension/telecharger/<?= e($k) ?>"><?= e($f['nav']) ?> · <?= nf(round($f['size'] / 1024)) ?> Ko</a><?php endforeach; ?>
      <a class="small" href="/extension#installer">Installer, mettre à jour →</a></p>
    <?php endif; ?>
  </div>
  <?php endif; ?>
  <p><a class="btn small" href="/compte/suivi">Suivi du compte : combats, recyclages, expéditions →</a></p>
  <?php if ($newToken): ?>
    <div class="flash ok" role="status">Nouveau jeton (affiché une seule fois) :<br><code data-copy><?= e($newToken) ?></code></div>
  <?php endif; ?>
  <table class="t"><tbody>
  <?php foreach ($tokens as $t): ?>
    <tr><th scope="row"><?= e($t['name']) ?> <span class="muted small"><?= e($t['prefix']) ?>…</span></th><td class="muted small">utilisé <?= e(ago($t['last_used'])) ?></td>
      <td class="num"><form method="post" action="/compte/jetons/<?= (int) $t['id'] ?>/supprimer" class="inline"><?= csrf_field() ?><button class="small danger" type="submit" data-confirm-title="Révoquer ce jeton ?" data-confirm="L'extension qui utilise « <?= e($t['name']) ?> » ne pourra plus rien envoyer à Radar Galactique. Il faudra créer un nouveau jeton et le coller dans ses réglages." data-confirm-ok="Révoquer">Révoquer</button></form></td></tr>
  <?php endforeach; ?>
  </tbody></table>
  <form method="post" action="/compte/jetons" class="row" style="margin-top:12px"><?= csrf_field() ?>
    <label class="sr" for="tok">Nom du jeton</label><input id="tok" type="text" name="name" placeholder="Chrome du bureau" maxlength="60" style="max-width:260px">
    <button type="submit" class="primary">Créer un jeton</button></form>
</section>



<div data-tab="Profil" data-tab-icon="users" id="profil" data-tab-group="Compte">
  <section class="card">
    <h2>Profil</h2>
    <form method="post" action="/compte/profil" class="stack"><?= csrf_field() ?>
      <label>Nom affiché dans les espaces<input type="text" name="display_name" value="<?= e($user['display_name']) ?>" maxlength="40"></label>
      <button type="submit">Enregistrer</button></form>
  </section>
  <section class="card">
    <h2>Dernières alertes</h2>
    <ol class="feed">
    <?php foreach ($notifications as $n): $m = Notifier::message($n, $lang ?? 'fr'); ?>
      <li><span class="dot" aria-hidden="true"></span><div><a href="<?= e(parse_url($m['url'], PHP_URL_PATH) ?: '/') ?>"><?= e($m['text']) ?></a><div class="when"><?= e($n['universe_name']) ?> · <?= e(ago($n['created_at'])) ?></div></div></li>
    <?php endforeach; ?>
    <?php if (!$notifications): ?><li class="muted">Rien pour l'instant.</li><?php endif; ?>
    </ol>
  </section>
</div>
<section class="card" id="danger" data-tab="Supprimer mon compte" data-tab-icon="shield" data-tab-group="Compte">
  <h2>Supprimer mon compte</h2>
  <p class="muted small">Supprime définitivement ton compte, tes alertes, ta surveillance, tes jetons et ton journal. Tes espaces sont transmis à un autre responsable, ou supprimés s'ils n'ont pas d'autre membre.</p>
  <form method="post" action="/compte/supprimer" class="row"><?= csrf_field() ?>
    <label class="sr" for="confirm">Confirmation</label><input id="confirm" type="text" name="confirm" placeholder="Tape SUPPRIMER" style="max-width:220px" autocomplete="off">
    <button class="danger" type="submit" data-confirm-title="Supprimer ton compte ?" data-confirm="Ton compte, tes jetons, ta surveillance et ton journal seront effacés. C'est définitif." data-confirm-ok="Supprimer définitivement">Supprimer définitivement</button></form>
</section>
</div>
