# Radar Galactique

Statistiques, historique et outils pour les joueurs d'OGame — **radargalactique.com**.
Site de fans non officiel, sans lien avec Gameforge.

## Ce que fait le site

| Module | Contenu |
| --- | --- |
| Collecte | API XML publique de chaque univers (classements toutes les heures, joueurs et alliances, carte de l'univers, réglages). Requêtes conditionnelles, délai entre appels, aucun scraping du jeu. |
| Recherche et classements | Joueurs, alliances, coordonnées, anciens pseudos ; 8 catégories ; filtres actifs / inactifs / vacances. |
| Fiches joueur et alliance | Courbes par catégorie (24 h, 7 j, 30 j, tout), écarts sur 24 h, planètes et lunes, historique des alliances et des pseudos, carte des créneaux de progression. |
| Actualités | Passages inactifs, vacances, bannissements, changements de pseudo et d'alliance, planètes déplacées, lunes créées ou détruites, pertes de flotte, paliers de classement. |
| Galaxie | Carte interactive par galaxie avec calques (actifs, inactifs, vacances, lunes, nouvelles planètes) et mise en évidence d'une alliance. |
| Radar | Inactifs autour d'une planète, classés par potentiel estimé par heure de vol. |
| Outils | Simulateur de combat, temps de vol et deutérium, butin et transporteurs, répartiteur de butin, convertisseur pour Discord ou forum, recherche de position, destruction de lune, expédition. |
| Comptes et alertes | Connexion par lien e-mail ou Discord ; liste de surveillance ; alertes Discord (webhook), Telegram, e-mail et navigateur (push web). |
| Espaces alliance | Cibles partagées avec réservation, objectifs suivis automatiquement, rapports, webhook Discord. |
| API et bot | API JSON v1 publique et authentifiée ; commandes Discord `/joueur`, `/alliance`, `/vol`. |
| Extension Companion | Chrome, Edge, Firefox : rapports d'espionnage lus dans la page, simulateur prérempli, cibles d'alliance, journal d'expéditions. Lecture seule. |

## Pile technique

PHP 8.4 sans dépendance externe (routeur, gabarits et client HTTP maison), PostgreSQL 16 avec TimescaleDB, Redis, Nginx, Docker Compose. JavaScript sans framework ; la bibliothèque de calcul `public/assets/js/calc.js` sert au site et à l'extension.

```
bin/radar            commandes d'administration (collecte, worker, démo, migrations…)
src/Core             routeur, requêtes, réponses, base, session, sécurité
src/Ogame            lecture de l'API OGame et formules
src/Collector        import, scores, événements
src/Repo             requêtes de lecture
src/Service          notifications, Discord, push web, e-mail, maintenance
src/Controller       pages, API, webhooks
templates/           gabarits PHP
public/              point d'entrée, CSS, JS, service worker
migrations/          schéma SQL
extension/           extension Companion (Manifest V3)
docker/, compose.yaml déploiement
tests/               tests PHP et JS
```

## Démarrer en local

Prérequis : PHP 8.3 ou plus (extensions pdo_pgsql, curl, sodium, openssl), PostgreSQL 16, Node 18 ou plus pour les tests JS.

```sh
cp .env.example .env            # puis APP_ENV=dev, APP_URL=http://localhost:8080 et les accès PostgreSQL
php bin/radar migrate
php bin/radar demo 30           # univers fictif simulé sur 30 jours
php -S 127.0.0.1:8080 -t public tests/dev-router.php
```

Les liens de connexion s'affichent dans la console tant que `SMTP_HOST` est vide.

## Tests

```sh
php tests/run.php               # tests unitaires
php tests/run.php --db          # + intégration (EFFACE la base configurée : base de test uniquement)
node tests/parse.test.js        # lecteur de rapports de l'extension
```

## Mise en production

Voir [docs/DEPLOIEMENT.md](docs/DEPLOIEMENT.md). Extension : [docs/EXTENSION.md](docs/EXTENSION.md). API : [docs/API.md](docs/API.md).

## Règles du projet

- Uniquement l'API publique d'OGame et les données que les joueurs choisissent de partager.
- Aucune automatisation d'action en jeu, ni sur le site ni dans l'extension.
- Pas de logo ni de marque OGame ; mention « site de fans non officiel » sur toutes les pages.
