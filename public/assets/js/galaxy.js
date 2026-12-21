/* Vue galaxie : barre d'ensemble par tranches de 10 systèmes, puis plusieurs systèmes côte à côte, présentés comme dans le jeu (15 positions). */
(function () {
  'use strict';
  const LOC = document.documentElement.lang || 'fr';
  const root = document.getElementById('gx');
  if (!root) return;
  const SYS = +root.dataset.systems || 499, BASE = root.dataset.base;
  let G = root.dataset.g;
  let WINDOW = 4;
  const fit = () => Math.max(1, Math.min(6, Math.floor((root.querySelector('.table-wrap').clientWidth + 14) / 344)));
  const overview = root.querySelector('.gx-overview'), grid = root.querySelector('.gx-grid');
  const sysInput = document.getElementById('gx-sys'), rangeLabel = root.querySelector('[data-range]');
  const summary = root.querySelector('[data-galaxy-summary]');
  const onlyInactive = root.querySelector('[data-only-inactive]'), hlInput = root.querySelector('[data-highlight]');
  const cells = new Map();
  let planets = [], start = 1, highlight = '';

  const statusClass = (s) => {
    s = s || '';
    if (s.includes('b')) return 'banned';
    if (s.includes('v')) return 'vacation';
    if (s.includes('I')) return 'longinactive';
    if (s.includes('i')) return 'inactive';
    return 'active';
  };
  const isInactive = (s) => /[iI]/.test(s || '') && !/[vb]/.test(s || '');
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

  function clampStart(s) {
    const maxStart = Math.max(1, SYS - WINDOW + 1);
    return Math.max(1, Math.min(maxStart, s));
  }

  function setStart(s, push) {
    start = clampStart(s);
    sysInput.value = start;
    if (push !== false) history.replaceState(null, '', BASE + '/galaxie/' + G + '/' + start);
    renderOverview();
    renderGrid();
  }

  function renderOverview() {
    overview.innerHTML = '';
    const BW = 10, buckets = Math.ceil(SYS / BW);
    const occ = new Array(buckets).fill(0), ina = new Array(buckets).fill(0);
    planets.forEach((p) => { const b = Math.floor((p.s - 1) / BW); occ[b]++; if (isInactive(p.status)) ina[b]++; });
    const max = Math.max(1, ...occ);
    for (let b = 0; b < buckets; b++) {
      const from = b * BW + 1, to = Math.min(SYS, from + BW - 1);
      const btn = el('button', 'gx-bucket' + (from <= start + WINDOW - 1 && to >= start ? ' on' : ''));
      if (ina[b] >= 3) btn.classList.add('hot');
      btn.type = 'button';
      btn.title = 'Systèmes ' + from + '–' + to + ' : ' + occ[b] + ' planètes, ' + ina[b] + ' d\'inactifs';
      btn.setAttribute('aria-label', btn.title);
      const bar = el('span', 'gx-bar');
      bar.style.height = Math.round(100 * occ[b] / max) + '%';
      const inBar = el('span', 'gx-bar-in');
      inBar.style.height = occ[b] ? Math.round(100 * ina[b] / occ[b]) + '%' : '0';
      bar.appendChild(inBar);
      btn.appendChild(bar);
      btn.addEventListener('click', () => setStart(from));
      overview.appendChild(btn);
    }
  }

  const T = (x) => (window.T ? window.T(x) : x);
  const fmtN = (n) => Number(n).toLocaleString(LOC);
  const badge = (st) => {
    const out = [];
    (st || '').split('').forEach((c) => { if ('iIvbo'.includes(c)) out.push(c); });
    return out.join(' ');
  };

  function renderGrid() {
    grid.innerHTML = '';
    WINDOW = fit();
    const end = Math.min(SYS, start + WINDOW - 1);
    rangeLabel.textContent = T('Systèmes ' + start + ' à ' + end);
    const wrap = el('div', 'gx-systems');
    wrap.style.setProperty('--n', String(end - start + 1));
    let shown = 0, inactive = 0;
    for (let s = start; s <= end; s++) {
      const card = el('section', 'gx-sys');
      const list = [];
      for (let pos = 1; pos <= 15; pos++) list.push(cells.get(s + ':' + pos));
      const occ = list.filter(Boolean), ina = occ.filter((p) => isInactive(p.status));
      const head = el('header', 'gx-sys-head');
      const h = el('h3', null, G + ':' + s); head.appendChild(h);
      const meta = el('span', 'gx-sys-meta', T(occ.length + ' planètes · ' + ina.length + ' inactifs'));
      head.appendChild(meta);
      card.appendChild(head);
      const ol = el('ol', 'gx-rows');
      list.forEach((p, i) => {
        const pos = i + 1;
        const li = el('li', 'gx-row');
        if (target === s + ':' + pos) { li.classList.add('target'); setTimeout(() => li.scrollIntoView({ block: 'center', behavior: 'smooth' }), 50); }
        li.appendChild(el('span', 'gx-p', String(pos)));
        if (!p) {
          li.classList.add('free');
          li.appendChild(el('span', 'gx-freetxt', T('libre')));
          ol.appendChild(li);
          return;
        }
        const sc = statusClass(p.status);
        li.classList.add(sc);
        if (p.recent) li.classList.add('new');
        const hl = highlight && ((p.tag && p.tag.toLowerCase() === highlight) || p.player.toLowerCase().includes(highlight));
        if ((highlight && !hl) || (onlyInactive.checked && !isInactive(p.status))) li.classList.add('dim');
        if (hl) li.classList.add('hl');
        const a = el('a', 'gx-player');
        a.href = BASE + '/joueur/' + p.pid;
        a.setAttribute('translate', 'no');
        a.title = G + ':' + s + ':' + pos + ' · ' + p.name;
        const nm = el('span', 'gx-pn', p.player);
        a.appendChild(nm);
        a.appendChild(el('span', 'gx-plan', p.name));
        li.appendChild(a);
        const right = el('span', 'gx-right');
        if (p.tag) { const t = el('a', 'gx-tagpill', p.tag); t.href = BASE + '/alliance/' + p.aid; t.setAttribute('translate', 'no'); right.appendChild(t); }
        const bd = badge(p.status);
        if (bd) right.appendChild(el('span', 'gx-st ' + sc, bd));
        if (p.moon) { const m = el('span', 'gx-moonic', '☾'); m.title = T('Lune'); right.appendChild(m); }
        if (p.rank) right.appendChild(el('span', 'gx-rank', '#' + fmtN(p.rank)));
        li.appendChild(right);
        ol.appendChild(li);
        shown++;
        if (isInactive(p.status)) inactive++;
      });
      card.appendChild(ol);
      wrap.appendChild(card);
    }
    grid.appendChild(wrap);
    summary.textContent = T('Galaxie ' + G + ' : ' + planets.length + ' planètes occupées, ' + planets.filter((p) => isInactive(p.status)).length +
      ' d\'inactifs. Dans ces ' + (end - start + 1) + ' systèmes : ' + shown + ' affichées, dont ' + inactive + ' d\'inactifs.');
  }

  let rz = null;
  window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (planets.length) { renderGrid(); renderOverview(); } }, 150); });

  root.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', () => { target = null; const st = b.dataset.step; setStart(start + (st === 'page' ? WINDOW : st === '-page' ? -WINDOW : +st)); }));
  sysInput.addEventListener('change', () => setStart(+sysInput.value || 1));
  onlyInactive.addEventListener('change', () => renderGrid());
  hlInput.addEventListener('input', () => { highlight = hlInput.value.trim().toLowerCase(); renderGrid(); });
  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return;
    if (e.key === 'ArrowLeft') setStart(start - (e.shiftKey ? WINDOW : 1));
    if (e.key === 'ArrowRight') setStart(start + (e.shiftKey ? WINDOW : 1));
  });

  // Données d'une galaxie, gardées en mémoire : revenir sur une galaxie déjà vue est instantané.
  const memo = {};
  function load(g, s) {
    const api = root.dataset.src.replace(/\/\d+$/, '/' + g);
    grid.classList.add('loading');
    (memo[g] ? Promise.resolve(memo[g]) : fetch(api, { headers: { Accept: 'application/json' } }).then((r) => r.json()).then((d) => (memo[g] = d)))
      .then((d) => {
        G = String(g);
        planets = d.planets || [];
        cells.clear();
        planets.forEach((p) => cells.set(p.s + ':' + p.p, p));
        const h1 = document.querySelector('.head h1'); if (h1) h1.textContent = T('Galaxie ' + G);
        document.querySelectorAll('[data-gal]').forEach((a) => a.classList.toggle('on', a.dataset.gal === G));
        setStart(s, true);
      })
      .catch(() => { grid.textContent = T('Galaxie indisponible.'); })
      .finally(() => grid.classList.remove('loading'));
  }
  document.querySelectorAll('[data-gal]').forEach((a) => a.addEventListener('click', (e) => {
    if (e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    load(+a.dataset.gal, start);
  }));
  // Arrivée depuis des coordonnées : #p=SYS-POS centre ce système et met la position en évidence ; ?repere=… repère le joueur.
  const hm = /p=(\d+)-(\d+)/.exec(location.hash);
  let target = hm ? hm[1] + ':' + hm[2] : null;
  const rep = new URLSearchParams(location.search).get('repere');
  if (rep) { hlInput.value = rep; highlight = rep.trim().toLowerCase(); }
  const s0 = +root.dataset.s || 1;
  load(+G, hm ? s0 - Math.floor((fit() - 1) / 2) : s0);
  window.RGTarget = () => target;
  window.RGClearTarget = () => { target = null; };
})();
