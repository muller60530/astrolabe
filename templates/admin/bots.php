<?php
/** @var array<int,string> $unis @var array $rows @var ?array $live @var ?string $liveErr @var ?array $gw @var array $counts */
$present = $live === null ? null : count($live);
$linked = count(array_filter($rows, fn ($r) => $r['links']));
$orphan = count(array_filter($rows, fn ($r) => !$r['links']));
$gone = count(array_filter($rows, fn ($r) => $r['links'] && $r['present'] === false));
$when = function ($t): string {
    if (!$t) {
        return '—';
    }
    $ts = is_numeric($t) ? (int) $t : strtotime((string) $t);
    return $ts ? (new DateTimeImmutable('@' . $ts))->setTimezone(new DateTimeZone('Europe/Paris'))->format('d/m H:i') : '—';
};
$keysTxt = function (array $keys): string {
    $one = function ($v): string {
        if ($v === 'off') {
            return 'coupé';
        }
        if (is_array($v)) {
            return count($v) . ' salon' . (count($v) > 1 ? 's' : '');
        }
        return 'partout';
    };
    return 'espionnage ' . $one($keys['spy'] ?? 'all') . ' · combat ' . $one($keys['combat'] ?? 'all');
};
asort($unis);
$uniOpts = function (int $sel = 0) use ($unis): string {
    $h = '<option value="">Choisir l\'univers…</option>';
    foreach ($unis as $id => $nm) {
        $h .= '<option value="' . (int) $id . '"' . ($id === $sel ? ' selected' : '') . '>' . e($nm) . '</option>';
    }
    return $h;
};
$icon = fn (array $r) => !empty($r['live']['icon']) ? 'https://cdn.discordapp.com/icons/' . rawurlencode($r['id']) . '/' . rawurlencode($r['live']['icon']) . '.png?size=64' : '';
?>
<style>
.bt-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; margin-bottom: 14px; }
.bt-kpi { padding: 12px 14px; border-radius: 12px; background: rgba(255,255,255,.04); border: 1px solid rgba(255,255,255,.08); }
.bt-kpi b { display: block; font-size: 24px; line-height: 1.1; }
.bt-kpi span { font-size: 12px; color: var(--muted, #8ea3b8); }
.bt-kpi.warn b { color: #f5b544; }
.bt-gw { display: flex; flex-wrap: wrap; gap: 6px 14px; align-items: center; font-size: 13px; margin-bottom: 14px; }
.bt-dot { width: 9px; height: 9px; border-radius: 50%; display: inline-block; margin-right: 6px; background: #8ea3b8; }
.bt-dot.ok { background: #6ed696; } .bt-dot.ko { background: #ef6b6b; } .bt-dot.mid { background: #f5b544; }
.bt-list { display: grid; gap: 10px; }
.bt-g { border-radius: 12px; background: rgba(255,255,255,.03); border: 1px solid rgba(255,255,255,.08); overflow: hidden; }
.bt-g.gone { border-color: rgba(239,107,107,.45); }
.bt-gh { display: flex; align-items: center; gap: 12px; padding: 10px 14px; flex-wrap: wrap; }
.bt-ic { width: 38px; height: 38px; border-radius: 10px; background: #5865f2; display: grid; place-items: center; font-weight: 700; color: #fff; flex: none; overflow: hidden; }
.bt-ic img { width: 100%; height: 100%; object-fit: cover; }
.bt-gn { flex: 1; min-width: 180px; }
.bt-gn b { font-size: 15px; }
.bt-gn small { display: block; color: var(--muted, #8ea3b8); font-size: 11.5px; }
.bt-tag { font-size: 11.5px; padding: 3px 8px; border-radius: 999px; background: rgba(255,255,255,.06); white-space: nowrap; }
.bt-tag.ok { background: rgba(110,214,150,.14); color: #6ed696; }
.bt-tag.ko { background: rgba(239,107,107,.14); color: #ef6b6b; }
.bt-tag.mid { background: rgba(245,181,68,.14); color: #f5b544; }
.bt-t { width: 100%; border-collapse: collapse; font-size: 13px; }
.bt-t th, .bt-t td { text-align: left; padding: 7px 14px; border-top: 1px solid rgba(255,255,255,.06); vertical-align: top; }
.bt-t th { font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: .04em; color: var(--muted, #8ea3b8); }
.bt-t small { display: block; color: var(--muted, #8ea3b8); font-size: 11.5px; }
.bt-err { color: #ef6b6b; }
.bt-filter { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 10px; }
.bt-filter input { flex: 1; min-width: 200px; }
.bt-act { position: relative; }
.bt-act summary { cursor: pointer; list-style: none; font-size: 12.5px; padding: 4px 10px; border-radius: 8px; background: rgba(255,255,255,.06); display: inline-block; white-space: nowrap; }
.bt-act summary::-webkit-details-marker { display: none; }
.bt-act[open] summary { background: rgba(245,181,68,.16); color: #f5b544; }
.bt-pop { margin-top: 8px; display: grid; gap: 8px; min-width: 240px; }
.bt-pop form { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; padding: 8px; border-radius: 8px; background: rgba(0,0,0,.18); }
.bt-pop form > span { width: 100%; font-size: 11.5px; color: var(--muted, #8ea3b8); }
.bt-pop select, .bt-pop input[type=text] { flex: 1; min-width: 150px; }
.bt-pop button { font-size: 12.5px; }
.bt-pop .danger { color: #ef6b6b; }
.bt-gtools { padding: 0 14px 12px; }
@media (max-width: 760px) { .bt-t thead { display: none; } .bt-t tr { display: block; border-top: 1px solid rgba(255,255,255,.06); } .bt-t td { display: block; border: 0; padding: 4px 14px; } .bt-t td:first-child { padding-top: 8px; } }
</style>
<div class="admin-layout">
<?= \Radar\Core\View::partial('admin/_side', ['active' => 'bots']) ?>
<div class="admin-main">
  <div class="head"><div><h1>Bots Discord branchés</h1>
    <div class="meta"><span>Serveurs Discord où le bot est installé, univers reliés et propriétaires</span></div></div></div>

  <div class="bt-kpis">
    <div class="bt-kpi"><b><?= $present === null ? '—' : nf($present) ?></b><span>serveurs où le bot est présent</span></div>
    <div class="bt-kpi"><b><?= nf($linked) ?></b><span>serveurs reliés à un compte du site</span></div>
    <div class="bt-kpi"><b><?= nf($counts['digest']) ?></b><span>résumés d'univers programmés</span></div>
    <div class="bt-kpi"><b><?= nf($counts['universes']) ?></b><span>univers couverts par un résumé</span></div>
    <?php if ($orphan): ?><div class="bt-kpi warn"><b><?= nf($orphan) ?></b><span>serveurs sans réglage sur le site</span></div><?php endif; ?>
    <?php if ($gone): ?><div class="bt-kpi warn"><b><?= nf($gone) ?></b><span>réglages dont le bot a été retiré</span></div><?php endif; ?>
  </div>

  <div class="bt-gw">
    <?php $st = (string) ($gw['state'] ?? ''); $cls = $st === 'ready' ? 'ok' : ($st === 'error' ? 'ko' : 'mid'); ?>
    <span><i class="bt-dot <?= $gw ? $cls : '' ?>"></i>Clés collées dans les salons :
      <?= $gw ? e($st === 'ready' ? 'connecté' . (!empty($gw['partial']) ? ' (sans lecture des messages)' : '') : ($st === 'error' ? 'erreur' : ($st ?: 'inconnu'))) : 'jamais lancé' ?>
      <?= !empty($gw['reason']) ? ' — ' . e((string) $gw['reason']) : '' ?> · <?= $when($gw['at'] ?? null) ?></span>
    <?php if ($liveErr || ($live === null && \Radar\Service\Discord::botEnabled())): ?><span class="bt-err">Liste Discord indisponible<?= $liveErr ? ' : ' . e($liveErr) : '' ?></span><?php endif; ?>
    <?php if (!\Radar\Service\Discord::botEnabled()): ?><span class="bt-err">Bot non configuré (<a href="/admin#discord">réglages</a>)</span><?php endif; ?>
  </div>

  <?php if (!$rows): ?>
    <section class="card"><p class="muted">Aucun serveur Discord pour l'instant.</p></section>
  <?php else: ?>
  <div class="bt-filter"><input type="search" id="bt-q" placeholder="Filtrer : serveur, univers, joueur, e-mail…" aria-label="Filtrer"></div>
  <div class="bt-list" id="bt-list">
  <?php foreach ($rows as $r):
      $gone1 = $r['links'] && $r['present'] === false;
      $txt = mb_strtolower($r['name'] . ' ' . $r['id'] . ' ' . implode(' ', array_map(fn ($l) => $l['universe'] . ' ' . ($l['owner']['player'] ?? '') . ' ' . ($l['owner']['display_name'] ?? '') . ' ' . ($l['owner']['email'] ?? ''), $r['links']))); ?>
    <article class="bt-g<?= $gone1 ? ' gone' : '' ?>" data-q="<?= e($txt) ?>">
      <div class="bt-gh">
        <div class="bt-ic"><?php if ($icon($r)): ?><img src="<?= e($icon($r)) ?>" alt="" loading="lazy"><?php else: ?><?= e(mb_strtoupper(mb_substr($r['name'] ?: '?', 0, 1))) ?><?php endif; ?></div>
        <div class="bt-gn"><b><?= e($r['name'] ?: 'Serveur sans nom') ?></b><small translate="no">ID <?= e($r['id']) ?></small></div>
        <?php if (isset($r['live']['members'])): ?><span class="bt-tag"><?= nf((int) $r['live']['members']) ?> membres<?= isset($r['live']['online']) ? ' · ' . nf((int) $r['live']['online']) . ' en ligne' : '' ?></span><?php endif; ?>
        <?php if ($r['present'] === true): ?><span class="bt-tag ok">bot présent</span><?php elseif ($r['present'] === false): ?><span class="bt-tag ko">bot retiré</span><?php endif; ?>
        <?php if (!$r['links']): ?><span class="bt-tag mid">aucun réglage sur le site</span><?php endif; ?>
      </div>
      <?php if ($r['links']): ?>
      <table class="bt-t">
        <thead><tr><th>Usage</th><th>Univers</th><th>Propriétaire</th><th>Détail</th><th></th></tr></thead>
        <tbody>
        <?php foreach ($r['links'] as $l): $o = $l['owner']; $d = $l['detail']; ?>
          <tr>
            <td><?= e($l['type']) ?></td>
            <td><?= e($l['universe'] ?: '—') ?></td>
            <td><?php if (!empty($o['player'])): ?><b><?= e($o['player']) ?></b><?php endif; ?>
              <small><?= e(($o['display_name'] ?? '') ?: ($o['email'] ?? '') ?: ('compte #' . (int) $o['id'])) ?><?= !empty($o['email']) && ($o['display_name'] ?? '') !== '' ? ' · ' . e((string) $o['email']) : '' ?></small>
              <small>dernière connexion <?= $when($o['last_login'] ?? null) ?></small></td>
            <td><?php if (isset($d['hour'])): ?>
                <?= (int) $d['hour'] ?> h · <?= (int) $d['routes'] ?> rubrique<?= $d['routes'] > 1 ? 's' : '' ?> dans <?= (int) $d['channels'] ?> salon<?= $d['channels'] > 1 ? 's' : '' ?>
                <small>dernier envoi <?= $when($d['sent_at']) ?></small>
                <small><?= e($keysTxt($d['keys'])) ?></small>
                <?php $lv = $d['live'] ?? null; ?><small>galaxie en direct : <?= $lv && $lv['routes'] ? count($lv['routes']) . ' type(s) dans ' . count(array_unique($lv['routes'])) . ' salon(s)' . ($lv['tags'] ? ' · ' . e(implode(' ', $lv['tags'])) : '') . ' · dernier envoi ' . $when($lv['sent_at']) : 'coupée' ?></small>
                <?php if (!empty($lv['error'])): ?><small class="bt-err">direct : <?= e((string) $lv['error']) ?></small><?php endif; ?>
                <?php if (!empty($d['error'])): ?><small class="bt-err"><?= e(is_array($d['error']) ? json_encode($d['error'], JSON_UNESCAPED_UNICODE) : (string) $d['error']) ?></small><?php endif; ?>
              <?php elseif (!empty($d['channel'])): ?>salon #<?= e($d['channel']) ?><?php else: ?>—<?php endif; ?></td>
            <td><details class="bt-act"><summary>Corriger</summary><div class="bt-pop">
              <?php if (($l['kind'] ?? '') === 'resume'): ?>
                <a class="btn small primary" href="/admin/bots/regler?cle=<?= e(rawurlencode($l['id'])) ?>">Régler salons, heure, univers, propriétaire</a>
                <form method="post" action="/admin/bots"><?= csrf_field() ?><input type="hidden" name="cle" value="<?= e($l['id']) ?>">
                  <button class="danger" name="action" value="resume-supprimer" onclick="return confirm('Arrêter ce résumé ?')">Arrêter ce résumé</button></form>
              <?php elseif (($l['kind'] ?? '') === 'canal'): ?>
                <form method="post" action="/admin/bots"><?= csrf_field() ?><input type="hidden" name="canal" value="<?= (int) $l['id'] ?>">
                  <span>Installé pour son compte par erreur ? Le transformer en résumé d'univers (même salon)</span>
                  <select name="univers" required><?= $uniOpts() ?></select>
                  <label class="small"><input type="checkbox" name="garder" value="1"> garder aussi le canal du compte</label>
                  <button class="primary" name="action" value="canal-vers-resume">Transformer</button></form>
                <form method="post" action="/admin/bots"><?= csrf_field() ?><input type="hidden" name="canal" value="<?= (int) $l['id'] ?>">
                  <span>Donner ce canal à un autre compte</span>
                  <input type="text" name="proprietaire" placeholder="e-mail ou n° de compte" required>
                  <button name="action" value="canal-proprio">Changer</button></form>
                <form method="post" action="/admin/bots"><?= csrf_field() ?><input type="hidden" name="canal" value="<?= (int) $l['id'] ?>">
                  <button class="danger" name="action" value="canal-supprimer" onclick="return confirm('Supprimer ce canal du compte ?')">Supprimer ce canal</button></form>
              <?php elseif (($l['kind'] ?? '') === 'espace'): ?>
                <form method="post" action="/admin/bots"><?= csrf_field() ?><input type="hidden" name="espace" value="<?= (int) $l['id'] ?>">
                  <button class="danger" name="action" value="espace-detacher" onclick="return confirm('Détacher cet espace de Discord ?')">Détacher l'espace</button></form>
              <?php endif; ?>
            </div></details></td>
          </tr>
        <?php endforeach; ?>
        </tbody>
      </table>
      <?php endif; ?>
      <div class="bt-gtools"><details class="bt-act"><summary>Ce serveur…</summary><div class="bt-pop">
        <form method="post" action="/admin/bots"><?= csrf_field() ?><input type="hidden" name="serveur" value="<?= e($r['id']) ?>"><input type="hidden" name="nom" value="<?= e($r['name']) ?>">
          <span>Ajouter le résumé quotidien d'un univers sur ce serveur</span>
          <select name="univers" required><?= $uniOpts() ?></select>
          <input type="text" name="proprietaire" placeholder="propriétaire : e-mail ou n° (sinon toi)">
          <button class="primary" name="action" value="serveur-resume">Créer puis régler</button></form>
        <?php if ($r['present'] !== false): ?>
        <form method="post" action="/admin/bots"><?= csrf_field() ?><input type="hidden" name="serveur" value="<?= e($r['id']) ?>">
          <label class="small"><input type="checkbox" name="nettoyer" value="1" checked> supprimer aussi ses réglages sur le site</label>
          <button class="danger" name="action" value="serveur-quitter" onclick="return confirm('Retirer le bot de ce serveur Discord ?')">Retirer le bot du serveur</button></form>
        <?php endif; ?>
      </div></details></div>
    </article>
  <?php endforeach; ?>
  </div>
  <script>
  (() => { const q = document.getElementById('bt-q'); if (!q) return;
    q.addEventListener('input', () => { const v = q.value.trim().toLowerCase();
      document.querySelectorAll('#bt-list .bt-g').forEach((g) => { g.hidden = v !== '' && !g.dataset.q.includes(v); }); }); })();
  </script>
  <?php endif; ?>
</div>
</div>
