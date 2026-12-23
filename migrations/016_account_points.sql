-- Répartition des points envoyée par l'extension (InfoCompte), un relevé par heure au plus
CREATE TABLE IF NOT EXISTS account_points (
    id          BIGSERIAL PRIMARY KEY,
    user_id     BIGINT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    universe_id INT NOT NULL REFERENCES universe(id) ON DELETE CASCADE,
    game_player_id BIGINT,
    taken_at    TIMESTAMPTZ NOT NULL,
    total       NUMERIC NOT NULL,
    data        JSONB NOT NULL
);
CREATE INDEX IF NOT EXISTS account_points_user ON account_points (user_id, universe_id, taken_at DESC);
