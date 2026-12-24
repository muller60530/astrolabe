<?php
declare(strict_types=1);

use Radar\Controller\NotFound;
use Radar\Controller\Unauthenticated;
use Radar\Core\Config;
use Radar\Core\I18n;
use Radar\Core\Log;
use Radar\Core\Request;
use Radar\Core\Response;
use Radar\Core\Session;
use Radar\Core\View;

require dirname(__DIR__) . '/src/bootstrap.php';

$req = Request::fromGlobals();
$lang = I18n::locale($req);
View::share('lang', $lang);
if (isset(I18n::LANGS[(string) $req->get('lang')]) && ($me = Session::user()) && ($me['locale'] ?? 'fr') !== $lang) {
    \Radar\Core\Db::run('UPDATE app_user SET locale = ? WHERE id = ?', [$lang, (int) $me['id']]);
}
View::share('req', $req);
View::share('appName', Config::get('APP_NAME', 'Radar Galactique'));

try {
    /** @var \Radar\Core\Router $router */
    $router = require RADAR_ROOT . '/src/routes.php';
    $resp = $router->dispatch($req);
} catch (NotFound $e) {
    $resp = $req->wantsJson() ? Response::json(['error' => 'not_found'], 404) : Response::notFound($e->getMessage());
} catch (Unauthenticated) {
    if ($req->wantsJson()) {
        $resp = Response::json(['error' => 'unauthenticated'], 401);
    } else {
        Session::flash('info', 'Connecte-toi pour continuer.');
        $resp = Response::redirect('/connexion?retour=' . rawurlencode($req->path));
    }
} catch (Throwable $e) {
    Log::error('erreur non gérée', ['path' => $req->path, 'err' => $e->getMessage(), 'at' => $e->getFile() . ':' . $e->getLine()]);
    $msg = Config::get('APP_ENV') === 'dev' ? $e->getMessage() : 'Une erreur est survenue. Elle a été enregistrée.';
    $resp = $req->wantsJson() ? Response::json(['error' => 'server_error'], 500) : Response::html(View::render('error', ['code' => 500, 'message' => $msg]), 500);
}
// Mesure d'audience anonyme (pages HTML affichées ; jamais bloquante)
\Radar\Service\Audience::record($req, $resp, Session::user());
// Traduction de la page à la sortie (le français est la langue des gabarits).
if ($lang !== 'fr' && str_starts_with((string) ($resp->headers['Content-Type'] ?? ''), 'text/html')) {
    $resp->body = I18n::html($resp->body, $lang);
}
$resp->send();
