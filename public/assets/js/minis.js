/* Petits graphiques de toutes les catégories (courbes lissées), avec période et ouverture en grand. */
(function () {
  'use strict';
  const U = (k) => (window.RGNum ? window.RGNum.u(k) : ({ G: '\u00a0Md', M: '\u00a0M', k: '\u00a0k', pct: '\u202f%' })[k]);
  const box = document.querySelector('[data-minis]');
  if (!box) return;
  const LOC = document.documentElement.lang || 'fr';
  const NS = 'http://www.w3.org/2000/svg';
  const T = (s) => (window.T ? window.T(s) : s);
  const full = (v) => Math.round(v).toLocaleString(LOC);
  const short = (v) => { const a = Math.abs(v); return a >= 1e9 ? (v / 1e9).toLocaleString(LOC, { maximumFractionDigits: 2 }) + U('G') : a >= 1e6 ? (v / 1e6).toLocaleString(LOC, { maximumFractionDigits: 2 }) + U('M') : full(v); };
  const el = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.appendChild(n); return n; };
  const time = (t) => new Date(t.length === 10 ? t + 'T12:00:00Z' : t).getTime();
  const cache = {};

  function draw(btn, pts) {
    const chart = btn.querySelector('.mini-chart'), vEl = btn.querySelector('.mini-v'), dEl = btn.querySelector('.mini-d');
    chart.innerHTML = '';
    if (!pts || !pts.length) { vEl.textContent = '—'; dEl.textContent = ''; return; }
    const last = pts[pts.length - 1][1], first = pts[0][1], diff = last - first;
    vEl.textContent = full(last);
    dEl.textContent = (diff > 0 ? '+' : diff < 0 ? '−' : '') + short(Math.abs(diff)) + (first > 0 && diff ? ' (' + (diff > 0 ? '+' : '−') + (Math.abs(diff) / first * 100).toLocaleString(LOC, { maximumFractionDigits: 1 }) + ' %)' : '');
    dEl.className = 'mini-d ' + (diff > 0 ? 'good' : diff < 0 ? 'bad' : 'muted');
    if (pts.length < 2) return;
    const W = 300, H = 70, P = 4;
    const xs = pts.map((p) => time(p[0])), vs = pts.map((p) => p[1]);
    const x0 = xs[0], x1 = xs[xs.length - 1], lo = Math.min.apply(null, vs), hi = Math.max.apply(null, vs);
    const X = (x) => P + (x1 === x0 ? 0.5 : (x - x0) / (x1 - x0)) * (W - 2 * P);
    const Y = (v) => P + (1 - (hi === lo ? 0.5 : (v - lo) / (hi - lo))) * (H - 2 * P);
    const xy = pts.map((p, i) => [X(xs[i]), Y(p[1])]);
    const line = window.RGSmooth ? window.RGSmooth(xy) : 'M' + xy.map((q) => q.join(',')).join('L');
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none' });
    const id = 'g' + Math.random().toString(36).slice(2);
    const grad = el('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 }, el('defs', {}, svg));
    el('stop', { offset: '0%', style: 'stop-color: var(--c); stop-opacity: .35' }, grad);
    el('stop', { offset: '100%', style: 'stop-color: var(--c); stop-opacity: 0' }, grad);
    el('path', { d: line + `L${xy[xy.length - 1][0]},${H}L${xy[0][0]},${H}Z`, fill: `url(#${id})` }, svg);
    el('path', { d: line, fill: 'none', style: 'stroke: var(--c)', 'stroke-width': 2.2, 'vector-effect': 'non-scaling-stroke' }, svg);
    chart.appendChild(svg);
  }

  function load(range) {
    box.querySelectorAll('[data-mrange]').forEach((a) => a.classList.toggle('on', a.dataset.mrange === range));
    box.classList.add('loading');
    const go = (d) => { box.querySelectorAll('.mini').forEach((b) => draw(b, d.all[b.dataset.cat])); box.classList.remove('loading'); };
    if (cache[range]) return go(cache[range]);
    fetch(box.dataset.src + '?cat=all&range=' + range, { headers: { Accept: 'application/json' } })
      .then((r) => r.json()).then((d) => { cache[range] = d; go(d); })
      .catch(() => { box.classList.remove('loading'); });
  }
  box.querySelectorAll('[data-mrange]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); load(a.dataset.mrange); }));
  // Clic sur une catégorie : le grand graphique passe à cette catégorie et à la même période.
  box.querySelectorAll('.mini').forEach((b) => b.addEventListener('click', () => {
    const big = document.querySelector('[data-chart]');
    if (!big) return;
    const sel = big.querySelector('[data-chart-cat]');
    if (sel && b.dataset.cat !== 'ships') { sel.value = b.dataset.cat; sel.dispatchEvent(new Event('change')); }
    const range = (box.querySelector('[data-mrange].on') || {}).dataset;
    if (range) { const rb = big.querySelector('[data-range="' + range.mrange + '"]'); if (rb) rb.click(); }
    big.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }));
  load('30j');
})();
