# API Radar Galactique v1

Base : `https://radargalactique.com/api/v1`. Réponses JSON en UTF-8. `{uid}` est l'identifiant d'univers de Radar Galactique (voir `/universes`).

Limites : 120 requêtes par minute et par adresse IP pour la lecture publique (moins pour la recherche et le radar). Au-delà : `429` avec `Retry-After`.

## Lecture publique

| Méthode et chemin | Description |
| --- | --- |
| `GET /universes` | Univers suivis et leurs réglages |
| `GET /universe?host=s166-fr.ogame.gameforge.com` | Un univers par son hôte |
| `GET /u/{uid}/search?q=` | Joueurs, alliances (et coordonnées si `q` vaut `G:SSS:P`) |
| `GET /u/{uid}/players/{id}` | Fiche joueur : scores, rangs, écarts 24 h, planètes |
| `GET /u/{uid}/players/{id}/series?cat=total&range=30j` | Série : `cat` parmi total, economy, research, military, military_built, military_destroyed, military_lost, honor ; `range` parmi 24h, 7j, 30j, tout |
| `GET /u/{uid}/alliances/{id}/series` | Idem pour une alliance |
| `GET /u/{uid}/galaxy/{g}` | Planètes d'une galaxie |
| `GET /u/{uid}/ranking?type=joueurs&cat=total&page=1&statut=` | Classement, 100 lignes par page |
| `GET /u/{uid}/events?limit=50` | Derniers événements |
| `GET /u/{uid}/coords?c=2:488:7` | Occupant d'une position |
| `GET /u/{uid}/radar?from=2:200:9&range=30&speed=12000&pct=100` | Inactifs autour d'une position |

## Avec jeton (`Authorization: Bearer rg_…`)

| Méthode et chemin | Description |
| --- | --- |
| `GET /me` | Compte et espaces |
| `GET /me/notifications` | 20 dernières alertes |
| `GET /me/journal?days=7` / `POST /me/journal` | Journal ; envoi par lots de 500 : `{"entries":[{"id","kind","at","host","data"}]}`, doublons ignorés |
| `GET /spaces/{id}/targets` | Cibles d'un espace |
| `POST /spaces/{id}/targets` | Ajout ou mise à jour : `{"coords","moon","name","loot","note","report","spied_at"}` |
| `POST /spaces/{id}/targets/{tid}` | `{"action":"claim","minutes":90}`, `release` ou `delete` |
| `POST /reports` | Partage : `{"kind":"spy|combat|expedition|recycle|simulation","title","data",{"public"|"space_id"}}` |

Depuis le site, les mêmes routes acceptent la session ; les écritures demandent alors l'en-tête `X-CSRF-Token`.

## Webhooks

- `POST /discord/interactions` : commandes du bot, signature Ed25519 vérifiée.
- `POST /telegram/webhook` : liaison des comptes Telegram, en-tête secret vérifié.
