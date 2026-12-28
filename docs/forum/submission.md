[Browser Extension] Radar Galactique Companion 1.66.13

**1. Tool Information**
- Tool Name: Radar Galactique Companion
- Current Version: 1.66.13 (final version for review — no update will be published while the review is open)
- Author / Team: muller60530
- Website / Repository: https://github.com/muller60530/radar-galactique-companion (companion website: https://radargalactique.com)
- Support / Contact: GitHub issues on the repository, or private message on this forum
- License: GNU AGPL v3
- Download Link: https://github.com/muller60530/radar-galactique-companion/tree/main/download (Chrome and Firefox packages, no account needed)

**2. Tool Classification**
Browser Extension

**3. Browser / Platform Compatibility**
- Supported Browsers / Platforms: Chrome, Edge, Opera, Brave (Chromium, Manifest V3); Firefox (Manifest V3)
- Minimum Version Requirements: Chromium 114+ (side panel API); Firefox 128+

**4. Supported OGame Languages / Communities**
Works on every community: it reads page structure and game data, not translated text, for its features. Exception: report parsing recognises the French and English wording of spy, combat, recycling, expedition and Orion messages. Interface: French and English (language file `extension/lib/lang/en.js`, more languages can be added from a template).

**5. Tool Description**
Read-only companion for OGame Origin. It reads the pages the player opens and adds information next to the game's own elements: loot and cargo needed under spy reports, debris and recyclers under combat reports, colours and ranks in the galaxy, costs in building cards, an empire summary, account points by category, and a side panel with calculators. It never clicks, types or sends anything in the game on the player's behalf. Every feature can be switched on or off one by one. Nothing is sent outside the browser unless the player explicitly enables it and enters a personal token.

**6. Complete Feature List**
Espionage (messages, spy reports)
- Bar under each spy report: loot, small/large cargo needed, fleet and defence value.
- Buttons in that bar: "Attack" and "2nd wave" open the game's own fleet dispatch page with a prefilled link (target, mission, cargo); "Simulate" opens the extension's own simulator; "Add to targets" saves the target locally.
- Keyboard shortcuts while hovering a report: A (open the prefilled dispatch link), S (simulate).
- Compact view: loot, cargo, fleet/defence and actions shown in the game's report rows, with sort and filter chips (all display only).
- Optional legacy "Targets" table above the reports (off by default).

Combat reports
- Bar under each combat report: loot as honorable target (75 %) or bandit (100 %), debris, reapers and recyclers needed.
- "Convert" button: opens the combat report converter on radargalactique.com in a new tab, with the report's API key in the address fragment (only on click).
- "Recycle" button: shows the debris field in a small window with the galaxy page. The player clicks "Harvest" in the game's own tooltip.

Galaxy and players
- Loot marker next to spied planets; dot that opens the player card; click on a player name to list their planets.
- Marks (✕ new, ⇄ moved) compared with the public map; debris field size as number or image; highlight debris above a chosen threshold.
- Players and alliances coloured by the player's own markers; player rank and alliance rank and member count after names.
- Keys A / D open the previous / next system, Enter reopens the same system, Space continues in the same direction. Each key press opens one galaxy page, like a link; no game field is filled.
- "Radar · Galaxy" box under the system: changes since the last visit and guided browsing of a list of systems (one key or click per system).
- List of Orion anomalies seen while browsing the galaxy.
- Optional (off by default): share seen anomalies and the "Do not probe" list with the player's alliance space on the website.
- Player card: links to the game's dispatch page prefilled for espionage (the player clicks "Send"), last activity seen in the galaxy, search for missing planets.

Orion (control centre)
- Scanner and missions: value in MSU per lithium, duration in lithium production, sorting of the results.
- Optional (off by default): players of the system and nearby top military players around an anomaly (sends galaxy:system to the website).

Planets, costs, events, movements
- Resources of each planet under its name in the planet list.
- Under a building, research or ship card: cost, what is missing, cumulated levels, cargo needed to bring the missing resources, delay at the planet's production, solar satellites needed when energy is negative (display only).
- Event list: ships and cargo under each fleet, ship abbreviations, colour per mission, summary of own fleets and resources in flight.
- Fleet movements: ships and cargo instead of the animated track, colour per mission, target name, return time if recalled now (display only).

Shortcuts and cards
- F1–F11 (except F5) open the planets of the list, Shift for the moon (one key = one page).
- Next event in the browser tab title; end time in building cards; galaxy rows coloured by player status; personal links in the left menu.

Empire and expeditions
- Empire box in the overview, time until storage is full, development plan (mines, plasma, colonies ranked by payback).
- InfoCompte: account points by category, planet and moon (computed locally from pages the player opened).
- Build list: personal to-do list of buildings and research (display only, nothing is queued in the game).
- Message after the game's Empire page has been read; expedition summary in the messages.

Side panel
- Calculators (flight time, fuel, production, cargo), local targets list, account summary, settings, export / import of local data as a file.

Optional link to radargalactique.com (all off by default, needs explicit consent and a personal token)
- Upload of the player's own spy / combat / recycling / expedition / Orion reports read in the messages, to build personal statistics on the website.
- Upload of systems viewed in the galaxy, own planet list, InfoCompte points.
- "Reference on Radar Galactique" button on a player card (one click, one player).
- Manual update check (or at most once a day when a game page opens, only if the player enabled it).

**7. API Usage**
- OGame public API: not used by the extension. The website uses the public XML API server-side, within its documented limits.
- In-game endpoints: none. The extension makes no request to the game server (no fetch, XHR or form submission). Data is read from the pages the player loads.
- External requests: only https://radargalactique.com, from the background script, declared through OGame Request Guard 1.0.0 (shipped byte-identical, sha256 ef8d4c200da1e54e05f23815db033d41d24638d2a4e27fb3f5ae0af0d119af5f). Frequency: one request per player action (button click, opening a player card or a galaxy system), or one request per page of messages read when the optional upload is enabled. No timer, no polling, no retry.

**8. UI Modifications**
Additions only, placed next to the game's elements: info bars under reports, small buttons, colours and labels in the galaxy, event list and movements, boxes in the overview and building cards, a toolbar button and a side panel. The game's own controls and fields are never hidden, replaced, filled or clicked. Advertising, shop, premium, footer and legal elements are never touched. Screenshots below.

**9. Screenshots / Demo**
[attach the screenshots here]

**10. Installation Instructions**
- Chrome / Edge / Opera / Brave: download radar-galactique-companion-1.66.13-chrome.zip, unzip, open chrome://extensions, enable developer mode, "Load unpacked", select the folder.
- Firefox: download radar-galactique-companion-1.66.13-firefox.zip, open about:debugging → This Firefox → "Load temporary add-on" → select manifest.json in the zip.
- Open an OGame Origin game page; features appear right away. Settings: toolbar button → side panel, or the "Radar" button in the game page.

**11. Data Handling / Privacy**
- Local storage: reports read, settings, targets and markers are stored in the browser (chrome.storage.local) only.
- External sending: none by default. The player must tick the consent box and enter a personal token created on radargalactique.com; each kind of upload then has its own switch. Uploads go only to radargalactique.com over HTTPS.
- Analytics / telemetry: none.

**12. Source Availability**
Open Source. The code is not minified or bundled: the `extension/` folder of the repository is exactly what is in the packages. The rules followed are in AGENTS.md at the root of the repository.

**13. Changelog**
Version 1.66.13
- Removed: fleet dispatch panel and every action on the dispatch form (fields, mission, speed); raid queue; "Recall last" buttons; deleting messages from the extension; automatic reload of the message list; scheduled retry after a failed upload; amount buttons in building cards; galaxy navigation through the game's form (replaced by plain page links).
- Changed: interface strictly read-only; the game's advertising and footer are never hidden, even in the debris window.
- Added: OGame Request Guard 1.0.0 for all external requests; AGENTS.md; English interface.

**14. Compliance Declaration**
- [x] The tool does not automate gameplay.
- [x] The tool provides no forbidden functionality.
- [x] The tool does not exceed permitted API usage.
- [x] The tool complies with the OGame Origin tool guidelines.
- [x] The tool is my own work.
