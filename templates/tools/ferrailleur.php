<?php use Radar\Core\View; ?>
<?= View::partial('tools/_head', ['tool' => $tool, 'u' => $u]) ?>
<div class="sim-radar" data-scrap-inline></div>
<p class="muted small">Dans le jeu, l'extension ouvre ce ferrailleur par-dessus la page (Alt + F, ou bouton « ♻ Ferrailleur ») avec la flotte, les défenses et les hangars de chaque planète. Ici, ouvre-le depuis l'extension pour les reprendre, ou utilise la saisie libre. Rien n'est envoyé au serveur.</p>
<script src="<?= asset('js/calc.js') ?>" defer></script>
<script src="<?= asset('js/shipicons.js') ?>" defer></script>
<script src="<?= asset('js/scrapsim.js') ?>" defer></script>
<script src="<?= asset('js/scrap.js') ?>" defer></script>
