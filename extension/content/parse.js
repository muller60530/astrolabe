/*
 * Lecture des pages d'OGame, en lecture seule.
 * Le jeu change parfois sa mise en page : chaque lecteur cherche d'abord les balises <meta> officielles,
 * puis le texte visible. En cas d'échec, le panneau propose de coller le texte du rapport.
 */
(function (root) {
  'use strict';

  /** Nombre OGame : « 1.842.000 », « 1,84M », « 912k », « 1.2Md ». */
  function num(s) {
    if (s == null) return 0;
    s = String(s).trim().replace(/\s/g, '');
    const m = /^([\d.,]+)\s*(k|m|mn|md|bn|b)?$/i.exec(s);
    if (!m) return 0;
    let n = m[1];
    const unit = (m[2] || '').toLowerCase();
    if (unit) {
      n = parseFloat(n.replace(/\./g, '').replace(',', '.')) || parseFloat(n) || 0;
      // « 1.84M » : point décimal à l'anglaise
      if (/^\d+\.\d{1,2}$/.test(m[1])) n = parseFloat(m[1]);
      const mult = unit === 'k' ? 1e3 : (unit === 'm' || unit === 'mn') ? 1e6 : 1e9;
      return Math.round(n * mult);
    }
    return parseInt(n.replace(/[.,]/g, ''), 10) || 0;
  }

  function meta(name) {
    const el = document.querySelector('meta[name="' + name + '"]');
    return el ? el.getAttribute('content') : null;
  }

  /** Contexte de la page : univers, joueur, planète active (balises meta du jeu). */
  function context() {
    return {
      host: location.host,
      playerId: meta('ogame-player-id'),
      playerName: meta('ogame-player-name'),
      allianceTag: meta('ogame-alliance-tag'),
      coords: meta('ogame-planet-coordinates'),
      planetName: meta('ogame-planet-name'),
      planetType: meta('ogame-planet-type'),
      fleetSpeedWar: parseInt(meta('ogame-universe-speed-fleet-war') || meta('ogame-universe-speed-fleet') || '0', 10) || null,
      page: new URLSearchParams(location.search).get('page') || ''
    };
  }

  const RES = {
    metal: /(m[ée]tal|metal)\s*:?\s*([\d.,]+\s*(?:k|mn?|md|bn?)?)/i,
    crystal: /(cristal|crystal)\s*:?\s*([\d.,]+\s*(?:k|mn?|md|bn?)?)/i,
    deuterium: /(deut[ée]rium)\s*:?\s*([\d.,]+\s*(?:k|mn?|md|bn?)?)/i
  };

  const SPY_TITLE = /rapport d['’]espionnage|espionage report|spionagebericht|informe de espionaje|rapporto di spionaggio|relat[óo]rio de espionagem/i;

  /**
   * Rapport d'espionnage à partir de son texte visible (copié depuis le jeu ou lu dans la page).
   * @return {null|{coords,moon,player,metal,crystal,deuterium,fleet,defense,activity}}
   */
  function spyReportFromText(text) {
    if (!text) return null;
    const t = String(text).replace(/\u00a0/g, ' ');
    // Seuls les rapports d'espionnage : leur titre le dit. Un transport, un recyclage ou une « action d'espionnage »
    // (quelqu'un t'espionne) parlent aussi de métal ou d'espionnage, mais ne sont pas des rapports.
    if (!SPY_TITLE.test(t) || /action d['’]espionnage|espionage action|spionageaktion|acci[óo]n de espionaje/i.test(t.slice(0, 160))) return null;
    const c = /\[?(\d{1,2}):(\d{1,3}):(\d{1,2})\]?/.exec(t);
    const r = { coords: c ? c[1] + ':' + c[2] + ':' + c[3] : null, moon: /\blune\b|\bmoon\b/i.test(t.slice(0, 200)) };
    for (const k in RES) { const m = RES[k].exec(t); r[k] = m ? num(m[2]) : 0; }
    const p = /(joueur|player)\s*:?\s*([^\n(]+?)\s*(\(|\n|$)/i.exec(t);
    r.player = p ? p[2].trim().slice(0, 40) : null;
    const act = /(activit[ée]|activity)\s*:?\s*(\d{1,2})/i.exec(t);
    r.activity = act ? parseInt(act[2], 10) : null;
    r.fleet = /(flottes?|fleets?)\s*:?\s*(0|aucun|none)\b/i.test(t) ? 0 : null;
    r.defense = /(d[ée]fenses?)\s*:?\s*(0|aucun|none)\b/i.test(t) ? 0 : null;
    if (!r.metal && !r.crystal && !r.deuterium) return null;
    // Unités et technologies quand le rapport détaillé est ouvert (lecteur commun avec le site)
    const R = root.RadarReport;
    if (R && R.parseSpy) {
      const S = R.parseSpy(t);
      r.ships = {}; r.defs = {};
      for (const id in S.units) (R.DEFS.includes(+id) ? r.defs : r.ships)[id] = S.units[id];
      r.tech = S.tech || {};
      if (Object.keys(r.ships).length) r.fleet = Object.keys(r.ships).filter((id) => +id !== 212 && +id !== 217).length ? 1 : 0;
      if (Object.keys(r.defs).length) r.defense = 1;
    }
    // Valeurs résumées de la liste des messages (« Flottes : 1.2M », « Défense : 0 »)
    const fv = /(?:flottes?|fleets?|flotten|flotas)\s*:\s*([\d.,]+\s*(?:k|mn?|md|bn?)?)/i.exec(t);
    const dv = /(?:d[ée]fenses?|defen[cs]es?|verteidigung|defensas?)\s*:\s*([\d.,]+\s*(?:k|mn?|md|bn?)?)/i.exec(t);
    r.fleetValue = fv ? num(fv[1]) : null;
    r.defValue = dv ? num(dv[1]) : null;
    if (r.fleetValue === 0 && r.fleet == null) r.fleet = 0;
    if (r.defValue === 0 && r.defense == null) r.defense = 0;
    const lp = /(?:butin|loot|beute|bot[íi]n|pillage)\s*:?\s*(\d{1,3})\s*%/i.exec(t);
    r.lootPct = lp ? Math.min(100, +lp[1]) : null;
    const nm = /(?:rapport d['’]espionnage de|espionage report (?:of|from)|spionagebericht von|informe de espionaje de)\s+(.+?)\s*\[/i.exec(t);
    r.planet = nm ? nm[1].trim().slice(0, 40) : null;
    const d = /(\d{2})\.(\d{2})\.(\d{4})\s+(\d{2}):(\d{2}):(\d{2})/.exec(t);
    r.at = d ? new Date(+d[3], +d[2] - 1, +d[1], +d[4], +d[5], +d[6]).getTime() : Date.now();
    r.inactive = /\(i\)|\(I\)|inactif|inactive/.test(t.slice(0, 400)) || null;
    return r;
  }

  /** Plusieurs rapports dans un même texte (page de messagerie copiée d'un bloc) : un rapport par titre. */
  function spyReportsFromBulkText(text) {
    const t = String(text || '');
    const rx = new RegExp(SPY_TITLE.source, 'gi');
    const starts = [];
    let m;
    while ((m = rx.exec(t))) starts.push(m.index);
    return starts.map((st, i) => spyReportFromText(t.slice(st, starts[i + 1] || t.length))).filter((r) => r && r.coords)
      .map((r) => Object.assign(r, { msgId: 'colle:' + r.coords + ':' + r.at }));
  }

  /** Rapports visibles dans la page des messages (éléments de message portant un identifiant). */
  function spyReportsInPage() {
    const out = [];
    document.querySelectorAll('[data-msg-id]').forEach((el) => {
      const r = spyReportFromText(el.innerText || el.textContent || '');
      if (r && r.coords) {
        r.msgId = el.getAttribute('data-msg-id'); r.el = el;
        const dateEl = el.querySelector('.msg_date, .date, time');
        const m = dateEl && /(\d{2})\.(\d{2})\.(\d{4})\s+(\d{2}):(\d{2}):(\d{2})/.exec(dateEl.textContent);
        if (m) r.at = new Date(+m[3], +m[2] - 1, +m[1], +m[4], +m[5], +m[6]).getTime();
        out.push(r);
      }
    });
    return out;
  }

  /** Classement d'un message d'expédition (texte visible), pour le journal. */
  function expeditionFromText(text) {
    const t = String(text || '').replace(/\u00a0/g, ' ');
    if (!/exp[ée]dition/i.test(t)) return null;
    const res = {};
    for (const k in RES) { const m = RES[k].exec(t); if (m) res[k] = num(m[2]); }
    let result = 'nothing';
    if (res.metal || res.crystal || res.deuterium) result = 'resources';
    else if (/antimati[èe]re|dark matter/i.test(t)) result = 'darkmatter';
    else if (/pirate|alien|extraterrestre/i.test(t)) result = 'combat';
    else if (/vaisseaux.*(rejoint|trouv)|ships.*(join|found)/i.test(t)) result = 'ships';
    else if (/retard|delay/i.test(t)) result = 'delay';
    else if (/trou noir|black hole|perdu|lost/i.test(t)) result = 'lost';
    const dm = /(antimati[èe]re|dark matter)\s*:?\s*([\d.,]+)/i.exec(t);
    return Object.assign({ result, darkmatter: dm ? num(dm[2]) : 0 }, res);
  }

  function expeditionsInPage() {
    const out = [];
    document.querySelectorAll('[data-msg-id]').forEach((el) => {
      const e = expeditionFromText(el.innerText || el.textContent || '');
      if (e) {
        const dateEl = el.querySelector('.msg_date, .date, time');
        let at = Math.floor(Date.now() / 1000);
        if (dateEl) {
          const m = /(\d{2})\.(\d{2})\.(\d{4})\s+(\d{2}):(\d{2}):(\d{2})/.exec(dateEl.textContent);
          if (m) at = Math.floor(new Date(+m[3], +m[2] - 1, +m[1], +m[4], +m[5], +m[6]).getTime() / 1000);
        }
        out.push({ id: location.host + ':' + el.getAttribute('data-msg-id'), kind: 'expedition', at, host: location.host, data: e });
      }
    });
    return out;
  }

  root.RadarParse = { num, meta, context, spyReportFromText, spyReportsFromBulkText, spyReportsInPage, expeditionFromText, expeditionsInPage };
})(typeof globalThis !== 'undefined' ? globalThis : this);
