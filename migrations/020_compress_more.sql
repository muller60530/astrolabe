-- Place disque (TimescaleDB seulement ; sans l'extension, rien ne change), sans perte de vitesse :
-- les seuils laissent non compressé tout ce que le site relit couramment (72 h d'historique horaire
-- pour les écarts sur 24 h et la référence du collecteur, 30 jours d'historique journalier pour les périodes).
-- Les lectures plus anciennes (fiches, premier relevé) se font joueur par joueur, que la compression
-- par joueur (segmentby) sert directement.
--  - historique horaire compressé après 3 jours au lieu de 7 ;
--  - historiques journaliers (joueurs, alliances) passés en hypertables, compressés après 35 jours.
--    Un joueur inactif garde la même ligne jour après jour : la compression les réduit à presque rien.
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'timescaledb') THEN
        RAISE NOTICE 'TimescaleDB absent : compression non modifiée';
        RETURN;
    END IF;

    PERFORM remove_compression_policy('score_hourly', if_exists => true);
    PERFORM add_compression_policy('score_hourly', interval '3 days');
    PERFORM remove_compression_policy('alliance_score_hourly', if_exists => true);
    PERFORM add_compression_policy('alliance_score_hourly', interval '7 days');

    IF NOT EXISTS (SELECT 1 FROM timescaledb_information.hypertables WHERE hypertable_name = 'score_daily') THEN
        PERFORM create_hypertable('score_daily', 'day', chunk_time_interval => interval '30 days', migrate_data => true);
        ALTER TABLE score_daily SET (timescaledb.compress, timescaledb.compress_segmentby = 'player_id', timescaledb.compress_orderby = 'day DESC');
        PERFORM add_compression_policy('score_daily', interval '35 days');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM timescaledb_information.hypertables WHERE hypertable_name = 'alliance_score_daily') THEN
        PERFORM create_hypertable('alliance_score_daily', 'day', chunk_time_interval => interval '90 days', migrate_data => true);
        ALTER TABLE alliance_score_daily SET (timescaledb.compress, timescaledb.compress_segmentby = 'alliance_id', timescaledb.compress_orderby = 'day DESC');
        PERFORM add_compression_policy('alliance_score_daily', interval '35 days');
    END IF;
EXCEPTION WHEN OTHERS THEN
    -- Ne jamais bloquer le démarrage du site pour une optimisation : on garde l'état précédent.
    RAISE WARNING 'Compression supplémentaire non appliquée : %', SQLERRM;
END $$;
