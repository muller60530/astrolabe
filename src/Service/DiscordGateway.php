<?php
declare(strict_types=1);

namespace Radar\Service;

use Radar\Core\Config;
use Radar\Core\Log;

/**
 * Passerelle Discord (WebSocket) : le bot lit les messages des salons où il est présent et répond en image
 * à chaque clé API de rapport collée (sr-… espionnage, cr-… combat), comme le bot de PTRE.
 *
 * Demande l'intention privilégiée « Message Content Intent » (portail développeur Discord › Bot).
 * Processus à part (service « discord » de compose.yaml) : php bin/radar discord-gateway.
 * Client WebSocket minimal : texte JSON, pas de compression ; ping, fermeture et reconnexion gérés.
 */
final class DiscordGateway
{
    // GUILDS (1) + GUILD_MESSAGES (512) + DIRECT_MESSAGES (4096) + MESSAGE_CONTENT (32768)
    private const INTENTS = 1 | 512 | 4096 | 32768;
    private const HOST = 'gateway.discord.gg';

    /** @var resource|null */
    private $sock = null;
    private string $buf = '';
    private string $frag = '';
    private ?int $seq = null;
    private float $beatEvery = 41.25;
    private float $nextBeat = 0;
    private bool $acked = true;
    /** Langue de chaque serveur Discord (préférence du serveur), pour l'image */
    private array $guildLang = [];
    /** Fil de discussion → salon qui le contient */
    private array $parents = [];
    private ?string $botId = null;
    /** Option « Message Content » refusée : connexion sans elle (le bot lit alors les messages qui le mentionnent) */
    private bool $noContent = false;

    public function run(): void
    {
        while (true) {
            if (!Discord::botEnabled()) {
                $this->status('arrêt', 'bot pas encore configuré');
                $this->pause(60);
                continue;
            }
            $this->startedAt = time();
            try {
                $wait = $this->session();
            } catch (\Throwable $e) {
                Log::warn('passerelle discord', ['err' => $e->getMessage()]);
                $this->status('erreur', $e->getMessage());
                $wait = 10;
            }
            $this->close();
            $this->pause($wait);
        }
    }

    /** Attente avant reconnexion, interrompue par « Relancer la connexion » (Admin › Bot Discord). */
    private function pause(int $seconds): void
    {
        $until = time() + $seconds;
        while (time() < $until) {
            if ($this->restartAsked()) {
                return;
            }
            sleep(min(5, max(1, $until - time())));
        }
    }

    private float $startedAt = 0;
    private int $lastStatus = 0;

    private function restartAsked(): bool
    {
        try {
            $at = (string) \Radar\Core\Db::value("SELECT value->>'at' FROM app_setting WHERE key = 'discord_gateway_restart'");
        } catch (\Throwable $e) {
            \Radar\Core\Db::reset();
            return false;
        }
        if ($at !== '' && strtotime($at) > $this->startedAt) {
            $this->noContent = false;
            return true;
        }
        return false;
    }

    /** État visible dans l'admin : connecté, ou dernière raison d'échec. */
    private function status(string $state, ?string $reason = null, array $extra = []): void
    {
        try {
            \Radar\Core\Db::run("INSERT INTO app_setting (key, value) VALUES ('discord_gateway', CAST(? AS jsonb)) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value",
                [json_encode(['state' => $state, 'reason' => $reason, 'at' => gmdate('c')] + $extra, JSON_UNESCAPED_UNICODE)]);
        } catch (\Throwable $e) {
            \Radar\Core\Db::reset();
        }
        $this->lastStatus = time();
    }

    /** Une connexion : renvoie le nombre de secondes à attendre avant la suivante. */
    private function session(): int
    {
        $ctx = stream_context_create(['ssl' => ['peer_name' => self::HOST, 'SNI_enabled' => true, 'verify_peer' => true]]);
        $this->sock = @stream_socket_client('tls://' . self::HOST . ':443', $errno, $errstr, 20, STREAM_CLIENT_CONNECT, $ctx);
        if (!$this->sock) {
            throw new \RuntimeException('connexion impossible : ' . $errstr);
        }
        $key = base64_encode(random_bytes(16));
        fwrite($this->sock, "GET /?v=10&encoding=json HTTP/1.1\r\nHost: " . self::HOST . "\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
            . "Sec-WebSocket-Key: $key\r\nSec-WebSocket-Version: 13\r\nUser-Agent: DiscordBot (" . Config::appUrl() . ", 1.0)\r\n\r\n");
        $head = '';
        while (!str_contains($head, "\r\n\r\n")) {
            $c = fread($this->sock, 1024);
            if ($c === false || $c === '') {
                throw new \RuntimeException('poignée de main interrompue');
            }
            $head .= $c;
        }
        [$h, $rest] = explode("\r\n\r\n", $head, 2);
        if (!preg_match('#^HTTP/1\.1 101#', $h)) {
            throw new \RuntimeException('refus de la passerelle : ' . strtok($h, "\r\n"));
        }
        $this->buf = $rest;
        $this->frag = '';
        $this->acked = true;
        stream_set_blocking($this->sock, false);

        while (true) {
            if (time() - $this->lastStatus >= 60) {
                if ($this->restartAsked()) {
                    return 1;
                }
                if ($this->botId) {
                    $this->status('connecté', $this->noContent ? 'option « Message Content » refusée par Discord : le bot ne lit que les messages qui le mentionnent (@Radar Galactique + clé)' : null, ['guilds' => count($this->guildLang), 'partial' => $this->noContent]);
                }
            }
            // Battement de cœur : sans accusé du précédent, la connexion est morte
            if ($this->nextBeat > 0 && microtime(true) >= $this->nextBeat) {
                if (!$this->acked) {
                    return 2;
                }
                $this->send(['op' => 1, 'd' => $this->seq]);
                $this->acked = false;
                $this->nextBeat = microtime(true) + $this->beatEvery;
            }
            $r = [$this->sock];
            $w = $x = null;
            $timeout = $this->nextBeat > 0 ? max(0.05, min(5, $this->nextBeat - microtime(true))) : 5;
            if (@stream_select($r, $w, $x, (int) $timeout, (int) (fmod($timeout, 1) * 1e6)) === false) {
                return 5;
            }
            if ($r) {
                $chunk = fread($this->sock, 65536);
                if ($chunk === '' && feof($this->sock)) {
                    return 3;
                }
                $this->buf .= (string) $chunk;
            }
            while (($frame = $this->frame()) !== null) {
                [$op, $data] = $frame;
                if ($op === 8) {
                    $code = strlen($data) >= 2 ? unpack('n', substr($data, 0, 2))[1] : 0;
                    return $this->closed($code);
                }
                if ($op === 9) {
                    $this->raw(0xA, $data);   // pong
                    continue;
                }
                if ($op !== 1) {
                    continue;
                }
                $wait = $this->dispatch(json_decode($data, true) ?: []);
                if ($wait !== null) {
                    return $wait;
                }
            }
        }
    }

    /** Message de la passerelle ; renvoie une attente pour se reconnecter, ou null. */
    private function dispatch(array $p): ?int
    {
        if (isset($p['s'])) {
            $this->seq = (int) $p['s'];
        }
        switch ((int) ($p['op'] ?? -1)) {
            case 10:   // Hello
                $this->beatEvery = ((int) ($p['d']['heartbeat_interval'] ?? 41250)) / 1000;
                $this->nextBeat = microtime(true) + $this->beatEvery * (mt_rand(10, 90) / 100);
                $this->send(['op' => 2, 'd' => ['token' => Config::get('DISCORD_BOT_TOKEN'), 'intents' => $this->noContent ? self::INTENTS & ~32768 : self::INTENTS,
                    'properties' => ['os' => 'linux', 'browser' => 'radar-galactique', 'device' => 'radar-galactique']]]);
                return null;
            case 11:
                $this->acked = true;
                return null;
            case 1:
                $this->send(['op' => 1, 'd' => $this->seq]);
                return null;
            case 7:   // Reconnexion demandée
                return 1;
            case 9:   // Session invalide
                $this->seq = null;
                return random_int(2, 5);
            case 0:
                $this->event((string) ($p['t'] ?? ''), (array) ($p['d'] ?? []));
                return null;
        }
        return null;
    }

    private function event(string $t, array $d): void
    {
        if ($t === 'READY') {
            $this->botId = (string) ($d['user']['id'] ?? '');
            Log::info('passerelle discord prête', ['serveurs' => count($d['guilds'] ?? [])]);
            $this->status('connecté', $this->noContent ? 'option « Message Content » refusée par Discord : le bot ne lit que les messages qui le mentionnent (@Radar Galactique + clé)' : null, ['guilds' => count($d['guilds'] ?? []), 'partial' => $this->noContent]);
            return;
        }
        if ($t === 'GUILD_CREATE') {
            $this->guildLang[(string) $d['id']] = strtolower(substr((string) ($d['preferred_locale'] ?? 'fr'), 0, 2));
            foreach ((array) ($d['threads'] ?? []) as $th) {
                $this->parents[(string) $th['id']] = (string) ($th['parent_id'] ?? '');
            }
            return;
        }
        if ($t === 'THREAD_CREATE' || $t === 'THREAD_UPDATE') {
            $this->parents[(string) $d['id']] = (string) ($d['parent_id'] ?? '');
            return;
        }
        if ($t === 'THREAD_LIST_SYNC') {
            foreach ((array) ($d['threads'] ?? []) as $th) {
                $this->parents[(string) $th['id']] = (string) ($th['parent_id'] ?? '');
            }
            return;
        }
        if ($t !== 'MESSAGE_CREATE' || !empty($d['author']['bot']) || (string) ($d['author']['id'] ?? '') === $this->botId) {
            return;
        }
        if (empty($d['guild_id'])) {
            return;
        }
        $keys = array_values(array_filter(ReportApi::keys((string) ($d['content'] ?? '')), fn ($k) => str_starts_with($k, 'sr-') || str_starts_with($k, 'cr-') || str_starts_with($k, 'rr-')));
        // Seulement les rapports de l'univers relié à ce serveur Discord
        $allowed = Discord::linkedUniverses((string) $d['guild_id']);
        $ch = (string) ($d['channel_id'] ?? '');
        if (!array_key_exists($ch, $this->parents)) {
            $this->parents[$ch] = Discord::threadParent($ch);   // salon normal : '' (une seule requête, gardée en mémoire)
        }
        $parent = $this->parents[$ch];
        $keys = array_values(array_filter($keys, function ($k) use ($allowed, $parent, $d) {
            if (!preg_match(ReportApi::KEY_RX, $k, $m)) {
                return false;
            }
            $id = (int) \Radar\Core\Db::value('SELECT id FROM universe WHERE host = ?', ['s' . (int) $m[3] . '-' . strtolower($m[2]) . '.ogame.gameforge.com']);
            // et seulement dans les salons choisis pour ce type de rapport (Publications Discord)
            return in_array($id, $allowed, true) && DiscordDigest::keysAllowed((string) $d['guild_id'], $id, strtolower($m[1]) === 'sr' ? 'spy' : 'combat', (string) ($d['channel_id'] ?? ''), $parent);
        }));
        if (!$keys) {
            return;
        }
        $channel = (string) ($d['channel_id'] ?? '');
        // Langue de l'univers relié au serveur (FR → français), sinon celle du serveur Discord
        $loc = Discord::guildLang((string) $d['guild_id']) ?? $this->guildLang[(string) ($d['guild_id'] ?? '')] ?? 'fr';
        $lang = isset(\Radar\Core\I18n::LANGS[$loc]) ? $loc : 'en';
        Discord::typing($channel);
        // Plusieurs combats, ou un recyclage : un seul bilan cumulé (butin + recyclé − pertes) ; les espionnages restent à part
        $cr = array_values(array_filter($keys, fn ($k) => !str_starts_with($k, 'sr-')));
        $rr = array_filter($cr, fn ($k) => str_starts_with($k, 'rr-'));
        if (count($cr) >= 2 || $rr) {
            try {
                Discord::replyBundle($channel, (string) $d['id'], $cr, $lang, (string) ($d['guild_id'] ?? ''));
            } catch (\Throwable $e) {
                Log::warn('bilan cumulé', ['err' => $e->getMessage()]);
                \Radar\Core\Db::reset();
            }
            $keys = array_values(array_filter($keys, fn ($k) => str_starts_with($k, 'sr-')));
        }
        foreach (array_slice($keys, 0, 3) as $k) {
            try {
                Discord::replyToMessage($channel, (string) $d['id'], $k, $lang, (string) ($d['guild_id'] ?? ''));
            } catch (\Throwable $e) {
                Log::warn('clé collée', ['err' => $e->getMessage()]);
                \Radar\Core\Db::reset();   // connexion à la base peut-être perdue après une longue attente
            }
        }
    }

    private function closed(int $code): int
    {
        $why = [4004 => 'jeton du bot refusé', 4013 => 'intentions invalides', 4014 => 'intention « Message Content » non activée dans le portail Discord'][$code] ?? null;
        Log::warn('passerelle discord fermée', ['code' => $code, 'raison' => $why]);
        $this->botId = null;
        $this->status('erreur', $why ?? ('fermeture ' . $code));
        if ($code === 4014 && !$this->noContent) {
            $this->noContent = true;   // nouvel essai tout de suite sans l'option ; « Relancer la connexion » réessaie avec
            return 2;
        }
        return in_array($code, [4004, 4013, 4014], true) ? 60 : ($code === 4008 ? 30 : 3);
    }

    /** Trame WebSocket complète du tampon : [opcode, données] ou null s'il en manque. */
    private function frame(): ?array
    {
        $b = $this->buf;
        if (strlen($b) < 2) {
            return null;
        }
        $b0 = ord($b[0]);
        $b1 = ord($b[1]);
        $len = $b1 & 0x7F;
        $pos = 2;
        if ($len === 126) {
            if (strlen($b) < 4) {
                return null;
            }
            $len = unpack('n', substr($b, 2, 2))[1];
            $pos = 4;
        } elseif ($len === 127) {
            if (strlen($b) < 10) {
                return null;
            }
            $len = unpack('J', substr($b, 2, 8))[1];
            $pos = 10;
        }
        $mask = ($b1 & 0x80) ? substr($b, $pos, 4) : '';
        $pos += $mask !== '' ? 4 : 0;
        if (strlen($b) < $pos + $len) {
            return null;
        }
        $data = substr($b, $pos, $len);
        $this->buf = substr($b, $pos + $len);
        if ($mask !== '') {
            for ($i = 0; $i < $len; $i++) {
                $data[$i] = $data[$i] ^ $mask[$i % 4];
            }
        }
        $op = $b0 & 0x0F;
        $fin = (bool) ($b0 & 0x80);
        if ($op === 0) {   // suite d'un message fragmenté
            $this->frag .= $data;
            if (!$fin) {
                return $this->frame();
            }
            $data = $this->frag;
            $this->frag = '';
            return [1, $data];
        }
        if ($op === 1 && !$fin) {
            $this->frag = $data;
            return $this->frame();
        }
        return [$op, $data];
    }

    private function send(array $payload): void
    {
        $this->raw(0x1, json_encode($payload, JSON_UNESCAPED_UNICODE));
    }

    /** Trame cliente (toujours masquée). */
    private function raw(int $op, string $data): void
    {
        if (!$this->sock) {
            return;
        }
        $len = strlen($data);
        $head = chr(0x80 | $op);
        if ($len < 126) {
            $head .= chr(0x80 | $len);
        } elseif ($len < 65536) {
            $head .= chr(0x80 | 126) . pack('n', $len);
        } else {
            $head .= chr(0x80 | 127) . pack('J', $len);
        }
        $mask = random_bytes(4);
        $out = '';
        for ($i = 0; $i < $len; $i++) {
            $out .= $data[$i] ^ $mask[$i % 4];
        }
        $msg = $head . $mask . $out;
        stream_set_blocking($this->sock, true);
        for ($off = 0, $n = strlen($msg); $off < $n;) {
            $w = fwrite($this->sock, substr($msg, $off));
            if ($w === false || $w === 0) {
                break;
            }
            $off += $w;
        }
        stream_set_blocking($this->sock, false);
    }

    private function close(): void
    {
        if ($this->sock) {
            @fclose($this->sock);
        }
        $this->sock = null;
        $this->buf = '';
        $this->nextBeat = 0;
    }
}
