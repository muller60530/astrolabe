# Extension Radar Galactique Companion

Extension de navigateur (Manifest V3) qui ajoute des panneaux d'information aux pages d'OGame ouvertes par le joueur : rapports d'espionnage et de combat, galaxie, envoi de flotte, empire, centre de contrôle Orion, plus un panneau latéral.

- Elle lit les pages affichées (balises `<meta name="ogame-…">`, blocs de données cachés des messages `data-raw-*`, données que le jeu met dans ses pages comme `shipsData`).
- Elle n'envoie aucune flotte et ne clique jamais à la place du joueur : chaque action de jeu reste un clic du joueur sur le bouton du jeu.
- Elle ne fait aucune requête au serveur du jeu.
- Les envois vers radargalactique.com sont coupés par défaut : il faut un jeton personnel, la case « J'autorise les envois vers Radar Galactique », puis activer chaque envoi.

## Langues

Interface en français et en anglais, prête pour d'autres langues. Les textes sont écrits en français dans le code ; chaque langue est un fichier `extension/lib/lang/<code>.js` (clé = texte français, valeur = traduction), appliqué à l'affichage par `lib/i18n.js`, seulement dans ce que Radar dessine. Langue : celle du jeu si un fichier existe, sinon l'anglais ; ou au choix dans Radar › Apparence › Langue.

Ajouter une langue : `node bin/lang-template.mjs de Deutsch` crée `extension/lib/lang/de.js` avec tous les textes à traduire (une valeur vide reste en français), puis reconstruire : le fichier est chargé tout seul. Détails : `extension/lib/lang/README.md`.

## Construire

```sh
node bin/build-extension.mjs
# → dist/chrome  (Chrome, Edge, Opera, Brave)
# → dist/firefox (Firefox 128+)
```

Les calculs (butin, fret, temps de vol, combat) sont ceux du site : `public/assets/js/calc.js` et `report.js` sont recopiés dans `extension/lib`.

Paquets pour la page `/extension` du site : `bin/release-extension "Nouveautés"` (zips et `latest.json` dans `releases/extension`).

## Installer pour tester

- **Chrome / Edge** : `chrome://extensions` › Mode développeur › Charger l'extension non empaquetée › `dist/chrome`.
- **Firefox** : `about:debugging#/runtime/this-firefox` › Charger un module temporaire › `dist/firefox/manifest.json`.

Au premier chargement d'une page du jeu, un guide en trois étapes s'ouvre (apparence, fonctions principales, liaison facultative au site). Guide illustré : https://radargalactique.com/extension/guide

## Publier

L'extension doit être tolérée par l'équipe ToolDev d'OGame (forum Origin, « Submissions & API Requests ») avant toute publication dans un store. Pendant la revue, le code reste figé.

## Permissions

| Permission | Pourquoi |
| --- | --- |
| `storage` | Réglages, rapports lus, journal local, données de l'empire |
| `sidePanel` | Panneau latéral (Chrome / Edge) |
| `https://*.ogame.gameforge.com/*` | Lire les pages du jeu ouvertes par le joueur |
| `https://radargalactique.com/*` | API du site |

## Organisation

- `extension/manifest.json` — manifeste (Chrome ; adapté pour Firefox à la construction).
- `extension/background.js` — service de fond : stockage, appels à l'API du site (lectures, envois avec accord).
- `extension/content/` — scripts des pages du jeu, un par domaine : `spyrows.js` (rapports d'espionnage), `content.js` (bandeaux des rapports, journal), `features.js` (galaxie, empire), `fleet.js` (envoi de flotte), `raidqueue.js` (liste de raids), `orion.js`, `ui.js` (tiroir Radar, réglages, synthèse), etc.
- `extension/content/page-bridge.js` — seul script exécuté dans la page : sur la page d'envoi de flotte, il applique les choix du joueur (cible, mission, vitesse, chargement) par les fonctions du formulaire du jeu ; en galaxie, les touches A / D / Entrée appellent la navigation du jeu. Il n'envoie aucune flotte.
- `extension/sidepanel/` — panneau latéral (Chromium) / barre latérale (Firefox).
- `extension/lib/` — calculs partagés avec le site.

## Données

- **Gardé dans le navigateur** : réglages, rapports d'espionnage lus, journal local, empire, activité vue en galaxie, répertoire des anomalies, liste « Ne pas sonder ». Export et suppression dans les réglages.
- **Envoyé au site, seulement avec accord** (jeton + case d'accord, puis un interrupteur par envoi, tous coupés par défaut) : journal des rapports affichés (combats, recyclages, expéditions, récompenses Orion) vers le compte du joueur ; position de ses planètes et lunes ; systèmes affichés en galaxie (sans activité) ; répartition de ses points ; un rapport d'espionnage au clic (cibles d'alliance, lien de partage) ; anomalies vues et liste « Ne pas sonder » vers son espace d'alliance ; recherches de rang et de danger (coordonnées seulement).
- Jamais lu ni envoyé : messages privés, jeton de session, cookies, identifiants de connexion.

## Si le jeu change sa mise en page

La lecture des messages est centralisée dans `extension/content/parse.js`. Tests : `node tests/parse.test.js`.
