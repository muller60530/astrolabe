<?php
declare(strict_types=1);

namespace Radar\Controller;

use Radar\Collector\EventWriter;
use Radar\Core\Config;
use Radar\Core\Db;
use Radar\Core\Request;
use Radar\Core\Response;
use Radar\Core\Session;
use Radar\Repo\Stats;
use Radar\Repo\UserRepo;
use Radar\Service\Notifier;
use Radar\Service\WebPush;

/**
 * Compte : canaux d'alerte, surveillance, jetons pour l'extension, suppression du compte.
 */
final class AccountController extends Base
{
    /** Mes simulations : les simulations de combat enregistrées (extension ou site), à rouvrir, partager ou supprimer. */
    public function simulations(Request $req): Response
    {
        $user = $this->requireUser() ?? throw new Unauthenticated();
        $key = 'sims:' . (int) $user['id'];
        $list = json_decode((string) \Radar\Core\Db::value('SELECT value FROM app_setting WHERE key = ?', [$key]), true);
        $list = is_array($list) ? $list : [];
        if ($req->method === 'POST') {
            if ($r = $this->checkCsrf($req)) {
                return $r;
            }
            $id = $req->str('id');
            $act = $req->str('action');
            if ($act === 'delete') {
                $list = array_values(array_filter($list, fn ($x) => ($x['id'] ?? '') !== $id));
            } elseif ($act === 'share' || $act === 'unshare') {
                foreach ($list as &$x) {
                    if (($x['id'] ?? '') === $id) {
                        $x['shared'] = $act === 'share';
                    }
                }
                unset($x);
            }
            \Radar\Core\Db::run('INSERT INTO app_setting (key, value) VALUES (?, CAST(? AS jsonb)) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value', [$key, json_encode($list, JSON_UNESCAPED_UNICODE)]);
            \Radar\Core\Session::flash('ok', $act === 'delete' ? 'Simulation supprimée.' : ($act === 'share' ? 'Lien de partage activé.' : 'Partage arrêté.'));
            return Response::redirect('/compte/simulations');
        }
        return $this->page('account/simulations', ['title' => 'Mes simulations', 'user' => $user, 'sims' => $list, 'uid' => (int) $user['id']]);
    }

    public function show(Request $req): Response
    {
        $user = $this->requireUser() ?? throw new Unauthenticated();
        $repo = new UserRepo();
        Session::start();
        $newToken = $_SESSION['new_token'] ?? null;
        unset($_SESSION['new_token']);
        return $this->page('account/index', [
            'user' => $user,
            'channels' => $repo->channels((int) $user['id']),
            'watches' => $repo->watches((int) $user['id']),
            'tokens' => $repo->apiTokens((int) $user['id']),
            'notifications' => $repo->notifications((int) $user['id'], 20),
            'newToken' => $newToken,
            'telegramBot' => Config::get('TELEGRAM_BOT_USERNAME'),
            'vapid' => WebPush::enabled() ? Config::get('VAPID_PUBLIC_KEY') : null,
            'maxWatch' => self::maxWatch($user),
            'title' => 'Mon compte',
        ]);
    }

    public static function maxWatch(array $user): int
    {
        return $user['supporter'] ? Config::int('WATCH_LIMIT_SUPPORTER', 500) : Config::int('WATCH_LIMIT', 50);
    }

    public function addChannel(Request $req): Response
    {
        $user = $this->requireUser() ?? throw new Unauthenticated();
        if ($r = $this->checkCsrf($req)) {
            return $r;
        }
        if (Db::value('SELECT count(*) FROM alert_channel WHERE user_id = ?', [(int) $user['id']]) >= 10) {
            Session::flash('error', 'Dix canaux au maximum.');
            return Response::redirect('/compte#alertes');
        }
        $type = $req->str('type');
        switch ($type) {
            case 'discord':
                $hook = $req->str('webhook', '', 300);
                if (!Notifier::validDiscordWebhook($hook)) {
                    Session::flash('error', 'Adresse de webhook Discord invalide.');
                    break;
                }
                Db::run("INSERT INTO alert_channel (user_id, type, label, config, verified) VALUES (?, 'discord', ?, CAST(? AS jsonb), TRUE)",
                    [(int) $user['id'], $req->str('label', 'Discord', 60), json_encode(['webhook' => $hook])]);
                Session::flash('ok', 'Canal Discord ajouté. Utilise « Tester » pour vérifier.');
                break;
            case 'email':
                $email = (string) ($user['email'] ?? '');
                if ($email === '') {
                    Session::flash('error', 'Ton compte n\'a pas d\'adresse e-mail (connexion Discord).');
                    break;
                }
                Db::run("INSERT INTO alert_channel (user_id, type, label, config, verified) VALUES (?, 'email', ?, CAST(? AS jsonb), TRUE)",
                    [(int) $user['id'], $email, json_encode(['email' => $email])]);
                Session::flash('ok', 'Alertes par e-mail activées.');
                break;
            case 'telegram':
                $code = bin2hex(random_bytes(8));
                Db::run("INSERT INTO alert_channel (user_id, type, label, config, verified) VALUES (?, 'telegram', 'Telegram', CAST(? AS jsonb), FALSE)",
                    [(int) $user['id'], json_encode(['code' => $code])]);
                Session::flash('ok', 'Ouvre le lien Telegram affiché pour terminer la liaison.');
                break;
            default:
                Session::flash('error', 'Type de canal inconnu.');
        }
        return Response::redirect('/compte#alertes');
    }

    /** Abonnement push web (appelé en JS par le site). */
    public function webpush(Request $req): Response
    {
        $user = $this->apiUser($req, true) ?? throw new Unauthenticated();
        $sub = $req->json()['subscription'] ?? null;
        if (!is_array($sub) || !preg_match('#^https://#', (string) ($sub['endpoint'] ?? ''))) {
            return Response::json(['error' => 'invalid'], 422);
        }
        $exists = Db::value("SELECT id FROM alert_channel WHERE user_id = ? AND type = 'webpush' AND config->'subscription'->>'endpoint' = ?", [(int) $user['id'], $sub['endpoint']]);
        if (!$exists) {
            Db::run("INSERT INTO alert_channel (user_id, type, label, config, verified) VALUES (?, 'webpush', ?, CAST(? AS jsonb), TRUE)",
                [(int) $user['id'], 'Navigateur ' . date('d/m/Y'), json_encode(['subscription' => ['endpoint' => $sub['endpoint']]])]);
        }
        return Response::json(['ok' => true]);
    }

    public function testChannel(Request $req): Response
    {
        $user = $this->requireUser() ?? throw new Unauthenticated();
        if ($r = $this->checkCsrf($req)) {
            return $r;
        }
        if ($r = $this->limit($req, 'channel-test', 10, 600)) {
            return $r;
        }
        $c = Db::one('SELECT * FROM alert_channel WHERE id = ? AND user_id = ?', [(int) $req->params['id'], (int) $user['id']]) ?? throw new NotFound();
        try {
            Notifier::deliver($c['type'], json_decode($c['config'], true) ?: [], [
                'title' => 'Test ' . Config::get('APP_NAME', 'Radar Galactique'),
                'text' => 'Ce canal fonctionne : tu recevras ici les alertes de ta liste de surveillance.',
                'url' => Config::appUrl() . '/compte',
            ]);
            Session::flash('ok', 'Message de test envoyé.');
        } catch (\Throwable $e) {
            Session::flash('error', 'Échec du test : ' . $e->getMessage());
        }
        return Response::redirect('/compte#alertes');
    }

    public function deleteChannel(Request $req): Response
    {
        $user = $this->requireUser() ?? throw new Unauthenticated();
        if ($r = $this->checkCsrf($req)) {
            return $r;
        }
        Db::run('DELETE FROM alert_channel WHERE id = ? AND user_id = ?', [(int) $req->params['id'], (int) $user['id']]);
        Session::flash('ok', 'Canal supprimé.');
        return Response::redirect('/compte#alertes');
    }

    /** Ajoute ou retire un joueur ou une alliance de la liste de surveillance. */
    public function toggleWatch(Request $req): Response
    {
        $user = $this->requireUser();
        if (!$user) {
            return $this->loginRedirect($req);
        }
        if ($r = $this->checkCsrf($req)) {
            return $r;
        }
        $u = $this->universeOr404($req) ?? throw new NotFound();
        $pid = $req->int('player_id') ?: null;
        $aid = $req->int('alliance_id') ?: null;
        if (($pid === null) === ($aid === null)) {
            return Response::redirect(ub($u));
        }
        $back = $pid ? ub($u, '/joueur/' . $pid) : ub($u, '/alliance/' . $aid);
        $exists = $pid
            ? Db::value('SELECT id FROM watch WHERE user_id = ? AND player_id = ?', [(int) $user['id'], $pid])
            : Db::value('SELECT id FROM watch WHERE user_id = ? AND alliance_id = ?', [(int) $user['id'], $aid]);
        if ($exists) {
            Db::run('DELETE FROM watch WHERE id = ?', [(int) $exists]);
            Session::flash('ok', 'Retiré de ta liste de surveillance.');
            return Response::redirect($back);
        }
        if ((new UserRepo())->watchCount((int) $user['id']) >= self::maxWatch($user)) {
            Session::flash('error', 'Liste de surveillance pleine (' . self::maxWatch($user) . ' entrées).');
            return Response::redirect($back);
        }
        $ok = $pid
            ? Db::value('SELECT 1 FROM player WHERE id = ? AND universe_id = ?', [$pid, (int) $u['id']])
            : Db::value('SELECT 1 FROM alliance WHERE id = ? AND universe_id = ?', [$aid, (int) $u['id']]);
        if (!$ok) {
            throw new NotFound();
        }
        Db::run('INSERT INTO watch (user_id, universe_id, player_id, alliance_id, event_types) VALUES (?, ?, ?, ?, CAST(? AS text[]))',
            [(int) $user['id'], (int) $u['id'], $pid, $aid, '{' . implode(',', array_intersect(EventWriter::DEFAULT_WATCH, EventWriter::alertable())) . '}']);
        $hasChannel = Db::value('SELECT 1 FROM alert_channel WHERE user_id = ? AND verified', [(int) $user['id']]);
        Session::flash('ok', $hasChannel ? 'Ajouté à ta liste de surveillance.' : 'Ajouté. Ajoute un canal d\'alerte dans ton compte pour être prévenu.');
        return Response::redirect($back);
    }

    public function updateWatch(Request $req): Response
    {
        $user = $this->requireUser() ?? throw new Unauthenticated();
        if ($r = $this->checkCsrf($req)) {
            return $r;
        }
        $id = (int) $req->params['id'];
        if ($req->str('action') === 'delete') {
            Db::run('DELETE FROM watch WHERE id = ? AND user_id = ?', [$id, (int) $user['id']]);
            Session::flash('ok', 'Surveillance supprimée.');
        } else {
            $types = array_values(array_intersect(EventWriter::alertable(), (array) ($req->post['types'] ?? [])));
            Db::run('UPDATE watch SET event_types = CAST(? AS text[]) WHERE id = ? AND user_id = ?', ['{' . implode(',', $types) . '}', $id, (int) $user['id']]);
            Session::flash('ok', 'Événements suivis mis à jour.');
        }
        return Response::redirect('/compte#surveillance');
    }

    public function createToken(Request $req): Response
    {
        $user = $this->requireUser() ?? throw new Unauthenticated();
        if ($r = $this->checkCsrf($req)) {
            return $r;
        }
        if (count((new UserRepo())->apiTokens((int) $user['id'])) >= 10) {
            Session::flash('error', 'Dix jetons au maximum.');
            return Response::redirect('/compte#extension');
        }
        Session::start();
        $_SESSION['new_token'] = (new UserRepo())->createApiToken((int) $user['id'], $req->str('name', 'Extension', 60) ?: 'Extension');
        return Response::redirect('/compte#extension');
    }

    public function deleteToken(Request $req): Response
    {
        $user = $this->requireUser() ?? throw new Unauthenticated();
        if ($r = $this->checkCsrf($req)) {
            return $r;
        }
        (new UserRepo())->deleteApiToken((int) $user['id'], (int) $req->params['id']);
        Session::flash('ok', 'Jeton révoqué.');
        return Response::redirect('/compte#extension');
    }

    public function updateProfile(Request $req): Response
    {
        $user = $this->requireUser() ?? throw new Unauthenticated();
        if ($r = $this->checkCsrf($req)) {
            return $r;
        }
        Db::run('UPDATE app_user SET display_name = ? WHERE id = ?', [$req->str('display_name', '', 40), (int) $user['id']]);
        Session::flash('ok', 'Profil mis à jour.');
        return Response::redirect('/compte');
    }

    /** Suppression définitive du compte et de toutes ses données (RGPD). */
    public function delete(Request $req): Response
    {
        $user = $this->requireUser() ?? throw new Unauthenticated();
        if ($r = $this->checkCsrf($req)) {
            return $r;
        }
        if ($req->str('confirm') !== 'SUPPRIMER') {
            Session::flash('error', 'Tape SUPPRIMER pour confirmer.');
            return Response::redirect('/compte#danger');
        }
        Db::transaction(function () use ($user): void {
            // Les espaces dont l'utilisateur est propriétaire sont transmis à un admin, sinon supprimés.
            foreach (Db::all('SELECT id FROM space WHERE owner_id = ?', [(int) $user['id']]) as $s) {
                $next = Db::value("SELECT user_id FROM space_member WHERE space_id = ? AND user_id <> ? ORDER BY (role = 'admin') DESC, joined_at LIMIT 1", [(int) $s['id'], (int) $user['id']]);
                if ($next) {
                    Db::run("UPDATE space SET owner_id = ? WHERE id = ?", [(int) $next, (int) $s['id']]);
                    Db::run("UPDATE space_member SET role = 'owner' WHERE space_id = ? AND user_id = ?", [(int) $s['id'], (int) $next]);
                } else {
                    Db::run('DELETE FROM space WHERE id = ?', [(int) $s['id']]);
                }
            }
            Db::run('DELETE FROM app_user WHERE id = ?', [(int) $user['id']]);
        });
        Session::logout();
        Session::flash('ok', 'Ton compte et tes données ont été supprimés.');
        return Response::redirect('/');
    }
}
