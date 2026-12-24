<?php
declare(strict_types=1);

namespace Radar\Service;

use Radar\Core\Db;
use Radar\Core\Log;
use Radar\Core\Request;
use Radar\Core\Response;

/**
 * Mesure d'audience du site, anonyme et sans cookie.
 *
 * - Aucune IP, aucun identifiant de navigateur n'est stocké.
 * - Visiteur unique du jour = sha256(sel du jour | IP | navigateur), tronqué à 16 octets.
 *   Le sel est tiré au hasard chaque jour et celui de la veille est effacé : l'empreinte ne permet
 *   ni de retrouver l'IP, ni de suivre quelqu'un d'un jour à l'autre.
 * - Robots, ressources, API, pages d'administration et navigateurs qui demandent « ne pas suivre » ne sont pas comptés.
 * - Coût : trois écritures courtes par page HTML affichée ; une erreur ici ne gêne jamais la page.
 */
final class Audience
{
    private const BOT = '/bot|crawl|spider|slurp|preview|fetch|monitor|uptime|curl|wget|python|httpclient|headless|lighthouse|scrapy|facebookexternalhit|discordbot|whatsapp|telegram/i';
    private const ID_AFTER = ['r', 'partage', 'confirmer', 'desinscription', 'fichier', 'lien'];

    public static function record(Request $req, Response $resp, ?array $user): void
    {
        try {
            if ($req->method !== 'GET' || $resp->status !== 200) {
                return;
            }
            if (!str_starts_with((string) ($resp->headers['Content-Type'] ?? ''), 'text/html')) {
                return;
            }
            $path = self::normalize($req->path);
            if ($path === null || ($user['is_admin'] ?? false)) {
                return;
            }
            $ua = (string) ($req->server['HTTP_USER_AGENT'] ?? '');
            if ($ua === '' || preg_match(self::BOT, $ua)) {
                return;
            }
            if (($req->server['HTTP_DNT'] ?? '') === '1' || ($req->server['HTTP_SEC_GPC'] ?? '') === '1') {
                return;
            }
            $day = gmdate('Y-m-d', time() + 3600); // jour de Paris (approché, sans l'heure d'été)
            $salt = self::salt($day);
            $vh = substr(hash('sha256', $salt . '|' . $req->ip() . '|' . $ua, true), 0, 16);
            $mobile = (bool) preg_match('/Mobi|Android|iPhone|iPad/i', $ua);
            $uid = isset($user['id']) ? (int) $user['id'] : null;

            Db::run('INSERT INTO site_hit (day, path, views) VALUES (?, ?, 1) ON CONFLICT (day, path) DO UPDATE SET views = site_hit.views + 1', [$day, $path]);
            Db::run('INSERT INTO site_visitor (day, vh, user_id, mobile, views) VALUES (?, decode(?, \'hex\'), ?, ?, 1)
                     ON CONFLICT (day, vh) DO UPDATE SET views = site_visitor.views + 1, user_id = coalesce(EXCLUDED.user_id, site_visitor.user_id)',
                [$day, bin2hex($vh), $uid, $mobile ? 't' : 'f']);
            $ref = self::referrer($req);
            if ($ref !== null) {
                Db::run('INSERT INTO site_referrer (day, host, n) VALUES (?, ?, 1) ON CONFLICT (day, host) DO UPDATE SET n = site_referrer.n + 1', [$day, $ref]);
            }
        } catch (\Throwable $e) {
            Log::error('audience', ['err' => $e->getMessage()]);
        }
    }

    /** Adresse ramenée à son modèle ; null pour ce qui ne se compte pas. */
    public static function normalize(string $path): ?string
    {
        $path = '/' . trim(strtok($path, '?') ?: '/', '/');
        if (preg_match('#^/(admin|api|assets|i18n\.js|favicon|manifest|sw\.js|robots\.txt|\.well-known)#', $path) || preg_match('#\.(png|jpe?g|svg|ico|css|js|webp|txt|xml|csv)$#i', $path)) {
            return null;
        }
        $segs = explode('/', ltrim($path, '/'));
        foreach ($segs as $i => &$s) {
            if ($s === '') {
                continue;
            }
            if (ctype_digit($s)) {
                $s = ':n';
            } elseif ($i > 0 && in_array($segs[$i - 1], self::ID_AFTER, true)) {
                $s = ':id';
            } elseif (strlen($s) >= 20 && preg_match('/^[A-Za-z0-9_-]+$/', $s)) {
                $s = ':id';
            }
        }
        unset($s);
        $out = '/' . implode('/', $segs);
        return strlen($out) > 120 ? substr($out, 0, 120) : $out;
    }

    private static function referrer(Request $req): ?string
    {
        $r = (string) ($req->server['HTTP_REFERER'] ?? '');
        $h = strtolower((string) parse_url($r, PHP_URL_HOST));
        $self = strtolower((string) ($req->server['HTTP_HOST'] ?? ''));
        if ($h === '' || $h === $self || str_ends_with($h, '.' . $self)) {
            return null;
        }
        return substr(preg_replace('/^www\./', '', $h), 0, 80);
    }

    /** Sel du jour, tiré au hasard ; les sels des jours passés sont effacés. */
    private static function salt(string $day): string
    {
        static $cache = [];
        if (isset($cache[$day])) {
            return $cache[$day];
        }
        $s = Db::value('SELECT encode(salt, \'hex\') FROM site_salt WHERE day = ?', [$day]);
        if (!$s) {
            Db::run('DELETE FROM site_salt WHERE day < ?', [$day]);
            Db::run('INSERT INTO site_salt (day, salt) VALUES (?, decode(?, \'hex\')) ON CONFLICT (day) DO NOTHING', [$day, bin2hex(random_bytes(32))]);
            $s = Db::value('SELECT encode(salt, \'hex\') FROM site_salt WHERE day = ?', [$day]);
        }
        return $cache[$day] = (string) $s;
    }
}
