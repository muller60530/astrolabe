# Demande d'accès à l'API des rapports (à poster par Stéphane)

Où : forum des développeurs OGame (forum.origin.ogame.gameforge.com), sous-forum « Submissions & API Requests ».
Lire d'abord les sujets épinglés de ce sous-forum : ils donnent le modèle de demande attendu.
Ne jamais publier la clé reçue. Elle se met uniquement sur le serveur, dans `~/radargalactique/.env` :
`OGAME_REPORT_API_KEY=…` (saisie au clavier sur le serveur, jamais dans une discussion), puis `docker compose up -d`.

---

**Title:** API access request – Radar Galactique (report converter)

Hello,

I run **Radar Galactique** (https://radargalactique.com), a non-commercial fan site for OGame statistics and tools
(rankings, history charts, galaxy view, combat simulator, combat report converter). The consultation thread for the
site is: [lien vers le sujet de consultation du site].

I would like to request access to the **Reports API** (combat, recycle, espionage reports).

**What it is used for**
- Converting combat reports for forums and Discord from the key behind the in-game "API" button (`cr-…`),
  optionally adding the recycle reports that followed (`rr-…`) to compute the real profit of a raid.
- Filling the combat simulator from an espionage report key (`sr-…`).

**How it works**
- A key is only read when a player pastes it on the site and asks for it. There is no crawling, no background job,
  no bulk retrieval.
- Each report is fetched once and cached on our server (reports never change), so a key costs one request at most.
- Players choose what is shown when they share a report (player names, coordinates and technologies can be hidden).
- The access key stays on the server and is never exposed to browsers.
- No in-game action is automated. Source code is available on request.

**Expected volume:** low, a few dozen requests per day at most in the beginning.

**Contact:** [pseudo forum] · [adresse e-mail du site]

Thank you!
