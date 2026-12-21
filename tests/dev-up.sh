#!/bin/sh
# Démarre PostgreSQL et le serveur PHP de développement s'ils sont arrêtés.
service postgresql status >/dev/null 2>&1 || service postgresql start >/dev/null 2>&1
sleep 1
pgrep -f "php -S 127.0.0.1:8080" >/dev/null || (cd "$(dirname "$0")/.." && php -S 127.0.0.1:8080 -t public tests/dev-router.php > /tmp/php-server.log 2>&1 &)
sleep 1
