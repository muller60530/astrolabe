<?php
declare(strict_types=1);

namespace Radar\Controller;

use Radar\Core\Config;
use Radar\Core\Db;
use Radar\Core\Log;
use Radar\Core\Request;
use Radar\Core\Response;
use Radar\Core\Session;
use Radar\Service\Mailer;

/**
 * Page teaser de l'extension (/toolkit) et inscription en avant-première :
 * l'adresse est gardée seulement après un clic sur le lien de confirmation (double confirmation),
 * et chaque e-mail porte un lien de désinscription. Rien d'autre n'est envoyé que l'annonce de sortie.
 */
final class ToolkitController extends Base
{
    public const BROWSERS = ['chrome' => 'Chrome, Edge, Brave, Opera', 'firefox' => 'Firefox', 'both' => 'Les deux'];

    public function show(Request $req): Response
    {
        $count = (int) Db::value('SELECT count(*) FROM waitlist WHERE confirmed_at IS NOT NULL AND unsubscribed_at IS NULL');
        return $this->page('toolkit', ['title' => 'Radar Galactique Companion — l\'extension, en avant-première', 'count' => $count,
            'done' => (string) $req->get('ok', ''), 'description' => 'L\'extension qui met Radar Galactique dans ton jeu OGame : tableau d\'espionnage, galaxie, envoi de flotte, empire, InfoCompte et suivi du compte. Inscris-toi pour être prévenu de sa sortie.']);
    }

    public function signup(Request $req): Response
    {
        if ($r = $this->checkCsrf($req)) {
            return $r;
        }
        if ($r = $this->limit($req, 'toolkit', 6, 3600)) {
            return $r;
        }
        if ($req->str('site') !== '') {                      // champ piège : invisible pour un humain
            return Response::redirect('/toolkit?ok=1#inscription');
        }
        $email = mb_strtolower(trim($req->str('email', '', 200)));
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            Session::flash('error', 'Adresse e-mail invalide.');
            return Response::redirect('/toolkit#inscription');
        }
        if ($req->str('accord') !== '1') {
            Session::flash('error', 'Coche la case pour accepter de recevoir l\'annonce de sortie.');
            return Response::redirect('/toolkit#inscription');
        }
        $browser = array_key_exists($req->str('navigateur'), self::BROWSERS) ? $req->str('navigateur') : null;
        $uni = trim($req->str('univers', '', 60)) ?: null;
        $row = Db::one('SELECT id, token, confirmed_at, unsubscribed_at FROM waitlist WHERE lower(email) = ?', [$email]);
        if ($row && $row['confirmed_at'] && !$row['unsubscribed_at']) {
            // Déjà inscrit : même réponse que pour une nouvelle adresse (on ne révèle pas qui est inscrit)
            return Response::redirect('/toolkit?ok=1#inscription');
        }
        $token = bin2hex(random_bytes(16));
        if ($row) {
            Db::run('UPDATE waitlist SET token = ?, browser = ?, universe = ?, unsubscribed_at = NULL, confirmed_at = NULL, created_at = now() WHERE id = ?', [$token, $browser, $uni, (int) $row['id']]);
        } else {
            Db::run('INSERT INTO waitlist (email, browser, universe, token) VALUES (?, ?, ?, ?)', [$email, $browser, $uni, $token]);
        }
        $url = Config::appUrl();
        try {
            Mailer::send($email, 'Confirme ton inscription — Radar Galactique Companion',
                "Bonjour,\n\nTu as demandé à être prévenu de la sortie de l'extension Radar Galactique Companion.\n"
                . "Pour confirmer, ouvre ce lien :\n$url/toolkit/confirmer/$token\n\n"
                . "Sans confirmation, ton adresse est effacée sous 7 jours. Si ce n'est pas toi, ignore ce message.\n\n"
                . "Se désinscrire à tout moment : $url/toolkit/desinscription/$token\n\n— Radar Galactique\n");
        } catch (\Throwable $e) {
            Log::warning('toolkit : e-mail de confirmation non envoyé', ['error' => $e->getMessage()]);
        }
        return Response::redirect('/toolkit?ok=1#inscription');
    }

    public function confirm(Request $req): Response
    {
        $t = (string) ($req->params['token'] ?? '');
        $ok = preg_match('/^[a-f0-9]{32}$/', $t) && Db::run("UPDATE waitlist SET confirmed_at = coalesce(confirmed_at, now()), unsubscribed_at = NULL WHERE token = ? AND created_at > now() - interval '7 days'", [$t])->rowCount() > 0;
        Session::flash($ok ? 'ok' : 'error', $ok ? 'C\'est confirmé : tu seras prévenu dès la sortie de l\'extension.' : 'Lien expiré ou inconnu : inscris-toi de nouveau.');
        return Response::redirect('/toolkit' . ($ok ? '?ok=2' : '') . '#inscription');
    }

    public function unsubscribe(Request $req): Response
    {
        $t = (string) ($req->params['token'] ?? '');
        if (preg_match('/^[a-f0-9]{32}$/', $t)) {
            Db::run('DELETE FROM waitlist WHERE token = ?', [$t]);
        }
        Session::flash('ok', 'Désinscription faite : ton adresse est effacée.');
        return Response::redirect('/toolkit');
    }

    /** Export CSV des inscrits confirmés (administrateurs). */
    public function export(Request $req): Response
    {
        $u = Session::user();
        if (!$u || !$u['is_admin']) {
            throw new NotFound();
        }
        $out = "email;navigateur;univers;inscrit_le\n";
        foreach (Db::all('SELECT email, browser, universe, confirmed_at FROM waitlist WHERE confirmed_at IS NOT NULL AND unsubscribed_at IS NULL ORDER BY confirmed_at') as $r) {
            $cell = fn ($v) => '"' . str_replace('"', '""', preg_replace('/^[=+\-@]/', "'$0", (string) $v)) . '"';
            $out .= implode(';', [$cell($r['email']), $cell($r['browser']), $cell($r['universe']), $cell(substr((string) $r['confirmed_at'], 0, 16))]) . "\n";
        }
        return new Response($out, 200, ['Content-Type' => 'text/csv; charset=utf-8', 'Content-Disposition' => 'attachment; filename="avant-premiere-extension.csv"']);
    }
}
