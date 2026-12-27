<?php
declare(strict_types=1);

namespace Radar\Controller;

use Radar\Core\Config;
use Radar\Core\Db;
use Radar\Core\Log;
use Radar\Core\Request;
use Radar\Core\Response;
use Radar\Core\Session;
use Radar\Ogame\Calc;
use Radar\Repo\SpaceRepo;
use Radar\Repo\Stats;
use Radar\Service\Notifier;

/**
 * Espaces alliance : cibles partagées avec réservation, objectifs, rapports, membres.
 */
final class SpaceController extends Base
{
    private function user(): array
    {
        return $this->requireUser() ?? throw new Unauthenticated();
    }

    /** @return array{0:array,1:array} [espace, membre] */
    private function membership(Request $req, array $user, bool $admin = false): array
    {
        $s = SpaceRepo::forMember((int) $req->params['id'], (int) $user['id']) ?? throw new NotFound('Espace introuvable');
        if ($admin && !in_array($s['role'], ['owner', 'admin'], true)) {
            throw new NotFound('Réservé aux responsables de l\'espace');
        }
        return [$s, ['role' => $s['role']]];
    }

    public function index(Request $req): Response
    {
        $user = $this->user();
        return $this->page('space/index', [
            'spaces' => SpaceRepo::mine((int) $user['id']),
            'universes' => Stats::universes(),
            'title' => 'Espaces alliance',
        ]);
    }

    public function create(Request $req): Response
    {
        $user = $this->user();
        if ($r = $this->checkCsrf($req)) {
            return $r;
        }
        $uid = $req->int('universe_id');
        $name = $req->str('name', '', 60);
        $u = Stats::universe($uid);
        if (!$u || $name === '') {
            Session::flash('error', 'Choisis un univers et un nom.');
            return Response::redirect('/espaces');
        }
        $tag = $req->str('alliance_tag', '', 12);
        $aid = $tag !== '' ? Db::value('SELECT id FROM alliance WHERE universe_id = ? AND lower(tag) = lower(?) AND deleted_at IS NULL', [$uid, $tag]) : null;
        $id = Db::transaction(function () use ($uid, $aid, $name, $user) {
            $id = (int) Db::value('INSERT INTO space (universe_id, alliance_id, name, invite_code, owner_id) VALUES (?, ?, ?, ?, ?) RETURNING id',
                [$uid, $aid ? (int) $aid : null, $name, SpaceRepo::newCode(), (int) $user['id']]);
            Db::run("INSERT INTO space_member (space_id, user_id, role) VALUES (?, ?, 'owner')", [$id, (int) $user['id']]);
            return $id;
        });
        Session::flash('ok', 'Espace créé. Partage le code d\'invitation avec ton alliance.');
        return Response::redirect('/espaces/' . $id);
    }

    public function join(Request $req): Response
    {
        $user = $this->user();
        if ($r = $this->checkCsrf($req)) {
            return $r;
        }
        if ($r = $this->limit($req, 'space-join', 10, 600)) {
            return $r;
        }
        $code = strtoupper($req->str('code', '', 20));
        $s = Db::one('SELECT id FROM space WHERE invite_code = ?', [$code]);
        if (!$s) {
            Session::flash('error', 'Code d\'invitation inconnu.');
            return Response::redirect('/espaces');
        }
        Db::run("INSERT INTO space_member (space_id, user_id, role, game_name) VALUES (?, ?, 'member', ?) ON CONFLICT DO NOTHING",
            [(int) $s['id'], (int) $user['id'], $req->str('game_name', '', 40) ?: null]);
        return Response::redirect('/espaces/' . $s['id']);
    }

    public function show(Request $req): Response
    {
        $user = $this->user();
        [$s] = $this->membership($req, $user);
        $sid = (int) $s['id'];
        return $this->page('space/show', [
            's' => $s,
            'user' => $user,
            'targets' => SpaceRepo::targets($sid),
            'objectives' => SpaceRepo::objectives($s),
            'members' => SpaceRepo::members($sid),
            'reports' => Db::all('SELECT public_id, kind, title, created_at FROM report WHERE space_id = ? ORDER BY created_at DESC LIMIT 30', [$sid]),
            'title' => $s['name'],
        ]);
    }

    public function addTarget(Request $req): Response
    {
        $user = $this->user();
        if ($r = $this->checkCsrf($req)) {
            return $r;
        }
        [$s] = $this->membership($req, $user);
        $c = Calc::coords($req->str('coords', '', 12));
        if (!$c) {
            Session::flash('error', 'Coordonnées attendues : G:SSS:P.');
            return Response::redirect('/espaces/' . $s['id']);
        }
        SpaceRepo::upsertTarget((int) $s['id'], (int) $user['id'], $c, $req->str('moon') === '1', [
            'note' => $req->str('note', '', 200) ?: null,
            'loot' => $req->int('loot') ?: null,
        ]);
        self::announce($s, '🎯 Nouvelle cible ' . implode(':', $c) . ' ajoutée par ' . ($user['display_name'] ?: 'un membre'));
        return Response::redirect('/espaces/' . $s['id'] . '#cibles');
    }

    public function targetAction(Request $req): Response
    {
        $user = $this->user();
        if ($r = $this->checkCsrf($req)) {
            return $r;
        }
        [$s, $m] = $this->membership($req, $user);
        $tid = (int) $req->params['tid'];
        $action = $req->str('action');
        $result = SpaceRepo::targetAction((int) $s['id'], $tid, (int) $user['id'], $action, in_array($m['role'], ['owner', 'admin'], true), $req->int('minutes', 90));
        if ($result !== true) {
            Session::flash('error', $result);
        }
        return Response::redirect('/espaces/' . $s['id'] . '#cibles');
    }

    public function addObjective(Request $req): Response
    {
        $user = $this->user();
        if ($r = $this->checkCsrf($req)) {
            return $r;
        }
        [$s] = $this->membership($req, $user, true);
        $metric = $req->str('metric');
        if (!in_array($metric, ['total', 'economy', 'research', 'military', 'members'], true) || $req->str('title') === '') {
            Session::flash('error', 'Objectif incomplet.');
            return Response::redirect('/espaces/' . $s['id']);
        }
        $start = SpaceRepo::metricValue($s, $metric);
        $deadline = $req->str('deadline', '', 10);
        Db::run('INSERT INTO space_objective (space_id, title, metric, start_value, target_value, deadline, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)', [
            (int) $s['id'], $req->str('title', '', 120), $metric, $start, max(0, $req->int('target')),
            preg_match('/^\d{4}-\d{2}-\d{2}$/', $deadline) ? $deadline : null, (int) $user['id'],
        ]);
        return Response::redirect('/espaces/' . $s['id'] . '#objectifs');
    }

    public function deleteObjective(Request $req): Response
    {
        $user = $this->user();
        if ($r = $this->checkCsrf($req)) {
            return $r;
        }
        [$s] = $this->membership($req, $user, true);
        Db::run('DELETE FROM space_objective WHERE id = ? AND space_id = ?', [(int) $req->params['oid'], (int) $s['id']]);
        return Response::redirect('/espaces/' . $s['id'] . '#objectifs');
    }

    public function settings(Request $req): Response
    {
        $user = $this->user();
        if ($r = $this->checkCsrf($req)) {
            return $r;
        }
        [$s] = $this->membership($req, $user, true);
        $sid = (int) $s['id'];
        switch ($req->str('action')) {
            case 'webhook':
                $hook = $req->str('webhook', '', 300);
                if ($hook !== '' && !Notifier::validDiscordWebhook($hook)) {
                    Session::flash('error', 'Webhook Discord invalide.');
                    break;
                }
                Db::run('UPDATE space SET discord_webhook = ? WHERE id = ?', [$hook ?: null, $sid]);
                Session::flash('ok', 'Webhook enregistré.');
                break;
            case 'code':
                Db::run('UPDATE space SET invite_code = ? WHERE id = ?', [SpaceRepo::newCode(), $sid]);
                Session::flash('ok', 'Nouveau code d\'invitation généré ; l\'ancien ne fonctionne plus.');
                break;
            case 'role':
                if ($s['role'] !== 'owner') {
                    Session::flash('error', 'Seul le propriétaire gère les rôles.');
                    break;
                }
                $role = $req->str('role') === 'admin' ? 'admin' : 'member';
                Db::run("UPDATE space_member SET role = ? WHERE space_id = ? AND user_id = ? AND role <> 'owner'", [$role, $sid, $req->int('user_id')]);
                break;
            case 'kick':
                Db::run("DELETE FROM space_member WHERE space_id = ? AND user_id = ? AND role = 'member'", [$sid, $req->int('user_id')]);
                break;
            case 'delete':
                if ($s['role'] === 'owner' && $req->str('confirm') === $s['name']) {
                    Db::run('DELETE FROM space WHERE id = ?', [$sid]);
                    Session::flash('ok', 'Espace supprimé.');
                    return Response::redirect('/espaces');
                }
                Session::flash('error', 'Tape le nom exact de l\'espace pour le supprimer.');
                break;
        }
        return Response::redirect('/espaces/' . $sid . '#reglages');
    }

    public function leave(Request $req): Response
    {
        $user = $this->user();
        if ($r = $this->checkCsrf($req)) {
            return $r;
        }
        [$s] = $this->membership($req, $user);
        if ($s['role'] === 'owner') {
            Session::flash('error', 'Le propriétaire ne peut pas quitter l\'espace : supprime-le ou transmets-le d\'abord.');
            return Response::redirect('/espaces/' . $s['id']);
        }
        Db::run('DELETE FROM space_member WHERE space_id = ? AND user_id = ?', [(int) $s['id'], (int) $user['id']]);
        return Response::redirect('/espaces');
    }

    /** Message dans le salon Discord de l'espace, sans bloquer la requête en cas d'échec. */
    public static function announce(array $s, string $text): void
    {
        if (empty($s['discord_webhook'])) {
            return;
        }
        try {
            Notifier::discordSend(Notifier::spaceDiscord($s['discord_webhook']) ?? [], ['title' => $s['name'], 'text' => $text, 'url' => Config::appUrl() . '/espaces/' . $s['id']]);
        } catch (\Throwable $e) {
            Log::warn('webhook espace', ['space' => $s['id'], 'err' => $e->getMessage()]);
        }
    }
}
