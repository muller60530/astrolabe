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
 * Suivi des bugs de la bêta (/beta) : les bêta-testeurs acceptés signalent un bug, une suggestion ou une question
 * depuis leur compte (capture d'écran possible), suivent l'état de chaque signalement et échangent avec l'équipe.
 * Les administrateurs voient tout, changent l'état, répondent ; chaque réponse ou changement d'état prévient par e-mail.
 */
final class BetaController extends Base
{
    public const KINDS = ['bug' => 'Bug', 'suggestion' => 'Suggestion', 'question' => 'Question'];
    public const AREAS = ['espionnage' => 'Espionnage et cibles', 'galaxie' => 'Galaxie', 'flotte' => 'Envoi de flotte', 'empire' => 'Empire et InfoCompte',
        'messages' => 'Messages et journal', 'suivi' => 'Suivi du compte (site)', 'reglages' => 'Réglages et installation', 'site' => 'Site Radar Galactique', 'autre' => 'Autre'];
    public const SEVERITY = ['bloquant' => 'Bloquant', 'genant' => 'Gênant', 'mineur' => 'Mineur'];
    public const STATUS = ['nouveau' => ['Nouveau', 'warn'], 'confirme' => ['Confirmé', 'warn'], 'en_cours' => ['En cours', 'cyan'],
        'corrige' => ['Corrigé', 'good'], 'ferme' => ['Fermé', 'muted'], 'rejete' => ['Non retenu', 'muted'], 'doublon' => ['Doublon', 'muted']];
    private const MIMES = ['image/png' => 'png', 'image/jpeg' => 'jpg', 'image/webp' => 'webp'];

    /** Bêta-testeur : marqué sur le compte, ou candidature acceptée avec la même adresse, ou administrateur. */
    public static function allowed(?array $u): bool
    {
        if (!$u) {
            return false;
        }
        if (!empty($u['is_admin']) || !empty($u['beta_tester'])) {
            return true;
        }
        if (!empty($u['email']) && Db::value("SELECT 1 FROM waitlist WHERE beta = 'approved' AND lower(email) = lower(?)", [(string) $u['email']])) {
            Db::run('UPDATE app_user SET beta_tester = TRUE WHERE id = ?', [(int) $u['id']]);
            return true;
        }
        return false;
    }

    private function gate(Request $req): array|Response
    {
        $u = $this->requireUser();
        if (!$u) {
            return $this->loginRedirect($req);
        }
        if (!self::allowed($u)) {
            return $this->page('beta/closed', ['title' => 'Bêta-test']);
        }
        return $u;
    }

    public function index(Request $req): Response
    {
        $u = $this->gate($req);
        if ($u instanceof Response) {
            return $u;
        }
        $admin = !empty($u['is_admin']);
        $where = ['TRUE'];
        $args = [];
        if (!$admin || $req->get('miens') === '1') {
            $where[] = 'r.user_id = ?';
            $args[] = (int) $u['id'];
        }
        $st = (string) $req->get('etat', '');
        if ($st === 'ouverts') {
            $where[] = "r.status IN ('nouveau', 'confirme', 'en_cours')";
        } elseif (isset(self::STATUS[$st])) {
            $where[] = 'r.status = ?';
            $args[] = $st;
        }
        foreach (['type' => ['kind', self::KINDS], 'zone' => ['area', self::AREAS]] as $p => [$col, $list]) {
            $v = (string) $req->get($p, '');
            if (isset($list[$v])) {
                $where[] = "r.$col = ?";
                $args[] = $v;
            }
        }
        $rows = Db::all(
            "SELECT r.id, r.kind, r.area, r.severity, r.status, r.title, r.version, r.created_at, r.updated_at, r.fixed_in, r.user_id,
                    coalesce(nullif(a.display_name, ''), split_part(a.email, '@', 1), 'Testeur') AS author,
                    (SELECT count(*) FROM bug_comment c WHERE c.report_id = r.id) AS comments
             FROM bug_report r LEFT JOIN app_user a ON a.id = r.user_id
             WHERE " . implode(' AND ', $where) . "
             ORDER BY (r.status IN ('nouveau', 'confirme', 'en_cours')) DESC, r.updated_at DESC LIMIT 300",
            $args
        );
        $counts = [];
        foreach (Db::all('SELECT status, count(*) AS n FROM bug_report' . ($admin ? '' : ' WHERE user_id = ?') . ' GROUP BY status', $admin ? [] : [(int) $u['id']]) as $c) {
            $counts[$c['status']] = (int) $c['n'];
        }
        return $this->page('beta/index', ['title' => 'Bêta-test : signalements', 'rows' => $rows, 'counts' => $counts, 'admin' => $admin, 'u' => $u, 'req' => $req]);
    }

    public function create(Request $req): Response
    {
        $u = $this->gate($req);
        if ($u instanceof Response) {
            return $u;
        }
        // Préremplissage depuis l'extension : version, navigateur, page du jeu
        $pre = ['version' => $req->str('v', '', 20), 'browser' => $req->str('nav', '', 80), 'page_url' => $req->str('page', '', 200),
            'area' => isset(self::AREAS[$req->str('zone')]) ? $req->str('zone') : 'autre'];
        return $this->page('beta/new', ['title' => 'Nouveau signalement', 'pre' => $pre]);
    }

    public function store(Request $req): Response
    {
        $u = $this->gate($req);
        if ($u instanceof Response) {
            return $u;
        }
        if ($r = $this->checkCsrf($req)) {
            return $r;
        }
        if ($r = $this->limit($req, 'bug', 20, 3600)) {
            return $r;
        }
        $title = trim($req->str('titre', '', 140));
        $body = trim($req->str('description', '', 8000));
        if (mb_strlen($title) < 4 || mb_strlen($body) < 10) {
            Session::flash('error', 'Donne un titre et décris ce qui se passe (quelques phrases).');
            return Response::redirect('/beta/nouveau');
        }
        $pick = fn (string $k, array $list, string $def) => isset($list[$req->str($k)]) ? $req->str($k) : $def;
        $id = (int) Db::value(
            'INSERT INTO bug_report (user_id, kind, area, severity, title, body, steps, version, browser, page_url) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id',
            [(int) $u['id'], $pick('type', self::KINDS, 'bug'), $pick('zone', self::AREAS, 'autre'), $pick('gravite', self::SEVERITY, 'genant'), $title, $body,
                trim($req->str('etapes', '', 4000)) ?: null, trim($req->str('version', '', 20)) ?: null, trim($req->str('navigateur', '', 80)) ?: null,
                trim($req->str('page', '', 300)) ?: null]
        );
        $err = $this->saveFile($id, null);
        $this->notifyAdmins($u, $id, 'Nouveau signalement : ' . $title, $body);
        Session::flash($err ? 'error' : 'ok', $err ?: 'Merci ! Ton signalement est enregistré. Tu seras prévenu par e-mail de son avancement.');
        return Response::redirect('/beta/' . $id);
    }

    public function show(Request $req): Response
    {
        $u = $this->gate($req);
        if ($u instanceof Response) {
            return $u;
        }
        $r = $this->report($u, (int) ($req->params['id'] ?? 0));
        $comments = Db::all(
            "SELECT c.id, c.body, c.is_admin, c.created_at, coalesce(nullif(a.display_name, ''), split_part(a.email, '@', 1), 'Testeur') AS author
             FROM bug_comment c LEFT JOIN app_user a ON a.id = c.user_id WHERE c.report_id = ? ORDER BY c.created_at",
            [(int) $r['id']]
        );
        $files = Db::all('SELECT id, comment_id, mime, size FROM bug_file WHERE report_id = ? ORDER BY id', [(int) $r['id']]);
        return $this->page('beta/show', ['title' => '#' . $r['id'] . ' ' . $r['title'], 'r' => $r, 'comments' => $comments, 'files' => $files, 'admin' => !empty($u['is_admin'])]);
    }

    public function comment(Request $req): Response
    {
        $u = $this->gate($req);
        if ($u instanceof Response) {
            return $u;
        }
        if ($r = $this->checkCsrf($req)) {
            return $r;
        }
        if ($x = $this->limit($req, 'bugc', 60, 3600)) {
            return $x;
        }
        $rep = $this->report($u, (int) ($req->params['id'] ?? 0));
        $admin = !empty($u['is_admin']);
        $body = trim($req->str('message', '', 6000));
        $back = '/beta/' . $rep['id'] . '#echanges';
        // Administrateur : changement d'état (et version corrigée) possible avec ou sans message
        $newStatus = $admin && isset(self::STATUS[$req->str('statut')]) && $req->str('statut') !== $rep['status'] ? $req->str('statut') : null;
        if ($body === '' && !$newStatus && empty($_FILES['capture']['name'])) {
            return Response::redirect($back);
        }
        $cid = null;
        if ($body !== '') {
            $cid = (int) Db::value('INSERT INTO bug_comment (report_id, user_id, is_admin, body) VALUES (?, ?, ?, ?) RETURNING id', [(int) $rep['id'], (int) $u['id'], $admin ? 't' : 'f', $body]);
        }
        $err = $this->saveFile((int) $rep['id'], $cid);
        if ($newStatus) {
            Db::run('UPDATE bug_report SET status = ?, fixed_in = coalesce(?, fixed_in) WHERE id = ?', [$newStatus, trim($req->str('corrige_en', '', 20)) ?: null, (int) $rep['id']]);
        }
        Db::run('UPDATE bug_report SET updated_at = now() WHERE id = ?', [(int) $rep['id']]);
        if ($admin && (int) $rep['user_id'] !== (int) $u['id']) {
            $this->notifyReporter($rep, $newStatus, $body, trim($req->str('corrige_en', '', 20)));
        } elseif (!$admin) {
            $this->notifyAdmins($u, (int) $rep['id'], 'Nouveau message sur #' . $rep['id'] . ' ' . $rep['title'], $body);
        }
        if ($err) {
            Session::flash('error', $err);
        }
        return Response::redirect($back);
    }

    /** Capture d'écran : visible du seul auteur du signalement et des administrateurs. */
    public function file(Request $req): Response
    {
        $u = $this->requireUser();
        if (!$u || !self::allowed($u)) {
            throw new NotFound();
        }
        $f = Db::one('SELECT f.mime, f.data, r.user_id FROM bug_file f JOIN bug_report r ON r.id = f.report_id WHERE f.id = ?', [(int) ($req->params['id'] ?? 0)]);
        if (!$f || (empty($u['is_admin']) && (int) $f['user_id'] !== (int) $u['id'])) {
            throw new NotFound();
        }
        $data = is_resource($f['data']) ? stream_get_contents($f['data']) : (string) $f['data'];
        return new Response($data, 200, ['Content-Type' => $f['mime'], 'X-Content-Type-Options' => 'nosniff', 'Cache-Control' => 'private, max-age=3600',
            'Content-Security-Policy' => "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'"]);
    }

    // ------------------------------------------------------------------ outils

    private function report(array $u, int $id): array
    {
        $r = Db::one("SELECT r.*, coalesce(nullif(a.display_name, ''), split_part(a.email, '@', 1), 'Testeur') AS author, a.email AS author_email
                      FROM bug_report r LEFT JOIN app_user a ON a.id = r.user_id WHERE r.id = ?", [$id]);
        if (!$r || (empty($u['is_admin']) && (int) $r['user_id'] !== (int) $u['id'])) {
            throw new NotFound();
        }
        return $r;
    }

    /** Une image (PNG, JPEG ou WebP, 1 Mo au plus) jointe au signalement ou au message. Renvoie un message d'erreur ou null. */
    private function saveFile(int $reportId, ?int $commentId): ?string
    {
        $f = $_FILES['capture'] ?? null;
        if (!$f || ($f['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE) {
            return null;
        }
        if ($f['error'] !== UPLOAD_ERR_OK || $f['size'] > 1048576) {
            return 'Capture non jointe : 1 Mo au plus.';
        }
        $mime = (new \finfo(FILEINFO_MIME_TYPE))->file($f['tmp_name']);
        if (!isset(self::MIMES[$mime]) || !@getimagesize($f['tmp_name'])) {
            return 'Capture non jointe : image PNG, JPEG ou WebP seulement.';
        }
        if ((int) Db::value('SELECT count(*) FROM bug_file WHERE report_id = ?', [$reportId]) >= 10) {
            return 'Capture non jointe : 10 images au plus par signalement.';
        }
        $st = Db::pdo()->prepare('INSERT INTO bug_file (report_id, comment_id, mime, size, data) VALUES (?, ?, ?, ?, ?)');
        $st->bindValue(1, $reportId, \PDO::PARAM_INT);
        $st->bindValue(2, $commentId, $commentId === null ? \PDO::PARAM_NULL : \PDO::PARAM_INT);
        $st->bindValue(3, $mime);
        $st->bindValue(4, (int) $f['size'], \PDO::PARAM_INT);
        $st->bindValue(5, file_get_contents($f['tmp_name']), \PDO::PARAM_LOB);
        $st->execute();
        return null;
    }

    private function notifyAdmins(array $from, int $id, string $subject, string $body): void
    {
        $url = Config::appUrl() . '/beta/' . $id;
        $who = trim((string) ($from['display_name'] ?? '')) ?: (string) ($from['email'] ?? 'un testeur');
        foreach (Db::all("SELECT email FROM app_user WHERE is_admin AND email IS NOT NULL AND id <> ?", [(int) $from['id']]) as $a) {
            try {
                Mailer::send($a['email'], '[Bêta] ' . mb_substr($subject, 0, 120), "De : $who\n\n" . mb_substr($body, 0, 3000) . "\n\n$url\n");
            } catch (\Throwable $e) {
                Log::warning('bêta : e-mail administrateur non envoyé', ['error' => $e->getMessage()]);
            }
        }
    }

    private function notifyReporter(array $rep, ?string $status, string $body, string $fixedIn): void
    {
        if (empty($rep['author_email'])) {
            return;
        }
        $url = Config::appUrl() . '/beta/' . $rep['id'];
        $lines = [];
        if ($status) {
            $lines[] = 'Nouvel état : ' . self::STATUS[$status][0] . ($status === 'corrige' && $fixedIn !== '' ? " (version $fixedIn)" : '') . '.';
        }
        if ($body !== '') {
            $lines[] = "Réponse de l'équipe :\n" . mb_substr($body, 0, 3000);
        }
        try {
            Mailer::send($rep['author_email'], 'Bêta Radar Galactique : #' . $rep['id'] . ' ' . mb_substr($rep['title'], 0, 100),
                "Bonjour,\n\nDu nouveau sur ton signalement « {$rep['title']} ».\n\n" . implode("\n\n", $lines) . "\n\nVoir et répondre : $url\n\n— Radar Galactique\n");
        } catch (\Throwable $e) {
            Log::warning('bêta : e-mail au testeur non envoyé', ['error' => $e->getMessage()]);
        }
    }
}
