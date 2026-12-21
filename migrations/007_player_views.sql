-- « Les plus consultés » : nombre de visites des fiches joueur par jour (aucune donnée sur le visiteur).
CREATE TABLE IF NOT EXISTS player_view (
    player_id    BIGINT NOT NULL REFERENCES player(id) ON DELETE CASCADE,
    universe_id  INT NOT NULL,
    day          DATE NOT NULL,
    n            INT NOT NULL DEFAULT 0,
    PRIMARY KEY (player_id, day)
);
CREATE INDEX IF NOT EXISTS player_view_uni ON player_view (universe_id, day);
