/* Graphique en courbe SVG, sans dépendance : [data-chart][data-src] avec sélecteur de catégorie et de période. */
(function () {
  'use strict';
  const LOC = document.documentElement.lang || 'fr';
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.appendChild(n); return n; };
  const fmt = (v) => {
    const a = Math.abs(v);
    if (a >= 1e9) return (v / 1e9).toLocaleString(LOC, { maximumFractionDigits: 2 }) + ' Md';
    if (a >= 1e6) return (v / 1e6).toLocaleString(LOC, { maximumFractionDigits: 3 }) + ' M';
    if (a >= 1e4) return Math.round(v / 1e3).toLocaleString(LOC) + ' k';
    return Math.round(v).toLocaleString(LOC);
  };
  const dateLabel = (t, range) => {
    const d = new Date(t.length === 10 ? t + 'T12:00:00Z' : t);
    return range === '24h' ? d.toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString(LOC, { day: 'numeric', month: 'short' });
  };

  function niceTicks(min, max, n) {
    if (min === max) { min -= 1; max += 1; }
    const step0 = (max - min) / n, mag = Math.pow(10, Math.floor(Math.log10(step0)));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0) || step0;
    const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step, out = [];
    for (let v = lo; v <= hi + step / 2; v += step) out.push(v);
    return out;
  }

  function draw(box, tip, data, range) {
    box.innerHTML = '';
    const pts = data.filter((d) => d.v !== null);
    if (pts.length < 2) { const p = document.createElement('p'); p.className = 'muted'; p.textContent = 'Pas encore assez de relevés pour cette période.'; box.appendChild(p); tip.textContent = ''; return; }
    const W = 760, H = 260, L = 64, R = 16, T = 16, B = 34;
    const xs = pts.map((d) => new Date(d.t.length === 10 ? d.t + 'T12:00:00Z' : d.t).getTime());
    const vs = pts.map((d) => d.v);
    const ticks = niceTicks(Math.min.apply(null, vs), Math.max.apply(null, vs), 4);
    const y0 = ticks[0], y1 = ticks[ticks.length - 1], x0 = xs[0], x1 = xs[xs.length - 1];
    const X = (x) => L + (x1 === x0 ? 0.5 : (x - x0) / (x1 - x0)) * (W - L - R);
    const Y = (v) => T + (1 - (v - y0) / (y1 - y0 || 1)) * (H - T - B);
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': 'Évolution de ' + fmt(vs[0]) + ' à ' + fmt(vs[vs.length - 1]) });
    const g = el('g', { class: 'grid' }, svg);
    const tickFmt = (v) => (Math.abs(y1) >= 1e6 ? fmt(v) : Math.round(v).toLocaleString(LOC));
    ticks.forEach((v) => { el('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v) }, g); const t = el('text', { x: L - 8, y: Y(v) + 4, 'text-anchor': 'end' }, svg); t.textContent = tickFmt(v); });
    [0, 1 / 3, 2 / 3, 1].forEach((f, i) => {
      const k = Math.round(f * (pts.length - 1));
      const t = el('text', { x: X(xs[k]), y: H - 10, 'text-anchor': i === 0 ? 'start' : i === 3 ? 'end' : 'middle' }, svg);
      t.textContent = dateLabel(pts[k].t, range);
    });
    let d = '';
    pts.forEach((p, i) => { d += (i ? 'L' : 'M') + X(xs[i]).toFixed(1) + ' ' + Y(p.v).toFixed(1); });
    el('path', { d: d + ` L${X(x1)} ${H - B} L${X(x0)} ${H - B} Z`, class: 'area' }, svg);
    el('path', { d, class: 'line' }, svg);
    el('circle', { cx: X(x1), cy: Y(vs[vs.length - 1]), r: 4.5, class: 'dot' }, svg);
    const hover = el('line', { y1: T, y2: H - B, class: 'hover-line', visibility: 'hidden' }, svg);
    const hdot = el('circle', { r: 4, class: 'dot', visibility: 'hidden' }, svg);
    const diff = vs[vs.length - 1] - vs[0];
    const summary = (diff >= 0 ? '+' : '−') + fmt(Math.abs(diff)) + ' sur la période';
    tip.textContent = summary;
    svg.addEventListener('mousemove', (e) => {
      const rect = svg.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width * W;
      let best = 0, bd = Infinity;
      xs.forEach((xx, i) => { const dd = Math.abs(X(xx) - x); if (dd < bd) { bd = dd; best = i; } });
      hover.setAttribute('x1', X(xs[best])); hover.setAttribute('x2', X(xs[best])); hover.setAttribute('visibility', 'visible');
      hdot.setAttribute('cx', X(xs[best])); hdot.setAttribute('cy', Y(vs[best])); hdot.setAttribute('visibility', 'visible');
      const dt = new Date(xs[best]).toLocaleString(LOC, { day: 'numeric', month: 'short', hour: pts[best].t.length > 10 ? '2-digit' : undefined, minute: pts[best].t.length > 10 ? '2-digit' : undefined });
      tip.textContent = dt + ' : ' + Math.round(vs[best]).toLocaleString(LOC) + ' points' + (pts[best].r ? ' · rang ' + pts[best].r : '');
    });
    svg.addEventListener('mouseleave', () => { hover.setAttribute('visibility', 'hidden'); hdot.setAttribute('visibility', 'hidden'); tip.textContent = summary; });
    box.appendChild(svg);
  }

  document.querySelectorAll('[data-chart]').forEach((card) => {
    const box = card.querySelector('[data-chart-box]'), tip = card.querySelector('.chart-tip');
    const sel = card.querySelector('[data-chart-cat]');
    let range = '30j';
    const load = async () => {
      try {
        const r = await fetch(card.dataset.src + '?cat=' + encodeURIComponent(sel ? sel.value : 'total') + '&range=' + range, { headers: { Accept: 'application/json' } });
        const d = await r.json();
        draw(box, tip, d.series || [], range);
      } catch (e) { box.textContent = 'Graphique indisponible.'; }
    };
    card.querySelectorAll('[data-range]').forEach((b) => b.addEventListener('click', () => {
      range = b.dataset.range;
      card.querySelectorAll('[data-range]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      load();
    }));
    if (sel) sel.addEventListener('change', load);
    load();
  });
})();
