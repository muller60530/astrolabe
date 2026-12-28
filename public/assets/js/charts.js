/*
 * Graphiques SVG sans dépendance, données intégrées à la page :
 *   [data-lines]  courbes multiples : {"range":"7j","series":[{"name":"…","color":"#…","points":[["2026-12-01",123],…]}]}
 *   [data-bars]   barres empilées par jour : {"labels":["2026-12-01",…],"series":[{"name":"…","color":"#…","values":[…]}]}
 * window.RGCharts.init(racine) redessine après un remplacement de contenu.
 */
(function () {
  'use strict';
  const U = (k) => (window.RGNum ? window.RGNum.u(k) : ({ G: '\u00a0Md', M: '\u00a0M', k: '\u00a0k', pct: '\u202f%' })[k]);
  const NS = 'http://www.w3.org/2000/svg';
  const LOC = () => document.documentElement.lang || 'fr';
  const T = (s) => (window.T ? window.T(s) : s);
  const el = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.appendChild(n); return n; };
  const fmt = (v) => {
    const a = Math.abs(v);
    if (a >= 1e9) return (v / 1e9).toLocaleString(LOC(), { maximumFractionDigits: 2 }) + U('G');
    if (a >= 1e6) return (v / 1e6).toLocaleString(LOC(), { maximumFractionDigits: 2 }) + U('M');
    if (a >= 1e4) return Math.round(v / 1e3).toLocaleString(LOC()) + U('k');
    return Math.round(v).toLocaleString(LOC());
  };
  const time = (t) => new Date(t.length === 10 ? t + 'T12:00:00Z' : t.replace(' ', 'T').replace(/\+00$/, 'Z')).getTime();
  const label = (ms, hourly) => {
    const d = new Date(ms);
    return hourly ? d.toLocaleTimeString(LOC(), { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString(LOC(), { day: 'numeric', month: 'short' });
  };
  function ticks(min, max, n) {
    if (min === max) { min -= 1; max += 1; }
    const s0 = (max - min) / n, mag = Math.pow(10, Math.floor(Math.log10(s0)));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= s0) || s0;
    const out = [];
    for (let v = Math.floor(min / step) * step; v <= Math.ceil(max / step) * step + step / 2; v += step) out.push(v);
    return out;
  }
  function empty(box, text) { box.innerHTML = ''; const p = document.createElement('p'); p.className = 'muted small chart-empty'; p.textContent = T(text); box.appendChild(p); }

  function legend(box, series, onToggle) {
    const ul = document.createElement('ul'); ul.className = 'chart-legend';
    series.forEach((s, i) => {
      const li = document.createElement('li');
      const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-pressed', 'true');
      b.innerHTML = '<span class="sw"></span>'; b.querySelector('.sw').style.background = s.color;
      const t = document.createElement('span'); t.textContent = s.name; t.setAttribute('translate', 'no'); b.appendChild(t);
      if (onToggle) b.addEventListener('click', () => { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on ? 'true' : 'false'); onToggle(i, on); });
      li.appendChild(b); ul.appendChild(li);
    });
    box.appendChild(ul);
  }

  function lines(box) {
    let data; try { data = JSON.parse(box.getAttribute('data-lines')); } catch (e) { return; }
    const all = (data.series || []).filter((s) => s.points && s.points.length);
    if (!all.some((s) => s.points.length >= 2)) { empty(box, 'Pas encore assez de relevés pour cette période.'); return; }
    const hourly = data.range === '24h';
    const hidden = new Set();
    // Mode « progression » : chaque courbe part de 0 au début de la période (lisible même si le 1er écrase les autres).
    let mode = data.toggle ? 'delta' : 'abs';
    const view = (s) => mode === 'abs' ? s : Object.assign({}, s, { points: s.points.map((p) => [p[0], p[1] - s.points[0][1]]) });
    function render() {
      box.innerHTML = '';
      if (data.toggle) {
        const bar = document.createElement('div'); bar.className = 'seg-tabs chart-mode'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', T('Affichage'));
        [['delta', 'Progression'], ['abs', 'Points']].forEach(([k, l]) => {
          const b = document.createElement('a'); b.href = '#'; b.textContent = T(l); b.className = mode === k ? 'on' : '';
          b.addEventListener('click', (e) => { e.preventDefault(); mode = k; render(); });
          bar.appendChild(b);
        });
        box.appendChild(bar);
      }
      const series = all.filter((s, i) => !hidden.has(i)).map(view);
      const W = 900, H = 280, L = 58, R = 14, Tp = 12, B = 30;
      const xs = [], vs = [];
      (series.length ? series : all.map(view)).forEach((s) => s.points.forEach((p) => { xs.push(time(p[0])); vs.push(p[1]); }));
      const x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs);
      const tk = ticks(Math.min.apply(null, vs), Math.max.apply(null, vs), 4), y0 = tk[0], y1 = tk[tk.length - 1];
      const X = (x) => L + (x1 === x0 ? 0.5 : (x - x0) / (x1 - x0)) * (W - L - R);
      const Y = (v) => Tp + (1 - (v - y0) / (y1 - y0 || 1)) * (H - Tp - B);
      const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart mchart', role: 'img', 'aria-label': T(data.title || 'Évolution des points') });
      const g = el('g', { class: 'grid' }, svg);
      tk.forEach((v) => { el('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v) }, g); const t = el('text', { x: L - 8, y: Y(v) + 4, 'text-anchor': 'end' }, g); t.textContent = (mode === 'delta' && v > 0 ? '+' : '') + fmt(v); });
      // Graduations : jamais deux fois la même étiquette.
      const seen = new Set(), nx = 6;
      for (let i = 0; i <= nx; i++) {
        const x = x0 + (x1 - x0) * i / nx, txt = label(x, hourly);
        if (seen.has(txt)) continue; seen.add(txt);
        const t = el('text', { x: X(x), y: H - 8, 'text-anchor': i === 0 ? 'start' : i === nx ? 'end' : 'middle' }, g); t.textContent = txt;
      }
      series.forEach((s) => {
        const pts = s.points.map((p) => [X(time(p[0])), Y(p[1])]);
        const line = window.RGSmooth ? window.RGSmooth(pts) : 'M' + pts.map((p) => p.join(',')).join('L');
        const area = line + `L${pts[pts.length - 1][0]},${Y(y0)}L${pts[0][0]},${Y(y0)}Z`;
        if (series.length === 1) el('path', { d: area, fill: s.color, opacity: 0.12 }, svg);
        el('path', { d: line, fill: 'none', stroke: s.color, 'stroke-width': 2.4, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, svg);
        const last = pts[pts.length - 1]; el('circle', { cx: last[0], cy: last[1], r: 3.5, fill: s.color }, svg);
      });
      // Survol : ligne verticale et valeurs au point le plus proche.
      const cross = el('line', { y1: Tp, y2: H - B, class: 'cross', visibility: 'hidden' }, svg);
      const tip = document.createElement('div'); tip.className = 'chart-pop'; tip.hidden = true;
      svg.addEventListener('mousemove', (e) => {
        const r = svg.getBoundingClientRect(); const mx = (e.clientX - r.left) * W / r.width;
        if (mx < L || mx > W - R) { cross.setAttribute('visibility', 'hidden'); tip.hidden = true; return; }
        const xt = x0 + (mx - L) / (W - L - R) * (x1 - x0);
        let rows = [], at = null;
        series.forEach((s) => {
          let best = null; s.points.forEach((p) => { const d = Math.abs(time(p[0]) - xt); if (!best || d < best.d) best = { d, p }; });
          if (best) { rows.push([s, best.p[1]]); at = at === null || Math.abs(time(best.p[0]) - xt) < Math.abs(at - xt) ? time(best.p[0]) : at; }
        });
        cross.setAttribute('x1', X(at)); cross.setAttribute('x2', X(at)); cross.setAttribute('visibility', 'visible');
        rows.sort((a, b) => b[1] - a[1]);
        tip.innerHTML = ''; const h = document.createElement('strong'); h.textContent = label(at, hourly); tip.appendChild(h);
        rows.forEach(([s, v]) => { const d = document.createElement('div'); d.innerHTML = '<span class="sw"></span><span class="n" translate="no"></span><span class="v"></span>'; d.querySelector('.sw').style.background = s.color; d.querySelector('.n').textContent = s.name; d.querySelector('.v').textContent = (mode === 'delta' && v > 0 ? '+' : '') + fmt(v); tip.appendChild(d); });
        tip.hidden = false;
        const px = (X(at) / W) * r.width; tip.style.left = Math.min(Math.max(px + 12, 0), r.width - 190) + 'px';
      });
      svg.addEventListener('mouseleave', () => { cross.setAttribute('visibility', 'hidden'); tip.hidden = true; });
      const wrap = document.createElement('div'); wrap.className = 'chart-wrap'; wrap.appendChild(svg); wrap.appendChild(tip);
      box.appendChild(wrap);
      legend(box, all, (i, on) => { if (on) hidden.delete(i); else hidden.add(i); render(); });
      box.querySelectorAll('.chart-legend button').forEach((b, i) => b.setAttribute('aria-pressed', hidden.has(i) ? 'false' : 'true'));
    }
    render();
  }

  function bars(box) {
    let data; try { data = JSON.parse(box.getAttribute('data-bars')); } catch (e) { return; }
    const labels = data.labels || [], series = data.series || [];
    const totals = labels.map((_, i) => series.reduce((a, s) => a + (s.values[i] || 0), 0));
    if (!totals.some((t) => t > 0)) { empty(box, 'Aucun événement sur cette période.'); return; }
    const W = Math.max(600, Math.round(box.clientWidth || 900)), H = 190, L = 40, R = 8, Tp = 10, B = 24;
    const max = ticks(0, Math.max.apply(null, totals), 3);
    const y1 = max[max.length - 1];
    const bw = (W - L - R) / labels.length;
    const Y = (v) => Tp + (1 - v / y1) * (H - Tp - B);
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart bchart', role: 'img', 'aria-label': T('Événements par jour') });
    const g = el('g', { class: 'grid' }, svg);
    max.forEach((v) => { el('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v) }, g); const t = el('text', { x: L - 6, y: Y(v) + 4, 'text-anchor': 'end' }, g); t.textContent = fmt(v); });
    labels.forEach((d, i) => {
      let acc = 0;
      const col = el('g', { class: 'bar' }, svg);
      series.forEach((s) => {
        const v = s.values[i] || 0; if (!v) return;
        el('rect', { x: L + i * bw + bw * 0.15, width: bw * 0.7, y: Y(acc + v), height: Y(acc) - Y(acc + v), fill: s.color, rx: 2 }, col);
        acc += v;
      });
      const t = el('title', {}, col);
      t.textContent = label(time(d), false) + ' : ' + series.map((s) => T(s.name) + ' ' + (s.values[i] || 0)).join(', ');
      if (labels.length <= 14 || i % Math.ceil(labels.length / 10) === 0) { const tx = el('text', { x: L + i * bw + bw / 2, y: H - 8, 'text-anchor': 'middle' }, g); tx.textContent = label(time(d), false); }
    });
    box.innerHTML = '';
    box.appendChild(svg);
    legend(box, series, null);
  }

  function radar(box) {
    let data; try { data = JSON.parse(box.getAttribute('data-radar')); } catch (e) { return; }
    const axes = data.axes || [], series = data.series || [];
    if (!axes.length || !series.length) return;
    const S = 420, C = S / 2, Rr = 150, n = axes.length;
    const P = (i, v) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return [C + Math.cos(a) * Rr * v / 100, C + Math.sin(a) * Rr * v / 100]; };
    const svg = el('svg', { viewBox: `-90 -6 ${S + 180} ${S + 12}`, class: 'chart rchart', role: 'img', 'aria-label': T('Profil par catégorie') });
    const g = el('g', { class: 'grid' }, svg);
    [25, 50, 75, 100].forEach((v) => el('polygon', { points: axes.map((_, i) => P(i, v).join(',')).join(' '), fill: 'none' }, g));
    axes.forEach((a, i) => {
      const [x, y] = P(i, 100); el('line', { x1: C, y1: C, x2: x, y2: y }, g);
      const [lx, ly] = P(i, 118); const t = el('text', { x: lx, y: ly + 4, 'text-anchor': Math.abs(lx - C) < 10 ? 'middle' : lx > C ? 'start' : 'end' }, g); t.textContent = T(a);
    });
    series.forEach((s) => {
      el('polygon', { points: s.values.map((v, i) => P(i, v).join(',')).join(' '), fill: s.color, 'fill-opacity': 0.14, stroke: s.color, 'stroke-width': 2, 'stroke-linejoin': 'round' }, svg);
      s.values.forEach((v, i) => { const [x, y] = P(i, v); const c = el('circle', { cx: x, cy: y, r: 3, fill: s.color }, svg); const t = el('title', {}, c); t.textContent = s.name + ' · ' + T(axes[i]) + ' : ' + v; });
    });
    box.innerHTML = ''; box.appendChild(svg); legend(box, series, null);
  }

  function init(root) {
    (root || document).querySelectorAll('[data-radar]').forEach(radar);
    (root || document).querySelectorAll('[data-lines]').forEach(lines);
    (root || document).querySelectorAll('[data-bars]').forEach(bars);
  }
  window.RGCharts = { init };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => init()); else init();
})();
