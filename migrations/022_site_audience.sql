-- Mesure d'audience du site, anonyme et sans cookie (exemptée de consentement selon les critères de la CNIL) :
-- aucune adresse IP ni identifiant de navigateur n'est stocké. Un visiteur unique est une empreinte
-- sha256(sel du jour | IP | navigateur) tronquée, dont le sel est tiré au hasard chaque jour puis effacé :
-- on ne peut ni retrouver l'IP, ni relier deux jours entre eux.
CREATE TABLE IF NOT EXISTS site_salt (
    day   DATE PRIMARY KEY,
    salt  BYTEA NOT NULL
);

-- Pages vues par jour et par page (adresse ramenée à son modèle : /joueur/:id, /partage/:id…)
CREATE TABLE IF NOT EXISTS site_hit (
    day    DATE NOT NULL,
    path   TEXT NOT NULL,
    views  INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (day, path)
);

-- Visiteurs uniques du jour (empreinte non réversible), compte connecté éventuel, appareil, pages vues
CREATE TABLE IF NOT EXISTS site_visitor (
    day      DATE NOT NULL,
    vh       BYTEA NOT NULL,
    user_id  BIGINT,
    mobile   BOOLEAN NOT NULL DEFAULT FALSE,
    views    INTEGER NOT NULL DEFAULT 1,
    PRIMARY KEY (day, vh)
);
CREATE INDEX IF NOT EXISTS site_visitor_user ON site_visitor (day, user_id) WHERE user_id IS NOT NULL;

-- Sites d'où viennent les visiteurs (nom de domaine seulement)
CREATE TABLE IF NOT EXISTS site_referrer (
    day   DATE NOT NULL,
    host  TEXT NOT NULL,
    n     INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (day, host)
);
