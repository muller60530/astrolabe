-- Compte de jeu relié à un compte Radar Galactique (par univers) : seul ce joueur peut mettre à jour ses planètes
-- depuis l'extension. Fixé au premier envoi ; un autre identifiant est refusé ensuite.
CREATE TABLE IF NOT EXISTS account_link (
    user_id        BIGINT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    universe_id    INT NOT NULL REFERENCES universe(id) ON DELETE CASCADE,
    game_player_id BIGINT NOT NULL,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, universe_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS account_link_player ON account_link (universe_id, game_player_id);
-- Planète mise à jour par l'extension (liste des planètes du joueur) : plus récente que l'API publique,
-- qui n'est rafraîchie qu'une fois par semaine ; le collecteur ne la remplace pas pendant 8 jours.
ALTER TABLE planet ADD COLUMN IF NOT EXISTS ext_seen_at TIMESTAMPTZ;
