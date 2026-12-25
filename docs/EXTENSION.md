# Extension Radar Galactique Companion

Panneau latéral à côté d'OGame : rapport d'espionnage détecté (butin, transporteurs, temps de vol), simulateur prérempli, cibles de l'espace alliance avec réservation, journal d'expéditions, partage de rapports.

**Lecture seule, sauf une exception** : l'extension lit les pages affichées et ne clique sur rien d'elle-même. Seule exception, au clic du joueur : l'espionnage direct depuis le bloc des planètes en galaxie (fonction d'espionnage du jeu, un clic = un envoi de sondes, réglage `gx.spyDirect`). Elle ajoute seulement un bandeau marqué « Radar Galactique » sous les rapports d'espionnage.

**Envois vers Radar Galactique** : désactivés par défaut. Le joueur doit cocher « J'autorise ces envois » dans les réglages, puis cliquer à chaque fois (« Ajouter aux cibles », « Envoyer mon journal »). Aucun envoi automatique ni en arrière-plan (règle 8 des « Forbidden features » du forum ToolDev).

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

**Avant toute publication**, l'extension doit être tolérée par l'équipe ToolDev d'OGame (forum Origin, « Submissions & API Requests », gabarit du fil 332). Ne pas la publier dans un store avant, ne pas l'utiliser sur un compte réel avant la revue : tests sur l'univers Singularity (en_808). Le dossier prêt à poster est dans `docs/forum/soumission-extension.md`. Pendant la revue, ne plus modifier le code (toute mise à jour relance la revue).

- Chrome Web Store : zipper le contenu de `dist/chrome` (frais d'inscription développeur unique de 5 $).
- Modules Firefox (addons.mozilla.org) : zipper `dist/firefox` ; le code étant lisible, pas de sources à fournir en plus.
- Edge Add-ons : même paquet que Chrome.

Dans la fiche du store, déclarer : lecture des pages `*.ogame.gameforge.com`, envoi au site Radar Galactique uniquement des rapports et du journal que l'utilisateur choisit de partager.

## Permissions

| Permission | Pourquoi |
| --- | --- |
| `storage` | Réglages, derniers rapports, journal local |
| `sidePanel` | Panneau latéral (Chrome/Edge) |
| `https://*.ogame.gameforge.com/*` | Lire les pages du jeu ouvertes par le joueur |
| `https://radargalactique.com/*` | Appeler l'API du site |

## Si le jeu change sa mise en page

La lecture est centralisée dans `extension/content/parse.js` (balises `<meta name="ogame-…">`, puis texte visible des messages). Le panneau garde toujours la saisie manuelle : coller le texte du rapport. Les tests sont dans `tests/parse.test.js`.


## Alerte d'attaque (version 1.2)

- **Ce qu'elle lit :** l'indicateur d'attaque en haut de la page du jeu (`#attack_alert`) et les lignes de la liste des événements (`tr.eventFleet` : type de mission, heure d'arrivée, coordonnées, classe `hostile`), déjà affichés par le jeu.
- **Ce qu'elle fait :** notification système (clic = retour à l'onglet du jeu), son, bandeau en haut de la page, titre de l'onglet qui clignote, historique local des 50 dernières alertes.
- **Anomalies (Projet Orion) :** les missions d'anomalie en cours sont reconnues au titre de la mission (anomalie, voyage…). Une attaque visant leurs coordonnées est signalée « sur ta flotte en anomalie ».
- **Ce qu'elle ne fait pas :** aucune requête au jeu, aucun rechargement de page, aucun clic, aucune flotte lancée, rien envoyé à Radar Galactique. Sans onglet du jeu ouvert, pas d'alerte.
- **Réglages :** onglet « Alertes » du panneau (attaque activée, son, espionnages en option) et bouton de test.
- **À vérifier sur un vrai compte, après accord des ToolDev :** les sélecteurs et le titre exact des missions d'anomalie dans la langue du joueur.


## Interface dans le jeu (version 1.4)

- **Bouton « Radar »** en bas à droite de toutes les pages du jeu (raccourci Alt + R) : tiroir avec le tableau d'espionnage, les réglages d'alerte et l'affichage (design, options). Pastille = nombre de cibles sans flotte ni défense.
- **Messagerie** : tableau d'espionnage en haut de la liste des messages dès que des rapports d'espionnage y sont affichés ; bandeau sous chaque rapport (butin selon le % du rapport, GT, PT, « Simuler », « Ajouter aux cibles »).
- Tout est rendu dans un Shadow DOM : aucun style du jeu n'est modifié. Aucun clic n'est fait dans le jeu.
- Le panneau latéral reste disponible pour le temps de vol, les cibles d'alliance et le journal.


## Raid prérempli (version 1.5) — à présenter aux ToolDev

- Bouton « 🚀 Attaquer » sous chaque rapport d'espionnage et dans le tableau : c'est un simple lien vers la page d'envoi de flotte du jeu
  (`component=fleetdispatch&galaxy=…&system=…&position=…&type=1|3&mission=1&am203=N`). Le jeu remplit lui-même son formulaire.
- Nombre de transporteurs = butin du rapport (selon son %) + marge réglable, selon le vaisseau choisi (GT, PT, éclaireur) et l'hyperespace.
- Le joueur vérifie, choisit la vitesse et clique lui-même sur « Envoyer » : un clic du joueur = une action, rien n'est envoyé par l'extension.
- La cible est marquée « attaquée » dans le tableau (local) au clic sur le bouton.


## Version 1.6 — galaxie, empire, expéditions, rappels de flotte

- **Galaxie** : les planètes présentes dans le tableau d'espionnage portent une pastille (butin ; vert sans flotte ni défense, rouge sinon, gris si déjà attaquée) et un lien 🚀 de raid prérempli. L'activité affichée par le jeu est notée localement (50 relevés max par coordonnées, un toutes les 10 min).
- **Empire** (tiroir) : planètes et lunes lues dans la liste du jeu ; ressources relevées sur chaque page ouverte, total « à quai ».
- **Expéditions** (tiroir) : bilan sur 24 h, 7 ou 30 jours à partir du journal local (résultats, ressources, antimatière).
- **Rappels de flotte** (onglet Alertes) : notification au retour (option : à l'aller), N minutes avant, programmée par le navigateur (`alarms`) à partir de la liste des événements affichée.
- Toujours en lecture seule : aucune requête au jeu, aucun clic, rien d'envoyé.


## Version 1.7 — planètes manquantes et rapports déjà reçus

- **Astrophysique** lue dans le rapport d'espionnage détaillé → nombre maximum de planètes = ⌈astro / 2⌉ + 1 (plus avec la classe Explorateur).
- **Vérifier les planètes du joueur** (au clic) : `GET /api/v1/planetes-joueur?host=…&c=…` sur Radar Galactique (carte publique hebdomadaire du jeu), plus les planètes de ce joueur vues lors des passages en galaxie → nombre de planètes manquantes.
- **Recherche rapide en galaxie** : liste des systèmes voisins des planètes connues (±6), non revus depuis la carte publique, du plus proche au plus loin. Bandeau en bas de la galaxie : système n / N, planètes trouvées, lien « Système suivant » (le joueur clique ; aucune page n'est chargée par l'extension).
- **Rapports déjà reçus** : import d'un bloc de texte copié depuis la messagerie (un rapport par titre) ; le tableau affiche désormais tous les âges par défaut.


## Version 1.9 — ce qui a bougé depuis la carte publique

- **Fiche joueur** : planètes de la carte publique revues vides ou à quelqu'un d'autre → « partie » (sans doute déménagée ou détruite) ; déménagements connus du site (ancienne → nouvelle position).
- **Comparaison avec la carte** (option, désactivée par défaut) : en parcourant la galaxie, marques « partie : X », « nouvelle », « ex-X » ; liste dans l'onglet « Changements ». Une demande au site par galaxie et par 6 h (carte publique de la galaxie), rien d'autre envoyé.
- **Balayage guidé** : plage de systèmes d'une galaxie ; bandeau de progression ; touche N ou bouton « Système suivant ». Pas de parcours automatique : chaque page est chargée par le joueur (un scan par script serait un robot, interdit par les règles du jeu).
- Pastille, bouton de fiche et bandeaux de la galaxie rendus dans un Shadow DOM (le style du jeu ne les modifie plus).

## Version 1.10 — rapports de combat

- Sous chaque rapport de combat (liste ou « Plus de détails ») : verdict en clair vu de ton côté (victoire, défaite, nul ; tes pertes et celles de l'adversaire ; butin ; débris et nombre de recycleurs ; chance de lune), lu dans les données cachées du rapport.
- **📋 Convertir** : ouvre le convertisseur du site avec le combat déjà rempli. Les données passent dans l'adresse (partie après #, jamais envoyée au serveur) ; rien n'est enregistré sans clic sur « Enregistrer ».
- **♻ Recycler** : page d'envoi de flotte du jeu, mission Exploiter, recycleurs préremplis ; le joueur clique sur « Envoyer ».
- Limite : le jeu donne la valeur des pertes par camp, pas toujours le détail par type. Camp intact ou anéanti : exact. Pertes partielles : répartition estimée, signalée, modifiable.

## Version 1.11 — tout dans les pages du jeu

- Le tiroir de droite (bouton ⚙ Radar, Alt + R) ne contient plus que les réglages : Général (intégrations activables une à une, comparaison de la galaxie, raid prérempli), Alertes, Mon compte, Design.
- Les outils sont dans les vues du jeu, dans des encadrés repliables : tableau d'espionnage et bilan des expéditions (messagerie), ressources de toutes les planètes (vue d'ensemble), changements et balayage guidé (galaxie).
- **↩ Rappeler** sur les missions d'anomalie de la liste des événements : une fenêtre au-dessus du jeu affiche la page des mouvements de flotte du jeu réduite à cette flotte, bouton de retour du jeu encadré. Le joueur clique sur ce bouton : l'extension ne rappelle rien elle-même. Si le jeu refuse l'affichage en fenêtre, « Ouvrir la page des flottes » ouvre la page avec la flotte mise en évidence.

## Version 1.12 — lecture automatique du compte, rappel depuis Orion

- **Recherches** relues à chaque passage sur la page Recherche (aussi quand la page se dessine après le chargement).
- **Bonus de formes de vie** lus sur la page « Bonus de forme de vie » (component=lfbonuses), vaisseau par vaisseau (structure, bouclier, attaque, vitesse, fret) ; envoyés au simulateur (`tbs=id:armes/bouclier/coque/fret;…`) et appliqués à chaque type de vaisseau par le moteur de combat (`bonus.perShip`).
- Onglet « Mon compte » du tiroir : affichage seulement, plus de saisie ; liens vers les deux pages à ouvrir.
- **↩ Rappeler** aussi sur la page Orion, onglet Missions (missions repérées par coordonnées et temps restant). Si aucune mission n'est repérée, un bouton copie un relevé de la structure de la page pour adapter la lecture.

## Version 1.13 — design intégré au jeu

- Thème « Jeu » par défaut : police et couleurs de l'interface d'OGame (Verdana 11 px, bleu des intitulés, orange des actions), pour que Radar se fonde dans les pages.
- Bandeaux sous les rapports : une ligne de pastilles (butin, transporteurs, flotte/défense ou « à nu » ; victoire/défaite, pertes, butin, débris, lune), détails en infobulle, actions à droite.
- Encadrés dans les pages : une ligne fine avec les chiffres clés, déroulée au clic ; l'état ouvert/fermé est mémorisé ; contenu construit seulement à l'ouverture.
- Tableau des cibles : une ligne par cible, filtres en pastilles, en-tête fixe, défilement limité.
- Accès aux réglages : petite pastille ronde (icône radar), libellé au survol ; réglages en interrupteurs et sections.
- Raccourcis au survol d'un rapport d'espionnage : A = attaquer (page d'envoi préremplie), S = simuler.

## Version 1.14 — page Empire, galaxie plus lisible

- **Page Empire du jeu** (page=standalone&component=empire) : les données que le jeu écrit dans la page (createImperiumHtml) sont lues sans rien exécuter : planètes et lunes, stocks, production horaire, niveaux, vaisseaux, recherches. L'encadré Empire de la vue d'ensemble affiche stocks, production par jour et totaux ; les recherches du compte sont mises à jour au passage.
- **Galaxie** : comparaison des pseudos tolérante (pseudos coupés « … » par le jeu, statut « (i) », rang, espaces) ; marques réduites à des icônes (✕ partie, + nouvelle, ⇄ autre joueur) avec le détail au survol ; les anciennes marques d'un système revu disparaissent si elles ne tiennent plus.

## Version 1.15 — convertisseur refait, fiche joueur

- **Convertisseur (site)** : aperçu en grand (image par défaut), récapitulatif à droite (pertes, butin pris, butin selon la cible 50 / 75 / 100 %, champ de débris, récolte des faucheurs, recycleurs pour le reste, lune, bilan), design et partage dans la colonne ; correction des données dans un volet repliable. Technologie hyperespace et bonus de fret (recycleurs, faucheurs) pris en compte, remplis par l'extension ; pseudo du joueur connecté repris si le rapport ne le donne pas.
- **Bandeau des rapports de combat** : butin pris et ce qu'il aurait été contre une cible honorable (75 %) ou un bandit (100 %) ; débris ; récolte estimée des faucheurs survivants (30 % du champ au plus, dans la limite de leur fret) ; recycleurs pour le reste ; le lien Recycler préremplit ce nombre.
- **Fiche joueur** : « Derniers événements » retiré ; boutons 👁 / 👁L pour espionner planète et lune (page d'envoi du jeu préremplie, nombre de sondes dans les réglages) ; « Relever l'activité » parcourt les systèmes du joueur un par un (touche N) — le jeu ne donne l'activité qu'à l'affichage d'un système, l'extension ne charge rien toute seule.

## Version 1.16 — page d'envoi de flotte, réglages fins

- **Page d'envoi de flotte** : barre Radar au-dessus des vaisseaux.
  - Cible : dernier rapport (âge), butin selon le statut (50 / 75 / 100 %, détail en infobulle), flotte/défense ou « à nu », activité vue, « déjà attaquée », bouton « Simuler avec cette flotte » (vaisseaux choisis envoyés comme flotte d'attaque).
  - Fret : capacité des vaisseaux choisis (hyperespace, classe Collecteur, bonus de fret par vaisseau), manque éventuel ; GT / PT / ÉCL pour ce butin (marge réglable) et pour tout transporter ; deutérium gardé. Les boutons remplissent les cases du jeu.
  - Vol : arrivée et retour à l'heure du serveur, consommation ; « arriver à » : vitesse la plus rapide qui n'arrive pas avant l'heure voulue, bouton qui sélectionne la case de vitesse du jeu.
- **Réglages** en sections dépliables (Espionnage, Combats, Galaxie et joueurs, Envoi de flotte, Anomalies, Empire et expéditions, Alertes, Mon compte, Apparence, Données et sauvegarde), un interrupteur par élément ; sous-options grisées quand la fonction principale est coupée.
- **Sauvegarde** : export de toutes les données Radar du navigateur en fichier JSON, restauration, réglages par défaut.

## Version 1.17 — InfoCompte, liste des planètes

- **InfoCompte** (encadré dans la vue d'ensemble, sous Empire) : points recalculés d'après la page Empire du jeu (1 point = 1 000 ressources dépensées) : mines, énergie, bâtiments, recherche, flotte à quai, défense, lunes ; part de chaque catégorie (camembert), points indestructibles, détail par planète et par lune, écart avec le classement officiel, progression depuis un relevé gardé de plus de 20 h, copie BBCode pour le forum. Formes de vie : pas encore chiffrées (l'écart avec l'officiel les contient).
- **Liste des planètes** : position des lunes (comme le jeu, à gauche, sous la planète, plus grandes, masquées) ; stocks de chaque planète sous son nom (dernier relevé, estompé après 6 h). Réglages → Liste des planètes.

## Version 1.18 — image InfoCompte, entrepôts, rentabilité, flottes enregistrées

- **InfoCompte en image** : PNG (camembert, catégories, total, indestructibles, progression) copié dans le presse-papiers pour Discord, ou téléchargé.
- **Empire** : colonne « Plein dans » (premier entrepôt plein à la production actuelle ; capacité = 5 000 × ⌊2,5 × e^(20n/33)⌋), en rouge sous 6 h ; « Prochaines mines les plus rentables » (coût du niveau suivant / gain de production estimé, taux 3 : 2 : 1, énergie non comptée).
- **Page d'envoi de flotte** : ligne « Flottes » — enregistrer la sélection sous un nom, la remettre en un clic (les autres cases sont vidées), clic droit pour supprimer.

## Version 1.19 — coûts dans les fiches

- Par-dessus l'illustration de la fiche (comme AntiGame, repliable avec ▴), pour un bâtiment, une recherche, un vaisseau ou une défense (`content/costs.js`) : coût, ressources sur la planète, ce qui manque (en rouge), total.
- Bâtiments et recherches : ◀ ▶ pour viser un niveau plus haut, en **cumulé** (tous les niveaux depuis le suivant) ou **ce niveau** seul. Le calcul part du coût affiché par le jeu et du facteur de coût du bâtiment ; les bâtiments et recherches de formes de vie restent sur un seul niveau.
- Vaisseaux et défenses : coût de la quantité tapée, nombre constructible maintenant.
- Grands et petits transporteurs pour apporter ce qui manque (fret du compte), délai avec la production de la planète (relevés Empire).
- Réglages : section « Coûts dans les fiches ». Lecture seule, rien n'est cliqué.

## Version 1.20 — page d'envoi, étape destination et chargement

- La barre Radar suit l'étape : sous la liste des vaisseaux à l'étape 1, au-dessus des vitesses à l'étape 2.
- **Vers** : tes planètes et lunes (relevés Empire) en un clic ; remplit galaxie / système / position et choisit planète ou lune. La planète de départ est grisée.
- **Charger** : « Tout » par priorité (D › C › M, C › D › M, M › C › D) jusqu'au fret plein, en gardant la consommation du vol et le deutérium choisi ; « Vider ».
- **Reste** : ce qui reste sur la planète après chargement et consommation ; GT manquants pour tout prendre.
- La ligne Cible est masquée quand la destination est une de tes planètes.
- Toujours sans clic sur « Envoyer la flotte » : c'est le joueur qui envoie.
- 1.20.1 : à l'étape 2, une seule ligne posée au-dessus des vitesses (hors du flux du jeu, ne recouvre plus le briefing) : menu « ★ Mes planètes », Charger D›C›M / C›D›M / M›C›D / ✕, deutérium à garder (accepte 500k, 2M), reste sur la planète (fret manquant en infobulle), butin si rapport.
- 1.21.0 : l'étape 2 devient un panneau dans la page, sous Retour / Envoyer (inspiré d'AntiGame) : **Chargement** (par ressource : sur la planète, chargé, » tout · › compléter le fret · 0 ; priorités D›C›M, C›D›M, M›C›D ; deutérium gardé ; GT manquants), **Dernières destinations** (notées au clic du joueur sur Envoyer, `fleetHistory`), **Mes planètes** (Planète / Lune en un clic).

## Version 1.22 — envoi de flotte compact, planètes d'un joueur en galaxie

- Étape 2 de l'envoi : le panneau prend la place de l'en-tête illustré (« Envoi de flottes II »), comme AntiGame, en version compacte — Chargement (» › 0 par ressource, vider, D›C›M / C›D›M / M›C›D, deutérium gardé, fret, GT manquants, butin) et onglets « Mes planètes » / « Dernières » (pastilles de coordonnées, L pour la lune). Repli sous la page si l'en-tête n'est pas trouvé.
- Galaxie (`content/gxplayer.js`, réglage `gx.planets`) : un clic sur un pseudo ouvre en bas à gauche le bloc de ses planètes et lunes (carte publique), système affiché en orange ; clic → ce système ; ▤ → fiche complète ; le bloc reste ouvert d'un système à l'autre. Le clic du jeu n'est pas bloqué.

## Version 1.23 — tout préparer à l'étape 1 de l'envoi

- À l'étape 1, le panneau « Préparer l'envoi » prend la place de l'en-tête illustré : flottes enregistrées, **Destination** (coordonnées, planète / lune / CDR, mes planètes, dernières, butin du dernier rapport), **Mission**, **Vitesse**, **Chargement** (quantités, » / 0, priorités D›C›M…, deutérium gardé, GT / PT pour le butin ou pour tout).
- La préparation est gardée pour l'onglet (sessionStorage, par planète de départ). À l'étape 2, Radar remplit la destination, choisit la mission, charge les ressources (recalculées avec la consommation réelle) et choisit la vitesse. Si la mission n'est pas possible vers cette cible, un message le dit.
- Radar ne clique jamais sur « Envoyer la flotte ».
- Réglages : les lignes de l'envoi (préparer, flottes enregistrées, destinations, chargement) apparaissent enfin dans le tiroir.
- 1.23.1 : page d'envoi rendue au jeu (barre Radar désactivée par défaut) en attendant une refonte fidèle à AntiGame, à partir du code réel de la page.
- 1.23.2 : supprimer des rapports d'espionnage dans la messagerie retire aussi les cibles (après disparition confirmée des messages ; changer de page ne retire rien) ; bouton « Retirer toutes les cibles » dans le tableau Cibles.

## Version 1.24 — page d'envoi façon AntiGame, construite sur la vraie page du jeu

- `content/fleet.js` (réglages `fleet.agr`, `fleet.keys`) : à l'étape 1, panneau à la place de l'en-tête « Envoi de flottes I » — flottes et expéditions en cours, ressources, capacité (rouge si insuffisante), cargaison, coordonnées et type (P / L / D), » tout · › compléter · 0, vitesse 10–100, consommation et durée ; missions ; cases de ressources avec » / 0 ; PT / GT / ÉCL nécessaires avec leur durée (clic : remplit les vaisseaux).
- Chiffres tirés des données que le jeu met dans la page (`shipsData` : fret et vitesse réels, bonus compris ; `SPEEDFAKTOR_FLEET_*` ; univers circulaire). Vérifiés contre le jeu : 8 502 de deutérium et 43 min 32 s, identiques à l'étape 2 du jeu ; formule de durée recoupée sur un vol réel (47 min 21 s).
- La cible choisie à l'étape 1 est reportée tout de suite dans le formulaire du jeu (le jeu la vérifie). À l'étape 2, dans l'ordre du jeu : vitesse (mouvement de souris sur la barre, comme le joueur), mission dès qu'elle est possible, puis ressources une fois la mission choisie (sans mission, le jeu ne sait pas calculer la cargaison).
- Étape 2 : touches 1 à 0 pour les missions, dans l'ordre d'AntiGame, numéros affichés au-dessus des icônes.
- Testé sur les pages enregistrées par le joueur, avec le code du jeu et une réponse de vérification de cible simulée.
- Cibles : la croix masque la cible pour de bon (elle ne revient plus tant que le rapport reste dans la messagerie) ; « Retirer toutes les cibles » fait de même.
- Galaxie : le bloc des planètes d'un joueur se range sous le menu de gauche, à sa largeur, comme AntiGame.
- 1.24.1 : page Orion, pas de bouton Rappeler quand la flotte de la mission est déjà sur le retour (liste des événements : seulement un trajet de retour vers cette anomalie, ou flèche de retour sur la carte).
- 1.24.2 : page Orion, le bouton de rappel du jeu (.anomalyMission .recallFleetOrion, rappel en un clic par la requête du jeu, sans fenêtre) est rendu visible et lisible ; le bouton Radar (fenêtre) ne sert plus que si le jeu n'en met pas.
- 1.24.3 : panneau d'envoi aligné (missions en grille 4 × 2, stock de chaque ressource sur sa ligne au-dessus de la case, colonnes PT / GT / ÉCL alignées).
- 1.24.4 : bloc des planètes d'un joueur en galaxie — temps depuis la dernière activité relevée (rouge < 15 min, orange < 1 h, mis à jour chaque minute) et espionnage rapide de la planète (👁) et de la lune (rond gris) : page d'envoi préremplie (mission 6, sondes des réglages).

## Version 1.25 — espionnage direct depuis le bloc des planètes (choix du joueur, 22/12/2026)

- Décision de Stéphane : faire l'espionnage en un clic tout de suite, en acceptant le risque pour la demande de tolérance (les autres envois, dont le recyclage en un clic, restent en attente de Gameforge).
- `content/page-bridge.js` (monde MAIN de la page) : n'accepte que la mission 6 (espionnage), planète ou lune, nombres bornés ; appelle la fonction du jeu `sendShipsWithPopup(6, g, s, p, type, sondes)`, celle de l'icône d'espionnage de la galaxie (message du jeu affiché). Déclenché seulement par un événement `radar:spy` émis au clic du joueur sur 👁.
- Bloc des planètes en galaxie : 👁 (planète) et rond gris (lune) envoient directement les sondes des réglages ; si la fonction du jeu manque, la page d'envoi préremplie s'ouvre. Réglage « 👁 envoie les sondes directement » (`gx.spyDirect`), activé.
- Firefox : version minimale 128 (scripts dans le monde de la page).
- Demande de tolérance (`docs/forum/soumission-extension.md`) mise à jour pour le dire.
- 1.25.1 : alertes corrigées — l'hostilité est lue sur le span du compteur (td.countDown span.hostile) et sur le titre « Flotte ennemie | … » (data-tooltip-title), format réel du jeu ; auparavant aucune ligne n'était reconnue hostile (ni espionnage ni attaque). Le résumé du haut de page (« X hostiles », type du prochain événement), rafraîchi par le jeu sans rechargement, déclenche aussi l'alerte ; relecture toutes les 15 s.
- 1.25.2 : espionnage direct — nombre de sondes relu au moment du clic ; réglage Radar vide = nombre des options du jeu (spionageAmount de la page Galaxie, comme l'icône d'espionnage du jeu).
- 1.25.3 : bouton « Copier le relevé des alertes » (tiroir → Alertes) : réglages, lignes d'événements telles que Radar les lit (mission, hostile, titre), compteurs, résumé du haut de page.

## Version 1.26 — envoi de flotte par les fonctions du jeu, mission retenue

- Le report à l'étape 2 ne remplit plus le formulaire « à la main » (ça se faisait écraser par la vérification de cible du jeu). `content/page-bridge.js` se branche sur `FleetDispatcher.prototype.refreshDataAfterAjax` et `switchToPage` : une fois la cible vérifiée (missions possibles connues), il appelle `selectMission`, la barre de vitesse du jeu (`percentageBarInstance.setValue`) et `updateMetal / updateCrystal / updateDeuterium`. Mission impossible vers la cible : message sous les missions.
- Mission retenue : à l'envoi par le joueur (`submitFleet2` observé, pas déclenché), la mission est notée par genre de cible — tes planètes, tes lunes, champ de débris, expédition (position 16), autre — et proposée d'office la fois suivante (`fleetLastMission`). Choisir une mission dans le panneau l'emporte.
- Testé sur la vraie page du joueur avec une réponse de vérification de cible simulée et retardée : mission, vitesse, chargement et cible appliqués ; mission proposée à la visite suivante.
- 1.26.1 (relevé sur une vraie page Orion, 23/12/2026) :
  - Alerte d'attaque sur une mission d'anomalie : le jeu ne la met pas dans la liste des événements, seulement sur la carte (`.anomalyMission.hasIncomingAttack`, `span.enemyAlert.incoming[data-leftover]`, infobulle : heure d'arrivée, vaisseaux). Radar la lit sur la page Orion et déclenche l'alerte habituelle (bandeau, son, notification). Les vagues de monstres (`npcFleet`) ne déclenchent rien. Limite : visible seulement quand la page Orion est ouverte.
  - Rappel en un clic : les boutons du jeu (`.recallFleetOrion`) sont dans le détail replié de la carte (`.anomalyMissionDetails .missionFleetEvents .fleetEventRow`). Radar met dans la barre d'actions un bouton « Rappeler » par flotte rappelable (« en route », « sur place ») ; le clic du joueur déclenche le bouton du jeu (rappel immédiat, sans fenêtre). L'ancien bouton à fenêtre n'apparaît plus quand le jeu en propose un.

## Version 1.27 — envoi de flotte refait sur le modèle d'AntiGame

- Le panneau ne garde plus de « plan » à recopier à l'étape 2 (source du blocage « aucune mission sélectionnée » : un plan gardé pour l'onglet pouvait réimposer une cible sans mission possible). Chaque clic agit tout de suite sur le formulaire du jeu (`fleetDispatcher`) via `content/page-bridge.js` : cible (`updateTarget`, le jeu vérifie la cible), mission (`selectMission`, seulement si `isMissionAvailable`), vitesse (barre du jeu), chargement (`updateMetal…`, `selectMax…`, `resetCargo`). Le panneau affiche l'état du jeu (`radar:fd:state` : mission, vitesse, missions possibles, fret, consommation `getConsumption`, durée `getDuration`).
- Missions : les icônes du jeu (son image, lue dans sa page ; cases de 54 px : disponible / choisie / impossible), numérotées 1 à 0 dans l'ordre d'AntiGame ; touches 1 à 0 aux deux étapes.
- Le chargement demandé à l'étape 1 est remis si le jeu le remet à 0 au passage à l'étape 2.
- Mission retenue par genre de cible à l'envoi (`submitFleet2` observé), proposée d'office ensuite quand elle est possible.
- Testé sur la vraie page du joueur (vérification de cible simulée) : missions possibles affichées, mission / vitesse / chargement identiques à l'étape 2, choix manuel dans le jeu toujours possible, mission proposée à la visite suivante.
- 1.27.1 : liste des événements, rappel des flottes d'anomalie : l'icône de rappel du jeu garde sa taille (plus de gros bouton « Rappeler » qui débordait), avec un liseré orange.
- 1.27.2 : le jeu ne vérifie la cible (missions possibles) qu'à l'étape 2 (`updateTarget` ne lance la vérification que si #fleet2 est visible) ; à l'étape 1, les missions venaient donc du chargement de la page (sans vaisseaux, cible = départ) et étaient toutes impossibles. Radar lance la vérification du jeu (`fetchTargetPlayerData`, la même requête qu'à l'étape 2) une fois après le dernier changement de vaisseaux ou de cible ; message quand la cible est la planète de départ.
- 1.27.3 : fiche du satellite solaire (chantier spatial) : énergie manquante de la planète et nombre de satellites pour la combler (production d'un satellite lue dans la fiche, « (+45) »), bouton qui met ce nombre dans la case du jeu.

## Version 1.28 — recyclage en un clic depuis le rapport de combat (choix du joueur, 23/12/2026)

- Demande explicite de Stéphane, comme pour les sondes : « ♻ Recycler (N) » sous un rapport de combat envoie N recycleurs (nombre calculé avec le fret du compte) vers le champ de débris, par la fonction du jeu `sendShipsWithPopup(8, g, s, p, 2, N)` — celle de « Exploiter » dans la bulle d'un champ de débris en galaxie ; le message du jeu confirme. Le pont (`content/page-bridge.js`) n'accepte que la mission 8 vers un champ de débris, nombres bornés.
- Si la fonction du jeu manque, la fenêtre de la galaxie s'ouvre comme avant. Réglage « ♻ envoie les recycleurs directement » (`combat.recycleDirect`), activé.
- Demande de tolérance mise à jour (deux envois en un clic : sondes et recyclage).

## 1.29 — Envoi de flotte aligné sur AntiGame

- Mission choisie d'office quand le joueur n'en a pas choisi (règles AntiGame F51-F54, X26-X27) : position 16 → Expédition ; que des sondes → Espionner (une seule sonde → Attaquer ; vers soi → Stationner) ; que des recycleurs → Exploiter, et la cible passe au champ de débris ; vers ses propres coordonnées → dernière mission utilisée, sinon Stationner ; ailleurs → dernière mission utilisée, sinon Attaquer si vaisseaux de combat, Transporter sinon. Jamais si le jeu dit la mission impossible, jamais par-dessus un choix du joueur ou une mission donnée par le lien. La proposition attend la réponse du jeu à la vérification de la cible.
- Raccourcis de destination sous les vaisseaux (F40 / FL2) : derniers vols (12 gardés, réglable) et mes planètes / lunes ; un clic remplit la destination.
- Vaisseaux restants sur les images (F02), en rouge si on en demande plus que disponibles.
- Flèches ↑ ↓ dans les champs de vaisseaux et de coordonnées : ±1, Maj ±10, Ctrl ±100 (u301).
- Réglages : fleet.short, fleet.remain, fleet.arrows.

## 1.29.1 — Raccourcis présentés comme AntiGame

- Le bloc reprend la mise en page d'AntiGame : sous la sélection des vaisseaux, deux cadres « Cibles » (derniers vols : coordonnées, genre, icône de mission, nom) et « Mes planètes » (une ligne par planète : coordonnées et nom, lune avec son image, champ de débris). Clic sur la partie voulue = planète, lune ou débris. L'en-tête replie le bloc (réglage gardé).

## 1.30 — Galaxie alignée sur AntiGame

- Taille des champs de débris (G45) : nombre (G47, par défaut), nombre court (G48) ou image grandissante (G46), lue dans l'infobulle du jeu ; surlignée au-delà d'un seuil réglable (100 k par défaut). Clic sur le champ : recycleurs envoyés par la fonction du jeu, au nombre qu'il indique (réglage gx.recycleDirect).
- Rangs : rang du joueur après son nom (G43), rang et membres de l'alliance après son sigle (G44), liens vers le classement.
- Touches (g409 / U33) : A système précédent, D suivant, Entrée réaffiche, Espace continue dans le même sens — fonctions du jeu submitOnKey / submitForm.
- Réglages à choix (listes) dans le panneau, comme les options d'AntiGame.

## 1.31 — Journal du compte et suivi en ligne

- Le journal lit aussi, dans les messages affichés : les **rapports de combat** (bloc caché du jeu : camp, vainqueur, butin gagné ou volé, valeur de mes pertes et de celles d'en face, débris créés, adversaire) et les **rapports de recyclage** (ressources récoltées, coordonnées, recycleurs). Chaque entrée porte l'identifiant du joueur dans le jeu.
- **Envoi automatique du journal** (choix de Stéphane, coupé par défaut, sous « J'autorise ces envois ») : chaque rapport affiché part tout de suite vers le compte Radar Galactique, avec le jeton. Rien n'est lu en arrière-plan. C'est une exception à la règle 8 des outils tolérés, signalée dans le panneau et dans la demande de tolérance.
- Site : page **/compte/suivi** — bilan net en unités standard (1 C = 1,5 M, 1 D = 3 M), gains et pertes par activité, rentabilité par jour, évolution des points et du rang (joueur relié par son identifiant), journal détaillé filtrable (type, coordonnées, adversaire). Migration 009 (colonne `game_player_id`).

## 1.31.2 — Menaces Orion partout, jeton dans le panneau du jeu

- Une flotte ennemie (attaque ou sondes) vers une mission d'anomalie n'apparaît que sur la page Orion : elle y est relevée (heure d'arrivée, vaisseaux, origine) et gardée dans le navigateur. Sur toutes les autres pages du jeu, vue générale comprise, l'alerte est donnée (une fois par onglet) et un bandeau rouge reste en haut avec le compte à rebours jusqu'à l'arrivée. Clic : page Orion. Limite : il faut avoir ouvert la page Orion au moins une fois après le départ de la flotte ennemie ; le jeu ne la montre nulle part ailleurs.
- Panneau du jeu (pastille Radar / Alt+R) › Réglages › « Radar Galactique en ligne (jeton) » : coller le jeton, l'accord, l'envoi automatique, l'état des envois, le lien vers le suivi.
- Galaxie : le rang ajouté après le nom n'est plus pris pour le pseudo dans le relevé des systèmes.

## 1.32 — Surveillance des missions d'anomalie en arrière-plan (option)

- Demande de Stéphane : le jeu ne montre une attaque sur une mission d'anomalie que sur la page Orion. Option « Surveiller mes missions d'anomalie en arrière-plan » (Alertes, coupée par défaut) : tant qu'un onglet du jeu est ouvert, l'extension relit `component=orion&tab=missions` (GET, comme le joueur) toutes les 1 à 10 min (3 par défaut), un seul onglet à la fois (verrou en stockage), et seulement s'il a des missions (sinon une fois par demi-heure). Les flottes ennemies trouvées donnent l'alerte et le bandeau sur toutes les pages.
- C'est une requête automatique au serveur du jeu : contraire aux règles des outils tolérés ; à signaler dans la demande de tolérance si l'option est gardée.
- Relevé des alertes : bloc « surveillanceOrion » (dernière relecture, missions, menaces).

## 1.33 — Données complètes des rapports

- Chaque entrée du journal (combat, recyclage, expédition) part avec les données complètes du message : tous les attributs `data-raw-*` du bloc caché du jeu (JSON décodé) et le texte visible (3 000 caractères). Plafond 60 ko par rapport ; envoi par lots de 25.
- Site : colonne `journal_entry.raw` (migration 010). Un rapport déjà envoyé sans ces données est complété la première fois qu'il est revu (mise à jour seulement si `raw` est vide).
- But : le détail des gains et pertes (vaisseaux par type, ressources, expérience des formes de vie, récompenses d'anomalie), calculé sur le site et recalculable pour tous les rapports quand la lecture évolue.

## 1.34 — Mes planètes vers la carte (option)

- Option « Envoyer la position de mes planètes et lunes » (panneau du jeu › Radar Galactique en ligne, coupée par défaut, demande l'accord et un jeton) : la liste des planètes du jeu (identifiant, nom, coordonnées, lune) part vers `POST /api/v1/me/planets`, au plus toutes les 6 h ou dès qu'elle change.
- Site : un compte Radar Galactique est relié à un seul joueur par univers (`account_link`, fixé au premier envoi ; un joueur déjà relié à un autre compte est refusé). Seules les planètes de ce joueur sont écrites : création, déménagement, lune, et planètes absentes de la liste marquées supprimées. Événements « nouvelle planète », « déménagement », « nouvelle lune » (source extension).
- Le collecteur ne remplace pas pendant 8 jours une planète relevée par l'extension (`planet.ext_seen_at`) : le fichier universe.xml n'est rafraîchi qu'une fois par semaine.

## 1.34.2 — Surveillance Orion par la requête du jeu

- Constat (réponse réelle collée par Stéphane, 23/12/2026) : la page Orion brute ne contient pas la liste des missions ; le jeu la charge par `component=orion&ajax=1&action=fetchMissions` (POST `tab=missions&token=…`), réponse JSON `content.orion` (HTML des cartes `anomalyMission`, lignes `fleetEventRow enemy` avec `feTimer[data-seconds]`, infobulle des vaisseaux) et `newAjaxToken`.
- La surveillance fait cette requête depuis la page (pont, monde MAIN) avec le jeton du jeu, puis met le nouveau jeton dans `window.token` : la page reste utilisable. Relecture à chaque intervalle choisi (plus de règle « une fois par demi-heure sans mission »).
- Vérifié avec la réponse réelle : 6 missions, « Livraison : métal » sondée → alerte « Espionnage en approche sur ta flotte en anomalie » et bandeau sur la vue générale.

## 1.35 — Liste des événements comme AntiGame

- `content/events.js` : sous chaque flotte, vaisseaux et chargement lus dans l'infobulle « Détails des flottes » du jeu (E34), abréviations PT / GT / VB… (E02) ; couleur par mission et retours assombris (CM0 / CM3) ; résumé au-dessus de la liste : mes flottes, vaisseaux, ressources en vol (E01) ; bouton « Rappeler la dernière » (E13 / E17) qui clique le lien de rappel du jeu de la flotte au numéro le plus élevé, actif après 3 s.
- Réglages : section « Liste des événements » (ev.details, ev.abbr, ev.colors, ev.summary, ev.recallLast).
- Vérifié sur la page Orion réelle (21 flottes).

## 1.36 — Mouvements de flotte, raccourcis, fiches, galaxie vers la carte

- `content/movement.js` (page Mouvements, comme AntiGame E10/E11/E13) : vaisseaux et chargement (tableau caché du jeu #bl<id>) à la place de la piste animée, couleur par mission, retours assombris, nom de la cible, heure de retour si rappel maintenant, « Rappeler la dernière » actif après 0,8 s de survol.
- `content/misc.js` : F1–F11 sauf F5 = planètes de la liste (Maj = lune) avec numéros (U32/O54) ; titre de l'onglet = prochain événement (O04) ; fiches : heure de fin (B02), boutons +10 / +100 / ×10 / 0 (B20) ; galaxie : lignes colorées selon le statut (C20-C30).
- Galaxie → carte du site (option « Envoyer les systèmes que je parcours », coupée par défaut, accord + jeton) : planètes (identifiants du jeu), joueurs, lunes, positions vides du système affiché, une fois le chargement fini et stable 1,5 s ; `POST /api/v1/me/galaxy` : joueurs connus seulement, jamais de changement de propriétaire, positions vides → planète retirée (sauf système vu entièrement vide alors que la carte en connaît plus de 2), événements « galaxie », trace `galaxy_obs` (migration 012), priorité de 8 jours sur l'API hebdomadaire.

## 1.37 — Répartition des rapports d'espionnage (aide au raid)

- Encadré « Cibles » de la messagerie : au-dessus du tableau, deux rangées de cases cliquables (filtre) avec le nombre de rapports et le butin cumulé :
  - Contenu : ressources seules (à nu, butin ≥ 100 k), ressources + défense, ressources + flotte, flotte seule (butin < 100 k, cible de destruction et recyclage), vides, flotte inconnue (à resonder) ;
  - Ancienneté : < 15 min, 15 min – 1 h, 1 – 6 h, 6 – 24 h, > 24 h.
  - L'infobulle donne les GT nécessaires pour tout piller dans la case.
- « Retirer toutes les cibles » : confirmation par un second clic, plus de boîte du navigateur.

## 1.38 — InfoCompte recalculé comme l'original

- Repris d'InfoCompte 12 (script utilisateur, code fourni par Stéphane) : coût d'un niveau = tronc(base × facteurⁿ⁻¹ × n pour les formes de vie), additionné niveau par niveau ; table des 155 bâtiments et recherches (dont formes de vie) reprise telle quelle.
- Nouvelle catégorie « Formes de vie » (bâtiments et recherches de chaque planète), absente avant : c'était l'écart principal.
- Flotte = points officiels − tout le reste (vaisseaux à quai et en vol), comme l'original ; la flotte à quai de la page Empire n'est plus qu'un repère (colonne « À quai »). Sans points officiels, repli sur la flotte à quai, signalé.
- Indestructibles = total − bâtiments des lunes − flotte − défense, comme l'original.

## 1.39 — Journal lu dans les données du jeu (comme OGame Tracker)

- Champs relevés dans l'extension OGame Tracker (code fourni par Stéphane) : messages de type 25 (combat), 32 (exploitation de débris), 41 (expédition), 61 (découverte de forme de vie).
- Expédition : `data-raw-expeditionresult` (resources, darkMatter, fleet, delay, early, nothing, pirates, aliens, item, trader, lostFleet), `size`, `depletion`, `resourcesgained` (dont darkMatter), `technologiesgained` (vaisseaux trouvés par type), `itemsgained`, `navigation` (retard / avance).
- Exploitation de débris : `data-raw-recycledresources`, `targetcoordinates` (position 16 = débris d'expédition).
- Combat : vaisseaux perdus par type = `destroyedTotal` de mes flottes au dernier tour (`data-raw-combatrounds`) ; combat d'expédition (position 16) ; combat d'espionnage (attaquant = sondes seules).
- Découverte de forme de vie : `discoverytype`, `lifeform`, `lifeformgainedexperience`, `artifactsfound`, `artifactssize`, `lifeformalreadyowned` ; nouveau type de journal « discovery » (migration 013).

## 1.40 — État d'envoi sur chaque message, suppression après envoi

- Chaque message suivi (combat, recyclage, expédition, découverte) porte une étiquette : « ✓ Radar » envoyé, « ⏳ Radar » en attente, « ✗ Radar » échec, « • Radar » gardé dans le navigateur (envoi coupé). Le service worker garde les 5 000 derniers identifiants envoyés (`journalSent`).
- Message envoyé : bouton 🗑 qui clique la commande de suppression du jeu de ce message ; au-dessus de la liste, « Supprimer les N messages déjà envoyés à Radar » (second clic pour confirmer, suppressions une par une, 350 ms d'écart). Rien n'est supprimé sans clic du joueur.

## 1.41 — Récompenses d'anomalie (Orion) dans le journal

- Messages « Récompense d'anomalie livrée » : ressources (métal, cristal, deutérium, nourriture) et vaisseaux reçus, nom de la mission et coordonnées ; lus dans le bloc caché du jeu s'il y en a un, sinon dans le texte. Nouveau type « anomaly » (migration 014).
- Les vaisseaux reçus (récompenses, expéditions) comptent dans les gains pour leur coût (`shipsValue`).
- Site, Suivi du compte : activités « Récompenses Orion » et « Découvertes » (cartes, histogramme, journal).
- 1.41.1 : les vaisseaux reçus valent leur coût de construction en unités standard (1 cristal = 1,5 métal, 1 deutérium = 3 métal). Le site recalcule cette valeur lui-même (migration 015 pour les entrées déjà reçues). La fenêtre de détail montre le gain total, les ressources et le tableau des vaisseaux reçus avec leur valeur.
- 1.41.2 : après une suppression par le bouton groupé (ou du dernier message visible avec 🗑), la rubrique est rechargée en relançant l'onglet actif ; si le jeu ne la remplace pas, la page est rechargée.

## 1.42 — InfoCompte : formes de vie séparées et envoi au site

- InfoCompte sépare « Bâtiments FDV » et « Recherches FDV » (identifiants 1x1xx et 1x2xx).
- Nouveau réglage « Envoyer la répartition de mes points » (coupé par défaut, jeton et accord requis) : au plus un relevé par heure, seulement si les chiffres ont bougé et une fois les points officiels connus. API `POST /api/v1/me/infocompte`, table `account_points` (migration 016).
- Site, Suivi du compte : « Répartition des points » groupée en Économie / Recherche / Militaire, progression sur la période, indestructibles, détail par planète et lune.
- Orion (résultats maximums, limite de découverte d'anomalies) : catégorie prévue côté site, pas encore lue ; ces points restent pour l'instant dans la flotte déduite.
- Messages : après une suppression, si aucune nouvelle liste n'apparaît, la page est rechargée.
- 1.42.1 : InfoCompte compte le Scanner d'anomalies interstellaires (45 : 90/45/15 ×1,5) et les modules du centre de contrôle (46 à 52) dans une catégorie « Orion » (économie), quand la page Empire les donne. Coûts repris de proxyforgame.com (même formule que les bâtiments). Les améliorations « résultats maximums » et « limite de découverte » restent à lire sur la page Orion.
- 1.42.2 : récompenses d'anomalie sans ressources ni vaisseaux (artéfacts, expérience des formes de vie « Expérience: total+gain ») désormais suivies ; site : artéfacts et XP FDV dans les cartes et la fenêtre de détail. Les retours de flotte portent « — Radar » : lus, volontairement pas comptés (ce qu'ils livrent est déjà compté par le recyclage, le pillage ou l'expédition).
- 1.42.3 : garde-fou (content/guard.js, chargé en premier) : après une mise à jour ou un rechargement de l'extension, les anciens scripts des onglets ouverts s'arrêtent (minuteries, observateurs) au lieu de lever « Extension context invalidated ». Recharger l'onglet relance la nouvelle version.
- 1.42.4 : InfoCompte lit les points du joueur sur la vue générale du jeu (#scoreContentField) et les préfère à l'API publique s'ils datent de moins de 24 h : la flotte (en vol comprise) est déduite même quand le site ne répond pas.

## Site — Suivi : expéditions en détail (23/12/2026)
Indicateurs (gain moyen, part sans gain, antimatière, vaisseaux trouvés et leur coût, flottes perdues, retours en avance/en retard, objets), systèmes visés classés par gain moyen, vaisseaux trouvés par type, taille des trouvailles, épuisement de la zone ; découvertes de formes de vie par résultat et XP par forme de vie.
- 1.42.5 : 🗑 sur un message : si le jeu laisse le message affiché 1,2 s après la suppression (vue compacte), la rubrique est rechargée pour montrer l'état réel.

## 1.43 — Joueurs et alliances en couleur, liens perso du menu

- **Marques de couleur** (content/marks.js, réglage `gx.colors`, actif) : depuis la fiche d'un joueur (clic sur son pseudo en galaxie), six couleurs (ennemi, à surveiller, cible, ami, allié, autre) pour le joueur (identifiant du jeu) et pour son alliance (sigle). Le nom est coloré partout où le jeu l'affiche avec son identifiant (galaxie, classements…) et la ligne de la galaxie porte un trait de la couleur. Gardé dans le navigateur, par univers ; inclus dans la sauvegarde.
- **Liens perso** (réglage `menu.links`, Alt+R › Raccourcis et fiches) : jusqu'à 12 liens http(s) ajoutés en bas du menu de gauche, ouverts dans un nouvel onglet.

## 1.44 — Réserve par planète, compteur d'emplacements après un envoi rapide

- **Réserve** (réglage `fleet.reserve`, panneau d'envoi façon AntiGame, ligne « Réserve ⚙ ») : ressources à garder et vaisseaux à laisser sur la planète (« Vaiss. » prend les vaisseaux choisis en ce moment). « Tous les vaisseaux » du jeu laisse la réserve de vaisseaux ; « toutes les ressources » (étape 2) et le bouton « »R » du panneau laissent la réserve de ressources. Gardée dans le navigateur, par planète.
- **Envois rapides** (sondes, recycleurs, depuis la galaxie, la fiche joueur ou un rapport) : la réponse du jeu (« miniFleet ») met à jour le compteur d'emplacements de la galaxie, les sondes et recycleurs restants ; le compteur passe en rouge quand tous les emplacements sont pris (page-bridge.js, monde MAIN).

## 1.45 — Expédition guidée (modèles de flotte) et collecte guidée

- **Modèles de flotte** (réglage `fleet.templates`) : « +🌌 » enregistre les vaisseaux choisis comme modèle d'expédition, « + » comme modèle simple (6 au plus, clic droit pour supprimer). Un clic sur un modèle choisit ces vaisseaux (dans la limite des disponibles, réserve déduite) ; pour une expédition, il vise aussi [galaxie:système:16] de la planète et choisit la mission Expédition. Le joueur envoie lui-même.
- **Collecte guidée** (réglage `fleet.collect`, transporteur préféré `collect.ship`) : planète de destination choisie une fois ; « Préparer » choisit les transporteurs nécessaires (3 % de marge), la cible, la mission Transport et charge tout (réserve gardée) ; « Suivante ▸ » ouvre l'envoi de flotte de la planète suivante de la liste. Aucun envoi automatique.
- 1.45.1 : après un envoi rapide réussi (sondes, recycleurs, depuis la galaxie ou Radar), la boîte des missions en haut de page et la liste des événements sont rechargées par les fonctions du jeu (getAjaxEventbox, refreshFleetEvents). Les réponses passant par fetch() sont aussi lues.

## 1.46 — Liste de constructions

- Réglage `buildlist` (actif). Dans l'encadré des coûts d'une fiche (bâtiment, recherche, formes de vie, Orion), « ＋ » ajoute le niveau visé (ou la plage cumulée) à la liste.
- Vue d'ensemble, encadré « Constructions prévues » : groupé par planète (recherches à part), niveau visé et niveau actuel, coût, ce qui manque d'après les ressources à quai du dernier relevé (dans l'ordre de la liste), « ✓ fait » quand la page Empire ou les recherches montrent le niveau atteint, lien vers la fiche du jeu, retrait un par un ou des lignes faites.

## Site — menus réglables, partage du suivi, publication Discord (23/12/2026)

- **Menus** : Admin › Menus du site (réglage `menus` de app_setting, service `Radar\Service\Menus`). Masqués par défaut : Univers et Outils. Un menu masqué disparaît de la navigation (haut et barre du bas) ; ses pages restent joignables ; un administrateur le voit barré.
- **Partage du suivi** : /compte/suivi › « Partager ce suivi » crée un lien /partage/{jeton} (24 h, 7 j, 30 j ou sans fin ; 10 au plus), en lecture seule, sans journal détaillé ni messages du jeu, non indexé ; compteur de vues ; retrait immédiat (migration 017, table share_link).
- **Discord** : « Publier sur Discord » envoie un résumé sur 7 jours (rapports, gains, pertes, bilan, points InfoCompte) et le lien vers un salon, par un webhook déjà enregistré dans Mon compte › Alertes.

## Site — page /toolkit : présentation de l'extension et avant-première (23/12/2026)

- Page teaser (menu « Extension », réglable dans Admin › Menus du site) : espionnage, galaxie, envoi de flotte, empire et InfoCompte, suivi du compte, avec captures (public/assets/img/toolkit, données de démonstration). Pas de mention des alertes : retirées de la première version publique.
- Inscription en avant-première (table waitlist, migration 018) : double confirmation par e-mail, lien de désinscription dans chaque e-mail, champ piège anti-robot, 6 essais par heure et par IP ; adresses non confirmées effacées après 7 jours (maintenance). Admin : nombre d'inscrits et export CSV (/admin/toolkit.csv). Mentions et données complétées.
- Bêta-testeurs (migration 019) : formulaire « Deviens bêta-testeur » sur /toolkit (pseudo et univers obligatoires, façon de jouer facultative), double confirmation ; Admin › Candidatures bêta-testeur : accepter / refuser / remettre à examiner, e-mail au candidat avec message facultatif (lien de la version de test). Export CSV avec l'état bêta.

## 1.47 — Bêta-test : suivi des bugs

- Extension : « 🐞 Signaler un bug » en haut du panneau Alt+R ouvre /beta/nouveau sur le site, prérempli avec la version, le navigateur et la page du jeu (partie concernée déduite).
- Site, /beta (migration 021) : réservé aux bêta-testeurs acceptés (candidature acceptée avec la même adresse, case `beta_tester` du compte, ou administrateur). Signalement : type (bug, suggestion, question), partie, gravité, description, étapes, version, navigateur, page, capture PNG/JPEG/WebP ≤ 1 Mo (gardée en base, visible de l'auteur et de l'équipe). Échanges sous chaque signalement ; l'administrateur change l'état (nouveau, confirmé, en cours, corrigé en version X, fermé, non retenu, doublon). E-mails : aux administrateurs à chaque signalement ou message d'un testeur, au testeur à chaque réponse ou changement d'état. Lien « Bêta » dans le menu et encadré dans Mon compte pour les testeurs ; l'e-mail d'acceptation indique l'adresse du suivi.
- Mon compte : canaux d'alerte lisibles sur téléphone (boutons sous le nom).

## 1.48 — Version publique sans alertes

- `node extension/build.mjs` construit deux versions à partir des mêmes sources :
  - `dist/chrome`, `dist/firefox` : version complète (développement, tes tests) ;
  - `dist/public-chrome`, `dist/public-firefox` : **première version publique et bêta**, sans la partie alertes (alerte d'attaque, menaces Orion, relève des missions d'anomalie) : `content/alerts.js` n'est pas dans le paquet, l'onglet et la section Alertes sont masqués, le service de fond ignore les alertes.
- `lib/flavor.js` (généré) dit ce qui est actif : `globalThis.RadarFlavor = { name, alerts }`.
- Les rappels de retour de flotte restent dans les deux versions.
- Description du manifeste mise à jour (127 caractères, limite Chrome 132).

## 1.49 — Plan de développement

- L'encadré Empire (vue d'ensemble et Alt+R › Empire) remplace « Prochaines mines les plus rentables » par un **plan de développement** : mines de chaque planète, technologie plasma (gain sur toutes les planètes) et astrophysique + nouvelle colonie (sur le modèle de ta planète médiane), classées par temps d'amortissement.
- Conseils au-dessus du tableau : place de colonie libre, deutérium sous 12 % de la production, cristal faible par rapport au métal.
- Principes repris des guides (Gameforge, forums) : mines et énergie d'abord, puis plasma, puis astrophysique ; le tri par amortissement les départage.
- Correction : le calcul des mines rentables utilisait une table de coûts inexistante (`BCOST`) et plantait dès qu'une mine avait une production relevée.

## 1.50 — Orion : valeur par lithium et danger (inspiré d'EasyPTRE)

- Nouveau module `content/orion.js`, actif seulement sur le centre de contrôle (`component=orion`). Réglages Alt+R › Orion : `orion.value` (actif par défaut), `orion.danger` (désactivé par défaut : il envoie galaxie:système au site).
- **Scanner** : badge « MSU/Li » sur chaque résultat (récompenses en MSU 1 / 1,5 / 3 divisées par le coût en lithium), coloré selon un seuil (20 par défaut : vert au-dessus, orange au-dessus de la moitié, rouge en dessous), avec la durée équivalente en production de lithium. Barre de tri : ordre du jeu, MSU par lithium, MSU total, livraisons d'abord ; seuil, portée et top réglables. Les vaisseaux aléatoires et objets ne sont pas comptés (signalés par ＋).
- **Missions** : même badge, plus les récompenses déjà gagnées.
- **Production de lithium** : la ligne ∑ de l'onglet est mémorisée par univers (`orionLiProd`).
- **Danger** : badge Calme / Prudence / Danger sur chaque anomalie ; clic = détail (joueurs du système, top militaires à ±portée systèmes, lunes). Calculé par le site : `GET /api/v1/orion-danger?host=&cs=g:s,…&range=&top=&me=&ally=` (données publiques, toi et ton alliance exclus, inactifs/vacances ignorés, univers circulaires gérés). Seules les coordonnées galaxie:système sont envoyées. Résultats gardés 30 min.
- Idées reprises d'EasyPTRE (GeGe_GM, licence MIT), code réécrit.

### 1.50.1
- Missions Orion : le badge compare ce qui est **déjà gagné** au **coût de récupération affiché sur le bouton** « Récupérer les récompenses » (et non plus au coût total de la mission). Les vaisseaux gagnés sont comptés à leur coût de construction (MSU) ; seuls les « vaisseaux aléatoires » encore à venir (fourchette) restent hors calcul.
- Le badge et le danger passent sur une ligne à part sous le titre : le nom de la mission n'est plus tronqué.

### 1.50.2
- Missions Orion : rentabilité et danger regroupés dans un encadré à gauche de « Récupérer les récompenses » (espace vide du jeu) : MSU/Li en gros et en couleur, « gagné … MSU · durée de lithium » en dessous, puis le badge de danger. L'en-tête de la mission reste celui du jeu ; le détail du danger s'ouvre sous la barre d'actions.

## 1.51 — Joueur ciblé dans l'envoi de flotte (AntiGame 13.1)

- Panneau d'envoi, sous « Cible » : ligne **Joueur** avec le pseudo donné par le jeu (« Pseudo du joueur ») ou vu dans tes passages en galaxie. Réglage `fleet.target` (actif par défaut, purement local).
- Option `fleet.targetInfo` (**désactivée par défaut**, car elle interroge Radar) : alliance, rang général, rang militaire et statut (inactif en gris, vacances en bleu, hors-la-loi en rouge), via `/api/v1/planetes-joueur`. Une requête par coordonnées, gardée pour la page.

## 1.52 — Espionnage : les lignes du jeu enrichies (au lieu du tableau « Cibles »)

- Nouveau module `content/spyrows.js` (réglage `spy.rows`, actif par défaut), sur la vue compacte des messages d'espionnage. Il lit les données que le jeu place dans chaque ligne (`.rawMessageData`).
- Colonnes ajoutées dans l'en-tête et dans chaque ligne, après « Ressources » : **Butin**, **Transp.** (GT), **Fl. / Déf.** (pastilles rouge/orange, « à nu » en vert, « pas tout vu » en gris), puis une colonne **Radar** avant « Actions » : ⚔ attaquer (page d'envoi préremplie, tu envoies), ≈ simuler, ＋ cibles d'alliance (ce sont les boutons du bandeau Radar du rapport).
- Liseré à gauche selon le contenu, activité colorée, détail ressources / flotte / défense au survol. Un clic sur la ligne ouvre toujours le rapport complet (comportement du jeu).
- Barre au-dessus de la liste : résumé (cibles, à piller, à nu, attaquées masquées), tri par butin, filtres ressources seules / défense / flotte, moins d'1 h, masquer les attaquées. Choix mémorisés par univers (`spyRowsCfg`).
- L'ancien tableau « Cibles » (`inline`) passe **désactivé par défaut** (doublon des lignes du jeu).

### 1.52.1
- Allègement : la colonne « Ressources » du jeu est remplacée par le Butin (transporteurs en petit dessous), le simulateur reste le bouton du jeu (Radar garde ⚔ et ＋), pastilles adoucies, barre de filtres sur une ligne. Le tableau « Cibles » ne s'affiche plus quand les lignes enrichies sont actives. Correction : les boutons Radar manquaient quand la ligne était traitée avant le bandeau du rapport.

## 1.53 — Thème « Radar » (refonte visuelle, étape 1)

- Nouveau thème `radar`, **par défaut** pour qui n'a jamais choisi de thème : les couleurs et formes de la maquette (ardoise #0e1620, cartes #121c27 arrondies à 10 px, boutons 26 px arrondis, survol orange, police Inter / Segoe UI, 12 px). Les autres thèmes restent dans Alt+R › Réglages › Apparence.
- Les modules injectés dans les pages (Orion, lignes d'espionnage, panneau de flotte) utilisent déjà la même palette.

## 1.54 — Refonte visuelle, étape 2

- **Synthèse du compte** (Alt + C, ou bouton « Compte » en haut du tiroir Alt+R) : fenêtre au style de la maquette avec jauge de répartition des points (économie, recherche, militaire, Orion), indestructibles, classements publics s'ils sont connus, production heure / jour / semaine (lithium compris), plan de développement (6 premières lignes), technologies clés, flotte à quai et sa valeur, lithium. Données déjà relevées par l'extension (Empire, vue générale, Orion) ; rien de nouveau n'est envoyé.
- **Boutons modernes** : bandeau Radar sous les rapports (carte, pastilles douces, boutons 28 px, Attaquer en dégradé orange), boutons ⚔ / ＋ des lignes compactes en icônes au trait, et boutons du jeu de ces lignes restylés (26 px, icônes 14 px au lieu de 8 px ; apparence seulement).
- **Interrupteurs des réglages** lisibles avec le thème Radar : éteint = piste grise, allumé = piste orange et bouton blanc à droite (le style des boutons masquait l'état).
- En-tête du tiroir : « Compte » et « 🐞 Bug » sur une ligne.

### 1.54.1
- Espionnage : la barre de tri et de filtres et les colonnes Radar disparaissent dès que la liste affichée ne contient plus de rapports d'espionnage (onglets Divers, Combats…) ; elles restaient affichées après un changement d'onglet.

### 1.54.2
- Lignes d'espionnage moins tassées : une seule ligne par cellule (pseudo en entier ou coupé proprement), largeurs ajustées, flotte et défense en deux pastilles courtes (titre au survol), boutons ⚔ et ＋ regroupés au début de la colonne Actions avec un séparateur, boutons du jeu 22 px.

### 1.54.3
- Messages : le bouton « Supprimer les N message(s) déjà envoyés à Radar » reste tout en haut de la liste (avant le premier message, quel qu'il soit, et collé en haut au défilement). Il se plaçait avant le premier message compté, donc parfois au milieu. Style moderne.

## Site — Suivi : statistiques par jour (Orion en détail)

- Page **Suivi** (`/compte/suivi`, aussi en partage) : nouvelle section « Statistiques par jour » (heure de Paris), avec par jour combats, recyclages, expéditions, **Orion** (gains, dont vaisseaux, artefacts · XP), découvertes, pertes et net. Les 14 derniers jours sont affichés, le bouton « Voir les N jours précédents » déplie le reste (90 jours au plus).
- Au-dessus, la **courbe Orion** : gains des récompenses d'anomalie par jour, jours sans récompense en creux, dates de début et de fin, dernier jour, moyenne par jour actif et nombre de récompenses.
- Graphiques d'évolution au-dessus du tableau : Orion en grand (barres par jour, **moyenne glissante 7 jours** en courbe, **cumul** en pointillés, tendance des 7 derniers jours contre les 7 précédents), puis Combats, Recyclages, Expéditions et Net du jour en petit, avec leur tendance. Affichés à partir de 3 jours de période.
- Nouvelle période **« Aujourd'hui »** (depuis minuit, heure de Paris), à côté de « 24 h » ; elle est comparée à hier de minuit à la même heure, et le graphique est par heure.

## 1.55 — Refonte visuelle, étape 3 : panneau d'envoi de flotte

- Panneau d'envoi au thème Radar : fond ardoise arrondi, champs sombres (fini les champs gris clair), boutons 24 px arrondis avec survol orange, « tout charger » en dégradé orange, « tout à 0 » en rouge discret, vitesses en pastilles, icônes de mission arrondies, chiffres alignés.

### 1.55.1
- Messages : la suppression groupée emporte aussi les retours de flotte marqués « — Radar » (rien à envoyer, déjà comptés par leur rapport). Bouton : « Supprimer les N message(s) déjà traités par Radar ».

## Site — Suivi plus lisible
- Page Suivi (et partage) en chapitres numérotés : Vue d'ensemble, Jour par jour, Analyses, Compte ; sommaire collant en pilule qui surligne la section en cours.
- Tableau jour par jour replié par défaut ; graphiques dessinés seulement à l'approche (emplacement animé pendant le chargement) ; apparitions au défilement, compteurs animés des indicateurs, barres qui montent et courbes qui se tracent, survol des cartes. Animations coupées si le système demande moins d'animations.
- **Onglets** (vraie barre d'onglets soulignée, icône par onglet, nombre de rapports sur Journal, onglet actif surligné et rattaché au contenu ; titres en double retirés) : Vue d'ensemble, Jour par jour, Analyses, Expéditions, Compte, Partager et Journal (ces deux derniers sur ta page seulement) ; un seul chapitre affiché, transition douce, flèches gauche/droite au clavier, l'onglet ouvert est gardé dans l'adresse (#par-jour…) et les liens internes (#journal depuis les cartes d'activité) ouvrent le bon onglet.

### 1.55.2
- Envoi du journal : les gros rapports (combats d'anomalie à vagues) bloquaient l'envoi (« ✗ Radar ») : un lot de 25 rapports complets pouvait dépasser la limite de 2 Mo du serveur, et tout le lot était refusé. Désormais, les données complètes de plus de 60 ko ne sont pas envoyées (le serveur ne les gardait pas), les lots sont limités à ~1,2 Mo, et un lot refusé pour sa taille est renvoyé sans les données complètes au lieu de bloquer la file.

## 1.56 — Refonte visuelle, étape 4 : scanner Orion

- Chaque anomalie du scanner a un bandeau Radar sous son titre : MSU par lithium en grand et en couleur, « X MSU pour Y Li · durée de production », danger à droite (si activé). L'en-tête du jeu n'est plus encombré.
- Barre de tri en sélecteur segmenté (Ordre du jeu / MSU / lithium / MSU total), « Livraisons d'abord » en pastille, seuil, portée et top rangés dans un menu « Réglages ».

## 1.57 — Refonte visuelle, étape 5 : galaxie et liste des événements

- Galaxie : rond de fiche joueur bleu Radar (survol animé), pastilles de butin arrondies aux couleurs douces (vert à nu, rouge risqué, barré si déjà attaqué), rangs en petites étiquettes, débris dans la police et les couleurs Radar, cadres envoyé / échec arrondis.
- Liste des événements : résumé en carte (chiffres mis en avant, ressources en orange), bouton de rappel 28 px en dégradé orange, sous-lignes en police Radar.

### 1.57.1
- Thème Radar : les boutons principaux (« Relever l'activité », « Fiche complète sur Radar Galactique », « Ouvrir la vue des planètes »…) avaient perdu leur fond orange et restaient en texte sombre sur fond sombre ; ils sont de nouveau en dégradé orange, texte blanc, 30 px. Fiche joueur : texte 13 px, gris plus clair, lignes plus aérées. Boutons désactivés à demi-transparents.

### 1.57.2
- **Correctif important** : les raccourcis clavier (N = système suivant du balayage, touches de mission 1 à 0, Alt+C, raccourcis des messages) prenaient la frappe dans les champs de Radar (Shadow DOM : la page voit le panneau, pas le champ). Taper un « n » dans la clé API pendant un balayage de galaxie changeait de système et rechargeait la page. Tous les raccourcis lisent maintenant la vraie cible (`composedPath()[0]`) et ignorent la saisie dans un champ.

### 1.58.0
- **Répertoire des anomalies Orion** (Galaxie, encadré « Anomalies », réglage `gx.anomalies`) : chaque système que tu affiches est relu et ses anomalies sont gardées dans le navigateur — position, PvE / PvP, niveau, difficulté (étoiles), heure de disparition, date du relevé. Filtres (type, niveau minimum, galaxie), tri (plus proches, niveau, disparition), lien vers le système. Anomalies disparues ou expirées retirées à chaque passage.
- **Balayage guidé des anomalies** : galaxie et plage de systèmes, systèmes vus dans l'heure sautés, couverture « n / N systèmes vus depuis 24 h ». Comme le balayage existant : touche N ou bouton, une page par appui ; aucun scan automatique, n'utilise pas le scanner d'anomalies du jeu, rien n'est envoyé.

### 1.59.0
- **Bouton « Radar » plus visible** : libellé et raccourci toujours affichés, liseré orange ; badge « Mise à jour » quand une nouvelle version existe.
- **Guide de premier lancement** (3 étapes : présentation, apparence et fonctions essentielles, liaison au site facultative). Rouvrable par le bouton « Guide » du panneau.
- **Mise à jour** : section « Mise à jour » (version installée, « Vérifier maintenant », vérification quotidienne en option). Simple lecture de `/extension/version` sur le site, aucune donnée envoyée ; l'extension ne se remplace jamais seule, elle affiche la marche à suivre. Téléchargement sur `/extension` (bêta-testeurs).
- **Galaxie** : un seul encadré « Radar · Galaxie » à onglets (Anomalies, Changements, Balayage guidé) au lieu de deux encadrés et deux balayages.
- **Envoi des rapports** : après un échec (ex. HTTP 502 pendant une mise à jour du site), nouvel essai automatique une minute plus tard, puis à chaque passage dans la messagerie.

### 1.59.1
- Correctif : le panneau Radar affichait « null » sous son titre quand aucune mise à jour n'était connue.
- Guide en ligne illustré : https://radargalactique.com/extension/guide

### 1.59.2
- **Rapports d'espionnage refaits** : chaque ligne est une grille titrée (Cible, Butin, Flotte, Défense, Activité) avec un en-tête aligné et triable. L'état de la cible est écrit en clair (À nu, Défendue, Flotte, Non vue), la flotte et la défense ont chacune leur colonne avec icône (« aucune » ou « ? » si non vue), l'activité dit « Actif », « n min » ou « Inactif » avec l'âge du rapport dessous. Bouton « Attaquer » libellé ; les boutons du jeu (simulateur, partage, favori…) sont rangés derrière « ⋯ ».

### 1.59.3
- **Correctif important** : avec seulement des recycleurs, l'envoi de flotte forçait la cible en champ de débris et la mission Recycler, même vers sa propre planète ou lune (transfert lune → planète impossible). Désormais : vers ses propres planètes et lunes, mission Stationner (ou la dernière utilisée) sans toucher au type de cible ; vers une autre cible, le champ de débris n'est proposé qu'une fois, et plus jamais si le joueur a choisi lui-même planète, lune ou débris.

### 1.60.0
- **Ne pas sonder** : bouton « 🚫 Ne pas sonder » dans la fiche d'un joueur (raison facultative : pacte, ami, piège…). Le joueur est signalé dans la galaxie (étiquette, sonde grisée) et dans les rapports d'espionnage ; la sonde du jeu et les liens 👁 de la fiche demandent confirmation. Onglet « Ne pas sonder » dans l'encadré Radar · Galaxie pour gérer la liste. Partage avec l'espace d'alliance en option (`nospy.share`, coupée par défaut).
- **Anomalies partagées avec l'alliance** (option `anom.share`, coupée par défaut) : les anomalies que tu vois sont envoyées à ton espace d'alliance (position, niveau, PvE/PvP, étoiles, disparition), et celles des autres membres s'ajoutent à ton répertoire (étiquette au nom du membre, filtre « Vues par moi / par l'alliance »). Les systèmes revus sans anomalie retirent celles qui ont disparu.
- **Phalange** : niveau de la phalange de capteur de tes lunes (page Installations de la lune, ou page Empire) ; en tête de l'encadré Radar · Galaxie : « Ce système est sous ta phalange [x:y:z] » ou la plus proche et sa distance (portée = niveau² − 1 systèmes).
- **Orion, livraisons** : nombre de grands ou petits transporteurs pour ramener la récompense, avec le bonus de fret de ton hyperespace.
- **Espionnage** : bouton « Simuler » dans chaque ligne, à côté d'« Attaquer ».
- **Serveur** : contrôle des doublons à la réception du journal (même événement à 2 s près, même rapport de combat) et des rapports partagés (même clé).

### 1.60.1
- **Correctif** : un rapport d'espionnage ouvert en détail pouvait être enregistré comme expédition (il contient « Technologie d'expédition » et les ressources de la cible), d'où de faux gains et de fausses « meilleures expéditions ». La lecture du texte n'est plus utilisée que pour les vieux messages sans bloc de données du jeu, et jamais pour un rapport d'espionnage. Le site refuse aussi ces entrées et l'admin (Stockage) les retrouve et les supprime.

### 1.65.3

- Anglais : quelques textes de plus (guide de bienvenue, répertoire des anomalies, jours).

### 1.65.2

- Recycleurs nécessaires sous un rapport de combat : fret d'un recycleur déduit des champs de débris vus en galaxie (le jeu y affiche le nombre de recycleurs : champ / nombre ≤ fret < champ / (nombre − 1), bornes resserrées à chaque champ, stockage `recyclerCap`). Prioritaire sur le fret lu sur la page Flotte, qui pouvait être le fret de base.

### 1.65.1

- Langues en fichiers : `lib/lang/<code>.js` (`en.js` pour l'anglais), chargés automatiquement par la construction (manifeste et panneau). Langue du jeu si un fichier existe, sinon anglais ; réglage Radar › Apparence › Langue liste les fichiers présents. Modèle : `node lang-template.mjs <code> "<Nom>"` ; mode d'emploi `lib/lang/README.md`.

### 1.65.0

- Interface en anglais : `lib/i18n.js` traduit à l'affichage les textes de Radar (encadrés, Shadow DOM, panneau, boîtes de dialogue) avec `lib/i18n-en.js` (≈ 1 100 textes). Langue du jeu par défaut, réglage Radar › Apparence › Langue (auto / français / English). Les pages du jeu ne sont pas touchées.

### 1.64.3

- Récupération des missions Orion : le diagnostic s'envoie au support Radar Galactique.

### 1.64.2

- Version publique : styles des fonctions absentes retirés (`/* @strict-remove */` dans les CSS).
- Dépôt propre : site complet + version publique de l'extension (`bin/export-public-repo`, fichiers dans `extension/public-repo/`).

### 1.64.1

- Version publique : restes retirés (réglages d'envoi direct, état des alertes et des rappels, rafraîchissement de l'onglet Alertes du panneau qui provoquait une erreur) ; marques en ligne `/*@strict-remove*/…/*@strict-end*/` ; `lib/flavor.js` réduit au nom de la version.
- Dépôt séparé pour la version publique (voir `bin/export-public-repo`).

### 1.64.0 — version publique conforme aux règles ToolDev

- La version publique (`dist/public-*`, paquets `public-chrome` / `public-firefox`) est construite sans ce que les règles du forum Origin interdisent (fil 29) : blocs `// @strict-remove … // @strict-end` retirés à la construction, lignes `// @strict-add` activées (`build.mjs`, `strictify`).
  - Retiré : alertes d'attaque et menaces Orion (`alerts.js`, onglet Alertes du panneau et du tiroir), rappels de retour de flotte (notifications), permissions `notifications` et `alarms`.
  - Retiré : envois de flotte en un clic par la fonction du jeu (sondes depuis le bloc des planètes, recycleurs depuis un rapport de combat ou un champ de débris) ; il reste les pages d'envoi préremplies, où le joueur clique sur « Envoyer ».
  - Retiré : requêtes au serveur du jeu faites par l'extension (relève des missions Orion, vérification de cible lancée par Radar à l'étape 1 et au changement de vaisseaux, rechargement de la boîte des missions après un envoi rapide).
  - Retiré : suppression groupée des messages (plusieurs actions pour un clic) ; le 🗑 d'un message reste.
  - La vérification de mise à jour (si demandée) se fait sans minuteur, au plus une fois par jour à l'ouverture d'une page du jeu.
  - Gardé, avec accord explicite et coupé par défaut (règle 8 : consentement explicite et éclairé) : envoi du journal, de mes planètes, des systèmes vus, d'InfoCompte, partages d'alliance, recherches de rang et de danger.
- Correctifs : galaxie, l'erreur `changed is not defined` (depuis 1.58) arrêtait les pastilles et le relevé d'activité ; le fret réel des transporteurs (1.62) n'était pas dans la bibliothèque de calcul copiée depuis le site.

### 1.63.0

- File de raids : bouton « Enchaîner N raids » dans la liste des rapports d'espionnage (cibles affichées, filtres et tri appliqués). Chaque page d'envoi s'ouvre préremplie ; un panneau « File de raids · 2 / 5 » propose Suivant, Passer, Rouvrir et Arrêter. Le joueur clique lui-même sur « Envoyer » à chaque cible ; rien n'est envoyé automatiquement. La file expire après 3 h.

### 1.62.0

- Rapports d'espionnage : bouton « 2e vague » (butin qui restera après le premier raid gagné et transporteurs nécessaires) dans le bandeau et lien « 2e » dans la colonne Butin. Réglage : tiroir Radar › Général › Bandeau des rapports.
- Transporteurs (raids, livraisons Orion) et recycleurs comptés avec le fret réel lu sur la page Flotte, tous bonus compris (classe, hyperespace, formes de vie).

### 1.61.1

- Recycleurs nécessaires : fret réel des recycleurs lu sur la page Flotte.

### 1.61.0
- **Fleetsave** (panneau d'envoi, réglage `fleet.save`) : sous les vitesses, heure d'arrivée et de retour à la vitesse choisie ; au survol de chaque vitesse, sa durée et ses heures ; champ « Revenir vers HH:MM » qui propose la vitesse ramenant la flotte au plus près après l'heure voulue, un clic la règle (missions sans retour : heure d'arrivée). Calcul depuis la durée donnée par le jeu, à une ou deux secondes près ; heures de ton ordinateur.
- **Phalanges ennemies** : la phalange de capteur des lunes espionnées est retenue (même après suppression du rapport). Dans l'encadré Radar · Galaxie, alerte « Sous phalange ennemie » quand le système affiché est à portée ; dans la synthèse (Alt + C), carte « Phalanges ennemies » : tes planètes observables et par qui.
