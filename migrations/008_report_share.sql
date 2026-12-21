-- Partage des combats convertis : propriétaire anonyme (jeton), image d'aperçu, design, vues.
ALTER TABLE report ADD COLUMN IF NOT EXISTS owner_hash TEXT;
ALTER TABLE report ADD COLUMN IF NOT EXISTS image BYTEA;
ALTER TABLE report ADD COLUMN IF NOT EXISTS skin TEXT;
ALTER TABLE report ADD COLUMN IF NOT EXISTS views INT NOT NULL DEFAULT 0;

-- Rapports lus avec une clé API (cr-, rr-, sr-, mr-) : immuables, donc gardés une fois pour toutes.
CREATE TABLE IF NOT EXISTS report_api_cache (
    api_key     TEXT PRIMARY KEY,
    kind        TEXT NOT NULL,
    data        JSONB NOT NULL,
    fetched_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
