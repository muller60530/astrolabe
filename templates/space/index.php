<div class="head"><div><h1>Espaces alliance</h1><p class="muted">Un espace regroupe les membres d'une alliance sur un univers : cibles partagées avec réservation, objectifs, rapports et salon Discord.</p></div></div>
<div class="cols">
  <div class="main">
    <section class="card">
      <h2>Mes espaces</h2>
      <table class="t">
        <thead><tr><th scope="col">Espace</th><th scope="col">Univers</th><th scope="col">Rôle</th><th scope="col" class="num">Membres</th><th scope="col" class="num">Cibles</th></tr></thead>
        <tbody>
        <?php foreach ($spaces as $s): ?>
          <tr><th scope="row"><a href="/espaces/<?= (int) $s['id'] ?>"><?= e($s['name']) ?></a><?= $s['alliance_tag'] ? ' <span class="muted small">[' . e($s['alliance_tag']) . ']</span>' : '' ?></th>
            <td><?= e($s['universe_name']) ?></td><td><?= e(['owner' => 'Propriétaire', 'admin' => 'Responsable', 'member' => 'Membre'][$s['role']]) ?></td>
            <td class="num"><?= (int) $s['member_count'] ?></td><td class="num"><?= (int) $s['target_count'] ?></td></tr>
        <?php endforeach; ?>
        <?php if (!$spaces): ?><tr><td colspan="5" class="muted">Tu n'es membre d'aucun espace.</td></tr><?php endif; ?>
        </tbody>
      </table>
    </section>
  </div>
  <aside class="side">
    <section class="card">
      <h2>Rejoindre</h2>
      <form method="post" action="/espaces/rejoindre" class="stack"><?= csrf_field() ?>
        <label>Code d'invitation<input type="text" name="code" required maxlength="20" autocomplete="off" placeholder="ABCD2345EF"></label>
        <label>Ton pseudo en jeu (facultatif)<input type="text" name="game_name" maxlength="40"></label>
        <button type="submit" class="primary">Rejoindre</button></form>
    </section>
    <section class="card">
      <h2>Créer un espace</h2>
      <form method="post" action="/espaces" class="stack"><?= csrf_field() ?>
        <label>Univers<select name="universe_id" required><?php foreach ($universes as $u): ?><option value="<?= (int) $u['id'] ?>"><?= e(strtoupper($u['community']) . ' · ' . ($u['name'] ?: $u['host'])) ?></option><?php endforeach; ?></select></label>
        <label>Nom de l'espace<input type="text" name="name" required maxlength="60" placeholder="Nova Frontier — raids"></label>
        <label>Tag de l'alliance (pour les objectifs)<input type="text" name="alliance_tag" maxlength="12" placeholder="NOVA"></label>
        <button type="submit">Créer</button></form>
    </section>
  </aside>
</div>
