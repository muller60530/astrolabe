-- Informations du lobby Gameforge sur chaque univers (rafraîchies toutes les heures par le worker).
ALTER TABLE universe ADD COLUMN IF NOT EXISTS opened_at       TIMESTAMPTZ;
ALTER TABLE universe ADD COLUMN IF NOT EXISTS players_online  INT;
ALTER TABLE universe ADD COLUMN IF NOT EXISTS lobby_players   INT;
ALTER TABLE universe ADD COLUMN IF NOT EXISTS category        TEXT;
ALTER TABLE universe ADD COLUMN IF NOT EXISTS recommended     BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE universe ADD COLUMN IF NOT EXISTS signup_closed   BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE universe ADD COLUMN IF NOT EXISTS lobby_at        TIMESTAMPTZ;

-- Pays d'une adresse IP (base libre DB-IP « IP to Country Lite », CC BY 4.0), rechargée chaque mois.
-- Sert uniquement à choisir le pays affiché par défaut ; l'adresse du visiteur n'est jamais enregistrée.
CREATE TABLE IF NOT EXISTS geo_ip (
    ip_from  INET NOT NULL,
    ip_to    INET NOT NULL,
    cc       CHAR(2) NOT NULL
);
CREATE INDEX IF NOT EXISTS geo_ip_from ON geo_ip (ip_from);
