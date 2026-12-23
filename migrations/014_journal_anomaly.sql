-- Récompenses d'anomalie livrées (missions Orion) dans le journal du compte.
ALTER TABLE journal_entry DROP CONSTRAINT IF EXISTS journal_entry_kind_check;
ALTER TABLE journal_entry ADD CONSTRAINT journal_entry_kind_check CHECK (kind IN ('expedition', 'combat', 'debris', 'discovery', 'anomaly'));
