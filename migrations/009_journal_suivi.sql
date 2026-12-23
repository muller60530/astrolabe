-- Suivi du compte : le journal envoyé par l'extension porte l'identifiant du joueur dans le jeu,
-- pour relier combats, recyclages et expéditions à la progression de ses points.
ALTER TABLE journal_entry ADD COLUMN IF NOT EXISTS game_player_id BIGINT;
CREATE INDEX IF NOT EXISTS journal_user_kind ON journal_entry (user_id, kind, happened_at DESC);
