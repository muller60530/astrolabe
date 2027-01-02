<?php
declare(strict_types=1);

use Radar\Controller\AccountController as Acc;
use Radar\Controller\AdminController as Admin;
use Radar\Controller\ApiController as Api;
use Radar\Controller\AuthController as Auth;
use Radar\Controller\DiscordBotController as DBot;
use Radar\Controller\PublicController as Pub;
use Radar\Controller\SpaceController as Space;
use Radar\Controller\ToolsController as Tools;
use Radar\Controller\TrackingController as Track;
use Radar\Controller\WebhookController as Hook;
use Radar\Core\Router;

$r = new Router();
$id = '{id:\d+}';
$u = '/u/{uid:\d+}';

// Site public
$r->get('/', [Pub::class, 'home']);
$r->get('/univers', [Pub::class, 'universes']);
// Anciennes adresses /u/123/… : redirigées vers les adresses lisibles (/fr/dawn/…).
$r->get('/u/{uid:\d+}', [Pub::class, 'legacy']);
$r->get('/u/{uid:\d+}/{rest:.+}', [Pub::class, 'legacy']);
$r->post("$u/surveiller", [Acc::class, 'toggleWatch']);
$r->get('/serveurs', [Pub::class, 'servers']);
$r->get('/rapports', [Pub::class, 'reports']);
$r->get('/r/{pid:[A-Za-z0-9_-]+}', [Pub::class, 'report']);
$r->get('/r/{pid:[A-Za-z0-9_-]+}/image.png', [Pub::class, 'reportImage']);
$r->get('/statut', [Pub::class, 'status']);
$r->get('/mentions', [Pub::class, 'legal']);
$r->get('/extension', [\Radar\Controller\ExtensionController::class, 'index']);
$r->get('/extension/guide', [\Radar\Controller\ExtensionController::class, 'guide']);
$r->get('/extension/version', [\Radar\Controller\ExtensionController::class, 'version']);
$r->get('/extension/telecharger/{flavor:[a-z-]+}', [\Radar\Controller\ExtensionController::class, 'file']);
$r->get('/extension/complete/{flavor:[a-z]+}', [\Radar\Controller\ExtensionController::class, 'fileFull']);
$r->post('/admin/comptes/complete', [Admin::class, 'accountsFull']);
$r->get('/admin/comptes/fusionner', [Admin::class, 'accountsMerge']);
$r->post('/admin/comptes/fusionner', [Admin::class, 'accountsMergeDo']);
$r->get('/admin/version-complete', [Admin::class, 'fullExt']);
$r->get('/admin/version-complete/apercu', [Admin::class, 'fullExtPreview']);
$r->post('/admin/version-complete', [Admin::class, 'fullExtNotify']);
$r->post('/admin/comptes/jeton', [Admin::class, 'accountsToken']);
$r->get('/extension/acces', [\Radar\Controller\ExtensionController::class, 'access']);
$r->get('/extension/acces/{flavor:[a-z-]+}', [\Radar\Controller\ExtensionController::class, 'accessFile']);
$r->get('/toolkit', [\Radar\Controller\ToolkitController::class, 'show']);
$r->post('/toolkit', [\Radar\Controller\ToolkitController::class, 'signup']);
$r->get('/toolkit/confirmer/{token}', [\Radar\Controller\ToolkitController::class, 'confirm']);
$r->get('/toolkit/desinscription/{token}', [\Radar\Controller\ToolkitController::class, 'unsubscribe']);
$r->get('/admin/toolkit.csv', [\Radar\Controller\ToolkitController::class, 'export']);
$r->post('/admin/beta', [\Radar\Controller\ToolkitController::class, 'betaDecide']);
$r->get('/beta', [\Radar\Controller\BetaController::class, 'index']);
$r->get('/beta/nouveau', [\Radar\Controller\BetaController::class, 'create']);
$r->post('/beta', [\Radar\Controller\BetaController::class, 'store']);
$r->get('/beta/fichier/{id}', [\Radar\Controller\BetaController::class, 'file']);
$r->get('/beta/{id}', [\Radar\Controller\BetaController::class, 'show']);
$r->post('/beta/{id}/message', [\Radar\Controller\BetaController::class, 'comment']);

// Dictionnaire de traduction pour le navigateur
$r->get('/i18n.js', function (\Radar\Core\Request $q) {
    $lang = isset(\Radar\Core\I18n::LANGS[(string) $q->get('lang')]) ? (string) $q->get('lang') : \Radar\Core\I18n::locale($q);
    return new \Radar\Core\Response(\Radar\Core\I18n::js($lang), 200, ['Content-Type' => 'application/javascript; charset=utf-8', 'Cache-Control' => 'public, max-age=86400']);
});

// Outils
$r->get('/outils', [Tools::class, 'index']);
$r->get('/outils/{tool:[a-z-]+}', [Tools::class, 'tool']);

// Connexion
$r->get('/connexion', [Auth::class, 'form']);
$r->post('/connexion', [Auth::class, 'send']);
$r->get('/connexion/lien', [Auth::class, 'link']);
$r->post('/connexion/lien', [Auth::class, 'linkConfirm']);
$r->get('/connexion/discord', [Auth::class, 'discord']);
$r->get('/connexion/discord/retour', [Auth::class, 'discordCallback']);
$r->post('/deconnexion', [Auth::class, 'logout']);

// Compte
$r->get('/compte', [Acc::class, 'show']);
$r->get('/compte/simulations', [Acc::class, 'simulations']);
$r->post('/compte/simulations', [Acc::class, 'simulations']);
$r->get('/compte/suivi', [Track::class, 'show']);
$r->post('/compte/suivi/partage', [\Radar\Controller\TrackingController::class, 'share']);
$r->post('/compte/suivi/orion-lien', [\Radar\Controller\TrackingController::class, 'orionLink']);
$r->get('/compte/suivi/combats-orion.json', [\Radar\Controller\TrackingController::class, 'orionCombatsExport']);
$r->get('/compte/suivi/sauvegarde.json', [\Radar\Controller\TrackingController::class, 'backupExport']);
$r->get('/orion/{token:[a-f0-9]+}', [\Radar\Controller\TrackingController::class, 'orionPage']);
$r->get('/orion/{token:[a-f0-9]+}/image.png', [\Radar\Controller\TrackingController::class, 'orionImage']);
$r->get('/partage/{token}', [\Radar\Controller\TrackingController::class, 'shared']);
$r->get('/compte/suivi/rapport/{id:\d+}', [Track::class, 'report']);
$r->post('/compte/profil', [Acc::class, 'updateProfile']);
$r->post('/compte/canaux', [Acc::class, 'addChannel']);
$r->post("/compte/canaux/$id/tester", [Acc::class, 'testChannel']);
$r->post("/compte/canaux/$id/supprimer", [Acc::class, 'deleteChannel']);
$r->post("/compte/surveillance/$id", [Acc::class, 'updateWatch']);
$r->post('/compte/jetons', [Acc::class, 'createToken']);
$r->post("/compte/jetons/$id/supprimer", [Acc::class, 'deleteToken']);
$r->post('/compte/supprimer', [Acc::class, 'delete']);

// Espaces alliance
$r->get('/espaces', [Space::class, 'index']);
$r->post('/espaces', [Space::class, 'create']);
$r->post('/espaces/rejoindre', [Space::class, 'join']);
$r->get("/espaces/$id", [Space::class, 'show']);
$r->post("/espaces/$id/cibles", [Space::class, 'addTarget']);
$r->post("/espaces/$id/cibles/{tid:\d+}", [Space::class, 'targetAction']);
$r->post("/espaces/$id/objectifs", [Space::class, 'addObjective']);
$r->post("/espaces/$id/objectifs/{oid:\d+}/supprimer", [Space::class, 'deleteObjective']);
$r->post("/espaces/$id/reglages", [Space::class, 'settings']);
$r->post("/espaces/$id/quitter", [Space::class, 'leave']);

// Administration
$r->get('/admin', [Admin::class, 'index']);
$r->get('/admin/audience', [Admin::class, 'audience']);
$r->get('/admin/positions-libres', [Admin::class, 'freeSlots']);
$r->get('/admin/bots', [Admin::class, 'bots']);
$r->post('/admin/bots', [Admin::class, 'botsSave']);
$r->get('/admin/bots/regler', [Admin::class, 'botsSettings']);
$r->post('/admin/bots/regler', [Admin::class, 'botsSettings']);
$r->get('/admin/comptes', [Admin::class, 'accounts']);
$r->get('/admin/comptes.csv', [Admin::class, 'accountsCsv']);
$r->post('/admin/comptes/beta', [Admin::class, 'accountBeta']);
$r->post('/admin/doublons', [Admin::class, 'duplicatesClean']);
$r->post('/admin/univers', [Admin::class, 'universe']);
$r->post('/admin/pays', [Admin::class, 'communities']);
$r->post('/admin/menus', [Admin::class, 'menus']);
$r->post('/admin/discord', [Admin::class, 'discord']);

// API v1
$r->get('/api/v1/universes', [Api::class, 'universes']);
$r->get('/api/v1/universe', [Api::class, 'universeByHost']);
$r->get('/api/v1/planetes-joueur', [Api::class, 'playerPlanetsAt']);
$r->get('/api/v1/orion-danger', [Api::class, 'orionDanger']);
$r->get("/api/v1$u/search", [Api::class, 'search']);
$r->get("/api/v1$u/players/$id", [Api::class, 'player']);
$r->get("/api/v1$u/players/$id/series", [Api::class, 'series']);
$r->get("/api/v1$u/alliances/$id/series", [Api::class, 'series']);
$r->get("/api/v1$u/galaxy/{g:\d+}", [Api::class, 'galaxy']);
$r->get("/api/v1$u/ranking", [Api::class, 'ranking']);
$r->get("/api/v1$u/events", [Api::class, 'events']);
$r->get("/api/v1$u/coords", [Api::class, 'byCoords']);
$r->get("/api/v1$u/radar", [Api::class, 'radar']);
$r->get('/api/v1/me', [Api::class, 'whoami']);
$r->get('/api/v1/me/notifications', [Api::class, 'notifications']);
$r->post('/api/v1/me/webpush', [Acc::class, 'webpush']);
$r->get('/api/v1/me/journal', [Api::class, 'journalList']);
$r->get('/api/v1/me/dashboard', [Api::class, 'dashboard']);
$r->get('/api/v1/me/sims', [Api::class, 'sims']);
$r->post('/api/v1/me/sims', [Api::class, 'sims']);
$r->get('/api/v1/simulation', [Api::class, 'simShared']);
$r->post('/api/v1/me/journal', [Api::class, 'journalPush']);
$r->post('/api/v1/me/planets', [Api::class, 'planetsPush']);
$r->post('/api/v1/me/embed', [Api::class, 'embedLink']);
$r->post('/api/v1/me/occupied', [Api::class, 'occupied']);
$r->post('/api/v1/me/attack-relay', [Api::class, 'attackRelay']);
$r->post('/api/v1/me/infocompte', [Api::class, 'infoComptePush']);
$r->post('/api/v1/me/galaxy', [Api::class, 'galaxyPush']);
$r->get("/api/v1/spaces/$id/targets", [Api::class, 'spaceTargets']);
$r->get("/api/v1/spaces/$id/anomalies", [Api::class, 'spaceAnomalies']);
$r->post("/api/v1/spaces/$id/anomalies", [Api::class, 'spaceAnomaliesPush']);
$r->get("/api/v1/spaces/$id/nospy", [Api::class, 'spaceNoSpy']);
$r->post("/api/v1/spaces/$id/nospy", [Api::class, 'spaceNoSpyPush']);
$r->post("/api/v1/spaces/$id/targets", [Api::class, 'spaceTargetPush']);
$r->post("/api/v1/spaces/$id/targets/{tid:\d+}", [Api::class, 'spaceTargetAction']);
$r->post('/api/v1/reports', [Api::class, 'shareReport']);
$r->get('/api/v1/cles-rapport', [Api::class, 'reportKeys']);
$r->post('/api/v1/combats', [Api::class, 'shareCombat']);
$r->post('/api/v1/combats/{pid:[A-Za-z0-9_-]+}/supprimer', [Api::class, 'deleteCombat']);

// Pages d'un univers, adresses lisibles : /fr/dawn, /fr/dawn/radar/6:50:8, /fr/dawn/galaxie/6/50…
// En dernier : la communauté fait 2 ou 3 lettres, sans conflit avec les autres adresses.
$U = '/{cc:[a-z][a-z][a-z]?}/{us:[a-z0-9][a-z0-9-]*}';
$r->get($U, [Pub::class, 'universe']);
$r->get("$U/recherche", [Pub::class, 'search']);
$r->get("$U/classement", [Pub::class, 'ranking']);
$r->get("$U/joueur/$id", [Pub::class, 'player']);
$r->get("$U/alliance/$id", [Pub::class, 'alliance']);
$r->get("$U/alliance/$id/top-flop.png", [Pub::class, 'allianceTopFlop']);
$r->get("$U/galaxie", [Pub::class, 'galaxy']);
$r->get("$U/galaxie/{g:\d+}", [Pub::class, 'galaxy']);
$r->get("$U/galaxie/{g:\d+}/{s:\d+}", [Pub::class, 'galaxy']);
$r->get("$U/radar", [Pub::class, 'radar']);
$r->get("$U/radar/{from:\d+:\d+:\d+}", [Pub::class, 'radar']);
$r->get("$U/actualites", [Pub::class, 'events']);
$r->get("$U/comparer", [Pub::class, 'compare']);
$r->get("$U/territoires", [Pub::class, 'territories']);
$r->post("$U/surveiller", [Acc::class, 'toggleWatch']);

// Webhooks
$r->post('/discord/interactions', [Hook::class, 'discord']);
// Bot Discord du site : installation sur un serveur, choix du salon, publication
$r->get('/discord/bot/ajouter', [DBot::class, 'install']);
$r->get('/discord/bot/retour', [DBot::class, 'callback']);
$r->get('/discord/bot/salon', [DBot::class, 'channels']);
$r->post('/discord/bot/salon', [DBot::class, 'save']);
$r->get('/discord/bot/publications', [DBot::class, 'publications']);
$r->post('/discord/bot/publications', [DBot::class, 'publicationsSave']);
$r->post('/api/v1/discord/publier', [DBot::class, 'publishCombat']);
$r->post('/telegram/webhook', [Hook::class, 'telegram']);

$r->get('/embed/{code:[a-f0-9]+}', [\Radar\Controller\AuthController::class, 'embed']);

return $r;
