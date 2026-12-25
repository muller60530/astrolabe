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
            return Response::redirect('/toolkit' . ($req->str('beta') === '1' ? '#beta' : '#inscription'));
        }
        if ($req->str('accord') !== '1') {
            Session::flash('error', 'Coche la case d\'accord pour continuer.');
            return Response::redirect('/toolkit' . ($req->str('beta') === '1' ? '#beta' : '#inscription'));
        }
        $browser = array_key_exists($req->str('navigateur'), self::BROWSERS) ? $req->str('navigateur') : null;
        $uni = trim($req->str('univers', '', 60)) ?: null;
        // Candidature bêta-testeur : pseudo et univers obligatoires, soumise à validation
        $beta = $req->str('beta') === '1';
        $game = trim($req->str('pseudo', '', 40)) ?: null;
        $why = trim($req->str('motivation', '', 600)) ?: null;
        $anchor = $beta ? '#beta' : '#inscription';
        if ($beta && (!$game || !$uni)) {
            Session::flash('error', 'Pour la bêta, indique ton pseudo et ton univers.');
            return Response::redirect('/toolkit#beta');
        }
        $row = Db::one('SELECT id, token, confirmed_at, unsubscribed_at FROM waitlist WHERE lower(email) = ?', [$email]);
        $done = '/toolkit?ok=' . ($beta ? '3' : '1') . $anchor;
        if ($row && $row['confirmed_at'] && !$row['unsubscribed_at']) {
            // Déjà inscrit et confirmé : une candidature bêta s'ajoute sans nouvelle confirmation.
            // Même réponse dans tous les cas (on ne révèle pas qui est inscrit).
            if ($beta) {
                Db::run("UPDATE waitlist SET beta = CASE WHEN beta IN ('approved', 'rejected') THEN beta ELSE 'pending' END, game_name = ?, universe = ?, motivation = ?, browser = coalesce(?, browser) WHERE id = ?",
                    [$game, $uni, $why, $browser, (int) $row['id']]);
            }
            return Response::redirect($done);
        }
        $token = bin2hex(random_bytes(16));
        if ($row) {
            Db::run('UPDATE waitlist SET token = ?, browser = ?, universe = ?, unsubscribed_at = NULL, confirmed_at = NULL, created_at = now(), beta = ?, game_name = ?, motivation = ? WHERE id = ?',
                [$token, $browser, $uni, $beta ? 'pending' : null, $game, $why, (int) $row['id']]);
        } else {
            Db::run('INSERT INTO waitlist (email, browser, universe, token, beta, game_name, motivation) VALUES (?, ?, ?, ?, ?, ?, ?)', [$email, $browser, $uni, $token, $beta ? 'pending' : null, $game, $why]);
        }
        $url = Config::appUrl();
        try {
            Mailer::send($email, $beta ? 'Confirme ta candidature bêta — Radar Galactique Companion' : 'Confirme ton inscription — Radar Galactique Companion',
                "Bonjour,\n\n" . ($beta ? "Tu as proposé d'être bêta-testeur de l'extension Radar Galactique Companion. Après confirmation, ta candidature sera étudiée et tu recevras la réponse par e-mail.\n" : "Tu as demandé à être prévenu de la sortie de l'extension Radar Galactique Companion.\n")
                . "Pour confirmer, ouvre ce lien :\n$url/toolkit/confirmer/$token\n\n"
                . "Sans confirmation, ton adresse est effacée sous 7 jours. Si ce n'est pas toi, ignore ce message.\n\n"
                . "Se désinscrire à tout moment : $url/toolkit/desinscription/$token\n\n— Radar Galactique\n");
        } catch (\Throwable $e) {
            Log::warning('toolkit : e-mail de confirmation non envoyé', ['error' => $e->getMessage()]);
        }
        return Response::redirect($done);
    }

    public function confirm(Request $req): Response
    {
        $t = (string) ($req->params['token'] ?? '');
        $ok = preg_match('/^[a-f0-9]{32}$/', $t) && Db::run("UPDATE waitlist SET confirmed_at = coalesce(confirmed_at, now()), unsubscribed_at = NULL WHERE token = ? AND created_at > now() - interval '7 days'", [$t])->rowCount() > 0;
        $isBeta = $ok && Db::value("SELECT 1 FROM waitlist WHERE token = ? AND beta = 'pending'", [$t]);
        Session::flash($ok ? 'ok' : 'error', !$ok ? 'Lien expiré ou inconnu : inscris-toi de nouveau.'
            : ($isBeta ? 'C\'est confirmé : ta candidature bêta est en cours d\'examen. Réponse par e-mail.' : 'C\'est confirmé : tu seras prévenu dès la sortie de l\'extension.'));
        return Response::redirect('/toolkit' . ($ok ? '?ok=' . ($isBeta ? '4' : '2') : '') . ($isBeta ? '#beta' : '#inscription'));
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

    /** Décision sur une candidature bêta (administrateurs) : acceptée ou refusée, avec un e-mail au candidat. */
    public function betaDecide(Request $req): Response
    {
        $u = Session::user();
        if (!$u || !$u['is_admin']) {
            throw new NotFound();
        }
        if ($r = $this->checkCsrf($req)) {
            return $r;
        }
        $row = Db::one("SELECT id, email, token, game_name FROM waitlist WHERE id = ? AND confirmed_at IS NOT NULL AND beta IS NOT NULL", [(int) $req->str('id')]);
        $act = $req->str('decision');
        if (!$row || !in_array($act, ['approved', 'rejected', 'pending'], true)) {
            Session::flash('error', 'Candidature introuvable.');
            return Response::redirect('/admin#beta');
        }
        Db::run('UPDATE waitlist SET beta = ?, beta_at = ' . ($act === 'pending' ? 'NULL' : 'now()') . ' WHERE id = ?', [$act, (int) $row['id']]);
        // Compte du site avec la même adresse : accès au suivi des bugs (/beta) selon la décision
        Db::run('UPDATE app_user SET beta_tester = ? WHERE email IS NOT NULL AND lower(email) = lower(?)', [$act === 'approved' ? 't' : 'f', $row['email']]);
        $note = trim($req->str('message', '', 1500));
        $url = Config::appUrl();
        $ver = (string) (ExtensionController::latest()['version'] ?? '');
        if ($act !== 'pending' && $req->str('mail', '1') === '1') {
            $text = $act === 'approved'
                ? "Bonjour" . ($row['game_name'] ? ' ' . $row['game_name'] : '') . ",\n\nBonne nouvelle : ta candidature de bêta-testeur pour l'extension Radar Galactique Companion est acceptée.\n"
                  . ($note !== '' ? "\n$note\n" : '')
                  . "\nTélécharger l'extension (version " . $ver . ", Chrome et Firefox) avec ton lien personnel, valable 30 jours :\n" . ExtensionController::personalLink((int) $row['id']) . "\n"
                  . "Ce lien t'est réservé : ne le partage pas. Ensuite, les nouvelles versions sont dans ton espace en ligne : connecte-toi sur $url/connexion avec cette adresse e-mail (lien de connexion, sans mot de passe), puis « Mon compte › Extension ».\n"
                  . "Installation et utilisation, captures à l'appui : $url/extension/guide\n"
                  . "\nPour signaler un bug ou proposer une idée : $url/beta (même connexion).\n"
                  . "\nMerci de nous signaler tout ce qui ne va pas : c'est le but de la bêta.\n"
                : "Bonjour" . ($row['game_name'] ? ' ' . $row['game_name'] : '') . ",\n\nMerci pour ta candidature de bêta-testeur. Les places de cette phase de test sont complètes ; tu restes inscrit et tu seras prévenu dès la sortie publique de l'extension.\n"
                  . ($note !== '' ? "\n$note\n" : '');
            try {
                Mailer::send($row['email'], $act === 'approved' ? 'Bêta Radar Galactique Companion : candidature acceptée' : 'Bêta Radar Galactique Companion : ta candidature',
                    $text . "\n— Radar Galactique\n\nSe désinscrire : $url/toolkit/desinscription/{$row['token']}\n");
                Session::flash('ok', ($act === 'approved' ? 'Candidature acceptée' : 'Candidature refusée') . ', e-mail envoyé.');
            } catch (\Throwable $e) {
                Session::flash('error', 'Décision enregistrée, mais l\'e-mail n\'est pas parti : ' . $e->getMessage());
            }
        } else {
            Session::flash('ok', 'Décision enregistrée.');
        }
        return Response::redirect('/admin#beta');
    }

    /** Export CSV des inscrits confirmés (administrateurs). */
    public function export(Request $req): Response
    {
        $u = Session::user();
        if (!$u || !$u['is_admin']) {
            throw new NotFound();
        }
        $out = "email;navigateur;univers;inscrit_le;beta;pseudo\n";
        foreach (Db::all('SELECT email, browser, universe, confirmed_at, beta, game_name FROM waitlist WHERE confirmed_at IS NOT NULL AND unsubscribed_at IS NULL ORDER BY confirmed_at') as $r) {
            $cell = fn ($v) => '"' . str_replace('"', '""', preg_replace('/^[=+\-@]/', "'$0", (string) $v)) . '"';
            $out .= implode(';', [$cell($r['email']), $cell($r['browser']), $cell($r['universe']), $cell(substr((string) $r['confirmed_at'], 0, 16)), $cell($r['beta']), $cell($r['game_name'])]) . "\n";
        }
        return new Response($out, 200, ['Content-Type' => 'text/csv; charset=utf-8', 'Content-Disposition' => 'attachment; filename="avant-premiere-extension.csv"']);
    }
}
