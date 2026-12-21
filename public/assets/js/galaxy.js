/* Vue galaxie : barre d'ensemble par tranches de 10 systèmes, puis grille lisible de 10 systèmes × 15 positions. */
(function () {
  'use strict';
  const LOC = document.documentElement.lang || 'fr';
  const root = document.getElementById('gx');
  if (!root) return;
  const SYS = +root.dataset.systems || 499, BASE = root.dataset.base, G = root.dataset.g, WINDOW = 10;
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
    const end = Math.min(SYS, start + WINDOW - 1);
    rangeLabel.textContent = 'Systèmes ' + start + ' à ' + end;
    if (push !== false) history.replaceState(null, '', '?g=' + G + '&s=' + start);
    renderOverview();
    renderGrid();
  }

  function renderOverview() {
    overview.innerHTML = '';
    const buckets = Math.ceil(SYS / WINDOW);
    const occ = new Array(buckets).fill(0), ina = new Array(buckets).fill(0);
    planets.forEach((p) => { const b = Math.floor((p.s - 1) / WINDOW); occ[b]++; if (isInactive(p.status)) ina[b]++; });
    const max = Math.max(1, ...occ);
    for (let b = 0; b < buckets; b++) {
      const from = b * WINDOW + 1, to = Math.min(SYS, from + WINDOW - 1);
      const btn = el('button', 'gx-bucket' + (from <= start + WINDOW - 1 && to >= start ? ' on' : ''));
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

  function renderGrid() {
    grid.innerHTML = '';
    const end = Math.min(SYS, start + WINDOW - 1);
    const t = el('table', 't gx-table');
    const head = el('tr');
    head.appendChild(el('th', 'gx-pos', 'Pos.'));
    for (let s = start; s <= end; s++) {
      const th = el('th', null, G + ':' + s);
      th.scope = 'col';
      head.appendChild(th);
    }
    const thead = el('thead'); thead.appendChild(head); t.appendChild(thead);
    const tbody = el('tbody');
    let shown = 0, inactive = 0;
    for (let pos = 1; pos <= 15; pos++) {
      const tr = el('tr');
      const th = el('th', 'gx-pos', String(pos)); th.scope = 'row'; tr.appendChild(th);
      for (let s = start; s <= end; s++) {
        const td = el('td', 'gx-cell');
        const p = cells.get(s + ':' + pos);
        if (!p) { td.appendChild(el('span', 'gx-free', '·')); tr.appendChild(td); continue; }
        const sc = statusClass(p.status);
        if (onlyInactive.checked && !isInactive(p.status)) { td.appendChild(el('span', 'gx-free', '·')); tr.appendChild(td); continue; }
        const a = el('a', 'gx-planet ' + sc + (p.recent ? ' new' : ''));
        a.href = BASE + '/joueur/' + p.pid;
        const hl = highlight && p.tag && p.tag.toLowerCase() === highlight;
        if (highlight && !hl) a.classList.add('dim');
        if (hl) a.classList.add('hl');
        const T = window.T || ((x) => x);
        a.setAttribute('translate', 'no');
        a.title = G + ':' + s + ':' + pos + ' · ' + p.name + '\n' + p.player + (p.tag ? ' [' + p.tag + ']' : '') + (p.rank ? ' · ' + T('Rang') + ' ' + p.rank : '') + (p.status ? ' · ' + T('Statut') + ' ' + p.status : '') + (p.moon ? '\n' + T('Lune') : '');
        a.appendChild(el('i', 'gx-dot ' + sc));
        a.appendChild(el('span', 'gx-name', p.player));
        if (p.moon) a.appendChild(el('span', 'gx-moon', '☾'));
        if (p.tag) a.appendChild(el('span', 'gx-tag', p.tag));
        td.appendChild(a);
        tr.appendChild(td);
        shown++;
        if (isInactive(p.status)) inactive++;
      }
      tbody.appendChild(tr);
    }
    t.appendChild(tbody);
    grid.appendChild(t);
    summary.textContent = 'Galaxie ' + G + ' : ' + planets.length + ' planètes occupées, ' + planets.filter((p) => isInactive(p.status)).length +
      ' d\'inactifs. Dans ces 10 systèmes : ' + shown + ' affichées, dont ' + inactive + ' d\'inactifs.';
  }

  root.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', () => setStart(start + (+b.dataset.step))));
  sysInput.addEventListener('change', () => setStart(+sysInput.value || 1));
  onlyInactive.addEventListener('change', () => renderGrid());
  hlInput.addEventListener('input', () => { highlight = hlInput.value.trim().toLowerCase(); renderGrid(); });
  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return;
    if (e.key === 'ArrowLeft') setStart(start - (e.shiftKey ? 10 : 1));
    if (e.key === 'ArrowRight') setStart(start + (e.shiftKey ? 10 : 1));
  });

  const initial = +(new URLSearchParams(location.search).get('s')) || 1;
  fetch(root.dataset.src, { headers: { Accept: 'application/json' } }).then((r) => r.json()).then((d) => {
    planets = d.planets || [];
    planets.forEach((p) => cells.set(p.s + ':' + p.p, p));
    setStart(initial, false);
  }).catch(() => { grid.textContent = 'Galaxie indisponible.'; });
})();
