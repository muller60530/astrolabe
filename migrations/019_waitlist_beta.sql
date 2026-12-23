-- Candidatures bêta-testeur (page /toolkit), validées par un administrateur
ALTER TABLE waitlist ADD COLUMN IF NOT EXISTS beta TEXT;            -- NULL : simple inscription ; pending | approved | rejected
ALTER TABLE waitlist ADD COLUMN IF NOT EXISTS game_name TEXT;
ALTER TABLE waitlist ADD COLUMN IF NOT EXISTS motivation TEXT;
ALTER TABLE waitlist ADD COLUMN IF NOT EXISTS beta_at TIMESTAMPTZ;   -- date de la décision
CREATE INDEX IF NOT EXISTS waitlist_beta ON waitlist (beta) WHERE beta IS NOT NULL;
