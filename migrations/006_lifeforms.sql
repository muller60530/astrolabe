-- Classements des formes de vie (types 8 à 11 de highscore.xml).
DO $$
DECLARE t text; c text;
BEGIN
  FOREACH t IN ARRAY ARRAY['score_hourly', 'score_daily', 'alliance_score_hourly', 'alliance_score_daily', 'player_current', 'alliance_current'] LOOP
    FOREACH c IN ARRAY ARRAY['lifeform', 'lifeform_economy', 'lifeform_technology', 'lifeform_discoveries'] LOOP
      EXECUTE format('ALTER TABLE %I ADD COLUMN IF NOT EXISTS %I BIGINT', t, c);
      EXECUTE format('ALTER TABLE %I ADD COLUMN IF NOT EXISTS %I INT', t, 'r_' || c);
      IF t IN ('player_current', 'alliance_current') THEN
        EXECUTE format('ALTER TABLE %I ADD COLUMN IF NOT EXISTS %I BIGINT', t, 'd_' || c);
      END IF;
    END LOOP;
  END LOOP;
END $$;
-- Classement mondial (tous univers suivis) : tri par points.
CREATE INDEX IF NOT EXISTS player_current_total ON player_current (total DESC);
