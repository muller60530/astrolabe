# Extension Radar Galactique Companion

Panneau latéral à côté d'OGame : rapport d'espionnage détecté (butin, transporteurs, temps de vol), simulateur prérempli, cibles de l'espace alliance avec réservation, journal d'expéditions synchronisé, partage de rapports.

**Lecture seule** : l'extension lit les pages affichées, n'envoie aucune requête aux serveurs du jeu et ne clique sur rien. Elle ajoute seulement un bandeau marqué « Radar Galactique » sous les rapports d'espionnage.

## Construire

```sh
node extension/build.mjs
# → extension/dist/chrome  (Chrome, Edge, Opera, Brave)
# → extension/dist/firefox (Firefox 115+)
```

La bibliothèque de calcul est copiée depuis `public/assets/js/calc.js` : site et extension calculent toujours de la même façon.

## Installer pour tester

- **Chrome / Edge** : `chrome://extensions` › Mode développeur › Charger l'extension non empaquetée › `extension/dist/chrome`.
- **Firefox** : `about:debugging#/runtime/this-firefox` › Charger un module temporaire › `extension/dist/firefox/manifest.json`.

Puis, dans le panneau › Réglages : adresse du site, jeton créé dans « Mon compte › Extension Companion », espace alliance.

## Publier

- Chrome Web Store : zipper le contenu de `dist/chrome` (frais d'inscription développeur unique de 5 $).
- Modules Firefox (addons.mozilla.org) : zipper `dist/firefox` ; le code étant lisible, pas de sources à fournir en plus.
- Edge Add-ons : même paquet que Chrome.

Dans la fiche du store, déclarer : lecture des pages `*.ogame.gameforge.com`, envoi au site Radar Galactique uniquement des rapports et du journal que l'utilisateur choisit de partager.

## Permissions

| Permission | Pourquoi |
| --- | --- |
| `storage` | Réglages, derniers rapports, journal local |
| `sidePanel` | Panneau latéral (Chrome/Edge) |
| `alarms` | Synchronisation du journal toutes les 15 minutes |
| `https://*.ogame.gameforge.com/*` | Lire les pages du jeu ouvertes par le joueur |
| `https://radargalactique.com/*` | Appeler l'API du site |

## Si le jeu change sa mise en page

La lecture est centralisée dans `extension/content/parse.js` (balises `<meta name="ogame-…">`, puis texte visible des messages). Le panneau garde toujours la saisie manuelle : coller le texte du rapport. Les tests sont dans `tests/parse.test.js`.
