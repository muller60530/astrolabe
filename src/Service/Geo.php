<?php
declare(strict_types=1);

namespace Radar\Service;

use Radar\Core\Config;
use Radar\Core\Db;
use Radar\Core\Http;
use Radar\Core\Log;
use Radar\Core\Request;

/**
 * Pays du visiteur, pour choisir les serveurs affichés par défaut.
 *
 * La recherche se fait dans une copie locale de la base libre DB-IP « IP to Country Lite » (CC BY 4.0),
 * rechargée une fois par mois par le worker. L'adresse IP n'est ni envoyée à un tiers ni enregistrée.
 * Sans base (premier démarrage, téléchargement impossible), on se rabat sur la langue du navigateur.
 */
final class Geo
{
    public const SOURCE = 'https://download.db-ip.com/free/dbip-country-lite-%s.csv.gz';

    /** Pays → communauté OGame, quand le code du pays n'est pas lui-même le code de la communauté. */
    private const COMMUNITY = [
        'gb' => 'en', 'ie' => 'en', 'au' => 'en', 'nz' => 'en', 'za' => 'en', 'in' => 'en', 'ca' => 'en',
        'be' => 'fr', 'lu' => 'fr', 'mc' => 'fr', 'ma' => 'fr', 'dz' => 'fr', 'tn' => 'fr', 'sn' => 'fr', 'ci' => 'fr',
        're' => 'fr', 'gp' => 'fr', 'mq' => 'fr', 'gf' => 'fr', 'nc' => 'fr', 'pf' => 'fr', 'yt' => 'fr',
        'at' => 'de', 'li' => 'de', 'ch' => 'de',
        'cl' => 'es', 'co' => 'es', 'pe' => 'es', 've' => 'es', 'uy' => 'es', 'ec' => 'es',
        'ao' => 'pt', 'mz' => 'pt',
        'rs' => 'yu', 'ba' => 'ba', 'me' => 'yu',
        'cz' => 'cz', 'sk' => 'sk', 'dk' => 'dk', 'se' => 'se',
    ];

    /** Code pays (2 lettres, minuscules) du visiteur, ou null. */
    public static function country(Request $req): ?string
    {
        // Proxy en amont qui donne déjà le pays (Cloudflare…).
        foreach (['HTTP_CF_IPCOUNTRY', 'HTTP_X_COUNTRY_CODE'] as $h) {
            $v = strtolower((string) ($req->server[$h] ?? ''));
            if (preg_match('/^[a-z]{2}$/', $v) && $v !== 'xx') {
                return $v;
            }
        }
        $ip = $req->ip();
        if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
            try {
                $row = Db::one('SELECT cc, ip_to >= CAST(:ip AS inet) AS inside FROM geo_ip
                                WHERE ip_from <= CAST(:ip AS inet) ORDER BY ip_from DESC LIMIT 1', ['ip' => $ip]);
                if ($row && $row['inside'] && preg_match('/^[A-Z]{2}$/', (string) $row['cc']) && $row['cc'] !== 'ZZ') {
                    return strtolower((string) $row['cc']);
                }
            } catch (\Throwable) {
                // Table absente ou vide : on passe à la langue du navigateur.
            }
        }
        // « fr-FR », « de-AT »… : la région du navigateur.
        if (preg_match('/^[a-z]{2,3}-([a-z]{2})\b/i', (string) ($req->server['HTTP_ACCEPT_LANGUAGE'] ?? ''), $m)) {
            return strtolower($m[1]);
        }
        return null;
    }

    /**
     * Communauté OGame à afficher par défaut parmi celles proposées ($available), ou null.
     * @param string[] $available
     */
    public static function community(Request $req, array $available): ?string
    {
        $cc = self::country($req);
        $candidates = [];
        if ($cc !== null) {
            $candidates[] = self::COMMUNITY[$cc] ?? $cc;
            $candidates[] = $cc;
        }
        $candidates[] = \Radar\Core\I18n::locale();
        $candidates[] = 'en';
        foreach ($candidates as $c) {
            if (in_array($c, $available, true)) {
                return $c;
            }
        }
        return null;
    }

    /** Recharge la base si elle date d'un autre mois (un essai par jour au plus). */
    public static function refreshIfStale(): void
    {
        if (Config::bool('GEOIP_DISABLED')) {
            return;
        }
        $state = json_decode((string) Db::value("SELECT value FROM app_setting WHERE key = 'geo_ip'"), true) ?: [];
        $month = gmdate('Y-m');
        if (($state['month'] ?? '') === $month || (time() - (int) ($state['tried'] ?? 0)) < 86400) {
            return;
        }
        $state['tried'] = time();
        self::save($state);
        try {
            $n = self::update();
            self::save(['month' => $month, 'rows' => $n, 'tried' => time()]);
        } catch (\Throwable $e) {
            Log::warn('base des pays non mise à jour', ['err' => $e->getMessage()]);
        }
    }

    /** Télécharge la base du mois (ou du mois précédent) et remplace la table d'un coup. Renvoie le nombre de plages. */
    public static function update(): int
    {
        $body = null;
        foreach ([gmdate('Y-m'), gmdate('Y-m', strtotime('first day of last month'))] as $m) {
            $r = Http::request('GET', Config::get('GEOIP_URL', sprintf(self::SOURCE, $m)), [], null, 300);
            if ($r['status'] === 200 && strlen($r['body']) > 100000) {
                $body = $r['body'];
                break;
            }
        }
        if ($body === null) {
            throw new \RuntimeException('téléchargement DB-IP impossible');
        }
        $tmp = tempnam(sys_get_temp_dir(), 'geo');
        file_put_contents($tmp, $body);
        unset($body);
        $gz = gzopen($tmp, 'rb');
        if (!$gz) {
            unlink($tmp);
            throw new \RuntimeException('archive DB-IP illisible');
        }
        $pdo = Db::pdo();
        $pdo->exec('DROP TABLE IF EXISTS geo_ip_new');
        $pdo->exec('CREATE TABLE geo_ip_new (LIKE geo_ip INCLUDING DEFAULTS)');
        $n = 0;
        $batch = [];
        while (($line = gzgets($gz)) !== false) {
            $f = str_getcsv(trim($line), ',', '"', '');
            if (count($f) < 3 || !filter_var($f[0], FILTER_VALIDATE_IP) || !filter_var($f[1], FILTER_VALIDATE_IP) || !preg_match('/^[A-Z]{2}$/', $f[2])) {
                continue;
            }
            $batch[] = $f[0] . "\t" . $f[1] . "\t" . $f[2];
            if (count($batch) >= 20000) {
                $pdo->pgsqlCopyFromArray('geo_ip_new', $batch, "\t", '\\N', 'ip_from, ip_to, cc');
                $n += count($batch);
                $batch = [];
            }
        }
        if ($batch) {
            $pdo->pgsqlCopyFromArray('geo_ip_new', $batch, "\t", '\\N', 'ip_from, ip_to, cc');
            $n += count($batch);
        }
        gzclose($gz);
        unlink($tmp);
        if ($n < 100000) {
            $pdo->exec('DROP TABLE geo_ip_new');
            throw new \RuntimeException("base DB-IP incomplète ($n plages)");
        }
        $merged = self::swapIn('geo_ip_new');
        Log::info('base des pays mise à jour', ['plages' => $n, 'apres_fusion' => $merged]);
        return $n;
    }

    /** Requête de fusion : plages contiguës du même pays réunies (la recherche donne le même pays, la table est bien plus petite). */
    private const MERGE = "SELECT min(ip_from) AS ip_from, max(ip_to) AS ip_to, cc FROM (
          SELECT ip_from, ip_to, cc, sum(brk) OVER (ORDER BY ip_from) AS grp FROM (
            SELECT ip_from, ip_to, cc,
              CASE WHEN ip_from = inet '0.0.0.0' OR ip_from = inet '::' THEN 1
                   WHEN cc = lag(cc) OVER w AND lag(ip_to) OVER w = ip_from - 1 THEN 0 ELSE 1 END AS brk
            FROM %s WINDOW w AS (ORDER BY ip_from)) a) b
        GROUP BY grp, cc";

    /** Remplace geo_ip par la version fusionnée de $src (table chargée ou geo_ip elle-même). Renvoie le nombre de plages. */
    private static function swapIn(string $src): int
    {
        $pdo = Db::pdo();
        $pdo->exec('DROP TABLE IF EXISTS geo_ip_m');
        $pdo->exec('CREATE TABLE geo_ip_m (LIKE geo_ip INCLUDING DEFAULTS)');
        $pdo->exec('INSERT INTO geo_ip_m (ip_from, ip_to, cc) ' . sprintf(self::MERGE, $src) . ' ORDER BY 1');
        $n = (int) Db::value('SELECT count(*) FROM geo_ip_m');
        Db::transaction(function () use ($pdo, $src) {
            $pdo->exec('CREATE INDEX geo_ip_m_from ON geo_ip_m (ip_from)');
            if ($src !== 'geo_ip') {
                $pdo->exec("DROP TABLE $src");
            }
            $pdo->exec('DROP TABLE geo_ip');
            $pdo->exec('ALTER TABLE geo_ip_m RENAME TO geo_ip');
            $pdo->exec('ALTER INDEX geo_ip_m_from RENAME TO geo_ip_from');
        });
        $pdo->exec('ANALYZE geo_ip');
        return $n;
    }

    /** Compacte la table actuelle sans la retélécharger (php bin/radar geo:compact). */
    public static function compact(): array
    {
        $before = (int) Db::value('SELECT count(*) FROM geo_ip');
        if ($before === 0) {
            return ['avant' => 0, 'apres' => 0];
        }
        return ['avant' => $before, 'apres' => self::swapIn('geo_ip')];
    }

    private static function save(array $state): void
    {
        Db::run("INSERT INTO app_setting (key, value) VALUES ('geo_ip', CAST(? AS jsonb))
                 ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value", [json_encode($state)]);
    }
}
