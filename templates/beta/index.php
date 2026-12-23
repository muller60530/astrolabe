<?php
use Radar\Controller\BetaController as B;
/** @var array $rows @var array $counts @var bool $admin */
$q = fn (array $o) => '/beta?' . http_build_query(array_filter(array_merge(['etat' => $req->get('etat'), 'type' => $req->get('type'), 'zone' => $req->get('zone'), 'miens' => $req->get('miens')], $o), fn ($v) => $v !== null && $v !== ''));
$open = ($counts['nouveau'] ?? 0) + ($counts['confirme'] ?? 0) + ($counts['en_cours'] ?? 0);
?>
<link rel="stylesheet" href="<?= asset('css/beta.css') ?>">
<div class="head">
  <div><h1>Bêta-test</h1><div class="meta"><span><?= $admin ? 'Tous les signalements' : 'Tes signalements' ?></span><span><?= nf($open) ?> ouvert(s)</span><span><?= nf($counts['corrige'] ?? 0) ?> corrigé(s)</span></div></div>
  <a class="btn primary" href="/beta/nouveau">Signaler un bug</a>
</div>

<nav class="bt-filters" aria-label="Filtres">
  <div class="tabs" role="group" aria-label="État">
    <a href="<?= e($q(['etat' => null])) ?>" aria-pressed="<?= $req->get('etat') ? 'false' : 'true' ?>">Tous</a>
    <a href="<?= e($q(['etat' => 'ouverts'])) ?>" aria-pressed="<?= $req->get('etat') === 'ouverts' ? 'true' : 'false' ?>">Ouverts</a>
    <?php foreach (['corrige', 'ferme', 'rejete'] as $s): ?><a href="<?= e($q(['etat' => $s])) ?>" aria-pressed="<?= $req->get('etat') === $s ? 'true' : 'false' ?>"><?= e(B::STATUS[$s][0]) ?></a><?php endforeach; ?>
  </div>
  <form method="get" action="/beta" class="row">
    <?php if ($req->get('etat')): ?><input type="hidden" name="etat" value="<?= e((string) $req->get('etat')) ?>"><?php endif; ?>
    <select name="type" class="small" data-autosubmit aria-label="Type"><option value="">Tous les types</option><?php foreach (B::KINDS as $k => $l): ?><option value="<?= e($k) ?>"<?= $req->get('type') === $k ? ' selected' : '' ?>><?= e($l) ?></option><?php endforeach; ?></select>
    <select name="zone" class="small" data-autosubmit aria-label="Partie"><option value="">Toutes les parties</option><?php foreach (B::AREAS as $k => $l): ?><option value="<?= e($k) ?>"<?= $req->get('zone') === $k ? ' selected' : '' ?>><?= e($l) ?></option><?php endforeach; ?></select>
    <?php if ($admin): ?><label class="check small"><input type="checkbox" name="miens" value="1" data-autosubmit<?= $req->get('miens') === '1' ? ' checked' : '' ?>> les miens</label><?php endif; ?>
    <noscript><button type="submit" class="small">Filtrer</button></noscript>
  </form>
</nav>

<?php if (!$rows): ?>
<section class="card bt-empty"><h2>Rien pour l'instant</h2><p class="muted">Un bug, une idée, une question sur l'extension ou le site ? Chaque signalement est lu, et tu es prévenu par e-mail de son avancement.</p><p><a class="btn primary" href="/beta/nouveau">Signaler un bug</a></p></section>
<?php else: ?>
<section class="card">
  <div class="table-wrap"><table class="t bt-list">
    <thead><tr><th scope="col">Signalement</th><th scope="col" class="hide-sm">Partie</th><th scope="col">État</th><th scope="col" class="hide-sm">Version</th><th scope="col" class="num hide-sm">Mis à jour</th></tr></thead>
    <tbody>
    <?php foreach ($rows as $r): [$sl, $sc] = B::STATUS[$r['status']] ?? [$r['status'], '']; ?>
      <tr>
        <td><a href="/beta/<?= (int) $r['id'] ?>" class="bt-title"><span class="muted">#<?= (int) $r['id'] ?></span> <?= e($r['title']) ?></a>
          <div class="small muted"><span class="bt-kind k-<?= e($r['kind']) ?>"><?= e(B::KINDS[$r['kind']] ?? $r['kind']) ?></span>
            <?php if ($r['kind'] === 'bug'): ?><span class="bt-sev s-<?= e($r['severity']) ?>"><?= e(B::SEVERITY[$r['severity']] ?? '') ?></span><?php endif; ?>
            <?php if ($admin): ?> · <?= e($r['author']) ?><?php endif; ?><?php if ($r['comments']): ?> · 💬 <?= (int) $r['comments'] ?><?php endif; ?></div></td>
        <td class="hide-sm small"><?= e(B::AREAS[$r['area']] ?? $r['area']) ?></td>
        <td><span class="bt-status <?= e($sc) ?>"><?= e($sl) ?></span><?php if ($r['status'] === 'corrige' && $r['fixed_in']): ?><div class="small muted">en <?= e($r['fixed_in']) ?></div><?php endif; ?></td>
        <td class="hide-sm small"><?= e((string) $r['version']) ?></td>
        <td class="num hide-sm small"><?= e(dt($r['updated_at'], 'd/m H:i')) ?></td>
      </tr>
    <?php endforeach; ?>
    </tbody>
  </table></div>
</section>
<?php endif; ?>
