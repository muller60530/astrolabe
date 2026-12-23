# Déploiement sur le VPS (Debian 13, à côté de Vigie)

Radar Galactique tourne dans sa propre pile Docker : réseau privé, base PostgreSQL séparée, limites de processeur et de mémoire. Il n'écoute que sur `127.0.0.1:8088` ; le proxy déjà en place pour Vigie (Nginx ou Caddy) relaie le domaine vers ce port. Vigie n'est jamais touché.

Consommation prévue : environ 3,5 vCPU et 3,8 Go de mémoire au maximum, en limites (`compose.yaml`). Sur un KVM 2 (2 vCPU, 8 Go), commencer par les univers FR ; au-delà de 20 à 30 univers, prévoir un serveur dédié.

## 1. DNS

Dans la zone DNS de `radargalactique.com` chez Hostinger :

| Type | Nom | Valeur |
| --- | --- | --- |
| A | @ | adresse IPv4 du VPS |
| A | www | adresse IPv4 du VPS |
| AAAA | @ et www | adresse IPv6 du VPS (si disponible) |

## 2. Docker

```sh
docker --version && docker compose version
# si absent :
curl -fsSL https://get.docker.com | sh
```

## 3. Code et configuration

```sh
sudo mkdir -p /opt/radargalactique && sudo chown $USER /opt/radargalactique
git clone git@github.com:muller60530/astrolabe.git /opt/radargalactique
cd /opt/radargalactique
cp .env.example .env
chmod 600 .env
nano .env        # DB_PASSWORD (long et aléatoire), SMTP_*, MAIL_FROM, CONTACT_EMAIL
```

Mot de passe de base aléatoire : `openssl rand -base64 32`.

## 4. Lancement

```sh
docker compose up -d --build
docker compose logs -f worker          # « Migrations appliquées » puis « worker démarré »
curl -I http://127.0.0.1:8088/         # HTTP/1.1 200
```

## 5. Proxy et HTTPS

**Nginx sur l'hôte** (cas le plus probable avec Vigie) :

```sh
sudo cp docker/host/nginx-radargalactique.conf /etc/nginx/sites-available/radargalactique.conf
sudo ln -s /etc/nginx/sites-available/radargalactique.conf /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d radargalactique.com -d www.radargalactique.com
```

**Caddy sur l'hôte** : ajouter le bloc de `docker/host/Caddyfile.snippet` au Caddyfile puis `sudo systemctl reload caddy`.

## 6. Univers à suivre

```sh
docker compose exec worker php bin/radar universe:add s166-fr.ogame.gameforge.com
# ou tous les univers d'une communauté, à partir d'un de ses serveurs :
docker compose exec worker php bin/radar universe:discover s166-fr.ogame.gameforge.com
docker compose exec worker php bin/radar universe:list
```

La première collecte complète prend quelques minutes par univers. Les écarts sur 24 h et les courbes apparaissent après une journée.

## 7. Compte administrateur

Se connecter une fois sur le site avec son adresse, puis :

```sh
docker compose exec worker php bin/radar user:admin ton@adresse.fr
```

## 8. Services facultatifs

**Push web (notifications du navigateur)**

```sh
docker compose run --rm worker php bin/radar vapid     # copier les deux lignes dans .env
docker compose up -d
```

**Discord** — https://discord.com/developers/applications › New Application :
- OAuth2 : ajouter la redirection `https://radargalactique.com/connexion/discord/retour` ; copier Client ID et Client Secret dans `.env`.
- General Information : copier la Public Key dans `DISCORD_PUBLIC_KEY` ; Interactions Endpoint URL = `https://radargalactique.com/discord/interactions`.
- Bot : copier le jeton dans `DISCORD_BOT_TOKEN`, puis `docker compose up -d` et `docker compose exec worker php bin/radar discord:register`.
- Lien d'invitation du bot : OAuth2 › URL Generator › scope `applications.commands`.

**Telegram** — créer un bot avec @BotFather, renseigner `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` et un `TELEGRAM_WEBHOOK_SECRET` aléatoire, puis :

```sh
curl "https://api.telegram.org/bot<JETON>/setWebhook?url=https://radargalactique.com/telegram/webhook&secret_token=<SECRET>"
```

## 9. Sauvegardes

```sh
# tous les jours à 4 h 10 (crontab -e)
10 4 * * * cd /opt/radargalactique && docker compose exec -T db pg_dump -U radar -Fc radar > /var/backups/radar-$(date +\%u).dump
```

Garder une copie hors du serveur. Restauration : `docker compose exec -T db pg_restore -U radar -d radar --clean < fichier.dump`.

## 10. Mises à jour

```sh
cd /opt/radargalactique && git pull && docker compose up -d --build
```

Les migrations SQL s'appliquent au redémarrage du worker.

## Surveillance

- Page publique `https://radargalactique.com/statut` : dernière collecte par univers et erreurs.
- `docker compose logs --since 1h worker` : journal JSON de la collecte et des envois.
- `docker stats` : consommation des conteneurs.

## Avant l'ouverture au public

- [ ] Contacter Gameforge (support ou équipe communautaire FR) pour présenter le site et l'extension.
- [ ] Vérifier les rythmes de publication des fichiers de l'API sur un univers réel (page Statut).
- [ ] Remplacer `LICENSE` par le texte intégral de l'AGPL-3.0 si le dépôt devient public.
- [ ] Renseigner l'adresse de contact des mentions (`CONTACT_EMAIL`).

## Mise à jour automatique

Le serveur vérifie GitHub toutes les 5 minutes. S'il y a un nouveau commit sur `main`, il le récupère et reconstruit les conteneurs ; sinon il ne fait rien.
Au redémarrage, le worker applique les migrations puis nettoie les valeurs de score aberrantes.

Installation, une seule fois :

    chmod +x ~/radargalactique/bin/autodeploy.sh
    (crontab -l 2>/dev/null | grep -v autodeploy; echo "*/5 * * * * $HOME/radargalactique/bin/autodeploy.sh >> $HOME/radargalactique-deploy.log 2>&1") | crontab -

Suivre les mises à jour : `tail -f ~/radargalactique-deploy.log`
Couper la mise à jour automatique : `crontab -l | grep -v autodeploy | crontab -`

## Incident du 23/12/2026 : 502 après une suite de déploiements
Après la reconstruction du conteneur PHP, Nginx gardait son ancienne adresse IP (résolue une seule fois au démarrage). Correctif : `resolver 127.0.0.11` + `fastcgi_pass $php_upstream` dans docker/nginx/default.conf ; l'étiquette `radargalactique.nginx-conf` de compose.yaml force la recréation de Nginx quand sa configuration change. En dépannage manuel : `docker compose restart web`.

## Place disque (23/12/2026)
- Admin › Stockage (ou `php bin/radar db:size`) : taille par table, lignes, lignes mortes ; pour les historiques TimescaleDB, morceaux compressés et gain.
- Migration 020 (validée par Stéphane) : historique horaire compressé après 3 jours (au lieu de 7), alliances après 7 jours ; historiques journaliers (`score_daily`, `alliance_score_daily`) passés en hypertables compressées après 35 jours. Seuils choisis pour que les lectures courantes (72 h d'horaire, 30 jours de journalier) restent sur des données non compressées : pas de perte de vitesse. En cas d'échec, l'état précédent est gardé (avertissement dans les journaux du worker).
- Les relevés horaires ne sont écrits que quand le score change (joueurs inactifs : aucune ligne).
- Table des pays par adresse IP (`geo_ip`) : les plages contiguës du même pays sont fusionnées à chaque mise à jour mensuelle (même résultat de recherche, table bien plus petite). Pour compacter tout de suite sans retélécharger : `docker compose exec worker php bin/radar geo:compact`.
- Admin › Stockage montre aussi les historiques journaliers une fois passés en hypertables.
