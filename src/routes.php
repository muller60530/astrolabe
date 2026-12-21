<?php
declare(strict_types=1);

use Radar\Controller\AccountController as Acc;
use Radar\Controller\AdminController as Admin;
use Radar\Controller\ApiController as Api;
use Radar\Controller\AuthController as Auth;
use Radar\Controller\PublicController as Pub;
use Radar\Controller\SpaceController as Space;
use Radar\Controller\ToolsController as Tools;
use Radar\Controller\WebhookController as Hook;
use Radar\Core\Router;

$r = new Router();
$id = '{id:\d+}';
$u = '/u/{uid:\d+}';

// Site public
$r->get('/', [Pub::class, 'home']);
$r->get('/univers', [Pub::class, 'universes']);
$r->get($u, [Pub::class, 'universe']);
$r->get("$u/recherche", [Pub::class, 'search']);
$r->get("$u/classement", [Pub::class, 'ranking']);
$r->get("$u/joueur/$id", [Pub::class, 'player']);
$r->get("$u/alliance/$id", [Pub::class, 'alliance']);
$r->get("$u/galaxie", [Pub::class, 'galaxy']);
$r->get("$u/radar", [Pub::class, 'radar']);
$r->get("$u/actualites", [Pub::class, 'events']);
$r->get("$u/comparer", [Pub::class, 'compare']);
$r->get("$u/territoires", [Pub::class, 'territories']);
$r->post("$u/surveiller", [Acc::class, 'toggleWatch']);
$r->get('/serveurs', [Pub::class, 'servers']);
$r->get('/rapports', [Pub::class, 'reports']);
$r->get('/r/{pid:[A-Za-z0-9_-]+}', [Pub::class, 'report']);
$r->get('/statut', [Pub::class, 'status']);
$r->get('/mentions', [Pub::class, 'legal']);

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
$r->get('/connexion/discord', [Auth::class, 'discord']);
$r->get('/connexion/discord/retour', [Auth::class, 'discordCallback']);
$r->post('/deconnexion', [Auth::class, 'logout']);

// Compte
$r->get('/compte', [Acc::class, 'show']);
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
$r->post('/admin/univers', [Admin::class, 'universe']);
$r->post('/admin/pays', [Admin::class, 'communities']);

// API v1
$r->get('/api/v1/universes', [Api::class, 'universes']);
$r->get('/api/v1/universe', [Api::class, 'universeByHost']);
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
$r->post('/api/v1/me/journal', [Api::class, 'journalPush']);
$r->get("/api/v1/spaces/$id/targets", [Api::class, 'spaceTargets']);
$r->post("/api/v1/spaces/$id/targets", [Api::class, 'spaceTargetPush']);
$r->post("/api/v1/spaces/$id/targets/{tid:\d+}", [Api::class, 'spaceTargetAction']);
$r->post('/api/v1/reports', [Api::class, 'shareReport']);

// Webhooks
$r->post('/discord/interactions', [Hook::class, 'discord']);
$r->post('/telegram/webhook', [Hook::class, 'telegram']);

return $r;
