-- Systèmes relevés par l'extension pendant la navigation en galaxie : trace de qui a vu quoi et quand.
CREATE TABLE IF NOT EXISTS galaxy_obs (
    universe_id  INT NOT NULL REFERENCES universe(id) ON DELETE CASCADE,
    galaxy       SMALLINT NOT NULL,
    system       SMALLINT NOT NULL,
    user_id      BIGINT REFERENCES app_user(id) ON DELETE SET NULL,
    seen_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    planets      INT NOT NULL DEFAULT 0,
    PRIMARY KEY (universe_id, galaxy, system)
);
