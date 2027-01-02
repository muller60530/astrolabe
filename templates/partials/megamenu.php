<?php
/**
 * Menu principal : quatre espaces (Univers, Outils, Mon espace, Réglages), chacun ouvre un panneau de tuiles.
 * Même plan que la fenêtre Radar de l'extension (Radar\Service\Catalog). Sans script : éléments <details>.
 */
use Radar\Service\Catalog;
use Radar\Service\Menus;
$isAdm = $user && !empty($user['is_admin']);
$tile = function (string $href, string $icon, string $label, string $desc, bool $off = false): string {
    return '<a class="mm-tile' . ($off ? ' menu-off' : '') . '" href="' . e($href) . '"' . ($off ? ' title="Masqué pour les visiteurs (Admin › Menus du site)"' : '') . '>'
        . '<span class="mm-ic">' . Catalog::svg($icon, 18) . '</span><span class="mm-tx"><b>' . e($label) . '</b><small>' . e($desc) . '</small></span></a>';
};
$b = $universe ? ub($universe) : null;
$uniItems = [];
if ($b) {
    foreach (Catalog::UNIVERS as [$k, $l, $d, $ic, $path]) {
        $on = Menus::on($k);
        if (!$on && !$isAdm) continue;
        $uniItems[] = $tile(str_replace('{u}', $b, $path), $ic, $l, $d, !$on);
    }
}
$tools = Menus::on('outils') || $isAdm ? Catalog::tools($universe ? (int) $universe['id'] : null, $isAdm) : [];
?>
<div class="mm">
  <details class="mm-d">
    <summary><?= Catalog::svg('planet', 16) ?><span>Univers</span></summary>
    <div class="mm-panel">
      <?php if ($b): ?>
        <div class="mm-head"><strong><?= e($universe['name'] ?? '') ?></strong><a href="<?= e($b) ?>">Accueil de l'univers →</a></div>
        <div class="mm-grid"><?= implode('', $uniItems) ?></div>
      <?php endif; ?>
      <div class="mm-foot"><a href="/univers"><?= Catalog::svg('list', 14) ?> <?= $b ? 'Changer d\'univers' : 'Choisir un univers' ?></a><a href="/serveurs">Serveurs</a></div>
    </div>
  </details>
  <?php if ($tools): ?>
  <details class="mm-d">
    <summary><?= Catalog::svg('tools', 16) ?><span>Outils</span></summary>
    <div class="mm-panel mm-wide">
      <div class="mm-cols">
        <?php foreach ($tools as $theme => $list): ?>
        <div class="mm-col"><div class="mm-theme"><?= e($theme) ?></div>
          <?php foreach ($list as [$k, $l, $d, $ic, $href]): ?><?= $tile($href, $ic, $l, mb_strimwidth($d, 0, 70, '…'), !Menus::toolOn($k)) ?><?php endforeach; ?>
        </div>
        <?php endforeach; ?>
      </div>
      <div class="mm-foot"><a href="/outils<?= $universe ? '?u=' . (int) $universe['id'] : '' ?>">Tous les outils →</a></div>
    </div>
  </details>
  <?php endif; ?>
  <details class="mm-d">
    <summary><?= Catalog::svg('user', 16) ?><span>Mon espace</span></summary>
    <div class="mm-panel">
      <?php if (!$user): ?><div class="mm-head"><span class="muted small">Connecte-toi pour retrouver ton suivi et tes simulations.</span><a class="btn small primary" href="/connexion">Se connecter</a></div><?php endif; ?>
      <div class="mm-grid">
        <?php foreach (Catalog::ESPACE as [$k, $l, $d, $ic, $href]): if ($k === 'espaces' && !Menus::on('espaces') && !$isAdm) continue; ?><?= $tile($href, $ic, $l, $d) ?><?php endforeach; ?>
      </div>
    </div>
  </details>
  <details class="mm-d">
    <summary><?= Catalog::svg('gear', 16) ?><span>Réglages</span></summary>
    <div class="mm-panel">
      <div class="mm-grid">
        <?php foreach (Catalog::REGLAGES as [$k, $l, $d, $ic, $href]): ?><?= $tile($user ? $href : '/connexion', $ic, $l, $d) ?><?php endforeach; ?>
      </div>
      <div class="mm-foot">
        <?php if ($user && \Radar\Controller\BetaController::allowed($user)): ?><a href="/beta">Bêta</a><?php endif; ?>
        <?php if ($isAdm): ?><a href="/admin">Administration</a><?php endif; ?>
        <a href="/mentions">Mentions et données</a>
      </div>
    </div>
  </details>
</div>
