-- Langue de l'interface de chaque compte (alertes et e-mails dans sa langue)
ALTER TABLE app_user ADD COLUMN IF NOT EXISTS locale TEXT NOT NULL DEFAULT 'fr';
