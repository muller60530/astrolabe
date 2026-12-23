-- Liens de partage du suivi du compte : lecture seule, sans le journal détaillé, révocables
CREATE TABLE IF NOT EXISTS share_link (
    id          BIGSERIAL PRIMARY KEY,
    token       TEXT NOT NULL UNIQUE,
    user_id     BIGINT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    universe_id INT NOT NULL REFERENCES universe(id) ON DELETE CASCADE,
    kind        TEXT NOT NULL DEFAULT 'suivi',
    label       TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at  TIMESTAMPTZ,
    views       INT NOT NULL DEFAULT 0,
    last_view   TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS share_link_user ON share_link (user_id);
