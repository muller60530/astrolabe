# Submission — Radar Galactique Companion (browser extension)

> À poster dans **Submissions & API Requests** (forum Origin, board 12), label « Submission », en suivant le gabarit du fil 332.
> Avant de poster : remplacer les `<…>`, joindre les captures, et **geler le code** (tag git `companion-1.1.0`) jusqu'à la fin de la revue.

---

**1. Tool Information**
- Name: Radar Galactique Companion
- Version: 1.1.0
- Author / team: <your forum name>
- Website: https://radargalactique.com
- Repository: private GitHub repository, read access given to the reviewing ToolDev on request (or a zip of the source attached to this thread)
- Support contact: <your forum name> (private message) / <contact e-mail>
- License: AGPL-3.0
- Download: not published in any store; reviewers load it unpacked from the source (see 10)

**2. Tool Classification**
Browser extension (Manifest V3) + companion website radargalactique.com (statistics site built on the public OGame API). The website also receives data from the extension, but only when the player explicitly sends it (see 11), so I list it here as a "live data handler" for transparency.

**3. Browser / Platform Compatibility**
Chrome / Edge / Brave / Opera 114+ (side panel), Firefox 115+ (sidebar).

**4. Supported OGame Languages / Communities**
All communities. The extension reads the official `<meta name="ogame-…">` tags, which are language-independent. Spy and expedition message parsing currently recognises French and English labels; in other languages the player can still paste a report manually. Interface languages: French, English, German, Spanish.

**5. Tool Description**
A read-only side panel next to the game. It shows the loot and cargo ships needed for a spy report the player opens, computes flight times, shows the alliance's shared target list from the website, and keeps a local log of the player's expeditions. It never automates anything. Two exceptions to read-only, each on an explicit player click and each one click = one mission, through the game's own function `sendShipsWithPopup` (the one the galaxy uses for its spy icon and for "Harvest" on a debris field), with the game's own confirmation message: (1) in the galaxy view, the spy button of the player's planets block sends probes; (2) under a combat report, the "Recycle" button sends the number of recyclers needed for the debris field. Both can be turned off in the settings.

**6. Complete Feature List**
1. Reads the active universe, player name, alliance tag and active planet coordinates from the game's `<meta>` tags on pages the player opens. Kept in the browser only.
2. Under each spy report the player opens in the message view, adds one small bar showing "loot 50 %" and the number of Large Cargos needed, with three buttons:
   - "Simulate": opens radargalactique.com's battle simulator in a new tab with the report's resources prefilled (URL hash only, no upload);
   - "Add to targets": sends this report's coordinates, player name, resources, fleet, defence and activity to the alliance space the player chose (only with consent, see 11);
   - "Open in panel": shows the report in the side panel.
3. Side panel, "Report" tab: loot per wave, cargo ships needed, flight time to the target; manual paste of a report's text as a fallback; "Share" button creating a share link on the website (only with consent).
4. "Flight" tab: flight duration and deuterium between two coordinates, from the player's drive levels typed in the panel.
5. "Targets" tab: the alliance space's shared target list (read from the website), with "claim for 90 min" / "release" buttons that act on the website list only.
6. "Journal" tab: expedition results read from expedition messages the player opens, stored in the browser; 7-day summary; "Send my journal" button (only with consent).
7. Galaxy view, player's planets block: spy button per planet and moon; one player click sends the configured number of probes through the game's own espionage function (same as the galaxy spy icon). No other mission is ever sent; nothing runs without a click. Setting "send probes directly" can be turned off (it then opens the prefilled fleet page instead).
8. "Settings" tab: website address, personal token, alliance space, and the consent checkbox (off by default).

No notifications, no alarms, no timers, no background polling, no auto-refresh, no scheduled actions, no modification of game menus, banners or premium content.

**7. API Usage**
- Game servers: none. The extension makes no request to `*.ogame.gameforge.com`; it only reads pages the player has already opened.
- radargalactique.com API: on panel open, `GET /api/v1/universe?host=…` (public universe settings for flight times) and, if a token is set, `GET /api/v1/me` and `GET /api/v1/spaces/{id}/targets`. `POST` calls only on the player's click (see 6).
- The website itself only uses the public XML API (`highscore.xml`, `players.xml`, `alliances.xml`, `universe.xml`, `serverData.xml`) and `lobby.ogame.gameforge.com/api/servers`. Each file is requested once the `timestamp` + minimum refresh interval has passed (hourly for highscores, daily for players/alliances/serverData, weekly for universe), with at most one retry every 15 minutes until the new version is published.

**8. UI Modifications**
Only the bar described in 6.2, appended at the bottom of each opened spy report. Screenshot: <capture du bandeau sous un rapport>.

**9. Screenshots / Demo**
<captures du panneau : Rapport, Vol, Cibles, Journal, Réglages>. Website demo: https://radargalactique.com. Tested on Singularity (en_808).

**10. Installation Instructions**
`node extension/build.mjs`, then Chrome: `chrome://extensions` › Developer mode › Load unpacked › `extension/dist/chrome`; Firefox: `about:debugging` › Load temporary add-on › `extension/dist/firefox/manifest.json`. Open the side panel from the toolbar icon. Optional: create a token on the website (My account › Companion extension) and paste it in Settings.

**11. Data Handling / Privacy**
- Stored locally (browser storage): settings, the last 20 spy reports read, the expedition journal.
- Sent externally: nothing by default. The player must tick "I allow these uploads" in Settings (the panel lists exactly what each button sends), then click each time: "Add to targets" (one spy report → the chosen alliance space), "Share" (one spy report → share link), "Send my journal" (combat, debris-harvest and expedition report results → the player's own account).
- Opt-in, off by default: "Watch my anomaly missions in the background". OGame shows an incoming fleet on an anomaly (Orion) mission only on the Orion page, not in the event list nor the attack indicator. When the player turns this on, the extension re-reads the Orion › Missions page (one GET, like opening it) every 1–10 minutes (3 by default) while a game tab is open, from one tab only, and only if the player has anomaly missions. It reads only; it never clicks or sends anything to the game.
- Opt-in, off by default: "Target player: rank, military rank, status and alliance" in the fleet dispatch panel. It sends the target coordinates to Radar Galactique, which answers from public OGame API data. Without it, the panel only shows the target name that the game itself displays on the page.
- Opt-in, off by default: "Orion danger". On the Orion control centre (scanner and missions tabs), the extension asks Radar Galactique which players have planets in the anomaly's system and which military top players are within a few systems. It sends only the galaxy:system of the displayed anomalies, plus the player's own id and alliance id so they are excluded. The answer comes from public OGame API data. Nothing is sent to the game. The MSU-per-lithium value and sorting of scanner results are computed locally and send nothing.
- One opt-in exception (off by default, a second checkbox under the first): "Automatic journal upload". When on, the combat, harvest and expedition reports the player opens in his messages are sent to his own Radar Galactique account as soon as they are displayed, with his personal token, so his account tracking page stays up to date. Nothing is read in the background: only messages the player displays; no request is made to the game.
- Never read or sent: private messages, session tokens or cookies, login times, fleet movements, the player's own fleet.
- No analytics, no telemetry, no ads. Data can be deleted from the website account page.

**12. Source Availability**
Full, unminified source (no bundler, no obfuscation). The build script only copies files.

**13. Changelog**
- 1.1.0 — Changed: every upload now needs an explicit opt-in in Settings plus a click. Removed: automatic journal sync every 15 min and the `alarms` permission.
- 1.0.0 — First version (not distributed).

**14. Compliance Declaration**
I confirm that the tool does not automate gameplay, does not use forbidden functionality (thread 29), makes no request to the game servers, follows the Origin tool guidelines, and is my own work. I will not publish it in a store or use it on a live account before toleration, and the code stays frozen during the review.

- **Vérification de mise à jour** (1.59, option `updateCheck`, proposée cochée dans le guide de premier lancement, décochable) : une requête GET par jour vers `/extension/version` sur radargalactique.com, sans aucune donnée du jeu ni identifiant.

- **Partage d'alliance** (1.60, options `anom.share` et `nospy.share`, coupées par défaut, jeton + accord + espace d'alliance requis) : positions et niveaux des anomalies vues dans la galaxie, et liste « Ne pas sonder » (identifiant de joueur, pseudo, raison), envoyés à l'espace d'alliance de l'utilisateur sur radargalactique.com ; lecture de la liste commune des membres.
