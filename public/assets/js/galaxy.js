/* Carte d'une galaxie sur un canvas : systèmes en colonnes, positions 1 à 15 en lignes. */
(function () {
  'use strict';
  const cv = document.getElementById('galaxy');
  if (!cv) return;
  const tip = document.querySelector('.galaxy-tip');
  const summary = document.querySelector('[data-galaxy-summary]');
  const ctx = cv.getContext('2d');
  const base = cv.dataset.base;
  let data = null, systems = 499, cells = new Map(), highlight = '';
  const layers = { active: true, inactive: true, vacation: true, moon: false, recent: false };
  const PAD_L = 28, PAD_T = 18, ROWS = 15;

  const colorOf = (p) => {
    const s = p.status || '';
    if (/[vb]/.test(s)) return layers.vacation ? '#8A93A8' : null;
    if (/[iI]/.test(s)) return layers.inactive ? '#F5B544' : null;
    return layers.active ? '#5CC8FF' : null;
  };

  function render() {
    const dpr = window.devicePixelRatio || 1;
    const w = cv.clientWidth, h = Math.round(w * 0.3);
    cv.width = w * dpr; cv.height = h * dpr; cv.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const cw = (w - PAD_L - 6) / systems, ch = (h - PAD_T - 6) / ROWS;
    ctx.fillStyle = '#9AA4BD'; ctx.font = '10px Inter, sans-serif';
    for (let p = 1; p <= ROWS; p += 2) ctx.fillText(String(p), 4, PAD_T + (p - 0.5) * ch + 3);
    for (let s = 50; s <= systems; s += 50) ctx.fillText(String(s), PAD_L + (s - 1) * cw - 6, 11);
    ctx.fillStyle = '#121A30';
    ctx.fillRect(PAD_L, PAD_T, w - PAD_L - 6, h - PAD_T - 6);
    if (!data) return;
    let shown = 0, inactive = 0;
    for (const p of data.planets) {
      let c = colorOf(p);
      if (layers.recent && p.recent) c = '#7EE6A6';
      if (!c) continue;
      const hl = highlight && p.tag && p.tag.toLowerCase() === highlight;
      if (highlight && !hl) c = c + '55';
      ctx.fillStyle = c;
      const x = PAD_L + (p.s - 1) * cw, y = PAD_T + (p.p - 1) * ch;
      ctx.fillRect(x + 0.2, y + 0.5, Math.max(1, cw - 0.4), Math.max(1, ch - 1));
      if (layers.moon && p.moon) { ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x + cw * 0.25, y + ch * 0.3, Math.max(1, cw * 0.5), Math.max(1, ch * 0.4)); }
      shown++;
      if (/[iI]/.test(p.status || '') && !/[vb]/.test(p.status || '')) inactive++;
    }
    if (summary) summary.textContent = data.planets.length + ' planètes occupées, dont ' + inactive + ' d\'inactifs affichés. Positions libres : ' + (systems * ROWS - data.planets.length) + '.';
  }

  function at(e) {
    const r = cv.getBoundingClientRect();
    const w = cv.clientWidth, h = cv.clientHeight;
    const cw = (w - PAD_L - 6) / systems, ch = (h - PAD_T - 6) / ROWS;
    const s = Math.floor((e.clientX - r.left - PAD_L) / cw) + 1, p = Math.floor((e.clientY - r.top - PAD_T) / ch) + 1;
    if (s < 1 || s > systems || p < 1 || p > ROWS) return null;
    return { s, p, planet: cells.get(s + ':' + p) };
  }

  cv.addEventListener('mousemove', (e) => {
    const hit = at(e);
    if (!hit) { tip.hidden = true; return; }
    const g = new URL(cv.dataset.src, location.href).pathname.split('/').pop();
    tip.innerHTML = '';
    const line = (t, cls) => { const d = document.createElement('div'); if (cls) d.className = cls; d.textContent = t; tip.appendChild(d); };
    line(g + ':' + hit.s + ':' + hit.p, 'coords');
    if (hit.planet) {
      const pl = hit.planet;
      line(pl.player + (pl.tag ? ' [' + pl.tag + ']' : '') + (pl.rank ? ' · rang ' + pl.rank : ''));
      line(pl.name + (pl.moon ? ' · lune' : '') + (pl.status ? ' · statut ' + pl.status : ''), 'muted small');
    } else line('Position libre', 'muted');
    const r = cv.getBoundingClientRect();
    tip.style.left = Math.min(e.clientX - r.left + 14, r.width - 200) + 'px';
    tip.style.top = (e.clientY - r.top + 14) + 'px';
    tip.hidden = false;
  });
  cv.addEventListener('mouseleave', () => { tip.hidden = true; });
  cv.addEventListener('click', (e) => { const hit = at(e); if (hit && hit.planet) location.href = base + '/joueur/' + hit.planet.pid; });

  document.querySelectorAll('[data-layer]').forEach((c) => c.addEventListener('change', () => { layers[c.dataset.layer] = c.checked; render(); }));
  const hl = document.querySelector('[data-highlight]');
  if (hl) hl.addEventListener('input', () => { highlight = hl.value.trim().toLowerCase(); render(); });
  window.addEventListener('resize', render);

  fetch(cv.dataset.src, { headers: { Accept: 'application/json' } }).then((r) => r.json()).then((d) => {
    data = d; systems = d.systems || 499;
    d.planets.forEach((p) => cells.set(p.s + ':' + p.p, p));
    render();
  }).catch(() => { if (summary) summary.textContent = 'Carte indisponible.'; });
  render();
})();
