#!/bin/sh
# Réinitialise la base locale de test (jamais en production).
PGOPTIONS="-c client_min_messages=warning" PGPASSWORD=${DB_PASSWORD:-astro} psql -q -h ${DB_HOST:-127.0.0.1} -U ${DB_USER:-astro} ${DB_NAME:-astrolabe} -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"
php "$(dirname "$0")/../bin/radar" migrate
