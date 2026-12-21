# Pre-submission consult — Radar Galactique (statistics website): alerts and report keys

> À poster dans **Submissions & API Requests** (forum Origin), comme les autres fils « Pre-submission consult ». Remplacer les `<…>`.

---

**Title:** Pre-submission consult: Radar Galactique — public-API statistics site, watch alerts and report keys

Hello ToolDev team,

I run **radargalactique.com**, a statistics website in the spirit of ogamedb / mmorpg-stat. Before going further I would like your opinion on two points.

**What the site does today (public data only)**
- Reads the public XML API (`highscore.xml` for both categories and all 8 types, `players.xml`, `alliances.xml`, `universe.xml`, `serverData.xml`) and `lobby.ogame.gameforge.com/api/servers`. Each file is requested only after its `timestamp` + minimum refresh interval (thread 310), with at most one retry every 15 minutes; an unreachable server is skipped for the rest of the pass.
- Shows rankings with hourly history, player and alliance pages, a galaxy map from `universe.xml`, a list of inactive players around a coordinate, news of the universe (name changes, alliance moves, new moons, etc.), and calculators (battle simulator, flight time, loot, ACS splitter, moon destruction, expeditions) that work from data typed by the user.
- No ads, no paywall, no premium tier.

**Question 1 — watch alerts based on public data**
Logged-in users can "watch" a player or an alliance and receive a message (Discord webhook, Telegram, e-mail or browser notification) when the **public API** shows a change: name change, alliance join/leave, new or destroyed moon, relocated planet, drop in military points, ban.
These are not game events of the user's own account (no attacks, fleets or buildings), and nothing is read from the game interface. I have nevertheless **disabled alerts on activity changes** (became inactive / active again / vacation on / off) until you tell me whether they are acceptable, since they could be seen as a farming helper. Those changes are still visible on the public news page, as on other stats sites.
→ Are these public-data alerts acceptable, and may I re-enable the activity ones?

**Question 2 — importing reports from their API key**
I would like users to paste a report key (`sr-…`, `cr-…`) to prefill the simulator or share a report with their alliance. Following thread 319, I plan to use the community proxy `ogapi.faw-kes.de` rather than ask for a private key.
→ Is that the right approach for a website, and is there documentation or a request-rate guideline for the proxy?

**Companion extension**
There is also a read-only companion extension; I am submitting it separately with the full template (thread <lien vers la soumission>). The website only receives data from it when the player has opted in and clicks a button.

Thanks for your time,
<your forum name>
