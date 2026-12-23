<?php
declare(strict_types=1);

namespace Radar\Service;

use Radar\Core\Config;
use Radar\Core\Db;

/**
 * Rétention des données et nettoyage, lancé toutes les heures par le worker.
 */
final class Maintenance
{
    public function run(): array
    {
        $days = Config::int('RETENTION_HOURLY_DAYS', 90);
        $out = [];
        $timescale = (bool) Db::value("SELECT count(*) FROM pg_extension WHERE extname = 'timescaledb'");
        if ($timescale) {
            Db::run("SELECT drop_chunks('score_hourly', older_than => now() - make_interval(days => ?))", [$days]);
            Db::run("SELECT drop_chunks('alliance_score_hourly', older_than => now() - make_interval(days => ?))", [$days * 2]);
            $out['hourly'] = 'drop_chunks';
        } else {
            $out['hourly'] = Db::run("DELETE FROM score_hourly WHERE ts < now() - make_interval(days => ?)", [$days])->rowCount();
            Db::run("DELETE FROM alliance_score_hourly WHERE ts < now() - make_interval(days => ?)", [$days * 2]);
        }
        $out['login_tokens'] = Db::run("DELETE FROM login_token WHERE expires_at < now() - interval '1 day'")->rowCount();
        $out['notifications'] = Db::run("DELETE FROM notification WHERE created_at < now() - interval '60 days'")->rowCount();
        $out['events'] = Db::run("DELETE FROM event WHERE created_at < now() - make_interval(days => ?)", [Config::int('RETENTION_EVENT_DAYS', 365)])->rowCount();
        Db::run('DELETE FROM rate_limit WHERE expires_at < now()');
        // Avant-première de l'extension : adresses jamais confirmées effacées après 7 jours
        $out['waitlist'] = Db::run("DELETE FROM waitlist WHERE confirmed_at IS NULL AND created_at < now() - interval '7 days'")->rowCount();
        // Liens de partage expirés depuis plus de 30 jours
        Db::run("DELETE FROM share_link WHERE expires_at < now() - interval '30 days'");
        Db::run("UPDATE space_target SET claimed_by = NULL, claimed_until = NULL WHERE claimed_until < now()");
        // Canaux push expirés : désactivés après 5 échecs consécutifs.
        Db::run(
            "UPDATE alert_channel c SET verified = FALSE WHERE c.type = 'webpush' AND c.verified AND
             (SELECT count(*) FROM (SELECT status FROM notification n WHERE n.channel_id = c.id ORDER BY created_at DESC LIMIT 5) x WHERE x.status = 'failed') = 5"
        );
        return $out;
    }
}
