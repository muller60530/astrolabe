-- Vue galaxie, radar et territoires : recherche des planètes par univers et galaxie.
CREATE INDEX IF NOT EXISTS planet_galaxy ON planet (universe_id, galaxy, system) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS planet_first_seen ON planet (universe_id, first_seen);
CREATE INDEX IF NOT EXISTS event_player_type ON event (player_id, type, created_at DESC);
