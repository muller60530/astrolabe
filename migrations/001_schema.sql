-- Radar Galactique : schéma initial (PostgreSQL 16+, TimescaleDB facultatif)

DO $$ BEGIN
    CREATE EXTENSION IF NOT EXISTS pg_trgm;
EXCEPTION WHEN OTHERS THEN RAISE NOTICE 'pg_trgm indisponible : recherche sans index trigramme';
END $$;

-- Univers -----------------------------------------------------------------
CREATE TABLE universe (
    id                    SERIAL PRIMARY KEY,
    community             TEXT NOT NULL,              -- fr, de, en…
    number                INT NOT NULL,               -- 166
    host                  TEXT NOT NULL UNIQUE,       -- s166-fr.ogame.gameforge.com
    name                  TEXT NOT NULL DEFAULT '',
    language              TEXT,
    timezone              TEXT,
    speed                 INT NOT NULL DEFAULT 1,
    speed_fleet_peaceful  INT NOT NULL DEFAULT 1,
    speed_fleet_war       INT NOT NULL DEFAULT 1,
    speed_fleet_holding   INT NOT NULL DEFAULT 1,
    galaxies              INT NOT NULL DEFAULT 9,
    systems               INT NOT NULL DEFAULT 499,
    donut_galaxy          BOOLEAN NOT NULL DEFAULT TRUE,
    donut_system          BOOLEAN NOT NULL DEFAULT TRUE,
    debris_factor         NUMERIC(5,3) NOT NULL DEFAULT 0.3,
    debris_factor_def     NUMERIC(5,3) NOT NULL DEFAULT 0,
    deut_save_factor      NUMERIC(5,3) NOT NULL DEFAULT 1,
    top_score             BIGINT,
    settings              JSONB NOT NULL DEFAULT '{}'::jsonb,
    active                BOOLEAN NOT NULL DEFAULT TRUE,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (community, number)
);

-- Suivi des fichiers de l'API par univers (requêtes conditionnelles)
CREATE TABLE fetch_state (
    universe_id     INT NOT NULL REFERENCES universe(id) ON DELETE CASCADE,
    file            TEXT NOT NULL,
    api_timestamp   BIGINT,
    last_modified   TEXT,
    etag            TEXT,
    last_fetch      TIMESTAMPTZ,
    last_status     INT,
    last_error      TEXT,
    PRIMARY KEY (universe_id, file)
);

-- Alliances et joueurs -----------------------------------------------------
CREATE TABLE alliance (
    id              BIGSERIAL PRIMARY KEY,
    universe_id     INT NOT NULL REFERENCES universe(id) ON DELETE CASCADE,
    game_id         BIGINT NOT NULL,
    name            TEXT NOT NULL,
    tag             TEXT NOT NULL,
    founder_game_id BIGINT,
    found_date      TIMESTAMPTZ,
    homepage        TEXT,
    logo            TEXT,
    open            BOOLEAN,
    member_count    INT NOT NULL DEFAULT 0,
    first_seen      TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_seen       TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at      TIMESTAMPTZ,
    UNIQUE (universe_id, game_id)
);

CREATE TABLE player (
    id              BIGSERIAL PRIMARY KEY,
    universe_id     INT NOT NULL REFERENCES universe(id) ON DELETE CASCADE,
    game_id         BIGINT NOT NULL,
    name            TEXT NOT NULL,
    status          TEXT NOT NULL DEFAULT '',
    alliance_id     BIGINT REFERENCES alliance(id) ON DELETE SET NULL,
    first_seen      TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_seen       TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at      TIMESTAMPTZ,
    UNIQUE (universe_id, game_id)
);
CREATE INDEX player_alliance_idx ON player (alliance_id);
CREATE INDEX player_name_idx ON player (universe_id, lower(name));
DO $$ BEGIN
    CREATE INDEX player_name_trgm ON player USING gin (lower(name) gin_trgm_ops);
    CREATE INDEX alliance_trgm ON alliance USING gin ((lower(name) || ' ' || lower(tag)) gin_trgm_ops);
EXCEPTION WHEN OTHERS THEN RAISE NOTICE 'index trigramme non créé';
END $$;

CREATE TABLE name_history (
    id          BIGSERIAL PRIMARY KEY,
    player_id   BIGINT NOT NULL REFERENCES player(id) ON DELETE CASCADE,
    old_name    TEXT NOT NULL,
    new_name    TEXT NOT NULL,
    changed_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX name_history_player ON name_history (player_id, changed_at DESC);
DO $$ BEGIN
    CREATE INDEX name_history_trgm ON name_history USING gin (lower(old_name) gin_trgm_ops);
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

CREATE TABLE membership_history (
    id            BIGSERIAL PRIMARY KEY,
    player_id     BIGINT NOT NULL REFERENCES player(id) ON DELETE CASCADE,
    alliance_id   BIGINT REFERENCES alliance(id) ON DELETE SET NULL,
    alliance_tag  TEXT,
    alliance_name TEXT,
    joined_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    left_at       TIMESTAMPTZ
);
CREATE INDEX membership_player ON membership_history (player_id, joined_at DESC);

-- Planètes et lunes --------------------------------------------------------
CREATE TABLE planet (
    id            BIGSERIAL PRIMARY KEY,
    universe_id   INT NOT NULL REFERENCES universe(id) ON DELETE CASCADE,
    game_id       BIGINT NOT NULL,
    player_id     BIGINT REFERENCES player(id) ON DELETE CASCADE,
    name          TEXT NOT NULL DEFAULT '',
    galaxy        SMALLINT NOT NULL,
    system        SMALLINT NOT NULL,
    position      SMALLINT NOT NULL,
    moon_game_id  BIGINT,
    moon_name     TEXT,
    moon_size     INT,
    first_seen    TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_seen     TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at    TIMESTAMPTZ,
    UNIQUE (universe_id, game_id)
);
CREATE INDEX planet_coords ON planet (universe_id, galaxy, system, position) WHERE deleted_at IS NULL;
CREATE INDEX planet_player ON planet (player_id) WHERE deleted_at IS NULL;

-- Scores -------------------------------------------------------------------
-- Une ligne par joueur et par relevé, écrite seulement si un score a changé.
CREATE TABLE score_hourly (
    player_id           BIGINT NOT NULL,
    ts                  TIMESTAMPTZ NOT NULL,
    total               BIGINT,
    economy             BIGINT,
    research            BIGINT,
    military            BIGINT,
    military_lost       BIGINT,
    military_built      BIGINT,
    military_destroyed  BIGINT,
    honor               BIGINT,
    ships               BIGINT,
    r_total             INT,
    r_economy           INT,
    r_research          INT,
    r_military          INT,
    r_military_lost     INT,
    r_military_built    INT,
    r_military_destroyed INT,
    r_honor             INT,
    PRIMARY KEY (player_id, ts)
);

CREATE TABLE score_daily (LIKE score_hourly INCLUDING DEFAULTS);
ALTER TABLE score_daily DROP COLUMN ts;
ALTER TABLE score_daily ADD COLUMN day DATE NOT NULL;
ALTER TABLE score_daily ADD PRIMARY KEY (player_id, day);

CREATE TABLE alliance_score_hourly (LIKE score_hourly INCLUDING DEFAULTS);
ALTER TABLE alliance_score_hourly RENAME COLUMN player_id TO alliance_id;
ALTER TABLE alliance_score_hourly ADD PRIMARY KEY (alliance_id, ts);

CREATE TABLE alliance_score_daily (LIKE score_daily INCLUDING DEFAULTS);
ALTER TABLE alliance_score_daily RENAME COLUMN player_id TO alliance_id;
ALTER TABLE alliance_score_daily ADD PRIMARY KEY (alliance_id, day);

-- Dernier état connu, pour des classements rapides
CREATE TABLE player_current (
    player_id     BIGINT PRIMARY KEY REFERENCES player(id) ON DELETE CASCADE,
    universe_id   INT NOT NULL,
    ts            TIMESTAMPTZ NOT NULL,
    total BIGINT, economy BIGINT, research BIGINT, military BIGINT,
    military_lost BIGINT, military_built BIGINT, military_destroyed BIGINT, honor BIGINT, ships BIGINT,
    r_total INT, r_economy INT, r_research INT, r_military INT,
    r_military_lost INT, r_military_built INT, r_military_destroyed INT, r_honor INT,
    d_total BIGINT, d_economy BIGINT, d_research BIGINT, d_military BIGINT,
    d_military_lost BIGINT, d_military_built BIGINT, d_military_destroyed BIGINT, d_honor BIGINT
);
CREATE INDEX player_current_rank ON player_current (universe_id, r_total);

CREATE TABLE alliance_current (
    alliance_id   BIGINT PRIMARY KEY REFERENCES alliance(id) ON DELETE CASCADE,
    universe_id   INT NOT NULL,
    ts            TIMESTAMPTZ NOT NULL,
    total BIGINT, economy BIGINT, research BIGINT, military BIGINT,
    military_lost BIGINT, military_built BIGINT, military_destroyed BIGINT, honor BIGINT, ships BIGINT,
    r_total INT, r_economy INT, r_research INT, r_military INT,
    r_military_lost INT, r_military_built INT, r_military_destroyed INT, r_honor INT,
    d_total BIGINT, d_economy BIGINT, d_research BIGINT, d_military BIGINT,
    d_military_lost BIGINT, d_military_built BIGINT, d_military_destroyed BIGINT, d_honor BIGINT
);
CREATE INDEX alliance_current_rank ON alliance_current (universe_id, r_total);

-- Événements ---------------------------------------------------------------
CREATE TABLE event (
    id            BIGSERIAL PRIMARY KEY,
    universe_id   INT NOT NULL REFERENCES universe(id) ON DELETE CASCADE,
    type          TEXT NOT NULL,
    player_id     BIGINT REFERENCES player(id) ON DELETE CASCADE,
    alliance_id   BIGINT REFERENCES alliance(id) ON DELETE CASCADE,
    planet_id     BIGINT REFERENCES planet(id) ON DELETE SET NULL,
    data          JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX event_universe ON event (universe_id, created_at DESC);
CREATE INDEX event_player ON event (player_id, created_at DESC);
CREATE INDEX event_alliance ON event (alliance_id, created_at DESC);
CREATE INDEX event_type ON event (universe_id, type, created_at DESC);

-- Comptes ------------------------------------------------------------------
CREATE TABLE app_user (
    id            BIGSERIAL PRIMARY KEY,
    email         TEXT UNIQUE,
    discord_id    TEXT UNIQUE,
    display_name  TEXT NOT NULL DEFAULT '',
    is_admin      BOOLEAN NOT NULL DEFAULT FALSE,
    supporter     BOOLEAN NOT NULL DEFAULT FALSE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_login    TIMESTAMPTZ
);

CREATE TABLE login_token (
    id          BIGSERIAL PRIMARY KEY,
    email       TEXT NOT NULL,
    token_hash  TEXT NOT NULL UNIQUE,
    expires_at  TIMESTAMPTZ NOT NULL,
    used_at     TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE api_token (
    id          BIGSERIAL PRIMARY KEY,
    user_id     BIGINT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    name        TEXT NOT NULL,
    token_hash  TEXT NOT NULL UNIQUE,
    prefix      TEXT NOT NULL,
    last_used   TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Alertes ------------------------------------------------------------------
CREATE TABLE alert_channel (
    id          BIGSERIAL PRIMARY KEY,
    user_id     BIGINT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    type        TEXT NOT NULL CHECK (type IN ('discord', 'telegram', 'email', 'webpush')),
    label       TEXT NOT NULL DEFAULT '',
    config      JSONB NOT NULL DEFAULT '{}'::jsonb,
    verified    BOOLEAN NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX alert_channel_user ON alert_channel (user_id);

CREATE TABLE watch (
    id            BIGSERIAL PRIMARY KEY,
    user_id       BIGINT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    universe_id   INT NOT NULL REFERENCES universe(id) ON DELETE CASCADE,
    player_id     BIGINT REFERENCES player(id) ON DELETE CASCADE,
    alliance_id   BIGINT REFERENCES alliance(id) ON DELETE CASCADE,
    event_types   TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK ((player_id IS NULL) <> (alliance_id IS NULL))
);
CREATE UNIQUE INDEX watch_user_player ON watch (user_id, player_id) WHERE player_id IS NOT NULL;
CREATE UNIQUE INDEX watch_user_alliance ON watch (user_id, alliance_id) WHERE alliance_id IS NOT NULL;
CREATE INDEX watch_player ON watch (player_id);
CREATE INDEX watch_alliance ON watch (alliance_id);

CREATE TABLE notification (
    id          BIGSERIAL PRIMARY KEY,
    user_id     BIGINT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    event_id    BIGINT NOT NULL REFERENCES event(id) ON DELETE CASCADE,
    channel_id  BIGINT REFERENCES alert_channel(id) ON DELETE CASCADE,
    status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
    attempts    INT NOT NULL DEFAULT 0,
    last_error  TEXT,
    seen        BOOLEAN NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    sent_at     TIMESTAMPTZ
);
CREATE UNIQUE INDEX notification_unique ON notification (event_id, user_id, COALESCE(channel_id, 0));
CREATE INDEX notification_pending ON notification (status, created_at) WHERE status = 'pending';
CREATE INDEX notification_user ON notification (user_id, created_at DESC);

-- Espaces alliance (V3) ----------------------------------------------------
CREATE TABLE space (
    id               BIGSERIAL PRIMARY KEY,
    universe_id      INT NOT NULL REFERENCES universe(id) ON DELETE CASCADE,
    alliance_id      BIGINT REFERENCES alliance(id) ON DELETE SET NULL,
    name             TEXT NOT NULL,
    invite_code      TEXT NOT NULL UNIQUE,
    owner_id         BIGINT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    discord_webhook  TEXT,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE space_member (
    space_id   BIGINT NOT NULL REFERENCES space(id) ON DELETE CASCADE,
    user_id    BIGINT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    role       TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member')),
    game_name  TEXT,
    joined_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (space_id, user_id)
);

CREATE TABLE space_target (
    id             BIGSERIAL PRIMARY KEY,
    space_id       BIGINT NOT NULL REFERENCES space(id) ON DELETE CASCADE,
    galaxy         SMALLINT NOT NULL,
    system         SMALLINT NOT NULL,
    position       SMALLINT NOT NULL,
    is_moon        BOOLEAN NOT NULL DEFAULT FALSE,
    target_name    TEXT,
    note           TEXT,
    loot           BIGINT,
    report         JSONB,
    spied_at       TIMESTAMPTZ,
    claimed_by     BIGINT REFERENCES app_user(id) ON DELETE SET NULL,
    claimed_until  TIMESTAMPTZ,
    created_by     BIGINT REFERENCES app_user(id) ON DELETE SET NULL,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (space_id, galaxy, system, position, is_moon)
);

CREATE TABLE space_objective (
    id           BIGSERIAL PRIMARY KEY,
    space_id     BIGINT NOT NULL REFERENCES space(id) ON DELETE CASCADE,
    title        TEXT NOT NULL,
    metric       TEXT NOT NULL CHECK (metric IN ('total', 'economy', 'research', 'military', 'members')),
    start_value  BIGINT,
    target_value BIGINT NOT NULL,
    deadline     DATE,
    done         BOOLEAN NOT NULL DEFAULT FALSE,
    created_by   BIGINT REFERENCES app_user(id) ON DELETE SET NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Rapports partagés --------------------------------------------------------
CREATE TABLE report (
    id           BIGSERIAL PRIMARY KEY,
    public_id    TEXT NOT NULL UNIQUE,
    universe_id  INT REFERENCES universe(id) ON DELETE SET NULL,
    kind         TEXT NOT NULL CHECK (kind IN ('spy', 'combat', 'expedition', 'recycle', 'simulation')),
    title        TEXT NOT NULL DEFAULT '',
    api_key      TEXT,
    data         JSONB NOT NULL,
    is_public    BOOLEAN NOT NULL DEFAULT TRUE,
    space_id     BIGINT REFERENCES space(id) ON DELETE CASCADE,
    created_by   BIGINT REFERENCES app_user(id) ON DELETE SET NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX report_public ON report (created_at DESC) WHERE is_public;

-- Journal personnel synchronisé par l'extension -----------------------------
CREATE TABLE journal_entry (
    id           BIGSERIAL PRIMARY KEY,
    user_id      BIGINT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    universe_id  INT REFERENCES universe(id) ON DELETE SET NULL,
    client_id    TEXT NOT NULL,
    kind         TEXT NOT NULL CHECK (kind IN ('expedition', 'combat', 'debris')),
    happened_at  TIMESTAMPTZ NOT NULL,
    data         JSONB NOT NULL,
    UNIQUE (user_id, client_id)
);
CREATE INDEX journal_user ON journal_entry (user_id, happened_at DESC);

-- Technique ----------------------------------------------------------------
CREATE TABLE rate_limit (
    key         TEXT PRIMARY KEY,
    hits        INT NOT NULL,
    expires_at  TIMESTAMPTZ NOT NULL
);

CREATE TABLE app_setting (
    key    TEXT PRIMARY KEY,
    value  JSONB NOT NULL
);

-- TimescaleDB : hypertables et compression si l'extension est disponible
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'timescaledb') THEN
        CREATE EXTENSION IF NOT EXISTS timescaledb;
        PERFORM create_hypertable('score_hourly', 'ts', chunk_time_interval => interval '7 days', migrate_data => true);
        PERFORM create_hypertable('alliance_score_hourly', 'ts', chunk_time_interval => interval '30 days', migrate_data => true);
        ALTER TABLE score_hourly SET (timescaledb.compress, timescaledb.compress_segmentby = 'player_id', timescaledb.compress_orderby = 'ts DESC');
        PERFORM add_compression_policy('score_hourly', interval '7 days');
        ALTER TABLE alliance_score_hourly SET (timescaledb.compress, timescaledb.compress_segmentby = 'alliance_id', timescaledb.compress_orderby = 'ts DESC');
        PERFORM add_compression_policy('alliance_score_hourly', interval '30 days');
    END IF;
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'TimescaleDB non activé (%), tables PostgreSQL classiques', SQLERRM;
END $$;
