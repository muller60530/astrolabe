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
            'url' => Config::appUrl() . '/u/' . $u['id'] . '/joueur/' . $p['id'],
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
            'url' => Config::appUrl() . '/u/' . $u['id'] . '/alliance/' . $a['id'],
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
        $r = Http::request('PUT', self::API . '/applications/' . $app . '/commands', ['Authorization' => 'Bot ' . $bot, 'Content-Type' => 'application/json'], json_encode($commands));
        if ($r['status'] >= 300) {
            throw new \RuntimeException('Discord HTTP ' . $r['status'] . ' : ' . $r['body']);
        }
        return 'Commandes Discord enregistrées : /joueur, /alliance, /vol';
    }
}
