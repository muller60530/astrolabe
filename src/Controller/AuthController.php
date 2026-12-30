<?php
declare(strict_types=1);

namespace Radar\Controller;

use Radar\Core\Config;
use Radar\Core\Db;
use Radar\Core\Request;
use Radar\Core\Response;
use Radar\Core\Session;
use Radar\Repo\UserRepo;
use Radar\Service\Discord;
use Radar\Service\Mailer;

/**
 * Connexion sans mot de passe : lien magique par e-mail, ou Discord.
 */
final class AuthController extends Base
{
    private static function safeReturn(?string $to): string
    {
        $to = (string) $to;
        return (str_starts_with($to, '/') && !str_starts_with($to, '//')) ? $to : '/compte';
    }

    public function form(Request $req): Response
    {
        if (Session::user()) {
            return Response::redirect('/compte');
        }
        Session::start();
        $_SESSION['login_return'] = self::safeReturn($req->get('retour'));
        return $this->page('login', ['discord' => Discord::oauthEnabled(), 'sent' => false, 'title' => 'Connexion']);
    }

    public function send(Request $req): Response
    {
        if ($r = $this->checkCsrf($req)) {
            return $r;
        }
        // Par connexion : 20 demandes par quart d'heure ; par adresse : 5 (un joueur qui redemande un lien n'en bloque pas d'autres)
        if ($r = $this->limit($req, 'login-ip', 20, 900)) {
            return $r;
        }
        $email = mb_strtolower($req->str('email', '', 190));
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            return $this->page('login', ['discord' => Discord::oauthEnabled(), 'sent' => false, 'error' => 'Adresse e-mail invalide.', 'title' => 'Connexion'], 422);
        }
        if (!\Radar\Core\RateLimiter::hit('login-mail:' . hash('sha256', $email), 5, 900)) {
            return $this->page('login', ['discord' => Discord::oauthEnabled(), 'sent' => false, 'error' => 'Plusieurs liens ont déjà été envoyés à cette adresse : utilise le dernier reçu, ou réessaie dans un quart d\'heure.', 'title' => 'Connexion'], 429);
        }
        $repo = new UserRepo();
        $token = $repo->createLoginToken($email);
        $link = Config::appUrl() . '/connexion/lien?t=' . $token;
        try {
            $t = fn(string $x) => \Radar\Core\I18n::t($x);
            Mailer::send($email, $t('Ton lien de connexion') . ' ' . Config::get('APP_NAME', 'Radar Galactique'),
                $t('Bonjour,') . "\n\n" . $t('Pour te connecter, ouvre ce lien (valable 30 minutes, une seule fois) :') . "\n\n$link\n\n" . $t("Si tu n'as rien demandé, ignore ce message."));
        } catch (\Throwable $e) {
            \Radar\Core\Log::error('envoi du lien de connexion', ['err' => $e->getMessage()]);
            return $this->page('login', ['discord' => Discord::oauthEnabled(), 'sent' => false, 'error' => 'Envoi impossible pour le moment. Réessaie plus tard.', 'title' => 'Connexion'], 503);
        }
        // Même réponse que l'adresse soit connue ou non.
        return $this->page('login', ['discord' => Discord::oauthEnabled(), 'sent' => true, 'email' => $email, 'title' => 'Connexion']);
    }

    /**
     * Ouverture du lien reçu par e-mail : une page avec un bouton, sans rien consommer.
     * Les messageries (Outlook/Hotmail, Gmail…) ouvrent les liens d'un e-mail pour les vérifier avant le destinataire :
     * si l'ouverture suffisait, le lien était déjà « servi » quand le joueur cliquait. C'est le clic sur le bouton qui connecte.
     */
    public function link(Request $req): Response
    {
        $token = (string) $req->get('t', '');
        if (!preg_match('/^[a-f0-9]{64}$/', $token)) {
            return $this->page('error', ['code' => 400, 'message' => 'Lien invalide.'], 400);
        }
        if (!(new UserRepo())->peekLoginToken($token)) {
            return $this->page('error', ['code' => 410, 'message' => 'Ce lien a expiré ou a déjà servi. Demande un nouveau lien.'], 410);
        }
        return $this->page('login_confirm', ['title' => 'Connexion', 't' => $token, 'noindex' => true]);
    }

    public function linkConfirm(Request $req): Response
    {
        $token = $req->str('t');
        if (!preg_match('/^[a-f0-9]{64}$/', $token)) {
            return $this->page('error', ['code' => 400, 'message' => 'Lien invalide.'], 400);
        }
        $email = (new UserRepo())->consumeLoginToken($token);
        if (!$email) {
            return $this->page('error', ['code' => 410, 'message' => 'Ce lien a expiré ou a déjà servi. Demande un nouveau lien.'], 410);
        }
        $repo = new UserRepo();
        $user = $repo->findOrCreateByEmail($email);
        $repo->touchLogin((int) $user['id']);
        Session::start();
        $to = self::safeReturn($_SESSION['login_return'] ?? null);
        Session::login($user);
        Session::flash('ok', 'Tu es connecté.');
        return Response::redirect($to);
    }

    public function discord(Request $req): Response
    {
        if (!Discord::oauthEnabled()) {
            return Response::notFound();
        }
        Session::start();
        $_SESSION['oauth_state'] = bin2hex(random_bytes(16));
        return Response::redirect(Discord::authorizeUrl($_SESSION['oauth_state']), 302);
    }

    public function discordCallback(Request $req): Response
    {
        Session::start();
        $state = (string) $req->get('state', '');
        $expected = (string) ($_SESSION['oauth_state'] ?? '');
        unset($_SESSION['oauth_state']);
        if ($expected === '' || !hash_equals($expected, $state) || !$req->get('code')) {
            return $this->page('error', ['code' => 400, 'message' => 'Connexion Discord annulée ou expirée.'], 400);
        }
        try {
            $d = Discord::userFromCode((string) $req->get('code'));
        } catch (\Throwable $e) {
            return $this->page('error', ['code' => 502, 'message' => 'Discord n\'a pas répondu correctement. Réessaie.'], 502);
        }
        $repo = new UserRepo();
        $current = Session::user();
        if ($current) {
            // Rattacher Discord au compte déjà connecté.
            \Radar\Core\Db::run('UPDATE app_user SET discord_id = ? WHERE id = ? AND NOT EXISTS (SELECT 1 FROM app_user WHERE discord_id = ?)', [$d['id'], (int) $current['id'], $d['id']]);
            Session::flash('ok', 'Compte Discord associé.');
            return Response::redirect('/compte');
        }
        $user = $repo->findOrCreateByDiscord($d['id'], $d['username']);
        $repo->touchLogin((int) $user['id']);
        $to = self::safeReturn($_SESSION['login_return'] ?? null);
        Session::login($user);
        return Response::redirect($to);
    }

    public function logout(Request $req): Response
    {
        if ($r = $this->checkCsrf($req)) {
            return $r;
        }
        Session::logout();
        return Response::redirect('/');
    }

    /** Ouverture depuis l'extension : code à usage unique → session intégrée (cadre par-dessus le jeu) → page du suivi. */
    public function embed(Request $req): Response
    {
        $key = 'embed_code:' . (string) $req->params['code'];
        $v = json_decode((string) Db::value('DELETE FROM app_setting WHERE key = ? RETURNING value', [$key]), true);
        if (!$v || (int) ($v['exp'] ?? 0) < time()) {
            return $this->page('error', ['code' => 410, 'message' => 'Lien expiré : rouvre les statistiques depuis l\'extension.'], 410);
        }
        $user = (new \Radar\Repo\UserRepo())->find((int) $v['user_id']);
        if (!$user) {
            return $this->page('error', ['code' => 404, 'message' => 'Compte introuvable.'], 404);
        }
        Session::useEmbed();
        Session::login($user);
        return Response::redirect((string) ($v['path'] ?? '/compte/suivi'));
    }
}
