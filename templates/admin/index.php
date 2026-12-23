<div class="head"><div><h1>Administration</h1><p class="muted">Univers suivis, collecte et chiffres du site.</p></div></div>

<section class="grid" aria-label="Chiffres">
  <div class="kpi"><span class="label">Comptes</span><span class="value"><?= nf($stats['users']) ?></span><span class="sub"><span><?= nf($stats['users_7d']) ?> actifs sur 7 j</span></span></div>
  <div class="kpi"><span class="label">Surveillances</span><span class="value"><?= nf($stats['watches']) ?></span><span class="sub"><span><?= nf($stats['spaces']) ?> espaces · <?= nf($stats['tokens']) ?> jetons</span></span></div>
  <div class="kpi"><span class="label">Événements 24 h</span><span class="value"><?= nf($stats['events_24h']) ?></span></div>
  <div class="kpi"><span class="label">Alertes en attente</span><span class="value"><?= nf($stats['pending']) ?></span><span class="sub"><span class="<?= $stats['failed_7d'] ? 'bad' : '' ?>"><?= nf($stats['failed_7d']) ?> échecs sur 7 j</span></span></div>
  <div class="kpi"><span class="label">Base de données</span><span class="value"><?= e($stats['db_size']) ?></span></div>
  <?php $wl = \Radar\Core\Db::one("SELECT count(*) FILTER (WHERE confirmed_at IS NOT NULL) AS ok, count(*) FILTER (WHERE confirmed_at IS NULL) AS wait FROM waitlist"); ?>
  <div class="kpi"><span class="label">Avant-première extension</span><span class="value"><?= nf((int) $wl['ok']) ?></span>
    <span class="sub"><span><?= nf((int) $wl['wait']) ?> à confirmer · <a href="/admin/toolkit.csv">export CSV</a> · <a href="/toolkit">page</a></span></span></div>
</section>


<section class="card" style="margin-top:24px" id="menus">
  <div class="card-head"><h2>Menus du site</h2></div>
  <p class="muted small">Un menu décoché disparaît de la navigation pour tout le monde (haut de page et barre du bas sur mobile). Ses pages restent joignables par leur adresse ; dans ton menu d'administrateur, il reste visible et marqué « masqué ».</p>
  <form method="post" action="/admin/menus"><?= csrf_field() ?>
    <div class="countries">
      <?php foreach (\Radar\Service\Menus::ALL as $k => [$label]): ?>
        <label class="check"><input type="checkbox" name="m[]" value="<?= e($k) ?>" <?= \Radar\Service\Menus::on($k) ? 'checked' : '' ?>> <span><?= e($label) ?></span></label>
      <?php endforeach; ?>
    </div>
    <button type="submit" class="primary">Enregistrer les menus</button>
  </form>
</section>

<section class="card" style="margin-top:24px" id="pays">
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

<section class="card" style="margin-top:24px">
  <div class="card-head">
    <h2>Univers (<?= count($universes) ?>)</h2>
    <div class="row">
      <form method="post" action="/admin/univers" class="row"><?= csrf_field() ?><input type="hidden" name="action" value="add">
        <label class="sr" for="host">Hôte</label><input id="host" type="text" name="host" placeholder="s166-fr.ogame.gameforge.com" required style="min-width:280px">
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
