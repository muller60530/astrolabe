<?php
declare(strict_types=1);

namespace Radar\Controller;

use Radar\Core\Csrf;
use Radar\Core\RateLimiter;
use Radar\Core\Request;
use Radar\Core\Response;
use Radar\Core\Session;
use Radar\Core\View;
use Radar\Repo\Stats;
use Radar\Repo\UserRepo;

abstract class Base
{
    protected function page(string $tpl, array $vars = [], int $status = 200): Response
    {
        return View::page($tpl, $vars, $status);
    }

    protected function universeOr404(Request $req): ?array
    {
        $id = isset($req->params['uid']) ? (int) $req->params['uid']
            : (\Radar\Repo\Universes::idFor((string) ($req->params['cc'] ?? ''), (string) ($req->params['us'] ?? '')) ?? 0);
        $u = $id ? Stats::universe($id) : null;
        if ($u) {
            View::share('universe', $u);
            // Mémorise le dernier univers consulté : il devient la page d'accueil du visiteur.
            if (PHP_SAPI !== 'cli' && !headers_sent() && (int) ($req->cookies['rg_uni'] ?? 0) !== (int) $u['id']) {
                setcookie('rg_uni', (string) (int) $u['id'], ['expires' => time() + 365 * 86400, 'path' => '/', 'samesite' => 'Lax',
                    'secure' => str_starts_with(\Radar\Core\Config::appUrl(), 'https://'), 'httponly' => true]);
            }
        }
        return $u;
    }

    /** Utilisateur web obligatoire. */
    protected function requireUser(): ?array
    {
        return Session::user();
    }

    protected function loginRedirect(Request $req): Response
    {
        Session::flash('info', 'Connecte-toi pour utiliser cette fonction.');
        // Le retour garde les paramètres (ex. ?pour=univers-12 pour l'ajout du bot), sinon l'ajout retombait sur « mon compte »
        $back = $req->path . ($req->query ? '?' . http_build_query($req->query) : '');
        return Response::redirect('/connexion?retour=' . rawurlencode($back));
    }

    protected function checkCsrf(Request $req): ?Response
    {
        if (!Csrf::check($req)) {
            return $req->wantsJson()
                ? Response::json(['error' => 'csrf'], 419)
                : $this->page('error', ['code' => 419, 'message' => 'Session expirée : recharge la page et recommence.'], 419);
        }
        return null;
    }

    /** Utilisateur pour l'API : jeton Bearer (extension) ou session (site, avec jeton CSRF pour les écritures). */
    protected function apiUser(Request $req, bool $write = false): ?array
    {
        $auth = $req->header('Authorization') ?? '';
        if (str_starts_with($auth, 'Bearer ')) {
            return (new UserRepo())->userFromApiToken(trim(substr($auth, 7)));
        }
        $u = Session::user();
        if ($u && $write && !Csrf::check($req)) {
            return null;
        }
        return $u;
    }

    protected function limit(Request $req, string $bucket, int $limit, int $window): ?Response
    {
        if (!RateLimiter::hit($bucket . ':' . $req->ip(), $limit, $window)) {
            return $req->wantsJson()
                ? Response::json(['error' => 'rate_limited'], 429, ['Retry-After' => (string) $window])
                : $this->page('error', ['code' => 429, 'message' => 'Trop de requêtes : réessaie dans un instant.'], 429);
        }
        return null;
    }
}
