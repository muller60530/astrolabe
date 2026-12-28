/* Graphique en courbe SVG, sans dépendance : [data-chart][data-src] avec sélecteur de catégorie et de période. */
(function () {
  'use strict';
  const U = (k) => (window.RGNum ? window.RGNum.u(k) : ({ G: '\u00a0Md', M: '\u00a0M', k: '\u00a0k', pct: '\u202f%' })[k]);
  const LOC = document.documentElement.lang || 'fr';
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.appendChild(n); return n; };
  const fmt = (v) => {
    const a = Math.abs(v);
    if (a >= 1e9) return (v / 1e9).toLocaleString(LOC, { maximumFractionDigits: 2 }) + U('G');
    if (a >= 1e6) return (v / 1e6).toLocaleString(LOC, { maximumFractionDigits: 3 }) + U('M');
    if (a >= 1e4) return Math.round(v / 1e3).toLocaleString(LOC) + U('k');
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

  const T = (x) => (window.T ? window.T(x) : x);
  const full = (v) => Math.round(v).toLocaleString(LOC);
  const signed = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + full(Math.abs(v));
  const when = (ms, withTime) => new Date(ms).toLocaleString(LOC, withTime ? { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short', year: 'numeric' });

  /** Bandeau de chiffres sous le graphique. */
  function stats(box, pts, xs, vs) {
    const first = vs[0], last = vs[vs.length - 1], diff = last - first;
    const min = Math.min.apply(null, vs), max = Math.max.apply(null, vs);
    const days = Math.max((xs[xs.length - 1] - xs[0]) / 86400000, 1 / 24);
    const r0 = pts[0].r, r1 = pts[pts.length - 1].r;
    const items = [
      ['Début', full(first), when(xs[0], pts[0].t.length > 10)],
      ['Actuel', full(last), when(xs[xs.length - 1], pts[pts.length - 1].t.length > 10)],
      ['Variation', signed(diff), first > 0 ? (diff >= 0 ? '+' : '−') + (Math.abs(diff) / first * 100).toLocaleString(LOC, { maximumFractionDigits: 1 }) + U('pct') : '', diff > 0 ? 'good' : diff < 0 ? 'bad' : ''],
      ['Par jour', signed(diff / days), days >= 1 ? T('moyenne') : T('rythme sur 24 h')],
      ['Plus bas', full(min), ''],
      ['Plus haut', full(max), ''],
    ];
    if (r1) items.push(['Rang', '#' + full(r1), r0 && r0 !== r1 ? (r0 > r1 ? '▲ ' + (r0 - r1) : '▼ ' + (r1 - r0)) + ' ' + T('places') : T('stable'), r0 && r0 > r1 ? 'good' : r0 && r0 < r1 ? 'bad' : '']);
    items.push(['Relevés', full(pts.length), '']);
    const wrap = document.createElement('div'); wrap.className = 'chart-stats';
    items.forEach(([l, v, sub, cls]) => {
      const d = document.createElement('div');
      const a = document.createElement('span'); a.className = 'l'; a.textContent = T(l);
      const b = document.createElement('span'); b.className = 'v ' + (cls || ''); b.textContent = v;
      d.appendChild(a); d.appendChild(b);
      if (sub) { const c = document.createElement('span'); c.className = 's ' + (cls || ''); c.textContent = sub; d.appendChild(c); }
      wrap.appendChild(d);
    });
    box.appendChild(wrap);
  }

  function draw(box, tip, data, range) {
    box.innerHTML = '';
    const pts = data.filter((d) => d.v !== null);
    if (pts.length < 2) { const p = document.createElement('p'); p.className = 'muted'; p.textContent = T('Pas encore assez de relevés pour cette période.'); box.appendChild(p); tip.textContent = ''; return; }
    const W = Math.max(520, Math.round(box.clientWidth || 760)), H = 280, L = 70, R = 18, Tp = 18, B = 34;
    const xs = pts.map((d) => new Date(d.t.length === 10 ? d.t + 'T12:00:00Z' : d.t).getTime());
    const vs = pts.map((d) => d.v);
    const ticks = niceTicks(Math.min.apply(null, vs), Math.max.apply(null, vs), 4);
    const y0 = ticks[0], y1 = ticks[ticks.length - 1], x0 = xs[0], x1 = xs[xs.length - 1];
    const X = (x) => L + (x1 === x0 ? 0.5 : (x - x0) / (x1 - x0)) * (W - L - R);
    const Y = (v) => Tp + (1 - (v - y0) / (y1 - y0 || 1)) * (H - Tp - B);
    const hourly = (x1 - x0) < 36 * 3600000;
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': T('Évolution de ') + fmt(vs[0]) + T(' à ') + fmt(vs[vs.length - 1]) });
    const g = el('g', { class: 'grid' }, svg);
    ticks.forEach((v) => { el('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v) }, g); const t = el('text', { x: L - 8, y: Y(v) + 4, 'text-anchor': 'end' }, svg); t.textContent = Math.abs(y1) >= 1e5 ? fmt(v) : full(v); });
    // Graduations horaires sur moins de 36 h, sinon par jour ; jamais deux fois la même.
    const seen = new Set(), n = 6;
    for (let i = 0; i <= n; i++) {
      const x = x0 + (x1 - x0) * i / n;
      const txt = hourly ? new Date(x).toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit' }) : new Date(x).toLocaleDateString(LOC, { day: 'numeric', month: 'short' });
      if (seen.has(txt)) continue; seen.add(txt);
      const t = el('text', { x: X(x), y: H - 10, 'text-anchor': i === 0 ? 'start' : i === n ? 'end' : 'middle' }, svg); t.textContent = txt;
    }
    const xy = pts.map((p, i) => [X(xs[i]), Y(p.v)]);
    const d = window.RGSmooth ? window.RGSmooth(xy) : 'M' + xy.map((q) => q.join(',')).join('L');
    const gr = el('linearGradient', { id: 'rg-area', x1: 0, y1: 0, x2: 0, y2: 1 }, el('defs', {}, svg));
    el('stop', { offset: '0%', 'stop-color': '#F5B544', 'stop-opacity': 0.32 }, gr);
    el('stop', { offset: '100%', 'stop-color': '#F5B544', 'stop-opacity': 0 }, gr);
    el('path', { d: d + ` L${X(x1)} ${H - B} L${X(x0)} ${H - B} Z`, class: 'area' }, svg);
    el('path', { d, class: 'line' }, svg);
    if (pts.length <= 80) pts.forEach((p, i) => el('circle', { cx: X(xs[i]), cy: Y(p.v), r: 2.6, class: 'pt' }, svg));
    // Étiquettes : plus haut, plus bas, dernier.
    const iMax = vs.indexOf(Math.max.apply(null, vs)), iMin = vs.indexOf(Math.min.apply(null, vs)), iLast = vs.length - 1;
    [[iLast, 'last'], [iMax, 'max'], [iMin, 'min']].forEach(([i, k], j, arr) => {
      if (arr.findIndex((a) => a[0] === i) !== j) return;
      if (k !== 'last' && vs[i] === vs[iLast]) return; // même valeur que le dernier point : déjà étiquetée
      const x = X(xs[i]), y = Y(vs[i]);
      const t = el('text', { x: Math.min(Math.max(x, L + 30), W - R - 30), y: k === 'min' && i !== iLast ? y + 18 : y - 10, 'text-anchor': 'middle', class: 'vlabel ' + k }, svg);
      t.textContent = Math.abs(vs[i]) >= 1e7 ? fmt(vs[i]) : full(vs[i]);
    });
    el('circle', { cx: X(x1), cy: Y(vs[iLast]), r: 5, class: 'dot' }, svg);
    const hover = el('line', { y1: Tp, y2: H - B, class: 'hover-line', visibility: 'hidden' }, svg);
    const hdot = el('circle', { r: 5, class: 'dot', visibility: 'hidden' }, svg);
    const diff = vs[iLast] - vs[0];
    const summary = signed(diff) + ' ' + T('points sur la période');
    tip.textContent = summary;
    svg.addEventListener('mousemove', (e) => {
      const rect = svg.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width * W;
      let best = 0, bd = Infinity;
      xs.forEach((xx, i) => { const dd = Math.abs(X(xx) - x); if (dd < bd) { bd = dd; best = i; } });
      hover.setAttribute('x1', X(xs[best])); hover.setAttribute('x2', X(xs[best])); hover.setAttribute('visibility', 'visible');
      hdot.setAttribute('cx', X(xs[best])); hdot.setAttribute('cy', Y(vs[best])); hdot.setAttribute('visibility', 'visible');
      const step = best > 0 ? vs[best] - vs[best - 1] : null;
      tip.textContent = when(xs[best], pts[best].t.length > 10) + ' · ' + full(vs[best]) + ' ' + T('points')
        + (step !== null && step !== 0 ? ' (' + signed(step) + ')' : '') + (pts[best].r ? ' · ' + T('rang') + ' ' + full(pts[best].r) : '');
    });
    svg.addEventListener('mouseleave', () => { hover.setAttribute('visibility', 'hidden'); hdot.setAttribute('visibility', 'hidden'); tip.textContent = summary; });
    box.appendChild(svg);
    stats(box, pts, xs, vs);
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
