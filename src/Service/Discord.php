<?php
declare(strict_types=1);

namespace Radar\Service;

use Radar\Core\Config;
use Radar\Core\Db;
use Radar\Core\Http;
use Radar\Ogame\Calc;

/**
 * Discord : connexion OAuth2, bot à commandes « slash » par interactions HTTP (sans passerelle WebSocket).
 */
final class Discord
{
    private const API = 'https://discord.com/api/v10';

    // ---------------------------------------------------------------- OAuth
    public static function oauthEnabled(): bool
    {
        return (bool) Config::get('DISCORD_CLIENT_ID') && (bool) Config::get('DISCORD_CLIENT_SECRET');
    }

    public static function authorizeUrl(string $state): string
    {
        return 'https://discord.com/oauth2/authorize?' . http_build_query([
            'client_id' => Config::get('DISCORD_CLIENT_ID'),
            'redirect_uri' => Config::appUrl() . '/connexion/discord/retour',
            'response_type' => 'code',
            'scope' => 'identify',
            'state' => $state,
            'prompt' => 'none',
        ]);
    }

    /** @return array{id:string, username:string} */
    public static function userFromCode(string $code): array
    {
        $r = Http::request('POST', self::API . '/oauth2/token', ['Content-Type' => 'application/x-www-form-urlencoded'], http_build_query([
            'client_id' => Config::get('DISCORD_CLIENT_ID'),
            'client_secret' => Config::get('DISCORD_CLIENT_SECRET'),
            'grant_type' => 'authorization_code',
            'code' => $code,
            'redirect_uri' => Config::appUrl() . '/connexion/discord/retour',
        ]));
        $tok = json_decode($r['body'], true);
        if ($r['status'] !== 200 || empty($tok['access_token'])) {
            throw new \RuntimeException('Échange du code Discord refusé');
        }
        $me = Http::request('GET', self::API . '/users/@me', ['Authorization' => 'Bearer ' . $tok['access_token']]);
        $u = json_decode($me['body'], true);
        if ($me['status'] !== 200 || empty($u['id'])) {
            throw new \RuntimeException('Profil Discord illisible');
        }
        return ['id' => (string) $u['id'], 'username' => (string) ($u['global_name'] ?? $u['username'] ?? 'Discord')];
    }

    // ------------------------------------------------------------ Bot (envoi par le site)
    /** Voir les salons, envoyer des messages, intégrer des liens, joindre des fichiers, lire l'historique. */
    public const BOT_PERMISSIONS = 1024 | 2048 | 16384 | 32768 | 65536;

    public static function botEnabled(): bool
    {
        return self::oauthEnabled() && (bool) Config::get('DISCORD_BOT_TOKEN');
    }

    /** Lien d'installation du bot sur un serveur Discord (l'utilisateur choisit le serveur chez Discord). */
    public static function installUrl(string $state): string
    {
        return 'https://discord.com/oauth2/authorize?' . http_build_query([
            'client_id' => Config::get('DISCORD_CLIENT_ID'),
            'scope' => 'bot applications.commands',
            'permissions' => (string) self::BOT_PERMISSIONS,
            'response_type' => 'code',
            'redirect_uri' => Config::appUrl() . '/discord/bot/retour',
            'integration_type' => '0',
            'state' => $state,
        ]);
    }

    /**
     * Échange le code d'installation : Discord renvoie le serveur où le bot vient d'être ajouté.
     * C'est la preuve que la personne a bien les droits sur ce serveur.
     * @return array{id:string, name:string}
     */
    public static function guildFromInstall(string $code): array
    {
        $r = Http::request('POST', self::API . '/oauth2/token', ['Content-Type' => 'application/x-www-form-urlencoded'], http_build_query([
            'client_id' => Config::get('DISCORD_CLIENT_ID'),
            'client_secret' => Config::get('DISCORD_CLIENT_SECRET'),
            'grant_type' => 'authorization_code',
            'code' => $code,
            'redirect_uri' => Config::appUrl() . '/discord/bot/retour',
        ]));
        $tok = json_decode($r['body'], true) ?: [];
        if ($r['status'] !== 200 || empty($tok['guild']['id'])) {
            throw new \RuntimeException('Installation du bot refusée par Discord');
        }
        return ['id' => (string) $tok['guild']['id'], 'name' => (string) ($tok['guild']['name'] ?? 'Serveur')];
    }

    private static function bot(string $method, string $path, ?array $body = null): array
    {
        // Discord exige ce format d'agent pour les bots (sinon refus 403 par son pare-feu)
        $h = ['Authorization' => 'Bot ' . Config::get('DISCORD_BOT_TOKEN'), 'User-Agent' => 'DiscordBot (' . Config::appUrl() . ', 1.0)'];
        if ($body !== null) {
            $h['Content-Type'] = 'application/json';
        }
        for ($try = 0; $try < 2; $try++) {
            $r = Http::request($method, self::API . $path, $h, $body !== null ? json_encode($body, JSON_UNESCAPED_UNICODE) : null, 15);
            if ($r['status'] === 429 && $try === 0) {
                // Limite de débit : Discord indique combien attendre
                $wait = (float) ((json_decode($r['body'], true) ?: [])['retry_after'] ?? 1);
                usleep((int) (min(5, max(0.2, $wait)) * 1e6));
                continue;
            }
            return [$r['status'], json_decode($r['body'], true) ?: []];
        }
        return [429, []];
    }

    /**
     * Message du bot avec une image jointe (affichée en grand dans l'encadré).
     * @param array{title:string, text:string, url:string, color?:int} $msg
     */
    public static function botPostImage(string $channelId, array $msg, string $png, string $filename = 'radar.png'): void
    {
        if (!preg_match('/^\d{5,25}$/', $channelId)) {
            throw new \RuntimeException('Salon Discord invalide');
        }
        $payload = [
            'allowed_mentions' => ['parse' => []],
            'embeds' => [[
                'title' => mb_substr($msg['title'], 0, 250), 'description' => mb_substr($msg['text'], 0, 2000), 'url' => $msg['url'],
                'color' => $msg['color'] ?? 0xF5B544, 'image' => ['url' => 'attachment://' . $filename],
                'footer' => ['text' => 'Radar Galactique · radargalactique.com'], 'timestamp' => gmdate('c'),
            ]],
            'components' => [['type' => 1, 'components' => [['type' => 2, 'style' => 5, 'label' => 'Ouvrir sur Radar Galactique', 'url' => $msg['url']]]]],
            'attachments' => [['id' => 0, 'filename' => $filename]],
        ];
        $b = 'rg' . bin2hex(random_bytes(12));
        $body = "--$b\r\nContent-Disposition: form-data; name=\"payload_json\"\r\nContent-Type: application/json\r\n\r\n" . json_encode($payload, JSON_UNESCAPED_UNICODE) . "\r\n"
            . "--$b\r\nContent-Disposition: form-data; name=\"files[0]\"; filename=\"$filename\"\r\nContent-Type: image/png\r\n\r\n" . $png . "\r\n--$b--\r\n";
        $h = ['Authorization' => 'Bot ' . Config::get('DISCORD_BOT_TOKEN'), 'User-Agent' => 'DiscordBot (' . Config::appUrl() . ', 1.0)', 'Content-Type' => 'multipart/form-data; boundary=' . $b];
        for ($try = 0; $try < 2; $try++) {
            $r = Http::request('POST', self::API . '/channels/' . $channelId . '/messages', $h, $body, 30);
            if ($r['status'] === 429 && $try === 0) {
                usleep((int) (min(5, max(0.2, (float) ((json_decode($r['body'], true) ?: [])['retry_after'] ?? 1))) * 1e6));
                continue;
            }
            break;
        }
        if ($r['status'] >= 300) {
            $code = (int) ((json_decode($r['body'], true) ?: [])['code'] ?? 0);
            throw new \RuntimeException($code === 50001 || $code === 50013 ? 'le bot n\'a pas le droit d\'écrire ou de joindre une image dans ce salon' : 'Discord HTTP ' . $r['status'] . ($code ? ' (code ' . $code . ')' : ''));
        }
    }

    /** Compte du bot (vérifie le jeton). @return array{ok:bool, name?:string, id?:string, error?:string} */
    public static function botCheck(): array
    {
        if (!Config::get('DISCORD_BOT_TOKEN')) {
            return ['ok' => false, 'error' => 'jeton du bot absent'];
        }
        [$st, $j] = self::bot('GET', '/users/@me');
        if ($st !== 200) {
            return ['ok' => false, 'error' => $st === 401 ? 'jeton du bot refusé par Discord' : 'Discord HTTP ' . $st];
        }
        $app = (string) Config::get('DISCORD_CLIENT_ID');
        if ($app !== '' && (string) ($j['id'] ?? '') !== $app) {
            return ['ok' => false, 'error' => 'le jeton appartient à une autre application (ID ' . ($j['id'] ?? '?') . ')'];
        }
        return ['ok' => true, 'name' => (string) ($j['username'] ?? 'bot'), 'id' => (string) ($j['id'] ?? '')];
    }

    /** Nombre de serveurs où le bot est installé. */
    public static function botGuildCount(): ?int
    {
        [$st, $j] = self::bot('GET', '/users/@me/guilds?limit=200');
        return $st === 200 && is_array($j) ? count($j) : null;
    }

    /** Serveurs où le bot est présent (nom, icône, nombre approximatif de membres). @return list<array{id:string,name:string,icon:?string,members:?int,online:?int}> */
    public static function botGuilds(): array
    {
        $out = [];
        $after = '0';
        for ($page = 0; $page < 5; $page++) {
            [$st, $j] = self::bot('GET', '/users/@me/guilds?limit=200&with_counts=true&after=' . $after);
            if ($st !== 200 || !is_array($j) || !$j) {
                break;
            }
            foreach ($j as $g) {
                $out[] = ['id' => (string) $g['id'], 'name' => (string) ($g['name'] ?? ''), 'icon' => $g['icon'] ?? null,
                    'members' => isset($g['approximate_member_count']) ? (int) $g['approximate_member_count'] : null,
                    'online' => isset($g['approximate_presence_count']) ? (int) $g['approximate_presence_count'] : null];
                $after = (string) $g['id'];
            }
            if (count($j) < 200) {
                break;
            }
        }
        return $out;
    }

    /** Retire le bot d'un serveur (admin). */
    public static function leaveGuild(string $guild): bool
    {
        [$st] = self::bot('DELETE', '/users/@me/guilds/' . rawurlencode($guild));
        return $st === 204 || $st === 200;
    }

    /** Le bot est-il (encore) sur ce serveur ? */
    public static function botInGuild(string $guildId): bool
    {
        [$st] = self::bot('GET', '/guilds/' . rawurlencode($guildId));
        return $st === 200;
    }

    /** Salons écrits (texte et annonces) du serveur, dans l'ordre de Discord. @return list<array{id:string,name:string,category:string}> */
    public static function botChannels(string $guildId): array
    {
        [$st, $list] = self::bot('GET', '/guilds/' . rawurlencode($guildId) . '/channels');
        if ($st !== 200 || !is_array($list)) {
            // Diagnostic précis : la cause la plus fréquente est un jeton de bot d'une autre application que l'ID enregistré
            $who = self::botCheck();
            if (!$who['ok']) {
                throw new \RuntimeException('Le bot ne peut pas lire ce serveur : ' . $who['error'] . '. Vérifie le jeton dans Admin › Bot Discord.');
            }
            $code = (int) ($list['code'] ?? 0);
            throw new \RuntimeException(match (true) {
                $st === 404 || $code === 10004 => 'Discord ne trouve pas ce serveur pour le bot « ' . $who['name'] . ' » : il n\'y a pas été ajouté (l\'ajout a peut-être été annulé). Recommence « Ajouter le bot ».',
                $code === 50001 => 'Le bot « ' . $who['name'] . ' » n\'est pas sur ce serveur (Discord : accès manquant). Recommence « Ajouter le bot » et valide bien l\'écran d\'autorisation jusqu\'au bout.',
                default => 'Discord HTTP ' . $st . ($code ? ' (code ' . $code . ')' : '') . ' pour le bot « ' . $who['name'] . ' ».',
            });
        }
        $cats = [];
        foreach ($list as $c) {
            if ((int) ($c['type'] ?? -1) === 4) {
                $cats[(string) $c['id']] = [(int) ($c['position'] ?? 0), (string) $c['name']];
            }
        }
        $out = [];
        foreach ($list as $c) {
            if (!in_array((int) ($c['type'] ?? -1), [0, 5], true)) {
                continue;
            }
            $cat = $cats[(string) ($c['parent_id'] ?? '')] ?? [-1, ''];
            $out[] = ['id' => (string) $c['id'], 'name' => (string) $c['name'], 'category' => $cat[1], 'sort' => [$cat[0], (int) ($c['position'] ?? 0)]];
        }
        usort($out, fn ($a, $b) => $a['sort'] <=> $b['sort']);
        return array_map(fn ($c) => ['id' => $c['id'], 'name' => $c['name'], 'category' => $c['category']], $out);
    }

    /**
     * Message posté par le bot dans un salon.
     * @param array{title:string, text:string, url:string, image?:string, color?:int, fields?:list<array{name:string,value:string,inline?:bool}>} $msg
     */
    public static function botPost(string $channelId, array $msg): void
    {
        if (!preg_match('/^\d{5,25}$/', $channelId)) {
            throw new \RuntimeException('Salon Discord invalide');
        }
        $embed = [
            'title' => mb_substr($msg['title'], 0, 250),
            'description' => mb_substr($msg['text'], 0, 3500),
            'url' => $msg['url'],
            'color' => $msg['color'] ?? 0xF5B544,
            'footer' => ['text' => 'Radar Galactique · radargalactique.com'],
            'timestamp' => gmdate('c'),
        ];
        if (!empty($msg['image'])) {
            $embed['image'] = ['url' => $msg['image']];
        }
        if (!empty($msg['fields'])) {
            $embed['fields'] = array_slice($msg['fields'], 0, 10);
        }
        [$st, $j] = self::bot('POST', '/channels/' . $channelId . '/messages', [
            'allowed_mentions' => ['parse' => []],
            'embeds' => [$embed],
            'components' => [['type' => 1, 'components' => [['type' => 2, 'style' => 5, 'label' => 'Ouvrir sur Radar Galactique', 'url' => $msg['url']]]]],
        ]);
        if ($st >= 300) {
            $code = (int) ($j['code'] ?? 0);
            throw new \RuntimeException(match (true) {
                $code === 50001, $code === 50013 => 'le bot n\'a pas le droit d\'écrire dans ce salon (vérifie ses permissions)',
                $code === 10003 => 'ce salon n\'existe plus',
                $st === 401 => 'jeton du bot invalide côté serveur',
                default => 'Discord HTTP ' . $st,
            });
        }
    }

    // ---------------------------------------------------------- Interactions
    public static function verify(string $signature, string $timestamp, string $body): bool
    {
        $key = (string) Config::get('DISCORD_PUBLIC_KEY', '');
        if ($key === '' || !ctype_xdigit($signature) || strlen($signature) !== 128 || !ctype_xdigit($key)) {
            return false;
        }
        if (abs(time() - (int) $timestamp) > 300) {
            return false;
        }
        return sodium_crypto_sign_verify_detached(hex2bin($signature), $timestamp . $body, hex2bin($key));
    }

    public static function handle(array $i): array
    {
        if (($i['type'] ?? 0) === 1) {
            return ['type' => 1];  // PING
        }
        $name = $i['data']['name'] ?? '';
        self::$guild = (string) ($i['guild_id'] ?? '');
        // Langue : celle de l'univers relié au serveur (FR · Dawn → français), sinon celle de l'utilisateur Discord
        $loc = self::guildLang(self::$guild) ?? strtolower(substr((string) ($i['locale'] ?? $i['guild_locale'] ?? 'fr'), 0, 2));
        \Radar\Core\I18n::setLocale(isset(\Radar\Core\I18n::LANGS[$loc]) ? $loc : 'en');
        $opts = [];
        foreach ($i['data']['options'] ?? [] as $o) {
            $opts[$o['name']] = $o['value'];
        }
        if ($name === 'espionnage' || $name === 'combat') {
            // Salon autorisé pour ce type de rapport ? (réglage du serveur, page Publications Discord)
            $kkey = trim((string) ($opts['cle'] ?? ''));
            if (preg_match(ReportApi::KEY_RX, $kkey, $km) && self::$guild !== '') {
                $kuid = (int) Db::value('SELECT id FROM universe WHERE host = ?', ['s' . (int) $km[3] . '-' . strtolower($km[2]) . '.ogame.gameforge.com']);
                if ($kuid && !DiscordDigest::keysAllowed(self::$guild, $kuid, $name === 'combat' ? 'combat' : 'spy', (string) ($i['channel_id'] ?? ''), (string) ($i['channel']['parent_id'] ?? ''))) {
                    return ['type' => 4, 'data' => ['flags' => 64, 'allowed_mentions' => ['parse' => []], 'embeds' => [['color' => 0xE07070,
                        'description' => '⚠️ ' . \Radar\Core\I18n::t($name === 'combat' ? 'Les rapports de combat ne sont pas acceptés dans ce salon.' : 'Les rapports d\'espionnage ne sont pas acceptés dans ce salon.')]]]];
                }
            }
            // Lecture du rapport et dessin de l'image : trop long pour les 3 s de Discord. Réponse « réfléchit… », puis l'image remplace ce message.
            $lang = isset(\Radar\Core\I18n::LANGS[$loc]) ? $loc : 'en';
            $key = trim((string) ($opts['cle'] ?? ''));
            $app = (string) ($i['application_id'] ?? '');
            $token = (string) ($i['token'] ?? '');
            $guild = self::$guild;
            register_shutdown_function(static function () use ($name, $key, $app, $token, $lang, $guild): void {
                if (function_exists('fastcgi_finish_request')) {
                    fastcgi_finish_request();
                }
                ignore_user_abort(true);
                set_time_limit(60);
                try {
                    self::reportReply($name, $key, $app, $token, $lang, $guild);
                } catch (\Throwable $e) {
                    \Radar\Core\Log::error('réponse discord', ['err' => $e->getMessage()]);
                }
            });
            return ['type' => 5];
        }
        try {
            $embed = match ($name) {
                'joueur' => self::playerEmbed((string) ($opts['nom'] ?? ''), $opts['univers'] ?? null),
                'alliance' => self::allianceEmbed((string) ($opts['tag'] ?? ''), $opts['univers'] ?? null),
                'vol' => self::flightEmbed((string) ($opts['depart'] ?? ''), (string) ($opts['arrivee'] ?? ''), (int) ($opts['vitesse_vaisseau'] ?? 12000), (int) ($opts['pourcentage'] ?? 100), $opts['univers'] ?? null),
                default => ['description' => 'Commande inconnue.'],
            };
        } catch (\Throwable $e) {
            $embed = ['description' => $e->getMessage()];
        }
        $embed = self::translateEmbed($embed);
        $embed['color'] = 0xF5B544;
        return ['type' => 4, 'data' => ['embeds' => [$embed], 'allowed_mentions' => ['parse' => []]]];
    }

    /**
     * Réponse « rapport en image » pour une clé API : message Discord (titre, lien, bouton) et image.
     * @param string $want 'sr', 'cr' ou '' (n'importe lequel des deux)
     * @return array{error?:string, payload?:array, png?:string, file?:string}
     */
    public static function reportMessage(string $key, string $lang, string $want = '', ?array $allowed = null): array
    {
        $t = fn (string $x) => \Radar\Core\I18n::t($x, $lang);
        if (!preg_match(ReportApi::KEY_RX, $key, $m) || ($want !== '' && strtolower($m[1]) !== $want) || !in_array(strtolower($m[1]), ['sr', 'cr'], true)) {
            return ['error' => $t($want === 'cr' ? 'Colle la clé API d\'un rapport de combat (cr-fr-…), bouton « API » du rapport dans le jeu.' : 'Colle la clé API d\'un rapport d\'espionnage (sr-fr-…), bouton « API » du rapport dans le jeu.')];
        }
        if ($allowed !== null) {
            $uid = (int) Db::value('SELECT id FROM universe WHERE host = ?', ['s' . (int) $m[3] . '-' . strtolower($m[2]) . '.ogame.gameforge.com']);
            if (!$allowed || !in_array($uid, $allowed, true)) {
                return ['error' => $t($allowed ? 'Ce rapport vient d\'un autre univers que celui relié à ce serveur Discord.' : 'Le bot n\'est relié à aucun univers sur ce serveur : ajoute-le depuis la page de l\'univers sur radargalactique.com.'), 'other' => true];
            }
        }
        if (!ReportApi::enabled()) {
            return ['error' => $t('Lecture des clés pas encore possible : Radar Galactique attend son accès à l\'API des rapports de Gameforge.')];
        }
        try {
            $r = ReportApi::get(strtolower($m[0]));
        } catch (ReportApiError $e) {
            return ['error' => $t(match ($e->getMessage()) { 'not_found' => 'Rapport introuvable ou expiré.', 'bad_key' => 'Clé mal recopiée.', 'unreachable' => 'Le jeu ne répond pas : réessaie dans un instant.', default => 'Lecture du rapport impossible.' })];
        } catch (\Throwable $e) {
            return ['error' => $t('Lecture du rapport impossible.')];
        }
        if ($allowed !== null && !in_array((int) $r['universe_id'], $allowed, true)) {
            return ['error' => $t('Ce rapport vient d\'un autre univers que celui relié à ce serveur Discord.'), 'other' => true];
        }
        $u = $r['universe_id'] ? Db::one('SELECT community, name, debris_factor, debris_factor_def FROM universe WHERE id = ?', [$r['universe_id']]) : null;
        $label = $u ? strtoupper((string) $u['community']) . ' · ' . $u['name'] : (string) $r['host'];
        try {
            $png = (new ReportCard())->render($r + ['lang' => $lang, 'universe' => $label, 'debris' => (float) ($u['debris_factor'] ?? 0.3), 'debris_def' => (float) ($u['debris_factor_def'] ?? 0)]);
        } catch (\Throwable $e) {
            \Radar\Core\Log::error('image rapport discord', ['err' => $e->getMessage()]);
            return ['error' => $t('L\'image n\'a pas pu être dessinée.')];
        }
        // Lien : simulateur prérempli (espionnage) ou convertisseur (combat)
        if ($r['kind'] === 'spy') {
            $s = $r['spy'];
            $units = implode(',', array_map(fn ($id, $n) => $id . ':' . $n, array_keys($s['units']), $s['units']));
            $link = Config::appUrl() . '/outils/simulateur#' . http_build_query(['d' => $units, 'r' => implode(',', $s['resources']), 'dn' => $s['name'], 'to' => $s['coords'],
                'td' => ($s['tech']['weapons'] ?? 0) . ',' . ($s['tech']['shield'] ?? 0) . ',' . ($s['tech']['armor'] ?? 0)]);
            $title = $t('Espionnage') . ' · ' . $s['name'] . ' [' . $s['coords'] . ']';
            $btn = $t('Simuler l\'attaque');
        } else {
            $b = $r['battle'];
            $link = Config::appUrl() . '/outils/convertisseur';
            $title = $t('Combat') . ($b['coords'] ? ' · [' . $b['coords'] . ']' : '');
            $btn = $t('Ouvrir le convertisseur');
        }
        $file = ($r['kind'] === 'spy' ? 'espionnage' : 'combat') . '.png';
        $payload = ['allowed_mentions' => ['parse' => []], 'embeds' => [['title' => mb_substr($title, 0, 250), 'url' => $link, 'color' => $r['kind'] === 'spy' ? 0xF5B544 : 0x5CC8FF,
            'image' => ['url' => 'attachment://' . $file], 'footer' => ['text' => 'Radar Galactique · radargalactique.com']]],
            'components' => [['type' => 1, 'components' => [['type' => 2, 'style' => 5, 'label' => $btn, 'url' => mb_substr($link, 0, 512)]]]],
            'attachments' => [['id' => 0, 'filename' => $file]]];
        return ['payload' => $payload, 'png' => $png, 'file' => $file];
    }

    /**
     * Bilan cumulé de plusieurs rapports collés ensemble (combats cr-… et recyclages rr-…) : une seule image.
     * Les clés d'un autre univers que ceux reliés, illisibles ou en double sont écartées (comptées dans le pied du message).
     */
    public static function bundleMessage(array $keys, string $lang, ?array $allowed = null): array
    {
        $t = fn (string $x) => \Radar\Core\I18n::t($x, $lang);
        if (!ReportApi::enabled()) {
            return ['error' => $t('Lecture des clés pas encore possible : Radar Galactique attend son accès à l\'API des rapports de Gameforge.')];
        }
        $combats = $harvests = [];
        $uni = null;
        $skipped = 0;
        foreach (array_slice(array_values(array_unique($keys)), 0, 20) as $k) {
            try {
                $r = ReportApi::get($k);
            } catch (\Throwable $e) {
                $skipped++;
                continue;
            }
            if ($allowed !== null && !in_array((int) $r['universe_id'], $allowed, true)) {
                $skipped++;
                continue;
            }
            $uni ??= $r['universe_id'];
            if ($r['kind'] === 'combat') {
                $combats[] = $r['battle'];
            } elseif ($r['kind'] === 'harvest') {
                $harvests[] = $r['harvest'];
            }
        }
        if (!$combats && !$harvests) {
            return ['error' => $t('Aucun de ces rapports n\'a pu être lu (clés expirées, mal recopiées ou d\'un autre univers).'), 'other' => $allowed !== null];
        }
        $u = $uni ? Db::one('SELECT community, name, debris_factor FROM universe WHERE id = ?', [$uni]) : null;
        $label = $u ? strtoupper((string) $u['community']) . ' · ' . $u['name'] : '';
        try {
            $png = (new ReportCard())->render(['kind' => 'bundle', 'combats' => $combats, 'harvests' => $harvests, 'lang' => $lang, 'universe' => $label]);
        } catch (\Throwable $e) {
            \Radar\Core\Log::error('image bilan cumulé discord', ['err' => $e->getMessage()]);
            return ['error' => $t('L\'image n\'a pas pu être dessinée.')];
        }
        $title = $t('Bilan cumulé') . ' · ' . count($combats) . ' ' . $t(count($combats) > 1 ? 'combats' : 'combat') . ' · ' . count($harvests) . ' ' . $t(count($harvests) > 1 ? 'recyclages' : 'recyclage');
        $link = Config::appUrl() . '/outils/convertisseur';
        $payload = ['allowed_mentions' => ['parse' => []], 'embeds' => [['title' => mb_substr($title, 0, 250), 'url' => $link, 'color' => 0x6ED696,
            'image' => ['url' => 'attachment://bilan.png'],
            'footer' => ['text' => 'Radar Galactique · radargalactique.com' . ($skipped ? ' · ' . $skipped . ' ' . $t('clé(s) écartée(s)') : '')]]],
            'components' => [['type' => 1, 'components' => [['type' => 2, 'style' => 5, 'label' => $t('Ouvrir le convertisseur'), 'url' => $link]]]],
            'attachments' => [['id' => 0, 'filename' => 'bilan.png']]];
        return ['payload' => $payload, 'png' => $png, 'file' => 'bilan.png'];
    }

    /** Bilan cumulé envoyé en réponse au message qui contenait les clés. */
    public static function replyBundle(string $channel, string $messageId, array $keys, string $lang, string $guild = ''): void
    {
        self::$guild = $guild;
        $m = self::bundleMessage($keys, $lang, self::guildUniverses());
        $h = ['Authorization' => 'Bot ' . Config::get('DISCORD_BOT_TOKEN'), 'User-Agent' => 'DiscordBot (' . Config::appUrl() . ', 1.0)'];
        if (isset($m['error'])) {
            if (empty($m['other'])) {
                Http::request('POST', self::API . '/channels/' . $channel . '/messages', $h + ['Content-Type' => 'application/json'], json_encode([
                    'embeds' => [['description' => '⚠️ ' . $m['error'], 'color' => 0xE07070]], 'allowed_mentions' => ['parse' => []],
                    'message_reference' => ['message_id' => $messageId, 'fail_if_not_exists' => false],
                ], JSON_UNESCAPED_UNICODE), 15);
            }
            return;
        }
        $m['payload']['message_reference'] = ['message_id' => $messageId, 'fail_if_not_exists' => false];
        [$body, $ct] = self::multipart($m['payload'], $m['png'], $m['file']);
        $res = Http::request('POST', self::API . '/channels/' . $channel . '/messages', $h + ['Content-Type' => $ct], $body, 45);
        if ($res['status'] >= 300) {
            \Radar\Core\Log::warn('bilan cumulé : réponse refusée', ['status' => $res['status'], 'body' => mb_substr((string) $res['body'], 0, 300)]);
        }
    }

    /** Corps multipart (message JSON + une image). @return array{0:string, 1:string} [corps, type de contenu] */
    public static function multipart(array $payload, string $png, string $file): array
    {
        $bd = 'rg' . bin2hex(random_bytes(12));
        $body = "--$bd\r\nContent-Disposition: form-data; name=\"payload_json\"\r\nContent-Type: application/json\r\n\r\n" . json_encode($payload, JSON_UNESCAPED_UNICODE) . "\r\n"
            . "--$bd\r\nContent-Disposition: form-data; name=\"files[0]\"; filename=\"$file\"\r\nContent-Type: image/png\r\n\r\n" . $png . "\r\n--$bd--\r\n";
        return [$body, 'multipart/form-data; boundary=' . $bd];
    }

    /** Image du rapport (espionnage ou combat) envoyée à la place du message d'attente de la commande. */
    public static function reportReply(string $cmd, string $key, string $app, string $token, string $lang, string $guild = ''): void
    {
        self::$guild = $guild;
        $url = self::API . '/webhooks/' . rawurlencode($app) . '/' . rawurlencode($token) . '/messages/@original';
        $h = ['User-Agent' => 'DiscordBot (' . Config::appUrl() . ', 1.0)'];
        $m = self::reportMessage($key, $lang, $cmd === 'combat' ? 'cr' : 'sr', self::guildUniverses());
        if (isset($m['error'])) {
            Http::request('PATCH', $url, $h + ['Content-Type' => 'application/json'], json_encode(['embeds' => [['description' => '⚠️ ' . $m['error'], 'color' => 0xE07070]], 'allowed_mentions' => ['parse' => []]], JSON_UNESCAPED_UNICODE), 15);
            return;
        }
        [$body, $ct] = self::multipart($m['payload'], $m['png'], $m['file']);
        $res = Http::request('PATCH', $url, $h + ['Content-Type' => $ct], $body, 30);
        if ($res['status'] >= 300) {
            \Radar\Core\Log::warn('réponse discord', ['status' => $res['status'], 'body' => mb_substr((string) $res['body'], 0, 300)]);
        }
    }

    /** Réponse à un message où une clé a été collée (passerelle Discord). */
    public static function replyToMessage(string $channel, string $messageId, string $key, string $lang, string $guild = ''): void
    {
        self::$guild = $guild;
        $m = self::reportMessage($key, $lang, '', self::guildUniverses());
        $h = ['Authorization' => 'Bot ' . Config::get('DISCORD_BOT_TOKEN'), 'User-Agent' => 'DiscordBot (' . Config::appUrl() . ', 1.0)'];
        if (isset($m['error'])) {
            if (!empty($m['other'])) {
                return;   // rapport d'un autre univers : rien à dire dans ce salon
            }
            // Sinon on explique en une ligne, en réponse au message (plutôt qu'un « en train d'écrire » sans suite)
            Http::request('POST', self::API . '/channels/' . $channel . '/messages', $h + ['Content-Type' => 'application/json'], json_encode([
                'embeds' => [['description' => '⚠️ ' . $m['error'], 'color' => 0xE07070]], 'allowed_mentions' => ['parse' => []],
                'message_reference' => ['message_id' => $messageId, 'fail_if_not_exists' => false],
            ], JSON_UNESCAPED_UNICODE), 15);
            return;
        }
        $m['payload']['message_reference'] = ['message_id' => $messageId, 'fail_if_not_exists' => false];
        [$body, $ct] = self::multipart($m['payload'], $m['png'], $m['file']);
        $res = Http::request('POST', self::API . '/channels/' . $channel . '/messages', $h + ['Content-Type' => $ct], $body, 30);
        if ($res['status'] >= 300) {
            \Radar\Core\Log::warn('clé collée : réponse refusée', ['status' => $res['status'], 'body' => mb_substr((string) $res['body'], 0, 300)]);
        }
    }

    /** Salon parent d'un fil de discussion ('' pour un salon normal). */
    public static function threadParent(string $channel): string
    {
        try {
            [$st, $j] = self::bot('GET', '/channels/' . $channel);
        } catch (\Throwable $e) {
            return '';
        }
        return $st === 200 && in_array((int) ($j['type'] ?? 0), [10, 11, 12], true) ? (string) ($j['parent_id'] ?? '') : '';
    }

    /** « … est en train d'écrire » pendant que l'image se prépare. */
    public static function typing(string $channel): void
    {
        try {
            self::bot('POST', '/channels/' . $channel . '/typing');
        } catch (\Throwable $e) {
        }
    }

    private static function translateEmbed(array $e): array
    {
        $t = fn($x) => is_string($x) ? implode("\n", array_map(fn ($l) => \Radar\Core\I18n::t($l), explode("\n", $x))) : $x;
        foreach (['title', 'description'] as $k) {
            if (isset($e[$k])) {
                $e[$k] = $t($e[$k]);
            }
        }
        foreach ($e['fields'] ?? [] as $i => $f) {
            $e['fields'][$i]['name'] = $t($f['name']);
            $e['fields'][$i]['value'] = $t($f['value']);
        }
        return $e;
    }

    /** Serveur Discord d'où vient la commande (vide en message privé). */
    private static string $guild = '';

    /**
     * Univers reliés au serveur Discord : bot ajouté pour un univers (résumé quotidien) ou pour un espace d'alliance.
     * Les commandes et les clés collées ne répondent que pour ces univers.
     * @return int[]
     */
    private static function guildUniverses(): array
    {
        if (!preg_match('/^\d{5,25}$/', self::$guild)) {
            return [];
        }
        $g = self::$guild;
        $ids = array_map('intval', array_column(Db::all("SELECT DISTINCT (value->>'universe_id')::int AS u FROM app_setting WHERE key LIKE ?", ['dbot_pub:' . $g . ':%']), 'u'));
        $ids = array_merge($ids, array_map('intval', array_column(Db::all("SELECT DISTINCT universe_id AS u FROM space WHERE discord_webhook LIKE ?", ['bot:' . $g . ':%']), 'u')));
        return array_values(array_unique(array_filter($ids)));
    }

    /** Langue de l'univers relié au serveur Discord (communauté fr, de, es ; anglais pour les autres), ou null s'il n'y en a pas. */
    public static function guildLang(string $guild): ?string
    {
        $ids = self::linkedUniverses($guild);
        if (!$ids) {
            return null;
        }
        $c = (string) Db::value('SELECT community FROM universe WHERE id = ?', [$ids[0]]);
        return isset(\Radar\Core\I18n::LANGS[$c]) ? $c : 'en';
    }

    /** Identifiants des univers reliés à un serveur Discord. @return int[] */
    public static function linkedUniverses(string $guild): array
    {
        self::$guild = $guild;
        return self::guildUniverses();
    }

    private static function universe(?string $name): array
    {
        $linked = self::linkedOrFail();
        if ($name) {
            foreach ($linked as $u) {
                if (mb_strtolower((string) $u['name']) === mb_strtolower($name) || $u['host'] === $name || (string) $u['number'] === $name) {
                    return $u;
                }
            }
            throw new \RuntimeException(\Radar\Core\I18n::t('Ce serveur Discord est relié à :') . ' ' . implode(', ', array_column($linked, 'name')) . '.');
        }
        return $linked[0];
    }

    /** Univers reliés au serveur, ou refus clair (message privé, bot ajouté sans univers). */
    private static function linkedOrFail(): array
    {
        $rows = [];
        foreach (self::guildUniverses() as $id) {
            if ($u = Db::one('SELECT * FROM universe WHERE id = ?', [$id])) {
                $rows[] = $u;
            }
        }
        if (!$rows) {
            throw new \RuntimeException(self::$guild === ''
                ? \Radar\Core\I18n::t('Les commandes marchent sur un serveur Discord où le bot est relié à un univers.')
                : \Radar\Core\I18n::t('Le bot n\'est relié à aucun univers sur ce serveur : ajoute-le depuis la page de l\'univers sur radargalactique.com.'));
        }
        return $rows;
    }

    /** Sans univers précisé et plusieurs univers reliés au serveur : le premier où le nom existe. */
    private static function universeWith(?string $uni, string $sql, array $args): array
    {
        self::linkedOrFail();
        if (!$uni) {
            foreach (self::guildUniverses() as $id) {
                if (Db::value($sql, array_merge([$id], $args))) {
                    return Db::one('SELECT * FROM universe WHERE id = ?', [$id]) ?? self::universe(null);
                }
            }
        }
        return self::universe($uni);
    }

    private static function hint(?string $uni): string
    {
        return '';
    }

    private static function playerEmbed(string $name, ?string $uni): array
    {
        $u = self::universeWith($uni, 'SELECT 1 FROM player WHERE universe_id = ? AND lower(name) = lower(?) AND deleted_at IS NULL', [$name]);
        $p = Db::one(
            'SELECT p.*, c.total, c.r_total, c.d_total, c.military, c.r_military, a.tag FROM player p
             LEFT JOIN player_current c ON c.player_id = p.id LEFT JOIN alliance a ON a.id = p.alliance_id
             WHERE p.universe_id = ? AND lower(p.name) = lower(?) AND p.deleted_at IS NULL',
            [(int) $u['id'], $name]
        );
        if (!$p) {
            throw new \RuntimeException("Joueur « $name » introuvable sur " . $u['name'] . '.' . self::hint($uni));
        }
        [$status] = status_label($p['status']);
        return [
            'title' => $p['name'] . ($p['tag'] ? ' [' . $p['tag'] . ']' : '') . ' — ' . $u['name'],
            'url' => Config::appUrl() . ub($u, '/joueur/' . $p['id']),
            'fields' => [
                ['name' => 'Rang', 'value' => (string) ($p['r_total'] ?? '—'), 'inline' => true],
                ['name' => 'Points', 'value' => nf($p['total']) . ' (' . nfs($p['d_total']) . ' / 24 h)', 'inline' => true],
                ['name' => 'Militaire', 'value' => nf($p['military']) . ' (rang ' . ($p['r_military'] ?? '—') . ')', 'inline' => true],
                ['name' => 'Statut', 'value' => $status, 'inline' => true],
            ],
        ];
    }

    private static function allianceEmbed(string $tag, ?string $uni): array
    {
        $u = self::universeWith($uni, 'SELECT 1 FROM alliance WHERE universe_id = ? AND (lower(tag) = lower(?) OR lower(name) = lower(?)) AND deleted_at IS NULL', [$tag, $tag]);
        $a = Db::one(
            'SELECT a.*, c.total, c.r_total, c.d_total FROM alliance a LEFT JOIN alliance_current c ON c.alliance_id = a.id
             WHERE a.universe_id = ? AND (lower(a.tag) = lower(?) OR lower(a.name) = lower(?)) AND a.deleted_at IS NULL',
            [(int) $u['id'], $tag, $tag]
        );
        if (!$a) {
            throw new \RuntimeException("Alliance « $tag » introuvable sur " . $u['name'] . '.' . self::hint($uni));
        }
        return [
            'title' => '[' . $a['tag'] . '] ' . $a['name'] . ' — ' . $u['name'],
            'url' => Config::appUrl() . ub($u, '/alliance/' . $a['id']),
            'fields' => [
                ['name' => 'Rang', 'value' => (string) ($a['r_total'] ?? '—'), 'inline' => true],
                ['name' => 'Points', 'value' => nf($a['total']) . ' (' . nfs($a['d_total']) . ' / 24 h)', 'inline' => true],
                ['name' => 'Membres', 'value' => (string) $a['member_count'], 'inline' => true],
                ['name' => 'Recrutement', 'value' => $a['open'] === null ? '—' : ($a['open'] ? 'ouvert' : 'fermé'), 'inline' => true],
            ],
        ];
    }

    private static function flightEmbed(string $from, string $to, int $speed, int $pct, ?string $uni): array
    {
        $u = self::universe($uni);
        $a = Calc::coords($from);
        $b = Calc::coords($to);
        if (!$a || !$b) {
            throw new \RuntimeException('Coordonnées attendues au format G:SSS:P.');
        }
        $d = Calc::distance($a, $b, (int) $u['galaxies'], (int) $u['systems'], (bool) $u['donut_galaxy'], (bool) $u['donut_system']);
        $t = Calc::duration($d, max(1, $speed), $pct, (int) $u['speed_fleet_war']);
        return [
            'title' => "Vol $from → $to",
            'description' => sprintf('Distance %s · vitesse %s · %d %% · flotte x%d', nf($d), nf($speed), $pct, $u['speed_fleet_war']),
            'fields' => [['name' => 'Durée', 'value' => Calc::formatDuration($t), 'inline' => true]],
        ];
    }

    public static function registerCommands(): string
    {
        $app = Config::get('DISCORD_CLIENT_ID');
        $bot = Config::get('DISCORD_BOT_TOKEN');
        if (!$app || !$bot) {
            throw new \RuntimeException('DISCORD_CLIENT_ID et DISCORD_BOT_TOKEN requis');
        }
        $uni = ['type' => 3, 'name' => 'univers', 'description' => 'Nom ou numéro de l\'univers', 'required' => false];
        $commands = [
            ['name' => 'joueur', 'description' => 'Fiche d\'un joueur', 'options' => [['type' => 3, 'name' => 'nom', 'description' => 'Pseudo', 'required' => true], $uni]],
            ['name' => 'alliance', 'description' => 'Fiche d\'une alliance', 'options' => [['type' => 3, 'name' => 'tag', 'description' => 'Tag ou nom', 'required' => true], $uni]],
            ['name' => 'vol', 'description' => 'Temps de vol entre deux coordonnées', 'options' => [
                ['type' => 3, 'name' => 'depart', 'description' => 'G:SSS:P', 'required' => true],
                ['type' => 3, 'name' => 'arrivee', 'description' => 'G:SSS:P', 'required' => true],
                ['type' => 4, 'name' => 'vitesse_vaisseau', 'description' => 'Vitesse du vaisseau le plus lent', 'required' => false],
                ['type' => 4, 'name' => 'pourcentage', 'description' => '10 à 100', 'required' => false],
                $uni,
            ]],
            ['name' => 'espionnage', 'description' => 'Rapport d\'espionnage mis en page (clé API sr-…)', 'name_localizations' => ['en-US' => 'spy', 'en-GB' => 'spy', 'de' => 'spionage', 'es-ES' => 'espionaje'],
                'description_localizations' => ['en-US' => 'Formatted spy report (sr-… API key)', 'en-GB' => 'Formatted spy report (sr-… API key)', 'de' => 'Spionagebericht als Bild (API-Schlüssel sr-…)', 'es-ES' => 'Informe de espionaje en imagen (clave API sr-…)'],
                'options' => [['type' => 3, 'name' => 'cle', 'description' => 'Clé API du rapport (sr-fr-…)', 'name_localizations' => ['en-US' => 'key', 'en-GB' => 'key', 'de' => 'schluessel', 'es-ES' => 'clave'], 'required' => true]]],
            ['name' => 'combat', 'description' => 'Rapport de combat mis en page (clé API cr-…)', 'name_localizations' => ['en-US' => 'battle', 'en-GB' => 'battle', 'de' => 'kampf', 'es-ES' => 'combate'],
                'description_localizations' => ['en-US' => 'Formatted battle report (cr-… API key)', 'en-GB' => 'Formatted battle report (cr-… API key)', 'de' => 'Kampfbericht als Bild (API-Schlüssel cr-…)', 'es-ES' => 'Informe de combate en imagen (clave API cr-…)'],
                'options' => [['type' => 3, 'name' => 'cle', 'description' => 'Clé API du rapport (cr-fr-…)', 'name_localizations' => ['en-US' => 'key', 'en-GB' => 'key', 'de' => 'schluessel', 'es-ES' => 'clave'], 'required' => true]]],
        ];
        $r = Http::request('PUT', self::API . '/applications/' . $app . '/commands', ['Authorization' => 'Bot ' . $bot, 'Content-Type' => 'application/json', 'User-Agent' => 'DiscordBot (' . Config::appUrl() . ', 1.0)'], json_encode($commands));
        if ($r['status'] >= 300) {
            throw new \RuntimeException('Discord HTTP ' . $r['status'] . ' : ' . $r['body']);
        }
        return 'Commandes Discord enregistrées : /joueur, /alliance, /vol, /espionnage, /combat';
    }
}
