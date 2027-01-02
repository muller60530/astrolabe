/*
 * Radar Galactique — ferrailleur : vendre des vaisseaux et des défenses au ferrailleur du jeu.
 * Chaque unité rend « taux » % de son coût, dans les mêmes ressources. L'outil choisit les unités qui rendent le plus
 * de la ressource demandée pour la plus petite valeur sacrifiée, et vérifie que les hangars de la planète suffisent.
 * Les vaisseaux et défenses de chaque planète viennent de l'extension (#empire=…) ; rien n'est envoyé au serveur.
 */
(function () {
  'use strict';
  const root = document.querySelector('[data-scrap]');
  if (!root) return;
  const T = window.T || ((x) => x);
  const LOC = document.documentElement.lang || 'fr';
  const fmt = (n) => Math.round(n || 0).toLocaleString(LOC);
  const short = (n) => { const a = Math.abs(n); return a >= 1e9 ? (n / 1e9).toFixed(2).replace('.', ',') + ' G' : a >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' M' : a >= 1e4 ? Math.round(n / 1e3) + ' k' : fmt(n); };
  const $ = (s) => root.querySelector(s);
  const k = (n) => root.querySelector('[data-k="' + n + '"]');
  const IDS = [204, 205, 206, 207, 215, 211, 213, 214, 218, 219, 202, 203, 208, 209, 210, 212, 217, 401, 402, 403, 404, 405, 406, 407, 408];
  const storeCap = (n) => 5000 * Math.floor(2.5 * Math.exp(20 * (+n || 0) / 33));
  let emp = null; try { const h = new URLSearchParams(location.hash.slice(1)).get('empire'); if (h) emp = JSON.parse(h); } catch (e) { /* lien illisible */ }
  const planets = (emp && Array.isArray(emp.planets)) ? emp.planets : [];
  const sel = k('planet');
  planets.forEach((p, i) => sel.add(new Option((p.moon ? '☾ ' : '') + '[' + p.coords + '] ' + (p.name || ''), String(i))));
  if (planets.length) sel.value = '0';
  const want = {};
  let C = null;

  function avail() { const p = planets[+sel.value]; return sel.value !== '' && p ? p.units || {} : null; }
  function draw() {
    const box = $('[data-units]'); box.textContent = '';
    const av = avail();
    IDS.forEach((id) => {
      const u = C.UNITS[id]; if (!u) return;
      const max = av ? +av[id] || 0 : null;
      if (av && !max && !want[id]) return;
      const c = document.createElement('label'); c.className = 'scrap-u' + (want[id] ? ' has' : '');
      const ic = document.createElement('span'); ic.className = 'scrap-ic'; if (window.RadarShipIcons) ic.style.backgroundImage = window.RadarShipIcons.url(id);
      const nm = document.createElement('span'); nm.className = 'scrap-n'; nm.textContent = T(u[0]);
      const mx = document.createElement('small'); mx.textContent = max != null ? T('à quai') + ' ' + fmt(max) : T('coût') + ' ' + short(u[1] + u[2] + u[3]);
      const i = document.createElement('input'); i.type = 'number'; i.min = '0'; if (max != null) i.max = String(max); i.value = want[id] || ''; i.placeholder = '0';
      i.addEventListener('input', () => { let n = Math.max(0, Math.floor(+i.value || 0)); if (max != null) n = Math.min(n, max); if (n) want[id] = n; else delete want[id]; c.classList.toggle('has', !!n); out(); });
      const top = document.createElement('span'); top.className = 'scrap-top'; top.append(ic, nm);
      c.append(top, mx, i); box.appendChild(c);
    });
    const p = planets[+sel.value];
    $('[data-src-note]').textContent = sel.value !== '' && p ? T('Vaisseaux et défenses relevés par l\'extension sur la page Empire du jeu.') : planets.length ? '' : T('Ouvre cet outil depuis l\'extension (onglet Empire) pour reprendre ce qui est à quai sur chaque planète.');
    out();
  }
  function out() {
    const r = (+k('rate').value || 0) / 100;
    const g = { metal: 0, crystal: 0, deuterium: 0 }; let cost = 0, n = 0;
    for (const id in want) { const u = C.UNITS[id]; const q = want[id]; g.metal += u[1] * q * r; g.crystal += u[2] * q * r; g.deuterium += u[3] * q * r; cost += (u[1] + 1.5 * u[2] + 3 * u[3]) * q; n += q; }
    const msu = g.metal + 1.5 * g.crystal + 3 * g.deuterium;
    const kp = $('[data-kpis]'); kp.textContent = '';
    const kpi = (l, v, cls, sub) => { const d = document.createElement('div'); d.className = 'scrap-kpi'; const a = document.createElement('span'); a.textContent = l; const b = document.createElement('b'); b.textContent = v; if (cls) b.className = cls; d.append(a, b); if (sub) { const s2 = document.createElement('small'); s2.textContent = sub; d.append(s2); } kp.append(d); };
    kpi(T('Métal'), short(g.metal)); kpi(T('Cristal'), short(g.crystal)); kpi(T('Deutérium'), short(g.deuterium));
    kpi(T('Total'), short(msu) + ' MSU', 'gold', fmt(n) + ' ' + T('unités vendues'));
    kpi(T('Valeur sacrifiée'), short(cost) + ' MSU', 'bad', cost ? T('tu récupères') + ' ' + Math.round(100 * msu / cost) + ' %' : '');
    // Hangars de la planète : ressources actuelles + gain, comparées à la capacité
    const st = $('[data-store]'); st.textContent = '';
    const p = planets[+sel.value];
    if (sel.value !== '' && p && p.store) {
      const rows = [['metal', 22, T('Hangar de métal')], ['crystal', 23, T('Hangar de cristal')], ['deuterium', 24, T('Réservoir de deutérium')]].map(([res, bid, lb]) => {
        const lvl = +p.store[bid] || 0, cap = storeCap(lvl), have = +((p.res || {})[res]) || 0, after = have + g[res];
        let need = lvl; while (storeCap(need) < after && need < 40) need++;
        return { lb, lvl, cap, have, after, need };
      });
      const over = rows.filter((x) => x.after > x.cap);
      const d = document.createElement('div'); d.className = 'scrap-store' + (over.length ? ' over' : '');
      const h = document.createElement('strong'); h.textContent = over.length ? '⚠ ' + T('Les hangars débordent : le surplus est perdu') : '✓ ' + T('Les hangars suffisent');
      d.append(h);
      rows.forEach((x) => { const l = document.createElement('div'); l.className = 'scrap-sl' + (x.after > x.cap ? ' bad' : ''); l.textContent = x.lb + ' ' + x.lvl + ' : ' + short(x.have) + ' + ' + short(x.after - x.have) + ' = ' + short(x.after) + ' / ' + short(x.cap) + (x.after > x.cap ? ' → ' + T('niveau') + ' ' + x.need + ' ' + T('nécessaire') : ''); d.append(l); });
      st.append(d);
    }
  }
  // Choix automatique : rendement de la ressource demandée par MSU sacrifié, du meilleur au moins bon
  function optimize() {
    const av = avail(); const res = k('res').value; let need = +k('need').value || 0;
    const r = (+k('rate').value || 0) / 100;
    if (!need || !r) return;
    const give = (u) => res === 'msu' ? (u[1] + 1.5 * u[2] + 3 * u[3]) * r : u[{ metal: 1, crystal: 2, deuterium: 3 }[res]] * r;
    Object.keys(want).forEach((id) => delete want[id]);
    const list = IDS.filter((id) => C.UNITS[id] && give(C.UNITS[id]) > 0 && (!av || +av[id] > 0))
      .map((id) => { const u = C.UNITS[id]; return { id, g: give(u), v: u[1] + 1.5 * u[2] + 3 * u[3], max: av ? +av[id] : Infinity }; })
      .sort((a, b) => b.g / b.v - a.g / a.v || a.v - b.v);
    for (const x of list) { if (need <= 0) break; const q = Math.min(x.max, Math.ceil(need / x.g)); if (q > 0 && isFinite(q)) { want[x.id] = q; need -= q * x.g; } }
    draw();
  }
  const start = () => {
    C = window.RadarCalc; if (!C) { setTimeout(start, 50); return; }
    sel.addEventListener('change', () => { Object.keys(want).forEach((id) => delete want[id]); draw(); });
    k('rate').addEventListener('input', out);
    $('[data-opt]').addEventListener('click', optimize);
    $('[data-all]').addEventListener('click', () => { const av = avail(); if (!av) return; IDS.forEach((id) => { if (+av[id] > 0) want[id] = +av[id]; }); draw(); });
    $('[data-clear]').addEventListener('click', () => { Object.keys(want).forEach((id) => delete want[id]); draw(); });
    draw();
  };
  start();
})();
