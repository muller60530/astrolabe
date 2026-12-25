<?php
declare(strict_types=1);

namespace Radar\Controller;

use Radar\Core\Config;
use Radar\Core\Db;
use Radar\Core\Request;
use Radar\Core\Response;

/**
 * Téléchargement de l'extension et numéro de la dernière version.
 * Les fichiers sont dans releases/extension (publiés par bin/release-extension) ; tant que l'extension est en bêta,
 * seuls les bêta-testeurs et les administrateurs peuvent les télécharger. Le numéro de version, lui, est public :
 * l'extension le lit (si l'utilisateur l'a demandé) pour signaler une nouvelle version.
 */
final class ExtensionController extends Base
{
    public const FLAVORS = [
        // Paquets proposés au téléchargement
        'public-chrome' => ['Chrome, Edge, Opera, Brave', 'Extension'],
        'public-firefox' => ['Firefox', 'Extension'],
    ];

    public static function latest(): array
    {
        $f = RADAR_ROOT . '/releases/extension/latest.json';
        $d = is_file($f) ? json_decode((string) file_get_contents($f), true) : null;
        return is_array($d) ? $d : ['version' => '0.0.0', 'notes' => '', 'at' => null];
    }

    /** Durée de validité d'un lien de téléchargement personnel envoyé par e-mail. */
    private const LINK_DAYS = 30;

    /** Clé des liens signés, créée une fois et gardée en base (jamais dans le code ni l'e-mail). */
    private static function secret(): string
    {
        $k = Db::value("SELECT value->>'k' FROM app_setting WHERE key = 'download_secret'");
        if (!$k) {
            Db::run("INSERT INTO app_setting (key, value) VALUES ('download_secret', CAST(? AS jsonb)) ON CONFLICT (key) DO NOTHING", [json_encode(['k' => bin2hex(random_bytes(32))])]);
            $k = Db::value("SELECT value->>'k' FROM app_setting WHERE key = 'download_secret'");
        }
        return (string) $k;
    }

    private static function sign(int $id, int $exp): string
    {
        return substr(hash_hmac('sha256', $id . '|' . $exp, self::secret()), 0, 40);
    }

    /** Lien personnel (candidature bêta acceptée) : page de téléchargement Chrome et Firefox, sans connexion, valable 30 jours. */
    public static function personalLink(int $waitlistId): string
    {
        $exp = time() + self::LINK_DAYS * 86400;
        return Config::appUrl() . '/extension/acces?' . http_build_query(['i' => $waitlistId, 'x' => $exp, 's' => self::sign($waitlistId, $exp)]);
    }

    /** Lien signé valide et candidature toujours acceptée → identifiant de la candidature, sinon null. */
    private static function checkLink(Request $req): ?array
    {
        $id = (int) $req->get('i', 0); $exp = (int) $req->get('x', 0); $sig = (string) $req->get('s', '');
        if ($id <= 0 || $exp < time() || !preg_match('/^[a-f0-9]{40}$/', $sig) || !hash_equals(self::sign($id, $exp), $sig)) {
            return null;
        }
        $row = Db::one("SELECT id, game_name FROM waitlist WHERE id = ? AND beta = 'approved' AND unsubscribed_at IS NULL", [$id]);
        return $row ? $row + ['q' => http_build_query(['i' => $id, 'x' => $exp, 's' => $sig])] : null;
    }

    public function access(Request $req): Response
    {
        $row = self::checkLink($req);
        $d = self::latest();
        if (!$row) {
            return $this->page('extension_access', ['title' => 'Téléchargement de l\'extension', 'd' => $d, 'files' => [], 'invalid' => true], 410);
        }
        return $this->page('extension_access', ['title' => 'Téléchargement de l\'extension', 'd' => $d, 'files' => self::files($d), 'invalid' => false, 'q' => $row['q'], 'player' => (string) $row['game_name']]);
    }

    public function accessFile(Request $req): Response
    {
        if (!self::checkLink($req)) {
            return $this->page('extension_access', ['title' => 'Téléchargement de l\'extension', 'd' => self::latest(), 'files' => [], 'invalid' => true], 410);
        }
        return self::zip((string) ($req->params['flavor'] ?? ''));
    }

    /** @return array<string, array{nav: string, label: string, size: int}> */
    public static function files(array $d): array
    {
        $files = [];
        foreach (self::FLAVORS as $k => [$nav, $label]) {
            $p = RADAR_ROOT . '/releases/extension/radar-galactique-companion-' . $d['version'] . '-' . $k . '.zip';
            if (is_file($p)) {
                $files[$k] = ['nav' => $nav, 'label' => $label, 'size' => filesize($p)];
            }
        }
        return $files;
    }

    private static function zip(string $k): Response
    {
        $d = self::latest();
        $p = RADAR_ROOT . '/releases/extension/radar-galactique-companion-' . $d['version'] . '-' . $k . '.zip';
        if (!isset(self::FLAVORS[$k]) || !is_file($p)) {
            throw new NotFound('Fichier introuvable');
        }
        return new Response((string) file_get_contents($p), 200, [
            'Content-Type' => 'application/zip',
            'Content-Disposition' => 'attachment; filename="' . basename($p) . '"',
            'Cache-Control' => 'private, no-store',
            'Referrer-Policy' => 'no-referrer',
        ]);
    }

    public function version(Request $req): Response
    {
        $d = self::latest();
        return Response::json(['version' => $d['version'], 'notes' => $d['notes'] ?? '', 'at' => $d['at'] ?? null, 'page' => '/extension'], 200,
            ['Cache-Control' => 'public, max-age=600', 'Access-Control-Allow-Origin' => '*']);
    }

    public function index(Request $req): Response
    {
        $u = $this->requireUser();
        $d = self::latest();
        $files = self::files($d);
        return $this->page('extension', ['title' => 'Extension Radar Galactique Companion', 'd' => $d, 'files' => $files, 'user' => $u, 'allowed' => BetaController::allowed($u)]);
    }

    /** Guide en ligne, public : chaque fonction expliquée, captures à l'appui. */
    public function guide(Request $req): Response
    {
        return $this->page('extension_guide', ['title' => 'Guide de l\'extension Radar Galactique Companion']);
    }

    public function file(Request $req): Response
    {
        $u = $this->requireUser();
        if (!$u) {
            return $this->loginRedirect($req);
        }
        if (!BetaController::allowed($u)) {
            return Response::redirect('/toolkit#beta');
        }
        return self::zip((string) ($req->params['flavor'] ?? ''));
    }
}
