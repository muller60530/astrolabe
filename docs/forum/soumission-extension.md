# Submission — Radar Galactique Companion 1.64.0

> À poster dans **Submissions & API Requests** (forum Origin), nouveau sujet, label « Submission », en suivant le gabarit du fil 332.
> Avant de poster :
> - remplacer les `<…>` (pseudo forum, e-mail) ;
> - joindre les deux paquets publics `radar-galactique-companion-1.64.0-public-chrome.zip` et `…-public-firefox.zip` (ce sont aussi les sources : code non minifié) ;
> - joindre 4 à 6 captures (guide en ligne : https://radargalactique.com/extension/guide) ;
> - **geler le code** : tag git `companion-1.64.0`, plus aucune version publiée jusqu'à la fin de la revue.
> Le texte est en anglais (forum international). Titre proposé : **[Submission] Radar Galactique Companion – browser extension + radargalactique.com**

---

**1. Tool Information**
- Tool Name: Radar Galactique Companion
- Current Version: 1.64.0
- Author / Team: <forum name> (solo developer)
- Website / Repository: https://radargalactique.com — repository is private; full source is the attached package (unminified), and read access to the GitHub repository can be given to the reviewing ToolDev on request
- Support / Contact: <forum name> (private message) / <e-mail>
- License: AGPL-3.0
- Download Link: attached to this thread (Chrome and Firefox packages). Not published in any extension store; it will not be before toleration.

**2. Tool Classification**
Browser Extension (Manifest V3).
The companion website radargalactique.com receives data from the extension when the player has opted in (see 11), so it is also a **live data handler** and is submitted together with the extension. The website's own statistics come from the official public API only.

**3. Browser / Platform Compatibility**
- Supported: Chrome, Edge, Brave, Opera (Chromium 114+, side panel); Firefox 128+ (sidebar).
- Permissions: `storage`, `sidePanel` (Chromium only); host access to `https://*.ogame.gameforge.com/*` (read the pages the player opens) and `https://radargalactique.com/*` (website API). No `notifications`, no `alarms`, no `tabs` scripting, no remote code.

**4. Supported OGame Languages / Communities**
All communities. Game data is read from the official `<meta name="ogame-…">` tags and from the hidden data blocks the game puts in messages (`data-raw-*`), which do not depend on the language. A few text fallbacks (old messages without data block) recognise French and English.
Recommendation / known limit: the interface is currently in **French only**. An English translation of the interface and documentation is planned before any public release; I can provide it during the review if required.

**5. Tool Description**
A helper that adds information panels to the OGame pages the player opens (spy reports, combat reports, galaxy, fleet dispatch, empire, Orion control centre) and a side panel. It computes loot, cargo ships, flight times, profitability and account statistics locally from what the game already displays. It never sends a fleet, never clicks for the player and makes no request of its own to the game servers: every game action stays a player click on the game's own button. Uploads to radargalactique.com are off by default and need an explicit opt-in (token + consent checkbox).

**6. Complete Feature List**

*Spy reports (message view)*
1. Spy report rows rebuilt as a readable grid: target state (no fleet/defence, defended, fleet, not seen), loot according to the report's loot %, Large Cargos needed, fleet and defence value, activity and report age. Sortable columns, filters (resources only, defence, fleet, < 1 h, hide attacked). Data read from the row's hidden data block.
2. "Attack" button: a plain link to the game's fleet dispatch page with target, mission Attack and number of cargo ships prefilled in the URL (`component=fleetdispatch&galaxy=…&mission=1&am203=N`). The player checks and clicks the game's "Send fleet".
3. "2nd wave" link: same prefilled link, with the cargo ships needed for what remains after a first successful raid.
4. "Simulate": opens the radargalactique.com battle simulator in a new tab with the report in the URL fragment (`#…`, never sent to the server).
5. "Add to targets" (alliance space on the website) — upload, consent required (see 11).
6. Raid list ("Chain N raids"): opens the prefilled fleet dispatch page of the first displayed target. A small panel on the fleet dispatch page shows "Raid 2 / 5" with "Next", "Skip", "Reopen", "Stop". Each "Next" click opens **one** page (the next prefilled dispatch page); the player sends each fleet himself with the game's button. Nothing is sent or loaded automatically.
7. "Do not spy" list (pact, friend…): the player marks a player from his card; such players are tagged in the galaxy and in spy reports, and the game's probe icon asks for confirmation before the game sends probes.

*Combat, harvest and expedition messages*
8. Under a combat report: result seen from the player's side (losses, loot, debris, recyclers needed, moon chance), read from the hidden data block.
9. "Convert": opens the website's combat report converter with the combat in the URL fragment; nothing is stored unless the player clicks "Save" on the website.
10. "Recycle (N)": opens the galaxy system of the debris field in a window or the prefilled fleet dispatch page (mission Harvest, N recyclers); the player clicks the game's button.
11. Local journal of combats, harvests, expeditions and anomaly rewards read from the messages the player displays; account statistics in the extension (24 h / 7 / 30 days).
12. 🗑 next to a message already counted: one click = the game's delete command for **that one message** (no bulk deletion).

*Galaxy*
13. Loot badge next to planets that have a spy report, link to the prefilled attack page, player card (planets known from the public map and seen in the galaxy, missing planets from astrophysics level, ranks).
14. Activity shown by the game is noted **locally** (history per coordinates, at most once every 10 min); never uploaded.
15. Debris field size shown as numbers instead of the icon; highlight above a threshold.
16. Player and alliance ranks after names (from the public API via the website).
17. Changes since the public weekly map (planet gone, new planet), moved planets.
18. Guided sweep: list of systems to visit; "Next system" button or key N loads **one** system per press. No automatic browsing.
19. Orion anomaly directory: anomalies seen in the systems the player displays (position, level, difficulty, expiry), stored locally; guided sweep of systems as above.
20. Sensor phalanx info: own phalanx range (level read on the moon facilities page), and enemy phalanxes known from the player's own spy reports of moons ("this system is in range of …"). Static information shown when the player opens a system; no alarm, no sound, no notification.
21. Keyboard: A / D previous / next system, Enter redisplay — calls the game's own `submitOnKey` / `submitForm`, one key = one page.

*Fleet dispatch page*
22. Panel above the ships (modelled on AntiGame): ships, resources, capacity, consumption and duration (from `shipsData` and the game's fleet functions), cargo ships needed, mission icons numbered 1–0, speed buttons with arrival and return time, "Return at HH:MM" (proposes the speed that brings the fleet back closest after the chosen time; the click sets the game's speed bar).
23. Each click in the panel acts on the game's own form through its functions (`updateTarget`, `selectMission` if `isMissionAvailable`, speed bar, `updateMetal/Crystal/Deuterium`, `selectShip`). Mission proposed by default when the player chose none (last mission used for that kind of target; Expedition for position 16) — only when the game says it is possible, never over a player choice. "Send fleet" is never triggered by the extension.
24. Shortcuts: recent targets, own planets/moons; fleet templates (choose ships); reserve per planet (resources and ships to leave); guided resource collection ("Prepare" fills the form, "Next" opens the next planet's dispatch page — one page per click).
25. Arrows ↑/↓ in ship and coordinate fields (±1, Shift ±10, Ctrl ±100); remaining ships shown on ship images.

*Empire, account, costs*
26. Resources and production of all planets (read on each page the player opens and on the Empire page), totals, development plan sorted by payback time, InfoCompte-style point breakdown, build list with missing resources, costs in building/research cards, solar satellites needed.
27. Account summary window (Alt + C): points breakdown, production, key technologies, docked fleet.

*Orion control centre*
28. Scanner and missions: MSU per lithium badge, sorting of scanner results (local); cargo ships needed for delivery rewards.
29. Optional "danger" badge (off by default, consent): players and top military players around the anomaly's system, from public API data on the website.
30. "Recall" next to anomaly missions: makes the game's own recall button visible; the player clicks it (one click = the game's recall).

*Interface*
31. "Radar" button (Alt + R): settings drawer (every feature can be turned off), themes, data export/import (JSON), first-run guide, update check (see 7).
32. Optional: the browser tab title shows the countdown and type of the next event as displayed in the game's event box (no attack sign, no blinking, no sound).
33. Side panel (Chromium) / sidebar (Firefox): report view, flight time calculator, alliance target list with "claim 90 min" (website only), journal, settings.

No automation, no scheduled or delayed actions, no automatic page refresh, no polling of the game, no attack/fleet/building alarms, no sounds, no desktop notifications, no webhooks, no change to banners, premium content, shop or menu items, no copy of Dark Matter features.

**7. API Usage**
- **Game servers: none.** The extension makes no request to `*.ogame.gameforge.com`. It only reads the pages the player opens and calls functions of the game page in response to a player click (fleet dispatch form, galaxy navigation keys, message delete, Orion recall). It also listens to the game's own responses after the player's own quick actions (probe icon) to update the slot counter.
- **Official OGame API** (website only): `highscore.xml`, `players.xml`, `alliances.xml`, `universe.xml`, `serverData.xml`, `lobby.ogame.gameforge.com/api/servers`. Each file is requested once its `timestamp` + minimum refresh interval has passed (highscores hourly, players/alliances/serverData daily, universe weekly), with at most one retry every 15 min until the new file is published.
- **radargalactique.com API** (extension → website):
  - read: `GET /api/v1/universe` (universe settings, when a game page opens), `GET /api/v1/me`, `GET /api/v1/spaces/{id}/…` (alliance lists), `GET /api/v1/planetes-joueur` (player card, on click), `GET /api/v1/orion-danger` (opt-in), `GET /extension/version` (opt-in update check, at most once a day, no game data);
  - write, opt-in only (see 11): `/api/v1/me/journal`, `/api/v1/me/planets`, `/api/v1/me/galaxy`, `/api/v1/me/infocompte`, `/api/v1/reports`, `/api/v1/spaces/{id}/targets|anomalies|nospy`.

**8. UI Modifications**
All additions are marked "Radar" and drawn in a Shadow DOM so the game's styles are untouched:
- spy report rows (grid, extra columns, Attack / Simulate / 2nd wave), bar under opened spy and combat reports;
- small "✓ Radar" status and 🗑 on counted messages;
- galaxy: loot badges, rank labels, debris numbers, player card, one collapsible "Radar · Galaxy" box (anomalies, changes, guided sweep, do-not-spy list, phalanx line);
- fleet dispatch: panel above the ships, raid list panel (bottom right);
- overview: collapsible Empire / InfoCompte / build list boxes; events list restyled (no alert);
- Orion: badges and sorting bar;
- "Radar" button bottom right, settings drawer.
Screenshots: <captures jointes>.

**9. Screenshots / Demo**
<captures jointes> — illustrated guide: https://radargalactique.com/extension/guide — website: https://radargalactique.com. Tested on <univers de test>.

**10. Installation Instructions**
Chrome / Edge: `chrome://extensions` › Developer mode › Load unpacked › unzipped `public-chrome` folder.
Firefox: `about:debugging#/runtime/this-firefox` › Load temporary add-on › `manifest.json` of the unzipped `public-firefox` folder.
Then open any game page: a 3-step first-run guide appears (appearance, main features, optional link to the website). Everything works without an account; the website link is optional (token created in "My account › Companion extension").

**11. Data Handling / Privacy**
- **Stored locally** (browser storage): settings, spy reports read, local journal, empire data, activity seen in the galaxy, anomaly directory, do-not-spy list. Export / delete from the settings.
- **Sent externally: nothing by default.** Uploads need a personal token **and** the checkbox "I allow uploads to Radar Galactique"; each kind of upload is then a separate switch, off by default, with the exact content described next to it:
  - journal (combat, harvest, expedition and anomaly reward reports the player **displays** in his messages, including the game's data block — this contains fleet compositions of the combats) → the player's own account, for his account statistics page;
  - positions of the player's own planets and moons; systems the player displays in the galaxy (planet / moon ids, owner id, names, empty positions — no activity); point breakdown computed from his empire → website map and statistics;
  - one spy report, on click ("Add to targets" → the alliance space he chose; "Share" → share link);
  - anomalies seen and the do-not-spy list → his alliance space (separate switches);
  - danger badge and target rank: only galaxy:system / coordinates are sent; answers come from public API data.
- Nothing is read in the background: only pages the player opens. Never read or sent: private messages, session token or cookies, login data, account credentials.
- No analytics, no telemetry, no ads, no fees. Data can be deleted from the website account page.

**12. Source Availability**
Source available to reviewers: the packages are the source (plain, unminified JavaScript, no bundler, no obfuscation; the build script only copies files and removes the developer-only blocks). Read access to the GitHub repository on request.

**13. Changelog**
Version 1.64.0 (first submitted version)
- Added: everything listed in 6.
- Removed (compared with my development builds, to follow the Forbidden Features list): attack and Orion threat alerts, fleet return reminders and desktop notifications (`notifications` and `alarms` permissions removed); one-click probe and recycler sending through the game's quick-send function; every request made by the extension to the game servers (Orion missions reload, target check, event box reload); bulk deletion of messages.
- Changed: update check (opt-in) without timer, at most once a day when a game page is opened.

**14. Compliance Declaration**
I confirm that the tool does not automate gameplay, does not provide forbidden functionality (Forbidden Features thread), does not exceed permitted API usage, complies with the current OGame Origin tool guidelines, and is my own work. Some interface ideas are inspired by existing tolerated tools (AntiGame, EasyPTRE — MIT), but no code was copied. The code is frozen during the review and the extension will not be published in any store before toleration.
