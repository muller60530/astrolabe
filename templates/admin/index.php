<div class="admin-layout">
<?= \Radar\Core\View::partial('admin/_side', ['active' => 'tableau']) ?>
<div class="admin-main">
<div id="admin-panels" data-tabs="external">
<div data-tab="Tableau de bord" id="tableau">
<div class="head"><div><h1>Administration</h1><p class="muted">Univers suivis, collecte et chiffres du site.</p></div></div>

<section class="grid" aria-label="Chiffres">
  <div class="kpi"><span class="label">Comptes</span><span class="value"><?= nf($stats['users']) ?></span><span class="sub"><span><?= nf($stats['users_7d']) ?> actifs sur 7 j</span></span></div>
  <div class="kpi"><span class="label">Surveillances</span><span class="value"><?= nf($stats['watches']) ?></span><span class="sub"><span><?= nf($stats['spaces']) ?> espaces · <?= nf($stats['tokens']) ?> jetons</span></span></div>
  <div class="kpi"><span class="label">Événements 24 h</span><span class="value"><?= nf($stats['events_24h']) ?></span></div>
  <div class="kpi"><span class="label">Alertes en attente</span><span class="value"><?= nf($stats['pending']) ?></span><span class="sub"><span class="<?= $stats['failed_7d'] ? 'bad' : '' ?>"><?= nf($stats['failed_7d']) ?> échecs sur 7 j</span></span></div>
  <div class="kpi"><span class="label">Base de données</span><span class="value"><?= e($stats['db_size']) ?></span></div>
  <?php $wl = \Radar\Core\Db::one("SELECT count(*) FILTER (WHERE confirmed_at IS NOT NULL) AS ok, count(*) FILTER (WHERE confirmed_at IS NULL) AS wait FROM waitlist"); ?>
  <div class="kpi"><span class="label">Avant-première extension</span><span class="value"><?= nf((int) $wl['ok']) ?></span>
    <span class="sub"><span><?= nf((int) $wl['wait']) ?> à confirmer · <a href="/admin#beta">bêta</a> · <a href="/admin/toolkit.csv">CSV</a> · <a href="/toolkit">page</a></span></span></div>
</section>
<?php
  $todoBeta = (int) \Radar\Core\Db::value("SELECT count(*) FROM waitlist WHERE beta = 'pending' AND confirmed_at IS NOT NULL");
  $todoBugs = (int) \Radar\Core\Db::value("SELECT count(*) FROM bug_report WHERE status IN ('nouveau', 'confirme')");
  $todoErr = count($errs);
  $todo = array_filter([
      $todoBeta ? ['/admin#beta', $todoBeta . ' candidature' . ($todoBeta > 1 ? 's' : '') . ' bêta à examiner', 'warn'] : null,
      $todoBugs ? ['/beta', $todoBugs . ' signalement' . ($todoBugs > 1 ? 's' : '') . ' de bêta-testeurs à traiter', 'warn'] : null,
      $todoErr ? ['/admin#univers', $todoErr . ' univers en erreur de collecte', 'bad'] : null,
      $stats['failed_7d'] ? ['/admin#tableau', nf($stats['failed_7d']) . ' alertes en échec sur 7 jours', 'bad'] : null,
  ]);
?>
<section class="card" style="margin-top:18px">
  <div class="card-head"><h2>À traiter</h2></div>
  <?php if (!$todo): ?><p class="muted">Rien en attente : tout est à jour.</p><?php else: ?>
  <ul class="admin-todo"><?php foreach ($todo as [$href, $label, $cls]): ?><li><a href="<?= e($href) ?>"><span class="dot <?= $cls ?>" aria-hidden="true"></span><?= e($label) ?><span class="go">→</span></a></li><?php endforeach; ?></ul>
  <?php endif; ?>
</section>
</div>

<?php
  $betaRows = \Radar\Core\Db::all("SELECT id, email, game_name, universe, browser, motivation, beta, beta_at, confirmed_at FROM waitlist
      WHERE beta IS NOT NULL AND confirmed_at IS NOT NULL ORDER BY (beta = 'pending') DESC, confirmed_at DESC LIMIT 200");
  $BS = ['pending' => ['à examiner', 'warn'], 'approved' => ['acceptée', 'good'], 'rejected' => ['refusée', 'bad']];
?>
<section class="card" id="beta" data-tab="Bêta" data-tab-icon="star">
  <div class="card-head"><h2>Candidatures bêta-testeur (<?= count(array_filter($betaRows, fn ($r) => $r['beta'] === 'pending')) ?> à examiner)</h2><a class="small" href="/admin/toolkit.csv">Export CSV</a></div>
  <?php if (!$betaRows): ?><p class="muted">Aucune candidature confirmée pour l'instant (page <a href="/toolkit#beta">/toolkit</a>).</p><?php else: ?>
  <p class="muted small">Accepter ou refuser envoie un e-mail au candidat. Une acceptation envoie un lien de téléchargement personnel (Chrome et Firefox, signé, valable 30 jours, inutilisable si l'accès est retiré) et le guide. Le message facultatif s'ajoute en tête.</p>
  <div class="table-wrap"><table class="t">
    <thead><tr><th scope="col">Candidat</th><th scope="col">Univers</th><th class="hide-sm" scope="col">Profil</th><th scope="col">État</th><th scope="col">Décision</th></tr></thead>
    <tbody>
    <?php foreach ($betaRows as $r): [$bl, $bc] = $BS[$r['beta']] ?? [$r['beta'], '']; ?>
      <tr>
        <td><strong><?= e((string) $r['game_name']) ?></strong><br><span class="muted small"><?= e($r['email']) ?> · <?= e((string) $r['browser']) ?></span></td>
        <td><?= e((string) $r['universe']) ?></td>
        <td class="hide-sm small"><?= nl2br(e((string) $r['motivation'])) ?></td>
        <td class="<?= $bc ?>"><?= e($bl) ?><?= $r['beta_at'] ? '<br><span class="muted small">' . e(dt($r['beta_at'], 'd/m H:i')) . '</span>' : '' ?></td>
        <td>
          <form method="post" action="/admin/beta" class="row" style="gap:6px;flex-wrap:wrap"><?= csrf_field() ?><input type="hidden" name="id" value="<?= (int) $r['id'] ?>">
            <input type="text" name="message" maxlength="1500" placeholder="Message (facultatif)" style="min-width:180px">
            <input type="hidden" name="mail" value="0"><label class="check small"><input type="checkbox" name="mail" value="1" checked> e-mail</label>
            <?php if ($r['beta'] !== 'approved'): ?><button type="submit" name="decision" value="approved" class="small primary">Accepter</button><?php else: ?><button type="submit" name="decision" value="approved" class="small" title="Renvoie l'e-mail d'acceptation avec un nouveau lien de téléchargement personnel">Renvoyer le lien</button><?php endif; ?>
            <?php if ($r['beta'] !== 'rejected'): ?><button type="submit" name="decision" value="rejected" class="small">Refuser</button><?php endif; ?>
            <?php if ($r['beta'] !== 'pending'): ?><button type="submit" name="decision" value="pending" class="small ghost" title="Remettre à examiner, sans e-mail">↺</button><?php endif; ?>
          </form>
        </td>
      </tr>
    <?php endforeach; ?>
    </tbody>
  </table></div>
  <?php endif; ?>
</section>

<?php $st = \Radar\Service\Storage::report(); $H = [\Radar\Service\Storage::class, 'human']; ?>
<section class="card" id="stockage" data-tab="Stockage" data-tab-icon="grid">
  <div class="card-head"><h2>Stockage : <?= e($H($st['db'])) ?></h2><span class="muted small"><?= nf($st['universes']) ?> univers actifs · <?= nf($st['players']) ?> joueurs suivis</span></div>
  <?php if ($st['hyper']): ?>
  <div class="table-wrap"><table class="t">
    <thead><tr><th scope="col">Historique (TimescaleDB)</th><th class="num" scope="col">Taille</th><th class="num" scope="col">Morceaux compressés</th><th class="num" scope="col">Compression</th><th class="num" scope="col">Compressé après</th></tr></thead>
    <tbody><?php foreach ($st['hyper'] as $h => $x): ?>
      <tr><th scope="row"><?= e($h) ?></th>
        <?php if (isset($x['error'])): ?><td colspan="4" class="muted small"><?= e($x['error']) ?></td>
        <?php else: ?><td class="num"><?= e($H($x['size'])) ?></td><td class="num"><?= (int) $x['compressed'] ?> / <?= (int) $x['chunks'] ?></td>
          <td class="num"><?= $x['before'] ? e($H($x['before'])) . ' → ' . e($H($x['after'])) . ' (÷' . nf($x['before'] / max(1, $x['after']), 1) . ')' : '—' ?></td><td class="num"><?= e((string) ($x['policy'] ?? '—')) ?></td><?php endif; ?></tr>
    <?php endforeach; ?></tbody>
  </table></div>
  <?php endif; ?>
  <details style="margin-top:10px"><summary>Tables les plus lourdes</summary>
  <div class="table-wrap"><table class="t">
    <thead><tr><th scope="col">Table</th><th class="num" scope="col">Total</th><th class="num hide-sm" scope="col">Données</th><th class="num hide-sm" scope="col">Index</th><th class="num" scope="col">Lignes (env.)</th><th class="num hide-sm" scope="col">Lignes mortes</th></tr></thead>
    <tbody><?php foreach ($st['tables'] as $t): ?>
      <tr><th scope="row"><?= e($t['name']) ?></th><td class="num"><?= e($H($t['total'])) ?></td><td class="num hide-sm"><?= e($H($t['data'] + $t['toast'])) ?></td><td class="num hide-sm"><?= e($H($t['idx'])) ?></td>
        <td class="num"><?= nf((int) $t['rows']) ?></td><td class="num hide-sm<?= $t['dead'] > max(10000, $t['rows'] * .2) ? ' warn' : '' ?>"><?= nf((int) $t['dead']) ?></td></tr>
    <?php endforeach; ?></tbody>
  </table></div>
  <p class="muted small">Les historiques TimescaleDB sont rangés en morceaux à part : leur taille est dans le tableau du haut, pas ici. Même chiffres en ligne de commande : <code>php bin/radar db:size</code>.</p>
  </details>

  <div class="admin-dups" style="margin-top:16px;padding-top:14px;border-top:1px solid var(--line)">
    <h3 style="margin:0 0 6px;font-size:15px">Doublons et rapports mal classés</h3>
    <?php if ($dups === null): ?>
      <p class="muted small">Chaque rapport reçu de l'extension est contrôlé à l'arrivée (même compte, même événement à 2 s près, même rapport de combat, même clé partagée). Ce contrôle vérifie aussi ce qui est déjà stocké.</p>
      <a class="btn small" href="/admin?doublons=1#stockage">Vérifier les doublons</a>
    <?php elseif (!$dups['total']): ?>
      <p class="good">✓ Aucun doublon ni rapport mal classé : chaque rapport importé est unique et à sa place.</p>
    <?php else: ?>
      <p><strong class="bad"><?= nf($dups['total']) ?> entrée(s) à nettoyer</strong> : <?= nf($dups['journal']) ?> événement(s) du journal identiques (<?= nf($dups['users']) ?> compte(s)), <?= nf($dups['combat']) ?> rapport(s) de combat reçus deux fois, <?= nf($dups['reports']) ?> rapport(s) partagé(s) deux fois, <?= nf($dups['misfiled']) ?> rapport(s) d'espionnage enregistré(s) comme expédition, récolte ou épave (<?= nf($dups['misfiledUsers']) ?> compte(s)<?php if (!empty($dups['badWrecks'])): ?>, dont <?= nf($dups['badWrecks']) ?> fausse(s) épave(s)<?php endif; ?>), <?= nf($dups['near'] ?? 0) ?> rapport(s) reçu(s) deux fois sous deux identifiants<?php if (!empty($dups['nearByKind'])): $kl = ['anomaly' => 'Orion', 'expedition' => 'expédition', 'discovery' => 'découverte', 'debris' => 'recyclage', 'combat' => 'combat']; ?> (<?= e(implode(', ', array_map(fn ($x) => nf((int) $x['n']) . ' ' . ($kl[$x['kind']] ?? $x['kind']), $dups['nearByKind']))) ?>)<?php endif; ?>.</p>
      <form method="post" action="/admin/doublons" class="row"><?= csrf_field() ?><button class="btn small" type="submit">Nettoyer (doublons : le plus ancien est gardé ; rapports mal classés : supprimés)</button></form>
    <?php endif; ?>
  </div>
</section>

<?php $dc = \Radar\Core\View::shared('dconf'); $src = $dc['sources']; $app = \Radar\Core\Config::appUrl(); $srcLbl = ['env' => 'fichier .env', 'admin' => 'enregistré ici', 'none' => 'manquant']; ?>
<section class="card" id="discord" data-tab="Bot Discord" data-tab-icon="bell">
  <h2>Bot Discord</h2>
  <?php if ($dc['check'] && $dc['check']['ok']): ?>
    <p class="good">✓ Le bot <strong><?= e($dc['check']['name']) ?></strong> est actif : bouton « Ajouter le bot » sur chaque univers, alertes et publications. <?= nf($dc['subs']) ?> salon(s) abonné(s) au résumé quotidien.</p>
  <?php elseif ($dc['check']): ?>
    <p class="bad">✗ Identifiants présents mais le bot ne répond pas : <?= e($dc['check']['error']) ?>.</p>
  <?php else: ?>
    <p class="bad">Bot pas encore activé. Trois minutes dans le portail Discord, puis colle les valeurs ci-dessous (inutile de toucher au serveur).</p>
  <?php endif; ?>
  <ol class="dsetup small">
    <li>Ouvre <a href="https://discord.com/developers/applications" target="_blank" rel="noopener">le portail développeur Discord</a> › <strong>New Application</strong> › nom « Radar Galactique » (ou ouvre l'application existante).</li>
    <li><strong>General Information</strong> : copie l'<em>Application ID</em> et la <em>Public Key</em>. Mets <code data-copy="<?= e($app) ?>/discord/interactions"><?= e($app) ?>/discord/interactions</code> dans <em>Interactions Endpoint URL</em> (après l'enregistrement ci-dessous).</li>
    <li><strong>OAuth2</strong> : copie le <em>Client Secret</em> et ajoute ces deux <em>Redirects</em> : <code data-copy="<?= e($app) ?>/discord/bot/retour"><?= e($app) ?>/discord/bot/retour</code> et <code data-copy="<?= e($app) ?>/connexion/discord/retour"><?= e($app) ?>/connexion/discord/retour</code>.</li>
    <li><strong>Bot</strong> : <em>Reset Token</em>, copie le jeton ; laisse <em>Public Bot</em> activé pour que chaque joueur puisse l'ajouter à son serveur.</li>
  </ol>
  <form method="post" action="/admin/discord" class="dconf">
    <?= csrf_field() ?>
    <label class="field">Application ID <span class="muted small"><?= e($srcLbl[$src['DISCORD_CLIENT_ID']]) ?></span><input name="client_id" inputmode="numeric" value="<?= e($dc['client_id']) ?>" <?= $src['DISCORD_CLIENT_ID'] === 'env' ? 'disabled' : '' ?>></label>
    <label class="field">Public Key <span class="muted small"><?= e($srcLbl[$src['DISCORD_PUBLIC_KEY']]) ?></span><input name="public_key" value="<?= e($dc['public_key']) ?>" spellcheck="false" <?= $src['DISCORD_PUBLIC_KEY'] === 'env' ? 'disabled' : '' ?>></label>
    <label class="field">Client Secret <span class="muted small"><?= e($srcLbl[$src['DISCORD_CLIENT_SECRET']]) ?></span><input type="password" name="client_secret" autocomplete="off" placeholder="<?= $src['DISCORD_CLIENT_SECRET'] !== 'none' ? '•••••••• (vide = inchangé)' : '' ?>" <?= $src['DISCORD_CLIENT_SECRET'] === 'env' ? 'disabled' : '' ?>></label>
    <label class="field">Jeton du bot <span class="muted small"><?= e($srcLbl[$src['DISCORD_BOT_TOKEN']]) ?></span><input type="password" name="bot_token" autocomplete="off" placeholder="<?= $src['DISCORD_BOT_TOKEN'] !== 'none' ? '•••••••• (vide = inchangé)' : '' ?>" <?= $src['DISCORD_BOT_TOKEN'] === 'env' ? 'disabled' : '' ?>></label>
    <div class="row"><button class="primary" name="action" value="enregistrer">Enregistrer et vérifier</button>
      <button name="action" value="commandes" <?= $dc['check'] && $dc['check']['ok'] ? '' : 'disabled' ?>>Enregistrer les commandes slash</button>
      <button name="action" value="passerelle" title="Le bot se reconnecte à Discord (après avoir activé une option dans le portail, par exemple)">Relancer la connexion du bot</button></div>
      <?php $gw = json_decode((string) \Radar\Core\Db::value("SELECT value FROM app_setting WHERE key = 'discord_gateway'"), true); ?>
      <p class="small <?= ($gw['state'] ?? '') === 'connecté' && strtotime((string) $gw['at']) > time() - 180 ? 'good' : 'muted' ?>">Clés collées dans les salons :
        <?php if (!$gw): ?>connexion du bot pas encore démarrée (service « discord »).
        <?php elseif (($gw['state'] ?? '') === 'connecté' && strtotime((string) $gw['at']) > time() - 180): ?>bot connecté<?= isset($gw['guilds']) ? ' · ' . nf((int) $gw['guilds']) . ' serveur(s)' : '' ?><?= !empty($gw['partial']) ? ' · ' . e((string) $gw['reason']) : ', il lit les clés collées.' ?>
        <?php else: ?><?= e((string) ($gw['state'] ?? '')) ?><?= !empty($gw['reason']) ? ' : ' . e((string) $gw['reason']) : '' ?> · <?= e(dt((string) $gw['at'], 'd/m H:i')) ?>
        <?php endif; ?></p>
    <p class="muted small">Le secret et le jeton sont chiffrés en base. Une valeur présente dans le fichier .env du serveur reste prioritaire (champ grisé).</p>
  </form>
</section>

<section class="card" id="menus" data-tab="Menus" data-tab-icon="list">
  <div class="card-head"><h2>Menus du site</h2></div>
  <p class="muted small">Un menu décoché disparaît de la navigation pour tout le monde (haut de page et barre du bas sur mobile). Ses pages restent joignables par leur adresse ; dans ton menu d'administrateur, il reste visible et marqué « masqué ».</p>
  <form method="post" action="/admin/menus"><?= csrf_field() ?>
    <div class="countries">
      <?php foreach (\Radar\Service\Menus::ALL as $k => [$label]): ?>
        <label class="check"><input type="checkbox" name="m[]" value="<?= e($k) ?>" <?= \Radar\Service\Menus::on($k) ? 'checked' : '' ?>> <span><?= e($label) ?></span></label>
      <?php endforeach; ?>
    </div>
    <h3>Outils</h3>
    <p class="muted small">Un outil décoché disparaît de la page Outils et son adresse ne répond plus aux visiteurs (page introuvable). Les autres outils restent disponibles. Tu continues de voir les outils masqués, marqués comme tels.</p>
    <div class="countries">
      <?php foreach (\Radar\Controller\ToolsController::TOOLS as $slug => [$label]): ?>
        <label class="check"><input type="checkbox" name="m[]" value="outil.<?= e($slug) ?>" <?= \Radar\Service\Menus::toolOn($slug) ? 'checked' : '' ?>> <span><?= e($label) ?></span></label>
      <?php endforeach; ?>
    </div>
    <button type="submit" class="primary">Enregistrer les menus et les outils</button>
  </form>
</section>

<section class="card" id="pays" data-tab="Pays" data-tab-icon="planet">
  <div class="card-head"><h2>Pays suivis</h2></div>
  <p class="muted small">Chaque pays coché est collecté en entier. Décocher un pays arrête ses univers sans effacer leur historique ; le recocher les relance.
    <?php if ($fromEnv): ?>Choix actuel lu dans le fichier .env (OGAME_COMMUNITIES) : il sera remplacé par celui-ci.<?php endif; ?></p>
  <?php if (!$lobbyAt): ?><p class="muted small">La liste complète des pays apparaît après la prochaine découverte des univers.</p><?php endif; ?>
  <form method="post" action="/admin/pays"><?= csrf_field() ?>
    <?php $allOn = in_array('all', $chosen, true); ?>
    <p><label class="check"><input type="checkbox" name="all" value="1" <?= $allOn ? 'checked' : '' ?>> <span>Tous les pays, y compris ceux qui ouvriront plus tard</span></label></p>
    <div class="countries">
      <?php foreach ($countries as $c): $on = $allOn || in_array($c['code'], $chosen, true); ?>
        <label class="check"><input type="checkbox" name="c[]" value="<?= e($c['code']) ?>" <?= $on ? 'checked' : '' ?>>
          <span translate="no"><?= e($c['name']) ?></span>
          <span class="muted small"><?= e(strtoupper($c['code'])) ?><?php if ($c['open'] !== null): ?> · <?= (int) $c['open'] ?> univ.<?php endif; ?><?php if ($c['active']): ?> · <?= (int) $c['active'] ?> suivis<?php endif; ?></span>
        </label>
      <?php endforeach; ?>
    </div>
    <p class="muted small">Ajoute quelques pays à la fois et surveille la taille de la base (ci-dessus) : le serveur est partagé avec Vigie.</p>
    <button type="submit" class="primary">Enregistrer les pays</button>
  </form>
</section>

<section class="card" id="univers" data-tab="Univers" data-tab-icon="chart" data-tab-count="<?= count($universes) ?>">
  <div class="card-head">
    <h2>Univers (<?= count($universes) ?>)</h2>
    <div class="row">
      <form method="post" action="/admin/univers" class="row" style="flex-wrap:nowrap"><?= csrf_field() ?><input type="hidden" name="action" value="add">
        <label class="sr" for="host">Hôte</label><input id="host" type="text" name="host" placeholder="s166-fr.ogame.gameforge.com" required style="min-width:240px">
        <button type="submit">Ajouter</button></form>
      <form method="post" action="/admin/univers"><?= csrf_field() ?><input type="hidden" name="action" value="sync">
        <button type="submit" class="primary">Découvrir les univers</button></form>
    </div>
  </div>
  <?php if ($stats['sync_requested']): ?><p class="muted small">Dernière découverte demandée : <?= e(dt($stats['sync_requested'])) ?>.</p><?php endif; ?>
  <div class="table-wrap"><table class="t">
    <thead><tr><th scope="col">Univers</th><th scope="col" class="num">Éco / flotte</th><th scope="col" class="num">Joueurs</th><th scope="col">Dernière collecte</th><th scope="col">Erreurs</th><th scope="col">État</th><th scope="col"><span class="sr">Actions</span></th></tr></thead>
    <tbody>
    <?php foreach ($universes as $u): ?>
      <tr>
        <th scope="row"><a href="<?= e(ub($u)) ?>"><?= e($u['name'] ?: '—') ?></a> <span class="muted small"><?= e($u['host']) ?></span></th>
        <td class="num">x<?= (int) $u['speed'] ?> / x<?= (int) $u['speed_fleet_war'] ?></td>
        <td class="num"><?= nf($u['players']) ?></td>
        <td class="muted"><?= $u['last_fetch'] ? e(ago($u['last_fetch'])) : 'recollecte demandée' ?></td>
        <?php $er = $errs[(int) $u['id']] ?? null; ?>
        <td class="small err-cell">
          <?php if (!$er): ?><span class="muted">aucune</span>
          <?php else:
              $codes = array_keys($er['codes']);
              $busy = (bool) array_filter($codes, fn ($c) => preg_match('/HTTP (429|502|503|504)/', $c));
              $wait = max(0, $er['next'] - time()); ?>
            <span class="<?= $er['fails'] >= 4 ? 'bad' : 'warn' ?>"><?= $busy ? 'Serveur du jeu indisponible' : e(mb_substr(implode(' · ', $codes), 0, 80)) ?></span>
            <span class="muted"><?= $busy ? '(' . e(implode(', ', array_map(fn ($c) => str_replace('HTTP ', '', $c), $codes))) . ')' : '' ?> · <?= (int) $er['n'] ?> fichier<?= $er['n'] > 1 ? 's' : '' ?></span><br>
            <span class="muted">nouvel essai <?= $wait < 60 ? 'imminent' : 'dans ' . (int) ceil($wait / 60) . ' min' ?><?= $er['last_ok'] ? ' · dernier succès ' . e(ago($er['last_ok'])) : '' ?></span>
          <?php endif; ?>
        </td>
        <td><span class="chip <?= $u['active'] ? 'good' : 'muted' ?>"><?= $u['active'] ? 'Collecte active' : 'Arrêté' ?></span><?php if ((int) $stats['default_universe'] === (int) $u['id']): ?> <span class="chip ally">Par défaut</span><?php endif; ?></td>
        <td class="num">
          <form method="post" action="/admin/univers" class="inline"><?= csrf_field() ?><input type="hidden" name="id" value="<?= (int) $u['id'] ?>">
            <?php if ((int) $stats['default_universe'] !== (int) $u['id']): ?><button class="small" name="action" value="default">Par défaut</button><?php endif; ?>
            <?php if ($u['active']): ?><button class="small" name="action" value="refetch">Tout recollecter</button><?php endif; ?>
            <button class="small <?= $u['active'] ? 'danger' : '' ?>" name="action" value="toggle"><?= $u['active'] ? 'Arrêter' : 'Activer' ?></button>
          </form>
        </td>
      </tr>
    <?php endforeach; ?>
    <?php if (!$universes): ?><tr><td colspan="7" class="muted">Aucun univers : clique sur « Découvrir les univers ».</td></tr><?php endif; ?>
    </tbody>
  </table></div>
</section>
</div>
</div>
</div>
