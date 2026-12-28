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
        // Langue de l'utilisateur Discord (fr, en-US, de…), sinon celle du serveur Discord.
        $loc = strtolower(substr((string) ($i['locale'] ?? $i['guild_locale'] ?? 'fr'), 0, 2));
        \Radar\Core\I18n::setLocale(isset(\Radar\Core\I18n::LANGS[$loc]) ? $loc : 'en');
        $name = $i['data']['name'] ?? '';
        $opts = [];
        foreach ($i['data']['options'] ?? [] as $o) {
            $opts[$o['name']] = $o['value'];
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

    private static function translateEmbed(array $e): array
    {
        $t = fn($x) => is_string($x) ? \Radar\Core\I18n::t($x) : $x;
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

    private static function universe(?string $name): array
    {
        if ($name) {
            $u = Db::one('SELECT * FROM universe WHERE lower(name) = lower(?) OR host = ? OR CAST(number AS text) = ? ORDER BY active DESC LIMIT 1', [$name, $name, $name]);
            if (!$u) {
                throw new \RuntimeException('Univers inconnu : ' . $name);
            }
            return $u;
        }
        $default = Config::get('DISCORD_DEFAULT_UNIVERSE');
        $u = $default ? Db::one('SELECT * FROM universe WHERE host = ?', [$default]) : null;
        return $u ?? Db::one('SELECT * FROM universe ORDER BY active DESC, id LIMIT 1') ?? throw new \RuntimeException('Aucun univers suivi.');
    }

    private static function playerEmbed(string $name, ?string $uni): array
    {
        $u = self::universe($uni);
        $p = Db::one(
            'SELECT p.*, c.total, c.r_total, c.d_total, c.military, c.r_military, a.tag FROM player p
             LEFT JOIN player_current c ON c.player_id = p.id LEFT JOIN alliance a ON a.id = p.alliance_id
             WHERE p.universe_id = ? AND lower(p.name) = lower(?) AND p.deleted_at IS NULL',
            [(int) $u['id'], $name]
        );
        if (!$p) {
            throw new \RuntimeException("Joueur « $name » introuvable sur " . $u['name'] . '.');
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
        $u = self::universe($uni);
        $a = Db::one(
            'SELECT a.*, c.total, c.r_total, c.d_total FROM alliance a LEFT JOIN alliance_current c ON c.alliance_id = a.id
             WHERE a.universe_id = ? AND (lower(a.tag) = lower(?) OR lower(a.name) = lower(?)) AND a.deleted_at IS NULL',
            [(int) $u['id'], $tag, $tag]
        );
        if (!$a) {
            throw new \RuntimeException("Alliance « $tag » introuvable sur " . $u['name'] . '.');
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
        ];
        $r = Http::request('PUT', self::API . '/applications/' . $app . '/commands', ['Authorization' => 'Bot ' . $bot, 'Content-Type' => 'application/json', 'User-Agent' => 'DiscordBot (' . Config::appUrl() . ', 1.0)'], json_encode($commands));
        if ($r['status'] >= 300) {
            throw new \RuntimeException('Discord HTTP ' . $r['status'] . ' : ' . $r['body']);
        }
        return 'Commandes Discord enregistrées : /joueur, /alliance, /vol';
    }
}
