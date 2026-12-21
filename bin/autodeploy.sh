#!/bin/sh
# Mise à jour automatique du serveur : récupère les nouveaux commits de main
# et reconstruit les conteneurs seulement s'il y a du nouveau.
# Lancé toutes les 5 minutes par cron (voir docs/DEPLOIEMENT.md).
# Le dépôt est lu avec la clé de déploiement en lecture seule : rien n'est jamais écrit sur GitHub.
set -eu
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
cd "$(dirname "$0")/.."

# Un seul déploiement à la fois.
exec 9>/tmp/radargalactique-deploy.lock
flock -n 9 || exit 0

git fetch -q origin main
[ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] && exit 0

echo "$(date '+%F %T') nouvelle version $(git rev-parse --short origin/main) : $(git log -1 --format=%s origin/main)"
git merge --ff-only -q origin/main
# Le worker applique les migrations et nettoie les valeurs aberrantes à son démarrage.
docker compose up -d --build --remove-orphans
docker image prune -f >/dev/null 2>&1 || true
echo "$(date '+%F %T') en ligne"
