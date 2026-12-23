-- Suivi des bugs de la bêta : signalements des bêta-testeurs, échanges, captures d'écran
ALTER TABLE app_user ADD COLUMN IF NOT EXISTS beta_tester BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS bug_report (
    id          BIGSERIAL PRIMARY KEY,
    user_id     BIGINT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    kind        TEXT NOT NULL DEFAULT 'bug',          -- bug | suggestion | question
    area        TEXT NOT NULL DEFAULT 'autre',
    severity    TEXT NOT NULL DEFAULT 'genant',       -- bloquant | genant | mineur
    status      TEXT NOT NULL DEFAULT 'nouveau',      -- nouveau | confirme | en_cours | corrige | ferme | rejete | doublon
    title       TEXT NOT NULL,
    body        TEXT NOT NULL,
    steps       TEXT,
    version     TEXT,
    browser     TEXT,
    page_url    TEXT,
    fixed_in    TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS bug_report_user ON bug_report (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS bug_report_status ON bug_report (status, updated_at DESC);

CREATE TABLE IF NOT EXISTS bug_comment (
    id          BIGSERIAL PRIMARY KEY,
    report_id   BIGINT NOT NULL REFERENCES bug_report(id) ON DELETE CASCADE,
    user_id     BIGINT REFERENCES app_user(id) ON DELETE SET NULL,
    is_admin    BOOLEAN NOT NULL DEFAULT FALSE,
    body        TEXT NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS bug_comment_report ON bug_comment (report_id, created_at);

CREATE TABLE IF NOT EXISTS bug_file (
    id          BIGSERIAL PRIMARY KEY,
    report_id   BIGINT NOT NULL REFERENCES bug_report(id) ON DELETE CASCADE,
    comment_id  BIGINT REFERENCES bug_comment(id) ON DELETE CASCADE,
    mime        TEXT NOT NULL,
    size        INT NOT NULL,
    data        BYTEA NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS bug_file_report ON bug_file (report_id);

-- Les candidats déjà acceptés qui ont un compte deviennent bêta-testeurs
UPDATE app_user u SET beta_tester = TRUE FROM waitlist w
 WHERE w.beta = 'approved' AND u.email IS NOT NULL AND lower(u.email) = lower(w.email);
