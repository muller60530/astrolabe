-- Données complètes de chaque rapport (attributs data-raw-* du jeu, texte du message) : servent au détail
-- des gains et pertes (vaisseaux par type, ressources, expérience des formes de vie), recalculable à tout moment.
ALTER TABLE journal_entry ADD COLUMN IF NOT EXISTS raw JSONB;
