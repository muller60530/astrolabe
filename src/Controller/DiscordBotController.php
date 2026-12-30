<?php
declare(strict_types=1);

namespace Radar\Controller;

use Radar\Core\Config;
use Radar\Core\Db;
use Radar\Core\Log;
use Radar\Core\Request;
use Radar\Core\Response;
use Radar\Core\Session;
use Radar\Service\Discord;
use Radar\Service\DiscordDigest;
use Radar\Service\Notifier;

/**
 * Bot Discord du site : l'utilisateur ajoute le bot à son serveur, choisit un salon,
 * puis le site y publie lui-même (alertes, suivi du compte, combats, annonces d'alliance).
 */
final class DiscordBotController extends Base
{
    /** Étape 1 : envoie chez Discord pour choisir le serveur. ?pour=compte ou ?pour=espace-<id> */
    public function install(Request $req): Response
    {
        $user = $this->requireUser();
        if (!$user) {
            return $this->loginRedirect($req);
        }
        if (!Discord::botEnabled()) {
            return $this->page('error', ['code' => 503, 'message' => 'Le bot Discord n\'est pas encore configuré sur le serveur.'], 503);
        }
        $for = (string) $req->get('pour', 'compte');
        if (preg_match('/^espace-(\d+)$/', $for, $m) && !$this->spaceAdmin((int) $m[1], (int) $user['id'])) {
            return $this->page('error', ['code' => 403, 'message' => 'Seuls les responsables de l\'espace peuvent relier un salon.'], 403);
        }
        Session::start();
        $_SESSION['dbot_state'] = bin2hex(random_bytes(16));
        $_SESSION['dbot_for'] = preg_match('/^(compte|espace-\d+|univers-\d+)$/', $for) ? $for : 'compte';
        return Response::redirect(Discord::installUrl($_SESSION['dbot_state']), 302);
    }

    /** Étape 2 : retour de Discord avec le serveur où le bot vient d'arriver. */
    public function callback(Request $req): Response
    {
        $user = $this->requireUser();
        if (!$user) {
            return $this->loginRedirect($req);
        }
        Session::start();
        $state = (string) $req->get('state', '');
        $expected = (string) ($_SESSION['dbot_state'] ?? '');
        unset($_SESSION['dbot_state']);
        if ($req->get('error')) {
            Session::flash('info', 'Ajout du bot annulé.');
            return Response::redirect($this->back());
        }
        if ($expected === '' || !hash_equals($expected, $state) || !$req->get('code')) {
            return $this->page('error', ['code' => 400, 'message' => 'Lien d\'installation expiré : recommence depuis le site.'], 400);
        }
        try {
            $g = Discord::guildFromInstall((string) $req->get('code'));
        } catch (\Throwable $e) {
            Log::warn('installation bot discord', ['err' => $e->getMessage()]);
            return $this->page('error', ['code' => 502, 'message' => 'Discord n\'a pas confirmé l\'ajout du bot. Réessaie.'], 502);
        }
        $_SESSION['dbot_guilds'][$g['id']] = $g['name'];
        return Response::redirect('/discord/bot/salon?serveur=' . $g['id']);
    }

    /** Étape 3 : choix du salon où le site publiera. */
    public function channels(Request $req): Response
    {
        $user = $this->requireUser();
        if (!$user) {
            return $this->loginRedirect($req);
        }
        $guilds = $this->guilds((int) $user['id']);
        $gid = (string) $req->get('serveur', (string) array_key_first($guilds));
        if (!isset($guilds[$gid])) {
            Session::flash('info', 'Ajoute d\'abord le bot à ton serveur Discord.');
            return Response::redirect($this->back());
        }
        try {
            $list = Discord::botChannels($gid);
        } catch (\Throwable $e) {
            return $this->page('account/discord_bot', ['guilds' => $guilds, 'gid' => $gid, 'channels' => [], 'error' => $e->getMessage(), 'for' => $this->target()]);
        }
        $unis = [];
        foreach (Db::all('SELECT id, name, community FROM universe WHERE active ORDER BY community, name') as $u) {
            $unis[(int) $u['id']] = strtoupper((string) $u['community']) . ' · ' . $u['name'];
        }
        return $this->page('account/discord_bot', ['guilds' => $guilds, 'gid' => $gid, 'channels' => $list, 'error' => null, 'for' => $this->target(), 'unis' => $unis, 'noindex' => true]);
    }

    /** Étape 4 : enregistre le salon et envoie un message de bienvenue (qui vérifie les droits du bot). */
    public function save(Request $req): Response
    {
        $user = $this->requireUser() ?? throw new Unauthenticated();
        if ($r = $this->checkCsrf($req)) {
            return $r;
        }
        $uid = (int) $user['id'];
        $guilds = $this->guilds($uid);
        $gid = $req->str('serveur');
        $cid = $req->str('salon');
        if (!isset($guilds[$gid])) {
            return Response::redirect($this->back());
        }
        $ch = null;
        try {
            foreach (Discord::botChannels($gid) as $c) {
                if ($c['id'] === $cid) {
                    $ch = $c;
                }
            }
        } catch (\Throwable $e) {
            Session::flash('error', $e->getMessage());
            return Response::redirect('/discord/bot/salon?serveur=' . $gid);
        }
        if (!$ch) {
            Session::flash('error', 'Choisis un salon de la liste.');
            return Response::redirect('/discord/bot/salon?serveur=' . $gid);
        }
        $for = $this->target();
        // Usage choisi sur la page du salon (compte ou résumé d'un univers) : corrige un ajout lancé depuis le mauvais bouton
        $usage = $req->str('usage');
        if (!str_starts_with($for, 'espace-') && preg_match('/^(compte|univers-\d+)$/', $usage)) {
            $for = $usage;
            $_SESSION['dbot_for'] = $usage;
        }
        if (preg_match('/^univers-(\d+)$/', $for, $m)) {
            // Publication publique : le résumé quotidien de l'univers dans ce salon ; un premier envoi tout de suite vérifie les droits
            $unid = (int) $m[1];
            if (!Db::value('SELECT 1 FROM universe WHERE id = ?', [$unid])) {
                return Response::redirect('/');
            }
            $sub = DiscordDigest::defaults($unid, $uid, $gid, (string) $guilds[$gid], $cid, $ch['name']);
            if ($err = DiscordDigest::publish($sub)) {
                Session::flash('error', 'Le bot ne peut pas publier : ' . implode(' · ', $err) . '.');
                return Response::redirect('/discord/bot/salon?serveur=' . $gid);
            }
            DiscordDigest::save($sub);
            Session::flash('ok', 'Salon #' . $ch['name'] . ' abonné au résumé quotidien : un premier résumé vient d\'y être publié. Choisis ci-dessous le salon de chaque rubrique.');
            return Response::redirect('/discord/bot/publications');
        }
        try {
            Discord::botPost($cid, [
                'title' => 'Radar Galactique est connecté',
                'text' => $for === 'compte'
                    ? 'Ce salon recevra les publications de ' . ($user['email'] ? 'ton compte' : 'ce compte') . ' : alertes de surveillance, suivi du compte et rapports de combat.'
                    : 'Ce salon recevra les annonces de l\'espace d\'alliance.',
                'url' => Config::appUrl() . ($for === 'compte' ? '/compte#alertes' : '/espaces/' . substr($for, 7)),
            ]);
        } catch (\Throwable $e) {
            Session::flash('error', 'Le bot ne peut pas écrire dans #' . $ch['name'] . ' : ' . $e->getMessage() . '.');
            return Response::redirect('/discord/bot/salon?serveur=' . $gid);
        }
        if (preg_match('/^espace-(\d+)$/', $for, $m)) {
            $sid = (int) $m[1];
            if (!$this->spaceAdmin($sid, $uid)) {
                throw new Unauthenticated();
            }
            Db::run('UPDATE space SET discord_webhook = ? WHERE id = ?', ['bot:' . $gid . ':' . $cid . ':' . mb_substr($ch['name'], 0, 80), $sid]);
            Session::flash('ok', 'Salon #' . $ch['name'] . ' relié à l\'espace : un message de test vient d\'y être publié.');
            return Response::redirect('/espaces/' . $sid);
        }
        if (Db::value('SELECT count(*) FROM alert_channel WHERE user_id = ?', [$uid]) >= 10) {
            Session::flash('error', 'Dix canaux au maximum.');
            return Response::redirect('/compte#alertes');
        }
        $dup = Db::value("SELECT id FROM alert_channel WHERE user_id = ? AND type = 'discord' AND config->>'channel' = ?", [$uid, $cid]);
        if (!$dup) {
            Db::run("INSERT INTO alert_channel (user_id, type, label, config, verified) VALUES (?, 'discord', ?, CAST(? AS jsonb), TRUE)", [
                $uid, mb_substr($guilds[$gid] . ' · #' . $ch['name'], 0, 60),
                json_encode(['bot' => true, 'guild' => $gid, 'guild_name' => $guilds[$gid], 'channel' => $cid, 'channel_name' => $ch['name']], JSON_UNESCAPED_UNICODE),
            ]);
        }
        Session::flash('ok', 'Salon #' . $ch['name'] . ' ajouté : un message de test vient d\'y être publié.');
        return Response::redirect('/compte#alertes');
    }

    /** Publie un combat partagé dans un salon de l'utilisateur (bouton du convertisseur et de la page du combat). */
    public function publishCombat(Request $req): Response
    {
        $user = $this->apiUser($req, true);
        if (!$user) {
            return Response::json(['error' => 'login'], 401);
        }
        $j = $req->json();
        $rep = Db::one('SELECT public_id, title, kind, space_id, is_public FROM report WHERE public_id = ?', [(string) ($j['id'] ?? '')]);
        $ch = Db::one("SELECT config FROM alert_channel WHERE user_id = ? AND type = 'discord' AND id = ?", [(int) $user['id'], (int) ($j['channel'] ?? 0)]);
        if (!$rep || !$ch) {
            return Response::json(['error' => 'not_found'], 404);
        }
        $url = Config::appUrl() . '/r/' . $rep['public_id'];
        try {
            Notifier::discordSend(json_decode((string) $ch['config'], true) ?: [], [
                'title' => '⚔️ ' . ($rep['title'] ?: 'Rapport de combat'),
                'text' => mb_substr(trim((string) ($j['text'] ?? '')), 0, 1500) ?: 'Rapport converti sur Radar Galactique.',
                'url' => $url,
                'image' => $url . '/image.png',
            ]);
        } catch (\Throwable $e) {
            return Response::json(['error' => 'discord', 'message' => $e->getMessage()], 502);
        }
        return Response::json(['ok' => true]);
    }

    /** Résumés quotidiens publiés par le bot dans les salons de l'utilisateur. */
    public function publications(Request $req): Response
    {
        $user = $this->requireUser();
        if (!$user) {
            return $this->loginRedirect($req);
        }
        $subs = DiscordDigest::subscriptions((int) $user['id']);
        $chans = [];
        foreach ($subs as $sb) {
            try {
                $chans[$sb['guild']] ??= Discord::botChannels((string) $sb['guild']);
            } catch (\Throwable $e) {
                $chans[$sb['guild']] = ['error' => $e->getMessage()];
            }
        }
        $names = [];
        foreach (Db::all('SELECT id, name, community FROM universe') as $u) {
            $names[(int) $u['id']] = strtoupper((string) $u['community']) . ' · ' . $u['name'];
        }
        return $this->page('account/discord_pubs', ['subs' => $subs, 'names' => $names, 'chans' => $chans, 'title' => 'Publications Discord', 'noindex' => true]);
    }

    public function publicationsSave(Request $req): Response
    {
        $user = $this->requireUser() ?? throw new Unauthenticated();
        if ($r = $this->checkCsrf($req)) {
            return $r;
        }
        $uid = (int) $user['id'];
        $sub = DiscordDigest::find($req->str('abonnement'), $uid);
        if (!$sub) {
            return Response::redirect('/discord/bot/publications');
        }
        $uname = (string) Db::value("SELECT upper(community) || ' · ' || name FROM universe WHERE id = ?", [(int) $sub['universe_id']]);
        $act = $req->str('action');
        if ($act === 'supprimer') {
            DiscordDigest::remove($sub['key'], $uid);
            Session::flash('ok', 'Résumé de ' . $uname . ' arrêté sur ' . ($sub['guild_name'] ?? 'ce serveur') . '.');
            return Response::redirect('/discord/bot/publications');
        }
        $sub = self::applyForm($req, $sub);
        if (is_string($sub)) {
            Session::flash('error', $sub);
            return Response::redirect('/discord/bot/publications');
        }
        $routes = $sub['routes'];
        DiscordDigest::save($sub);
        if ($act === 'tester-direct') {
            $t = \Radar\Service\DiscordLive::test($sub);
            Session::flash($t['errors'] ? 'error' : 'ok', $t['errors'] ? 'Galaxie en direct : ' . implode(' · ', $t['errors']) . '.' : 'Galaxie en direct : message d\'essai publié dans ' . $t['sent'] . ' salon(s). Va voir sur Discord.');
        } elseif ($act === 'tester') {
            $err = $routes ? DiscordDigest::publish($sub) : ['aucune rubrique n\'a de salon'];
            Session::flash($err ? 'error' : 'ok', $err ? 'Discord a refusé : ' . implode(' · ', $err) . '.' : 'Résumé publié dans ' . count(DiscordDigest::byChannel($sub)) . ' salon(s).');
        } else {
            Session::flash('ok', 'Réglages enregistrés : ' . count($routes) . ' rubrique(s) dans ' . count(DiscordDigest::byChannel($sub)) . ' salon(s).');
        }
        return Response::redirect('/discord/bot/publications');
    }

    /**
     * Applique le formulaire des réglages d'un résumé (heure, taille, salon de chaque rubrique, rapports collés).
     * Partagé avec l'admin. Renvoie le message d'erreur si les salons du serveur sont illisibles.
     */
    public static function applyForm(Request $req, array $sub): array|string
    {
        $sub['hour'] = max(0, min(23, $req->int('heure', 8)));
        $sub['n'] = in_array($req->int('nombre', 5), [3, 5, 10], true) ? $req->int('nombre', 5) : 5;
        // Un salon par rubrique, choisi parmi les salons du serveur que le bot voit
        try {
            $list = [];
            foreach (Discord::botChannels((string) $sub['guild']) as $c) {
                $list[$c['id']] = $c['name'];
            }
        } catch (\Throwable $e) {
            return $e->getMessage();
        }
        $routes = [];
        foreach ((array) ($req->post['salons'] ?? []) as $k => $cid) {
            if (isset(DiscordDigest::ITEMS[$k]) && isset($list[(string) $cid])) {
                $routes[$k] = (string) $cid;
                $sub['names'][(string) $cid] = $list[(string) $cid];
            }
        }
        $sub['routes'] = $routes;
        // Rapports collés : où le bot répond (tous les salons, aucun, ou salons choisis)
        foreach (['spy', 'combat'] as $kind) {
            $mode = $req->str('cles_' . $kind, 'all');
            if ($mode === 'some') {
                $ids = array_values(array_filter(array_map('strval', (array) ($req->post['cles_salons_' . $kind] ?? [])), fn ($c) => isset($list[$c])));
                foreach ($ids as $c) {
                    $sub['names'][$c] = $list[$c];
                }
                $sub['keys'][$kind] = $ids ?: 'off';
            } else {
                $sub['keys'][$kind] = $mode === 'off' ? 'off' : 'all';
            }
        }
        // Galaxie en direct : salon, types de changements, alliances suivies, changements vus par l'API du jeu
        $prev = \Radar\Service\DiscordLive::settings($sub);
        $live = (array) ($sub['live'] ?? []);
        unset($live['channel'], $live['types']);
        $live['routes'] = [];
        foreach (\Radar\Service\DiscordLive::TYPES as $t) {
            $lc = (string) (((array) ($req->post['live_salons'] ?? []))[$t] ?? '');
            if (isset($list[$lc])) {
                $live['routes'][$t] = $lc;
                $sub['names'][$lc] = $list[$lc];
            }
        }
        $live['api'] = $req->str('live_api') === '1';
        $live['tags'] = array_slice(array_values(array_filter(array_map(fn ($x) => mb_substr(trim($x), 0, 12), preg_split('/[\s,;]+/', $req->str('live_tags')) ?: []))), 0, 20);
        if ($live['routes'] && (!$prev['routes'] || $prev['last'] === null)) {
            $live['last'] = \Radar\Service\DiscordLive::currentMax();   // activé maintenant : rien d'ancien n'est republié
        }
        $sub['live'] = $live;
        return $sub;
    }

    /** Serveurs que l'utilisateur a reliés : ceux installés pendant la session et ceux de ses canaux. @return array<string,string> */
    private function guilds(int $uid): array
    {
        Session::start();
        $g = (array) ($_SESSION['dbot_guilds'] ?? []);
        foreach (Db::all("SELECT config->>'guild' AS id, config->>'guild_name' AS name FROM alert_channel WHERE user_id = ? AND type = 'discord' AND config->>'guild' IS NOT NULL", [$uid]) as $r) {
            $g[(string) $r['id']] ??= (string) $r['name'];
        }
        return $g;
    }

    private function target(): string
    {
        Session::start();
        return (string) ($_SESSION['dbot_for'] ?? 'compte');
    }

    private function back(): string
    {
        $for = $this->target();
        if (preg_match('/^univers-(\d+)$/', $for)) {
            return '/discord/bot/publications';
        }
        return preg_match('/^espace-(\d+)$/', $for, $m) ? '/espaces/' . $m[1] : '/compte#alertes';
    }

    private function spaceAdmin(int $sid, int $uid): bool
    {
        return (bool) Db::value("SELECT 1 FROM space_member WHERE space_id = ? AND user_id = ? AND role IN ('owner', 'admin')", [$sid, $uid]);
    }
}
