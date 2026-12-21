<?php use Radar\Ogame\Calc; $b = '/u/' . (int) $u['id']; ?>
<div class="crumbs"><a href="<?= $b ?>"><?= e($u['name']) ?></a> › Radar</div>
<div class="head"><div><h1>Radar de cibles</h1><p class="muted">Joueurs inactifs autour d'une planète, classés par potentiel estimé par heure de vol. Le potentiel vient des points d'économie publics : espionne avant d'attaquer.</p></div></div>
<section class="card">
  <form method="get" class="fields">
    <label class="field">Depuis (G:SSS:P)<input type="text" name="depuis" value="<?= e($from ? implode(':', $from) : '') ?>" placeholder="3:200:9" required pattern="\d{1,2}:\d{1,3}:\d{1,2}"></label>
    <label class="field">Portée (systèmes)<input type="number" name="portee" value="<?= (int) $range ?>" min="1" max="200"></label>
    <label class="field">Vaisseau le plus lent
      <select name="vitesse">
        <?php foreach ([202, 203, 204, 206, 219] as $sid): $sp = Calc::SHIPS[$sid][1]; ?>
          <option value="<?= $sp ?>" <?= $speed === $sp ? 'selected' : '' ?>><?= e(Calc::SHIPS[$sid][0]) ?> (<?= nf($sp) ?>, sans technologie)</option>
        <?php endforeach; ?>
        <?php if (!in_array($speed, array_column(Calc::SHIPS, 1), true)): ?><option value="<?= (int) $speed ?>" selected>Vitesse <?= nf($speed) ?></option><?php endif; ?>
      </select></label>
    <label class="field">Vitesse de flotte<select name="pct"><?php for ($i = 100; $i >= 10; $i -= 10): ?><option value="<?= $i ?>" <?= $pct === $i ? 'selected' : '' ?>><?= $i ?> %</option><?php endfor; ?></select></label>
    <label class="field">Inactifs de longue durée<select name="longue"><option value="1" <?= $long ? 'selected' : '' ?>>Inclus</option><option value="0" <?= !$long ? 'selected' : '' ?>>Exclus</option></select></label>
    <button class="primary" type="submit">Chercher</button>
  </form>
  <p class="muted small" style="margin-top:10px">La vitesse indiquée est la vitesse de base : avec tes technologies de propulsion, entre la vitesse réelle (affichée dans l'écran Flotte du jeu) dans l'adresse avec <code>vitesse=</code>.</p>
</section>
<?php if ($from): ?>
<section class="card" style="margin-top:16px">
  <h2><?= count($rows) ?> cible<?= count($rows) > 1 ? 's' : '' ?> autour de <?= e(implode(':', $from)) ?></h2>
  <div class="table-wrap"><table class="t">
    <thead><tr><th scope="col">Coordonnées</th><th scope="col">Joueur</th><th scope="col">Statut</th><th scope="col" class="num">Potentiel / planète</th><th scope="col" class="num">Militaire</th><th scope="col" class="num">Vol</th><th scope="col" class="num">Score</th></tr></thead>
    <tbody>
    <?php foreach ($rows as $r): [$sl, $sc] = status_label($r['status']); ?>
      <tr>
        <th scope="row" class="coords"><?= (int) $r['galaxy'] ?>:<?= (int) $r['system'] ?>:<?= (int) $r['position'] ?><?= $r['moon'] ? ' <span class="muted small">+ lune</span>' : '' ?></th>
        <td><a href="<?= $b ?>/joueur/<?= (int) $r['pid'] ?>" translate="no"><?= e($r['player']) ?></a></td>
        <td><span class="chip <?= $sc ?>"><?= $sl ?></span></td>
        <td class="num"><?= nf($r['potential']) ?> pts</td>
        <td class="num <?= (int) $r['military'] > 0 ? 'warn' : '' ?>"><?= nf($r['military']) ?></td>
        <td class="num"><?= e(Calc::formatDuration((int) $r['duration'])) ?></td>
        <td class="num"><?= nf($r['score']) ?></td>
      </tr>
    <?php endforeach; ?>
    <?php if (!$rows): ?><tr><td colspan="7" class="muted">Aucun inactif dans cette zone.</td></tr><?php endif; ?>
    </tbody>
  </table></div>
</section>
<?php endif; ?>
