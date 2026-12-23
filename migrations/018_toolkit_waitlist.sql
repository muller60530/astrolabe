-- Inscriptions en avant-première à la sortie de l'extension (page /toolkit), avec double confirmation par e-mail
CREATE TABLE IF NOT EXISTS waitlist (
    id              BIGSERIAL PRIMARY KEY,
    email           TEXT NOT NULL,
    browser         TEXT,
    universe        TEXT,
    lang            TEXT NOT NULL DEFAULT 'fr',
    token           TEXT NOT NULL UNIQUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    confirmed_at    TIMESTAMPTZ,
    unsubscribed_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS waitlist_email ON waitlist (lower(email));
