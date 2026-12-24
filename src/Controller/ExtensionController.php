<?php
declare(strict_types=1);

namespace Radar\Controller;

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
        'chrome' => ['Chrome, Edge, Opera, Brave', 'Version complète'],
        'firefox' => ['Firefox', 'Version complète'],
        'public-chrome' => ['Chrome, Edge, Opera, Brave', 'Version publique (sans alertes)'],
        'public-firefox' => ['Firefox', 'Version publique (sans alertes)'],
    ];

    public static function latest(): array
    {
        $f = RADAR_ROOT . '/releases/extension/latest.json';
        $d = is_file($f) ? json_decode((string) file_get_contents($f), true) : null;
        return is_array($d) ? $d : ['version' => '0.0.0', 'notes' => '', 'at' => null];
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
        $files = [];
        foreach (self::FLAVORS as $k => [$nav, $label]) {
            $p = RADAR_ROOT . '/releases/extension/radar-galactique-companion-' . $d['version'] . '-' . $k . '.zip';
            if (is_file($p)) {
                $files[$k] = ['nav' => $nav, 'label' => $label, 'size' => filesize($p)];
            }
        }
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
        $k = (string) ($req->params['flavor'] ?? '');
        $d = self::latest();
        $p = RADAR_ROOT . '/releases/extension/radar-galactique-companion-' . $d['version'] . '-' . $k . '.zip';
        if (!isset(self::FLAVORS[$k]) || !is_file($p)) {
            throw new NotFound('Fichier introuvable');
        }
        return new Response((string) file_get_contents($p), 200, [
            'Content-Type' => 'application/zip',
            'Content-Disposition' => 'attachment; filename="' . basename($p) . '"',
            'Cache-Control' => 'private, no-store',
        ]);
    }
}
