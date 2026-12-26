-- Journal : épaves récupérées par le dock spatial (vaisseaux perdus ramenés au dock après une attaque)
ALTER TABLE journal_entry DROP CONSTRAINT IF EXISTS journal_entry_kind_check;
ALTER TABLE journal_entry ADD CONSTRAINT journal_entry_kind_check CHECK (kind IN ('expedition', 'combat', 'debris', 'discovery', 'anomaly', 'wreck'));
