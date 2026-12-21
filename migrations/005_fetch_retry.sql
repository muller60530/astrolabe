-- Erreurs du serveur du jeu (503…) : nouvel essai progressif et date du dernier succès.
ALTER TABLE fetch_state ADD COLUMN IF NOT EXISTS fail_count INT NOT NULL DEFAULT 0;
ALTER TABLE fetch_state ADD COLUMN IF NOT EXISTS last_ok TIMESTAMPTZ;
ALTER TABLE fetch_state ADD COLUMN IF NOT EXISTS retry_after INT;
UPDATE fetch_state SET last_ok = last_fetch WHERE last_error IS NULL AND last_ok IS NULL;
