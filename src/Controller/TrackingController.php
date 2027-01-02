<?php
declare(strict_types=1);

namespace Radar\Controller;

use Radar\Core\Db;
use Radar\Core\Request;
use Radar\Core\Response;
use Radar\Core\Session;

/**
 * Suivi du compte : synthèse du journal envoyé par l'extension (combats, recyclages, expéditions).
 * Indicateurs comparés à la période précédente, répartitions (anneaux), histogramme par jour,
 * évolution des points, records, adversaires et journal détaillé (détail d'un rapport en JSON pour la fenêtre modale).
 */
final class TrackingController extends Base
{
    /** Valeur en métal : 1 cristal = 1,5 métal, 1 deutérium = 3 métal (taux 3:2:1). */
    public const RATE = ['metal' => 1.0, 'crystal' => 1.5, 'deuterium' => 3.0];
    public const PERIODS = ['j' => 'Aujourd\'hui', '1' => '24 h', '7' => '7 jours', '30' => '30 jours', '90' => '90 jours', '0' => 'Tout'];
    public const KINDS = ['combat' => 'Combats', 'debris' => 'Recyclages', 'expedition' => 'Expéditions', 'anomaly' => 'Récompenses Orion', 'discovery' => 'Découvertes', 'wreck' => 'Épaves récupérées'];
    /** Libellés des résultats (combat et expédition). */
    public const RESULTS = ['reward' => 'Récompense', 'win' => 'Victoire', 'loss' => 'Défaite', 'draw' => 'Match nul', 'resources' => 'Ressources', 'ships' => 'Vaisseaux',
        'darkmatter' => 'Antimatière', 'combat' => 'Pirates / aliens', 'delay' => 'Retard', 'lost' => 'Flotte perdue', 'nothing' => 'Rien trouvé', 'harvest' => 'Récolte',
        'trader' => 'Marchand', 'item' => 'Objet', 'early' => 'Retour anticipé'];
    /** Tris du journal : clé d'URL => expression SQL. */
    /** InfoCompte : catégorie => [libellé, couleur, groupe de points officiel]. */
    public const IC = [
        'mines' => ['Mines', '#ff9600', 'Économie'], 'energy' => ['Énergie', '#e8d14a', 'Économie'], 'buildings' => ['Bâtiments', '#6f9fc8', 'Économie'],
        'moons' => ['Lunes', '#9aa4bd', 'Économie'], 'lfBuildings' => ['Bâtiments FDV', '#2dd4bf', 'Économie'], 'orion' => ['Orion', '#c9a227', 'Économie'],
        'research' => ['Recherche', '#a78bfa', 'Recherche'], 'lfResearch' => ['Recherches FDV', '#5eead4', 'Recherche'],
        'fleet' => ['Flotte', '#e2453c', 'Militaire'], 'defense' => ['Défense', '#99cc00', 'Militaire'],
    ];
    public const SORTS = ['date' => 'happened_at', 'gain' => 'msu', 'pertes' => 'lost'];
    public const PER_PAGE = 25;
    /** Unités : id => [nom, abréviation, métal, cristal, deutérium] (coûts de RadarCalc.UNITS). */
    public const UNITS = [
        202 => ['Petit transporteur', 'PT', 2000, 2000, 0], 203 => ['Grand transporteur', 'GT', 6000, 6000, 0],
        204 => ['Chasseur léger', 'CLé', 3000, 1000, 0], 205 => ['Chasseur lourd', 'CLo', 6000, 4000, 0],
        206 => ['Croiseur', 'Cro', 20000, 7000, 2000], 207 => ['Vaisseau de bataille', 'VB', 45000, 15000, 0],
        208 => ['Vaisseau de colonisation', 'VC', 10000, 20000, 10000], 209 => ['Recycleur', 'Rec', 10000, 6000, 2000],
        210 => ['Sonde d\'espionnage', 'Sonde', 0, 1000, 0], 211 => ['Bombardier', 'Bomb', 50000, 25000, 15000],
        212 => ['Satellite solaire', 'Sat', 0, 2000, 500], 213 => ['Destructeur', 'Dest', 60000, 50000, 15000],
        214 => ['Étoile de la mort', 'EDLM', 5000000, 4000000, 1000000], 215 => ['Traqueur', 'Traq', 30000, 40000, 15000],
        217 => ['Foreuse', 'For', 2000, 2000, 1000], 218 => ['Faucheur', 'Fau', 85000, 55000, 20000], 219 => ['Éclaireur', 'Écl', 8000, 15000, 8000],
        401 => ['Lanceur de missiles', 'LM', 2000, 0, 0], 402 => ['Artillerie laser légère', 'ALé', 1500, 500, 0],
        403 => ['Artillerie laser lourde', 'ALo', 6000, 2000, 0], 404 => ['Canon de Gauss', 'Gauss', 20000, 15000, 2000],
        405 => ['Artillerie à ions', 'Ions', 5000, 3000, 0], 406 => ['Lanceur de plasma', 'Plasma', 50000, 50000, 30000],
        407 => ['Petit bouclier', 'PB', 10000, 10000, 0], 408 => ['Grand bouclier', 'GB', 50000, 50000, 0],
        502 => ['Missile d\'interception', 'MI', 8000, 0, 2000], 503 => ['Missile interplanétaire', 'MIP', 12500, 2500, 10000],
    ];

    /** Valeur d'une ligne en unités standard, en SQL (gains signés : le butin volé est négatif). */
    // Gains en unités standard ; les vaisseaux reçus (expéditions, récompenses d'anomalie) comptent pour leur coût
    private const MSU = "(coalesce((data->>'metal')::numeric,0) + 1.5 * coalesce((data->>'crystal')::numeric,0) + 3 * coalesce((data->>'deuterium')::numeric,0) + coalesce((data->>'shipsValue')::numeric,0))";
    private const LOST = "coalesce((data->>'lost')::numeric,0)";
    /**
     * Rapport partagé par un autre joueur (alliance, amis) : jamais compté dans la rentabilité.
     * - combat : mon joueur de cet univers (account_link) absent des flottes du rapport ;
     * - tout type : message marqué partagé (titre, expéditeur ou attribut du jeu), lu par l'extension.
     */
    // Colonnes sans préfixe (raw, kind, game_player_id) : le filtre marche aussi dans les requêtes avec l'alias « e »
    public const SHARED = "(
        coalesce(raw->>'_shared', '') = 'true'
        OR coalesce(raw->>'_title', '') ~* '(partag[ée]|shared|geteilt|compartid|condivis|gedeeld|udost)'
        OR EXISTS (SELECT 1 FROM jsonb_object_keys(CASE WHEN jsonb_typeof(raw) = 'object' THEN raw ELSE '{}'::jsonb END) sk WHERE sk ~* 'shar')
        OR (kind = 'combat' AND game_player_id IS NOT NULL AND jsonb_typeof(raw->'fleets') = 'array'
            AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(raw->'fleets') sf WHERE sf->'player'->>'id' = game_player_id::text)))";
    /**
     * Combat d'une mission d'anomalie (Orion) : adversaire non joueur (pas d'identifiant de joueur dans les données du combat),
     * nom de l'adversaire ou titre du message qui parle d'anomalie / d'extraterrestres, ou position d'une récompense Orion du même joueur.
     * Les expéditions (position 16) en sont exclues.
     */
    private const ORION_COMBAT = "kind = 'combat' AND coalesce(data->>'expedition', 'false') <> 'true' AND (
        coalesce(data->>'note', '') ~* '(orion|anomal|extraterrestre|alien|amiral|flagship)'
        OR coalesce(raw->>'_title', '') ~* '(anomal|orion)'
        -- Combat d'anomalie : le titre porte le nom de la mission avant les coordonnées
        -- (« Rapport de combat Ressource : métal [5:53:5] »), un combat normal non (« Rapport de combat [5:53:5] »)
        OR coalesce(raw->>'_title', '') ~* 'combat(\s+report)?\s+(?!report\M)[^\[\s0-9(]'
        OR (jsonb_typeof(raw->'fleets') = 'array' AND EXISTS (SELECT 1 FROM jsonb_array_elements(raw->'fleets') f
            WHERE f->>'side' IS DISTINCT FROM data->>'side' AND coalesce(f->'player'->>'id', '0') IN ('0', '', '-1')))
        OR (coalesce(data->>'coords', '') <> '' AND EXISTS (SELECT 1 FROM journal_entry a WHERE a.user_id = journal_entry.user_id AND a.kind = 'anomaly' AND a.data->>'coords' = journal_entry.data->>'coords')))";

    /**
     * Nom de la mission d'une récompense Orion (alias e) : celui lu dans le message, sinon celui du titre du combat
     * d'anomalie livré au même endroit le plus près dans le temps (« Rapport de combat Rencontre d'extraterrestres [5:54:2] »).
     */
    private const ORION_MISSION = "coalesce(nullif(e.data->>'note', ''), (SELECT nullif(trim(substring(c.raw->>'_title' from '(?i)combat\\s+(?:report\\s+)?([^\\[\\s0-9(][^\\[]*?)\\s*(?:\\[|De\\s*:|$)')), '')
        FROM journal_entry c WHERE c.user_id = e.user_id AND c.kind = 'combat' AND c.data->>'coords' = e.data->>'coords' AND c.raw IS NOT NULL
          AND c.happened_at BETWEEN e.happened_at - interval '2 days' AND e.happened_at + interval '15 minutes'
        ORDER BY abs(extract(epoch FROM c.happened_at - e.happened_at)) LIMIT 1), '—')";

    public function show(Request $req): Response
    {
        $user = $this->requireUser() ?? throw new Unauthenticated();
        return $this->render($user, $req, null);
    }

    /** Suivi partagé : /partage/{token}, lecture seule, sans journal détaillé. */
    public function shared(Request $req): Response
    {
        $tok = (string) ($req->params['token'] ?? '');
        $link = preg_match('/^[a-f0-9]{32}$/', $tok)
            ? Db::one("SELECT * FROM share_link WHERE token = ? AND kind = 'suivi' AND (expires_at IS NULL OR expires_at > now())", [$tok]) : null;
        if (!$link) {
            throw new NotFound();
        }
        $owner = Db::one('SELECT id, display_name FROM app_user WHERE id = ?', [(int) $link['user_id']]);
        if (!$owner) {
            throw new NotFound();
        }
        Db::run('UPDATE share_link SET views = views + 1, last_view = now() WHERE id = ?', [(int) $link['id']]);
        return $this->render($owner, $req, $link);
    }

    /** Créer, retirer ou publier sur Discord un lien de partage (formulaires de /compte/suivi). */
    /** Lien vers l'image « Bilan Orion du jour » : créer (ou mettre à jour), retirer. */
    public function orionLink(Request $req): Response
    {
        $user = $this->requireUser() ?? throw new Unauthenticated();
        if ($r = $this->checkCsrf($req)) {
            return $r;
        }
        $uid = (int) $user['id'];
        $uni = (int) $req->str('univers');
        $back = '/compte/suivi?univers=' . $uni . '#orion-liens';
        if ($req->str('action') === 'delete') {
            \Radar\Service\OrionShare::remove($uid, $req->str('token', '', 16));
            Session::flash('ok', 'Lien retiré : il ne fonctionne plus.');
            return Response::redirect($back);
        }
        if ($req->str('action') === 'auto') {
            if (!Db::value('SELECT 1 FROM journal_entry WHERE user_id = ? AND universe_id = ? LIMIT 1', [$uid, $uni])) {
                Session::flash('error', 'Rien à partager pour cet univers.');
                return Response::redirect($back);
            }
            $tok = \Radar\Service\OrionShare::auto($uid, $uni);
            Session::flash('ok', 'Lien automatique prêt : il montre toujours le bilan du jour en cours. ' . \Radar\Core\Config::appUrl() . '/orion/' . $tok);
            return Response::redirect($back);
        }
        $date = $req->str('jour', '', 10);
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date) || !Db::value('SELECT 1 FROM journal_entry WHERE user_id = ? AND universe_id = ? LIMIT 1', [$uid, $uni])) {
            Session::flash('error', 'Choisis un jour avec une activité Orion.');
            return Response::redirect($back);
        }
        try {
            $tok = \Radar\Service\OrionShare::save($uid, $uni, $date);
            Session::flash('ok', 'Lien du bilan Orion prêt : ' . \Radar\Core\Config::appUrl() . '/orion/' . $tok);
        } catch (\Throwable $e) {
            Session::flash('error', $e->getMessage());
        }
        return Response::redirect($back);
    }

    /** Page publique du bilan : l'image, et les balises qui la font apparaître en grand dans Discord. */
    public function orionPage(Request $req): Response
    {
        $link = \Radar\Service\OrionShare::find((string) ($req->params['token'] ?? '')) ?? throw new NotFound('Bilan introuvable');
        $ua = (string) ($req->header('User-Agent') ?? '');
        if ($ua !== '' && !preg_match('/bot|crawl|spider|preview|discord|slack|telegram|whatsapp|facebook/i', $ua)) {
            \Radar\Service\OrionShare::countView($link['token']);
        }
        $u = Db::one('SELECT id, name, community FROM universe WHERE id = ?', [(int) $link['universe_id']]);
        $d = $link['data'] ?? [];
        $url = \Radar\Core\Config::appUrl() . '/orion/' . $link['token'];
        $title = 'Bilan Orion du ' . ($d['date'] ?? '') . ($d['player'] ?? '' ? ' · ' . $d['player'] : '');
        $net = (float) ($d['gain'] ?? 0) - (float) ($d['lost'] ?? 0);
        $desc = 'Gain net ' . ($net >= 0 ? '+' : '−') . short(abs($net)) . ' MSU · ' . nf((int) ($d['rewards'] ?? 0)) . ' récompense(s) · ' . nf((int) ($d['battles'] ?? 0)) . ' combat(s)';
        return $this->page('orion_share', ['title' => $title, 'link' => $link, 'u' => $u, 'desc' => $desc, 'img' => $url . '/image.png?v=' . substr(md5((string) ($link['updated_at'] ?? '')), 0, 8), 'noindex' => true,
            'meta' => ['og:title' => $title, 'og:type' => 'article', 'og:url' => $url, 'og:description' => $desc, 'og:image' => $url . '/image.png?v=' . substr(md5((string) ($link['updated_at'] ?? '')), 0, 8),
                'og:image:width' => '1200', 'twitter:card' => 'summary_large_image']]);
    }

    /** Export JSON des combats d'anomalie du compte (données brutes du jeu), pour les analyser hors ligne. */
    public function orionCombatsExport(Request $req): Response
    {
        $user = $this->requireUser() ?? throw new Unauthenticated();
        $uid = (int) $user['id'];
        $uni = (int) $req->str('univers');
        $rows = Db::all('SELECT id, happened_at, universe_id, data, raw FROM journal_entry WHERE user_id = ?' . ($uni ? ' AND universe_id = ?' : '')
            . ' AND ' . self::ORION_COMBAT . ' ORDER BY happened_at DESC LIMIT 300', $uni ? [$uid, $uni] : [$uid]);
        $out = array_map(fn ($r) => ['id' => (int) $r['id'], 'at' => $r['happened_at'], 'universe_id' => (int) $r['universe_id'],
            'data' => json_decode((string) $r['data'], true), 'raw' => json_decode((string) ($r['raw'] ?? 'null'), true)], $rows);
        return new Response(json_encode(['exported_at' => gmdate('c'), 'count' => count($out), 'combats' => $out], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT), 200, [
            'Content-Type' => 'application/json; charset=utf-8',
            'Content-Disposition' => 'attachment; filename="combats-orion' . ($uni ? '-' . $uni : '') . '.json"',
            'Cache-Control' => 'private, no-store',
        ]);
    }

    /**
     * Sauvegarde complète du suivi (tous les rapports, tous les univers ou un seul), au format que la reprise
     * de sauvegarde relit : envoyée au fil de l'eau, par paquets de 500, pour ne pas charger tout l'historique en mémoire.
     */
    public function backupExport(Request $req): Response
    {
        $user = $this->requireUser() ?? throw new Unauthenticated();
        $uid = (int) $user['id'];
        $uni = (int) $req->str('univers');
        $stream = function () use ($uid, $uni): void {
            echo '{"type":"radar-galactique-backup","version":1,"exported_at":' . json_encode(gmdate('c')) . ',"entries":[';
            $last = PHP_INT_MAX;
            $first = true;
            do {
                $rows = Db::all('SELECT j.id, j.client_id, j.kind, extract(epoch FROM j.happened_at)::bigint AS at, u.host, j.game_player_id, j.data, j.raw
                    FROM journal_entry j LEFT JOIN universe u ON u.id = j.universe_id
                    WHERE j.user_id = ? AND j.id < ?' . ($uni ? ' AND j.universe_id = ?' : '') . ' ORDER BY j.id DESC LIMIT 500', $uni ? [$uid, $last, $uni] : [$uid, $last]);
                foreach ($rows as $r) {
                    $last = (int) $r['id'];
                    echo ($first ? '' : ',') . json_encode(['id' => $r['client_id'], 'kind' => $r['kind'], 'at' => (int) $r['at'], 'host' => $r['host'],
                        'pid' => $r['game_player_id'] !== null ? (int) $r['game_player_id'] : null,
                        'data' => json_decode((string) $r['data'], true), 'raw' => json_decode((string) ($r['raw'] ?? 'null'), true)], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
                    $first = false;
                }
                flush();
            } while (count($rows) === 500);
            echo ']}';
        };
        return new Response('', 200, [
            'Content-Type' => 'application/json; charset=utf-8',
            'Content-Disposition' => 'attachment; filename="radar-galactique-sauvegarde' . ($uni ? '-' . $uni : '') . '-' . gmdate('Y-m-d') . '.json"',
            'Cache-Control' => 'private, no-store',
        ], $stream);
    }

    public function orionImage(Request $req): Response
    {
        $link = \Radar\Service\OrionShare::find((string) ($req->params['token'] ?? '')) ?? throw new NotFound('Bilan introuvable');
        $auto = ($link['date'] ?? '') === \Radar\Service\OrionShare::AUTO;
        return new Response(\Radar\Service\OrionShare::png($link), 200, ['Content-Type' => 'image/png', 'Cache-Control' => 'public, max-age=' . ($auto && !isset($req->query['v']) ? 300 : 86400)]);
    }

    public function share(Request $req): Response
    {
        $user = $this->requireUser() ?? throw new Unauthenticated();
        if ($r = $this->checkCsrf($req)) {
            return $r;
        }
        $uid = (int) $user['id'];
        $act = $req->str('action');
        $back = '/compte/suivi?univers=' . (int) $req->str('univers') . '#partage';
        if ($act === 'create') {
            $uni = (int) $req->str('univers');
            if (!$uni || !Db::value('SELECT 1 FROM journal_entry WHERE user_id = ? AND universe_id = ? LIMIT 1', [$uid, $uni])) {
                Session::flash('error', 'Rien à partager pour cet univers.');
                return Response::redirect($back);
            }
            if ((int) Db::value('SELECT count(*) FROM share_link WHERE user_id = ?', [$uid]) >= 10) {
                Session::flash('error', 'Dix liens au maximum : retire un ancien lien.');
                return Response::redirect($back);
            }
            $days = (int) $req->str('duree');
            Db::run("INSERT INTO share_link (token, user_id, universe_id, label, expires_at) VALUES (?, ?, ?, ?, " . (in_array($days, [1, 7, 30], true) ? "now() + interval '$days days'" : 'NULL') . ')',
                [bin2hex(random_bytes(16)), $uid, $uni, $req->str('label', '', 60) ?: null]);
            Session::flash('ok', 'Lien de partage créé : copie-le ci-dessous.');
        } elseif ($act === 'delete') {
            Db::run('DELETE FROM share_link WHERE id = ? AND user_id = ?', [(int) $req->str('id'), $uid]);
            Session::flash('ok', 'Lien retiré : il ne fonctionne plus.');
        } elseif ($act === 'discord') {
            $link = Db::one('SELECT s.*, u.name AS uni_name FROM share_link s JOIN universe u ON u.id = s.universe_id WHERE s.id = ? AND s.user_id = ?', [(int) $req->str('id'), $uid]);
            $ch = Db::one("SELECT config FROM alert_channel WHERE user_id = ? AND type = 'discord' AND id = ?", [$uid, (int) $req->str('canal')]);
            if (!$link || !$ch) {
                Session::flash('error', 'Choisis un canal Discord (Mon compte › Alertes).');
                return Response::redirect($back);
            }
            $t = Db::one("SELECT count(*) AS n, coalesce(sum(greatest(" . self::MSU . ", 0)), 0) AS gain, coalesce(sum(" . self::LOST . "), 0) AS lost
                FROM journal_entry WHERE user_id = ? AND universe_id = ? AND happened_at > now() - interval '7 days'", [$uid, (int) $link['universe_id']]);
            $pts = Db::one('SELECT total, data FROM account_points WHERE user_id = ? AND universe_id = ? ORDER BY taken_at DESC LIMIT 1', [$uid, (int) $link['universe_id']]);
            $text = 'Sur 7 jours : ' . nf((float) $t['n']) . ' rapports, gains ' . \short((float) $t['gain']) . ', pertes ' . \short((float) $t['lost'])
                . ', bilan ' . ((float) $t['gain'] - (float) $t['lost'] >= 0 ? '+' : '−') . \short(abs((float) $t['gain'] - (float) $t['lost'])) . '.'
                . ($pts ? "\nPoints (InfoCompte) : " . \short((float) $pts['total']) : '') . "\nDétail : graphiques, activités, expéditions.";
            try {
                \Radar\Service\Notifier::discordSend(json_decode((string) $ch['config'], true) ?: [], [
                    'title' => 'Suivi du compte' . ($link['label'] ? ' — ' . $link['label'] : '') . ' · ' . $link['uni_name'],
                    'text' => $text, 'url' => \Radar\Core\Config::appUrl() . '/partage/' . $link['token'],
                ]);
                Session::flash('ok', 'Publié sur Discord.');
            } catch (\Throwable $e) {
                Session::flash('error', 'Discord a refusé l\'envoi : ' . $e->getMessage());
            }
        }
        return Response::redirect($back);
    }

    /**
     * Identifiants des lignes à ignorer pour un compte (et un univers) : rapports partagés par l'alliance et épaves lues
     * par erreur dans des rapports d'espionnage. Tableau PostgreSQL ('{1,2}'), mis en cache quelques minutes.
     */
    private static function excludedIds(int $uid, int $uni): string
    {
        $key = 'rg_trk_excl_' . $uid . '_' . $uni;
        $apcu = function_exists('apcu_fetch') && ini_get('apc.enabled');
        if ($apcu) {
            $v = apcu_fetch($key, $ok);
            if ($ok) {
                return (string) $v;
            }
        }
        $ids = Db::all("SELECT id FROM journal_entry WHERE user_id = ?" . ($uni ? ' AND universe_id = ?' : '')
            . " AND ((kind = 'wreck' AND NOT coalesce(raw->>'_text', '') ~* '([ée]pave s.est form[ée]e|wreck(age)? (has )?formed|wreckage (has been|was) created)') OR " . self::SHARED . ')',
            $uni ? [$uid, $uni] : [$uid]);
        $v = '{' . implode(',', array_map(fn ($r) => (int) $r['id'], $ids)) . '}';
        if ($apcu) {
            apcu_store($key, $v, 300);
        }
        return $v;
    }

    private function render(array $user, Request $req, ?array $share): Response
    {
        $uidUser = (int) $user['id'];
        // Par défaut : la journée en cours
        $days = (string) $req->get('jours', 'j');
        $days = isset(self::PERIODS[$days]) ? $days : 'j';
        $now = time();
        // « Aujourd'hui » : depuis minuit (heure de Paris) ; comparé à hier, de minuit à la même heure
        $today = $days === 'j';
        $midnight = (new \DateTimeImmutable('today', new \DateTimeZone('Europe/Paris')))->getTimestamp();
        $sinceTs = $days === '0' ? 0 : ($today ? $midnight : $now - (int) $days * 86400);
        $since = $days === '0' ? '1970-01-01T00:00:00Z' : gmdate('c', $sinceTs);

        // Univers où le joueur a du journal ; le plus récent par défaut
        $universes = Db::all(
            "SELECT j.universe_id AS id, u.name, u.host, max(j.happened_at) AS last, count(*) AS n FROM journal_entry j
             LEFT JOIN universe u ON u.id = j.universe_id WHERE j.user_id = ? GROUP BY j.universe_id, u.name, u.host ORDER BY last DESC",
            [$uidUser]
        );
        if ($share) {
            $universes = array_values(array_filter($universes, fn ($x) => (int) $x['id'] === (int) $share['universe_id']));
        }
        $uni = $share ? (int) $share['universe_id'] : ($req->get('univers') !== null && $req->get('univers') !== '' ? (int) $req->get('univers') : (int) ($universes[0]['id'] ?? 0));
        // Épaves lues par erreur dans des rapports d'espionnage (anciennes versions de l'extension) : ignorées sans être effacées
        // Lignes écartées (rapports partagés, fausses épaves) : calculées une seule fois, au lieu de relire le rapport
        // brut (raw, volumineux) dans chacune des nombreuses requêtes de la page
        $bargs = $uni ? [$uidUser, $uni] : [$uidUser];
        $excl = self::excludedIds($uidUser, $uni);
        $base = 'user_id = ?' . ($uni ? ' AND universe_id = ?' : '') . ($excl !== '{}' ? ' AND NOT (id = ANY(?::bigint[]))' : '');
        if ($excl !== '{}') {
            $bargs[] = $excl;
        }
        $where = $base . ' AND happened_at >= ?';
        $args = [...$bargs, $since];

        // --- Totaux par activité (et période précédente, pour les variations) ---
        $agg = "count(*) AS n,
                coalesce(sum(greatest(" . self::MSU . ", 0)), 0) AS gain, coalesce(sum(greatest(-" . self::MSU . ", 0)), 0) AS stolen,
                coalesce(sum(" . self::LOST . "), 0) AS lost,
                coalesce(sum(greatest((data->>'metal')::numeric, 0)), 0) AS metal, coalesce(sum(greatest((data->>'crystal')::numeric, 0)), 0) AS crystal,
                coalesce(sum(greatest((data->>'deuterium')::numeric, 0)), 0) AS deuterium,
                coalesce(sum((data->>'darkmatter')::bigint), 0) AS darkmatter, coalesce(sum((data->>'enemyLost')::numeric), 0) AS enemy_lost,
                coalesce(sum((data->>'ships')::bigint), 0) AS ships, coalesce(sum((data->>'debris')::numeric), 0) AS debris,
                count(*) FILTER (WHERE data->>'result' = 'win') AS wins, count(*) FILTER (WHERE data->>'result' = 'loss') AS losses,
                count(*) FILTER (WHERE data->>'result' = 'draw') AS draws,
                coalesce(sum((data->>'artifacts')::bigint), 0) AS artifacts, coalesce(sum((data->>'lfExp')::bigint), 0) AS lfexp,
                count(*) FILTER (WHERE data->>'side' = 'attacker') AS attacks, count(*) FILTER (WHERE data->>'side' = 'defender') AS defenses";
        $by = [];
        foreach (Db::all("SELECT kind, $agg FROM journal_entry WHERE $where GROUP BY kind", $args) as $r) {
            $by[$r['kind']] = $r;
        }
        $zero = ['n' => 0, 'gain' => 0, 'stolen' => 0, 'lost' => 0, 'metal' => 0, 'crystal' => 0, 'deuterium' => 0, 'darkmatter' => 0, 'enemy_lost' => 0,
            'ships' => 0, 'debris' => 0, 'artifacts' => 0, 'lfexp' => 0, 'wins' => 0, 'losses' => 0, 'draws' => 0, 'attacks' => 0, 'defenses' => 0];
        foreach (array_keys(self::KINDS) as $k) {
            $by[$k] = array_map('floatval', array_intersect_key(($by[$k] ?? []) + $zero, $zero));
            $by[$k]['net'] = $by[$k]['gain'] - $by[$k]['stolen'] - $by[$k]['lost'];
        }
        $tot = self::totals($by);

        $prev = null;
        if ($days !== '0') {
            $p = Db::one("SELECT $agg FROM journal_entry WHERE $base AND happened_at >= ? AND happened_at < ?",
                [...$bargs, gmdate('c', $today ? $midnight - 86400 : $now - 2 * (int) $days * 86400), $today ? gmdate('c', $now - 86400) : $since]);
            if ($p && (int) $p['n'] > 0) {
                $p = array_map('floatval', array_intersect_key($p, $zero));
                $prev = ['n' => $p['n'], 'gain' => $p['gain'], 'loss' => $p['lost'] + $p['stolen'], 'net' => $p['gain'] - $p['stolen'] - $p['lost'], 'darkmatter' => $p['darkmatter'],
                    'winrate' => $p['wins'] + $p['losses'] + $p['draws'] > 0 ? $p['wins'] / ($p['wins'] + $p['losses'] + $p['draws']) * 100 : null];
            }
        }

        // --- Résultats d'expédition ---
        $expe = [];
        foreach (Db::all("SELECT data->>'result' AS r, count(*) AS n, coalesce(sum(greatest(" . self::MSU . ", 0)), 0) AS gain
                          FROM journal_entry WHERE $where AND kind = 'expedition' GROUP BY 1 ORDER BY 2 DESC", $args) as $r) {
            $expe[] = ['key' => (string) $r['r'], 'label' => self::RESULTS[$r['r']] ?? (string) $r['r'], 'n' => (int) $r['n'], 'gain' => (float) $r['gain']];
        }

        // --- Expéditions en détail : taille des trouvailles, vaisseaux trouvés, systèmes visés, épuisement, navigation ---
        $exd = null;
        if ($by['expedition']['n'] > 0) {
            $ew = $where . " AND kind = 'expedition'";
            $k = Db::one("SELECT count(*) AS n, coalesce(sum(" . self::MSU . "), 0) AS gain, coalesce(sum((data->>'darkmatter')::numeric), 0) AS dm,
                    count(*) FILTER (WHERE data->>'result' IN ('nothing', 'delay', 'early', 'lost', 'combat')) AS fails,
                    count(*) FILTER (WHERE data->>'result' = 'lost') AS lostn, coalesce(sum(" . self::LOST . "), 0) AS lost,
                    count(*) FILTER (WHERE data->>'item' IS NOT NULL AND data->>'item' <> '') AS items,
                    count(*) FILTER (WHERE data->>'nav' = 'early') AS early, count(*) FILTER (WHERE data->>'nav' = 'delay' OR data->>'result' = 'delay') AS late,
                    coalesce(sum((data->>'ships')::bigint) FILTER (WHERE data->>'result' = 'ships'), 0) AS ships, coalesce(sum((data->>'shipsValue')::numeric), 0) AS ships_value
                FROM journal_entry WHERE $ew", $args);
            $sizes = Db::all("SELECT data->>'size' AS s, count(*) AS n, avg(" . self::MSU . ") AS avg FROM journal_entry
                WHERE $ew AND data->>'size' IS NOT NULL AND data->>'result' IN ('resources', 'ships', 'darkmatter') GROUP BY 1 ORDER BY 1", $args);
            $depl = Db::all("SELECT data->>'depletion' AS d, count(*) AS n, avg(" . self::MSU . ") AS avg FROM journal_entry
                WHERE $ew AND data->>'depletion' IS NOT NULL GROUP BY 1 ORDER BY 1", $args);
            $found = [];
            foreach (Db::all("SELECT s.id::int AS id, sum(s.n::bigint) AS n FROM journal_entry e, jsonb_each_text(CASE WHEN jsonb_typeof(e.data->'shipsFound') = 'object' THEN e.data->'shipsFound' ELSE '{}'::jsonb END) AS s(id, n)
                WHERE " . str_replace(['user_id', 'universe_id', 'happened_at', 'NOT (id = ANY'], ['e.user_id', 'e.universe_id', 'e.happened_at', 'NOT (e.id = ANY'], $ew) . " AND e.kind = 'expedition' GROUP BY 1", $args) as $f) {
                $found[] = ['label' => self::UNITS[(int) $f['id']][0] ?? ('Unité ' . $f['id']), 'n' => (int) $f['n'], 'value' => self::shipsMsu([$f['id'] => $f['n']])];
            }
            usort($found, fn($a, $b) => $b['value'] <=> $a['value']);
            $systems = Db::all("SELECT split_part(data->>'coords', ':', 1) || ':' || split_part(data->>'coords', ':', 2) AS sys, count(*) AS n,
                    sum(" . self::MSU . ") AS gain, avg(" . self::MSU . ") AS avg, count(*) FILTER (WHERE data->>'result' IN ('nothing', 'delay', 'lost', 'combat')) AS fails
                FROM journal_entry WHERE $ew AND data->>'coords' ~ '^[0-9]+:[0-9]+:' GROUP BY 1 HAVING count(*) >= 2 ORDER BY avg(" . self::MSU . ") DESC LIMIT 12", $args);
            // Issues détaillées (part de chaque résultat, gain moyen)
            $outcomes = Db::all("SELECT coalesce(data->>'result', 'nothing') AS r, count(*) AS n, coalesce(sum(greatest(" . self::MSU . ", 0)), 0) AS gain
                FROM journal_entry WHERE $ew GROUP BY 1 ORDER BY 2 DESC", $args);
            // Jour par jour (heure de Paris) : nombre, issues, gain
            $exDays = Db::all("SELECT (happened_at AT TIME ZONE 'Europe/Paris')::date AS d, count(*) AS n,
                    count(*) FILTER (WHERE data->>'result' = 'resources') AS res, count(*) FILTER (WHERE data->>'result' = 'ships') AS ships,
                    count(*) FILTER (WHERE data->>'result' = 'darkmatter') AS dm, count(*) FILTER (WHERE data->>'result' IN ('trader', 'item')) AS other,
                    count(*) FILTER (WHERE data->>'result' IN ('nothing', 'delay', 'early', 'lost', 'combat')) AS fails,
                    coalesce(sum(" . self::MSU . "), 0) AS gain
                FROM journal_entry WHERE $ew GROUP BY 1 ORDER BY 1 DESC LIMIT 62", $args);
            $exd = ['k' => array_map('floatval', $k), 'sizes' => $sizes, 'depletion' => $depl, 'found' => $found, 'systems' => $systems, 'outcomes' => $outcomes, 'days' => $exDays];
        }
        // Semaine en cours (lundi, heure de Paris) comparée à la précédente, quelle que soit la période choisie
        $exWeek = Db::one("SELECT
                count(*) FILTER (WHERE happened_at >= date_trunc('week', now() AT TIME ZONE 'Europe/Paris') AT TIME ZONE 'Europe/Paris') AS n,
                coalesce(sum(" . self::MSU . ") FILTER (WHERE happened_at >= date_trunc('week', now() AT TIME ZONE 'Europe/Paris') AT TIME ZONE 'Europe/Paris'), 0) AS gain,
                count(*) FILTER (WHERE happened_at < date_trunc('week', now() AT TIME ZONE 'Europe/Paris') AT TIME ZONE 'Europe/Paris') AS pn,
                coalesce(sum(" . self::MSU . ") FILTER (WHERE happened_at < date_trunc('week', now() AT TIME ZONE 'Europe/Paris') AT TIME ZONE 'Europe/Paris'), 0) AS pgain
            FROM journal_entry WHERE $base AND kind = 'expedition'
              AND happened_at >= (date_trunc('week', now() AT TIME ZONE 'Europe/Paris') - interval '7 days') AT TIME ZONE 'Europe/Paris'", $bargs);
        if ($exd) {
            $exd['week'] = array_map('floatval', $exWeek ?: []);
        }
        // --- Orion en détail : récompenses par mission, vaisseaux gagnés, points militaires détruits (non comptés par les classements du jeu) ---
        $orion = null;
        $ow = $where . " AND kind = 'anomaly'";
        $cw = $where . " AND " . self::ORION_COMBAT;
        $ok = Db::one("SELECT count(*) AS n, coalesce(sum(" . self::MSU . "), 0) AS gain,
                coalesce(sum(coalesce((data->>'metal')::numeric,0) + 1.5 * coalesce((data->>'crystal')::numeric,0) + 3 * coalesce((data->>'deuterium')::numeric,0)), 0) AS res,
                coalesce(sum((data->>'ships')::bigint), 0) AS ships, coalesce(sum((data->>'shipsValue')::numeric), 0) AS ships_value,
                coalesce(sum((data->>'artifacts')::bigint), 0) AS artifacts, coalesce(sum((data->>'lfExp')::bigint), 0) AS lfexp,
                coalesce(max(" . self::MSU . "), 0) AS best, count(DISTINCT (happened_at AT TIME ZONE 'Europe/Paris')::date) AS days
            FROM journal_entry WHERE $ow", $args);
        $oc = Db::one("SELECT count(*) AS n, count(*) FILTER (WHERE data->>'result' = 'win') AS wins, coalesce(sum((data->>'enemyLost')::numeric), 0) AS destroyed,
                coalesce(sum(" . self::LOST . "), 0) AS lost FROM journal_entry WHERE $cw", $args);
        $allc = (float) Db::value("SELECT coalesce(sum((data->>'enemyLost')::numeric), 0) FROM journal_entry WHERE $where AND kind = 'combat'", $args);
        if ((int) $ok['n'] > 0 || (int) $oc['n'] > 0) {
            $e = fn (string $w) => str_replace(['user_id', 'universe_id', 'happened_at', '(kind <>', 'coalesce(raw->>', 'NOT (id = ANY'], ['e.user_id', 'e.universe_id', 'e.happened_at', '(e.kind <>', 'coalesce(e.raw->>', 'NOT (e.id = ANY'], $w);
            // Vaisseaux gagnés par type : total, nombre de récompenses qui en contiennent, moyenne et record par récompense
            $oships = [];
            foreach (Db::all("SELECT s.id::int AS id, sum(s.n::bigint) AS n, count(*) AS rewards, max(s.n::bigint) AS best
                FROM journal_entry e, jsonb_each_text(CASE WHEN jsonb_typeof(e.data->'shipsFound') = 'object' THEN e.data->'shipsFound' ELSE '{}'::jsonb END) AS s(id, n)
                WHERE " . $e($ow) . " AND e.kind = 'anomaly' GROUP BY 1", $args) as $f) {
                $oships[] = ['id' => (int) $f['id'], 'label' => self::UNITS[(int) $f['id']][0] ?? ('Unité ' . $f['id']), 'n' => (int) $f['n'], 'rewards' => (int) $f['rewards'],
                    'best' => (int) $f['best'], 'value' => self::shipsMsu([$f['id'] => $f['n']])];
            }
            usort($oships, fn ($a, $b) => $b['value'] <=> $a['value']);
            // Ressources gagnées : quantités brutes, valeur en MSU, récompenses qui en contiennent, moyenne et record
            $ores = [];
            $rr = Db::one("SELECT " . implode(', ', array_map(fn ($k) => "coalesce(sum((data->>'$k')::numeric), 0) AS {$k}_q, count(*) FILTER (WHERE (data->>'$k')::numeric > 0) AS {$k}_n, coalesce(max((data->>'$k')::numeric), 0) AS {$k}_b", ['metal', 'crystal', 'deuterium'])) . " FROM journal_entry WHERE $ow", $args);
            foreach (['metal' => ['Métal', 1.0], 'crystal' => ['Cristal', 1.5], 'deuterium' => ['Deutérium', 3.0]] as $k => [$lb, $f]) {
                $q = (float) $rr[$k . '_q'];
                $ores[] = ['key' => $k, 'label' => $lb, 'qty' => $q, 'value' => $q * $f, 'n' => (int) $rr[$k . '_n'], 'best' => (float) $rr[$k . '_b']];
            }
            $missions = Db::all("SELECT m, count(*) AS n, avg(" . self::MSU . ") AS avg, sum(" . self::MSU . ") AS gain,
                    coalesce(sum((data->>'ships')::bigint), 0) AS ships, max(" . self::MSU . ") AS best
                FROM (SELECT e.*, " . self::ORION_MISSION . " AS m FROM journal_entry e WHERE " . $e($ow) . ") x GROUP BY 1 ORDER BY sum(" . self::MSU . ") DESC LIMIT 15", $args);
            // Par jour : récompenses, ressources, vaisseaux, points militaires détruits
            $od = [];
            foreach (Db::all("SELECT to_char((happened_at AT TIME ZONE 'Europe/Paris')::date, 'YYYY-MM-DD') AS d, count(*) AS n,
                    coalesce(sum(coalesce((data->>'metal')::numeric,0) + 1.5 * coalesce((data->>'crystal')::numeric,0) + 3 * coalesce((data->>'deuterium')::numeric,0)), 0) AS res,
                    coalesce(sum((data->>'ships')::bigint), 0) AS ships, coalesce(sum((data->>'shipsValue')::numeric), 0) AS sv
                FROM journal_entry WHERE $ow GROUP BY 1", $args) as $r) {
                $od[$r['d']] = ['d' => $r['d'], 'n' => (int) $r['n'], 'res' => (float) $r['res'], 'ships' => (int) $r['ships'], 'sv' => (float) $r['sv'], 'combats' => 0, 'destroyed' => 0.0];
            }
            foreach (Db::all("SELECT to_char((happened_at AT TIME ZONE 'Europe/Paris')::date, 'YYYY-MM-DD') AS d, count(*) AS n, coalesce(sum((data->>'enemyLost')::numeric), 0) AS destroyed
                FROM journal_entry WHERE $cw GROUP BY 1", $args) as $r) {
                $od[$r['d']] ??= ['d' => $r['d'], 'n' => 0, 'res' => 0.0, 'ships' => 0, 'sv' => 0.0, 'combats' => 0, 'destroyed' => 0.0];
                $od[$r['d']]['combats'] = (int) $r['n'];
                $od[$r['d']]['destroyed'] = (float) $r['destroyed'];
            }
            // Série chronologique complète (jours sans activité compris) pour les graphiques
            $oseries = [];
            if ($od) {
                $tz = new \DateTimeZone('Europe/Paris');
                $d0 = new \DateTimeImmutable(min(array_keys($od)) . ' 12:00', $tz);
                $d1 = (new \DateTimeImmutable('@' . time()))->setTimezone($tz)->format('Y-m-d');
                for ($d = $d0; $d->format('Y-m-d') <= $d1 && count($oseries) < 400; $d = $d->modify('+1 day')) {
                    $k = $d->format('Y-m-d');
                    $x = $od[$k] ?? ['n' => 0, 'res' => 0.0, 'ships' => 0, 'sv' => 0.0, 'combats' => 0, 'destroyed' => 0.0];
                    $oseries[] = ['t' => $k, 'n' => $x['n'], 'res' => $x['res'], 'sv' => $x['sv'], 'ships' => $x['ships'], 'c' => $x['combats'], 'pts' => round($x['destroyed'] / 1000), 'dv' => $x['destroyed']];
                }
            }
            krsort($od);
            // Combats Orion : les plus récents, avec le nom de la mission lu dans le titre du rapport
            $ocombats = [];
            foreach (Db::all("SELECT id, happened_at, data->>'coords' AS coords, data->>'result' AS result, coalesce((data->>'enemyLost')::numeric, 0) AS destroyed,
                    " . self::LOST . " AS lost, coalesce(raw->>'_title', '') AS title, coalesce(data->>'note', '') AS note
                FROM journal_entry WHERE $cw ORDER BY happened_at DESC LIMIT 100", $args) as $c) {
                $m = preg_match('/combat(?:\s+report)?\s+(?!report\b)([^\[\d(][^\[]*?)\s*(?:\[|De\s*:|$)/iu', (string) $c['title'], $mm) ? trim($mm[1]) : '';
                $ocombats[] = ['id' => (int) $c['id'], 'at' => $c['happened_at'], 'coords' => (string) $c['coords'], 'result' => (string) $c['result'],
                    'mission' => $m !== '' ? $m : ((string) $c['note'] ?: '—'), 'pts' => (float) $c['destroyed'] / 1000, 'lost' => (float) $c['lost']];
            }
            // Récompenses une par une, avec le numéro du message du jeu (pour les vérifier dans la messagerie)
            $orewards = [];
            foreach (Db::all("SELECT id, happened_at, client_id, m, coalesce(data->>'coords', '') AS coords, " . self::MSU . " AS gain,
                    coalesce(sum_res, 0) AS res, coalesce((data->>'ships')::bigint, 0) AS ships, coalesce((data->>'shipsValue')::numeric, 0) AS sv,
                    CASE WHEN jsonb_typeof(data->'shipsFound') = 'object' THEN data->'shipsFound' END AS found, data->'items' AS items
                FROM (SELECT e.*, " . self::ORION_MISSION . " AS m, coalesce((e.data->>'metal')::numeric,0) + 1.5 * coalesce((e.data->>'crystal')::numeric,0) + 3 * coalesce((e.data->>'deuterium')::numeric,0) AS sum_res
                      FROM journal_entry e WHERE " . $e($ow) . ") r ORDER BY happened_at DESC LIMIT 200", $args) as $r) {
                $found = json_decode((string) ($r['found'] ?? ''), true) ?: [];
                arsort($found);
                $orewards[] = ['id' => (int) $r['id'], 'at' => $r['happened_at'], 'msg' => preg_replace('/^.*:/', '', (string) $r['client_id']), 'mission' => (string) $r['m'],
                    'coords' => (string) $r['coords'], 'gain' => (float) $r['gain'], 'res' => (float) $r['res'], 'ships' => (int) $r['ships'], 'sv' => (float) $r['sv'],
                    'detail' => implode(', ', array_map(fn ($id, $n) => nf((int) $n) . ' ' . (self::UNITS[(int) $id][0] ?? ('unité ' . $id)), array_keys($found), $found)),
                    'items' => implode(', ', array_map(fn ($it) => (string) ($it['name'] ?? '') . ' ×' . (int) ($it['n'] ?? 1), json_decode((string) ($r['items'] ?? ''), true) ?: []))];
            }
            // Objets de la boutique reçus en récompense, par nom
            $oitems = Db::all("SELECT it->>'name' AS name, sum(coalesce((it->>'n')::int, 1)) AS n, count(*) AS times, max(it->>'img') AS img
                FROM journal_entry, jsonb_array_elements(CASE WHEN jsonb_typeof(data->'items') = 'array' THEN data->'items' ELSE '[]'::jsonb END) it
                WHERE $ow GROUP BY 1 ORDER BY 2 DESC LIMIT 30", $args);
            $orion = ['res' => $ores, 'items' => $oitems, 'rewards' => $orewards, 'k' => array_map('floatval', $ok), 'c' => array_map('floatval', $oc), 'allDestroyed' => $allc, 'ships' => $oships, 'missions' => $missions,
                'daily' => array_values($od), 'series' => $oseries, 'combats' => $ocombats];
        }
        // --- Découvertes : type, expérience par forme de vie, artéfacts ---
        $disc = null;
        if ($by['discovery']['n'] > 0) {
            $dw = $where . " AND kind = 'discovery'";
            $disc = [
                'types' => Db::all("SELECT data->>'result' AS r, count(*) AS n, coalesce(sum((data->>'artifacts')::bigint), 0) AS art FROM journal_entry WHERE $dw GROUP BY 1 ORDER BY 2 DESC", $args),
                'lf' => Db::all("SELECT data->>'lifeform' AS lf, count(*) AS n, coalesce(sum((data->>'lfExp')::bigint), 0) AS xp FROM journal_entry WHERE $dw AND data->>'lifeform' IS NOT NULL GROUP BY 1 ORDER BY 3 DESC", $args),
            ];
        }

        // --- Série temporelle : par heure sur 24 h, sinon par jour (heure de Paris), jours vides compris ---
        $hourly = $days === '1' || $today;
        $bucket = $hourly ? "date_trunc('hour', happened_at AT TIME ZONE 'Europe/Paris')" : "(happened_at AT TIME ZONE 'Europe/Paris')::date";
        $series = [];
        $rows = Db::all("SELECT to_char($bucket, " . ($hourly ? "'YYYY-MM-DD\"T\"HH24'" : "'YYYY-MM-DD'") . ") AS t, kind,
                coalesce(sum(greatest(" . self::MSU . ", 0)), 0) AS gain, coalesce(sum(greatest(-" . self::MSU . ", 0)) + sum(" . self::LOST . "), 0) AS loss, count(*) AS n
                FROM journal_entry WHERE $where GROUP BY 1, 2 ORDER BY 1", $args);
        if ($rows) {
            $tz = new \DateTimeZone('Europe/Paris');
            $first = $days === '0' ? new \DateTimeImmutable($rows[0]['t'] . ($hourly ? ':00' : ''), $tz) : (new \DateTimeImmutable('@' . $sinceTs))->setTimezone($tz);
            $end = (new \DateTimeImmutable('@' . $now))->setTimezone($tz);
            $step = $hourly ? 'PT1H' : 'P1D';
            $fmt = $hourly ? 'Y-m-d\TH' : 'Y-m-d';
            for ($d = $first; $d->format($fmt) <= $end->format($fmt); $d = $d->add(new \DateInterval($step))) {
                $series[$d->format($fmt)] = ['t' => $d->format($fmt), 'combat' => 0.0, 'debris' => 0.0, 'expedition' => 0.0, 'anomaly' => 0.0, 'discovery' => 0.0, 'wreck' => 0.0, 'loss' => 0.0, 'n' => 0];
            }
            foreach ($rows as $r) {
                $s = &$series[$r['t']];
                $s ??= ['t' => $r['t'], 'combat' => 0.0, 'debris' => 0.0, 'expedition' => 0.0, 'anomaly' => 0.0, 'discovery' => 0.0, 'wreck' => 0.0, 'loss' => 0.0, 'n' => 0];
                $s[$r['kind']] += (float) $r['gain'];
                $s['loss'] += (float) $r['loss'];
                $s['n'] += (int) $r['n'];
                unset($s);
            }
            ksort($series);
        }
        $activeDays = count(array_filter($series, fn($s) => $s['n'] > 0));

        // --- Statistiques par jour (heure de Paris) : chaque activité, et Orion en détail pour suivre son évolution ---
        $daily = [];
        foreach (Db::all("SELECT to_char((happened_at AT TIME ZONE 'Europe/Paris')::date, 'YYYY-MM-DD') AS d, kind, count(*) AS n,
                coalesce(sum(greatest(" . self::MSU . ", 0)), 0) AS gain, coalesce(sum(greatest(-" . self::MSU . ", 0)) + sum(" . self::LOST . "), 0) AS loss,
                coalesce(sum((data->>'shipsValue')::numeric), 0) AS ships, coalesce(sum((data->>'artifacts')::bigint), 0) AS artifacts,
                coalesce(sum((data->>'lfExp')::bigint), 0) AS lfexp, coalesce(sum((data->>'darkmatter')::bigint), 0) AS dm,
                count(*) FILTER (WHERE data->>'result' = 'win') AS wins
                FROM journal_entry WHERE $where GROUP BY 1, 2 ORDER BY 1 DESC", $args) as $r) {
            $d = &$daily[$r['d']];
            $d ??= ['d' => $r['d'], 'gain' => 0.0, 'loss' => 0.0, 'n' => 0, 'k' => []];
            $d['k'][$r['kind']] = ['n' => (int) $r['n'], 'gain' => (float) $r['gain'], 'ships' => (float) $r['ships'], 'artifacts' => (int) $r['artifacts'], 'lfexp' => (int) $r['lfexp'], 'dm' => (int) $r['dm'], 'wins' => (int) $r['wins']];
            $d['gain'] += (float) $r['gain'];
            $d['loss'] += (float) $r['loss'];
            $d['n'] += (int) $r['n'];
            unset($d);
        }
        krsort($daily);
        $daily = array_slice(array_values($daily), 0, 90);

        // --- Pertes par type d'unité (données complètes des combats) ---
        $lostUnits = [];
        $estimated = false;
        $withRaw = 0;
        foreach (Db::all("SELECT data->>'side' AS side, game_player_id, raw->'fleets' AS fleets, raw->'result'->'totalValueOfUnitsLost' AS tv, raw->'combatrounds' AS rounds
                          FROM journal_entry WHERE $where AND kind = 'combat' AND raw->'fleets' IS NOT NULL", $args) as $r) {
            $b = self::battle(json_decode((string) $r['fleets'], true) ?: [], ['totalValueOfUnitsLost' => json_decode((string) $r['tv'], true) ?: []], (string) $r['side'], (int) $r['game_player_id'], json_decode((string) $r['rounds'], true) ?: []);
            $withRaw++;
            $estimated = $estimated || $b['estimated'];
            foreach ($b['sides'] as $s) {
                foreach ($s['fleets'] as $f) {
                    if (!$f['me']) {
                        continue;
                    }
                    foreach ($f['units'] as $u) {
                        if ($u['lost'] > 0) {
                            $lostUnits[$u['id']] ??= ['id' => $u['id'], 'label' => $u['name'], 'n' => 0, 'value' => 0.0];
                            $lostUnits[$u['id']]['n'] += $u['lost'];
                            $lostUnits[$u['id']]['value'] += $u['lostValue'];
                        }
                    }
                }
            }
        }
        usort($lostUnits, fn($a, $b) => $b['value'] <=> $a['value']);

        // --- Adversaires les plus fréquents ---
        $foes = Db::all("SELECT data->>'note' AS name, count(*) AS n, count(*) FILTER (WHERE data->>'result' = 'win') AS wins,
                count(*) FILTER (WHERE data->>'side' = 'defender') AS defenses, coalesce(sum(" . self::MSU . "), 0) AS gain, coalesce(sum(" . self::LOST . "), 0) AS lost,
                max(happened_at) AS last FROM journal_entry WHERE $where AND kind = 'combat' AND coalesce(data->>'note', '') <> ''
                GROUP BY 1 ORDER BY count(*) DESC, 5 DESC LIMIT 8", $args);

        // --- Records de la période ---
        $rec = fn(string $cond, string $order) => Db::one("SELECT id, kind, happened_at, data, " . self::MSU . " AS msu, " . self::LOST . " AS lost
                FROM journal_entry WHERE $where AND $cond ORDER BY $order LIMIT 1", $args);
        $records = array_filter([
            'raid' => $rec("kind = 'combat' AND " . self::MSU . " > 0", 'msu DESC'),
            'expe' => $rec("kind = 'expedition' AND " . self::MSU . " > 0", 'msu DESC'),
            'debris' => $rec("kind = 'debris'", 'msu DESC'),
            'loss' => $rec('(' . self::LOST . ' > 0 OR ' . self::MSU . ' < 0)', '(' . self::LOST . ' - least(' . self::MSU . ', 0)) DESC'),
        ]);
        foreach ($records as &$r) {
            $r['data'] = json_decode((string) $r['data'], true) ?: [];
        }
        unset($r);

        // --- Évolution du compte : compte relié (account_link), sinon joueur envoyé avec le journal ---
        $player = null;
        $scores = [];
        if ($uni) {
            $gid = Db::value('SELECT game_player_id FROM account_link WHERE user_id = ? AND universe_id = ?', [$uidUser, $uni])
                ?: Db::value('SELECT game_player_id FROM journal_entry WHERE user_id = ? AND universe_id = ? AND game_player_id IS NOT NULL ORDER BY happened_at DESC LIMIT 1', [$uidUser, $uni]);
            if ($gid) {
                $player = Db::one('SELECT p.id, p.name, p.universe_id FROM player p WHERE p.universe_id = ? AND p.game_id = ?', [$uni, (int) $gid]);
                if ($player) {
                    $scores = Db::all(
                        'SELECT day, total, economy, research, military, r_total FROM score_daily WHERE player_id = ? AND day >= ?::date ORDER BY day',
                        [(int) $player['id'], $days === '0' ? '1970-01-01' : gmdate('Y-m-d', $now - max(7, (int) $days) * 86400)]
                    );
                }
            }
        }

        // --- Journal détaillé : filtres, tri, pagination ---
        $kind = (string) $req->get('type', '');
        $kind = isset(self::KINDS[$kind]) ? $kind : '';
        $res = (string) $req->get('resultat', '');
        $res = isset(self::RESULTS[$res]) ? $res : '';
        $q = trim($req->str('q', '', 60));
        $sort = (string) $req->get('tri', 'date');
        $sort = isset(self::SORTS[$sort]) ? $sort : 'date';
        $dir = $req->get('ordre') === 'asc' ? 'asc' : 'desc';
        $jw = $where . ($kind ? ' AND kind = ?' : '') . ($res ? " AND data->>'result' = ?" : '') . ($q !== '' ? " AND (data->>'coords' ILIKE ? OR data->>'note' ILIKE ?)" : '');
        $ja = $args;
        if ($kind) {
            $ja[] = $kind;
        }
        if ($res) {
            $ja[] = $res;
        }
        if ($q !== '') {
            $like = '%' . addcslashes($q, '%_\\') . '%';
            array_push($ja, $like, $like);
        }
        $total = (int) Db::value("SELECT count(*) FROM journal_entry WHERE $jw", $ja);
        $pages = max(1, (int) ceil($total / self::PER_PAGE));
        $page = min($pages, max(1, $req->int('page', 1)));
        $order = self::SORTS[$sort] . ' ' . $dir . ($sort !== 'date' ? ', happened_at DESC' : '');
        $journal = Db::all("SELECT id, kind, happened_at, data, raw IS NOT NULL AS has_raw, " . self::MSU . " AS msu, " . self::LOST . " AS lost
                FROM journal_entry WHERE $jw ORDER BY $order, id DESC LIMIT " . self::PER_PAGE . ' OFFSET ' . (($page - 1) * self::PER_PAGE), $ja);
        foreach ($journal as &$r) {
            $r['data'] = json_decode((string) $r['data'], true) ?: [];
        }
        unset($r);

        // --- InfoCompte : dernier relevé envoyé par l'extension, et le premier de la période pour la progression ---
        $ic = null;
        if ($uni) {
            $last = Db::one('SELECT taken_at, total, data FROM account_points WHERE user_id = ? AND universe_id = ? ORDER BY taken_at DESC LIMIT 1', [$uidUser, $uni]);
            if ($last) {
                $first = Db::one('SELECT taken_at, total, data FROM account_points WHERE user_id = ? AND universe_id = ? AND taken_at >= ? ORDER BY taken_at LIMIT 1', [$uidUser, $uni, $since]);
                $ld = json_decode((string) $last['data'], true) ?: [];
                $fd = $first && $first['taken_at'] !== $last['taken_at'] ? (json_decode((string) $first['data'], true) ?: []) : null;
                $ic = ['at' => $last['taken_at'], 'from' => $fd ? $first['taken_at'] : null, 'total' => (float) $last['total'], 'prevTotal' => $fd ? (float) $first['total'] : null,
                    'indestructible' => (float) ($ld['indestructible'] ?? 0), 'docked' => (float) ($ld['docked'] ?? 0), 'rows' => $ld['rows'] ?? [], 'cats' => []];
                foreach (self::IC as $k => [$l, $col, $grp]) {
                    $ic['cats'][$k] = ['label' => $l, 'color' => $col, 'group' => $grp, 'v' => (float) ($ld['tot'][$k] ?? 0), 'prev' => $fd ? (float) ($fd['tot'][$k] ?? 0) : null];
                }
            }
        }

        // Vaisseaux gagnés dans les anomalies Orion, par type (valeur en MSU au coût de construction)
        $orionShips = [];
        foreach (Db::all("SELECT s.id::int AS id, sum(s.n::bigint) AS n FROM journal_entry e, jsonb_each_text(CASE WHEN jsonb_typeof(e.data->'shipsFound') = 'object' THEN e.data->'shipsFound' ELSE '{}'::jsonb END) AS s(id, n)
            WHERE " . str_replace(['user_id', 'universe_id', 'happened_at', 'NOT (id = ANY'], ['e.user_id', 'e.universe_id', 'e.happened_at', 'NOT (e.id = ANY'], $where) . " AND e.kind = 'anomaly' GROUP BY 1", $args) as $f) {
            $orionShips[] = ['key' => (string) $f['id'], 'label' => self::UNITS[(int) $f['id']][0] ?? ('Unité ' . $f['id']), 'value' => self::shipsMsu([$f['id'] => $f['n']]), 'qty' => (int) $f['n']];
        }
        usort($orionShips, fn($x, $y) => $y['value'] <=> $x['value']);
        // Données des graphiques (lues par tracking.js)
        $chart = [
            'hourly' => $hourly,
            'kinds' => self::KINDS,
            'icColors' => array_combine(array_map(fn($k) => 'ic_' . $k, array_keys(self::IC)), array_column(self::IC, 1)),
            'series' => array_values($series),
            'donuts' => [
                'activity' => array_map(fn($k) => ['key' => $k, 'label' => self::KINDS[$k], 'value' => $by[$k]['gain'], 'sub' => (int) $by[$k]['n'] . ' rapport(s)'], array_keys(self::KINDS)),
                'resources' => [
                    ['key' => 'metal', 'label' => 'Métal', 'value' => $tot['metal'], 'qty' => $tot['metal']],
                    ['key' => 'crystal', 'label' => 'Cristal', 'value' => $tot['crystal'] * 1.5, 'qty' => $tot['crystal']],
                    ['key' => 'deuterium', 'label' => 'Deutérium', 'value' => $tot['deuterium'] * 3, 'qty' => $tot['deuterium']],
                ],
                'expedition' => array_map(fn($e) => ['key' => $e['key'], 'label' => $e['label'], 'value' => $e['n'], 'sub' => $e['gain'] > 0 ? $e['gain'] : null], $expe),
                'points' => $ic ? array_values(array_map(fn($k, $c) => ['key' => 'ic_' . $k, 'label' => $c['label'], 'value' => $c['v']], array_keys($ic['cats']), $ic['cats'])) : [],
                'orionShips' => self::foldOther($orionShips, 7),
                'units' => self::foldOther(array_map(fn($u) => ['key' => (string) $u['id'], 'label' => $u['label'], 'value' => $u['value'], 'qty' => $u['n']], $lostUnits), 6),
            ],
            'scores' => array_map(fn($s) => ['t' => (string) $s['day'], 'v' => (int) $s['total'], 'r' => (int) $s['r_total']], $scores),
            'orion' => $orion ? ['series' => $orion['series'],
                'missions' => array_map(fn ($r) => ['key' => (string) $r['m'], 'label' => (string) $r['m'], 'value' => (float) $r['gain'], 'sub' => (int) $r['n'] . ' récompense(s)'], $orion['missions'])] : null,
        ];
        if ($orion) $chart['donuts']['orionMissions'] = self::foldOther($chart['orion']['missions'], 6);
        if ($orion) $chart['donuts']['orionResources'] = array_values(array_map(fn ($r) => ['key' => $r['key'], 'label' => $r['label'], 'value' => $r['value'], 'qty' => $r['qty']], array_filter($orion['res'], fn ($r) => $r['qty'] > 0)));

        $shares = $share ? [] : Db::all('SELECT id, token, label, created_at, expires_at, views, last_view FROM share_link WHERE user_id = ? AND universe_id = ? ORDER BY created_at DESC', [$uidUser, $uni]);
        $discord = $share ? [] : Db::all("SELECT id, label FROM alert_channel WHERE user_id = ? AND type = 'discord' ORDER BY id", [$uidUser]);
        // Bilan Orion du jour à partager par un lien : jours avec une activité Orion (60 derniers jours) et liens archivés
        $orionDays = $share || !$uni ? [] : array_column(Db::all("SELECT DISTINCT to_char((happened_at AT TIME ZONE 'Europe/Paris')::date, 'YYYY-MM-DD') AS d FROM journal_entry
            WHERE user_id = ? AND universe_id = ? AND happened_at > now() - interval '60 days' AND (kind = 'anomaly' OR (" . self::ORION_COMBAT . ")) ORDER BY 1 DESC", [$uidUser, $uni]), 'd');
        $orionLinks = $share || !$uni ? [] : \Radar\Service\OrionShare::list($uidUser, $uni);
        // Cartes de chaleur des combats (hors Orion et expéditions) : quand (jour × heure, heure de Paris) et où (galaxie × 50 systèmes).
        // Sur la période choisie, au moins les 30 derniers jours pour avoir de quoi remplir la carte.
        $hmSince = $days === '0' ? '1970-01-01T00:00:00Z' : gmdate('c', min($sinceTs, $now - 30 * 86400));
        $hmWhere = $base . " AND kind = 'combat' AND coalesce(data->>'expedition', 'false') <> 'true' AND coalesce(data->>'espionage', 'false') <> 'true' AND happened_at >= ?";
        $heat = ['when' => [], 'where' => [], 'n' => 0, 'since' => $hmSince];
        foreach (Db::all("SELECT extract(isodow FROM happened_at AT TIME ZONE 'Europe/Paris')::int AS d, extract(hour FROM happened_at AT TIME ZONE 'Europe/Paris')::int AS h,
            count(*) AS n, coalesce(sum(" . self::MSU . " - " . self::LOST . "), 0) AS net FROM journal_entry WHERE $hmWhere GROUP BY 1, 2", [...$bargs, $hmSince]) as $r) {
            $heat['when'][(int) $r['d']][(int) $r['h']] = ['n' => (int) $r['n'], 'net' => (float) $r['net']];
            $heat['n'] += (int) $r['n'];
        }
        foreach (Db::all("SELECT split_part(data->>'coords', ':', 1)::int AS g, (split_part(data->>'coords', ':', 2)::int - 1) / 50 AS b, count(*) AS n,
            coalesce(sum(" . self::MSU . " - " . self::LOST . "), 0) AS net FROM journal_entry WHERE $hmWhere AND data->>'coords' ~ '^\\d+:\\d+:\\d+$' GROUP BY 1, 2", [...$bargs, $hmSince]) as $r) {
            $heat['where'][(int) $r['g']][(int) $r['b']] = ['n' => (int) $r['n'], 'net' => (float) $r['net']];
        }
        return $this->page('account/tracking', [
            'share' => $share, 'shares' => $shares, 'orionDays' => $orionDays, 'orionLinks' => $orionLinks, 'noindex' => (bool) $share, 'discord' => $discord, 'shareBase' => $share ? '/partage/' . $share['token'] : '/compte/suivi',
            'title' => $share ? 'Suivi partagé' : 'Suivi du compte', 'user' => $user, 'days' => $days, 'uni' => $uni, 'universes' => $universes,
            'by' => $by, 'tot' => $tot, 'prev' => $prev, 'expe' => $expe, 'activeDays' => $activeDays, 'lostUnits' => $lostUnits,
            'heat' => $heat, 'estimated' => $estimated, 'withRaw' => $withRaw, 'foes' => $foes, 'records' => $records, 'player' => $player, 'scores' => $scores, 'chart' => $chart, 'daily' => $daily, 'ic' => $ic, 'exd' => $exd, 'disc' => $disc, 'orx' => $orion,
            'rows' => $journal, 'total' => $total, 'page' => $page, 'pages' => $pages, 'kind' => $kind, 'res' => $res, 'q' => $q, 'sort' => $sort, 'dir' => $dir,
        ]);
    }

    /** Détail d'un rapport (JSON) pour la fenêtre modale : uniquement les rapports de l'utilisateur connecté. */
    public function report(Request $req): Response
    {
        $user = Session::user();
        if (!$user) {
            return Response::json(['error' => 'auth'], 401);
        }
        $r = Db::one('SELECT id, kind, universe_id, happened_at, data, raw, game_player_id FROM journal_entry WHERE id = ? AND user_id = ?',
            [(int) ($req->params['id'] ?? 0), (int) $user['id']]);
        if (!$r) {
            return Response::json(['error' => 'not_found'], 404);
        }
        $d = json_decode((string) $r['data'], true) ?: [];
        $raw = $r['raw'] !== null ? (json_decode((string) $r['raw'], true) ?: []) : null;
        $m = (float) ($d['metal'] ?? 0);
        $c = (float) ($d['crystal'] ?? 0);
        $de = (float) ($d['deuterium'] ?? 0);
        $out = [
            'id' => (int) $r['id'], 'kind' => $r['kind'], 'kindLabel' => self::KINDS[$r['kind']] ?? $r['kind'],
            'when' => dt($r['happened_at'], 'd/m/Y à H:i'), 'coords' => (string) ($d['coords'] ?? ($raw['coords'] ?? '')),
            'coordsUrl' => null, 'result' => $d['result'] ?? ($r['kind'] === 'debris' ? 'harvest' : null),
            'resultLabel' => self::RESULTS[$d['result'] ?? ($r['kind'] === 'debris' ? 'harvest' : '')] ?? null,
            'side' => $d['side'] ?? null, 'note' => $d['note'] ?? null,
            'resources' => ['metal' => $m, 'crystal' => $c, 'deuterium' => $de], 'msu' => self::msu(['metal' => $m, 'crystal' => $c, 'deuterium' => $de]),
            'shipsValue' => (float) ($d['shipsValue'] ?? 0), 'shipsFound' => self::shipList(is_array($d['shipsFound'] ?? null) ? $d['shipsFound'] : []),
            'artifacts' => (int) ($d['artifacts'] ?? 0), 'lfExp' => (int) ($d['lfExp'] ?? 0), 'lfExpBy' => is_array($d['lfExpBy'] ?? null) ? $d['lfExpBy'] : [], 'items' => array_values(array_filter(is_array($d['items'] ?? null) ? $d['items'] : [], 'is_array')),
            'darkmatter' => (int) ($d['darkmatter'] ?? 0), 'ships' => (int) ($d['ships'] ?? 0), 'lost' => (float) ($d['lost'] ?? 0),
            'enemyLost' => (float) ($d['enemyLost'] ?? 0), 'debris' => (float) ($d['debris'] ?? 0),
            'title' => $raw['_title'] ?? null, 'text' => $raw['_text'] ?? null, 'hasRaw' => $raw !== null, 'battle' => null,
        ];
        if (preg_match('/^(\d+):(\d+):(\d+)$/', $out['coords'], $mm) && $r['universe_id']) {
            $out['coordsUrl'] = ub((int) $r['universe_id'], '/galaxie/' . (int) $mm[1] . '/' . (int) $mm[2]) . '#p=' . (int) $mm[2] . '-' . (int) $mm[3];
        }
        // Récompense Orion : mission (titre du combat d'anomalie), lieu de livraison, rang parmi les récompenses du joueur
        if ($r['kind'] === 'anomaly') {
            $mission = (string) Db::value('SELECT ' . self::ORION_MISSION . ' FROM journal_entry e WHERE e.id = ?', [(int) $r['id']]);
            $out['mission'] = $mission !== '—' ? $mission : null;
            if (preg_match('/endroit suivant\s*:\s*([^\[\.]*?)\s*\[(\d+:\d+:\d+)\]/u', (string) ($out['text'] ?? ''), $dm)) {
                $out['dest'] = ['place' => trim($dm[1]), 'coords' => $dm[2]];
            }
            $mine = (float) Db::value('SELECT ' . self::MSU . ' FROM journal_entry WHERE id = ?', [(int) $r['id']]);
            $rank = Db::one('SELECT count(*) FILTER (WHERE ' . self::MSU . ' > ?) + 1 AS rank, count(*) AS n FROM journal_entry WHERE user_id = ? AND kind = ? AND universe_id IS NOT DISTINCT FROM ?',
                [$mine, (int) $user['id'], 'anomaly', $r['universe_id']]);
            $out['rank'] = ['rank' => (int) $rank['rank'], 'of' => (int) $rank['n']];
        }
        if ($r['kind'] === 'combat' && $raw && isset($raw['fleets'])) {
            $res = is_array($raw['result'] ?? null) ? $raw['result'] : [];
            $out['battle'] = self::battle(is_array($raw['fleets']) ? $raw['fleets'] : [], $res, (string) ($d['side'] ?? ''), (int) $r['game_player_id'], is_array($raw['combatrounds'] ?? null) ? $raw['combatrounds'] : []);
            // Le texte d'un rapport de combat n'apporte rien de plus que le tableau
            $out['text'] = null;
        }
        return Response::json($out);
    }

    /**
     * Rapport de combat (données data-raw-* du jeu) → camps, flottes et unités, butin, débris, lune.
     * Le reste par type est lu s'il existe (remainingAmount, amountAfter…) ; sinon, les pertes de chaque camp
     * sont réparties à proportion de la valeur engagée (estimation signalée).
     */
    public static function battle(array $fleets, array $res, string $mySide = '', int $myId = 0, array $rounds = []): array
    {
        // Pertes réelles par flotte et par type : « destroyedTotal » au dernier tour (data-raw-combatrounds, relevé dans OGame Tracker)
        $destroyed = [];
        $last = $rounds ? end($rounds) : null;
        foreach ((array) ($last['fleets'] ?? []) as $rf) {
            foreach ((array) ($rf['technologies'] ?? []) as $t) {
                if (isset($t['technologyId'], $t['destroyedTotal'])) {
                    $destroyed[(string) ($rf['fleetId'] ?? '')][(int) $t['technologyId']] = (float) $t['destroyedTotal'];
                }
            }
        }
        $pick = function (array $x, array $keys): ?float {
            foreach ($keys as $k) {
                if (isset($x[$k]) && is_numeric($x[$k])) {
                    return (float) $x[$k];
                }
            }
            return null;
        };
        $value = fn(int $id, float $n) => isset(self::UNITS[$id]) ? $n * (self::UNITS[$id][2] + self::UNITS[$id][3] + self::UNITS[$id][4]) : 0.0;
        $lostValue = [];
        foreach ((array) ($res['totalValueOfUnitsLost'] ?? []) as $x) {
            if (is_array($x) && in_array($x['side'] ?? '', ['attacker', 'defender'], true)) {
                $lostValue[$x['side']] = (float) ($x['value'] ?? 0);
            }
        }
        $sides = ['attacker' => ['side' => 'attacker', 'fleets' => [], 'engaged' => 0.0, 'lostValue' => $lostValue['attacker'] ?? null, 'estimated' => false],
                  'defender' => ['side' => 'defender', 'fleets' => [], 'engaged' => 0.0, 'lostValue' => $lostValue['defender'] ?? null, 'estimated' => false]];
        foreach ($fleets as $f) {
            if (!is_array($f) || !isset($sides[$f['side'] ?? ''])) {
                continue;
            }
            $pl = is_array($f['player'] ?? null) ? $f['player'] : [];
            $pid = (int) ($pl['id'] ?? 0);
            $co = $f['spaceObject']['coordinates'] ?? null;
            $coords = is_string($co) ? $co : (is_array($co) && isset($co['galaxy']) ? $co['galaxy'] . ':' . $co['system'] . ':' . $co['position'] : null);
            $units = [];
            $known = true;
            foreach ((array) ($f['combatTechnologies'] ?? []) as $t) {
                $id = (int) ($t['technologyId'] ?? 0);
                $n = (float) ($t['amount'] ?? 0);
                if (!$id || $n <= 0) {
                    continue;
                }
                $left = $pick($t, ['remainingAmount', 'amountAfter', 'remaining', 'survived']);
                $lost = $destroyed[(string) ($f['fleetId'] ?? '')][$id] ?? $pick($t, ['lostAmount', 'amountLost', 'lost', 'destroyed']);
                $left = $left ?? ($lost !== null ? max(0.0, $n - $lost) : null);
                $known = $known && $left !== null;
                $units[$id] = ['id' => $id, 'name' => self::UNITS[$id][0] ?? ('Unité ' . $id), 'short' => self::UNITS[$id][1] ?? (string) $id,
                    'defense' => $id >= 400, 'start' => ($units[$id]['start'] ?? 0) + $n, 'left' => $left === null ? null : ($units[$id]['left'] ?? 0) + $left];
            }
            $me = $myId ? $pid === $myId : ($mySide !== '' && $f['side'] === $mySide);
            $sides[$f['side']]['fleets'][] = ['name' => (string) ($pl['name'] ?? $f['playerName'] ?? ''), 'playerId' => $pid ?: null, 'me' => $me,
                'alliance' => (string) ($f['alliance']['tag'] ?? ''), 'coords' => $coords, 'units' => array_values($units), 'known' => $known];
        }
        // Pertes inconnues par type : estimation à proportion de la valeur engagée du camp
        $estimated = false;
        foreach ($sides as $k => &$s) {
            $engaged = 0.0;
            foreach ($s['fleets'] as $f) {
                foreach ($f['units'] as $u) {
                    $engaged += $value($u['id'], $u['start']);
                }
            }
            $s['engaged'] = $engaged;
            $lv = $s['lostValue'];
            $ratio = $lv === null ? null : ($lv <= 0 ? 0.0 : ($engaged > 0 && $lv >= $engaged * 0.995 ? 1.0 : ($engaged > 0 ? $lv / $engaged : null)));
            foreach ($s['fleets'] as &$f) {
                foreach ($f['units'] as &$u) {
                    if ($u['left'] === null && $ratio !== null) {
                        $u['left'] = round($u['start'] * (1 - $ratio));
                        if ($ratio > 0 && $ratio < 1) {
                            $s['estimated'] = $estimated = true;
                        }
                    }
                    $u['lost'] = $u['left'] === null ? 0 : max(0, $u['start'] - $u['left']);
                    $u['lostValue'] = $value($u['id'], $u['lost']);
                }
                unset($u);
            }
            unset($f);
        }
        unset($s);
        $rs = function ($list, string $key): array {
            $o = ['metal' => 0.0, 'crystal' => 0.0, 'deuterium' => 0.0];
            foreach ((array) $list as $x) {
                if (is_array($x) && isset($o[$x['resource'] ?? ''])) {
                    $o[$x['resource']] += (float) ($x[$key] ?? 0);
                }
            }
            return $o;
        };
        $w = (string) ($res['winner'] ?? '');
        $moon = is_array($res['moonCreation'] ?? null) ? $res['moonCreation'] : null;
        return [
            'winner' => in_array($w, ['attacker', 'defender'], true) ? $w : (in_array($w, ['none', 'draw'], true) ? 'draw' : null),
            'rounds' => is_array($res['combatRounds'] ?? null) ? count($res['combatRounds']) : (int) ($res['rounds'] ?? 0),
            'mySide' => $mySide ?: null,
            'sides' => array_values($sides),
            'loot' => isset($res['loot']) ? $rs($res['loot']['resources'] ?? [], 'amount') : null,
            'lootPct' => isset($res['loot']['percentage']) ? (float) $res['loot']['percentage'] : null,
            'debris' => isset($res['debris']) ? $rs($res['debris']['resources'] ?? [], 'total') : null,
            'moonChance' => $moon ? (float) ($moon['chance'] ?? 0) : null,
            'moonCreated' => $moon ? (bool) ($moon['created'] ?? $moon['moonCreated'] ?? false) : false,
            'estimated' => $estimated,
        ];
    }

    /** Totaux toutes activités. */
    /**
     * Résumé du suivi pour le tableau de bord de l'extension : aujourd'hui (depuis minuit, heure de Paris) et 7 jours,
     * par activité, résultats d'expédition du jour, gain net des 7 derniers jours et derniers rapports.
     */
    public static function dashboard(int $uid, int $uni): array
    {
        $bargs = [$uid, $uni];
        $excl = self::excludedIds($uid, $uni);
        $base = 'user_id = ? AND universe_id = ?' . ($excl !== '{}' ? ' AND NOT (id = ANY(?::bigint[]))' : '');
        if ($excl !== '{}') {
            $bargs[] = $excl;
        }
        $tz = new \DateTimeZone('Europe/Paris');
        $midnight = (new \DateTimeImmutable('today', $tz))->getTimestamp();
        $agg = "count(*) AS n, coalesce(sum(greatest(" . self::MSU . ", 0)), 0) AS gain, coalesce(sum(greatest(-" . self::MSU . ", 0)), 0) AS stolen,
                coalesce(sum(" . self::LOST . "), 0) AS lost, coalesce(sum((data->>'darkmatter')::bigint), 0) AS darkmatter,
                coalesce(sum((data->>'lfExp')::bigint), 0) AS lfexp, coalesce(sum((data->>'artifacts')::bigint), 0) AS artifacts,
                count(*) FILTER (WHERE data->>'result' = 'win') AS wins, count(*) FILTER (WHERE data->>'result' IN ('loss', 'draw')) AS notwins";
        $period = function (int $since) use ($agg, $base, $bargs): array {
            $by = [];
            $tot = ['n' => 0, 'gain' => 0, 'loss' => 0, 'net' => 0, 'darkmatter' => 0, 'lfexp' => 0, 'artifacts' => 0];
            foreach (Db::all("SELECT kind, $agg FROM journal_entry WHERE $base AND happened_at >= to_timestamp(?) GROUP BY kind", [...$bargs, $since]) as $r) {
                $loss = (float) $r['lost'] + (float) $r['stolen'];
                $by[$r['kind']] = ['n' => (int) $r['n'], 'gain' => (float) $r['gain'], 'loss' => $loss, 'net' => (float) $r['gain'] - $loss,
                    'wins' => (int) $r['wins'], 'notwins' => (int) $r['notwins']];
                $tot['n'] += (int) $r['n']; $tot['gain'] += (float) $r['gain']; $tot['loss'] += $loss;
                $tot['darkmatter'] += (int) $r['darkmatter']; $tot['lfexp'] += (int) $r['lfexp']; $tot['artifacts'] += (int) $r['artifacts'];
            }
            $tot['net'] = $tot['gain'] - $tot['loss'];
            return ['by' => $by, 'tot' => $tot];
        };
        $today = $period($midnight);
        $yesterday = Db::one("SELECT coalesce(sum(" . self::MSU . " - " . self::LOST . "), 0) AS net FROM journal_entry WHERE $base AND happened_at >= to_timestamp(?) AND happened_at < to_timestamp(?)",
            [...$bargs, $midnight - 86400, time() - 86400]);
        $week = $period($midnight - 6 * 86400);
        $days = [];
        foreach (Db::all("SELECT to_char(happened_at AT TIME ZONE 'Europe/Paris', 'YYYY-MM-DD') AS d, coalesce(sum(" . self::MSU . " - " . self::LOST . "), 0) AS net, count(*) AS n
            FROM journal_entry WHERE $base AND happened_at >= to_timestamp(?) GROUP BY 1", [...$bargs, $midnight - 6 * 86400]) as $r) {
            $days[$r['d']] = ['net' => (float) $r['net'], 'n' => (int) $r['n']];
        }
        $series = [];
        for ($i = 6; $i >= 0; $i--) {
            $d = (new \DateTimeImmutable('@' . ($midnight - $i * 86400 + 43200)))->setTimezone($tz)->format('Y-m-d');
            $series[] = ['d' => $d] + ($days[$d] ?? ['net' => 0.0, 'n' => 0]);
        }
        $outcomes = [];
        foreach (Db::all("SELECT coalesce(data->>'result', 'nothing') AS r, count(*) AS n FROM journal_entry WHERE $base AND kind = 'expedition' AND happened_at >= to_timestamp(?) GROUP BY 1 ORDER BY 2 DESC",
            [...$bargs, $midnight]) as $r) {
            $outcomes[] = ['result' => $r['r'], 'label' => self::RESULTS[$r['r']] ?? $r['r'], 'n' => (int) $r['n']];
        }
        $disc = ['lifeform-xp' => 'Expérience FDV', 'xp' => 'Expérience FDV', 'artifacts' => 'Artefacts', 'lifeform' => 'Nouvelle forme de vie', 'none' => 'Rien trouvé', 'nothing' => 'Rien trouvé'];
        $recent = array_map(fn ($r) => ['kind' => $r['kind'], 'at' => (int) $r['at'], 'result' => ($r['kind'] === 'discovery' ? $disc[$r['result'] ?? ''] ?? null : null) ?? self::RESULTS[$r['result'] ?? ''] ?? ($r['result'] ?? ''),
            'coords' => (string) ($r['coords'] ?? ''), 'note' => (string) ($r['note'] ?? ''), 'net' => (float) $r['net']],
            Db::all("SELECT kind, extract(epoch FROM happened_at)::bigint AS at, data->>'result' AS result, data->>'coords' AS coords, data->>'note' AS note,
                " . self::MSU . " - " . self::LOST . " AS net FROM journal_entry WHERE $base ORDER BY happened_at DESC LIMIT 12", $bargs));
        return ['today' => $today, 'yesterdayNet' => (float) ($yesterday['net'] ?? 0), 'week' => $week, 'series' => $series, 'outcomes' => $outcomes, 'recent' => $recent,
            'kinds' => self::KINDS, 'at' => time()];
    }

    private static function totals(array $by): array
    {
        $t = ['n' => 0.0, 'gain' => 0.0, 'stolen' => 0.0, 'lost' => 0.0, 'metal' => 0.0, 'crystal' => 0.0, 'deuterium' => 0.0, 'darkmatter' => 0.0];
        foreach ($by as $r) {
            foreach ($t as $k => $_) {
                $t[$k] += $r[$k];
            }
        }
        $t['loss'] = $t['lost'] + $t['stolen'];
        $t['net'] = $t['gain'] - $t['loss'];
        $c = $by['combat'];
        $fights = $c['wins'] + $c['losses'] + $c['draws'];
        $t['winrate'] = $fights > 0 ? $c['wins'] / $fights * 100 : null;
        return $t;
    }

    /** Garde les $keep premières parts d'un anneau et regroupe le reste dans « Autres ». */
    private static function foldOther(array $items, int $keep): array
    {
        if (count($items) <= $keep + 1) {
            return $items;
        }
        $rest = array_slice($items, $keep);
        $out = array_slice($items, 0, $keep);
        $out[] = ['key' => 'other', 'label' => 'Autres (' . count($rest) . ' types)', 'value' => array_sum(array_column($rest, 'value')), 'qty' => array_sum(array_column($rest, 'qty'))];
        return $out;
    }

    /** Ressources d'une ligne en unités standard (métal). */
    /** Vaisseaux reçus pour la fenêtre de détail : nom, nombre, valeur, du plus cher au moins cher. */
    private static function shipList(array $ships): array
    {
        $out = [];
        foreach ($ships as $id => $n) {
            if ((int) $n > 0) {
                $out[] = ['id' => (int) $id, 'label' => self::UNITS[(int) $id][0] ?? ('Unité ' . (int) $id), 'n' => (int) $n, 'value' => self::shipsMsu([$id => $n])];
            }
        }
        usort($out, fn($a, $b) => $b['value'] <=> $a['value']);
        return $out;
    }

    /** Valeur en unités standard des vaisseaux reçus ({id: nombre}), au coût de construction. */
    /**
     * Bilan Orion d'une journée (heure de Paris) : gains des récompenses, vaisseaux et ressources gagnés,
     * pertes des combats d'anomalie (détail par type quand le rapport complet est connu).
     * @return array données de OrionCard (sans la langue ni le libellé de l'univers)
     */
    public static function orionDay(int $userId, int $universeId, string $date): array
    {
        $tz = new \DateTimeZone('Europe/Paris');
        $from = new \DateTimeImmutable($date . ' 00:00:00', $tz);
        $base = 'user_id = ? AND universe_id = ? AND happened_at >= ? AND happened_at < ? AND NOT ' . self::SHARED;
        $args = [$userId, $universeId, $from->format('c'), $from->modify('+1 day')->format('c')];
        $ow = $base . " AND kind = 'anomaly'";
        $k = Db::one("SELECT count(*) AS n, coalesce(sum(" . self::MSU . "), 0) AS gain,
                coalesce(sum((data->>'metal')::numeric), 0) AS metal, coalesce(sum((data->>'crystal')::numeric), 0) AS crystal,
                coalesce(sum((data->>'deuterium')::numeric), 0) AS deuterium FROM journal_entry WHERE $ow", $args);
        $ships = [];
        foreach (Db::all("SELECT s.id::int AS id, sum(s.n::bigint) AS n FROM journal_entry e,
                jsonb_each_text(CASE WHEN jsonb_typeof(e.data->'shipsFound') = 'object' THEN e.data->'shipsFound' ELSE '{}'::jsonb END) AS s(id, n)
                WHERE e.user_id = ? AND e.universe_id = ? AND e.happened_at >= ? AND e.happened_at < ? AND e.kind = 'anomaly' GROUP BY 1", $args) as $f) {
            $ships[] = ['name' => self::UNITS[(int) $f['id']][0] ?? ('Unité ' . $f['id']), 'qty' => (int) $f['n'], 'value' => self::shipsMsu([$f['id'] => $f['n']])];
        }
        $cw = $base . ' AND ' . self::ORION_COMBAT;
        $c = Db::one("SELECT count(*) AS n, coalesce(sum(" . self::LOST . "), 0) AS lost FROM journal_entry WHERE $cw", $args);
        $losses = [];
        foreach (Db::all("SELECT data->>'side' AS side, game_player_id, raw->'fleets' AS fleets, raw->'result'->'totalValueOfUnitsLost' AS tv, raw->'combatrounds' AS rounds
                          FROM journal_entry WHERE $cw AND raw->'fleets' IS NOT NULL", $args) as $r) {
            $b = self::battle(json_decode((string) $r['fleets'], true) ?: [], ['totalValueOfUnitsLost' => json_decode((string) $r['tv'], true) ?: []], (string) $r['side'], (int) $r['game_player_id'], json_decode((string) $r['rounds'], true) ?: []);
            foreach ($b['sides'] as $sd) {
                foreach ($sd['fleets'] as $f) {
                    if (!$f['me']) {
                        continue;
                    }
                    foreach ($f['units'] as $u) {
                        if ($u['lost'] > 0) {
                            $losses[$u['id']] ??= ['name' => $u['name'], 'qty' => 0, 'value' => 0.0];
                            $losses[$u['id']]['qty'] += $u['lost'];
                            $losses[$u['id']]['value'] += $u['lostValue'];
                        }
                    }
                }
            }
        }
        $player = Db::value("SELECT p.name FROM player p WHERE p.universe_id = ? AND p.game_id = (SELECT game_player_id FROM journal_entry
            WHERE user_id = ? AND universe_id = ? AND game_player_id IS NOT NULL ORDER BY happened_at DESC LIMIT 1)", [$universeId, $userId, $universeId]);
        return ['player' => (string) ($player ?: ''), 'date' => $from->format('d/m/Y'), 'gain' => (float) $k['gain'], 'lost' => (float) $c['lost'],
            'rewards' => (int) $k['n'], 'battles' => (int) $c['n'], 'ships' => $ships, 'losses' => array_values($losses),
            'res' => ['metal' => (float) $k['metal'], 'crystal' => (float) $k['crystal'], 'deuterium' => (float) $k['deuterium']]];
    }

    public static function shipsMsu(array $ships): float
    {
        $t = 0.0;
        foreach ($ships as $id => $n) {
            if (isset(self::UNITS[(int) $id]) && is_numeric($n)) {
                $u = self::UNITS[(int) $id];
                $t += (float) $n * ($u[2] * self::RATE['metal'] + $u[3] * self::RATE['crystal'] + $u[4] * self::RATE['deuterium']);
            }
        }
        return $t;
    }

    public static function msu(array $r): float
    {
        return (float) $r['metal'] * self::RATE['metal'] + (float) $r['crystal'] * self::RATE['crystal'] + (float) $r['deuterium'] * self::RATE['deuterium'];
    }
}
