/*
 * Interface de Radar Galactique dans les pages du jeu (sans ouvrir le panneau de l'extension) :
 *  - un bouton « Radar » en bas à droite, qui ouvre un tiroir de réglages et de personnalisation (rien d'autre) ;
 *  - les outils dans les pages du jeu : tableau d'espionnage et bilan des expéditions dans la messagerie,
 *    ressources des planètes dans la vue d'ensemble, changements et balayage dans la galaxie.
 * Tout est dans un Shadow DOM : le style du jeu et le nôtre ne se mélangent pas.
 * Lecture seule : aucun clic n'est fait dans le jeu, aucune requête ne lui est envoyée.
 */
(function () {
  'use strict';
  if (window.__radarUI || !window.RadarCalc) return;
  window.__radarUI = true;
  const api = globalThis.browser || chrome;
  const C = window.RadarCalc, R = window.RadarReport;
  const host = location.host;
  const send = (type, payload) => { try { api.runtime.sendMessage({ type, payload }, () => void api.runtime.lastError); } catch (e) {} };
  const ask = (msg) => new Promise((res) => { try { api.runtime.sendMessage(msg, (r) => { const le = api.runtime.lastError; res(r || { ok: false, noReply: le ? le.message || 'sans réponse' : 'sans réponse' }); }); } catch (e) { res({ ok: false, noReply: String(e && e.message || e) }); } });
  const planetInfo = {};   // coords → résultat de la vérification des planètes
  const fmt = (n) => Math.round(n || 0).toLocaleString('fr-FR');
  const short = (n) => (R ? R.short(n, 'fr') : fmt(n));
  const h = (tag, attrs, ...kids) => {
    const n = document.createElement(tag);
    for (const a in (attrs || {})) { if (a.startsWith('on')) n.addEventListener(a.slice(2), attrs[a]); else if (attrs[a] != null) n.setAttribute(a, attrs[a]); }
    kids.flat(Infinity).forEach((c) => c != null && c !== '' && n.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c));
    return n;
  };
  const meta = (n) => { const el = document.querySelector('meta[name="' + n + '"]'); return el ? el.getAttribute('content') : null; };

  let state = { spyTable: {}, filters: { age: 0, sort: 'loot', clean: false, hide: true, min: 0, minText: '' }, /*@strict-remove*/alertSettings: { alerts: true, sound: true, spy: false }, /*@strict-end*/theme: 'radar', ui: { launcher: true, inline: true }, empire: {}, journal: [], /*@strict-remove*/reminders: { on: true, before: 1, returnsOnly: true } /*@strict-end*/};

  // ------------------------------------------------------------ Style (isolé)
  const CSS = `
  :host { all: initial; }
  * { box-sizing: border-box; font-family: Verdana, Arial, "Segoe UI", sans-serif; }
  /* Thème « Jeu » par défaut : les couleurs de l'interface d'OGame, pour se fondre dans la page */
  .t { --bg:#0d1218; --card:#141c26; --line:#243142; --ink:#cfd8e2; --muted:#7f8fa1; --amber:#ff9600; --blue:#6f9fc8; --good:#99cc00; --bad:#e2453c;
    color: var(--ink); font-size: 11px; line-height: 1.35; }
  /* Thème « Radar » (défaut depuis 1.53) : la maquette de la refonte — ardoise, cartes arrondies, couleurs de ressources fixes */
  .t[data-theme="radar"] { --bg:#0e1620; --card:#121c27; --line:#1f2e3e; --ink:#cfdbe7; --muted:#7e93a8; --amber:#ff9600; --blue:#6cb4ff; --good:#46d483; --bad:#e0524a;
    font-size: 12px; line-height: 1.45; }
  .t[data-theme="radar"], .t[data-theme="radar"] * { font-family: Inter, "Segoe UI", system-ui, -apple-system, Roboto, Arial, sans-serif; }
  .t[data-theme="radar"] button:not(.primary), .t[data-theme="radar"] select, .t[data-theme="radar"] input:not(.sw), .t[data-theme="radar"] a.btnlike:not(.primary) { border-radius: 6px; height: 26px; background: #152230; border-color: #2a3b4e; color: var(--ink); }
  .t[data-theme="radar"] button.primary, .t[data-theme="radar"] a.btnlike.primary { border-radius: 7px; height: 30px; padding: 0 14px; background: linear-gradient(180deg, #ff9b2e, #d36a00); border: 1px solid #ff9600; color: #fff; font-weight: 600; box-shadow: 0 2px 10px rgba(255,150,0,.25); display: inline-flex; align-items: center; }
  .t[data-theme="radar"] button.primary:hover, .t[data-theme="radar"] a.btnlike.primary:hover { filter: brightness(1.1); }
  .t[data-theme="radar"] button:disabled { opacity: .5; cursor: default; }
  /* Fiche joueur : texte plus grand et plus contrasté */
  .t[data-theme="radar"] .pcard { font-size: 13px; }
  .t[data-theme="radar"] .pcard .small, .t[data-theme="radar"] .pcard .hint { font-size: 12px; color: #9fb2c4; }
  .t[data-theme="radar"] .pcard .muted { color: #9fb2c4; }
  .t[data-theme="radar"] .pcard td { padding-top: 6px; padding-bottom: 6px; }
  /* Interrupteurs : éteint = piste grise, bouton gris à gauche ; allumé = piste orange, bouton blanc à droite */
  .t[data-theme="radar"] .sw { width: 34px !important; height: 20px !important; border-radius: 10px; background: #2a3b4e; border: 1px solid #36495e; }
  .t[data-theme="radar"] .sw::after { top: 2px; left: 2px; width: 14px; height: 14px; background: #8ea2b6; box-shadow: 0 1px 3px rgba(0,0,0,.4); }
  .t[data-theme="radar"] .sw:checked { background: #ff9600; border-color: #ffb347; }
  .t[data-theme="radar"] .sw:checked::after { transform: translateX(14px); background: #fff; }
  .t[data-theme="radar"] .sw:focus-visible { outline: 2px solid #6cb4ff; outline-offset: 2px; }
  .t[data-theme="radar"] button:hover, .t[data-theme="radar"] a.btnlike:hover { border-color: var(--amber); }
  .t[data-theme="radar"] details.acc, .t[data-theme="radar"] .detail, .t[data-theme="radar"] .inline, .t[data-theme="radar"] .pc-kpis div, .t[data-theme="radar"] button.bk { border-radius: 10px; background: var(--card); }
  .t[data-theme="radar"] .pcard { border-radius: 14px; border-top-width: 1px; border-top-color: var(--line); box-shadow: 0 20px 60px rgba(0,0,0,.55); }
  .t[data-theme="radar"] th { color: var(--muted); font-size: 10px; letter-spacing: .08em; font-weight: 600; }
  .t[data-theme="radar"] .mcard { border-color: #223244; }
  .sy { width: min(1180px, 96vw); max-height: 92vh; overflow: auto; background: #0e1620; border: 1px solid #223244; border-radius: 14px; box-shadow: 0 20px 60px rgba(0,0,0,.55); color: var(--ink); font-size: 12px; }
  .sy, .sy * { font-family: Inter, "Segoe UI", system-ui, -apple-system, Roboto, Arial, sans-serif; }
  .sy-top { display: flex; align-items: center; gap: 14px; height: 50px; padding: 0 18px; background: #0b121a; border-bottom: 1px solid #1d2b3b; position: sticky; top: 0; z-index: 1; }
  .sy-top strong { font-size: 15px; letter-spacing: .06em; color: #e8f1fa; }
  .sy-who { margin-left: auto; color: var(--muted); } .sy-who i { display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: #46d483; margin-right: 6px; } .sy-who b { color: #e8f1fa; font-weight: 600; }
  .sy-x { width: 28px; height: 28px; border-radius: 6px; font-size: 16px; padding: 0; }
  .sy-grid { display: grid; grid-template-columns: minmax(250px, 300px) minmax(0, 1fr) minmax(240px, 290px); gap: 14px; padding: 16px; }
  @media (max-width: 900px) { .sy-grid { grid-template-columns: 1fr; } }
  .sy-col { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
  .sy-card { background: #121c27; border: 1px solid #1f2e3e; border-radius: 12px; padding: 14px; display: flex; flex-direction: column; gap: 8px; }
  .sy-h { display: flex; justify-content: space-between; align-items: baseline; font-size: 10px; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); font-weight: 600; }
  .sy-r { text-transform: none; letter-spacing: 0; font-weight: 400; }
  .sy-gauge { position: relative; width: 240px; height: 132px; margin: 4px auto 0; }
  .sy-gv { position: absolute; left: 0; right: 0; bottom: 2px; text-align: center; display: grid; } .sy-gv b { font-size: 24px; color: #f2f7fc; } .sy-gv span { font-size: 10px; color: var(--muted); }
  .sy-leg { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 12px; } .sy-leg div { display: flex; align-items: center; gap: 6px; } .sy-leg i { width: 9px; height: 9px; border-radius: 3px; } .sy-leg b { margin-left: auto; color: #e8f1fa; }
  .sy-sep { height: 1px; background: #1f2e3e; }
  .sy-ic.img { background-size: 100% 100%; color: transparent; border: 0; width: 26px; height: 26px; border-radius: 6px; }
  .sy-kv { display: flex; justify-content: space-between; gap: 8px; } .sy-kv span { color: #9fb2c4; } .sy-kv b { color: #e8f1fa; font-weight: 600; }
  .sy-big { display: flex; align-items: baseline; gap: 10px; margin: 2px 0 8px; flex-wrap: wrap; } .sy-big b { font-size: 26px; font-weight: 800; letter-spacing: -.02em; } .sy-big span { color: #9fb2c4; font-size: 12px; } .sy-big small { font-size: 11px; }
  .sy-mini { display: grid; grid-template-columns: 1fr 1fr; gap: 2px 14px; margin-bottom: 8px; }
  .sy-acts { display: grid; gap: 5px; } .sy-act { display: grid; grid-template-columns: 8px 1fr auto; align-items: center; gap: 8px; padding: 5px 8px; border-radius: 8px; background: rgba(255,255,255,.03); }
  .sy-act i { width: 8px; height: 8px; border-radius: 50%; } .sy-act small { color: #7f93a8; } .sy-act b { font-weight: 700; }
  .sy-sub { margin: 8px 0 4px; font-size: 10px; text-transform: uppercase; letter-spacing: .08em; color: #7f93a8; font-weight: 700; }
  .sy-spark { display: grid; grid-template-columns: repeat(7, 1fr); gap: 5px; align-items: end; height: 62px; }
  .sy-spark > div { display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 3px; height: 100%; } .sy-spark i { width: 100%; max-width: 22px; border-radius: 4px 4px 2px 2px; transition: height .4s ease; } .sy-spark span { font-size: 10px; color: #7f93a8; }
  .sy-outc { display: flex; flex-wrap: wrap; gap: 4px; } .sy-outc span { padding: 2px 7px; border-radius: 6px; background: rgba(111,184,255,.08); border: 1px solid rgba(111,184,255,.2); font-size: 11px; color: #b9c8d8; } .sy-outc b { color: #fff; }
  .sy-tl { display: grid; grid-template-columns: 38px 14px 1fr auto; gap: 6px; align-items: center; font-size: 12px; padding: 2px 0; } .sy-tlt { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; color: #c8d4e4; }
  .sy-t { width: 100%; border-collapse: collapse; } .sy-t th { text-align: right; font-size: 11px; text-transform: none; letter-spacing: 0; padding: 4px 6px; position: static; background: none; border-bottom: 1px solid #1f2e3e; }
  .sy-t td { text-align: right; padding: 6px; border-top: 1px solid #1f2e3e; color: #e8f1fa; font-variant-numeric: tabular-nums; } .sy-t td:first-child { text-align: left; }
  .sy-tip { padding: 7px 9px; border-radius: 8px; background: #2a2312; color: #ffc56b; }
  .sy-plan { display: flex; flex-direction: column; } .sy-pr { display: grid; grid-template-columns: 74px minmax(0,1fr) 60px 48px; gap: 8px; align-items: center; padding: 7px 2px; border-bottom: 1px solid #1f2e3e; }
  .sy-pr small { display: block; color: var(--muted); font-size: 11px; } .sy-pr > span:nth-child(3), .sy-pr b { text-align: right; }
  .sy-tag { justify-self: start; padding: 1px 8px; border-radius: 20px; font-size: 10px; font-weight: 600; }
  .sy-techs { display: grid; grid-template-columns: repeat(3, minmax(0,1fr)); gap: 6px; } .sy-techs div { background: #0f1821; border: 1px solid #1f2e3e; border-radius: 8px; padding: 6px; text-align: center; display: grid; }
  .sy-techs span { font-size: 9px; color: var(--muted); } .sy-techs b { font-size: 17px; color: #f2f7fc; }
  .sy-ships { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 10px; } .sy-ships div { display: flex; align-items: center; gap: 7px; } .sy-ships b { color: #e8f1fa; font-weight: 600; font-variant-numeric: tabular-nums; }
  .sy-ic { width: 32px; height: 24px; border-radius: 5px; display: grid; place-items: center; font-size: 8px; color: #cfe3f5; background: linear-gradient(135deg,#3a4c60,#1b2633); border: 1px solid #33475c; }
  .sy-ic.mil { color: #f5cfcf; background: linear-gradient(135deg,#5a3a3a,#2a1b1b); border-color: #5c3333; }
  .sy-foot { display: flex; justify-content: space-between; padding-top: 8px; border-top: 1px solid #1f2e3e; } .sy-foot span { color: var(--muted); } .sy-foot b { color: #e8f1fa; }
  .sy-note { padding: 0 18px 14px; }
  .t[data-theme="nuit"] { --bg:#0B1020; --card:#121A30; --line:#1F2947; --ink:#E8ECF6; --muted:#9AA4BD; --amber:#F5B544; --blue:#7fb2ff; --good:#34d399; --bad:#f87171; }
  .t[data-theme="neon"] { --bg:#07000f; --card:#140726; --line:#2a1146; --ink:#f6f0ff; --muted:#a596d0; --amber:#00f0ff; --blue:#ff2bd6; --good:#39ff88; --bad:#ff4d9d; }
  .t[data-theme="classique"] { --bg:#0c1117; --card:#17212b; --line:#24323f; --ink:#d8e3ec; --muted:#7f97a9; --amber:#ff9b00; --blue:#6fb4e6; --good:#8fd14f; --bad:#e8664f; }
  .t[data-theme="empire"] { --bg:#120604; --card:#24100c; --line:#3a1c15; --ink:#fbeee0; --muted:#b4937c; --amber:#e8b04a; --blue:#7fc8ff; --good:#a3e35f; --bad:#ff6a4a; }
  .t[data-theme="clair"] { --bg:#f4f6fb; --card:#ffffff; --line:#dfe4ee; --ink:#111827; --muted:#5b6475; --amber:#b45309; --blue:#1d4ed8; --good:#047857; --bad:#b91c1c; }
  button, select, input { font: inherit; color: var(--ink); background: var(--card); border: 1px solid var(--line); border-radius: 4px; padding: 2px 6px; height: 22px; }
  button { cursor: pointer; transition: border-color .12s, background .12s; } button:hover { border-color: var(--amber); }
  button.primary { background: var(--amber); color: #16100a; border-color: var(--amber); font-weight: 700; }
  button.ghost { background: transparent; border-color: transparent; color: var(--muted); } button.ghost:hover { color: var(--ink); border-color: var(--line); }
  input[type=checkbox] { width: 13px; height: 13px; padding: 0; accent-color: var(--amber); vertical-align: -2px; }
  .muted { color: var(--muted); } .small { font-size: 10px; } strong { font-weight: 700; }
  .coords { color: var(--amber); font-weight: 700; cursor: pointer; text-decoration: none; }
  .up { color: var(--good); } .down { color: var(--bad); }
  .gxtabs { display:flex; gap:2px; border-bottom:1px solid var(--line); margin:-2px 0 10px; } .gxtabs button { background:none!important; border:0!important; border-bottom:2px solid transparent!important; border-radius:0!important; padding:6px 12px!important; color:var(--muted)!important; font-weight:600; box-shadow:none!important; } .gxtabs button.on { color:var(--text, #e8f1fa)!important; border-bottom-color:var(--amber, #ff9600)!important; } .gxtabs .n { margin-left:6px; font-size:11px; padding:0 6px; border-radius:999px; background:rgba(255,255,255,.08); }
  .upd { margin: 10px 12px 0; padding: 10px 12px; border-radius: 10px; border: 1px solid rgba(255,150,0,.5); background: rgba(255,150,0,.08); display: grid; gap: 6px; } .upd ol { margin: 0; padding-left: 18px; display: grid; gap: 3px; } .upd a { color: #ffb648; }
  .wel { position: fixed; inset: 0; z-index: 2147483001; background: rgba(4,8,14,.62); display: grid; place-items: center; backdrop-filter: blur(2px); }
  .wel-card { width: min(560px, 92vw); max-height: 86vh; overflow: auto; background: var(--bg, #0e1620); border: 1px solid var(--line, #1f2e3e); border-top: 3px solid #ff9600; border-radius: 14px; padding: 16px 20px 14px; color: var(--ink, #e8f1fa); box-shadow: 0 20px 60px rgba(0,0,0,.6); font-size: 13.5px; line-height: 1.5; }
  .wel-card h2 { margin: 4px 0 8px; font-size: 19px; } .wel-card ul { padding-left: 18px; display: grid; gap: 6px; } .wel-card kbd { border: 1px solid var(--line); border-bottom-width: 2px; border-radius: 4px; padding: 0 5px; font-size: 11.5px; }
  .wel-h { display: flex; align-items: center; } .wel-dots { display: flex; gap: 5px; } .wel-dots i { width: 22px; height: 4px; border-radius: 2px; background: var(--line, #1f2e3e); } .wel-dots i.on { background: #ff9600; }
  .wel-x { margin-left: auto; } .wel-f { display: flex; justify-content: space-between; margin-top: 14px; gap: 8px; }
  .pc-head button.nospy { margin-left: auto; margin-right: 6px; white-space: nowrap; } .pc-head button.nospy.on { border-color: #e2453c; color: #ff8f86; }
  .phx { padding: 6px 10px; margin-bottom: 8px; border-radius: 8px; background: rgba(255,255,255,.03); border: 1px solid var(--line); } .phx.ok { border-color: rgba(70,212,131,.35); background: rgba(70,212,131,.06); } .phx.foe { border-color: rgba(226,69,60,.45); background: rgba(226,69,60,.08); color: #ffb1aa; }
  .apill { display:inline-block; padding:1px 7px; border-radius:999px; font-size:11px; font-weight:700; } .apill.ok { background:rgba(70,212,131,.15); color:var(--good); } .apill.bad { background:rgba(226,69,60,.18); color:var(--bad); }
  /* Interrupteur (case à cocher en glissière) */
  .sw { position: relative; appearance: none; -webkit-appearance: none; width: 26px !important; height: 14px !important; border-radius: 7px; background: var(--line); border: 0; cursor: pointer; flex: none; transition: background .15s; }
  .sw::after { content: ""; position: absolute; top: 2px; left: 2px; width: 10px; height: 10px; border-radius: 50%; background: var(--ink); transition: transform .15s; }
  .sw:checked { background: var(--amber); } .sw:checked::after { transform: translateX(12px); background: #16100a; }
  /* Bouton d'accès : une petite pastille ronde, le libellé apparaît au survol */
  .launch { position: fixed; right: 14px; bottom: 14px; z-index: 2147483000; height: 34px; padding: 0 12px 0 10px; border-radius: 17px; display: flex; align-items: center; gap: 7px; cursor: pointer;
    background: linear-gradient(180deg, #1a2634, #0f1822); border: 1px solid #ff9600; color: #ffd9a8; font: 700 12.5px/1 Inter, Arial, sans-serif; letter-spacing: .02em; box-shadow: 0 6px 18px rgba(0,0,0,.5), 0 0 0 3px rgba(255,150,0,.12); transition: transform .15s, box-shadow .15s; }
  .launch:hover { transform: translateY(-1px); box-shadow: 0 8px 22px rgba(0,0,0,.55), 0 0 0 4px rgba(255,150,0,.22); color: #fff; }
  .launch .lbl { white-space: nowrap; } .launch .k { font-weight: 500; opacity: .6; font-size: 11px; }
  .t[data-theme] button.launch { height: 34px; background: linear-gradient(180deg, #1a2634, #0f1822); border: 1px solid #ff9600; color: #ffd9a8; border-radius: 17px; }
  .launch .up { background: #ff9600; color: #1a1405; border-radius: 999px; padding: 2px 7px; font-size: 10.5px; margin-right: -4px; }
  .launch svg { width: 16px; height: 16px; color: #ff9600; }
  /* Tiroir de réglages */
  /* Fenêtre de réglages (modale) */
  .drawer { position: fixed; inset: 0; z-index: 2147483001; display: none; align-items: center; justify-content: center; background: rgba(4,8,14,.62); backdrop-filter: blur(2px); }
  .drawer.open { display: flex; animation: rgfade .14s ease; }
  @keyframes rgfade { from { opacity: 0; } to { opacity: 1; } }
  .mcard { width: min(980px, 96vw); height: min(720px, 92vh); background: var(--bg); border: 1px solid var(--line); border-radius: 14px; box-shadow: 0 30px 90px rgba(0,0,0,.6); display: flex; flex-direction: column; overflow: hidden; }
  .mcard .dh { padding: 10px 14px; }
  .mcard .dh strong { font-size: 14px; }
  .mbar { padding: 8px 14px; border-bottom: 1px solid var(--line); }
  .msearch { width: 100%; height: 32px; padding: 0 12px; border-radius: 8px; border: 1px solid var(--line); background: var(--card); color: inherit; font: inherit; }
  .msearch:focus { outline: 2px solid rgba(255,150,0,.5); outline-offset: 0; }
  .mbody { flex: 1; min-height: 0; display: grid; grid-template-columns: 230px minmax(0, 1fr); }
  .mnav { overflow-y: auto; overflow-x: hidden; padding: 8px; border-right: 1px solid var(--line); display: grid; gap: 2px; align-content: start; }
  .mnav-i { display: flex; align-items: center; gap: 8px; width: 100%; height: auto; min-height: 32px; padding: 6px 8px; border: 0; border-radius: 8px; background: none; color: var(--muted); text-align: left; cursor: pointer; font-weight: 600; }
  .mnav-i:hover { background: var(--card); color: inherit; }
  .mnav-g { margin: 10px 8px 2px; font-size: 10px; text-transform: uppercase; letter-spacing: .08em; color: var(--muted); opacity: .75; font-weight: 700; }
  .dlogo { width: 22px; height: 22px; border-radius: 6px; flex: none; background: radial-gradient(circle at 50% 50%, transparent 4px, #f5b544 4.5px, #f5b544 5.5px, transparent 6px), radial-gradient(circle at 50% 50%, transparent 8px, rgba(245,181,68,.6) 8.5px, rgba(245,181,68,.6) 9.5px, transparent 10px), linear-gradient(145deg, #1d2a3d, #0c1420); border: 1px solid #2e3f58; }
  .dchip { padding: 2px 8px; border-radius: 6px; font-size: 11px; font-weight: 700; border: 1px solid var(--line, #2a3442); color: var(--muted); white-space: nowrap; } .dchip.gold { color: #f5b544; border-color: rgba(245,181,68,.5); }
  .dq { width: 32px; height: 30px !important; padding: 0; display: grid; place-items: center; border-radius: 8px; font-size: 15px; } .dq.x { font-size: 14px; }
  .hsp { display: flex; align-items: center; gap: 8px; margin: 16px 2px 8px; font-weight: 700; font-size: 13px; } .hti.sm { width: 26px; height: 26px; font-size: 14px; border-radius: 8px; }
  .hgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 10px; }
  .htile { display: grid !important; grid-template-columns: auto 1fr auto; align-items: center; gap: 12px; padding: 14px !important; min-height: 76px; height: auto !important; line-height: 1.3; white-space: normal; border-radius: 14px; border: 1px solid var(--line, #2a3442); background: linear-gradient(180deg, rgba(255,255,255,.035), rgba(255,255,255,.01)); color: inherit; text-align: left; cursor: pointer; text-decoration: none; height: auto; transition: transform .15s ease, border-color .15s, box-shadow .15s; font: inherit; }
  .htile:hover { transform: translateY(-2px); border-color: rgba(245,181,68,.55); box-shadow: 0 8px 24px rgba(0,0,0,.35); }
  .htile.gold { border-color: rgba(245,181,68,.45); background: linear-gradient(180deg, rgba(245,181,68,.12), rgba(245,181,68,.02)); }
  .hti { width: 40px; height: 40px; display: grid; place-items: center; font-size: 20px; border-radius: 11px; background: rgba(255,255,255,.05); border: 1px solid var(--line, #2a3442); }
  .htt { display: grid; gap: 2px; min-width: 0; } .htt b { font-size: 14px; } .htt small { color: var(--muted); font-size: 11px; line-height: 1.35; }
  .htk { font-size: 10px; font-weight: 700; color: var(--muted); border: 1px solid var(--line, #2a3442); border-radius: 5px; padding: 1px 6px; white-space: nowrap; align-self: start; }
  .hstats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin: 14px 0 8px; }
  .hstat { padding: 10px; border-radius: 12px; border: 1px solid var(--line, #2a3442); background: rgba(255,255,255,.02); display: grid; gap: 2px; } .hstat b { font-size: 18px; } .hstat span { font-size: 11px; color: var(--muted); } .hstat.gold b { color: #f5b544; }
  @media (max-width: 700px) { .hstats { grid-template-columns: repeat(2, 1fr); } }
  .mnav-i.on { background: rgba(255,150,0,.13); color: var(--amber); box-shadow: inset 3px 0 0 var(--amber); }
  .mnav-i .mt { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .mi { width: 18px; text-align: center; flex: none; }
  .mpane { overflow-y: auto; overflow-x: hidden; padding: 14px 18px 24px; }
  /* Barres de défilement fines et sombres (Firefox et Chrome) */
  .mnav, .mpane, .db, .mcard * { scrollbar-width: thin; scrollbar-color: #33465c transparent; }
  .mnav::-webkit-scrollbar, .mpane::-webkit-scrollbar, .mcard *::-webkit-scrollbar { width: 8px; height: 8px; }
  .mnav::-webkit-scrollbar-track, .mpane::-webkit-scrollbar-track, .mcard *::-webkit-scrollbar-track { background: transparent; }
  .mnav::-webkit-scrollbar-thumb, .mpane::-webkit-scrollbar-thumb, .mcard *::-webkit-scrollbar-thumb { background: #2a3a4e; border-radius: 8px; border: 2px solid transparent; background-clip: padding-box; }
  .mnav::-webkit-scrollbar-thumb:hover, .mpane::-webkit-scrollbar-thumb:hover, .mcard *::-webkit-scrollbar-thumb:hover { background: #3d5470; background-clip: padding-box; }
  .mnav::-webkit-scrollbar-button, .mpane::-webkit-scrollbar-button, .mcard *::-webkit-scrollbar-button { display: none; height: 0; width: 0; }
  .mnav-i { min-width: 0; }
  .mh { display: flex; align-items: center; gap: 8px; margin: 4px 0 12px; font-size: 16px; color: var(--amber); }
  .mh .cnt { margin-left: auto; }
  .mpane .accb { display: grid; gap: 8px; margin-bottom: 18px; }
  .mpane label.row { padding: 6px 8px; border-radius: 8px; }
  .mpane label.row:hover { background: rgba(255,255,255,.03); }
  @media (max-width: 720px) { .mbody { grid-template-columns: 1fr; grid-template-rows: auto minmax(0, 1fr); } .mnav { grid-auto-flow: column; grid-auto-columns: max-content; overflow-x: auto; overflow-y: hidden; border-right: 0; border-bottom: 1px solid var(--line); } .mnav-i .cnt { display: none; } .mcard { height: 96vh; } }
  .dh { display: flex; align-items: center; justify-content: space-between; padding: 8px 10px; border-bottom: 1px solid var(--line); }
  .dh strong { font-size: 12px; } .dh strong span { color: var(--amber); }
  .tabs { display: flex; gap: 2px; padding: 4px 8px 0; border-bottom: 1px solid var(--line); }
  .tabs button { border: 0; border-bottom: 2px solid transparent; border-radius: 0; background: none; padding: 3px 7px; height: 24px; color: var(--muted); }
  .tabs button[aria-selected=true] { color: var(--amber); border-bottom-color: var(--amber); }
  .db { overflow: auto; padding: 8px 10px; display: grid; gap: 8px; align-content: start; flex: 1; }
  .sec { display: grid; gap: 5px; padding-bottom: 8px; border-bottom: 1px solid var(--line); } .sec:last-child { border-bottom: 0; }
  details.acc { border: 1px solid var(--line); border-radius: 4px; background: var(--card); }
  details.acc > summary { list-style: none; cursor: pointer; display: flex; justify-content: space-between; align-items: center; padding: 6px 8px; font-weight: 700; color: var(--blue); }
  details.acc > summary::-webkit-details-marker { display: none; }
  details.acc > summary::before { content: "▸"; color: var(--amber); margin-right: 6px; } details.acc[open] > summary::before { content: "▾"; }
  details.acc > summary > span:first-child { flex: 1; }
  details.acc .cnt { color: var(--muted); font-weight: 400; font-size: 10px; }
  .accb { display: grid; gap: 5px; padding: 4px 8px 8px; border-top: 1px solid var(--line); }
  label.row.sub { padding-left: 18px; } label.row.off { opacity: .45; }
  label.pickrow { justify-content: space-between; } label.pickrow select { max-width: 55%; }
  .sec > b { color: var(--blue); font-size: 10px; text-transform: uppercase; letter-spacing: .06em; }
  label.row { display: flex; gap: 7px; align-items: center; cursor: pointer; }
  /* Filtres en pastilles */
  .filters { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; }
  .chip { height: 20px; padding: 0 7px; border-radius: 10px; background: transparent; border: 1px solid var(--line); color: var(--muted); }
  .chip[aria-pressed=true] { color: var(--ink); border-color: var(--amber); background: rgba(255,150,0,.12); }
  .filters input[type=text] { width: 74px; height: 20px; border-radius: 10px; }
  .sep { width: 1px; height: 14px; background: var(--line); margin: 0 2px; }
  /* Tableaux denses, une ligne par cible */
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 9px; text-transform: uppercase; letter-spacing: .05em; color: var(--blue); padding: 3px 4px; border-bottom: 1px solid var(--line); font-weight: 700; position: sticky; top: 0; background: var(--bg); }
  td { padding: 3px 4px; border-bottom: 1px solid rgba(127,143,161,.12); vertical-align: middle; white-space: nowrap; }
  tbody tr:hover td { background: rgba(255,150,0,.06); }
  td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
  tr.clean td:first-child { box-shadow: inset 2px 0 0 var(--good); } tr.risky td:first-child { box-shadow: inset 2px 0 0 var(--bad); }
  tr.attacked { opacity: .4; }
  td.acts { text-align: right; } td.acts button { width: 20px; height: 20px; padding: 0; margin-left: 2px; border-color: transparent; background: transparent; }
  td.acts button:hover { border-color: var(--line); background: var(--card); }
  td.acts button.go { background: var(--amber); border-color: var(--amber); }
  .scroll { max-height: 300px; overflow: auto; }
  /* Encadrés dans les pages du jeu : une ligne fine, déroulée au clic */
  .inline { margin: 4px 0 6px; border: 1px solid var(--line); border-radius: 4px; background: linear-gradient(180deg, var(--card), var(--bg)); }
  .inline summary { list-style: none; cursor: pointer; height: 24px; padding: 0 8px; display: flex; justify-content: space-between; align-items: center; gap: 10px; user-select: none; }
  .inline summary::-webkit-details-marker { display: none; }
  .inline summary::before { content: "▸"; color: var(--amber); margin-right: -4px; transition: transform .12s; }
  .inline[open] summary::before { transform: rotate(90deg); }
  .inline summary strong { color: var(--blue); font-size: 10px; text-transform: uppercase; letter-spacing: .06em; margin-right: auto; }
  .inline summary .kpi { color: var(--ink); } .inline summary .kpi b { color: var(--amber); }
  .inline .ib { padding: 4px 8px 8px; display: grid; gap: 6px; border-top: 1px solid var(--line); }
  .detail { border: 1px solid var(--line); border-radius: 4px; padding: 6px; background: var(--card); display: grid; gap: 3px; white-space: normal; }
  .hint { color: var(--muted); font-size: 10px; }
  /* Fiche joueur */
  .card-back { position: fixed; inset: 0; z-index: 2147483002; background: rgba(0,0,0,.5); display: flex; align-items: center; justify-content: center; padding: 16px; }
  .st-win { width: min(1320px, 96vw); height: min(900px, 92vh); display: flex; flex-direction: column; background: #0b1220; border: 1px solid var(--line, #243142); border-top: 3px solid var(--accent, #f5b544); border-radius: 10px; overflow: hidden; box-shadow: 0 24px 70px rgba(0,0,0,.65); }
  .st-hd { display: flex; align-items: center; gap: 10px; padding: 9px 14px; border-bottom: 1px solid var(--line, #243142); }
  .st-hd strong { flex: 1; }
  .st-tab { color: var(--muted, #9aa4bd); text-decoration: none; font-size: 12px; border: 1px solid var(--line, #2b3a4a); border-radius: 6px; padding: 3px 9px; }
  .st-tab:hover { color: var(--accent, #f5b544); border-color: var(--accent, #f5b544); }
  .st-msg { padding: 40px 20px; text-align: center; color: var(--muted, #9aa4bd); }
  .st-frame { flex: 1; width: 100%; border: 0; background: #0b1220; }
  .pcard { width: min(640px, 100%); max-height: 86vh; overflow: auto; background: var(--bg); border: 1px solid var(--line); border-top: 2px solid var(--amber); border-radius: 6px; box-shadow: 0 16px 50px rgba(0,0,0,.6); }
  .pc-head { display: flex; justify-content: space-between; gap: 10px; padding: 8px 12px; border-bottom: 1px solid var(--line); position: sticky; top: 0; background: var(--bg); z-index: 1; }
  .pc-head h2 { margin: 0; font-size: 14px; } .pc-head .tag { color: var(--amber); font-weight: 700; margin-right: 6px; }
  .pc-body { padding: 8px 12px 12px; display: grid; gap: 8px; }
  .pc-kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
  .pc-kpis div { background: var(--card); border: 1px solid var(--line); border-radius: 4px; padding: 5px 7px; display: grid; }
  .pc-kpis b { font-size: 13px; } .pc-kpis span { font-size: 9px; color: var(--muted); }
  .act { display: inline-block; min-width: 38px; text-align: center; padding: 0 4px; border-radius: 3px; font-size: 10px; font-weight: 700; }
  .act.hot { background: rgba(226,69,60,.2); color: var(--bad); } .act.warm { background: rgba(255,150,0,.18); color: var(--amber); } .act.cold { background: rgba(127,143,161,.14); color: var(--muted); }
  .pc-ev { display: grid; gap: 3px; font-size: 10px; }
  td.acts a.spy { display: inline-flex; align-items: center; justify-content: center; min-width: 22px; height: 20px; padding: 0 3px; margin-left: 2px; border-radius: 4px; border: 1px solid var(--line); color: var(--ink); text-decoration: none; font-size: 10px; font-weight: 700; }
  td.acts a.spy:hover { border-color: var(--amber); }
  .pcard { overflow-x: hidden; } .pcard td, .pcard th { white-space: normal; } .pcard td.num, .pcard td.acts { white-space: nowrap; }
  .pcard table { table-layout: auto; } .pc-alert { overflow-wrap: anywhere; }
  a.btnlike { display: inline-flex; align-items: center; height: 22px; text-decoration: none; color: var(--ink); background: var(--card); border: 1px solid var(--line); border-radius: 4px; padding: 0 7px; }
  a.btnlike:hover { border-color: var(--amber); }
  a.btnlike.primary { background: var(--amber); color: #16100a; border-color: var(--amber); font-weight: 700; }
  .breakdown { display: grid; gap: 4px; margin: 0 0 6px; }
  .bk-row { display: flex; gap: 4px; flex-wrap: wrap; align-items: stretch; }
  .bk-h { width: 62px; flex: none; color: var(--muted); font-size: 10px; align-self: center; }
  button.bk { flex: 1 1 0; min-width: 0; display: grid; grid-template-columns: 1fr auto; grid-template-rows: auto auto; gap: 0 4px; height: auto; padding: 3px 7px; text-align: left; border: 1px solid var(--line); border-radius: 5px; background: var(--card); cursor: pointer; }
  button.bk .bk-l { grid-column: 1 / 3; font-size: 10px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  button.bk b { font-size: 13px; color: var(--ink); } button.bk .bk-v { font-size: 10px; color: var(--amber); align-self: end; }
  button.bk.up { border-left: 3px solid var(--good, #7cd34a); } button.bk.down { border-left: 3px solid var(--bad, #e2453c); } button.bk.muted { opacity: .8; }
  button.bk.zero { opacity: .45; } button.bk.on { border-color: var(--amber); box-shadow: 0 0 0 1px var(--amber) inset; }
  @media (max-width: 600px) { .pc-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  `;


  // ------------------------------------------------------------ Données
  const key = (r) => r.msgId || r.coords + '|' + r.at;
  const lootOf = (r) => C.plunder({ metal: r.metal || 0, crystal: r.crystal || 0, deuterium: r.deuterium || 0 }, Infinity, (r.lootPct || 50) / 100).available;
  const ago = (t) => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 60 ? m + ' min' : m < 1440 ? Math.floor(m / 60) + ' h' : Math.floor(m / 1440) + ' j'; };
  const hasShips = (r) => r.ships && Object.keys(r.ships).some((id) => +id !== 212 && +id !== 217);
  const fd = (r) => (r.fleet === 0 ? '—' : r.fleetValue ? short(r.fleetValue) : hasShips(r) ? '✓' : '?') + ' / ' + (r.defense === 0 ? '—' : r.defValue ? short(r.defValue) : (r.defs && Object.keys(r.defs).length ? '✓' : '?'));
  async function patch(r, change) {
    const { spyTable: t = {} } = await api.storage.local.get('spyTable');
    const list = t[r.host || host] || [];
    const i = list.findIndex((x) => key(x) === key(r));
    if (i < 0) return;
    if (change === null) list.splice(i, 1); else Object.assign(list[i], change);
    t[r.host || host] = list;
    await api.storage.local.set({ spyTable: t });
  }
  // Catégories pour le raideur : ce que contient le rapport (ressources, flotte, défense) et son ancienneté
  const LOW = 100000;   // butin sous lequel une cible ne vaut pas le déplacement
  const hasFleet = (r) => (r.fleet || 0) > 0 || (r.fleetValue || 0) > 0 || hasShips(r);
  const hasDef = (r) => (r.defense || 0) > 0 || (r.defValue || 0) > 0 || !!(r.defs && Object.keys(r.defs).length);
  function catOf(r, loot) {
    if (r.fleet == null && r.defense == null && !hasShips(r) && !(r.defs && Object.keys(r.defs).length)) return 'unknown';
    const f = hasFleet(r), d = hasDef(r), rich = loot >= LOW;
    if (f && !rich) return 'fleetOnly';
    if (f) return 'fleet';
    if (!rich) return 'empty';
    return d ? 'def' : 'nude';
  }
  const SPYCATS = [['nude', 'Ress. seules', 'À nu : ni flotte ni défense, butin ≥ 100 k. Les cibles à piller en premier.', 'up'],
    ['def', 'Ress. + déf.', 'Pas de flotte, mais une défense : à simuler avant d\'envoyer.', ''],
    ['fleet', 'Ress. + flotte', 'Butin et flotte à quai : combat à prévoir (et débris).', 'down'],
    ['fleetOnly', 'Flotte seule', 'Peu de ressources mais une flotte : cible de destruction et de recyclage.', 'down'],
    ['empty', 'Vides', 'Ni flotte ni butin intéressant (< 100 k).', 'muted'],
    ['unknown', 'Inconnu', 'Rapport sans le détail flotte / défense (sondes insuffisantes) : à resonder.', 'muted']];
  const AGES = [['15m', '< 15 min', 0, 15], ['1h', '15 min – 1 h', 15, 60], ['6h', '1 – 6 h', 60, 360], ['24h', '6 – 24 h', 360, 1440], ['old', '> 24 h', 1440, Infinity]];
  const ageMin = (r) => (Date.now() - (r.at || 0)) / 60000;
  function rows() {
    const F = state.filters;
    const from = C.parseCoords(meta('ogame-planet-coordinates') || '');
    const uni = { galaxies: 9, systems: 499, fleet: +(meta('ogame-universe-speed-fleet-war') || meta('ogame-universe-speed-fleet') || 1), deut: 1 };
    let list = (state.spyTable[host] || []).map((r) => ({ r, loot: lootOf(r), dist: from && C.parseCoords(r.coords) ? C.distance(from, C.parseCoords(r.coords), uni) : Infinity }));
    const total = list.length;
    list = list.filter(({ r, loot }) => (!F.age || Date.now() - (r.at || 0) <= F.age * 3600e3) && (!F.hide || !r.attacked) && !r.hidden
      && (!F.clean || (r.fleet === 0 && r.defense === 0)) && loot >= (F.min || 0)
      && (!F.cat || catOf(r, loot) === F.cat)
      && (!F.ageb || (() => { const a = AGES.find((x) => x[0] === F.ageb); const m = ageMin(r); return !a || (m >= a[2] && m < a[3]); })()));
    const by = { loot: (a, b) => b.loot - a.loot, age: (a, b) => (b.r.at || 0) - (a.r.at || 0), activity: (a, b) => (a.r.activity == null ? 99 : a.r.activity) - (b.r.activity == null ? 99 : b.r.activity), dist: (a, b) => a.dist - b.dist };
    list.sort(by[F.sort] || by.loot);
    return { list, total };
  }
  const setFilters = (patchF) => { state.filters = Object.assign({}, state.filters, patchF); api.storage.local.set({ spyFilters: state.filters }); };

  // ------------------------------------------------------------ Composants
  let selected = null;
  function filtersBar() {
    const F = state.filters;
    const chip = (label, on, click, title) => h('button', { class: 'chip', 'aria-pressed': String(!!on), title: title || '', onclick: click }, label);
    const min = h('input', { type: 'text', inputmode: 'numeric', placeholder: 'butin min', value: F.minText || '' });
    min.addEventListener('change', () => setFilters({ minText: min.value, min: R ? R.toNum(min.value || '0') : +min.value || 0 }));
    return h('div', { class: 'filters' },
      [[1, '1 h'], [6, '6 h'], [24, '24 h'], [0, 'tout']].map(([v, l]) => chip(l, +F.age === v, () => setFilters({ age: v }), 'Rapports de moins de ' + l)),
      h('span', { class: 'sep' }),
      [['loot', '€ butin'], ['age', '⏱ récents'], ['activity', '● activité'], ['dist', '↔ distance']].map(([v, l]) => chip(l, F.sort === v, () => setFilters({ sort: v }), 'Trier')),
      h('span', { class: 'sep' }),
      chip('à nu', F.clean, () => setFilters({ clean: !F.clean }), 'Seulement les cibles sans flotte ni défense'),
      chip('masquer attaqués', F.hide, () => setFilters({ hide: !F.hide })),
      min);
  }
  /** Répartition des rapports (aide au raid) : par contenu et par ancienneté, nombre et butin ; un clic filtre le tableau. */
  function breakdown() {
    const F = state.filters;
    const all = (state.spyTable[host] || []).filter((r) => !r.hidden && (!F.hide || !r.attacked)).map((r) => ({ r, loot: lootOf(r) }));
    if (!all.length) return null;
    const box = (list, key, val, label, title, cls) => {
      const n = list.length, loot = list.reduce((t, x) => t + x.loot, 0);
      const on = F[key] === val;
      return h('button', { class: 'bk ' + (cls || '') + (on ? ' on' : '') + (n ? '' : ' zero'), title: title + (n ? ' — ' + fmt(C.transportersNeeded(loot, 203, 0)) + ' GT pour tout piller' : ''), onclick: () => setFilters({ [key]: on ? '' : val }) },
        h('span', { class: 'bk-l' }, label), h('b', {}, String(n)), h('span', { class: 'bk-v' }, n ? short(loot) : '—'));
    };
    const inAge = (a) => all.filter(({ r }) => { const m = ageMin(r); return m >= a[2] && m < a[3]; });
    return h('div', { class: 'breakdown' },
      h('div', { class: 'bk-row' }, h('span', { class: 'bk-h' }, 'Contenu'), SPYCATS.map(([k, l, t, c]) => box(all.filter((x) => catOf(x.r, x.loot) === k), 'cat', k, l, t, c))),
      h('div', { class: 'bk-row' }, h('span', { class: 'bk-h' }, 'Ancienneté'), AGES.map((a) => box(inAge(a), 'ageb', a[0], a[1], 'Rapports de ' + a[1] + (a[0] === 'old' ? ' : les ressources ont pu changer, resonde avant d\'envoyer' : ''), a[0] === 'old' ? 'muted' : ''))),
      (F.cat || F.ageb) ? h('button', { class: 'ghost small', onclick: () => setFilters({ cat: '', ageb: '' }) }, 'Retirer ces filtres') : null);
  }
  function table(limit) {
    const { list, total } = rows();
    const body = h('tbody');
    if (!list.length) body.appendChild(h('tr', {}, h('td', { colspan: '7', class: 'muted', style: 'white-space:normal' }, total ? h('span', {}, 'Aucun rapport ne passe les filtres. ', h('button', { class: 'ghost', onclick: () => setFilters({ age: 0, clean: false, min: 0, minText: '' }) }, 'Tout afficher')) : 'Ouvre tes rapports d\'espionnage : ils s\'ajoutent ici tout seuls.')));
    for (const { r, loot } of list.slice(0, limit || 100)) {
      const clean = r.fleet === 0 && r.defense === 0;
      const risky = (r.fleetValue || 0) > 0 || (r.defValue || 0) > 0 || hasShips(r) || (r.defs && Object.keys(r.defs).length);
      const tr = h('tr', { class: (clean ? 'clean' : risky ? 'risky' : '') + (r.attacked ? ' attacked' : ''), title: 'Clic : détail du rapport' },
        h('td', {}, h('span', { class: 'coords', title: 'Copier les coordonnées', onclick: (e) => { e.stopPropagation(); navigator.clipboard && navigator.clipboard.writeText(r.coords); } }, r.coords + (r.moon ? ' L' : ''))),
        h('td', { style: 'max-width:110px;overflow:hidden;text-overflow:ellipsis' }, h('a', { href: '#', class: 'muted', title: 'Fiche du joueur', style: 'color:inherit;text-decoration:none', onclick: (e) => { e.preventDefault(); e.stopPropagation(); openCard(r.coords); } }, (r.player || '?') + (r.inactive ? ' (i)' : ''))),
        h('td', { class: 'num' }, h('b', {}, short(loot))),
        h('td', { class: 'num muted', title: fmt(C.transportersNeeded(loot, 202, 0)) + ' petits transporteurs' }, fmt(C.transportersNeeded(loot, 203, 0)) + ' GT'),
        h('td', { class: 'num muted', title: r.activity != null ? 'Activité il y a ' + r.activity + ' min' : '' }, ago(r.at || Date.now())),
        h('td', { class: 'num ' + (clean ? 'up' : risky ? 'down' : 'muted'), title: 'Flotte / défense' }, clean ? 'à nu' : fd(r)),
        h('td', { class: 'acts' },
          window.RadarRaid ? h('button', { class: 'go', title: window.RadarRaid.label(r) + ' : page d\'envoi du jeu préremplie, tu cliques sur « Envoyer »', onclick: (e) => { e.stopPropagation(); attack(r); } }, '🚀') : null,
          h('button', { title: 'Simuler', onclick: (e) => { e.stopPropagation(); (window.RadarCombatSim ? window.RadarCombatSim.simulate(r) : send('simulate', r)); } }, '⚔'),
          h('button', { title: r.attacked ? 'Remettre dans la liste' : 'Marquer comme attaquée', onclick: (e) => { e.stopPropagation(); patch(r, { attacked: !r.attacked }); } }, r.attacked ? '↺' : '✓'),
          h('button', { title: 'Retirer du tableau (ne revient pas, même si le rapport reste dans la messagerie)', onclick: (e) => { e.stopPropagation(); patch(r, { hidden: true }); } }, '✕')));
      tr.addEventListener('click', () => { selected = key(r) === selected ? null : key(r); renderAll(); });
      body.appendChild(tr);
      if (selected === key(r)) body.appendChild(h('tr', {}, h('td', { colspan: '7' }, detail(r))));
    }
    return h('div', { class: 'scroll' },
      h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Cible'), h('th', {}, 'Joueur'), h('th', { class: 'num' }, 'Butin'), h('th', { class: 'num' }, 'Pillage'), h('th', { class: 'num' }, 'Âge'), h('th', { class: 'num' }, 'F / D'), h('th', {}))), body));
  }
  function detail(r) {
    const line = (label, o) => o && Object.keys(o).length ? h('div', { class: 'small' }, h('strong', {}, label + ' : '), Object.keys(o).map((id) => C.name(id) + ' ' + fmt(o[id])).join(' · ')) : null;
    return h('div', { class: 'detail' },
      h('div', { class: 'small' }, 'Métal ' + short(r.metal) + ' · Cristal ' + short(r.crystal) + ' · Deutérium ' + short(r.deuterium) + ' · butin ' + (r.lootPct || 50) + ' %'),
      line('Flotte', r.ships), line('Défense', r.defs),
      r.tech && Object.keys(r.tech).length ? h('div', { class: 'small muted' }, 'Armes ' + (r.tech.weapons ?? '?') + ' · bouclier ' + (r.tech.shield ?? '?') + ' · protection ' + (r.tech.armor ?? '?')) : null,
      !hasShips(r) && r.fleet !== 0 ? h('div', { class: 'small muted' }, 'Ouvre le rapport détaillé pour lire la flotte, la défense et les technologies.') : null,
      planetsBox(r),
      h('div', { style: 'display:flex;flex-wrap:wrap;gap:6px' },
        window.RadarRaid ? h('button', { class: 'primary', onclick: () => attack(r) }, window.RadarRaid.label(r)) : null,
        h('button', { onclick: () => (window.RadarCombatSim ? window.RadarCombatSim.simulate(r) : send('simulate', r)) }, '⚔ Simuler'), h('button', { onclick: () => send('addTarget', r) }, 'Ajouter aux cibles d\'alliance')));
  }
  /** Ouvre la page d'envoi de flotte du jeu préremplie et marque la cible comme attaquée (dans le tableau seulement). */
  function attack(r) {
    const url = window.RadarRaid && window.RadarRaid.url(r);
    if (!url) return;
    patch(r, { attacked: true, attackedAt: Date.now() }).finally(() => { location.href = url; });
  }
  // @strict-remove
  function alertsTab() {
    const S = state.alertSettings;
    const chk = (label, k) => { const i = h('input', { type: 'checkbox', class: 'sw' }); i.checked = !!S[k]; i.addEventListener('change', () => { state.alertSettings = Object.assign({}, S, { [k]: i.checked }); api.storage.local.set({ alertSettings: state.alertSettings }); }); return h('label', { class: 'row' }, i, label); };
    return h('div', { style: 'display:grid;gap:8px' },
      chk('Me prévenir d\'une attaque', 'alerts'), chk('Avec un son', 'sound'),
      (() => { const i = h('input', { type: 'checkbox', class: 'sw' }); i.checked = S.repeat !== false;
        i.addEventListener('change', () => { state.alertSettings = Object.assign({}, state.alertSettings, { repeat: i.checked }); api.storage.local.set({ alertSettings: state.alertSettings }); });
        const sel = h('select', {}, [1, 2, 3, 5].map((m) => { const o = h('option', { value: m }, 'toutes les ' + m + ' min'); if ((+S.repeatMin || 1) === m) o.selected = true; return o; }));
        sel.addEventListener('change', () => { state.alertSettings = Object.assign({}, state.alertSettings, { repeatMin: +sel.value }); api.storage.local.set({ alertSettings: state.alertSettings }); });
        return h('div', { style: 'display:grid;gap:4px' }, h('label', { class: 'row', title: 'Le son et la notification reviennent tant que tu n\'as pas cliqué « Vu » sur le bandeau ou sur la notification (arrêt seul à l\'arrivée de la flotte, 30 min au plus)' }, i, 'Répéter l\'alerte d\'attaque tant que « Vu » n\'est pas cliqué'), h('label', { class: 'row sub' }, 'Rappel', sel)); })(),
      (() => { const i = h('input', { type: 'checkbox', class: 'sw' }); i.checked = S.relay !== false;
        i.addEventListener('change', () => { state.alertSettings = Object.assign({}, state.alertSettings, { relay: i.checked }); api.storage.local.set({ alertSettings: state.alertSettings }); });
        const st = h('div', { class: 'small muted' });
        api.storage.local.get('relayState', (r) => { const x = r && r.relayState; st.textContent = !x ? 'Aucune alerte relayée pour l\'instant.' : 'Dernier relais à ' + new Date(x.at).toLocaleTimeString('fr-FR').slice(0, 5) + ' : ' + x.sent + ' canal(aux)' + (x.errors && x.errors.length ? ' · erreur : ' + x.errors.join(' · ') : ''); });
        return h('div', { style: 'display:grid;gap:4px' }, h('label', { class: 'row', title: 'Chaque alerte d\'attaque (et ses rappels) part aussi vers tes canaux vérifiés sur le site : Discord, Telegram, notification push du téléphone (e-mail : la première seulement). Nécessite ton jeton.' }, i, 'Relayer les attaques vers mon téléphone (canaux d\'alerte du site)'),
          h('div', { class: 'small' }, h('a', { href: (state.settings && state.settings.server || 'https://radargalactique.com').replace(/\/$/, '') + '/compte#alertes', target: '_blank', rel: 'noopener' }, 'Régler mes canaux (Telegram, Discord, push) →')), st); })(),
      chk('Aussi pour les espionnages', 'spy'),
      (() => { const i = h('input', { type: 'checkbox', class: 'sw' }); i.checked = S.anomPlanet !== false;
        i.addEventListener('change', () => { state.alertSettings = Object.assign({}, state.alertSettings, { anomPlanet: i.checked }); api.storage.local.set({ alertSettings: state.alertSettings }); });
        return h('label', { class: 'row', title: 'Anomalies de tes missions en cours (Visiter anomalie) sans planète devant elles : alerte quand une planète y apparaît' }, i, 'Planète apparue devant une anomalie libre'); })(),
      (() => {
        // Anomalies libres surveillées (répertoire des anomalies vues en galaxie) et dernière vérification par la carte en ligne
        const d = h('div', { class: 'small sub', style: 'color:#9fc7e6' });
        const show = () => api.storage.local.get(['anomalyDir', 'anomWatchState'], (r) => {
          const dir = (((r || {}).anomalyDir || {})[host]) || {}, now = Date.now();
          const known = Object.keys(dir).filter((k) => !dir[k].exp || dir[k].exp > now);
          const mine = known.filter((k) => (dir[k].mission || 0) > now);
          const alive = mine;   // seulement les anomalies des missions de ton compte
          const free = alive.filter((k) => dir[k].free === true), taken = alive.filter((k) => dir[k].free === false), unk = alive.filter((k) => dir[k].free === undefined);
          const w = (r || {}).anomWatchState;
          d.textContent = mine.length + ' anomalie' + (mine.length > 1 ? 's' : '') + ' de tes missions en cours : '
            + free.length + ' libre' + (free.length > 1 ? 's' : '') + ' surveillée' + (free.length > 1 ? 's' : '') + (free.length ? ' (' + free.slice(0, 6).join(', ') + (free.length > 6 ? '…' : '') + ')' : '')
            + ', ' + taken.length + ' avec une planète devant' + (unk.length ? ', ' + unk.length + ' à vérifier' : '')
            + (alive.length ? '' : ' (aucune mission « Visiter anomalie » vue dans la liste des événements : ouvre-la une fois)')
            + ' · carte en ligne : ' + (w && w.error ? 'impossible, ' + w.error : w ? 'vérifiée à ' + new Date(w.at).toLocaleTimeString('fr-FR').slice(0, 5) + (w.found ? ', ' + w.found + ' planète(s) apparue(s)' : ', rien de nouveau') : 'pas encore vérifiée');
        });
        show(); api.storage.onChanged.addListener((ch) => { if (ch.anomalyDir || ch.anomWatchState) show(); });
        const now = h('button', { class: 'small', onclick: async () => { now.disabled = true; const r = await ask({ type: 'anomWatchNow' }); now.disabled = false; if (!r.ok) d.textContent = '✗ ' + (r.error || 'vérification impossible'); } }, 'Vérifier maintenant');
        const test = h('button', { class: 'small', onclick: () => window.postMessage({ radar: 'testAnomAlert' }, location.origin) }, 'Tester cette alerte');
        return h('div', { class: 'sub', style: 'display:grid;gap:4px' }, d, h('div', { style: 'display:flex;gap:6px' }, now, test));
      })(),
      (() => {
        // Relecture des systèmes des anomalies libres auprès du jeu (coupée par défaut)
        const i = h('input', { type: 'checkbox', class: 'sw' }); i.checked = !!S.anomPoll;
        i.addEventListener('change', () => { state.alertSettings = Object.assign({}, state.alertSettings, { anomPoll: i.checked }); api.storage.local.set({ alertSettings: state.alertSettings }); });
        const sel = h('select', {}, [2, 5, 10, 15, 30].map((m) => { const o = h('option', { value: m }, 'toutes les ' + m + ' min'); if ((+S.anomPollMin || 5) === m) o.selected = true; return o; }));
        sel.addEventListener('change', () => { state.alertSettings = Object.assign({}, state.alertSettings, { anomPollMin: +sel.value }); api.storage.local.set({ alertSettings: state.alertSettings }); });
        const d = h('div', { class: 'small', style: 'color:#9fc7e6' });
        const show = (x) => { d.textContent = !x ? 'Pas encore de relecture.' : 'Relu à ' + new Date(x.at).toLocaleTimeString('fr-FR').slice(0, 5) + ' : ' + x.systems + ' système' + (x.systems > 1 ? 's' : '') + (x.total > x.systems ? ' sur ' + x.total + ' (les autres aux tours suivants)' : '') + (x.error ? ' · erreur : ' + x.error : x.found ? ' · ' + x.found + ' planète(s) apparue(s)' : ' · rien de nouveau'); };
        api.storage.local.get('anomPollState', (r) => show(r && r.anomPollState)); api.storage.onChanged.addListener((ch) => { if (ch.anomPollState) show(ch.anomPollState.newValue); });
        const go = h('button', { class: 'small', title: 'Relire tout de suite les systèmes de ces anomalies (une fois)', onclick: () => { d.textContent = 'Relecture en cours…'; document.dispatchEvent(new CustomEvent('radar:anomPollNow')); } }, 'Relire maintenant');
        return h('div', { class: 'sub', style: 'display:grid;gap:4px' },
          h('label', { class: 'row', title: 'Tant qu\'un onglet du jeu est ouvert, l\'extension demande au jeu le contenu des systèmes de tes anomalies libres, comme si tu les affichais (10 systèmes au plus par tour). Requêtes faites sans clic de ta part : à tes risques.' }, i, 'Relire moi-même ces systèmes en arrière-plan'),
          h('label', { class: 'row sub' }, 'Fréquence', sel), h('div', { style: 'display:flex;gap:6px;align-items:center' }, go), d,
          h('p', { class: 'small muted' }, 'Requêtes envoyées au jeu sans clic de ta part (comme la surveillance des missions d\'anomalie) : à tes risques.'));
      })(),
      dfWatchBox(),
      chk('Surveiller mes missions d\'anomalie en arrière-plan (relit la page Orion › Missions)', 'orionPoll'),
      (() => { const sel = h('select', {}, [1, 2, 3, 5, 10].map((m) => { const o = h('option', { value: m }, 'toutes les ' + m + ' min'); if ((+S.orionPollMin || 3) === m) o.selected = true; return o; }));
        sel.addEventListener('change', () => { state.alertSettings = Object.assign({}, state.alertSettings, { orionPollMin: +sel.value }); api.storage.local.set({ alertSettings: state.alertSettings }); });
        return h('label', { class: 'row sub' }, 'Fréquence', sel); })(),
      (() => { const d = h('div', { class: 'small', style: 'color:#9fc7e6' }); const show = (x) => { d.textContent = !x ? 'Pas encore de relecture.' : x.error ? 'Dernière relecture ' + new Date(x.at).toLocaleTimeString('fr-FR') + ' : échec — ' + x.error : 'Dernière relecture ' + new Date(x.at).toLocaleTimeString('fr-FR') + ' : ' + x.missions + ' mission(s), ' + x.attacked + ' attaquée(s), ' + x.threats + ' menace(s)'; };
        api.storage.local.get('orionPollState', (r) => show(r && r.orionPollState)); api.storage.onChanged.addListener((ch) => { if (ch.orionPollState) show(ch.orionPollState.newValue); }); return d; })(),
      h('p', { class: 'small muted' }, 'Le jeu ne montre une attaque sur une mission d\'anomalie que sur la page Orion. Avec cette option, tant qu\'un onglet du jeu est ouvert, l\'extension relit cette page à la fréquence choisie (un seul onglet à la fois) et t\'alerte sur toutes les pages. Coupé par défaut : c\'est une requête automatique au serveur du jeu.'),
      h('p', { class: 'small muted' }, 'L\'alerte lit l\'indicateur d\'attaque et la liste des événements affichés par le jeu. Rien n\'est envoyé, aucune flotte ne bouge.'),
      h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;align-items:center' },
        h('button', { onclick: () => window.postMessage({ radar: 'testAlert' }, location.origin) }, 'Tester l\'alerte'),
        h('button', { title: 'Copie ce que Radar lit sur cette page (réglages, lignes d\'événements, résumé du haut) : à coller dans la conversation pour trouver pourquoi une alerte ne vient pas. Aucune donnée personnelle hors coordonnées et pseudos.', onclick: (e) => {
          const d = window.__radarAlertDiag ? window.__radarAlertDiag() : { erreur: 'module des alertes absent' };
          navigator.clipboard.writeText(JSON.stringify(d, null, 1)).then(() => { e.target.textContent = '✓ Relevé copié'; });
        } }, 'Copier le relevé des alertes')),
      remindersBox());
  }
  /** Champs de débris surveillés : liste (ajout par ◎ dans la galaxie), fréquence, relecture, journal. */
  function dfWatchBox() {
    const S = state.alertSettings;
    const box = h('div', { style: 'display:grid;gap:4px;border-top:1px solid rgba(255,255,255,.06);padding-top:6px' });
    const i = h('input', { type: 'checkbox', class: 'sw' }); i.checked = S.dfWatch !== false;
    i.addEventListener('change', () => { state.alertSettings = Object.assign({}, state.alertSettings, { dfWatch: i.checked }); api.storage.local.set({ alertSettings: state.alertSettings }); });
    const sel = h('select', {}, [1, 2, 3, 5, 10, 15, 30].map((m) => { const o = h('option', { value: m }, 'toutes les ' + m + ' min'); if ((+S.dfMin || 2) === m) o.selected = true; return o; }));
    sel.addEventListener('change', () => { state.alertSettings = Object.assign({}, state.alertSettings, { dfMin: +sel.value }); api.storage.local.set({ alertSettings: state.alertSettings }); });
    const listEl = h('div', { class: 'small', style: 'display:grid;gap:2px' });
    const stateEl = h('div', { class: 'small', style: 'color:#9fc7e6' });
    const fmt = (n) => Math.round(n || 0).toLocaleString('de-DE');
    const show = () => api.storage.local.get(['dfWatch', 'dfPollState'], (r) => {
      const mine = (((r || {}).dfWatch || {})[host]) || {};
      const ks = Object.keys(mine).sort((a, b) => { const A = a.split(':').map(Number), B = b.split(':').map(Number); return A[0] - B[0] || A[1] - B[1] || A[2] - B[2]; });
      listEl.replaceChildren(...(ks.length ? ks.map((k) => {
        const o = mine[k], tot = (o.m || 0) + (o.c || 0) + (o.d || 0);
        const rm = h('button', { class: 'small', title: 'Ne plus surveiller', onclick: () => api.storage.local.get('dfWatch', (st) => { const all = st.dfWatch || {}; if (all[host]) delete all[host][k]; api.storage.local.set({ dfWatch: all }); }) }, '✕');
        const [g, s] = k.split(':');
        return h('div', { style: 'display:flex;gap:6px;align-items:center' },
          h('a', { href: location.origin + '/game/index.php?page=ingame&component=galaxy&galaxy=' + g + '&system=' + s, style: 'color:#ffb547;min-width:72px' }, '[' + k + ']'),
          h('span', { style: 'flex:1', title: 'Métal ' + fmt(o.m) + ' · cristal ' + fmt(o.c) + ' · deutérium ' + fmt(o.d) }, tot ? fmt(o.m) + ' / ' + fmt(o.c) + (o.d ? ' / ' + fmt(o.d) : '') : 'vide'),
          h('span', { class: 'muted' }, o.t ? new Date(o.t).toLocaleTimeString('fr-FR').slice(0, 5) : ''), rm);
      }) : [h('span', { class: 'muted' }, 'Aucun champ : clique sur ◎ dans la case des débris d\'une position en galaxie.')]));
      const x = (r || {}).dfPollState;
      stateEl.textContent = !x ? 'Pas encore de relecture.' : 'Relu à ' + new Date(x.at).toLocaleTimeString('fr-FR').slice(0, 5) + ' : ' + x.fields + ' champ' + (x.fields > 1 ? 's' : '') + ' dans ' + x.systems + ' système' + (x.systems > 1 ? 's' : '') + (x.changes ? ' · ' + x.changes + ' changement(s)' : ' · rien de nouveau') + (x.error ? ' · erreur : ' + x.error : '');
    });
    show(); api.storage.onChanged.addListener((ch) => { if (ch.dfWatch || ch.dfPollState) show(); });
    const go = h('button', { class: 'small', onclick: () => { stateEl.textContent = 'Relecture en cours…'; document.dispatchEvent(new CustomEvent('radar:dfPollNow')); } }, 'Relire maintenant');
    const logBtn = h('button', { class: 'small', onclick: () => api.storage.local.get('dfLog', (r) => { const lg = (((r || {}).dfLog || {})[host]) || []; window.alert(lg.length ? lg.slice(-40).join('\n') : 'Journal vide.'); }) }, 'Journal');
    box.append(h('label', { class: 'row', title: 'Alerte quand un champ de ta liste disparaît, baisse (recyclé), apparaît ou grossit (combat)' }, i, 'Champs de débris surveillés'),
      h('label', { class: 'row sub' }, 'Fréquence', sel), listEl, h('div', { style: 'display:flex;gap:6px' }, go, logBtn), stateEl,
      h('p', { class: 'small muted' }, 'Ajout : ◎ dans la case des débris en galaxie. Relit les systèmes de la liste auprès du jeu, même sur une autre page, tant qu\'un onglet du jeu est ouvert. Requêtes sans clic de ta part : à tes risques.'));
    return box;
  }
  // @strict-end
  function raidSettings() {
    const RS = (window.RadarRaid && window.RadarRaid.settings) || { ship: 203, margin: 10, hyper: 0 };
    const save = (k, v) => { const n = Object.assign({}, RS, { [k]: v }); api.storage.local.set({ raidSettings: n }); };
    const ship = h('select', {}, [[203, 'Grand transporteur'], [202, 'Petit transporteur'], [219, 'Éclaireur']].map(([v, l]) => { const o = h('option', { value: v }, l); if (+RS.ship === v) o.selected = true; return o; }));
    ship.addEventListener('change', () => save('ship', +ship.value));
    const margin = h('input', { type: 'number', min: '0', max: '100', value: RS.margin, style: 'width:70px' });
    margin.addEventListener('change', () => save('margin', +margin.value || 0));
    const probesI = h('input', { type: 'number', min: '0', max: '9999', value: RS.probes || '', placeholder: 'jeu', style: 'width:70px', title: 'Vide ou 0 : le nombre réglé dans les options du jeu' });
    probesI.addEventListener('change', () => save('probes', Math.max(0, +probesI.value || 0)));
    const debrisI = h('input', { type: 'number', min: '0', step: '10', value: Math.round((RS.debrisMin == null ? 100000 : RS.debrisMin) / 1000), style: 'width:70px' });
    debrisI.addEventListener('change', () => save('debrisMin', Math.max(0, +debrisI.value || 0) * 1000));
    const hyper = h('input', { type: 'number', min: '0', max: '40', value: RS.hyper, style: 'width:70px' });
    hyper.addEventListener('change', () => save('hyper', +hyper.value || 0));
    return h('div', { style: 'display:grid;gap:6px' },
      h('label', { class: 'row small' }, 'Vaisseau de pillage', ship),
      h('label', { class: 'row small' }, 'Marge en plus (%)', margin, 'Hyperespace', hyper),
      h('label', { class: 'row small' }, 'Sondes par espionnage (vide = réglage du jeu)', probesI),
      h('label', { class: 'row small' }, 'Détailler les débris (faucheurs, recycleurs) à partir de', debrisI, 'k'),
      h('span', { class: 'hint' }, 'Le bouton 🚀 ouvre la page d\'envoi du jeu préremplie ; c\'est toi qui cliques sur « Envoyer ».'));
  }
  function accountBox() {
    const me = (state.account || {})[host] || { tech: {} };
    const t = me.techV === 2 ? (me.tech || {}) : {};
    const techAt = me.techV === 2 ? me.techAt : null;
    const CL = { general: 'Général', collector: 'Collecteur', discoverer: 'Explorateur' };
    const link = (c, l) => h('a', { class: 'btnlike', href: location.origin + '/game/index.php?page=ingame&component=' + c }, l);
    const v = (x) => x == null ? h('span', { class: 'muted' }, '?') : String(x);
    const row = (l, x) => h('tr', {}, h('td', {}, l), h('td', { class: 'num' }, v(x)));
    const ships = me.lfShips || null;
    const N = { 202: 'Petit transporteur', 203: 'Grand transporteur', 204: 'Chasseur léger', 205: 'Chasseur lourd', 206: 'Croiseur', 207: 'Vaisseau de bataille', 208: 'Colonisateur', 209: 'Recycleur', 210: 'Sonde', 211: 'Bombardier', 213: 'Destructeur', 214: 'Étoile de la mort', 215: 'Traqueur', 218: 'Faucheur', 219: 'Éclaireur' };
    const pc = (x) => x ? (x > 0 ? '+' : '') + String(x).replace('.', ',') + ' %' : '—';
    return h('div', { style: 'display:grid;gap:10px' },
      h('div', { class: 'small' }, 'Lu automatiquement quand tu passes sur les pages du jeu. Rien à saisir.'),
      h('div', { style: 'display:grid;gap:6px' },
        h('strong', {}, 'Classe : ' + (CL[me.cls] || '?')),
        h('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:8px' }, h('strong', {}, 'Recherches'),
          h('span', { class: 'small muted' }, techAt ? 'lues ' + rel(techAt) : 'pas encore lues'), link('research', techAt ? 'Relire' : 'Ouvrir Recherche')),
        h('table', {}, h('tbody', {}, row('Technologie armes', t.weapons), row('Technologie bouclier', t.shield), row('Protection des vaisseaux', t.armor),
          row('Réacteur à combustion', t.combustion), row('Réacteur à impulsion', t.impulse), row('Propulsion hyperespace', t.hyperspace), row('Technologie hyperespace', t.hyperTech), row('Astrophysique', t.astrophysics)))),
      h('div', { style: 'display:grid;gap:6px;border-top:1px solid var(--line);padding-top:10px' },
        h('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:8px' }, h('strong', {}, 'Bonus de formes de vie'),
          h('span', { class: 'small muted' }, me.lfAt ? 'lus ' + rel(me.lfAt) : 'pas encore lus'), link('lfbonuses', me.lfAt ? 'Relire' : 'Ouvrir les bonus')),
        ships ? h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Vaisseau'), h('th', {}, 'Armes'), h('th', {}, 'Bouclier'), h('th', {}, 'Coque'), h('th', {}, 'Fret'))),
          h('tbody', {}, Object.keys(ships).sort().map((id) => h('tr', {}, h('td', { class: 'small' }, N[id] || id), h('td', { class: 'num small' }, pc(ships[id].weapons)), h('td', { class: 'num small' }, pc(ships[id].shield)), h('td', { class: 'num small' }, pc(ships[id].armor)), h('td', { class: 'num small' }, pc(ships[id].cargo))))))
          : h('p', { class: 'small muted' }, 'Ouvre une fois la page « Bonus de forme de vie » du jeu (menu des formes de vie) : les bonus de chaque vaisseau sont lus.')),
      h('p', { class: 'small muted' }, 'Tout ceci part avec chaque ⚔ Simuler. Les valeurs se mettent à jour à chaque passage sur ces pages.'));
  }

  // ------------------------------------------------------------ Réglages fins : une clé par élément (inPageUI), activé sauf si false
  // [clé, libellé, clé parente] — une sous-option est grisée quand sa fonction principale est coupée.
  const SECTIONS = [
    ['spy', 'Espionnage', [
      ['spybar', 'Bandeau sous chaque rapport d\'espionnage'], ['spybar.cargo', 'Transporteurs nécessaires (GT / PT)', 'spybar'], ['spybar.fd', 'Flotte et défense, « à nu »', 'spybar'],
      ['spybar.attack', 'Bouton 🚀 Attaquer', 'spybar'], ['spybar.wave2', 'Bouton 2e vague (ce qu\'il reste après le premier raid)', 'spybar'], ['spybar.sim', 'Bouton ⚔ Simuler', 'spybar'], ['sim.ingame', '⚔ Simuler ouvre le simulateur de combat dans le jeu (sinon le simulateur du site, dans un onglet)'], ['spybar.target', 'Bouton ＋ Ajouter aux cibles', 'spybar'],
      ['keys.spy', 'Raccourcis A (attaquer) et S (simuler) au survol d\'un rapport'], ['spy.rows', 'Vue compacte : butin, transporteurs, flotte/défense et actions dans les lignes du jeu, barre de tri et filtres'], ['inline', 'Ancien tableau « Cibles » au-dessus des rapports (désactivé par défaut)']]],
    ['combat', 'Combats', [
      ['combat', 'Bandeau sous chaque rapport de combat'], ['combat.lootIf', 'Butin contre une cible honorable (75 %) ou un bandit (100 %)', 'combat'],
      ['combat.summary', 'Barre de totaux en haut des rapports (butin, débris, pertes, bilan) et badge ORION', 'combat'], ['combat.debris', 'Débris, faucheurs, recycleurs', 'combat'], ['combat.convert', 'Bouton 📋 Convertir', 'combat'], ['combat.recycle', 'Bouton ♻ Recycler', 'combat']/*@strict-remove*/, ['combat.recycleDirect', '♻ envoie les recycleurs directement (sinon fenêtre de la galaxie)', 'combat.recycle']/*@strict-end*/]],
    ['galaxy', 'Galaxie et joueurs', [
      ['gx.chip', 'Pastille de butin à côté des planètes espionnées'], ['gx.who', 'Rond pour ouvrir la fiche du joueur'], ['gx.planets', 'Clic sur un pseudo : ses planètes sous le menu'], /*@strict-remove*/['gx.scanOpen', 'Bloc des planètes : relever l\'activité, les lunes et les planètes disparues de chaque système à l\'ouverture (requêtes au jeu sans clic de ta part, à tes risques)', 'gx.planets'], /*@strict-end*//*@strict-remove*/['gx.spyDirect', 'Bloc des planètes : 👁 envoie les sondes directement (sinon page d\'envoi préremplie)', 'gx.planets'],/*@strict-end*/ ['gx.marks', 'Marques ✕ + ⇄ des changements depuis la carte publique'],
      ['gx.debris', 'Taille des champs de débris', null, [['num', 'Un nombre'], ['short', 'Un nombre (court)'], ['img', 'Une image de plus en plus grande'], ['off', '—']], 'num'],
      ['gx.debrisMin', 'Surligner les débris à partir de', null, [['0', '—'], ['10000', '10 k'], ['50000', '50 k'], ['100000', '100 k'], ['500000', '500 k'], ['1000000', '1 M'], ['5000000', '5 M']], '100000'],
      ['gx.colors', 'Joueurs et alliances marqués en couleur (marquer depuis la fiche du joueur)'], ['gx.rankPlayer', 'Rang des joueurs après leur nom'], ['gx.rankAlly', 'Rang et membres des alliances après leur sigle'],
      ['gx.keys', 'Touches A / D système précédent / suivant, Entrée réaffiche'], ['gx.space', 'Espace : continuer dans le même sens', 'gx.keys'],
      // @strict-remove
      ['gx.recycleDirect', 'Clic sur les débris : recycleurs envoyés directement (nombre donné par le jeu)'],
      // @strict-end
      ['galaxy', 'Encadré « Radar · Galaxie » sous le système : changements et balayage guidé'],
      ['gx.anomalies', 'Répertoire des anomalies Orion vues dans la galaxie (même encadré)'],
      ['anom.share', 'Partager les anomalies vues avec ton espace d\'alliance et voir les leurs (envoie positions et niveaux au site ; désactivé par défaut)'],
      ['nospy.share', 'Partager la liste « Ne pas sonder » avec ton espace d\'alliance (désactivé par défaut)'],
      ['card.spy', 'Fiche joueur : boutons 👁 espionner planète et lune'], ['card.activity', 'Fiche joueur : « Relever l\'activité »'], ['card.missing', 'Fiche joueur : recherche des planètes manquantes']]],
    ['orion', 'Orion (centre de contrôle)', [
      ['orion.value', 'Scanner et missions : MSU par lithium, durée en production de lithium, tri des résultats'], ['orion.claim', 'Aperçu des missions : lithium à payer pour tout récupérer, comparé à ton stock et ta production'], ['orion.sim', 'Missions acceptées : bouton « Simuler les vagues » (ouvre le simulateur d\'anomalie de Radar avec les vagues annoncées)'], ['orion.danger', 'Danger autour des anomalies : joueurs du système et top militaires proches (envoie galaxie:système à Radar ; désactivé par défaut)']]],
    /*@strict-remove*/    ['fleet', 'Envoi de flotte', [
      ['fleet.agr', 'Panneau d\'envoi façon AntiGame (tout régler à l\'étape 1, rempli à l\'étape 2)'], ['fleet.target', 'Joueur ciblé sous les coordonnées (nom vu en galaxie)', 'fleet.agr'], ['fleet.targetInfo', 'Joueur ciblé : rang, rang militaire, statut et alliance (interroge Radar ; désactivé par défaut)', 'fleet.target'], ['fleet.keys', 'Touches 1 à 0 pour choisir la mission'], ['fleet.short', 'Raccourcis de destination : derniers vols et mes planètes'], ['fleet.remain', 'Vaisseaux restants sur les images'], ['fleet.arrows', 'Flèches ↑ ↓ dans les champs (Maj ×10, Ctrl ×100)'], ['fleet.collect', 'Collecte guidée : préparer le transport vers une planète, puis planète suivante'], ['collect.ship', 'Collecte : transporteur préféré', 'fleet.collect', [['203', 'Grand transporteur'], ['202', 'Petit transporteur']], '203'], ['fleet.save', 'Fleetsave : heure d\'arrivée et de retour à chaque vitesse, vitesse pour revenir à l\'heure voulue', 'fleet.agr'], ['fleet.templates', 'Modèles de flotte (expédition guidée : vaisseaux, cible :16 et mission préremplis)'], ['fleet.reserve', 'Réserve par planète : vaisseaux et ressources laissés par « Tous » (réglée dans le panneau d\'envoi)'],
      ['dispatch', 'Barre Radar sur la page d\'envoi (désactivée par défaut, refonte en cours)'], ['dispatch.target', 'Ligne Cible (rapport, butin, activité, Simuler avec cette flotte)', 'dispatch'],
      ['dispatch.cargo', 'Ligne Fret (capacité, GT / PT / ÉCL en un clic, deutérium gardé)', 'dispatch'], ['dispatch.flight', 'Ligne Vol (arrivée, retour, vitesse pour une heure)', 'dispatch'],
      ['dispatch.plan', 'Préparer tout à l\'étape 1 (destination, mission, ressources, vitesse), rempli à l\'étape 2', 'dispatch'], ['dispatch.templates', 'Flottes enregistrées', 'dispatch'],
      ['dispatch.dest', 'Mes planètes et dernières destinations', 'dispatch'], ['dispatch.load', 'Chargement des ressources', 'dispatch']]],/*@strict-end*/
    ['planets', 'Liste des planètes', [['pl.res', 'Ressources de chaque planète sous son nom']]],
    ['costs', 'Coûts dans les fiches', [['costs', 'Coût, ce qui manque et niveaux cumulés sous la fiche d\'un bâtiment, d\'une recherche ou d\'un vaisseau'], ['costs.cargo', 'Transporteurs pour apporter ce qui manque', 'costs'], ['costs.time', 'Délai avec la production de la planète', 'costs']]],
    ['events', 'Liste des événements', [
      ['ev.details', 'Vaisseaux et chargement sous chaque flotte'], ['ev.abbr', 'Abréviations des vaisseaux (PT, GT, VB…)', 'ev.details'],
      ['ev.colors', 'Couleur par mission, retours assombris'], ['ev.summary', 'Résumé : mes flottes, vaisseaux, ressources en vol'], ['ev.enemyTime', 'Flotte ennemie : bouton ⏱ (sa vitesse, son départ, son retour chez lui sur le site)']/*@strict-remove*/, ['ev.recallLast', 'Bouton « Rappeler la dernière »']/*@strict-end*/]],
    /*@strict-remove*/['phalanx', 'Phalange', [
      ['phal.journal', 'Journal des changements à chaque scan (flottes nouvelles, vaisseaux ajoutés ou retirés, rappels, groupements) ; touche R pour rafraîchir'],
      ['phal.sound', 'Petit son quand un scan montre un changement', 'phal.journal'],
      ['phal.auto', 'Rafraîchissement automatique : bouton ⏯ dans la fenêtre de phalange (requêtes sans clic de ta part, à tes risques ; arrêt seul au bout d\'une heure)', 'phal.journal'],
      ['phal.every', 'Intervalle du rafraîchissement automatique', 'phal.auto', [['1', '1 s'], ['2', '2 s'], ['3', '3 s'], ['5', '5 s'], ['10', '10 s'], ['15', '15 s'], ['30', '30 s'], ['60', '1 min']], '10']]],/*@strict-end*/
    ['movement', 'Mouvements de flotte', [
      ['mv.summary', 'Bandeau « En vol » : ressources et vaisseaux de toutes tes flottes'], ['mv.details', 'Vaisseaux et chargement à la place de la piste animée'], ['mv.abbr', 'Abréviations des vaisseaux', 'mv.details'], ['mv.colors', 'Couleur par mission, retours assombris'],
      ['mv.target', 'Nom de la cible après la mission'], ['mv.reversal', 'Heure de retour si rappel maintenant']/*@strict-remove*/, ['mv.recallLast', 'Bouton « Rappeler la dernière » (actif après 0,8 s de survol)']/*@strict-end*/]],
    ['misc', 'Raccourcis et fiches', [
      ['keys.planets', 'Touches F1 à F11 (sauf F5) : planètes de la liste, Maj : lune'], ['title.next', 'Titre de l\'onglet : prochain événement'],
      ['detail.end', 'Fiches : heure de fin de construction']/*@strict-remove*/, ['detail.amount', 'Fiches : boutons +10, +100, ×10 pour la quantité']/*@strict-end*/, ['gx.status', 'Galaxie : lignes colorées selon le statut du joueur'], ['menu.links', 'Liens perso dans le menu de gauche']]],
    /*@strict-remove*/['anomaly', 'Anomalies', [['recall', 'Bouton Rappeler dans la liste des événements'], ['recall.orion', 'Bouton Rappeler la flotte sur la page Orion']]],/*@strict-end*/
    ['empire', 'Empire et expéditions', [
      ['empire', 'Encadré Empire dans la vue d\'ensemble'], ['empire.full', 'Temps avant entrepôt plein', 'empire'], ['empire.roi', 'Plan de développement : mines, plasma et colonies classées par amortissement', 'empire'], ['infocompte', 'InfoCompte : points du compte par catégorie, planète et lune'], ['buildlist', 'Liste de constructions (＋ dans la fiche d\'un bâtiment ou d\'une recherche, liste dans la vue d\'ensemble)'], ['empire.toast', 'Message après lecture de la page Empire du jeu'], ['expe', 'Bilan des expéditions dans la messagerie']]]
  ];
  const OFF_BY_DEFAULT = { dispatch: true, 'dispatch.plan': true, 'orion.danger': true, 'fleet.targetInfo': true, inline: true, 'anom.share': true, 'nospy.share': true, 'phal.auto': true };
  // @strict-remove
  // Version publique : fonctions retirées (envois directs, partages automatiques) toujours coupées et sans réglage
  // @strict-end
  const FOFF = (globalThis.RadarFlavor && globalThis.RadarFlavor.off) || [];
  const viewOn = (k) => FOFF.includes(k) ? false : OFF_BY_DEFAULT[k] ? state.ui[k] === true : state.ui[k] !== false;
  const setUI = (k, v) => { state.ui = Object.assign({}, state.ui, { [k]: v }); userSet = Date.now(); api.storage.local.set({ inPageUI: state.ui }); };
  let userSet = 0;
  const sw = (k, label, parent) => {
    if (FOFF.includes(k)) return '';
    const i = h('input', { type: 'checkbox', class: 'sw' }); i.checked = viewOn(k);
    if (parent && !viewOn(parent)) i.disabled = true;
    i.addEventListener('change', () => setUI(k, i.checked));
    return h('label', { class: 'row' + (parent ? ' sub' : '') + (i.disabled ? ' off' : '') }, i, label);
  };
  // Choix entre plusieurs valeurs (comme les listes d'options d'AntiGame)
  const pick = (k, label, opts, def) => {
    const cur = state.ui[k] == null ? def : state.ui[k];
    const sel = h('select', { class: 'pick' }, opts.map(([v, l]) => { const o = h('option', { value: v }, l); if (v === cur) o.selected = true; return o; }));
    sel.addEventListener('change', () => setUI(k, sel.value));
    return h('label', { class: 'row pickrow' }, h('span', {}, label), sel);
  };
  let openSec = 'home', query = '';
  // Rubrique de la fenêtre de réglages : navigation à gauche, contenu à droite (ou toutes, filtrées, pendant une recherche)
  const ICONS = { home: '🏠', spy: '🔍', combat: '⚔', galaxy: '🪐', orion: '🛰', fleet: '🚀', dispatch: '🚀', planets: '🌍', costs: '🧮', events: '⏱', phalanx: '📡', movement: '↗', misc: '⌨', anomaly: '🌀', empire: '🏛', alerts: '🔔', online: '🔗', account: '👤', design: '🎨', update: '⬆', data: '💾' };
  function section(id, title, body, count) {
    return { id, title, body, count };
  }
  function settingsView() {
    const secs = SECTIONS.map(([id, title, items]) => {
      const n = items.filter(([k]) => viewOn(k)).length;
      const extra = id === 'combat' ? debrisBox() : id === 'fleet' ? raidSettings() : id === 'galaxy' ? mapBox() : id === 'planets' ? moonsBox() : id === 'misc' ? linksBox() : null;
      return section(id, title, [items.filter(([k]) => !FOFF.includes(k)).map(([k, l, p, opts, def]) => opts ? pick(k, l, opts, def) : sw(k, l, p)), extra], n + ' / ' + items.length);
    });
    return [
      secs,
      // @strict-remove
      globalThis.RadarFlavor && globalThis.RadarFlavor.alerts === false ? null : section('alerts', 'Alertes', alertsTab()),
      // @strict-end
      section('online', 'Radar Galactique en ligne', onlineBox()),
      section('account', 'Mon compte', accountBox()),
      section('design', 'Apparence', [designTab(), (() => { const i = h('input', { type: 'checkbox', class: 'sw' }); i.checked = document.getElementById('radar-nav') ? state.ui.launcher === true : state.ui.launcher !== false; i.addEventListener('change', () => setUI('launcher', i.checked)); return h('label', { class: 'row' }, i, 'Pastille Radar en bas à droite (l\'entrée du menu de gauche et Alt + R suffisent)'); })(), sw('navEntry', 'Entrée « Radar Galactique » dans le menu de gauche du jeu'), sw('fx', 'Animations (étoiles quand un rapport est compté)'), pick('uiLang', 'Langue de l\'interface Radar (rechargement de la page)', [['auto', 'Automatique (langue du jeu)']].concat((globalThis.RadarI18n && globalThis.RadarI18n.available) || [['fr', 'Français']]), 'auto')]),
      section('update', 'Mise à jour', updateBox()),
      section('data', 'Données et sauvegarde', dataBox())
    ];
  }
  // Liaison au site : jeton, accord, envoi automatique du journal (mêmes clés que le panneau latéral)
  function onlineBox() {
    const box = h('div', { style: 'display:grid;gap:8px' });
    (async () => {
      const st = await api.storage.local.get(['server', 'token', 'consent', 'autoJournal', 'journalAuto', 'journalQueue', 'planetsSync', 'planetsSyncState', 'gxSync', 'gxSyncState', 'icSync', 'icSyncState']);
      const server = (st.server || 'https://radargalactique.com').replace(/\/$/, '');
      const tok = h('input', { type: 'password', autocomplete: 'off', placeholder: 'rg_…', value: st.token || '', style: 'width:100%' });
      const status = h('div', { class: 'small' });
      const consent = h('input', { type: 'checkbox', class: 'sw' }); consent.checked = !!st.consent;
      const auto = h('input', { type: 'checkbox', class: 'sw' }); auto.checked = !!st.autoJournal;
      const psync = h('input', { type: 'checkbox', class: 'sw' }); psync.checked = !!st.planetsSync;
      const ps = st.planetsSyncState;
      const pstate = h('div', { class: 'small muted' }, ps ? (ps.ok ? 'Planètes envoyées ' + new Date(ps.at).toLocaleString('fr-FR') + ' (' + (ps.stored || 0) + ')' + (ps.note ? ' — ' + ps.note : '') : 'Planètes : échec — ' + ps.error) : '');
      psync.addEventListener('change', async () => { await api.storage.local.set({ planetsSync: psync.checked, planetsSent: {} }); });
      const gsync = h('input', { type: 'checkbox', class: 'sw' }); gsync.checked = !!st.gxSync;
      const gs = st.gxSyncState;
      const gstate = h('div', { class: 'small muted' }, gs ? (gs.ok ? (gs.systems || 0) + ' système(s) envoyé(s), dernier [' + gs.last + '] ' + new Date(gs.at).toLocaleTimeString('fr-FR') : 'Galaxie : échec — ' + gs.error) : '');
      gsync.addEventListener('change', async () => { await api.storage.local.set({ gxSync: gsync.checked }); });
      const isync = h('input', { type: 'checkbox', class: 'sw' }); isync.checked = !!st.icSync;
      const is = st.icSyncState;
      const istate = h('div', { class: 'small muted' }, is ? (is.ok ? 'InfoCompte envoyé ' + new Date(is.at).toLocaleString('fr-FR') : 'InfoCompte : échec — ' + is.error) : '');
      isync.addEventListener('change', async () => { await api.storage.local.set({ icSync: isync.checked, icSent: {} }); });
      const why = h('div', { class: 'small', style: 'color:#ff8a7a' });
      const last = h('div', { class: 'small muted' });
      const lock = async () => {
        const { token = '' } = await api.storage.local.get('token');
        const ok = consent.checked && /^rg_[a-f0-9]{48}$/.test(token);
        auto.disabled = !ok; psync.disabled = !ok; gsync.disabled = !ok; isync.disabled = !ok;
        if (!ok && isync.checked) { isync.checked = false; await api.storage.local.set({ icSync: false }); }
        if (!ok && gsync.checked) { gsync.checked = false; await api.storage.local.set({ gxSync: false }); }
        if (!ok && auto.checked) { auto.checked = false; await api.storage.local.set({ autoJournal: false }); }
        if (!ok && psync.checked) { psync.checked = false; await api.storage.local.set({ planetsSync: false }); }
        why.textContent = ok ? '' : !token ? 'Enregistre d\'abord ton jeton.' : !/^rg_[a-f0-9]{48}$/.test(token) ? 'Ce jeton n\'a pas le bon format (rg_ suivi de 48 caractères).' : 'Coche d\'abord « J\'autorise les envois ».';
      };
      const j = st.journalAuto;
      last.textContent = (st.journalQueue || []).length + ' rapport(s) en attente d\'envoi' + (j ? ' · dernier envoi automatique ' + new Date(j.at).toLocaleTimeString('fr-FR') + (j.ok ? '' : ' (échec : ' + j.error + ')') : '');
      const save = h('button', { onclick: async () => {
        await api.storage.local.set({ token: tok.value.trim() });
        status.textContent = 'Vérification…';
        const r = await ask({ type: 'api', path: '/api/v1/me' });
        status.textContent = r.ok ? '✓ Connecté : ' + (r.data.name || '') : '✗ ' + (r.error || 'jeton refusé');
        status.style.color = r.ok ? '#7cd34a' : '#ff8a7a';
        lock();
      } }, 'Enregistrer et tester');
      consent.addEventListener('change', async () => { await api.storage.local.set({ consent: consent.checked }); lock(); });
      auto.addEventListener('change', async () => {
        await api.storage.local.set({ autoJournal: auto.checked });
        if (auto.checked) { const r = await ask({ type: 'pushJournal' }); status.textContent = r.ok ? '✓ ' + (r.sent || 0) + ' rapport(s) envoyé(s)' : '✗ ' + (r.error || ''); }
      });
      box.append(
        h('div', { class: 'small' }, '1. Sur le site, ', h('a', { href: server + '/compte#extension', target: '_blank', rel: 'noopener', style: 'color:#ffb648' }, 'Mon compte › Extension Companion'), ' : crée un jeton et copie-le.'),
        h('label', { class: 'small' }, '2. Colle-le ici :'), tok, save, status,
        h('label', { class: 'row' }, consent, 'J\'autorise les envois vers Radar Galactique'),
        h('label', { class: 'row sub' }, auto, 'Envoi automatique du journal : combats, recyclages et expéditions que j\'affiche dans mes messages'),
        h('label', { class: 'row sub' }, psync, 'Envoyer la position de mes planètes et lunes (met à jour la carte du site sans attendre l\'API du jeu)'),
        pstate,
        h('label', { class: 'row sub' }, gsync, 'Envoyer les systèmes que je parcours en galaxie (planètes, lunes, positions libérées) pour tenir la carte du site à jour'),
        gstate,
        h('label', { class: 'row sub' }, isync, 'Envoyer la répartition de mes points (InfoCompte : bâtiments, recherches, formes de vie, flotte, défense, lunes) pour suivre son évolution sur le site'),
        istate,
        why, last,
        h('div', { class: 'small muted' }, 'Coupé par défaut : sans jeton et sans les deux cases, rien n\'est envoyé. Rien n\'est lu en arrière-plan.'),
        h('a', { class: 'btnlike', href: server + '/compte/suivi', target: '_blank', rel: 'noopener' }, 'Voir le suivi de mon compte'));
      lock();
    })();
    return box;
  }
  /** Liens perso du menu de gauche : libellé + adresse http(s), 12 au plus. */
  function linksBox() {
    const box = h('div', { style: 'display:grid;gap:6px;margin-top:6px' });
    const list = h('div', { style: 'display:grid;gap:4px' });
    const draw = (arr) => {
      list.replaceChildren(...arr.map((l, i) => h('div', { class: 'row', style: 'gap:6px' },
        h('span', { style: 'flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap', title: l.url }, l.label || l.url),
        h('button', { title: 'Retirer ce lien', onclick: () => { const a = arr.slice(); a.splice(i, 1); api.storage.local.set({ menuLinks: a }); draw(a); } }, '✕'))));
    };
    const lab = h('input', { type: 'text', placeholder: 'Libellé', maxlength: '24', style: 'width:110px' });
    const url = h('input', { type: 'url', placeholder: 'https://…', style: 'flex:1;min-width:120px' });
    const msg = h('span', { class: 'small', style: 'color:#ff8a7a' });
    const add = h('button', { onclick: async () => {
      const u = url.value.trim();
      if (!/^https?:\/\/[^\s]+$/i.test(u)) { msg.textContent = 'Adresse en http:// ou https:// seulement.'; return; }
      const { menuLinks = [] } = await api.storage.local.get('menuLinks');
      if (menuLinks.length >= 12) { msg.textContent = '12 liens au plus.'; return; }
      const a = menuLinks.concat([{ label: lab.value.trim() || u.replace(/^https?:\/\/(www\.)?/i, '').split('/')[0], url: u }]);
      await api.storage.local.set({ menuLinks: a }); lab.value = ''; url.value = ''; msg.textContent = ''; draw(a);
    } }, 'Ajouter');
    api.storage.local.get('menuLinks').then((s) => draw((s && s.menuLinks) || []));
    box.append(h('strong', { style: 'font-size:11px' }, 'Liens perso du menu'), list, h('div', { class: 'row', style: 'gap:6px;flex-wrap:wrap' }, lab, url, add), msg,
      h('span', { class: 'hint' }, 'Ouverts dans un nouvel onglet. Exemple : le simulateur, le forum de ton alliance, ton tableur.'));
    return box;
  }
  function moonsBox() {
    const sel = h('select', {}, [['jeu', 'comme le jeu'], ['left', 'à gauche de la planète'], ['under', 'sous la planète'], ['big', 'plus grandes'], ['hidden', 'masquées']].map(([v, l]) => h('option', { value: v }, l)));
    sel.value = state.ui['pl.moons'] || 'jeu';
    sel.addEventListener('change', () => setUI('pl.moons', sel.value));
    return h('label', { class: 'row small' }, 'Lunes', sel);
  }
  function debrisBox() {
    const RS = (window.RadarRaid && window.RadarRaid.settings) || {};
    const i = h('input', { type: 'number', min: '0', step: '10', value: Math.round((RS.debrisMin == null ? 100000 : RS.debrisMin) / 1000), style: 'width:70px' });
    i.addEventListener('change', () => api.storage.local.set({ raidSettings: Object.assign({}, RS, { debrisMin: Math.max(0, +i.value || 0) * 1000 }) }));
    return h('label', { class: 'row small' }, 'Détailler les débris à partir de', i, 'k');
  }
  function mapBox() {
    const cmp = h('input', { type: 'checkbox', class: 'sw' }); cmp.checked = !!state.mapCompare;
    cmp.addEventListener('change', () => api.storage.local.set({ mapCompare: cmp.checked }));
    return [h('label', { class: 'row' }, cmp, 'Comparer avec la carte publique'), h('span', { class: 'hint' }, 'Une demande au site par galaxie et par 6 h ; rien d\'autre n\'est envoyé.')];
  }
  // Sauvegarde : tout ce que l'extension garde dans le navigateur, dans un fichier ; restauration ; remise à zéro des réglages
  const SETTING_KEYS = ['inPageUI', 'raidSettings', /*@strict-remove*/'alertSettings', 'fleetReminders', /*@strict-end*/'panelTheme', 'mapCompare', 'spyFilters'];
  function dataBox() {
    const out = h('span', { class: 'hint' });
    const file = h('input', { type: 'file', accept: 'application/json,.json', style: 'display:none' });
    file.addEventListener('change', async () => {
      const f = file.files && file.files[0]; if (!f) return;
      try {
        const d = JSON.parse(await f.text());
        if (!d || d.app !== 'radar-galactique' || typeof d.data !== 'object') throw new Error('fichier inconnu');
        if (!confirm('Remplacer les réglages et données Radar de ce navigateur par ceux du fichier (' + Object.keys(d.data).length + ' éléments, sauvegardé le ' + new Date(d.at).toLocaleString('fr-FR') + ') ?')) return;
        await api.storage.local.set(d.data);
        out.textContent = '✓ Sauvegarde restaurée.';
      } catch (e) { out.textContent = 'Fichier illisible : ' + e.message; }
      file.value = '';
    });
    return h('div', { style: 'display:grid;gap:6px' },
      h('span', { class: 'hint' }, 'Tout reste dans ce navigateur. Pour passer à un autre navigateur ou un autre ordinateur, enregistre une sauvegarde et restaure-la là-bas.'),
      h('div', { class: 'filters' },
        h('button', { onclick: async () => {
          const all = await api.storage.local.get(null);
          delete all.token;
          const blob = new Blob([JSON.stringify({ app: 'radar-galactique', v: 1, at: Date.now(), data: all })], { type: 'application/json' });
          const a = h('a', { href: URL.createObjectURL(blob), download: 'radar-galactique-sauvegarde-' + new Date().toISOString().slice(0, 10) + '.json' });
          document.body.appendChild(a); a.click(); a.remove();
          out.textContent = '✓ Sauvegarde enregistrée (rapports, empire, compte, réglages).';
        } }, 'Enregistrer une sauvegarde'),
        h('button', { onclick: () => file.click() }, 'Restaurer'),
        h('button', { class: 'ghost', onclick: async () => {
          if (!confirm('Remettre tous les réglages Radar par défaut ? Les rapports, l\'empire et ton compte sont gardés.')) return;
          await api.storage.local.remove(SETTING_KEYS); out.textContent = '✓ Réglages remis par défaut.';
        } }, 'Réglages par défaut')),
      file, out);
  }
  function uiTab() { return settingsView(); }
  function designTab() {
    const themes = [['radar', 'Radar (nouveau)'], ['jeu', 'Jeu (fondu dans OGame)'], ['nuit', 'Nuit'], ['classique', 'Classique'], ['neon', 'Néon'], ['empire', 'Empire'], ['clair', 'Clair']];
    return h('div', { style: 'display:grid;gap:6px' }, h('span', { class: 'hint' }, 'Couleurs'),
      h('div', { style: 'display:flex;flex-wrap:wrap;gap:4px' }, themes.map(([k, l]) => h('button', { class: 'chip', 'aria-pressed': String(state.theme === k), onclick: () => api.storage.local.set({ panelTheme: k }) }, l))),
      h('span', { class: 'hint' }, 'Les encadrés Radar dans le jeu restent fermés sur une ligne ; ils se souviennent de ton choix d\'ouverture.'));
  }


  // ------------------------------------------------------------ Planètes manquantes (astrophysique)
  const maxPlanets = (astro) => astro == null ? null : Math.ceil(astro / 2) + 1;
  function planetsBox(r) {
    const astro = r.tech && r.tech.astrophysics != null ? r.tech.astrophysics : null;
    const info = planetInfo[r.coords];
    const box = h('div', { class: 'small', style: 'border-top:1px solid var(--line);padding-top:6px;display:grid;gap:4px' });
    const max = maxPlanets(astro);
    box.appendChild(h('div', {}, h('strong', {}, 'Planètes : '),
      astro == null ? 'astrophysique inconnue (ouvre le rapport détaillé : elle est dans la recherche)' : 'astrophysique ' + astro + ' → jusqu\'à ' + max + ' planètes (plus avec la classe Explorateur)'));
    if (!info) {
      box.appendChild(h('div', {}, h('button', { onclick: (e) => { e.stopPropagation(); checkPlanets(r); } }, 'Vérifier les planètes du joueur'),
        h('span', { class: 'muted' }, ' compare avec la carte publique du jeu')));
      return box;
    }
    if (info.loading) { box.appendChild(h('div', { class: 'muted' }, 'Recherche…')); return box; }
    if (info.error) { box.appendChild(h('div', { class: 'muted' }, info.error)); return box; }
    const seenElsewhere = info.seen.filter((c) => !info.planets.some((p) => p.coords === c));
    const known = info.planets.length + seenElsewhere.length;
    const missing = max != null ? Math.max(0, max - known) : null;
    box.appendChild(h('div', {}, info.planets.length + ' sur la carte publique' + (info.map_at ? ' du ' + new Date(info.map_at).toLocaleDateString('fr-FR') : '')
      + (seenElsewhere.length ? ' + ' + seenElsewhere.length + ' vue' + (seenElsewhere.length > 1 ? 's' : '') + ' en galaxie par toi' : '')
      + (missing != null ? ' → ' : ''), missing != null ? h('strong', { style: 'color:' + (missing ? 'var(--bad)' : 'var(--good)') }, missing ? missing + ' manquante' + (missing > 1 ? 's' : '') : 'aucune manquante') : ''));
    box.appendChild(h('div', { class: 'muted' }, info.planets.map((p) => p.coords + (p.moon ? ' L' : '')).concat(seenElsewhere.map((c) => c + ' (vue)')).join(' · ')));
    if (missing) box.appendChild(h('div', {}, h('button', { class: 'primary', onclick: (e) => { e.stopPropagation(); startHunt(r, info, max); } }, 'Recherche rapide en galaxie'),
      h('span', { class: 'muted' }, ' ouvre un par un les systèmes autour de ses planètes')));
    return box;
  }
  async function checkPlanets(r) {
    planetInfo[r.coords] = { loading: true }; renderAll();
    const res = await ask({ type: 'api', path: '/api/v1/planetes-joueur?host=' + encodeURIComponent(host) + '&c=' + encodeURIComponent(r.coords) });
    if (!res.ok || !res.data || !res.data.player) { planetInfo[r.coords] = { error: res.ok ? 'Joueur introuvable sur la carte publique (planète trop récente ?).' : 'Univers non suivi par Radar Galactique, ou site injoignable.' }; renderAll(); return; }
    const d = res.data;
    // Planètes de ce joueur vues dans tes passages en galaxie
    const { galaxySeen = {} } = await api.storage.local.get('galaxySeen');
    const seen = [];
    const name = (r.player || d.player.name).toLowerCase();
    for (const k in galaxySeen[host] || {}) { const sys = galaxySeen[host][k]; for (const pos in sys.p) if (sys.p[pos].toLowerCase() === name) seen.push(k + ':' + pos); }
    planetInfo[r.coords] = Object.assign({}, d, { seen, name: d.player.name });
    renderAll();
  }
  async function startHunt(r, info, max) {
    const { galaxySeen = {} } = await api.storage.local.get('galaxySeen');
    const seenHere = galaxySeen[host] || {};
    const mapAt = info.map_at ? new Date(info.map_at).getTime() : 0;
    const u = info.universe || {};
    const systems = u.systems || 499, donut = u.donut_system !== false;
    const known = info.planets.map((p) => p.coords).concat(info.seen);
    // Systèmes à voir : autour de chaque planète connue (les colonies sont souvent proches), les plus proches d'abord.
    const cand = new Map();
    for (const c of known) {
      const [g, s0] = c.split(':').map(Number);
      for (let d = 0; d <= 6; d++) for (const sgn of d ? [-1, 1] : [1]) {
        let s1 = s0 + sgn * d;
        if (s1 < 1 || s1 > systems) { if (!donut) continue; s1 = ((s1 - 1 + systems) % systems) + 1; }
        const k = g + ':' + s1;
        const v = seenHere[k];
        if (v && v.t > mapAt) continue;          // déjà vu depuis la carte publique
        if (!cand.has(k) || cand.get(k) > d) cand.set(k, d);
      }
    }
    const list = [...cand.entries()].sort((a, b) => a[1] - b[1]).map(([k]) => k).slice(0, 60);
    if (!list.length) { planetInfo[r.coords] = Object.assign({}, info, { error: 'Tous les systèmes voisins ont déjà été vus depuis la carte publique.' }); renderAll(); return; }
    await api.storage.local.set({ hunt: { host, player: info.name, known, found: [], list, idx: 0, max, at: Date.now() } });
    const [g, s1] = list[0].split(':');
    location.href = location.origin + '/game/index.php?page=ingame&component=galaxy&galaxy=' + g + '&system=' + s1;
  }

  // ------------------------------------------------------------ Import des rapports déjà présents
  function importBox() {
    const ta = h('textarea', { rows: '4', placeholder: 'Dans la messagerie, onglet Espionnage : sélectionne tout (Ctrl+A), copie (Ctrl+C) et colle ici. Recommence page par page.', style: 'width:100%;min-height:80px' });
    const out = h('span', { class: 'small muted' });
    return h('details', {}, h('summary', { class: 'small', style: 'cursor:pointer' }, 'Importer des rapports déjà reçus'),
      h('div', { style: 'display:grid;gap:6px;margin-top:6px' }, ta,
        h('div', {}, h('button', { onclick: () => {
          const list = window.RadarParse ? window.RadarParse.spyReportsFromBulkText(ta.value) : [];
          if (!list.length) { out.textContent = 'Aucun rapport d\'espionnage reconnu dans ce texte.'; return; }
          send('reports', list);
          out.textContent = list.length + ' rapport' + (list.length > 1 ? 's' : '') + ' ajouté' + (list.length > 1 ? 's' : '') + '.';
          ta.value = '';
        } }, 'Importer'), ' ', out),
        h('p', { class: 'small muted' }, 'Les rapports que tu ouvres ou fais défiler dans la messagerie s\'ajoutent tout seuls ; cet import sert pour les anciens, d\'un coup.')));
  }


  // ------------------------------------------------------------ Répertoire des anomalies Orion
  // Relevé local de ce que la galaxie a montré : aucune page chargée par l'extension, rien envoyé.
  const anomF = { type: 'all', min: 0, g: 'all', sort: 'dist', src: 'all' };
  function anomList() {
    const all = (state.anoms || {})[host] || {}, now = Date.now();
    const mine = Object.entries(all).filter(([, a]) => !a.exp || a.exp > now).map(([c, a]) => Object.assign({ c }, a));
    if (viewOn('anom.share') !== true || !state.anomShared || !state.anomShared.list) return mine;
    const seen = new Set(mine.map((x) => x.c));
    // Anomalies de l'alliance : ajoutées si tu ne les as pas vues toi-même (ta vue, plus fraîche, l'emporte)
    const shared = Object.entries(state.anomShared.list).filter(([c, a]) => !seen.has(c) && (!a.exp || a.exp > now)).map(([c, a]) => Object.assign({ c, shared: true }, a));
    return mine.concat(shared);
  }
  /** Liste « Ne pas sonder » : la tienne et, si partagée, celle de l'espace d'alliance. */
  function noSpyList() {
    const mine = (state.noSpy || {})[host] || {};
    const shared = viewOn('nospy.share') === true && state.noSpyShared ? state.noSpyShared.players || {} : {};
    return Object.assign({}, shared, mine);
  }
  function noSpyOf(id, name) {
    const l = noSpyList();
    return (id && l[String(id)]) || (name && Object.values(l).find((x) => (x.name || '').toLowerCase() === String(name).toLowerCase())) || null;
  }
  async function noSpySet(id, name, on, reason) {
    const all = Object.assign({}, state.noSpy); const mine = Object.assign({}, all[host]);
    const key = String(id || 'n:' + String(name).toLowerCase());
    if (on) mine[key] = { name, reason: reason || '', t: Date.now() }; else delete mine[key];
    all[host] = mine; await api.storage.local.set({ noSpy: all });
    if (viewOn('nospy.share') === true && id) ask({ type: 'spaceNoSpy', payload: on ? { add: [{ id: String(id), name, reason: reason || '' }] } : { remove: [String(id)] } });
  }
  function anomTab() {
    const here = (meta('ogame-planet-coordinates') || '1:1:1').split(':').map(Number);
    const NS = +(meta('ogame-universe-systems') || 499) || 499;
    const dist = (c) => { const [G, S] = c.split(':').map(Number); if (G !== here[0]) return 100000 + Math.abs(G - here[0]) * 1000 + Math.abs(S - here[1]); const d = Math.abs(S - here[1]); return Math.min(d, NS - d); };
    const list = anomList();
    const gals = [...new Set(list.map((x) => +x.c.split(':')[0]))].sort((a, b) => a - b);
    const rowsOf = () => list.filter((x) => (anomF.src === 'all' || (anomF.src === 'ally') === !!x.shared) && (anomF.type === 'all' || (anomF.type === 'pvp') === !!x.pvp) && x.lvl >= anomF.min && (anomF.g === 'all' || +x.c.split(':')[0] === +anomF.g))
      .sort((a, b) => anomF.sort === 'lvl' ? b.lvl - a.lvl || dist(a.c) - dist(b.c) : anomF.sort === 'exp' ? (a.exp || 9e15) - (b.exp || 9e15) : dist(a.c) - dist(b.c));
    const left = (t) => { if (!t) return '—'; const m = Math.max(0, Math.round((t - Date.now()) / 60000)); return m < 60 ? m + ' min' : m < 1440 ? Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0') : Math.floor(m / 1440) + ' j ' + Math.floor(m % 1440 / 60) + ' h'; };
    const gxUrl = (c) => { const [G, S] = c.split(':'); return location.origin + '/game/index.php?page=ingame&component=galaxy&galaxy=' + G + '&system=' + S; };
    const body = h('tbody');
    const fill = () => {
      body.replaceChildren(...rowsOf().slice(0, 150).map((x) => {
        const d = dist(x.c);
        return h('tr', {},
          h('td', {}, h('a', { class: 'coords', href: gxUrl(x.c), title: x.name || '' }, '[' + x.c + ']')),
          h('td', {}, h('span', { class: 'apill ' + (x.pvp ? 'bad' : 'ok') }, x.pvp ? 'PvP' : 'PvE')),
          h('td', { class: 'num' }, h('b', {}, String(x.lvl || '—'))),
          h('td', {}, x.stars ? '★'.repeat(x.stars) : ''),
          h('td', { class: 'num' }, left(x.exp)),
          h('td', { class: 'num muted' }, d >= 100000 ? 'G' + x.c.split(':')[0] : d ? d + ' syst.' : 'ici'),
          h('td', { class: 'num muted', title: x.shared ? 'Vue par ' + (x.by || 'un membre de l\'alliance') : 'Vue par toi dans la galaxie' }, x.shared ? h('span', { class: 'apill ok', style: 'background:rgba(108,180,255,.15);color:#8fc6ff' }, x.by || 'alliance') : null, ' ', ago(x.t)));
      }));
      if (!body.children.length) body.append(h('tr', {}, h('td', { colspan: '7', class: 'muted' }, list.length ? 'Aucune anomalie pour ces filtres.' : 'Aucune anomalie vue pour l\'instant : parcours la galaxie, ou lance un balayage ci-dessous.')));
    };
    const sel = (k, opts) => { const e = h('select', {}, opts.map(([v, l]) => h('option', { value: v }, l))); e.value = String(anomF[k]); e.addEventListener('change', () => { anomF[k] = k === 'min' ? +e.value : e.value; fill(); }); return e; };
    const minIn = h('input', { type: 'number', min: '0', step: '1', value: String(anomF.min), style: 'width:70px' });
    minIn.addEventListener('input', () => { anomF.min = +minIn.value || 0; fill(); });
    fill();
    return h('div', { style: 'display:grid;gap:10px' },
      h('div', { class: 'filters' }, sel('type', [['all', 'Toutes'], ['pve', 'PvE'], ['pvp', 'PvP']]), 'niveau ≥', minIn,
        sel('g', [['all', 'Toutes galaxies']].concat(gals.map((x) => [String(x), 'Galaxie ' + x]))),
        sel('sort', [['dist', 'Plus proches'], ['lvl', 'Niveau'], ['exp', 'Disparition']]),
        viewOn('anom.share') === true ? sel('src', [['all', 'Moi et l\'alliance'], ['mine', 'Vues par moi'], ['ally', 'Vues par l\'alliance']]) : ''),
      viewOn('anom.share') === true ? h('p', { class: 'small muted' }, 'Partage actif avec ton espace d\'alliance' + (state.anomShared ? ' · liste commune mise à jour il y a ' + ago(state.anomShared.at) : '') + '.') : h('p', { class: 'small muted' }, 'Astuce : active « Partager les anomalies » dans les réglages (Galaxie) pour voir aussi celles repérées par ton alliance.'),
      h('table', {}, h('thead', {}, h('tr', {}, ['Position', 'Type', 'Niveau', 'Difficulté', 'Disparaît dans', 'Distance', 'Vue'].map((x) => h('th', {}, x)))), body),
        list.length ? h('div', { style: 'display:flex;justify-content:flex-end' }, h('button', { onclick: () => { const all = Object.assign({}, state.anoms); delete all[host]; delete all[host + '|seen']; api.storage.local.set({ anomalyDir: all }); } }, 'Vider le répertoire')) : null);
  }

  /** Balayage guidé commun : relève à la fois les anomalies et les changements, une page par appui sur N. */
  function sweepTab() {
    const here = (meta('ogame-planet-coordinates') || '1:1:1').split(':').map(Number);
    const NS = 499;
    const gxUrl = (c) => { const [G, S] = c.split(':'); return location.origin + '/game/index.php?page=ingame&component=galaxy&galaxy=' + G + '&system=' + S; };
    // Couverture : systèmes de la galaxie choisie vus depuis moins de 24 h
    const seen = (state.anoms || {})[host + '|seen'] || {};
    const g = h('input', { type: 'number', min: '1', max: '50', value: String(here[0]), style: 'width:60px' });
    const a = h('input', { type: 'number', min: '1', max: String(NS), value: '1', style: 'width:70px' });
    const b = h('input', { type: 'number', min: '1', max: String(NS), value: String(NS), style: 'width:70px' });
    const cov = h('span', { class: 'small muted' });
    const covUpd = () => { const G = +g.value || 1, A = Math.max(1, +a.value || 1), B = Math.max(A, +b.value || A); let n = 0; for (let x = A; x <= B; x++) if (Date.now() - (seen[G + ':' + x] || 0) < 86400e3) n++; cov.textContent = n + ' / ' + (B - A + 1) + ' systèmes vus depuis 24 h'; };
    [g, a, b].forEach((e) => e.addEventListener('input', covUpd)); covUpd();
    return h('div', { style: 'display:grid;gap:8px' },
        h('div', { class: 'filters' }, 'Galaxie', g, 'systèmes', a, 'à', b,
          h('button', { class: 'primary', onclick: async () => {
            const G = +g.value || 1, A = Math.max(1, +a.value || 1), B = Math.max(A, +b.value || A);
            const fresh = (x) => Date.now() - (seen[G + ':' + x] || 0) < 3600e3;
            const lst = []; for (let x = A; x <= B; x++) if (!fresh(x)) lst.push(G + ':' + x);
            if (!lst.length) { cov.textContent = 'Tous ces systèmes ont été vus dans l\'heure.'; return; }
            await api.storage.local.set({ hunt: { host, mode: 'scan', player: '', known: [], found: [], list: lst, idx: 0, max: 0, at: Date.now() } });
            location.href = gxUrl(lst[0]);
          } }, 'Commencer'), cov),
        h('p', { class: 'small muted' }, 'Les systèmes vus dans l\'heure sont sautés. Appuie sur N (ou « Système suivant ») pour chaque système : c\'est toi qui charges les pages, comme si tu parcourais la galaxie à la main ; l\'extension ne lance aucun scan et n\'envoie rien. Les anomalies disparues ou expirées sont retirées à chaque passage.'));
  }
  /** Onglet « Ne pas sonder » : joueurs de la liste (les tiens et ceux de l'alliance si partagée). */
  function noSpyTab() {
    const mine = (state.noSpy || {})[host] || {};
    const all = noSpyList();
    const ids = Object.keys(all).sort((a, b) => (all[a].name || '').localeCompare(all[b].name || ''));
    return h('div', { style: 'display:grid;gap:10px' },
      h('p', { class: 'small muted' }, 'Les joueurs de cette liste sont signalés dans la galaxie ; un clic sur la sonde du jeu demande confirmation. Ajoute un joueur depuis sa fiche Radar (clic sur son nom dans la galaxie).'),
      ids.length ? h('table', {}, h('thead', {}, h('tr', {}, ['Joueur', 'Raison', 'Ajouté', ''].map((x) => h('th', {}, x)))),
        h('tbody', {}, ids.map((id) => {
          const x = all[id], own = !!mine[id];
          return h('tr', {}, h('td', {}, h('b', {}, x.name || id)), h('td', { class: 'small' }, x.reason || '—'),
            h('td', { class: 'small muted' }, (own ? 'par toi' : 'par ' + (x.by || 'l\'alliance')) + ' · ' + ago(x.t || Date.now())),
            h('td', {}, h('button', { title: 'Retirer de la liste', onclick: () => noSpySet(/^\d+$/.test(id) ? id : 0, x.name, false) }, 'Retirer')));
        }))) : h('p', { class: 'muted' }, 'Liste vide.'),
      h('p', { class: 'small muted' }, viewOn('nospy.share') === true ? 'Liste partagée avec ton espace d\'alliance.' : 'Liste gardée dans ton navigateur. Pour la partager avec ton alliance : réglages › Galaxie › « Partager la liste Ne pas sonder ».'));
  }
  /** Phalanges ennemies : lunes espionnées dont le rapport montre une phalange de capteur (gardées même après le rapport). */
  function enemyPhx() {
    const out = Object.assign({}, (state.enemyPhx || {})[host]);
    for (const r of state.spyTable[host] || []) if (r.moon && r.phalanx > 0 && (!out[r.coords] || out[r.coords].at < r.at)) out[r.coords] = { lvl: r.phalanx, player: r.player || '', at: r.at };
    return out;
  }
  function savePhx() {
    const cur = enemyPhx(), all = Object.assign({}, state.enemyPhx);
    if (JSON.stringify(cur) === JSON.stringify(all[host] || {})) return;
    all[host] = cur; state.enemyPhx = all; api.storage.local.set({ enemyPhalanx: all });
  }
  const sysDist = (a, b, NS = 499) => { const x = Math.abs(a - b); return Math.min(x, NS - x); };
  /** Phalanges ennemies qui couvrent le système g:s (portée niveau² − 1). */
  function phxCovering(G, S) {
    const me = (meta('ogame-player-name') || '').toLowerCase();
    return Object.entries(enemyPhx()).map(([c, x]) => { const [g, sy] = c.split(':').map(Number); return Object.assign({ c, d: g === G ? sysDist(sy, S) : Infinity, range: x.lvl * x.lvl - 1 }, x); })
      .filter((x) => x.d <= x.range && (x.player || '').toLowerCase() !== me).sort((a, b) => b.lvl - a.lvl);
  }
  /** Tes phalanges : lunes avec phalange de capteur (page Installations de la lune, ou page Empire). Portée : niveau² − 1 systèmes. */
  function phalanxes() {
    const out = Object.assign({}, (state.phalanx || {})[host]);
    const lv = ((state.empire || {})[host] || {}).levels || {};
    for (const k in lv) if (/L$/.test(k) && lv[k][42] != null && out[k.slice(0, -1)] == null) out[k.slice(0, -1)] = +lv[k][42];
    return Object.entries(out).filter(([, l]) => l > 0).map(([c, l]) => ({ c, l, range: l * l - 1 }));
  }
  function phalanxLine() {
    const G = +((document.querySelector('#galaxy_input') || {}).value || 0), S = +((document.querySelector('#system_input') || {}).value || 0);
    const NS = 499, list = phalanxes();
    if (!G || !S) return null;
    if (!list.length) {
      const f0 = phxCovering(G, S);
      const none = h('div', { class: 'phx small muted' }, 'Ta phalange : aucune connue. Ouvre la page Installations de tes lunes (ou la page Empire) pour que Radar connaisse leur niveau.');
      return f0.length ? [none, h('div', { class: 'phx small foe' }, '⚠ Sous phalange ennemie : ', f0.slice(0, 3).map((f, i) => [i ? ' · ' : '', h('b', {}, f.player || '?'), ' [' + f.c + '] L niv. ' + f.lvl + ' (portée ' + f.range + ')']))] : none;
    }
    const d = (c) => { const [g, s] = c.split(':').map(Number); if (g !== G) return Infinity; const x = Math.abs(s - S); return Math.min(x, NS - x); };
    const best = list.map((p) => Object.assign(p, { d: d(p.c) })).sort((a, b) => (a.d <= a.range ? 0 : 1) - (b.d <= b.range ? 0 : 1) || a.d - b.d)[0];
    const ok = best.d <= best.range;
    const foes = phxCovering(G, S);
    const foeLine = foes.length ? h('div', { class: 'phx small foe' }, '⚠ Sous phalange ennemie : ', foes.slice(0, 3).map((f, i) => [i ? ' · ' : '', h('b', {}, f.player || '?'), ' [' + f.c + '] L niv. ' + f.lvl + ' (portée ' + f.range + ')'])) : null;
    if (foeLine) return [mineLine(), foeLine];
    return mineLine();
    function mineLine() { return h('div', { class: 'phx small ' + (ok ? 'ok' : '') },
      ok ? ['📡 Ce système est sous ta phalange ', h('b', {}, '[' + best.c + ']'), ' (niv. ' + best.l + ', portée ' + best.range + ' syst., à ' + best.d + ' syst.)']
        : best.d === Infinity ? ['📡 Aucune de tes phalanges n\'est dans cette galaxie (' + list.length + ' connue' + (list.length > 1 ? 's' : '') + ').']
          : ['📡 Hors de portée : ta phalange la plus proche ', h('b', {}, '[' + best.c + ']'), ' (niv. ' + best.l + ', portée ' + best.range + ') est à ' + best.d + ' systèmes.']); }
  }
  /** Encadré unique sous la galaxie : Anomalies · Changements · Balayage. */
  let gxTab = 'anom';
  function galaxyTab() {
    if (viewOn('anom.share') === true && (!state.anomShared || Date.now() - state.anomShared.at > 5 * 60e3)) ask({ type: 'spaceAnoms' });
    if (viewOn('nospy.share') === true && (!state.noSpyShared || Date.now() - state.noSpyShared.at > 10 * 60e3)) ask({ type: 'spaceNoSpy' });
    const nA = anomList().length, nD = ((state.mapDiffs || {})[host] || []).length;
    const pane = h('div');
    const nN = Object.keys(noSpyList()).length;
    const tabs = [['anom', 'Anomalies', nA], ['diff', 'Changements', nD], ['sweep', 'Balayage guidé', null], ['nospy', 'Ne pas sonder', nN || null]];
    const bar = h('div', { class: 'gxtabs', role: 'tablist' });
    const show = (k) => { gxTab = k; bar.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x.dataset.k === k)); pane.replaceChildren(k === 'anom' ? anomTab() : k === 'diff' ? diffTab() : k === 'nospy' ? noSpyTab() : sweepTab()); };
    tabs.forEach(([k, l, n]) => bar.append(h('button', { type: 'button', role: 'tab', 'data-k': k, onclick: () => show(k) }, l, n != null ? h('span', { class: 'n' }, String(n)) : '')));
    show(gxTab);
    return [].concat(phalanxLine() || [], bar, pane);
  }
  // ------------------------------------------------------------ Changements depuis la carte publique
  function diffTab() {
    const on = h('input', { type: 'checkbox' }); on.checked = !!state.mapCompare;
    on.addEventListener('change', () => api.storage.local.set({ mapCompare: on.checked }));
    const list = (state.mapDiffs || {})[host] || [];
    const K = { gone: ['partie', 'down'], new: ['nouvelle', 'up'], changed: ['autre joueur', ''] };
    return h('div', { style: 'display:grid;gap:10px' },
      h('label', { class: 'row' }, on, 'Comparer la galaxie avec la carte publique'),
      h('p', { class: 'small muted' }, 'Chaque système affiché est comparé à la dernière carte publique (une demande au site par galaxie et par 6 h) : planète partie, nouvelle, ou passée à un autre joueur.'),
      h('div', { style: 'border-top:1px solid var(--line);padding-top:10px' },
        h('div', { style: 'display:flex;justify-content:space-between;align-items:center' }, h('strong', {}, list.length + ' changement' + (list.length > 1 ? 's' : '') + ' repéré' + (list.length > 1 ? 's' : '')),
          list.length ? h('button', { onclick: () => { const all = Object.assign({}, state.mapDiffs); delete all[host]; api.storage.local.set({ mapDiffs: all }); } }, 'Vider') : null),
        list.length ? h('table', {}, h('tbody', {}, list.slice(0, 200).map((x) => {
          const [G, S] = x.coords.split(':');
          return h('tr', {},
            h('td', {}, h('a', { class: 'coords', href: location.origin + '/game/index.php?page=ingame&component=galaxy&galaxy=' + G + '&system=' + S }, x.coords)),
            h('td', {}, h('span', { class: K[x.kind][1] }, K[x.kind][0])),
            h('td', { class: 'small' }, x.kind === 'gone' ? x.before + ' n\'y est plus' : x.kind === 'new' ? x.after + ' (absent de la carte)' : x.before + ' → ' + x.after),
            h('td', { class: 'num small muted' }, ago(x.t)));
        }))) : h('p', { class: 'small muted' }, 'Rien pour l\'instant : active la comparaison et parcours la galaxie.')));
  }

  // ------------------------------------------------------------ Empire
  // Capacité d'un entrepôt de niveau n (règle du jeu) : 5 000 × ⌊2,5 × e^(20n/33)⌋
  const storeCap = (n) => 5000 * Math.floor(2.5 * Math.exp(20 * (+n || 0) / 33));
  const dur = (h0) => h0 == null ? '—' : h0 <= 0 ? 'plein' : h0 < 1 ? Math.round(h0 * 60) + ' min' : h0 < 48 ? Math.floor(h0) + ' h ' + String(Math.round((h0 % 1) * 60)).padStart(2, '0') : Math.round(h0 / 24) + ' j';
  /** Heures avant qu'un entrepôt soit plein (le plus proche des trois), ou null si inconnu. */
  function fullIn(coords, d) {
    const e = state.empire[host], lv = e && e.levels && e.levels[coords];
    if (!lv || !d || !d.prod) return null;
    let best = null;
    [['metal', 22, 'métal'], ['crystal', 23, 'cristal'], ['deuterium', 24, 'deutérium']].forEach(([k, id, l]) => {
      const p = d.prod[k]; if (!(p > 0)) return;
      const elapsed = (Date.now() - (d.at || Date.now())) / 3600e3;
      const h0 = (storeCap(lv[id]) - (d[k] + p * elapsed)) / p;
      if (!best || h0 < best.h) best = { h: h0, res: l, cap: storeCap(lv[id]) };
    });
    return best;
  }
  // Rentabilité : coût du niveau suivant / gain de production (la production mesurée suit L × 1,1^L) ; valeurs au taux 3 : 2 : 1
  const MSU = { metal: 1, crystal: 1.5, deuterium: 3 };
  function minesRoi() {
    const e = state.empire[host];
    if (!e || !e.levels) return [];
    const out = [];
    for (const p of e.planets) {
      const lv = e.levels[p.coords], d = e.seen[p.coords];
      if (!lv || !d || !d.prod) continue;
      [[1, 'metal', 'Mine de métal'], [2, 'crystal', 'Mine de cristal'], [3, 'deuterium', 'Synthétiseur']].forEach(([id, k, name]) => {
        const L = +lv[id] || 0, prod = d.prod[k] || 0;
        if (!L || !(prod > 0)) return;
        const gL = (x) => x * Math.pow(1.1, x);
        const gain = prod * (gL(L + 1) / gL(L) - 1);                    // par heure, dans la ressource
        const c = UPG[id], f = Math.pow(c[3], L);
        const cost = c[0] * f * MSU.metal + c[1] * f * MSU.crystal + c[2] * f * MSU.deuterium;
        const g = gain * MSU[k];
        out.push({ coords: p.coords, name: p.name, mine: name, from: L, cost, costRaw: [c[0] * f, c[1] * f, c[2] * f], gainDay: gain * 24, days: cost / (g * 24) });
      });
    }
    return out.sort((a, b) => a.days - b.days);
  }
  // Plan de développement : mines, technologie plasma et nouvelle colonie classées par temps d'amortissement.
  // Principes communs aux guides (Gameforge, forums) : mines + énergie d'abord, puis plasma (bonus sur toutes les planètes),
  // puis astrophysique (une colonie de plus = une production de plus). Le tri par amortissement les départage chiffres à l'appui.
  function techLevel(id) {
    const acc = ((state.account || {})[host] || {}).tech || {};
    if (acc[id] != null) return +acc[id];
    const e = state.empire[host]; if (!e || !e.levels) return null;
    for (const k in e.levels) if (e.levels[k][id] != null) return +e.levels[k][id];
    return null;
  }
  function devPlan() {
    const e = state.empire[host];
    const items = minesRoi().map((x) => Object.assign({ kind: 'Mine', what: x.mine }, x));
    if (!e || !e.planets) return { items, tips: [] };
    const tips = [];
    const val = (c) => c[0] * MSU.metal + c[1] * MSU.crystal + c[2] * MSU.deuterium;
    const planets = e.planets.filter((p) => e.seen[p.coords] && e.seen[p.coords].prod);
    const prod = { metal: 0, crystal: 0, deuterium: 0 };
    planets.forEach((p) => { const d = e.seen[p.coords].prod; for (const k in prod) prod[k] += d[k] || 0; });
    // Technologie plasma : +1 % métal, +0,66 % cristal, +0,33 % deutérium par niveau, sur toutes les planètes
    const pl = techLevel(122);
    if (pl != null && planets.length) {
      const rate = { metal: 0.01, crystal: 0.0066, deuterium: 0.0033 };
      let g = 0, gRaw = 0;
      for (const k in rate) { const x = prod[k] * rate[k] / (1 + pl * rate[k]); g += x * MSU[k]; gRaw += x; }
      const c = UPG[122], f = Math.pow(c[3], pl), raw = [c[0] * f, c[1] * f, c[2] * f];
      if (g > 0) items.push({ kind: 'Recherche', what: 'Technologie plasma', coords: '', name: 'toutes les planètes', from: pl, costRaw: raw, cost: val(raw), gainDay: gRaw * 24, days: val(raw) / (g * 24) });
    }
    // Astrophysique : une place de colonie tous les 2 niveaux (planètes max = arrondi sup(niveau / 2) + 1, 15 au plus)
    const astro = techLevel(124), own = e.planets.length;
    if (astro != null) {
      const max = Math.min(15, Math.ceil(astro / 2) + 1);
      if (own < max) tips.push('Tu as ' + (max - own) + ' place' + (max - own > 1 ? 's' : '') + ' de colonie libre' + (max - own > 1 ? 's' : '') + ' (astrophysique ' + astro + ') : coloniser rapporte plus que n\'importe quel niveau de mine.');
      else if (own < 15 && planets.length >= 2) {
        const need = astro % 2 ? 2 : 1; let raw = [0, 0, 0];
        for (let i = 0; i < need; i++) { const c = UPG[124], f = Math.pow(c[3], astro + i); raw = [raw[0] + c[0] * f, raw[1] + c[1] * f, raw[2] + c[2] * f]; }
        // Colonie type : la planète médiane (production et mines déjà construites)
        const byProd = planets.map((p) => { const d = e.seen[p.coords].prod, lv = e.levels[p.coords] || {};
          return { g: d.metal * MSU.metal + d.crystal * MSU.crystal + d.deuterium * MSU.deuterium, r: d.metal + d.crystal + d.deuterium, build: [1, 2, 3, 4].reduce((t, id) => t + lvCost(id, lv[id]), 0) }; }).sort((a, b) => a.g - b.g);
        const m = byProd[Math.floor(byProd.length / 2)];
        const cost = val(raw) + m.build * 1.4;   // coût des mines ≈ moitié métal, moitié cristal : × 1,4 en équivalent métal
        if (m.g > 0) items.push({ kind: 'Colonie', what: 'Astrophysique + nouvelle colonie', coords: '', name: 'comme ta planète médiane', from: astro, to: astro + need, costRaw: [raw[0] + m.build * 0.6, raw[1] + m.build * 0.4, raw[2]], cost, gainDay: m.r * 24, days: cost / (m.g * 24) });
      }
    }
    // Équilibre des ressources : le deutérium est le goulot habituel (vols, recherches)
    const all = prod.metal + prod.crystal + prod.deuterium;
    if (all > 0 && prod.deuterium / all < 0.12) tips.push('Ton deutérium ne fait que ' + Math.round(prod.deuterium / all * 100) + ' % de ta production : il manquera pour les vols et les recherches. Remonte les synthétiseurs sur les planètes froides (positions 13 à 15).');
    if (all > 0 && prod.crystal / prod.metal < 0.4) tips.push('Ton cristal est faible par rapport au métal (' + Math.round(prod.crystal / prod.metal * 100) + ' %) : les recherches en consomment beaucoup.');
    return { items: items.sort((a, b) => a.days - b.days), tips };
  }
  /** Empire résumé pour les outils du site (amortissement, planificateur) : moyennes des planètes relevées. */
  function empireSummary() {
    const e = state.empire[host];
    if (!e || !e.planets || !e.levels) return null;
    const pl = e.planets.filter((p) => !p.moon || e.levels[p.coords]).map((p) => p.coords).filter((c) => e.levels[c]);
    if (!pl.length) return null;
    const avg = (f) => { const v = pl.map(f).filter((x) => x != null && !isNaN(x)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
    // Températures : relevé de la page Empire, sinon infobulles de la liste des planètes
    const tips = {};
    document.querySelectorAll('#planetList .planetlink').forEach((a) => { const t = a.getAttribute('data-tooltip-title') || a.getAttribute('title') || ''; const c = /\[(\d+:\d+:\d+)\]/.exec(t); const m = t.match(/(-?\d+)\s*°C/g); if (c && m) tips[c[1]] = parseInt(m[m.length - 1], 10); });
    const prod = { metal: 0, crystal: 0, deuterium: 0 };
    pl.forEach((c) => { const d = e.seen && e.seen[c] && e.seen[c].prod; if (d) for (const k in prod) prod[k] += d[k] || 0; });
    const cls = document.querySelector('meta[name="ogame-player-characterclass-id"]');
    return {
      planets: pl.length, metal: Math.round(avg((c) => e.levels[c][1])), crystal: Math.round(avg((c) => e.levels[c][2])), deut: Math.round(avg((c) => e.levels[c][3])),
      pos: Math.round(avg((c) => +c.split(':')[2])), temp: Math.round(avg((c) => (e.seen[c] && e.seen[c].tmax != null ? e.seen[c].tmax : tips[c]))),
      plasma: techLevel(122), astro: techLevel(124), cls: cls && cls.getAttribute('content') === '1' ? 'collector' : '',
      pM: Math.round(prod.metal * 24), pC: Math.round(prod.crystal * 24), pD: Math.round(prod.deuterium * 24),
    };
  }
  /** Ferrailleur du site : vaisseaux, défenses, hangars et ressources de chaque planète et lune (page Empire) */
  function scrapData() {
    const e = state.empire[host];
    if (!e || !e.levels) return null;
    const list = [];
    (e.planets || []).forEach((p) => {
      [['', false], ['L', true]].forEach(([suf, moon]) => {
        const lv = e.levels[p.coords + suf]; if (!lv) return;
        const units = {}; for (const id in lv) if (((+id >= 202 && +id <= 219) || (+id >= 401 && +id <= 408)) && +lv[id] > 0) units[id] = +lv[id];
        const sn = (e.seen || {})[p.coords + suf] || {};
        list.push({ coords: p.coords, moon, name: moon ? 'Lune' : p.name || '', units, store: { 22: +lv[22] || 0, 23: +lv[23] || 0, 24: +lv[24] || 0 }, res: { metal: sn.metal || 0, crystal: sn.crystal || 0, deuterium: sn.deuterium || 0 } });
      });
    });
    return list.length ? { planets: list } : null;
  }
  function siteTool(path, data) {
    const site = ((state.settings && state.settings.server) || 'https://radargalactique.com').replace(/\/$/, '');
    return site + path + '#empire=' + encodeURIComponent(JSON.stringify(data));
  }
  function empireTab() {
    const e = state.empire[host];
    const open = h('a', { class: 'btnlike', href: location.origin + '/game/index.php?page=standalone&component=empire', target: '_blank', title: 'La page Empire du jeu : toutes tes planètes sont relevées d\'un coup' }, 'Relever avec la page Empire');
    const sumE = empireSummary();
    const tools = sumE ? h('div', { class: 'row', style: 'gap:6px;flex-wrap:wrap' },
      h('a', { class: 'btnlike', href: siteTool('/outils/amortissement', sumE), target: '_blank', rel: 'noopener', title: 'Ouvre l\'outil Amortissement du site rempli avec ton empire (planètes, mines, plasma, astrophysique, température, classe)' }, '📈 Amortissement'),
      h('a', { class: 'btnlike', href: siteTool('/outils/planificateur', sumE), target: '_blank', rel: 'noopener', title: 'Ouvre le planificateur de coûts avec ta production par jour et ton nombre de planètes' }, '🧮 Planificateur'),
      window.RadarScrap ? h('button', { class: 'btnlike', title: 'Vendre vaisseaux et défenses au ferrailleur : les unités qui rendent le plus de la ressource voulue, et la place dans les hangars', onclick: () => window.RadarScrap.open() }, '♻ Ferrailleur') : null) : null;
    if (!e || !e.planets.length) return h('div', { style: 'display:grid;gap:6px' }, h('span', { class: 'hint' }, 'Ouvre la page Empire du jeu : toutes tes planètes sont relevées d\'un coup.'), h('div', {}, open));
    const tot = { metal: 0, crystal: 0, deuterium: 0 }, prod = { metal: 0, crystal: 0, deuterium: 0 };
    const body = h('tbody');
    const cell = (d, k) => h('td', { class: 'num' }, d && d[k] != null ? short(d[k]) : '—', d && d.prod && d.prod[k] ? h('div', { class: 'small muted' }, '+' + short(d.prod[k] * 24) + '/j') : null);
    const row = (label, coords, d, moon) => {
      if (d) for (const k in tot) { tot[k] += d[k] || 0; if (d.prod) prod[k] += d.prod[k] || 0; }
      const F = !moon && viewOn('empire.full') ? fullIn(coords, d) : null;
      return h('tr', {},
        h('td', {}, h('span', { class: 'coords' }, coords + (moon ? ' L' : '')), ' ', h('span', { class: 'muted' }, label)),
        cell(d, 'metal'), cell(d, 'crystal'), cell(d, 'deuterium'),
        viewOn('empire.full') ? h('td', { class: 'num small ' + (F && F.h < 6 ? 'down' : 'muted'), title: F ? 'Entrepôt de ' + F.res + ' (' + short(F.cap) + ') plein le plus tôt' : '' }, F ? dur(F.h) + (F.h < 48 ? ' · ' + F.res.slice(0, 3) + '.' : '') : '') : null,
        h('td', { class: 'num small muted' }, d ? ago(d.at) : 'jamais'));
    };
    for (const p of e.planets) {
      if (p.name || !p.moon) body.appendChild(row(p.name || '', p.coords, e.seen[p.coords], false));
      if (p.moon) body.appendChild(row('lune', p.coords, e.seen[p.coords + 'L'], true));
    }
    const all = tot.metal + tot.crystal + tot.deuterium, day = (prod.metal + prod.crystal + prod.deuterium) * 24;
    const plan = viewOn('empire.roi') ? devPlan() : { items: [], tips: [] }, roi = plan.items.slice(0, 8);
    return h('div', { style: 'display:grid;gap:6px' },
      h('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap' },
        h('span', {}, h('b', {}, short(all)), ' à quai', day ? [' · ', h('b', { class: 'up' }, '+' + short(day)), ' par jour'] : '', ' · métal ' + short(tot.metal) + ' · cristal ' + short(tot.crystal) + ' · deut. ' + short(tot.deuterium)),
        h('span', { class: 'row', style: 'gap:6px;flex-wrap:wrap' }, tools, open)),
      h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Planète'), h('th', { class: 'num' }, 'Métal'), h('th', { class: 'num' }, 'Cristal'), h('th', { class: 'num' }, 'Deut.'),
        viewOn('empire.full') ? h('th', { class: 'num', title: 'Temps avant que le premier entrepôt soit plein, à la production actuelle' }, 'Plein dans') : null, h('th', { class: 'num' }, 'Relevé'))), body)),
      roi.length ? h('div', { style: 'display:grid;gap:4px' },
        h('strong', { style: 'color:var(--blue);font-size:10px;text-transform:uppercase;letter-spacing:.06em' }, 'Plan de développement — les plus rentables d\'abord'),
        plan.tips.map((t) => h('span', { class: 'hint', style: 'color:var(--amber)' }, '▸ ' + t)),
        h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Où'), h('th', {}, 'Quoi'), h('th', { class: 'num' }, 'Coût'), h('th', { class: 'num' }, 'Gain / jour'), h('th', { class: 'num' }, 'Amortie en'))),
          h('tbody', {}, roi.map((x, i) => h('tr', {}, h('td', {}, h('span', { class: 'coords' }, x.coords), ' ', h('span', { class: 'muted small' }, x.name)),
            h('td', {}, x.what + ' ', h('span', { class: 'muted' }, x.from + ' → ' + (x.to || x.from + 1))),
            h('td', { class: 'num', title: 'métal ' + short(x.costRaw[0]) + ' · cristal ' + short(x.costRaw[1]) + ' · deutérium ' + short(x.costRaw[2]) }, short(x.costRaw[0] + x.costRaw[1] + x.costRaw[2])),
            h('td', { class: 'num up' }, '+' + short(x.gainDay)),
            h('td', { class: 'num' + (i === 0 ? ' up' : '') }, (Math.round(x.days * 10) / 10).toString().replace('.', ',') + ' j'))))),
        h('span', { class: 'hint' }, 'Estimation : gain d\'après la production mesurée, taux 3 : 2 : 1, énergie et durée de construction non comptées. Plasma : gain sur toutes les planètes. Colonie : astrophysique + mines d\'une planète comme ta médiane.')) : null,
      h('span', { class: 'hint' }, e.imperiumAt ? 'Relevé complet par la page Empire ' + rel(e.imperiumAt) + ' ; chaque page du jeu met à jour la planète affichée.' : 'Chaque page du jeu met à jour la planète affichée ; la page Empire relève tout d\'un coup.'));
  }

  // ------------------------------------------------------------ Expéditions
  function expeTab() {
    const days = state.expeDays || 7;
    const since = Date.now() - days * 86400e3;
    const list = state.journal.filter((x) => x.host === host && x.at * 1000 >= since);
    const by = {}; const res = { metal: 0, crystal: 0, deuterium: 0, darkmatter: 0 };
    list.forEach((x) => { by[x.data.result] = (by[x.data.result] || 0) + 1; for (const k in res) res[k] += x.data[k] || 0; });
    const L = { resources: 'Ressources', darkmatter: 'Antimatière', ships: 'Vaisseaux', combat: 'Combat', delay: 'Retard', lost: 'Flotte perdue', nothing: 'Rien' };
    const sel = h('select', {}, [[1, '24 h'], [7, '7 jours'], [30, '30 jours']].map(([v, l]) => { const o = h('option', { value: v }, l); if (v === days) o.selected = true; return o; }));
    sel.addEventListener('change', () => { state.expeDays = +sel.value; renderAll(); });
    const max = Math.max(1, ...Object.values(by));
    return h('div', { style: 'display:grid;gap:8px' },
      h('div', { class: 'filters' }, sel, h('span', { class: 'small muted' }, list.length + ' expédition' + (list.length > 1 ? 's' : '') + ' lue' + (list.length > 1 ? 's' : ''))),
      list.length ? h('div', { class: 'small' }, h('strong', {}, short(res.metal + res.crystal + res.deuterium)), ' rapportés · métal ' + short(res.metal) + ' · cristal ' + short(res.crystal) + ' · deutérium ' + short(res.deuterium) + (res.darkmatter ? ' · antimatière ' + short(res.darkmatter) : '')) : null,
      h('div', { style: 'display:grid;gap:4px' }, Object.keys(L).filter((k) => by[k]).map((k) => h('div', { style: 'display:grid;grid-template-columns:110px 1fr 70px;gap:8px;align-items:center' },
        h('span', { class: 'small' }, L[k]), h('span', { style: 'height:10px;border-radius:5px;background:var(--amber);width:' + Math.round(100 * by[k] / max) + '%' }),
        h('span', { class: 'small num' }, by[k] + ' · ' + Math.round(100 * by[k] / list.length) + ' %')))),
      h('p', { class: 'small muted' }, 'Le journal se remplit quand tu ouvres tes messages d\'expédition. Il reste dans ton navigateur.'));
  }

  // ------------------------------------------------------------ Rappels de flotte
  // @strict-remove
  function remindersBox() {
    const R0 = state.reminders;
    const save = (k, v) => api.storage.local.set({ fleetReminders: Object.assign({}, R0, { [k]: v }) });
    const on = h('input', { type: 'checkbox', class: 'sw' }); on.checked = R0.on !== false; on.addEventListener('change', () => save('on', on.checked));
    const all = h('input', { type: 'checkbox', class: 'sw' }); all.checked = R0.returnsOnly === false; all.addEventListener('change', () => save('returnsOnly', !all.checked));
    const before = h('input', { type: 'number', min: '0', max: '30', value: R0.before ?? 1, style: 'width:60px' }); before.addEventListener('change', () => save('before', +before.value || 0));
    return h('div', { style: 'display:grid;gap:6px;border-top:1px solid var(--line);padding-top:10px' },
      h('strong', {}, 'Rappels de flotte'),
      h('label', { class: 'row' }, on, 'Me prévenir du retour de mes flottes'),
      h('label', { class: 'row' }, all, 'Aussi à l\'arrivée des flottes à l\'aller'),
      h('label', { class: 'row small' }, 'Prévenir', before, 'minute(s) avant'),
      h('p', { class: 'small muted' }, 'Les rappels sont pris dans la liste des événements quand elle est affichée, puis déclenchés par ton navigateur, même si l\'onglet du jeu est fermé.'));
  }
  // @strict-end


  // ------------------------------------------------------------ Fiche joueur (clic sur le rond à côté d'un pseudo)
  const EV = { planet_new: 'Nouvelle planète', planet_relocated: 'Planète déplacée', planet_destroyed: 'Planète disparue', moon_new: 'Nouvelle lune', moon_destroyed: 'Lune détruite',
    alliance_join: 'Entrée dans une alliance', alliance_leave: 'Départ d\'une alliance', name_change: 'Changement de pseudo', fleet_loss: 'Perte de flotte', rank_milestone: 'Palier de classement',
    player_new: 'Arrivée dans l\'univers', status_change: 'Changement de statut' };
  const STATUS = { v: 'mode vacances', i: 'inactif', I: 'inactif depuis longtemps', b: 'banni', o: 'hors-la-loi', a: 'admin' };
  const rel = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'à l\'instant' : m < 60 ? 'il y a ' + m + ' min' : m < 1440 ? 'il y a ' + Math.floor(m / 60) + ' h' : 'il y a ' + Math.floor(m / 1440) + ' j'; };
  function activityOf(log) {
    if (!log || !log.length) return null;
    const last = log[log.length - 1];
    if (last.none) return { none: true, seen: last.t };   // relevé : aucune activité depuis plus d'1 h
    const ago = last.m ? last.m * 60000 : 0;       // « * » = actif dans les 15 dernières minutes
    return { at: last.t - ago, seen: last.t, star: !last.m };
  }

  // Pseudos lus en galaxie : statut « (i) », rang, pseudo coupé « … » par le jeu, voire texte d'infobulle (anciennes données)
  function cleanName(t) {
    t = String(t || '').split(/\s(?:Place|Rang|Rank|Platz|Puesto|Classement)\b/i)[0];
    const w = t.trim().split(/\s+/);
    for (let k = 1; k <= w.length / 2; k++) if (w.slice(0, k).join(' ') === w.slice(k, 2 * k).join(' ')) { t = w.slice(0, k).join(' '); break; }
    return t.replace(/[\u00a0\u200b\u2009\u202f]/g, ' ').replace(/\s+/g, ' ').replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+\d+\s*$/, '').replace(/\.{3}$/, '…').trim();
  }
  function sameName(a, b) {
    a = cleanName(a); b = cleanName(b);
    const k = (x) => x.toLowerCase().replace(/\s+/g, '');
    const A = k(a).replace(/…$/, ''), B = k(b).replace(/…$/, '');
    if (!A || !B) return false;
    return A === B || (/…$/.test(a) && B.startsWith(A)) || (/…$/.test(b) && A.startsWith(B));
  }
  const probes = () => Math.max(1, +((window.RadarRaid && window.RadarRaid.settings.probes) || 0) || 1);
  const spyUrl = (c, moon) => { const [g, sy, pos] = c.split(':'); return location.origin + '/game/index.php?' + new URLSearchParams({ page: 'ingame', component: 'fleetdispatch', galaxy: g, system: sy, position: pos, type: moon ? 3 : 1, mission: 6, am210: probes() }).toString(); };
  let cardEl = null;
  // ---------- Synthèse du compte (refonte visuelle, maquette « Compte ») : Alt + C ou bouton du tiroir ----------
  let synthEl = null;
  function gauge(parts, total) {
    const NS = 'http://www.w3.org/2000/svg', L = Math.PI * 90;
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('width', '240'); svg.setAttribute('height', '132'); svg.setAttribute('viewBox', '0 0 240 132');
    svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', parts.map(([l, v]) => l + ' ' + Math.round(v / (total || 1) * 100) + ' %').join(', '));
    const arc = (col, len, off) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', 'M30 122 A90 90 0 0 1 210 122'); p.setAttribute('fill', 'none'); p.setAttribute('stroke', col); p.setAttribute('stroke-width', '24'); p.setAttribute('stroke-dasharray', len + ' 400'); p.setAttribute('stroke-dashoffset', -off); svg.appendChild(p); };
    arc('#1b2735', L, 0);
    let off = 0;
    for (const [, v, col] of parts) { const len = total > 0 ? v / total * L : 0; if (len > 0.5) arc(col, Math.max(0, len - 1.5), off); off += len; }
    return svg;
  }
  function synthView() {
    const e = state.empire[host] || {};
    const I = infoCompte();
    const card = (title, right, ...body) => h('div', { class: 'sy-card' }, h('div', { class: 'sy-h' }, h('span', {}, title), right ? h('span', { class: 'sy-r' }, right) : null), ...body);
    const kv = (l, v, col) => h('div', { class: 'sy-kv' }, h('span', {}, l), h('b', { style: col ? 'color:' + col : '' }, v));
    // Points
    let pointsCard;
    if (I) {
      const T = I.tot, parts = [['Économie', T.mines + T.energy + T.buildings + T.lfBuildings + T.moons, '#9aa7b4'], ['Recherche', T.research + T.lfResearch, '#7ccf5a'], ['Militaire', T.fleet + T.defense, '#e0524a'], ['Orion', T.orion, '#b58cff']];
      const g = h('div', { class: 'sy-gauge' }, gauge(parts, I.total), h('div', { class: 'sy-gv' }, h('b', {}, short(Math.round(I.total))), h('span', {}, I.fleetFromOfficial ? 'points (officiels)' : 'points calculés')));
      pointsCard = card('Répartition des points', null, g,
        h('div', { class: 'sy-leg' }, parts.map(([l, v, col]) => h('div', {}, h('i', { style: 'background:' + col }), h('span', {}, l), h('b', {}, Math.round(v / (I.total || 1) * 100) + ' %')))),
        h('div', { class: 'sy-sep' }), kv('Indestructibles', short(Math.round(I.indestructible))), kv('Flotte', short(Math.round(T.fleet))), kv('Défense', short(Math.round(T.defense))));
    } else pointsCard = card('Répartition des points', null, h('p', { class: 'muted small' }, 'Ouvre la page Empire du jeu une fois : tes points sont recalculés catégorie par catégorie.'));
    // Classements (si le site les a donnés)
    const sc = officialScores && !officialScores.loading ? officialScores : null;
    const rk = sc && ['total', 'economy', 'research', 'military', 'honor'].filter((k) => sc[k]).map((k) => kv({ total: 'Général', economy: 'Économie', research: 'Recherche', military: 'Militaire', honor: 'Honneur' }[k], h('span', {}, short(sc[k].points || 0) + ' ', h('span', { style: 'color:var(--amber)' }, sc[k].rank ? '#' + sc[k].rank : ''))));
    const rankCard = rk && rk.length ? card('Classements', 'classements publics', ...rk) : null;
    // Production
    const prod = { metal: 0, crystal: 0, deuterium: 0 };
    (e.planets || []).forEach((p) => { const d = e.seen && e.seen[p.coords] && e.seen[p.coords].prod; if (d) for (const k in prod) prod[k] += d[k] || 0; });
    const li = state.liProd || 0;
    const has = prod.metal + prod.crystal + prod.deuterium > 0;
    const pl = techLevel(122);
    const prodCard = card('Production de l\'empire', (e.planets || []).length + ' planètes' + (pl != null ? ' · plasma ' + pl : ''), has ? h('table', { class: 'sy-t' },
      h('thead', {}, h('tr', {}, h('th', {}), h('th', { style: 'color:#b9c4cf' }, 'Métal'), h('th', { style: 'color:#6fb8ff' }, 'Cristal'), h('th', { style: 'color:#4fd1a5' }, 'Deutérium'), li ? h('th', { style: 'color:#c7a6ff' }, 'Lithium') : null)),
      h('tbody', {}, [['Heure', 1], ['Jour', 24], ['Semaine', 168]].map(([l, f]) => h('tr', {}, h('td', { class: 'muted' }, l), h('td', {}, short(prod.metal * f)), h('td', {}, short(prod.crystal * f)), h('td', {}, short(prod.deuterium * f)), li ? h('td', {}, short(li * f)) : null))))
      : h('p', { class: 'muted small' }, 'Ouvre la page Empire du jeu pour relever la production de chaque planète.'));
    // Plan de développement
    const plan = devPlan();
    const TAG = { Mine: ['#173022', '#6fe09a'], Recherche: ['#15263a', '#7cc0ff'], Colonie: ['#2b2340', '#c7a6ff'] };
    const planCard = card('Plan de développement', 'classé par amortissement',
      plan.tips.map((t) => h('div', { class: 'sy-tip' }, t)),
      plan.items.length ? h('div', { class: 'sy-plan' }, plan.items.slice(0, 6).map((x) => h('div', { class: 'sy-pr' },
        h('span', { class: 'sy-tag', style: 'background:' + TAG[x.kind][0] + ';color:' + TAG[x.kind][1] }, x.kind),
        h('span', {}, x.what + ' ' + x.from + ' → ' + (x.to || x.from + 1), h('small', {}, x.coords ? '[' + x.coords + '] ' + (x.name || '') : x.name || '')),
        h('span', { class: 'muted' }, short(x.cost)),
        h('b', { style: 'color:' + (x.days < 150 ? 'var(--good)' : 'var(--amber)') }, Math.round(x.days) + ' j'))))
      : h('p', { class: 'muted small' }, 'Ouvre la page Empire pour calculer le plan.'));
    // Technologies clés
    const TECH = [[109, 'Armes'], [110, 'Bouclier'], [111, 'Coque'], [115, 'Combustion'], [117, 'Impulsion'], [118, 'Hyperespace'], [114, 'Hyperespace (tech.)'], [124, 'Astrophysique'], [120, 'Laser']].filter(([id]) => techLevel(id) != null).slice(0, 6);
    // Recherche : planète de départ qui donne le plus haut niveau de laboratoire avec le réseau de recherche intergalactique
    // (son propre laboratoire + les N meilleurs des autres planètes, N = niveau du réseau) : le temps de recherche est
    // proportionnel à 1 / (1 + niveau effectif).
    const labs = (e.planets || []).map((p) => ({ p, lab: +(((e.levels || {})[p.coords] || {})[31] || 0) })).filter((x) => x.lab > 0);
    const irn = techLevel(123) || 0;
    const effOf = (x) => x.lab + labs.filter((y) => y !== x).map((y) => y.lab).sort((a, b) => b - a).slice(0, irn).reduce((a, b) => a + b, 0);
    const ranked = labs.map((x) => ({ ...x, eff: effOf(x) })).sort((a, b) => b.eff - a.eff || b.lab - a.lab);
    const worst = ranked.length ? ranked[ranked.length - 1].eff : 0;
    const labCard = ranked.length ? card('Recherche', 'réseau niveau ' + irn,
      kv('Lance tes recherches depuis', '[' + ranked[0].p.coords + '] ' + (ranked[0].p.name || ''), 'var(--good)'),
      kv('Laboratoire effectif', 'niveau ' + ranked[0].eff + ' (' + ranked[0].lab + ' + ' + (ranked[0].eff - ranked[0].lab) + ' relié' + (irn > 1 ? 's' : '') + ')'),
      ranked.length > 1 && worst < ranked[0].eff ? kv('Gain de temps', '−' + Math.round(100 * (1 - (1 + worst) / (1 + ranked[0].eff))) + ' % par rapport à [' + ranked[ranked.length - 1].p.coords + ']') : null,
      h('p', { class: 'muted small' }, 'Avec le réseau de recherche, ton laboratoire s\'ajoute aux ' + irn + ' meilleurs des autres planètes (chacun doit avoir le niveau demandé par la recherche).'))
      : null;
    const techCard = card('Technologies clés', null, TECH.length ? h('div', { class: 'sy-techs' }, TECH.map(([id, l]) => h('div', {}, h('span', {}, l), h('b', {}, String(techLevel(id)))))) : h('p', { class: 'muted small' }, 'Ouvre la page Recherche ou Empire du jeu.'));
    // Flotte à quai
    const ships = {};
    for (const k in e.levels || {}) for (const id in e.levels[k]) { const i = +id; if (i >= 202 && i <= 219 && +e.levels[k][id] > 0) ships[i] = (ships[i] || 0) + +e.levels[k][id]; }
    const AB = { 202: 'PT', 203: 'GT', 204: 'CLé', 205: 'CLo', 206: 'CR', 207: 'VB', 208: 'COL', 209: 'REC', 210: 'SON', 211: 'BOMB', 212: 'SAT', 213: 'DES', 214: 'EDLM', 215: 'TRA', 217: 'FOR', 218: 'FAU', 219: 'ÉCL' };
    const CIV = [202, 203, 208, 209, 210, 212, 217, 219];
    const nShips = Object.values(ships).reduce((a, b) => a + b, 0);
    const value = Object.entries(ships).reduce((a, [id, n]) => a + n * unitCost(+id), 0);
    const fleetCard = card('Flotte à quai', nShips ? nShips.toLocaleString('fr-FR') + ' vaisseaux' : null, nShips ? h('div', { class: 'sy-ships' }, Object.keys(ships).sort((a, b) => a - b).map((id) => h('div', { title: AB[id] || id }, (window.RadarShipIcons && window.RadarShipIcons.has(id) ? h('span', { class: 'sy-ic img', title: AB[id] || id, style: 'background-image:' + window.RadarShipIcons.url(id) }) : h('span', { class: 'sy-ic' + (CIV.includes(+id) ? '' : ' mil') }, AB[id] || id)), h('b', {}, ships[id].toLocaleString('fr-FR')))))
      : h('p', { class: 'muted small' }, 'Ouvre la page Empire du jeu pour compter tes vaisseaux.'), nShips ? h('div', { class: 'sy-foot' }, h('span', {}, 'Valeur (coût de construction)'), h('b', {}, short(value))) : null);
    // Orion
    // Tes planètes observables par une phalange ennemie connue (rapports d'espionnage de lunes)
    const mine = (e.planets || []);
    const exposed = mine.map((p) => { const [g, sy] = String(p.coords).split(':').map(Number); return { p, foes: phxCovering(g, sy) }; }).filter((x) => x.foes.length);
    const nPhx = Object.keys(enemyPhx()).length;
    const phxCard = card('Phalanges ennemies', nPhx ? nPhx + ' connue' + (nPhx > 1 ? 's' : '') : null,
      !nPhx ? h('p', { class: 'muted small' }, 'Espionne des lunes : chaque phalange de capteur vue dans un rapport est retenue ici.')
        : exposed.length ? exposed.slice(0, 8).map((x) => kv('[' + x.p.coords + '] ' + (x.p.name || ''), x.foes[0].player + ' · niv. ' + x.foes[0].lvl, '#ff8f86'))
          : h('p', { class: 'small', style: 'color:#46d483' }, 'Aucune de tes planètes n\'est à portée d\'une phalange ennemie connue.'),
      exposed.length ? h('p', { class: 'muted small' }, 'Tes flottes en vol vers ou depuis ces planètes peuvent être vues : pour un fleetsave, pars d\'une lune ou d\'une planète hors portée.') : null);
    const orionCard = li ? card('Orion', null, kv('Production de lithium', short(li) + ' / h', '#c7a6ff'), kv('Par jour', short(li * 24))) : null;
    // Aujourd'hui : le suivi du site (gains, pertes, activités, 7 derniers jours, derniers rapports)
    const D = state.dash;
    const sign = (v) => (v >= 0 ? '+' : '−') + short(Math.abs(v));
    const KIND = { combat: ['Combats', '#ff8f86'], debris: ['Recyclages', '#4fd1a5'], expedition: ['Expéditions', '#6fb8ff'], anomaly: ['Orion', '#c7a6ff'], discovery: ['Découvertes', '#e8d14a'], wreck: ['Épaves', '#b9c4cf'] };
    let todayCard;
    if (!D) todayCard = card('Aujourd\'hui', null, h('p', { class: 'muted small' }, 'Chargement du suivi…'));
    else if (D.need) todayCard = card('Aujourd\'hui', null, h('p', { class: 'muted small' }, 'Ajoute ton jeton et coche « J\'autorise ces envois » dans les réglages : tes gains du jour, tes combats et tes expéditions s\'affichent ici, repris de ton suivi sur le site.'));
    else if (D.error) todayCard = card('Aujourd\'hui', null, h('p', { class: 'muted small' }, 'Suivi indisponible : ' + D.error));
    else {
      const T = D.today.tot, diff = T.net - D.yesterdayNet;
      const maxS = Math.max(1, ...D.series.map((x) => Math.abs(x.net)));
      const spark = h('div', { class: 'sy-spark' }, D.series.map((x, i) => h('div', { title: x.d.slice(8) + '/' + x.d.slice(5, 7) + ' : ' + sign(x.net) + ' (' + x.n + ' rapports)' },
        h('i', { style: 'height:' + Math.max(3, Math.round(44 * Math.abs(x.net) / maxS)) + 'px;background:' + (x.net >= 0 ? (i === 6 ? 'var(--amber)' : '#4fd1a5') : '#ff8f86') }), h('span', {}, ['D', 'L', 'M', 'M', 'J', 'V', 'S'][new Date(x.d + 'T12:00:00').getDay()]))));
      const rows = Object.keys(KIND).filter((k) => D.today.by[k]).map((k) => { const b = D.today.by[k];
        return h('div', { class: 'sy-act' }, h('i', { style: 'background:' + KIND[k][1] }), h('span', {}, KIND[k][0], h('small', {}, ' ' + b.n + (k === 'combat' && b.wins + b.notwins ? ' · ' + Math.round(100 * b.wins / (b.wins + b.notwins)) + ' % gagnés' : ''))), h('b', { style: 'color:' + (b.net >= 0 ? 'var(--good)' : '#ff8f86') }, sign(b.net))); });
      const out = (D.outcomes || []).slice(0, 5);
      const nE = out.reduce((a, x) => a + x.n, 0);
      const TK = { combat: '⚔', debris: '♻', expedition: '✦', anomaly: '◈', discovery: '✧', wreck: '⚓' };
      const recent = (D.recent || []).slice(0, 6).map((x) => { const d = new Date(x.at * 1000);
        return h('div', { class: 'sy-tl' }, h('span', { class: 'muted' }, String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')), h('span', { style: 'color:' + ((KIND[x.kind] || [])[1] || '#fff') }, TK[x.kind] || '•'),
          h('span', { class: 'sy-tlt' }, (x.result || (KIND[x.kind] || [x.kind])[0]) + (x.coords ? ' [' + x.coords + ']' : '') + (x.note ? ' · ' + x.note : '')), h('b', { style: 'color:' + (x.net >= 0 ? 'var(--good)' : '#ff8f86') }, x.net ? sign(x.net) : '')); });
      todayCard = card('Aujourd\'hui', h('a', { href: D.site, target: '_blank', rel: 'noopener', style: 'color:var(--amber)' }, 'Suivi complet →'),
        h('div', { class: 'sy-big' }, h('b', { style: 'color:' + (T.net >= 0 ? 'var(--good)' : '#ff8f86') }, sign(T.net)), h('span', {}, 'gain net du jour', h('small', { style: 'color:' + (diff >= 0 ? 'var(--good)' : '#ff8f86') }, ' ' + sign(diff) + ' vs hier à la même heure'))),
        h('div', { class: 'sy-mini' }, kv('Gains', short(T.gain), 'var(--good)'), kv('Pertes', short(T.loss), '#ff8f86'), T.darkmatter ? kv('Antimatière', short(T.darkmatter)) : null, T.lfexp ? kv('Expérience FDV', short(T.lfexp)) : null),
        rows.length ? h('div', { class: 'sy-acts' }, rows) : h('p', { class: 'muted small' }, 'Aucun rapport aujourd\'hui pour l\'instant.'),
        h('div', { class: 'sy-sep' }), h('div', { class: 'sy-sub' }, '7 derniers jours · ' + sign(D.week.tot.net)), spark,
        nE ? h('div', { class: 'sy-sub' }, 'Expéditions du jour') : null,
        nE ? h('div', { class: 'sy-outc' }, out.map((x) => h('span', { title: x.n + ' × ' + x.label }, x.label + ' ', h('b', {}, Math.round(100 * x.n / nE) + ' %')))) : null,
        recent.length ? h('div', { class: 'sy-sub' }, 'Derniers rapports') : null, ...recent);
    }
    return h('div', { class: 'sy' },
      h('div', { class: 'sy-top' }, h('strong', {}, 'RADAR'), h('span', { class: 'muted' }, 'Synthèse du compte'), h('span', { class: 'sy-who' }, h('i', {}), h('b', {}, meta('ogame-player-name') || ''), ' · ' + (meta('ogame-universe-name') || host)),
        h('button', { class: 'sy-x', 'aria-label': 'Fermer', onclick: closeSynth }, '×')),
      h('div', { class: 'sy-grid' },
        h('div', { class: 'sy-col' }, todayCard, pointsCard, rankCard, orionCard),
        h('div', { class: 'sy-col' }, prodCard, planCard),
        h('div', { class: 'sy-col' }, techCard, labCard, fleetCard, phxCard)),
      h('div', { class: 'sy-note muted small' }, 'Données relevées dans tes pages (Empire, vue générale, Orion). Alt + C pour ouvrir ou fermer.'));
  }
  function closeSynth() { if (synthEl) { synthEl.remove(); synthEl = null; } }
  function openSynth() {
    if (synthEl) { closeSynth(); return; }
    api.storage.local.get('orionLiProd', (o) => {
      state.liProd = (((o && o.orionLiProd) || {})[host] || {}).v || 0;
      state.dash = null;
      const draw = () => { const n = h('div', { class: 'card-back', onclick: (ev) => { if (ev.target === n) closeSynth(); } }, synthView()); if (synthEl) synthEl.replaceWith(n); else wrap.appendChild(n); synthEl = n; };
      draw();
      // Suivi du jour lu sur le site : un seul appel, à l'ouverture de la synthèse (clic du joueur)
      ask({ type: 'dashboard', host }).then((r) => { if (!synthEl) return; state.dash = r && r.ok ? r.data : r && r.need ? { need: true } : { error: (r && (r.error || r.noReply)) || 'sans réponse' }; draw(); });
    });
  }
  // ------------------------------------------------------------ Stats : le suivi du compte du site, dans une fenêtre par-dessus le jeu
  // Un clic du joueur (bouton « Stats », Alt + S ou son pseudo en haut du jeu) demande un lien à usage unique et ouvre la page.
  let statsEl = null;
  function closeStats() { if (statsEl) { statsEl.remove(); statsEl = null; } }
  async function openStats() {
    if (statsEl) { closeStats(); return; }
    const site = ((state.settings && state.settings.server) || 'https://radargalactique.com').replace(/\/$/, '');
    const plain = site + '/compte/suivi';
    const msg = h('div', { class: 'st-msg' }, 'Ouverture de tes statistiques…');
    const box = h('div', { class: 'st-win' },
      h('div', { class: 'st-hd' }, h('strong', {}, '📊 Mes statistiques ', h('span', { class: 'muted small' }, '· Radar Galactique')),
        h('a', { href: plain, target: '_blank', rel: 'noopener', class: 'st-tab', title: 'Ouvrir la page du site dans un onglet' }, 'Ouvrir dans un onglet ↗'),
        h('button', { class: 'st-x', title: 'Fermer (Échap)', onclick: closeStats }, '✕')),
      msg);
    statsEl = h('div', { class: 'card-back st-back', onclick: (ev) => { if (ev.target === statsEl) closeStats(); } }, box);
    wrap.appendChild(statsEl);
    const r = await ask({ type: 'embedLink', payload: { host, path: '/compte/suivi' } });
    if (!statsEl) return;
    if (!r.ok) {
      msg.textContent = r.error === 'token'
        ? 'Pour voir tes statistiques ici, relie l\'extension à ton compte : Radar (Alt + R) › Compte en ligne › jeton.'
        : 'Ouverture impossible (' + (r.error || 'réseau') + '). Tu peux ouvrir la page dans un onglet.';
      return;
    }
    const fr = h('iframe', { class: 'st-frame', title: 'Mes statistiques', src: r.url, referrerpolicy: 'no-referrer', allow: 'clipboard-write' });
    let loaded = false;
    fr.addEventListener('load', () => { loaded = true; msg.remove(); });
    // Si le jeu interdit ce cadre, la page s'ouvre dans une fenêtre à part (le lien n'a pas encore servi)
    const blocked = (e) => {
      if (!/radargalactique/.test(e.blockedURI || '') || loaded) return;
      document.removeEventListener('securitypolicyviolation', blocked);
      closeStats();
      window.open(r.url, 'radar-stats', 'popup,width=1280,height=860');
    };
    document.addEventListener('securitypolicyviolation', blocked);
    box.appendChild(fr);
  }
  // Son pseudo en haut du jeu : ouvre ses statistiques (Ctrl/Cmd + clic garde le comportement du jeu)
  document.addEventListener('click', (ev) => {
    const a = ev.target.closest && ev.target.closest('#playerName');
    if (!a || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
    ev.preventDefault(); ev.stopPropagation(); openStats();
  }, true);
  document.addEventListener('keydown', (ev) => {
    if (ev.altKey && (ev.key === 's' || ev.key === 'S') && !/^(input|textarea|select)$/i.test(((ev.composedPath ? ev.composedPath()[0] : ev.target) || {}).tagName || '')) { openStats(); ev.preventDefault(); }
    if (ev.key === 'Escape' && statsEl) closeStats();
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.altKey && (ev.key === 'c' || ev.key === 'C') && !/^(input|textarea|select)$/i.test(((ev.composedPath ? ev.composedPath()[0] : ev.target) || {}).tagName || '')) { openSynth(); ev.preventDefault(); }
    if (ev.altKey && (ev.key === 'f' || ev.key === 'F') && window.RadarScrap && !/^(input|textarea|select)$/i.test(((ev.composedPath ? ev.composedPath()[0] : ev.target) || {}).tagName || '')) { window.RadarScrap.open(); ev.preventDefault(); }
    if (ev.key === 'Escape' && synthEl) closeSynth();
  });

  async function openCard(coords) {
    if (cardEl) cardEl.remove();
    cardEl = h('div', { class: 'card-back', onclick: (e) => { if (e.target === cardEl) { cardEl.remove(); cardEl = null; } } }, h('div', { class: 'pcard' }, h('div', { class: 'pc-body' }, h('p', { class: 'muted' }, 'Chargement de la fiche…'))));
    wrap.appendChild(cardEl);
    const res = await ask({ type: 'api', path: '/api/v1/planetes-joueur?host=' + encodeURIComponent(host) + '&c=' + encodeURIComponent(coords) });
    const st = await api.storage.local.get(['activityLog', 'spyTable', 'galaxySeen']);
    const pc = cardEl && cardEl.firstChild;
    if (!pc) return;
    if (!res.ok || !res.data || !res.data.player) {
      pc.replaceChildren(h('div', { class: 'pc-body' }, h('p', {}, res.ok ? 'Pas de joueur à ces coordonnées sur la carte publique (planète trop récente ?).' : 'Univers non suivi par Radar Galactique, ou site injoignable.'),
        h('div', {}, h('button', { onclick: () => { cardEl.remove(); cardEl = null; } }, 'Fermer'))));
      return;
    }
    const d = res.data, P = d.player;
    const logs = ((st.activityLog || {})[host]) || {};
    const spies = ((st.spyTable || {})[host]) || [];
    const lastSpy = (c) => spies.filter((x) => x.coords === c).sort((a, b) => (b.at || 0) - (a.at || 0))[0];
    // Planètes vues en galaxie mais absentes de la carte publique
    const extra = [];
    for (const k in ((st.galaxySeen || {})[host] || {})) { const sys = st.galaxySeen[host][k]; for (const pos in sys.p) if (sameName(sys.p[pos], P.name) && !d.planets.some((x) => x.coords === k + ':' + pos)) extra.push({ coords: k + ':' + pos, name: '(vue en galaxie)', moon: false }); }
    // Planètes de la carte publique que tu as revues après sa date : toujours là, ou partie (sans doute déménagée)
    const mapAt = d.map_at ? new Date(d.map_at).getTime() : 0;
    const seenSys = ((st.galaxySeen || {})[host]) || {};
    const fate = (c) => {
      const [g, sy, pos] = c.split(':');
      const v = seenSys[g + ':' + sy];
      if (!v || v.t < mapAt) return null;
      const who = v.p[pos];
      if (who && sameName(who, P.name)) return { ok: true, t: v.t };
      return { gone: true, t: v.t, other: who ? cleanName(who) : null };
    };
    d.planets.forEach((p) => { p.fate = fate(p.coords); });
    const moved = (d.events || []).filter((e) => e.type === 'planet_relocated' || e.type === 'planet_destroyed');
    const planets = d.planets.concat(extra);
    const sc = P.scores || {};
    const k = (label, o) => h('div', {}, h('span', {}, label), h('b', {}, o && o.points != null ? short(o.points) : '—'),
      h('span', {}, (o && o.rank ? 'rang ' + fmt(o.rank) : '') + (o && o.delta_24h ? ' · ' : ''), o && o.delta_24h ? h('span', { class: o.delta_24h > 0 ? 'up' : 'down' }, (o.delta_24h > 0 ? '+' : '') + short(o.delta_24h) + ' / 24 h') : ''));
    const actCell = (c) => {
      const a = activityOf(logs[c]);
      if (!a) return h('span', { class: 'muted small' }, '—');
      if (a.none) return h('span', { class: 'act cold', title: 'Relevé ' + rel(a.seen) + ' : aucune activité depuis plus d\'1 h' }, '> 1 h');
      const m = (Date.now() - a.at) / 60000;
      return h('span', { class: 'act ' + (m < 20 ? 'hot' : m < 120 ? 'warm' : 'cold'), title: 'Relevé dans la galaxie ' + rel(a.seen) + (a.star ? ' : « * » (actif dans les 15 min)' : '') }, a.star ? '*' : '', ' ', rel(a.at).replace('il y a ', ''));
    };
    const body = h('tbody');
    for (const p of planets) {
      const sp = lastSpy(p.coords);
      const loot = sp ? lootOf(sp) : 0;
      const [g, sy] = p.coords.split(':');
      const gone = p.fate && p.fate.gone;
      body.appendChild(h('tr', { class: gone ? 'attacked' : '', 'data-c': p.coords },
        h('td', {}, gone ? h('div', { class: 'small down', title: 'Revue en galaxie ' + rel(p.fate.t) + (p.fate.other ? ' : occupée par ' + p.fate.other : ' : position vide') }, '⚠ partie' + (p.fate.other ? ' · ' + p.fate.other : ' · vide')) : null,
          h('a', { class: 'coords', href: location.origin + '/game/index.php?page=ingame&component=galaxy&galaxy=' + g + '&system=' + sy, title: 'Ouvrir ce système' }, p.coords), h('div', { class: 'muted small' }, p.name + (p.moon ? ' · lune' + (p.moon_size ? ' ' + fmt(p.moon_size) + ' km' : '') : ''))),
        h('td', { class: 'actc' }, actCell(p.coords), p.moon ? h('div', { class: 'small muted' }, 'lune : ', actCell(p.coords + 'L')) : null),
        h('td', { class: 'num' }, sp ? [short(loot), h('div', { class: 'muted small' }, rel(sp.at) + (sp.fleet === 0 && sp.defense === 0 ? ' · à nu' : ''))] : h('span', { class: 'muted small' }, 'pas de rapport')),
        h('td', { class: 'acts' },
          viewOn('card.spy') === false ? null : h('a', { class: 'spy', onclick: (e) => { const ns = noSpyOf(P.game_id, P.name); if (ns && !window.confirm(P.name + ' est dans « Ne pas sonder »' + (ns.reason ? ' (' + ns.reason + ')' : '') + '. Sonder quand même ?')) e.preventDefault(); }, href: spyUrl(p.coords, false), title: 'Espionner la planète (page d\'envoi du jeu préremplie : ' + probes() + ' sonde(s), tu cliques sur « Envoyer »)' }, '👁'),
          p.moon && viewOn('card.spy') ? h('a', { class: 'spy', href: spyUrl(p.coords, true), title: 'Espionner la lune' }, '👁L') : null,
          sp && window.RadarRaid ? h('button', { class: 'go', title: window.RadarRaid.label(sp), onclick: () => attack(sp) }, '🚀') : null, sp ? h('button', { title: 'Simuler', onclick: () => (window.RadarCombatSim ? window.RadarCombatSim.simulate(sp) : send('simulate', sp)) }, '⚔') : null)));
    }
    const spyAstro = spies.filter((x) => x.player && x.player.toLowerCase() === P.name.toLowerCase() && x.tech && x.tech.astrophysics != null).sort((a, b) => b.at - a.at)[0];
    const max = spyAstro ? maxPlanets(spyAstro.tech.astrophysics) : null;
    const missing = max != null ? Math.max(0, max - (planets.length - d.planets.filter((p) => p.fate && p.fate.gone).length)) : null;
    const status = String(P.status || '').split('').map((c) => STATUS[c]).filter(Boolean).join(', ');
    pc.replaceChildren(
      h('div', { class: 'pc-head' },
        h('div', {}, h('h2', {}, P.alliance ? h('span', { class: 'tag' }, '[' + P.alliance.tag + ']') : '', P.name),
          h('div', { class: 'small muted' }, [status, P.last_progress ? 'points en hausse ' + rel(new Date(P.last_progress).getTime()) : 'points stables depuis 7 jours', d.map_at ? 'carte du ' + new Date(d.map_at).toLocaleDateString('fr-FR') : ''].filter(Boolean).join(' · '))),
        (() => {
          const ns = noSpyOf(P.game_id, P.name);
          return h('button', { class: ns ? 'nospy on' : 'nospy', title: ns ? 'Dans « Ne pas sonder »' + (ns.reason ? ' : ' + ns.reason : '') + ' · clic pour retirer' : 'Ajouter à la liste « Ne pas sonder » (pacte, ami, piège…)',
            onclick: async () => {
              if (ns) await noSpySet(P.game_id, P.name, false);
              else { const r = window.prompt('Ne pas sonder ' + P.name + ' : raison (facultatif, ex. pacte, ami, piège)', ''); if (r === null) return; await noSpySet(P.game_id, P.name, true, r.trim().slice(0, 80)); }
              cardEl.querySelector('.nospy').replaceWith(h('span', { class: 'small muted' }, ns ? 'Retiré de « Ne pas sonder »' : '✓ Ajouté à « Ne pas sonder »'));
            } }, ns ? '🚫 Ne pas sonder ✓' : '🚫 Ne pas sonder');
        })(),
        h('button', { title: 'Fermer (Échap)', onclick: () => { cardEl.remove(); cardEl = null; } }, '✕')),
      h('div', { class: 'pc-body' },
        h('div', { class: 'pc-kpis' }, k('Total', sc.total), k('Économie', sc.economy), k('Recherche', sc.research), k('Militaire', sc.military)),
        (() => {
          const goneList = d.planets.filter((p) => p.fate && p.fate.gone);
          if (!goneList.length && !moved.length) return null;
          return h('div', { class: 'small pc-alert', style: 'border:1px solid var(--bad);border-radius:4px;padding:6px 8px;background:rgba(226,69,60,.08)' },
            goneList.length ? h('div', {}, h('strong', { class: 'down' }, goneList.length + ' planète' + (goneList.length > 1 ? 's' : '') + ' disparue' + (goneList.length > 1 ? 's' : '') + ' depuis la carte publique'),
              ' : ' + goneList.map((p) => '[' + p.coords + ']').join(' '), h('div', { class: 'muted' }, 'Sans doute déménagée' + (goneList.length > 1 ? 's' : '') + ' (ou détruite' + (goneList.length > 1 ? 's' : '') + '). La nouvelle position apparaîtra à la prochaine carte, ou dans tes passages en galaxie.')) : null,
            moved.length ? h('div', {}, h('strong', {}, 'Déménagements connus : '), moved.map((e) => (e.type === 'planet_destroyed' ? 'disparue ' : '') + (e.data && e.data.from ? '[' + e.data.from + '] → ' : '') + (e.data && (e.data.to || e.data.coords) ? '[' + (e.data.to || e.data.coords) + ']' : '') + ' le ' + new Date(e.at).toLocaleDateString('fr-FR')).join(' · ')) : null);
        })(),
        h('div', {}, h('strong', {}, (planets.length - d.planets.filter((p) => p.fate && p.fate.gone).length) + ' planète' + (planets.length > 1 ? 's' : '')), max != null ? h('span', { class: missing ? 'down' : 'up' }, ' · astrophysique ' + spyAstro.tech.astrophysics + ' → ' + max + ' possibles' + (missing ? ', ' + missing + ' manquante' + (missing > 1 ? 's' : '') : '')) : h('span', { class: 'muted small' }, ' · astrophysique inconnue (ouvre un rapport détaillé)')),
        h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Planète'), h('th', {}, 'Activité vue'), h('th', {}, 'Dernier espionnage'), h('th', {}))), body),
        (() => {
          const sys = [...new Set(planets.filter((p) => !(p.fate && p.fate.gone)).map((p) => p.coords.split(':').slice(0, 2).join(':')))];
          const stale = planets.filter((p) => !(p.fate && p.fate.gone) && !activityOf(logs[p.coords])).length;
          if (!sys.length || !viewOn('card.activity')) return null;
          return h('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap' },
            h('button', { class: 'primary', onclick: () => { api.storage.local.set({ hunt: { host, mode: 'scan', player: P.name, known: [], found: [], list: sys, idx: 0, max: 0, at: Date.now(), back: coords } }).then(() => { location.href = location.origin + '/game/index.php?page=ingame&component=galaxy&galaxy=' + sys[0].split(':')[0] + '&system=' + sys[0].split(':')[1]; }); } },
              'Relever l\'activité (' + sys.length + ' système' + (sys.length > 1 ? 's' : '') + ')'),
            h('span', { class: 'small muted' }, (stale ? stale + ' planète' + (stale > 1 ? 's' : '') + ' sans activité relevée · ' : '') + 'touche N pour passer au système suivant, la fiche se met à jour à chaque passage'));
        })(),
        missing && viewOn('card.missing') ? h('div', {}, h('button', { class: 'primary', onclick: () => startHunt({ coords }, Object.assign({}, d, { seen: extra.map((x) => x.coords), name: P.name }), max) }, 'Rechercher les planètes manquantes')) : null,
        h('p', { class: 'small muted' }, 'L\'activité est celle que tu as vue en parcourant la galaxie (« * » = actif dans les 15 minutes) : le jeu ne la donne qu\'à l\'affichage d\'un système, et l\'extension ne charge aucune page à ta place.'),
        h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, h('a', { class: 'btnlike primary', href: P.url, target: '_blank', rel: 'noopener' }, 'Fiche complète sur Radar Galactique'))));
    // @strict-remove
    if (viewOn('gx.scanOpen') !== false && window.RadarGxScan && cardEl) autoScanCard(cardEl, planets.filter((p) => !(p.fate && p.fate.gone)), P);
    // @strict-end
  }
  // @strict-remove
  /** Fiche joueur : même relevé en arrière-plan que le bloc des planètes, cellules d'activité mises à jour en place. */
  async function autoScanCard(card, list, P) {
    const systems = [...new Set(list.map((p) => p.coords.split(':').slice(0, 2).join(':')))];
    if (!systems.length) return;
    const btn = [...card.querySelectorAll('button.primary')].find((b) => /Relever/.test(b.textContent));
    const prog = h('div', { class: 'small', style: 'color:#8fb8d8' }, 'Relevé de l\'activité en arrière-plan… 0 / ' + systems.length);
    if (btn) btn.parentElement.replaceWith(prog); else { const t = card.querySelector('table'); if (t) t.after(prog); }
    let n = 0, gone = 0;
    const cell = (logs, c) => {
      const a = activityOf(logs[c]);
      if (!a) return h('span', { class: 'muted small' }, '—');
      if (a.none) return h('span', { class: 'act cold', title: 'Relevé ' + rel(a.seen) + ' : aucune activité depuis plus d\'1 h' }, '> 1 h');
      const m = (Date.now() - a.at) / 60000;
      return h('span', { class: 'act ' + (m < 20 ? 'hot' : m < 120 ? 'warm' : 'cold'), title: 'Relevé dans la galaxie ' + rel(a.seen) + (a.star ? ' : « * » (actif dans les 15 min)' : '') }, a.star ? '*' : '', ' ', rel(a.at).replace('il y a ', ''));
    };
    const active = new Set();
    const res = await window.RadarGxScan(systems, async (key, byPos) => {
      n++; prog.textContent = 'Relevé de l\'activité en arrière-plan… ' + n + ' / ' + systems.length;
      const st = await api.storage.local.get('activityLog');
      const logs = ((st.activityLog || {})[host]) || {};
      list.filter((p) => p.coords.startsWith(key + ':')).forEach((p) => {
        const tr = card.querySelector('tr[data-c="' + p.coords + '"]');
        if (!tr) return;
        const x = byPos.get(+p.coords.split(':')[2]);
        if (!x || !x.planet || (P.game_id && x.playerId && +x.playerId !== +P.game_id)) {
          tr.classList.add('attacked'); gone++;
          const td = tr.firstElementChild;
          if (td && !td.querySelector('.scan-gone')) td.prepend(h('div', { class: 'small down scan-gone', title: 'Relevé maintenant en galaxie' }, '⚠ partie' + (x && x.playerName ? ' · ' + x.playerName : ' · vide')));
          return;
        }
        [p.coords, p.coords + 'L'].forEach((c) => { const a = activityOf(logs[c]); if (a && !a.none && Date.now() - a.at < 15 * 60000) active.add(p.coords); });
        const td = tr.querySelector('td.actc');
        if (td) td.replaceChildren(cell(logs, p.coords), x.moonId ? h('div', { class: 'small muted' }, 'lune : ', cell(logs, p.coords + 'L')) : h('div', { class: 'small muted' }, 'pas de lune'));
      });
    }, () => card.isConnected);
    if (!card.isConnected) return;
    prog.textContent = 'Relevé à ' + new Date().toLocaleTimeString('fr-FR').slice(0, 5) + ' · ' + (active.size ? active.size + ' active' + (active.size > 1 ? 's' : '') + ' (< 15 min)' : 'aucune activité récente') + (gone ? ' · ' + gone + ' partie' + (gone > 1 ? 's' : '') : '') + (res.errors.length ? ' · ⚠ ' + res.errors.length + ' système(s) non relu(s)' : '');
    if (res.errors.length) prog.title = res.errors.join('\n');
  }
  // @strict-end
  window.RadarPlayerCard = openCard;
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && cardEl) { cardEl.remove(); cardEl = null; } });

  // ------------------------------------------------------------ Bouton et tiroir
  const hostEl = h('div', { id: 'radar-galactique-ui' });
  const root = hostEl.attachShadow({ mode: 'open' });
  root.appendChild(h('style', {}, CSS));
  const wrap = h('div', { class: 't' });
  root.appendChild(wrap);
  let open = false, tab = 'ui';
  const launch = h('button', { class: 'launch', title: 'Radar Galactique (Alt + R)', onclick: () => { open = !open; renderAll(); } });
  const drawer = h('aside', { class: 'drawer', 'aria-label': 'Radar Galactique' });
  drawer.addEventListener('mousedown', (e) => { if (e.target === drawer) { open = false; renderAll(); } });
  // Souris dans la fenêtre : les mises à jour venues d'ailleurs (relevés, journaux) attendent qu'elle en sorte
  let hoverModal = false, pendingRender = false;
  drawer.addEventListener('mouseenter', () => { hoverModal = true; });
  drawer.addEventListener('mouseleave', () => { hoverModal = false; if (pendingRender) { pendingRender = false; renderAll(); } });
  wrap.append(launch, drawer);
  document.documentElement.appendChild(hostEl);
  document.addEventListener('keydown', (e) => { if (e.altKey && (e.key === 'r' || e.key === 'R')) { open = !open; renderAll(); e.preventDefault(); } if (e.key === 'Escape' && open) { open = false; renderAll(); } });

  // Entrée « Radar Galactique » dans le menu de gauche du jeu (comme une page du jeu) : ouvre le panneau Radar
  function navEntry() {
    const menu = document.getElementById('menuTable');
    if (!menu || !viewOn('navEntry')) { const old = document.getElementById('radar-nav'); if (old) old.remove(); return; }
    if (document.getElementById('radar-nav')) return;
    const li = document.createElement('li'); li.id = 'radar-nav';
    const ic = document.createElement('span'); ic.className = 'menu_icon';
    // Même structure que les icônes du jeu (menu_icon > a > div.menuImage) : taille et place données par le jeu
    const ia = document.createElement('a'); ia.href = 'javascript:void(0)'; ia.className = 'tooltipRight radar-nav-ic'; ia.title = 'Radar Galactique (Alt+R)';
    const mi = document.createElement('div'); mi.className = 'menuImage radar-menu-img';
    ia.appendChild(mi); ic.appendChild(ia);
    const btn = document.createElement('a'); btn.href = 'javascript:void(0)'; btn.className = 'menubutton radar-nav-btn';
    const lb = document.createElement('span'); lb.className = 'textlabel'; lb.textContent = 'Radar Galactique'; btn.appendChild(lb);
    const go = (e) => { e.preventDefault(); open = !open; renderAll(); };
    ia.addEventListener('click', go); btn.addEventListener('click', go);
    li.append(ic, btn); menu.appendChild(li);
    if (!document.getElementById('radar-nav-css')) {
      const st = document.createElement('style'); st.id = 'radar-nav-css';
      st.textContent = '#radar-nav .radar-menu-img{background:url("data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A//www.w3.org/2000/svg%27%20viewBox%3D%270%200%2040%2040%27%3E%3Cdefs%3E%3ClinearGradient%20id%3D%27g%27%20x1%3D%270%27%20y1%3D%270%27%20x2%3D%270%27%20y2%3D%271%27%3E%3Cstop%20offset%3D%270%27%20stop-color%3D%27%233b4048%27/%3E%3Cstop%20offset%3D%27.5%27%20stop-color%3D%27%2322262c%27/%3E%3Cstop%20offset%3D%271%27%20stop-color%3D%27%2315181c%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect%20x%3D%271%27%20y%3D%271%27%20width%3D%2738%27%20height%3D%2738%27%20rx%3D%275%27%20fill%3D%27url%28%23g%29%27%20stroke%3D%27%230c0e11%27/%3E%3Crect%20x%3D%272%27%20y%3D%272%27%20width%3D%2736%27%20height%3D%2718%27%20rx%3D%274%27%20fill%3D%27%23fff%27%20opacity%3D%27.05%27/%3E%3Cg%20fill%3D%27none%27%20stroke%3D%27%23c9ced6%27%20stroke-width%3D%272.4%27%20stroke-linecap%3D%27round%27%3E%3Ccircle%20cx%3D%2720%27%20cy%3D%2720%27%20r%3D%2711%27/%3E%3Ccircle%20cx%3D%2720%27%20cy%3D%2720%27%20r%3D%275.5%27/%3E%3Cpath%20d%3D%27M20%2020l8-8%27/%3E%3C/g%3E%3Ccircle%20cx%3D%2720%27%20cy%3D%2720%27%20r%3D%271.8%27%20fill%3D%27%23c9ced6%27/%3E%3C/svg%3E") center/contain no-repeat !important}#radar-nav .radar-nav-ic:hover .radar-menu-img,#radar-nav:hover .radar-menu-img{background-image:url("data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A//www.w3.org/2000/svg%27%20viewBox%3D%270%200%2040%2040%27%3E%3Cdefs%3E%3ClinearGradient%20id%3D%27g%27%20x1%3D%270%27%20y1%3D%270%27%20x2%3D%270%27%20y2%3D%271%27%3E%3Cstop%20offset%3D%270%27%20stop-color%3D%27%233b4048%27/%3E%3Cstop%20offset%3D%27.5%27%20stop-color%3D%27%2322262c%27/%3E%3Cstop%20offset%3D%271%27%20stop-color%3D%27%2315181c%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect%20x%3D%271%27%20y%3D%271%27%20width%3D%2738%27%20height%3D%2738%27%20rx%3D%275%27%20fill%3D%27url%28%23g%29%27%20stroke%3D%27%230c0e11%27/%3E%3Crect%20x%3D%272%27%20y%3D%272%27%20width%3D%2736%27%20height%3D%2718%27%20rx%3D%274%27%20fill%3D%27%23fff%27%20opacity%3D%27.05%27/%3E%3Cg%20fill%3D%27none%27%20stroke%3D%27%23f5b544%27%20stroke-width%3D%272.4%27%20stroke-linecap%3D%27round%27%3E%3Ccircle%20cx%3D%2720%27%20cy%3D%2720%27%20r%3D%2711%27/%3E%3Ccircle%20cx%3D%2720%27%20cy%3D%2720%27%20r%3D%275.5%27/%3E%3Cpath%20d%3D%27M20%2020l8-8%27/%3E%3C/g%3E%3Ccircle%20cx%3D%2720%27%20cy%3D%2720%27%20r%3D%271.8%27%20fill%3D%27%23f5b544%27/%3E%3C/svg%3E") !important}#radar-nav .radar-nav-btn .textlabel{color:#f5b544!important}#radar-nav .radar-nav-btn:hover .textlabel{color:#ffd58a!important}';
      document.head.appendChild(st);
    }
  }
  navEntry();
  setTimeout(navEntry, 1500);

  /** Lien vers le suivi des bugs du site, prérempli : version de l'extension, navigateur, page du jeu. */
  function bugUrl() {
    const ua = navigator.userAgent;
    const m = /Firefox\/(\d+)/.exec(ua) || /Edg\/(\d+)/.exec(ua) || /OPR\/(\d+)/.exec(ua) || /Chrome\/(\d+)/.exec(ua);
    const nav = m ? (/Firefox/.test(m[0]) ? 'Firefox ' : /Edg/.test(m[0]) ? 'Edge ' : /OPR/.test(m[0]) ? 'Opera ' : 'Chrome ') + m[1] : '';
    const c = comp();
    const zone = { fleetdispatch: 'flotte', movement: 'flotte', galaxy: 'galaxie', messages: 'messages', overview: 'empire', imperium: 'empire', supplies: 'empire', facilities: 'empire', research: 'empire' }[c] || 'autre';
    let v = ''; try { v = api.runtime.getManifest().version; } catch (e) { /* extension rechargée */ }
    const base = ((state.settings && state.settings.server) || 'https://radargalactique.com').replace(/\/$/, '');
    return base + '/beta/nouveau?' + new URLSearchParams({ v, nav, page: c, zone }).toString();
  }
  // ---------- Accueil de la fenêtre Radar : les outils en grandes tuiles, l'état du compte, puis les réglages par groupe ----------
  const NAV_GROUP = { home: '', alerts: 'Alertes et compte', online: 'Alertes et compte', account: 'Alertes et compte', design: 'Préférences', update: 'Préférences', data: 'Préférences' };
  // Même plan que le site (Radar\Service\Catalog) : Univers, Outils par thème, Mon espace, Réglages
  function homeView() {
    const SITE_B = ((state.settings && state.settings.server) || 'https://radargalactique.com').replace(/\/$/, '');
    const go = (fn) => () => { open = false; renderAll(); fn(); };
    const web = (path) => () => window.open(SITE_B + path, '_blank', 'noopener');
    const game = (comp) => () => { location.href = location.origin + '/game/index.php?page=ingame&component=' + comp; };
    const tile = (ic, title, desc, fn, opts) => h('button', { type: 'button', class: 'htile' + (opts && opts.gold ? ' gold' : ''), onclick: fn, title: opts && opts.web ? 'Sur radargalactique.com' : '' },
      h('span', { class: 'hti' }, ic), h('span', { class: 'htt' }, h('b', {}, title), h('small', {}, desc)),
      opts && opts.key ? h('span', { class: 'htk' }, opts.key) : opts && opts.web ? h('span', { class: 'htk' }, 'site ↗') : '');
    const space = (ic, title, ...tiles) => [h('div', { class: 'hsp' }, h('span', { class: 'hti sm' }, ic), title), h('div', { class: 'hgrid' }, tiles.filter(Boolean))];
    const sumE = empireSummary();
    const nRep = Object.keys(state.spyTable || {}).filter((k) => (state.spyTable[k] || {}).host === host || !state.spyTable[k].host).length;
    const nAnom = Object.keys((state.anoms || {})[host] || {}).length;
    const e = state.empire[host] || {};
    const stat = (l, v, tone) => h('div', { class: 'hstat' + (tone ? ' ' + tone : '') }, h('b', {}, v), h('span', {}, l));
    const uniPath = '/univers?host=' + encodeURIComponent(host);
    return [
      h('div', { class: 'hstats' },
        stat('rapports d\'espionnage', String(nRep)),
        stat('anomalies connues', String(nAnom)),
        stat('planètes relevées', String(Object.keys(e.levels || {}).filter((k) => !/L$/.test(k)).length) + ((e.planets || []).length ? ' / ' + e.planets.length : '')),
        stat('version', (api.runtime.getManifest ? api.runtime.getManifest().version : '') + (state.update && state.update.newer ? ' → ' + state.update.version : ''), state.update && state.update.newer ? 'gold' : '')),
      ...space('🌌', 'Univers',
        tile('🪐', 'Galaxie', 'Systèmes, activité, lunes et champs de débris', game('galaxy')),
        tile('🏆', 'Classements', 'Points, progression, top et flop', web(uniPath + '&p=classement'), { web: 1 }),
        tile('🎯', 'Radar de cibles', 'Joueurs inactifs et rentables autour de toi', web(uniPath + '&p=radar'), { web: 1 })),
      ...space('🧰', 'Outils',
        window.RadarCombatSim ? tile('⚔', 'Simulateur de combat', 'Ta flotte de la planète contre une cible, attaques groupées', go(() => window.RadarCombatSim.open({})), { gold: 1 }) : '',
        tile('🛰', 'Simulateur d\'anomalie', 'Depuis une mission acceptée, page Orion', game('orion')),
        window.RadarScrap ? tile('♻', 'Ferrailleur', 'Vendre vaisseaux et défenses au meilleur rendement', go(() => window.RadarScrap.open()), { key: 'Alt + F' }) : '',
        sumE ? tile('📈', 'Amortissement', 'Mines, plasma, colonies : ce qui rapporte le plus vite', () => window.open(siteTool('/outils/amortissement', sumE), '_blank', 'noopener'), { web: 1 }) : '',
        sumE ? tile('🧮', 'Planificateur de coûts', 'Un panier de constructions et le temps pour le réunir', () => window.open(siteTool('/outils/planificateur', sumE), '_blank', 'noopener'), { web: 1 }) : '',
        tile('⏱', 'Temps de vol', 'Durée, arrivée, retour et deutérium', web('/outils/temps-de-vol'), { web: 1 })),
      ...space('👤', 'Mon espace',
        tile('📊', 'Synthèse du compte', 'Gains du jour, production, plan de développement, flotte', go(openSynth), { key: 'Alt + C', gold: 1 }),
        tile('📈', 'Suivi du compte', 'Raids, expéditions, Orion : gains et pertes', go(openStats), { key: 'Alt + S' }),
        tile('💾', 'Mes simulations', 'Simulations de combat enregistrées et partagées', web('/compte/simulations'), { web: 1 }),
        tile('👥', 'Espaces d\'alliance', 'Cibles, anomalies et rapports partagés', web('/espaces'), { web: 1 })),
      ...space('⚙', 'Réglages',
        tile('🔗', 'Relier mon compte', 'Jeton et accord d\'envoi vers le site', () => { openSec = 'online'; renderAll(); }),
        tile('🎨', 'Apparence', 'Thème, menu du jeu, animations, langue', () => { openSec = 'design'; renderAll(); }),
        tile('🧭', 'Guide', 'Revoir la présentation et les réglages essentiels', go(openWelcome)),
        h('a', { class: 'htile', href: bugUrl(), target: '_blank', rel: 'noopener' }, h('span', { class: 'hti' }, '🐞'), h('span', { class: 'htt' }, h('b', {}, 'Signaler un bug'), h('small', {}, 'Ou proposer une idée (page préremplie)')))),
      h('p', { class: 'muted small' }, 'Même plan que le site : Univers, Outils, Mon espace, Réglages. Les réglages page par page sont à gauche ; la recherche trouve un réglage par un mot.')
    ];
  }

  function renderDrawer() {
    navEntry();
    launch.textContent = '';
    launch.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><path d="M12 12l6.5-6.5"/><circle cx="12" cy="12" r="1" fill="currentColor"/></svg><span class="lbl">Radar</span><span class="k">Alt+R</span>' + (state.update && state.update.newer ? '<span class="up">Mise à jour</span>' : '');
    const navShown = !!document.getElementById('radar-nav');
    launch.style.display = (state.ui.launcher === false || (navShown && state.ui.launcher !== true)) && !open ? 'none' : '';
    drawer.classList.toggle('open', open);
    if (!open) { drawer.textContent = ''; return; }
    // Position de lecture gardée d'un affichage à l'autre (sinon chaque mise à jour remontait en haut)
    const paneOld = drawer.querySelector('.mpane'), navOld = drawer.querySelector('.mnav');
    const keep = { pane: paneOld ? paneOld.scrollTop : 0, nav: navOld ? navOld.scrollTop : 0, focus: drawer.querySelector('.msearch') === (drawer.getRootNode().activeElement) };
    const secs = [section('home', 'Accueil', homeView())].concat(settingsView().flat().filter(Boolean));
    if (!secs.some((x) => x.id === openSec)) openSec = 'home';
    let lastG = null;
    const navItems = [];
    secs.forEach((x) => {
      const g = x.id in NAV_GROUP ? NAV_GROUP[x.id] : 'Dans les pages du jeu';
      if (g !== lastG) { if (g) navItems.push(h('div', { class: 'mnav-g' }, g)); lastG = g; }
      navItems.push(h('button', { type: 'button', class: 'mnav-i' + (x.id === openSec && !query ? ' on' : ''), onclick: () => { openSec = x.id; query = ''; renderAll(); drawer.querySelector('.mpane').scrollTop = 0; } },
        h('span', { class: 'mi' }, ICONS[x.id] || '•'), h('span', { class: 'mt' }, x.title), x.count ? h('span', { class: 'cnt' }, x.count) : ''));
    });
    const nav = h('nav', { class: 'mnav' }, navItems);
    const pane = h('div', { class: 'mpane' });
    if (!query) {
      const cur = secs.find((x) => x.id === openSec) || secs[0];
      pane.append(h('h3', { class: 'mh' }, h('span', { class: 'mi' }, ICONS[cur.id] || '•'), cur.title, cur.count ? h('span', { class: 'cnt' }, cur.count) : ''), h('div', { class: 'accb' }, cur.body));
    } else {
      // Recherche : toutes les rubriques, seulement les lignes qui contiennent le texte
      const q = query.toLowerCase();
      let found = 0;
      secs.filter((x) => x.id !== 'home').forEach((x) => {
        const body = h('div', { class: 'accb' }, x.body);
        const rows = [...body.querySelectorAll('label.row, .row, p')];
        let any = x.title.toLowerCase().includes(q);
        if (!any) rows.forEach((r) => { const hit = (r.textContent || '').toLowerCase().includes(q); r.style.display = hit ? '' : 'none'; if (hit) any = true; });
        if (any) { found++; pane.append(h('h3', { class: 'mh' }, h('span', { class: 'mi' }, ICONS[x.id] || '•'), x.title), body); }
      });
      if (!found) pane.append(h('p', { class: 'muted' }, 'Aucun réglage ne contient « ' + query + ' ».'));
    }
    const search = h('input', { type: 'search', class: 'msearch', placeholder: 'Rechercher un réglage…', value: query, 'aria-label': 'Rechercher un réglage' });
    search.addEventListener('input', () => { query = search.value.trim(); renderAll(); const n = drawer.querySelector('.msearch'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } });
    const card = h('div', { class: 'mcard', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Réglages Radar Galactique' },
      h('div', { class: 'dh' }, h('span', { class: 'dlogo', 'aria-hidden': 'true' }), h('strong', {}, 'Radar ', h('span', {}, 'Galactique')),
        h('span', { class: 'dchip' }, (meta('ogame-universe-name') || host.split('.')[0]) + (meta('ogame-player-name') ? ' · ' + meta('ogame-player-name') : '')),
        state.update && state.update.newer ? h('span', { class: 'dchip gold' }, 'Mise à jour ' + state.update.version) : '',
        h('span', { style: 'flex:1' }),
        h('button', { class: 'dq', title: 'Synthèse du compte (Alt + C)', onclick: () => openSynth() }, '📊'),
        window.RadarScrap ? h('button', { class: 'dq', title: 'Ferrailleur (Alt + F)', onclick: () => window.RadarScrap.open() }, '♻') : '',
        h('button', { class: 'dq', title: 'Mes statistiques en ligne (Alt + S)', onclick: () => { open = false; renderAll(); openStats(); } }, '📈'),
        h('button', { class: 'dq x', title: 'Fermer (Échap)', onclick: () => { open = false; renderAll(); } }, '✕')),
      h('div', { class: 'mbar' }, search),
      state.update && state.update.newer ? updateBanner() : '',
      h('div', { class: 'mbody' }, nav, pane));
    drawer.replaceChildren(card);
    pane.scrollTop = keep.pane; nav.scrollTop = keep.nav;
    if (keep.focus) { search.focus(); search.setSelectionRange(search.value.length, search.value.length); }
  }
  /** Premier lancement : présentation, réglages essentiels, liaison au site (facultative). Rouvrable par « Guide ». */
  let welcome = null;
  function openWelcome() {
    if (welcome) return;
    let step = 0;
    const panel = h('div', { class: 'wel-card', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Bienvenue dans Radar Galactique' });
    welcome = h('div', { class: 'wel' }, panel);
    const finish = () => { api.storage.local.set({ onboarded: Date.now() }); welcome.remove(); welcome = null; };
    const steps = [
      ['Bienvenue', () => [
        h('p', {}, 'Radar Galactique ajoute au jeu des tableaux, des calculs et des raccourcis, sans rien jouer à ta place : tu cliques toujours sur les boutons du jeu.'),
        h('ul', {},
          h('li', {}, h('b', {}, 'Le bouton « Radar »'), ' en bas à droite (ou ', h('kbd', {}, 'Alt'), ' + ', h('kbd', {}, 'R'), ') ouvre les réglages. ', h('kbd', {}, 'Alt'), ' + ', h('kbd', {}, 'C'), ' ouvre la synthèse du compte.'),
          h('li', {}, h('b', {}, 'Des encadrés « Radar »'), ' apparaissent dans les pages du jeu (messages, galaxie, vue d\'ensemble, Orion) : un clic sur leur titre les ouvre ou les ferme.'),
          h('li', {}, h('b', {}, 'Par défaut, rien n\'est envoyé'), ' : tout reste dans ton navigateur tant que tu ne lies pas ton compte.'))]],
      ['Apparence et essentiels', () => [
        designTab(),
        h('div', { style: 'display:grid;gap:6px;margin-top:8px' },
          sw('spy.rows', 'Messages d\'espionnage enrichis (butin, transporteurs, flotte, défense)'),
          sw('gx.anomalies', 'Répertoire des anomalies Orion vues dans la galaxie'),
          sw('orion.value', 'Orion : rentabilité MSU / lithium des scanners et missions'),
          (() => { const c = h('input', { type: 'checkbox', class: 'sw' }); c.checked = true; api.storage.local.set({ updateCheck: true }); c.addEventListener('change', () => api.storage.local.set({ updateCheck: c.checked })); return h('label', { class: 'row' }, c, 'Me prévenir quand une nouvelle version sort (lecture du numéro de version sur le site, rien d\'envoyé)'); })()),
        h('p', { class: 'small muted' }, 'Tout le reste se règle plus tard, fonction par fonction, dans le panneau Radar.')]],
      ['Ton compte en ligne (facultatif)', () => [
        h('p', { class: 'small' }, 'Lier l\'extension à radargalactique.com permet de suivre tes combats, recyclages, expéditions et récompenses Orion jour par jour, et de partager ton suivi. Tu peux passer cette étape.'),
        onlineBox()]]
    ];
    const draw = () => {
      const [title, body] = steps[step];
      panel.replaceChildren(
        h('div', { class: 'wel-h' }, h('span', { class: 'wel-dots' }, steps.map((_, i) => h('i', { class: i === step ? 'on' : '' }))), h('button', { class: 'wel-x', title: 'Fermer', onclick: finish }, '✕')),
        h('h2', {}, title), h('div', { class: 'wel-b' }, body()),
        h('div', { class: 'wel-f' },
          step ? h('button', { onclick: () => { step--; draw(); } }, '← Précédent') : h('button', { onclick: finish }, 'Passer'),
          step < steps.length - 1 ? h('button', { class: 'primary', onclick: () => { step++; draw(); } }, 'Suivant →') : h('button', { class: 'primary', onclick: () => { finish(); open = true; renderAll(); } }, 'Terminer')));
    };
    draw();
    wrap.append(welcome);
  }
  /** Résultat de vérification ramené à la version installée : rien à proposer si on a déjà la version annoncée ou plus récente. */
  function freshUpdate(u) {
    if (!u) return null;
    let mine = u.current;
    try { mine = api.runtime.getManifest().version; } catch (e) { /* contexte invalidé */ }
    const gt = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 4; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
    return Object.assign({}, u, { current: mine, newer: gt(u.latest, mine) });
  }
  /** Mise à jour disponible : l'extension installée « non empaquetée » ne peut pas se remplacer seule. */
  function updateBanner() {
    const u = state.update, ff = /Firefox/.test(navigator.userAgent);
    return h('div', { class: 'upd' },
      h('div', {}, h('strong', {}, 'Version ' + u.latest + ' disponible'), h('span', { class: 'muted small' }, ' · tu as la ' + u.current)),
      u.notes ? h('div', { class: 'small' }, u.notes) : null,
      h('ol', { class: 'small' },
        h('li', {}, h('a', { href: u.page, target: '_blank', rel: 'noopener' }, 'Télécharge le fichier'), ' (' + (ff ? 'Firefox' : 'Chrome / Edge') + ').'),
        ff ? h('li', {}, 'Dans about:debugging › Ce Firefox, « Recharger » l\'extension après avoir remplacé ses fichiers, ou charge le nouveau fichier.')
          : h('li', {}, 'Décompresse-le à la place de l\'ancien dossier de l\'extension (mêmes fichiers, remplacés).'),
        h('li', {}, 'Clique sur ', h('b', {}, 'Appliquer la mise à jour'), ' ci-dessous : l\'extension relit ses fichiers, puis la page du jeu se recharge.')),
      h('div', { class: 'filters' }, applyUpdateBtn()),
      h('div', { class: 'small muted' }, 'Tes réglages, cibles et jeton sont gardés : ils ne sont pas dans le dossier de l\'extension.'));
  }
  /** Relit les fichiers de l'extension (après décompression de la nouvelle version dans le même dossier) et recharge la page. */
  function applyUpdateBtn() {
    return h('button', { class: 'primary', title: 'À faire après avoir décompressé la nouvelle version dans le dossier de l\'extension', onclick: async () => {
      let before = ''; try { before = api.runtime.getManifest().version; } catch (e) { /* */ }
      await ask({ type: 'reloadSelf' });
      // Le temps que l'extension redémarre, puis la page du jeu repart avec la nouvelle version
      setTimeout(() => location.reload(), 1200);
      void before;
    } }, '↻ Appliquer la mise à jour');
  }
  function updateBox() {
    const sw0 = h('input', { type: 'checkbox', class: 'sw' }); sw0.checked = !!state.updateCheck;
    const out = h('span', { class: 'small muted' }, state.update ? (state.update.newer ? 'Version ' + state.update.latest + ' disponible.' : 'À jour (' + state.update.current + ').') : '');
    sw0.addEventListener('change', () => api.storage.local.set({ updateCheck: sw0.checked }));
    let v = ''; try { v = api.runtime.getManifest().version; } catch (e) { /* */ }
    return h('div', { style: 'display:grid;gap:6px' },
      h('div', { class: 'small' }, 'Version installée : ', h('b', {}, v)),
      h('label', { class: 'row' }, sw0, 'Vérifier chaque jour s\'il existe une nouvelle version'),
      h('div', { class: 'filters' }, applyUpdateBtn(), h('button', { onclick: async () => { out.textContent = 'Vérification…'; const r = await ask({ type: 'checkUpdate' }); out.textContent = r.ok && r.data ? (r.data.newer ? 'Version ' + r.data.latest + ' disponible.' : 'À jour.') : '✗ ' + (r && r.error ? 'site injoignable (' + r.error + ')' : 'l\'extension ne répond pas (' + ((r && r.noReply) || '?') + ') : clique sur « Appliquer la mise à jour » ou recharge-la, puis F5'); } }, 'Vérifier maintenant'), out),
      h('span', { class: 'hint' }, 'Simple lecture du numéro de version sur radargalactique.com : rien n\'est envoyé. L\'extension ne se met jamais à jour toute seule : décompresse la nouvelle version dans son dossier, puis « Appliquer la mise à jour ».'));
  }


  // ------------------------------------------------------------ InfoCompte : points du compte par catégorie, planète et lune
  // Repris d'InfoCompte 12 (Vulca, benneb, The Stubbs) :
  //  - coût d'un niveau = tronc(base × facteurⁿ⁻¹ × (n pour les formes de vie)), additionné du niveau 1 au niveau atteint ; points = ressources / 1000 ;
  //  - bâtiments et recherches des formes de vie comptés (catégorie à part) ;
  //  - flotte = points officiels − tout le reste (les flottes en vol ne sont pas sur la page Empire) ;
  //  - indestructibles = total − bâtiments des lunes − flotte − défense.
  let officialScores = null;
  const UPG = {45:[90,45,15,1.5],46:[75000,52500,22500,1.5],47:[52500,37500,37500,1.5],48:[112500,37500,18000,1.5],49:[37500,67500,27000,1.5],50:[67500,37500,22500,1.5],51:[30000,37500,45000,1.5],52:[127500,112500,52500,1.5],1:[60,15,0,1.5],2:[48,24,0,1.6],3:[225,75,0,1.5],4:[75,30,0,1.5],12:[900,360,180,1.8],14:[400,120,200,2],15:[1e+06,500000,100000,2],21:[400,200,100,2],22:[1000,0,0,2],23:[1000,500,0,2],24:[1000,1000,0,2],31:[200,400,200,2],33:[0,50000,100000,2],34:[20000,40000,0,2],36:[200,0,50,5],41:[20000,40000,20000,2],42:[20000,40000,20000,2],43:[2e+06,4e+06,2e+06,2],44:[20000,20000,1000,2],106:[200,1000,200,2],108:[0,400,600,2],109:[800,200,0,2],110:[200,600,0,2],111:[1000,0,0,2],113:[0,800,400,2],114:[0,4000,2000,2],115:[400,0,600,2],117:[2000,4000,600,2],118:[10000,20000,6000,2],120:[200,100,0,2],121:[1000,300,100,2],122:[2000,4000,1000,2],123:[240000,400000,160000,2],124:[4000,8000,4000,1.75],199:[0,0,0,3],11101:[7,2,0,1.2],11102:[5,2,0,1.23],11103:[20000,25000,10000,1.3],11104:[5000,3200,1500,1.7],11105:[50000,40000,50000,1.7],11106:[9000,6000,3000,1.5],11107:[25000,13000,7000,1.09],11108:[50000,25000,15000,1.5],11109:[75000,20000,25000,1.09],11110:[150000,30000,15000,1.12],11111:[80000,35000,60000,1.5],11112:[250000,125000,125000,1.2],11201:[5000,2500,500,1.3],11202:[7000,10000,5000,1.5],11203:[15000,10000,5000,1.3],11204:[20000,15000,7500,1.3],11205:[25000,20000,10000,1.2],11206:[35000,25000,15000,1.5],11207:[70000,40000,20000,1.3],11208:[80000,50000,20000,1.5],11209:[320000,240000,100000,1.5],11210:[320000,240000,100000,1.5],11211:[120000,30000,25000,1.5],11212:[100000,40000,30000,1.3],11213:[200000,100000,100000,1.3],11214:[160000,120000,50000,1.5],11215:[160000,120000,50000,1.5],11216:[320000,240000,100000,1.5],11217:[300000,180000,120000,1.5],11218:[500000,300000,200000,1.3],12101:[9,3,0,1.2],12102:[7,2,0,1.2],12103:[40000,10000,15000,1.3],12104:[5000,3800,1000,1.7],12105:[50000,40000,50000,1.65],12106:[10000,8000,1000,1.4],12107:[20000,15000,10000,1.2],12108:[50000,35000,15000,1.5],12109:[85000,44000,25000,1.4],12110:[120000,50000,20000,1.4],12111:[250000,150000,100000,1.8],12112:[250000,125000,125000,1.5],12201:[10000,6000,1000,1.5],12202:[7500,12500,5000,1.5],12203:[15000,10000,5000,1.5],12204:[20000,15000,7500,1.3],12205:[25000,20000,10000,1.5],12206:[50000,50000,20000,1.5],12207:[70000,40000,20000,1.5],12208:[160000,120000,50000,1.5],12209:[75000,55000,25000,1.5],12210:[85000,40000,35000,1.5],12211:[120000,30000,25000,1.5],12212:[100000,40000,30000,1.5],12213:[200000,100000,100000,1.2],12214:[220000,110000,110000,1.3],12215:[240000,120000,120000,1.3],12216:[250000,250000,250000,1.4],12217:[500000,300000,200000,1.5],12218:[300000,180000,120000,1.7],13101:[6,2,0,1.21],13102:[5,2,0,1.18],13103:[30000,20000,10000,1.3],13104:[5000,3800,1000,1.8],13105:[50000,40000,50000,1.8],13106:[7500,7000,1000,1.3],13107:[35000,15000,10000,1.5],13108:[50000,20000,30000,1.07],13109:[100000,10000,3000,1.14],13110:[100000,40000,20000,1.5],13111:[55000,50000,30000,1.5],13112:[250000,125000,125000,1.4],13201:[10000,6000,1000,1.5],13202:[7500,12500,5000,1.3],13203:[15000,10000,5000,1.5],13204:[20000,15000,7500,1.3],13205:[160000,120000,50000,1.5],13206:[50000,50000,20000,1.5],13207:[70000,40000,20000,1.3],13208:[160000,120000,50000,1.5],13209:[160000,120000,50000,1.5],13210:[85000,40000,35000,1.2],13211:[120000,30000,25000,1.3],13212:[160000,120000,50000,1.5],13213:[200000,100000,100000,1.5],13214:[160000,120000,50000,1.5],13215:[320000,240000,100000,1.5],13216:[320000,240000,100000,1.5],13217:[500000,300000,200000,1.5],13218:[300000,180000,120000,1.7],14101:[4,3,0,1.21],14102:[6,3,0,1.21],14103:[20000,15000,15000,1.3],14104:[7500,5000,800,1.8],14105:[60000,30000,50000,1.8],14106:[8500,5000,3000,1.25],14107:[15000,15000,5000,1.2],14108:[75000,25000,30000,1.05],14109:[87500,25000,30000,1.2],14110:[150000,30000,30000,1.5],14111:[75000,50000,55000,1.2],14112:[500000,250000,250000,1.4],14201:[10000,6000,1000,1.5],14202:[7500,12500,5000,1.5],14203:[15000,10000,5000,1.5],14204:[20000,15000,7500,1.5],14205:[25000,20000,10000,1.5],14206:[50000,50000,20000,1.3],14207:[70000,40000,20000,1.5],14208:[80000,50000,20000,1.2],14209:[320000,240000,100000,1.5],14210:[85000,40000,35000,1.2],14211:[120000,30000,25000,1.5],14212:[100000,40000,30000,1.5],14213:[200000,100000,100000,1.5],14214:[160000,120000,50000,1.5],14215:[240000,120000,120000,1.5],14216:[320000,240000,100000,1.5],14217:[500000,300000,200000,1.5],14218:[300000,180000,120000,1.7]};
  const MISSILES = { 502: [8000, 0, 2000], 503: [12500, 2500, 10000] };
  const lvCost = (id, n) => {
    const c = UPG[id]; n = +n || 0; if (!c || n <= 0) return 0;
    const lf = id > 10000; let t = 0;
    for (let L = 1; L <= n; L++) { const m = Math.pow(c[3], L - 1) * (lf ? L : 1); t += Math.trunc(c[0] * m) + Math.trunc(c[1] * m) + Math.trunc(c[2] * m); }
    return t;
  };
  const unitCost = (id) => { const u = C.UNITS[id]; return u ? u[1] + u[2] + u[3] : MISSILES[id] ? MISSILES[id][0] + MISSILES[id][1] + MISSILES[id][2] : 0; };
  const RESEARCH = [106, 108, 109, 110, 111, 113, 114, 115, 117, 118, 120, 121, 122, 123, 124, 199];
  const DEFENCES = [401, 402, 403, 404, 405, 406, 407, 408, 502, 503];
  const CATS = [['mines', 'Mines', '#ff9600'], ['energy', 'Énergie', '#e8d14a'], ['buildings', 'Bâtiments', '#6f9fc8'], ['lfBuildings', 'Bâtiments FDV', '#2dd4bf'], ['lfResearch', 'Recherches FDV', '#5eead4'], ['research', 'Recherche', '#a78bfa'],
    ['orion', 'Orion (scanner, centre de contrôle)', '#c9a227'], ['fleet', 'Flotte', '#e2453c'], ['defense', 'Défense', '#99cc00'], ['moons', 'Lunes', '#9aa4bd']];
  function infoCompte() {
    const e = state.empire[host];
    if (!e || !e.levels) return null;
    loadOfficial();
    const tot = { mines: 0, energy: 0, buildings: 0, lfBuildings: 0, lfResearch: 0, research: 0, orion: 0, fleet: 0, defense: 0, moons: 0 };
    const rows = [];
    let research = null, lfLv = 0, docked = 0;
    for (const key in e.levels) {
      const lv = e.levels[key], moon = /L$/.test(key);
      const r = { key, coords: key.replace(/L$/, ''), moon, name: '', mines: 0, energy: 0, buildings: 0, lifeforms: 0, lfBuildings: 0, lfResearch: 0, orion: 0, fleet: 0, defense: 0 };
      const p = e.planets.find((x) => x.coords === r.coords); r.name = moon ? 'lune' : (p && p.name) || '';
      for (const id in lv) {
        const n = +lv[id], i = +id;
        if (!n) continue;
        if (i <= 3) r.mines += lvCost(i, n);
        else if (i === 4 || i === 12) r.energy += lvCost(i, n);
        else if (i >= 45 && i <= 52) r.orion += lvCost(i, n);   // Scanner d'anomalies interstellaires et centre de contrôle (Orion)
        else if (i < 100) r.buildings += lvCost(i, n);
        else if (i > 10000) { const v = lvCost(i, n); r.lifeforms += v; if (i % 1000 >= 200) r.lfResearch += v; else r.lfBuildings += v; lfLv += n; }   // 1x1xx bâtiments, 1x2xx recherches
        else if (DEFENCES.includes(i)) r.defense += n * unitCost(i);
        else if (i >= 202 && i <= 219) { const v = n * unitCost(i); r.fleet += v; docked += v; }
        if (RESEARCH.includes(i) && !research) research = lv;
      }
      if (moon) tot.moons += r.buildings + r.energy; else { tot.mines += r.mines; tot.energy += r.energy; tot.buildings += r.buildings; }
      tot.lfBuildings += r.lfBuildings; tot.lfResearch += r.lfResearch; tot.orion += r.orion; tot.defense += r.defense;
      rows.push(r);
    }
    if (research) for (const id of RESEARCH) tot.research += lvCost(id, research[id]);
    for (const k in tot) tot[k] /= 1000;   // points = ressources dépensées / 1000
    docked /= 1000;
    rows.forEach((r) => { ['mines', 'energy', 'buildings', 'lifeforms', 'lfBuildings', 'lfResearch', 'orion', 'fleet', 'defense'].forEach((k) => { r[k] /= 1000; }); r.total = r.mines + r.energy + r.buildings + r.lifeforms + r.orion + r.fleet + r.defense; });
    rows.sort((a, b) => a.coords.localeCompare(b.coords, 'fr', { numeric: true }) || (a.moon - b.moon));
    // Flotte : points officiels − tout le reste (comme InfoCompte) ; à défaut, la flotte à quai lue sur la page Empire
    // Points officiels : ceux lus dans le jeu (vue générale) s'ils datent de moins de 24 h, sinon ceux de l'API publique via le site
    const gs = (state.myScore || {})[host];
    const offApi = officialScores && !officialScores.loading && officialScores.total ? +officialScores.total.points : null;
    const off = gs && gs.points > 0 && Date.now() - gs.at < 86400e3 ? gs.points : offApi;
    const rest = tot.mines + tot.energy + tot.buildings + tot.lfBuildings + tot.lfResearch + tot.research + tot.orion + tot.defense + tot.moons;
    const fleetFromOfficial = off != null && off > 0;
    tot.fleet = fleetFromOfficial ? Math.max(0, off - rest) : docked;
    const total = fleetFromOfficial ? off : rest + tot.fleet;
    const hasPlanets = rows.some((r) => !r.moon), hasMoons = rows.some((r) => r.moon);
    return { tot, total, rows, lfLevels: lfLv, at: e.imperiumAt, docked, fleetFromOfficial, official: off,
      indestructible: total - tot.moons - tot.fleet - tot.defense,
      missing: !hasPlanets ? 'planets' : (!hasMoons && e.planets.some((x) => x.moon)) ? 'moons' : null };
  }
  function donut(parts, size) {
    const sum = parts.reduce((a, p) => a + p[1], 0) || 1, r = size / 2 - 6, c = 2 * Math.PI * r;
    let off = 0;
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('width', size); svg.setAttribute('height', size); svg.setAttribute('viewBox', '0 0 ' + size + ' ' + size);
    for (const [, v, col, label] of parts) {
      if (!v) continue;
      const ci = document.createElementNS(NS, 'circle');
      ci.setAttribute('cx', size / 2); ci.setAttribute('cy', size / 2); ci.setAttribute('r', r); ci.setAttribute('fill', 'none'); ci.setAttribute('stroke', col); ci.setAttribute('stroke-width', '10');
      ci.setAttribute('stroke-dasharray', (v / sum * c) + ' ' + c); ci.setAttribute('stroke-dashoffset', -off); ci.setAttribute('transform', 'rotate(-90 ' + size / 2 + ' ' + size / 2 + ')');
      const t = document.createElementNS(NS, 'title'); t.textContent = label + ' : ' + Math.round(v / sum * 100) + ' %'; ci.appendChild(t);
      svg.appendChild(ci); off += v / sum * c;
    }
    return svg;
  }
  /** Points du joueur affichés par le jeu (vue générale, « 709.123.456 (Place 12 sur 4.321) ») : plus frais que l'API publique. */
  function readMyScore() {
    const el = document.querySelector('#scoreContentField, #highscoreContentField');
    if (!el) return;
    const m = /^\s*([\d.,\s\u00a0\u202f]+)/.exec(el.textContent || '');
    const pts = m ? +m[1].replace(/[^\d]/g, '') : 0;
    if (!pts) return;
    const cur = (state.myScore || {})[host];
    if (cur && cur.points === pts && Date.now() - cur.at < 600e3) return;
    state.myScore = Object.assign({}, state.myScore, { [host]: { points: pts, at: Date.now() } });
    api.storage.local.set({ myScore: state.myScore });
  }
  function loadOfficial() {
    if (officialScores) return;
    officialScores = { loading: true };
    const c = meta('ogame-planet-coordinates');
    if (!c) return;
    try {
      api.runtime.sendMessage({ type: 'api', path: '/api/v1/planetes-joueur?host=' + encodeURIComponent(host) + '&c=' + encodeURIComponent(c) }, (r) => {
        void api.runtime.lastError;
        officialScores = r && r.ok && r.data && r.data.player ? r.data.player.scores || {} : {};
        renderAll();
      });
    } catch (e) { officialScores = {}; }
  }

  /** InfoCompte en image (PNG) : camembert, catégories, total, indestructibles, progression ; pour Discord ou le forum. */
  function icCanvas(I, prev) {
    const W = 880, H = 470, k = 2;
    const cv = document.createElement('canvas'); cv.width = W * k; cv.height = H * k;
    const g = cv.getContext('2d'); g.scale(k, k);
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#141c26'); bg.addColorStop(1, '#0a0f15');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.fillStyle = '#ff9600'; g.fillRect(0, 0, W, 4);
    const font = (w, sz) => { g.font = w + ' ' + sz + 'px Verdana, Arial, sans-serif'; };
    font('700', 22); g.fillStyle = '#e8ecf6'; g.fillText('InfoCompte', 28, 44);
    const who = [meta('ogame-player-name'), meta('ogame-universe-name') || location.host.split('.')[0], new Date().toLocaleDateString('fr-FR')].filter(Boolean).join(' · ');
    font('400', 13); g.fillStyle = '#7f8fa1'; g.fillText(who, 28, 66);
    font('700', 26); g.fillStyle = '#ff9600'; g.textAlign = 'right'; g.fillText(short(Math.round(I.total)) + ' pts', W - 28, 46);
    font('400', 12); g.fillStyle = '#7f8fa1'; g.fillText('dont ' + short(Math.round(I.indestructible)) + ' indestructibles', W - 28, 66); g.textAlign = 'left';
    // Camembert
    const cx = 150, cy = 240, R = 110, r0 = 66;
    let a = -Math.PI / 2;
    CATS.forEach(([key, , col]) => { const v = I.tot[key] / (I.total || 1); if (!v) return; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, R, a, a + v * 2 * Math.PI); g.closePath(); g.fillStyle = col; g.fill(); a += v * 2 * Math.PI; });
    g.beginPath(); g.arc(cx, cy, r0, 0, 2 * Math.PI); g.fillStyle = '#10161f'; g.fill();
    font('700', 18); g.fillStyle = '#e8ecf6'; g.textAlign = 'center'; g.fillText(short(Math.round(I.total)), cx, cy + 2);
    font('400', 11); g.fillStyle = '#7f8fa1'; g.fillText('points', cx, cy + 20); g.textAlign = 'left';
    // Catégories
    let y = 112;
    const x0 = 300;
    font('700', 11); g.fillStyle = '#6f9fc8';
    g.fillText('CATÉGORIE', x0, y); g.textAlign = 'right'; g.fillText('POINTS', x0 + 300, y); g.fillText('PART', x0 + 380, y); if (prev) g.fillText('DEPUIS ' + new Date(prev.t).toLocaleDateString('fr-FR'), W - 28, y); g.textAlign = 'left';
    y += 12;
    CATS.forEach(([key, label, col]) => {
      y += 30;
      g.fillStyle = 'rgba(127,143,161,.12)'; g.fillRect(x0, y + 9, W - 28 - x0, 1);
      g.fillStyle = col; g.fillRect(x0, y - 11, 12, 12);
      font('400', 15); g.fillStyle = '#cfd8e2'; g.fillText(label, x0 + 22, y);
      g.textAlign = 'right'; font('700', 15); g.fillStyle = '#ffffff'; g.fillText(short(Math.round(I.tot[key])), x0 + 300, y);
      font('400', 13); g.fillStyle = '#7f8fa1'; g.fillText((I.total ? (Math.round(I.tot[key] / I.total * 1000) / 10) : 0).toString().replace('.', ',') + ' %', x0 + 380, y);
      if (prev) { const d = I.tot[key] - (prev.tot[key] || 0); if (Math.abs(d) >= 1) { g.fillStyle = d > 0 ? '#99cc00' : '#e2453c'; g.fillText((d > 0 ? '+' : '−') + short(Math.abs(Math.round(d))), W - 28, y); } }
      g.textAlign = 'left';
    });
    font('400', 11); g.fillStyle = '#5d6b7a'; g.fillText('Radar Galactique · radargalactique.com · points recalculés d\'après la page Empire (1 point = 1 000 ressources)', 28, H - 18);
    return cv;
  }
  /** Liste de constructions : par planète, coût, ce qui manque sur la planète (dernier relevé), fait ou non, lien vers la fiche. */
  function buildTab() {
    const all = state.buildList || {}, list = (all[host] || []).slice();
    const e = state.empire[host] || {}, acc = (state.account[host] || {}).tech || {};
    const lvNow = (x) => x.research ? (acc[x.id] != null ? +acc[x.id] : null) : (((e.levels || {})[x.coords + (x.moon ? 'L' : '')] || {})[x.id]);
    const save = (l) => { all[host] = l; api.storage.local.set({ buildList: all }); };
    const groups = {};
    list.forEach((x) => { const k = x.research ? 'Recherches' : (x.moon ? '☾ ' : '') + (x.pname || '') + ' [' + x.coords + ']'; (groups[k] = groups[k] || []).push(x); });
    const rows = [];
    Object.keys(groups).sort((a, b) => a === 'Recherches' ? 1 : b === 'Recherches' ? -1 : a.localeCompare(b)).forEach((g) => {
      const items = groups[g];
      const first = items[0], have = first.research ? null : (e.seen || {})[first.coords + (first.moon ? 'L' : '')];
      rows.push(h('tr', { class: 'grp' }, h('th', { colspan: '6', style: 'text-align:left' }, g, have ? h('span', { class: 'muted small', style: 'font-weight:400' }, '  · à quai ' + short(have.metal) + ' / ' + short(have.crystal) + ' / ' + short(have.deuterium)) : null)));
      let left = have ? { metal: have.metal, crystal: have.crystal, deuterium: have.deuterium } : null;
      items.forEach((x) => {
        const lv = lvNow(x), done = lv != null && lv >= x.to;
        let miss = null;
        if (left && !done) { miss = 0; for (const k of ['metal', 'crystal', 'deuterium']) { const m = Math.max(0, x.cost[k] - left[k]); miss += m; left[k] = Math.max(0, left[k] - x.cost[k]); } }
        const url = '?page=ingame&component=' + encodeURIComponent(x.comp) + (x.pid ? '&cp=' + encodeURIComponent(x.pid) : '') + '&openTech=' + x.id;
        rows.push(h('tr', { style: done ? 'opacity:.55' : '' },
          h('td', {}, h('a', { href: url, title: 'Ouvrir la fiche dans le jeu', style: 'color:var(--txt, #cfe3f2);text-decoration:none;border-bottom:1px dotted currentColor' }, x.name)),
          h('td', { class: 'num' }, x.from === x.to ? String(x.to) : x.from + '→' + x.to, lv != null ? h('span', { class: 'muted small' }, ' (' + lv + ')') : null),
          h('td', { class: 'num', title: 'Métal ' + short(x.cost.metal) + ' · cristal ' + short(x.cost.crystal) + ' · deutérium ' + short(x.cost.deuterium) }, short(x.cost.metal + x.cost.crystal + x.cost.deuterium)),
          h('td', { class: 'num ' + (done ? 'up' : miss ? 'down' : miss === 0 ? 'up' : 'muted') }, done ? '✓ fait' : miss == null ? '—' : miss ? '−' + short(miss) : '✓ dispo'),
          h('td', {}, h('button', { title: 'Retirer de la liste', onclick: () => save(list.filter((y) => y !== x)) }, '✕'))));
      });
    });
    const doneN = list.filter((x) => { const lv = lvNow(x); return lv != null && lv >= x.to; }).length;
    return [h('div', { class: 'table-wrap' }, h('table', { class: 'grid' },
      h('thead', {}, h('tr', {}, h('th', {}, 'Construction'), h('th', { class: 'num' }, 'Niveau'), h('th', { class: 'num' }, 'Coût'), h('th', { class: 'num', title: 'D\'après les ressources à quai du dernier relevé, dans l\'ordre de la liste' }, 'Manque'), h('th', {}, ''))),
      h('tbody', {}, rows))),
      h('div', { class: 'filters', style: 'justify-content:space-between' },
        h('span', { class: 'hint' }, 'Ajoute avec ＋ dans la fiche d\'un bâtiment ou d\'une recherche. Les niveaux faits se lisent sur la page Empire et les recherches.'),
        doneN ? h('button', { onclick: () => save(list.filter((x) => { const lv = lvNow(x); return !(lv != null && lv >= x.to); })) }, 'Retirer les ' + doneN + ' faites') : null)];
  }
  function infoCompteTab() {
    const I = infoCompte();
    const open = h('a', { class: 'btnlike', href: location.origin + '/game/index.php?page=standalone&component=empire', target: '_blank' }, I ? 'Relire la page Empire' : 'Ouvrir la page Empire');
    if (!I) return h('div', { style: 'display:grid;gap:6px' }, h('span', { class: 'hint' }, 'Ouvre la page Empire du jeu : tous les niveaux, vaisseaux et défenses de tes planètes et lunes sont lus d\'un coup, et tes points sont recalculés catégorie par catégorie.'), h('div', {}, open));
    loadOfficial();
    const pts = (n) => short(Math.round(n));
    const pct = (n) => (I.total ? Math.round(n / I.total * 1000) / 10 : 0).toString().replace('.', ',') + ' %';
    // Progression : dernier relevé de plus de 20 h
    const hist = (state.icHist || {})[host] || [];
    const prev = hist.slice().reverse().find((x) => Date.now() - x.t > 20 * 3600e3) || null;
    const delta = (k) => { if (!prev) return null; const d = (k === 'total' ? I.total : I.tot[k]) - (k === 'total' ? prev.total : prev.tot[k] || 0); return Math.abs(d) < 1 ? null : h('span', { class: d > 0 ? 'up' : 'down' }, (d > 0 ? '+' : '−') + short(Math.abs(Math.round(d)))); };
    const off = I.official;
    const cats = h('tbody', {}, CATS.map(([k, l, col]) => h('tr', {},
      h('td', {}, h('span', { style: 'display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:5px;background:' + col }), l),
      h('td', { class: 'num' }, h('b', {}, pts(I.tot[k]))), h('td', { class: 'num muted' }, pct(I.tot[k])), h('td', { class: 'num small' }, delta(k)))),
      h('tr', {}, h('td', {}, h('b', {}, I.fleetFromOfficial ? 'Total (officiel)' : 'Total calculé')), h('td', { class: 'num' }, h('b', {}, pts(I.total))), h('td', {}), h('td', { class: 'num small' }, delta('total'))),
      h('tr', {}, h('td', { class: 'muted' }, 'Indestructibles'), h('td', { class: 'num muted' }, pts(I.indestructible)), h('td', { class: 'num muted' }, pct(I.indestructible)), h('td', {})),
      h('tr', {}, h('td', { class: 'muted small', colspan: '4', style: 'white-space:normal' }, I.fleetFromOfficial
        ? 'Flotte = points officiels − tout le reste (vaisseaux à quai et en vol, comme InfoCompte). À quai sur la page Empire : ' + pts(I.docked) + '.'
        : 'Points officiels pas encore connus : la flotte comptée est celle à quai sur la page Empire, sans les flottes en vol.')));
    const per = h('tbody', {}, I.rows.map((r) => h('tr', {},
      h('td', {}, h('span', { class: 'coords' }, r.coords + (r.moon ? ' L' : '')), ' ', h('span', { class: 'muted small' }, r.name)),
      h('td', { class: 'num' }, r.moon ? '' : pts(r.mines)), h('td', { class: 'num' }, pts(r.buildings + r.energy)), h('td', { class: 'num' }, r.moon ? '' : pts(r.lifeforms)), h('td', { class: 'num' }, pts(r.defense)), h('td', { class: 'num', title: 'Vaisseaux à quai' }, pts(r.fleet)), h('td', { class: 'num' }, h('b', {}, pts(r.total))))));
    const bb = () => {
      const lines = ['[b]InfoCompte · ' + (meta('ogame-player-name') || '') + '[/b] (' + new Date().toLocaleDateString('fr-FR') + ')'];
      CATS.forEach(([k, l, col]) => lines.push('[color=' + col + ']' + l + '[/color] : [b]' + Math.round(I.tot[k]).toLocaleString('fr-FR') + '[/b] (' + pct(I.tot[k]) + ')'));
      lines.push('[b]Total : ' + Math.round(I.total).toLocaleString('fr-FR') + '[/b] · indestructibles ' + Math.round(I.indestructible).toLocaleString('fr-FR'), '[size=9]Radar Galactique · radargalactique.com[/size]');
      return lines.join('\n');
    };
    const copied = h('span', { class: 'small muted' });
    const empUrl = (t) => location.origin + '/game/index.php?page=standalone&component=empire' + (t ? '&planetType=1' : '');
    return h('div', { style: 'display:grid;gap:8px' },
      I.missing ? h('div', { class: 'small', style: 'border:1px solid var(--amber);border-radius:4px;padding:6px 8px;background:rgba(255,150,0,.08)' },
        I.missing === 'planets' ? 'Seules tes lunes sont relevées : la page Empire montre planètes et lunes séparément. ' : 'Tes lunes ne sont pas encore relevées. ',
        h('a', { class: 'btnlike primary', href: empUrl(I.missing === 'moons'), target: '_blank' }, I.missing === 'planets' ? 'Ouvrir la vue des planètes' : 'Ouvrir la vue des lunes')) : null,
      h('div', { style: 'display:flex;gap:14px;align-items:center;flex-wrap:wrap' },
        donut(CATS.map(([k, l, col]) => [k, I.tot[k], col, l]), 96),
        h('table', { style: 'width:auto;min-width:280px;flex:1' }, cats)),
      h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Planète'), h('th', { class: 'num' }, 'Mines'), h('th', { class: 'num' }, 'Bâtiments'), h('th', { class: 'num' }, 'Formes de vie'), h('th', { class: 'num' }, 'Défense'), h('th', { class: 'num' }, 'À quai'), h('th', { class: 'num' }, 'Total'))), per)),
      h('div', { class: 'filters' },
        h('button', { title: 'Image PNG à coller dans Discord ou un forum', onclick: () => {
          const cv = icCanvas(I, prev);
          cv.toBlob((b) => {
            const done = () => { copied.textContent = '✓ image copiée : colle-la dans Discord'; };
            try { navigator.clipboard.write([new ClipboardItem({ 'image/png': b })]).then(done, () => dl(b)); } catch (e) { dl(b); }
          }, 'image/png');
          const dl = (b) => { const a = h('a', { href: URL.createObjectURL(b), download: 'infocompte-' + new Date().toISOString().slice(0, 10) + '.png' }); document.body.appendChild(a); a.click(); a.remove(); copied.textContent = '✓ image enregistrée'; };
        } }, '🖼 Copier l\'image'),
        h('button', { onclick: () => { icCanvas(I, prev).toBlob((b) => { const a = h('a', { href: URL.createObjectURL(b), download: 'infocompte-' + new Date().toISOString().slice(0, 10) + '.png' }); document.body.appendChild(a); a.click(); a.remove(); copied.textContent = '✓ image enregistrée'; }, 'image/png'); } }, 'Télécharger l\'image'),
        h('button', { onclick: () => { navigator.clipboard.writeText(bb()).then(() => { copied.textContent = '✓ copié pour le forum'; }); } }, 'Copier pour le forum'),
        h('button', { onclick: () => { const H = Object.assign({}, state.icHist); const l = (H[host] || []).filter((x) => Date.now() - x.t > 3600e3); l.push({ t: Date.now(), tot: I.tot, total: I.total }); H[host] = l.slice(-60); api.storage.local.set({ infoCompteHist: H }); copied.textContent = '✓ relevé gardé pour la progression'; } }, 'Garder ce relevé'),
        open, copied),
      h('span', { class: 'hint' }, 'Points recalculés d\'après la page Empire, vues Planètes et Lunes (relevée ' + (I.at ? rel(I.at) : '—') + ') : 1 point = 1 000 ressources dépensées. Flotte : vaisseaux à quai seulement. Formes de vie : pas encore chiffrées.' + (prev ? ' Progression depuis le ' + new Date(prev.t).toLocaleDateString('fr-FR') + '.' : ' La progression s\'affichera à partir d\'un relevé gardé de plus de 20 h.')));
  }

  // ------------------------------------------------------------ Encadrés dans les pages du jeu
  const boxes = {};          // id → { host, open }
  const comp = () => { const m = /[?&]component=([a-z]+)/i.exec(location.search) || /[?&]page=([a-z]+)/i.exec(location.search); return m ? m[1].toLowerCase() : ''; };
  /** Un encadré repliable, isolé du style du jeu, placé avant (ou dans) l'élément donné. */
  function box(id, anchor, mode, title, right, body) {
    let b = boxes[id];
    if (!anchor) { if (b && b.host) { b.host.remove(); b.host = null; } return; }
    if (!b) b = boxes[id] = { host: null, open: (state.ui.openBoxes || {})[id] === true };
    const placed = b.host && b.host.isConnected && (mode === 'prepend' ? b.host.parentElement === anchor : mode === 'after' ? b.host.previousElementSibling === anchor : b.host.nextElementSibling === anchor);
    if (!placed) {
      if (b.host) b.host.remove();
      b.host = h('div', { id: 'radar-' + id });
      b.host.attachShadow({ mode: 'open' });
      if (mode === 'prepend') anchor.prepend(b.host); else if (mode === 'after') anchor.after(b.host); else anchor.parentElement.insertBefore(b.host, anchor);
    }
    const det = h('details', { class: 'inline' });
    det.open = b.open;
    det.addEventListener('toggle', () => { b.open = det.open; const o = Object.assign({}, state.ui.openBoxes || {}, { [id]: det.open }); state.ui = Object.assign({}, state.ui, { openBoxes: o }); api.storage.local.set({ inPageUI: state.ui }); });
    // Le contenu n'est construit qu'une fois l'encadré ouvert : fermé, ce n'est qu'une ligne.
    const ib = h('div', { class: 'ib' });
    if (det.open) ib.append(...[].concat(body()).filter(Boolean));
    det.addEventListener('toggle', () => { if (det.open && !ib.childNodes.length) ib.append(...[].concat(body()).filter(Boolean)); });
    det.append(h('summary', {}, h('strong', {}, title), typeof right === 'string' ? h('span', { class: 'kpi' }, right) : right || ''), ib);
    b.host.shadowRoot.replaceChildren(h('style', {}, CSS), h('div', { class: 't', 'data-theme': state.theme }, det));
  }
  /** « 12 cibles · 45 M à piller » : les chiffres en gras dans la ligne de titre d'un encadré. */
  const kpi = (...parts) => h('span', { class: 'kpi' }, parts.filter((x) => x != null && x !== '').map((x, i) => [i ? ' · ' : '', Array.isArray(x) ? [h('b', {}, String(x[0])), ' ' + x[1]] : x]).flat());
  function renderViews() {
    // Messagerie, onglet Espionnage : tableau des cibles
    // Le tableau « Cibles » ne s'affiche pas avec les lignes enrichies (spy.rows) : il ferait doublon
    const sp = viewOn('inline') && !viewOn('spy.rows') && window.RadarParse ? window.RadarParse.spyReportsInPage() : [];
    const msg = sp.length && sp[0].el && sp[0].el.closest('[data-msg-id]');
    const { list: l } = rows();
    const nude = l.filter(({ r }) => r.fleet === 0 && r.defense === 0).length;
    box('inline', msg && msg.parentElement, 'before', 'Cibles', kpi([l.length, 'cible' + (l.length > 1 ? 's' : '')], [short(l.reduce((x, y) => x + y.loot, 0)), 'à piller'], nude ? [nude, 'à nu'] : null),
      () => [breakdown(), filtersBar(), table(60), importBox(),
        l.length ? h('div', { style: 'display:flex;justify-content:flex-end' }, h('button', { title: 'Retire toutes les cibles de cet univers du tableau Radar (les messages du jeu ne sont pas touchés)', onclick: async (e) => {
          // Confirmation sans boîte du navigateur : un second clic dans les 4 s
          const b = e.currentTarget;
          if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = 'Confirmer : retirer les ' + l.length + ' cibles ?'; b.style.borderColor = 'var(--bad)'; setTimeout(() => { delete b.dataset.armed; b.textContent = 'Retirer toutes les cibles'; b.style.borderColor = ''; }, 4000); return; }
          const { spyTable: t = {} } = await api.storage.local.get('spyTable'); (t[host] || []).forEach((x) => { x.hidden = true; }); await api.storage.local.set({ spyTable: t });
        } }, 'Retirer toutes les cibles')) : null]);
    // Messagerie, expéditions : bilan
    const P = window.RadarParse;
    const ex = viewOn('expe') && P && [...document.querySelectorAll('[data-msg-id]')].find((el) => P.expeditionFromText(el.innerText || el.textContent || ''));
    let expeKpi = '';
    if (ex) { const since = Date.now() - 7 * 86400e3; const j = state.journal.filter((x) => x.host === host && x.at * 1000 >= since); const tot = j.reduce((a, x) => a + (x.data.metal || 0) + (x.data.crystal || 0) + (x.data.deuterium || 0), 0); expeKpi = kpi([j.length, 'en 7 j'], [short(tot), 'rapportés']); }
    box('expe', ex && ex.parentElement, 'before', 'Expéditions', expeKpi, () => expeTab());
    // Vue d'ensemble : empire
    const ov = viewOn('empire') && comp() === 'overview' && document.querySelector('#overviewcomponent, #inhalt, #middle .content, #middle');
    let empKpi = '';
    const e = state.empire[host];
    if (ov && e) { let t = 0, pr = 0; for (const k in e.seen || {}) { const d = e.seen[k]; t += (d.metal || 0) + (d.crystal || 0) + (d.deuterium || 0); if (d.prod) pr += (d.prod.metal + d.prod.crystal + d.prod.deuterium) * 24; } empKpi = kpi([e.planets.length, 'planètes'], [short(t), 'à quai'], pr ? ['+' + short(pr), 'par jour'] : null); }
    box('empire', ov, 'prepend', 'Empire', empKpi, () => empireTab());
    if (ov) readMyScore();
    const ic = viewOn('infocompte') && ov ? infoCompte() : null;
    // Envoi au site (réglage « icSync », coupé par défaut) : seulement une fois les points officiels connus
    if (ic && ic.fleetFromOfficial) send('infoCompte', { host, pid: meta('ogame-player-id'), at: e && e.imperiumAt ? e.imperiumAt : Date.now(),
      total: ic.total, official: ic.official, indestructible: ic.indestructible, tot: ic.tot, docked: ic.docked,
      rows: ic.rows.map((r) => ({ coords: r.coords, moon: r.moon, name: r.name, mines: r.mines, energy: r.energy, buildings: r.buildings, lfBuildings: r.lfBuildings, lfResearch: r.lfResearch, orion: r.orion, defense: r.defense, fleet: r.fleet })) });
    const ovAnchor = ov && boxes.empire && boxes.empire.host;
    box('infocompte', viewOn('infocompte') && ovAnchor ? ovAnchor : null, 'after', 'InfoCompte', ic ? kpi([short(Math.round(ic.total)), 'points calculés'], [short(Math.round(ic.indestructible)), 'indestructibles']) : kpi('ouvre la page Empire du jeu'), () => infoCompteTab());
    // Vue d'ensemble : liste de constructions
    const bl = (state.buildList || {})[host] || [];
    const blAnchor = ov && ((boxes.infocompte && boxes.infocompte.host && boxes.infocompte.host.isConnected && boxes.infocompte.host) || ovAnchor);
    const blTot = bl.reduce((a, x) => a + x.cost.metal + x.cost.crystal + x.cost.deuterium, 0);
    box('buildlist', viewOn('buildlist') && bl.length && blAnchor ? blAnchor : null, 'after', 'Constructions prévues', kpi([bl.length, 'à faire'], [short(blTot), 'au total']), () => buildTab());
    // Galaxie : changements et balayage
        const nd = ((state.mapDiffs || {})[host] || []).length;
    const an = anomList(), anP = an.filter((x) => x.pvp).length;
    box('galaxy', (viewOn('galaxy') || viewOn('gx.anomalies')) && comp() === 'galaxy' ? document.querySelector('#galaxyContent, #galaxytable, .galaxyTable') : null, 'after', 'Radar · Galaxie',
      kpi([an.length, 'anomalie' + (an.length > 1 ? 's' : '')], anP ? [anP, 'PvP'] : null, state.mapCompare ? [nd, 'changement' + (nd > 1 ? 's' : '')] : null), () => galaxyTab());
  }

  let t = null;
  function renderAll() { wrap.dataset.theme = state.theme; renderDrawer(); renderViews(); }
  const later = () => { clearTimeout(t); t = setTimeout(renderAll, 250); };
  api.storage.local.get(['spyTable', 'spyFilters', /*@strict-remove*/'alertSettings', /*@strict-end*/'panelTheme', 'inPageUI', 'empire', 'journal', /*@strict-remove*/'fleetReminders', /*@strict-end*/'myAccount', 'mapCompare', 'mapDiffs', 'infoCompteHist', 'myScore', 'buildList', 'anomalyDir', 'updateAvail', 'updateCheck', 'onboarded', 'anomalyShared', 'noSpy', 'noSpyShared', 'phalanxLv', 'enemyPhalanx'], (s) => {
    s = s || {};
    state.enemyPhx = s.enemyPhalanx || {};
    state.phalanx = s.phalanxLv || {};
    state.anomShared = s.anomalyShared || null; state.noSpy = s.noSpy || {}; state.noSpyShared = s.noSpyShared || null;
    state.update = freshUpdate(s.updateAvail); state.updateCheck = globalThis.RadarFlavor && globalThis.RadarFlavor.alerts === false ? !!s.updateCheck : s.updateCheck !== false;
    if (!s.onboarded) setTimeout(openWelcome, 600);
    state.anoms = s.anomalyDir || {};
    state.icHist = s.infoCompteHist || {};
    state.myScore = s.myScore || {};
    state.buildList = s.buildList || {};
    state.mapCompare = !!s.mapCompare; state.mapDiffs = s.mapDiffs || {};
    state.account = s.myAccount || {};
    // Fusion : une donnée arrivée entre-temps par onChanged ne doit pas être écrasée par une lecture plus ancienne.
    state.empire = Object.assign({}, s.empire || {}, state.empire); state.journal = s.journal || state.journal;
    // @strict-remove
    if (s.fleetReminders) state.reminders = Object.assign(state.reminders, s.fleetReminders);
    // @strict-end
    state.spyTable = Object.assign({}, s.spyTable || {}, state.spyTable);
    if (s.spyFilters) state.filters = Object.assign(state.filters, s.spyFilters);
    // @strict-remove
    if (s.alertSettings) state.alertSettings = Object.assign(state.alertSettings, s.alertSettings);
    // @strict-end
    state.theme = s.panelTheme || 'radar';
    if (s.inPageUI) state.ui = Object.assign(state.ui, s.inPageUI);
    renderAll();
  });
  api.storage.onChanged.addListener((ch) => {
    if (ch.spyTable) state.spyTable = ch.spyTable.newValue || {};
    if (ch.spyFilters) state.filters = Object.assign(state.filters, ch.spyFilters.newValue || {});
    // @strict-remove
    if (ch.alertSettings) state.alertSettings = Object.assign(state.alertSettings, ch.alertSettings.newValue || {});
    // @strict-end
    if (ch.panelTheme) state.theme = ch.panelTheme.newValue || 'radar';
    if (ch.inPageUI) state.ui = Object.assign(state.ui, ch.inPageUI.newValue || {});
    if (ch.raidSettings) setTimeout(later, 50);
    if (ch.empire) state.empire = ch.empire.newValue || {};
    if (ch.myAccount) state.account = ch.myAccount.newValue || {};
    if (ch.mapCompare) state.mapCompare = !!ch.mapCompare.newValue;
    if (ch.mapDiffs) state.mapDiffs = ch.mapDiffs.newValue || {};
    if (ch.anomalyDir) state.anoms = ch.anomalyDir.newValue || {};
    if (ch.updateAvail) state.update = freshUpdate(ch.updateAvail.newValue);
    if (ch.anomalyShared) state.anomShared = ch.anomalyShared.newValue || null;
    if (ch.noSpy) state.noSpy = ch.noSpy.newValue || {};
    if (ch.phalanxLv) state.phalanx = ch.phalanxLv.newValue || {};
    if (ch.enemyPhalanx) state.enemyPhx = ch.enemyPhalanx.newValue || {};
    if (ch.spyTable) setTimeout(savePhx, 0);
    if (ch.noSpyShared) state.noSpyShared = ch.noSpyShared.newValue || null;
    if (ch.updateCheck) state.updateCheck = globalThis.RadarFlavor && globalThis.RadarFlavor.alerts === false ? !!ch.updateCheck.newValue : ch.updateCheck.newValue !== false;
    if (ch.infoCompteHist) state.icHist = ch.infoCompteHist.newValue || {};
    if (ch.buildList) state.buildList = ch.buildList.newValue || {};
    if (ch.journal) state.journal = ch.journal.newValue || [];
    // @strict-remove
    if (ch.fleetReminders) state.reminders = Object.assign(state.reminders, ch.fleetReminders.newValue || {});
    // @strict-end
    // Changements techniques fréquents (relectures, verrous, états) : le panneau n'est pas redessiné, il ne saute pas
    const QUIET = ['orionPollAt', 'orionPollState', 'anomPollAt', 'anomPollSys', 'anomPollState', 'anomWatchState', 'gxSent', 'context', 'contextAt', 'alertLog', 'orionThreats', 'anomalies', 'anomalyDir', 'activityLog', 'journalQueue',
      'dfPollAt', 'dfPollState', 'dfWatch', 'dfLog', 'phalLog', 'debrisSeen', 'recyclerCap', 'galaxySeen', 'mapCache', 'fleetRecent', 'fleetHistory', 'fleetLastMission', 'shipSpeed', 'shipCargo', 'orionLiProd', 'radarEvSeen', 'gxSyncState', 'planetsSyncState', 'icSyncState'];
    if (Object.keys(ch).every((k) => QUIET.includes(k))) return;
    // Réglage changé par l'utilisateur dans la fenêtre : affiché tout de suite ; autre mise à jour : pas pendant qu'il s'en sert
    if (open && hoverModal && !(ch.inPageUI && Date.now() - userSet < 2000) && !ch.alertSettings && !ch.panelTheme) { pendingRender = true; return; }
    later();
  });
  // La messagerie se charge par morceaux : on replace le tableau quand des rapports apparaissent.
  new MutationObserver((muts) => { if (muts.some((m) => [...m.addedNodes].some((n) => n.nodeType === 1 && !/^radar-/.test(n.id || '') && (n.matches('[data-msg-id], .radar-bar, #galaxyContent, .galaxyRow, #overviewcomponent') || (n.querySelector && n.querySelector('[data-msg-id], .galaxyRow')))))) later(); })
    .observe(document.body, { childList: true, subtree: true });
})();
