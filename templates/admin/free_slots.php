<?php
/** @var array $unis @var ?array $u @var int $pos @var int $g @var int $from @var int $to @var array $rows @var int $total @var string $tri */
$q = fn (array $over) => '/admin/positions-libres?' . http_build_query(array_merge(['univers' => $u['id'] ?? '', 'position' => $pos, 'galaxie' => $g ?: '', 'de' => $from, 'a' => $to, 'tri' => $tri], $over));
$gx = fn (int $gg, int $ss) => 'https://' . ($u['host'] ?? '') . '/game/index.php?page=ingame&component=galaxy&galaxy=' . $gg . '&system=' . $ss;
?>
<style>
.fs-form { display: flex; flex-wrap: wrap; gap: 10px; align-items: flex-end; }
.fs-form .field { min-width: 110px; }
.fs-form .field.wide { min-width: 220px; }
.fs-sum { display: flex; flex-wrap: wrap; gap: 8px 18px; align-items: baseline; margin: 4px 0 12px; }
.fs-sum b { font-size: 22px; }
.fs-gal { margin-top: 14px; }
.fs-gal h3 { font-size: 15px; margin: 0 0 8px; }
.fs-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.fs-chip { display: inline-flex; flex-direction: column; align-items: center; min-width: 58px; padding: 5px 8px; border-radius: 8px; background: rgba(255,255,255,.04); border: 1px solid rgba(255,255,255,.08); text-decoration: none; color: inherit; line-height: 1.2; }
.fs-chip:hover { border-color: #f5b544; background: rgba(245,181,68,.08); }
.fs-chip b { font-size: 14px; }
.fs-chip small { font-size: 10.5px; color: var(--muted, #8ea3b8); }
.fs-chip.fresh { border-color: rgba(110,214,150,.5); }
.fs-chip.calm small { color: #6ed696; }
</style>
<div class="admin-layout">
<?= \Radar\Core\View::partial('admin/_side', ['active' => 'positions']) ?>
<div class="admin-main">
  <div class="head"><div><h1>Positions libres</h1>
    <div class="meta"><span>Systèmes où aucune planète connue n'occupe la position choisie</span></div></div></div>

  <section class="card">
    <form method="get" action="/admin/positions-libres" class="fs-form">
      <label class="field wide"><span>Univers</span><select name="univers" required>
        <option value="">Choisir…</option>
        <?php foreach ($unis as $x): ?><option value="<?= (int) $x['id'] ?>"<?= $u && (int) $u['id'] === (int) $x['id'] ? ' selected' : '' ?>><?= e(strtoupper((string) $x['community']) . ' · ' . $x['name']) ?></option><?php endforeach; ?>
      </select></label>
      <label class="field"><span>Position</span><select name="position"><?php for ($i = 1; $i <= 15; $i++): ?><option value="<?= $i ?>"<?= $i === $pos ? ' selected' : '' ?>><?= $i ?></option><?php endfor; ?></select></label>
      <label class="field"><span>Galaxie</span><select name="galaxie"><option value="">Toutes</option><?php for ($i = 1; $i <= (int) ($u['galaxies'] ?? 9); $i++): ?><option value="<?= $i ?>"<?= $i === $g ? ' selected' : '' ?>><?= $i ?></option><?php endfor; ?></select></label>
      <label class="field"><span>Système de</span><input type="number" name="de" min="1" max="999" value="<?= (int) $from ?>"></label>
      <label class="field"><span>à</span><input type="number" name="a" min="1" max="999" value="<?= $to ? (int) $to : '' ?>" placeholder="<?= (int) ($u['systems'] ?? 499) ?>"></label>
      <label class="field"><span>Tri</span><select name="tri">
        <option value="">Galaxie, système</option>
        <option value="calme"<?= $tri === 'calme' ? ' selected' : '' ?>>Systèmes les moins peuplés</option>
        <option value="vu"<?= $tri === 'vu' ? ' selected' : '' ?>>Vus le plus récemment</option>
      </select></label>
      <button type="submit" class="primary">Chercher</button>
    </form>
  </section>

  <?php if ($u): ?>
  <section class="card">
    <div class="fs-sum"><b><?= nf($total) ?></b><span>système(s) avec la position <?= (int) $pos ?> libre</span>
      <span class="muted small">carte publique du <?= e($u['map_at'] ? dt((string) $u['map_at'], 'd/m/Y') : '—') ?> · chaque case ouvre le système dans le jeu</span>
      <?php if ($total > count($rows)): ?><span class="muted small">(<?= nf(count($rows)) ?> premiers affichés : resserre la recherche)</span><?php endif; ?></div>
    <p class="muted small">Sous chaque système : nombre de planètes, et date de dernière vue par l'extension (contour vert : moins de 7 jours). Vérifie toujours la case dans le jeu avant de coloniser : une colonie récente peut manquer, et une planète abandonnée peut bloquer la place un moment.</p>
    <?php if (!$rows): ?><p class="muted">Aucune position libre trouvée avec ces critères.</p><?php endif; ?>
    <?php $byG = []; foreach ($rows as $r) { $byG[$tri === '' ? (int) $r['g'] : 0][] = $r; } ?>
    <?php foreach ($byG as $gg => $list): ?>
    <div class="fs-gal">
      <?php if ($tri === ''): ?><h3>Galaxie <?= (int) $gg ?> <span class="muted small">· <?= nf(count($list)) ?></span></h3><?php endif; ?>
      <div class="fs-chips">
        <?php foreach ($list as $r): $fresh = $r['seen'] && strtotime((string) $r['seen']) > time() - 7 * 86400; ?>
        <a class="fs-chip<?= $fresh ? ' fresh' : '' ?><?= (int) $r['planets'] <= 3 ? ' calm' : '' ?>" href="<?= e($gx((int) $r['g'], (int) $r['s'])) ?>" target="_blank" rel="noopener"
           title="<?= e('[' . $r['g'] . ':' . $r['s'] . ':' . $pos . '] · ' . (int) $r['planets'] . ' planète(s) dans le système' . ($r['seen'] ? ' · vu le ' . dt((string) $r['seen'], 'd/m/Y H:i') : ' · pas encore vu par l\'extension')) ?>">
          <b><?= (int) $r['g'] ?>:<?= (int) $r['s'] ?></b><small><?= (int) $r['planets'] ?> pl.<?= $r['seen'] ? ' · ' . e(dt((string) $r['seen'], 'd/m')) : '' ?></small>
        </a>
        <?php endforeach; ?>
      </div>
    </div>
    <?php endforeach; ?>
  </section>
  <?php endif; ?>
</div>
</div>
