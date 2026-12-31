/*
 * Suivi du compte (/compte/suivi) : anneaux de répartition, histogramme gains/pertes avec net cumulé,
 * évolution des points et fenêtre modale du détail d'un rapport. SVG et JavaScript sans dépendance.
 * Données : <script type="application/json" id="tr-data"> (le CSP interdit les scripts en ligne).
 */
(function () {
  'use strict';
  const U = (k) => (window.RGNum ? window.RGNum.u(k) : ({ G: '\u00a0Md', M: '\u00a0M', k: '\u00a0k', pct: '\u202f%' })[k]);
  const LOC = document.documentElement.lang || 'fr';
  const NS = 'http://www.w3.org/2000/svg';
  const T = (x) => (window.T ? window.T(x) : x);
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const svgEl = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.appendChild(n); return n; };
  const h = (tag, attrs, ...kids) => {
    const n = document.createElement(tag);
    for (const k in (attrs || {})) { if (k === 'class') n.className = attrs[k]; else if (k === 'text') n.textContent = attrs[k]; else if (attrs[k] !== null && attrs[k] !== undefined) n.setAttribute(k, attrs[k]); }
    kids.flat().forEach((c) => { if (c !== null && c !== undefined && c !== false) n.append(c instanceof Node ? c : document.createTextNode(String(c))); });
    return n;
  };
  const short = (v) => {
    const a = Math.abs(v), s = v < 0 ? '−' : '';
    if (a >= 1e9) return s + (a / 1e9).toLocaleString(LOC, { maximumFractionDigits: 2 }) + U('G');
    if (a >= 1e6) return s + (a / 1e6).toLocaleString(LOC, { maximumFractionDigits: 2 }) + U('M');
    if (a >= 1e4) return s + Math.round(a / 1e3).toLocaleString(LOC) + U('k');
    return s + Math.round(a).toLocaleString(LOC);
  };
  const full = (v) => Math.round(v).toLocaleString(LOC);
  const signed = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + short(Math.abs(v));
  const pct = (v) => v.toLocaleString(LOC, { maximumFractionDigits: v < 10 ? 1 : 0 }) + U('pct');

  // Couleurs par entité (palette catégorielle validée sur fond sombre ; jamais réattribuées selon le rang)
  const COLORS = {
    combat: '#e76624', debris: '#00a888', expedition: '#338ced', anomaly: '#c9a227', discovery: '#a78bfa', wreck: '#0aac23', loss: '#eb6263', net: '#ECEFF6',
    metal: '#9887ef', crystal: '#e24d8b', deuterium: '#d28e05',
    resources: '#338ced', ships: '#e76624', darkmatter: '#9887ef', combat_x: '#e24d8b', delay: '#d28e05', lost: '#eb6263', nothing: '#5B6580'
  };
  const SEQ = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef'];
  const colorFor = (chart, key, i) => {
    if (key === 'other') return '#5B6580';
    if (chart === 'points') return (data.icColors || {})[key] || SEQ[i % SEQ.length];
    if (chart === 'expedition') return key === 'combat' ? COLORS.combat_x : (COLORS[key] || SEQ[i % SEQ.length]);
    if (chart === 'units') return SEQ[i % SEQ.length];
    return COLORS[key] || SEQ[i % SEQ.length];
  };

  let data = {};
  try { data = JSON.parse(($('#tr-data') || {}).textContent || '{}'); } catch (e) { data = {}; }

  // Envoi automatique des listes du formulaire
  document.addEventListener('change', (e) => { const s = e.target.closest && e.target.closest('[data-autosubmit]'); if (s && s.form) s.form.submit(); });

  // ------------------------------------------------------------ Anneaux
  // Valeur des ressources : MSU (métal 1, cristal 1,5, deutérium 3) ou brute (additionnées telles quelles), retenue sur l'appareil
  const RAWABLE = ['resources', 'orionResources'];
  let valMode = 'msu'; try { valMode = localStorage.getItem('rg.valmode') === 'raw' ? 'raw' : 'msu'; } catch (e) {}
  const applyValMode = () => {
    document.documentElement.classList.toggle('val-raw', valMode === 'raw');
    $$('[data-valmode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.valmode === valMode)));
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-valmode]');
    if (!b) return;
    valMode = b.dataset.valmode; try { localStorage.setItem('rg.valmode', valMode); } catch (er) {}
    applyValMode();
    $$('[data-donut]').forEach((d) => { if (RAWABLE.includes(d.dataset.donut) && d.classList.contains('drawn')) donut(d); });
  });
  applyValMode();
  function donut(box) {
    const name = box.dataset.donut, raw = valMode === 'raw' && RAWABLE.includes(name);
    const unit = raw ? 'raw' : box.dataset.unit;
    const items = ((data.donuts || {})[name] || []).map((x) => raw && x.qty != null ? Object.assign({}, x, { value: x.qty }) : x).filter((x) => x.value > 0);
    box.innerHTML = '';
    if (!items.length) { box.append(h('p', { class: 'muted tr-nodata', text: T('Pas de données sur la période.') })); return; }
    const total = items.reduce((t, x) => t + x.value, 0);
    const fmtV = (v) => unit === 'count' ? full(v) : unit === 'msu' ? short(v) + ' MSU' : short(v);
    const S = 180, R = 84, r = 56, C = S / 2;
    const wrap = h('div', { class: 'tr-donut' });
    const svg = svgEl('svg', { viewBox: `0 0 ${S} ${S}`, class: 'tr-donut-svg', role: 'img', 'aria-label': box.dataset.title || ((box.closest('.card') || box).querySelector('h2') || {}).textContent || '' });
    const center = svgEl('g', { class: 'tr-donut-c' }, null);
    const cv = svgEl('text', { x: C, y: C + 2, 'text-anchor': 'middle', class: 'v' }, center);
    const cl = svgEl('text', { x: C, y: C + 20, 'text-anchor': 'middle', class: 'l' }, center);
    const setCenter = (v, l) => { cv.textContent = v; cl.textContent = l; };
    const reset = () => setCenter(unit === 'msu' ? short(total) : fmtV(total), unit === 'count' ? T('rapports') : unit === 'msu' ? T('MSU au total') : T('au total'));
    const paths = [];
    let a0 = -Math.PI / 2;
    const pt = (a, rad) => [C + rad * Math.cos(a), C + rad * Math.sin(a)];
    items.forEach((x, i) => {
      const frac = x.value / total, a1 = a0 + frac * Math.PI * 2;
      let p;
      if (frac >= 0.9999) {
        p = svgEl('g', {}, svg);
        svgEl('circle', { cx: C, cy: C, r: (R + r) / 2, fill: 'none', stroke: colorFor(name, x.key, i), 'stroke-width': R - r }, p);
      } else {
        const large = a1 - a0 > Math.PI ? 1 : 0;
        const [x0, y0] = pt(a0, R), [x1, y1] = pt(a1, R), [x2, y2] = pt(a1, r), [x3, y3] = pt(a0, r);
        p = svgEl('path', { d: `M${x0} ${y0}A${R} ${R} 0 ${large} 1 ${x1} ${y1}L${x2} ${y2}A${r} ${r} 0 ${large} 0 ${x3} ${y3}Z`, fill: colorFor(name, x.key, i), class: 'seg' }, svg);
      }
      paths.push(p);
      a0 = a1;
    });
    svg.appendChild(center);
    reset();
    const legend = h('ul', { class: 'tr-dlegend' });
    const focus = (i) => {
      paths.forEach((p, j) => p.classList.toggle('dim', i !== null && j !== i));
      $$('li', legend).forEach((li, j) => li.classList.toggle('on', i === j));
      if (i === null) reset(); else setCenter(pct(items[i].value / total * 100), items[i].label);
    };
    items.forEach((x, i) => {
      const extra = x.qty !== undefined && unit !== 'count' && name !== 'activity'
        ? (name === 'units' ? full(x.qty) + ' ' + T('unités') : name === 'orionShips' ? full(x.qty) + ' ' + T('vaisseaux') : short(x.qty) + ' ' + T('brut')) : (x.sub ? (typeof x.sub === 'number' ? '+' + short(x.sub) : x.sub) : '');
      const li = h('li', { tabindex: '0' },
        h('i', { class: 'sw', style: 'background:' + colorFor(name, x.key, i) }),
        h('span', { class: 'n', title: x.label }, h('span', { text: x.label }), extra ? h('small', { class: 'muted' }, extra) : null),
        h('span', { class: 'v' }, fmtV(x.value)),
        h('span', { class: 'p' }, pct(x.value / total * 100)));
      li.addEventListener('mouseenter', () => focus(i)); li.addEventListener('focus', () => focus(i));
      li.addEventListener('mouseleave', () => focus(null)); li.addEventListener('blur', () => focus(null));
      legend.append(li);
      paths[i].addEventListener('mouseenter', () => focus(i)); paths[i].addEventListener('mouseleave', () => focus(null));
      svgEl('title', {}, paths[i]).textContent = x.label + ' : ' + fmtV(x.value) + ' (' + pct(x.value / total * 100) + ')';
    });
    wrap.append(svg, legend);
    box.append(wrap);
  }

  // ------------------------------------------------------------ Graduations
  function niceTicks(min, max, n) {
    if (min === max) { min -= 1; max += 1; }
    const step0 = (max - min) / n, mag = Math.pow(10, Math.floor(Math.log10(step0)));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0) || step0;
    const out = [];
    for (let v = Math.floor(min / step) * step; v <= Math.ceil(max / step) * step + step / 2; v += step) out.push(Math.abs(v) < step / 1e6 ? 0 : v);
    return out;
  }
  const dateOf = (t) => new Date(t.length === 10 ? t + 'T12:00:00' : t + ':00:00');
  const labelOf = (t, hourly, long) => hourly
    ? dateOf(t).toLocaleString(LOC, long ? { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' } : { hour: '2-digit', minute: '2-digit' })
    : dateOf(t).toLocaleDateString(LOC, long ? { weekday: 'long', day: 'numeric', month: 'long' } : { day: 'numeric', month: 'short' });

  // Infobulle partagée par les graphiques
  function popup(wrap) {
    const p = h('div', { class: 'chart-pop', hidden: '' });
    wrap.append(p);
    return {
      show(x, nodes) {
        p.replaceChildren(...nodes); p.hidden = false;
        const w = wrap.clientWidth, pw = p.offsetWidth;
        p.style.left = Math.max(0, Math.min(w - pw, x > w / 2 ? x - pw - 14 : x + 14)) + 'px';
      },
      hide() { p.hidden = true; }
    };
  }
  const popRow = (color, name, value, cls) => h('div', {}, color ? h('i', { class: 'sw', style: 'background:' + color }) : h('i', { class: 'sw none' }), h('span', { class: 'n', text: name }), h('span', { class: 'v ' + (cls || ''), text: value }));

  // ------------------------------------------------------------ Histogramme + net cumulé (deux panneaux, même axe du temps)
  function bars(box) {
    const S = data.series || [];
    box.innerHTML = '';
    if (!S.length || !S.some((d) => d.n > 0)) { box.append(h('p', { class: 'muted tr-nodata', text: T('Pas de rapport sur la période.') })); return; }
    const kinds = ['combat', 'debris', 'expedition', 'anomaly', 'discovery', 'wreck'];
    const W = Math.max(320, Math.round(box.clientWidth || 760)), narrow = W < 560;
    const L = narrow ? 44 : 58, R = 10, H1 = narrow ? 200 : 250, GAP = 26, H2 = narrow ? 80 : 96, B = 22;
    const H = H1 + GAP + H2 + B;
    const maxG = Math.max(1, ...S.map((d) => kinds.reduce((t, k) => t + d[k], 0)));
    const maxL = Math.max(0, ...S.map((d) => d.loss));
    const ticks = niceTicks(-maxL, maxG, narrow ? 3 : 4);
    const y0 = ticks[0], y1 = ticks[ticks.length - 1];
    const Y = (v) => 8 + (1 - (v - y0) / (y1 - y0 || 1)) * (H1 - 8);
    const n = S.length, band = (W - L - R) / n, bw = Math.max(1, Math.min(28, band * 0.72));
    const X = (i) => L + i * band + band / 2;
    let cum = 0;
    const cums = S.map((d) => (cum += kinds.reduce((t, k) => t + d[k], 0) - d.loss));
    const ct = niceTicks(Math.min(0, ...cums), Math.max(0, ...cums), 2);
    const Yc = (v) => H1 + GAP + 6 + (1 - (v - ct[0]) / (ct[ct.length - 1] - ct[0] || 1)) * (H2 - 10);

    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart tr-bars', role: 'img',
      'aria-label': T('Gains et pertes par période, net cumulé') + ' : ' + signed(cums[cums.length - 1]) });
    const g = svgEl('g', { class: 'grid' }, svg);
    ticks.forEach((v) => {
      svgEl('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), class: v === 0 ? 'zero' : '' }, g);
      svgEl('text', { x: L - 6, y: Y(v) + 4, 'text-anchor': 'end' }, g).textContent = short(v);
    });
    // Barres : gains empilés au-dessus de zéro (2 px d'écart entre segments si la place le permet), pertes en dessous
    const gap = bw >= 6 ? 1 : 0;
    S.forEach((d, i) => {
      let y = Y(0);
      kinds.forEach((k) => {
        if (d[k] <= 0) return;
        const hh = Y(0) - Y(d[k]);
        const top = y - hh;
        svgEl('rect', { x: X(i) - bw / 2, y: top + gap, width: bw, height: Math.max(0.8, hh - gap), rx: Math.min(2, bw / 4), fill: COLORS[k] }, svg);
        y = top;
      });
      if (d.loss > 0) svgEl('rect', { x: X(i) - bw / 2, y: Y(0) + gap, width: bw, height: Math.max(0.8, Y(-d.loss) - Y(0) - gap), rx: Math.min(2, bw / 4), fill: COLORS.loss }, svg);
    });
    // Panneau du net cumulé (sa propre échelle, sous l'histogramme)
    const g2 = svgEl('g', { class: 'grid' }, svg);
    svgEl('text', { x: L, y: H1 + GAP - 4, class: 'ttl' }, g2).textContent = T('Net cumulé');
    ct.forEach((v) => {
      svgEl('line', { x1: L, x2: W - R, y1: Yc(v), y2: Yc(v), class: v === 0 ? 'zero' : '' }, g2);
      svgEl('text', { x: L - 6, y: Yc(v) + 4, 'text-anchor': 'end' }, g2).textContent = short(v);
    });
    const pts = cums.map((v, i) => [X(i), Yc(v)]);
    const line = 'M' + pts.map((p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L');
    svgEl('path', { d: line + `L${X(n - 1)} ${Yc(0)}L${X(0)} ${Yc(0)}Z`, class: 'tr-cum-area' + (cums[n - 1] < 0 ? ' neg' : '') }, svg);
    svgEl('path', { d: line, class: 'tr-cum-line' }, svg);
    const last = svgEl('text', { x: Math.min(X(n - 1), W - R - 2), y: Yc(cums[n - 1]) - 8, 'text-anchor': 'end', class: 'vlabel' }, svg);
    last.textContent = signed(cums[n - 1]);
    // Étiquettes du temps : 6 à 10 selon la largeur, jamais deux fois la même
    const every = Math.max(1, Math.ceil(n / (narrow ? 4 : 10)));
    S.forEach((d, i) => {
      if (i % every !== 0 && i !== n - 1) return;
      if (i !== n - 1 && n - 1 - i < every * 0.6) return;
      svgEl('text', { x: X(i), y: H - 6, 'text-anchor': i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle', class: 'xl' }, svg).textContent = labelOf(d.t, data.hourly, false);
    });
    // Survol : colonne entière, ligne verticale sur les deux panneaux
    const hl = svgEl('rect', { y: 0, height: H - B, class: 'tr-hl', visibility: 'hidden' }, svg);
    const dot = svgEl('circle', { r: 4, class: 'tr-cum-dot', visibility: 'hidden' }, svg);
    box.append(svg);
    const pop = popup(box);
    const pick = (e) => {
      const rect = svg.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width * W;
      const i = Math.max(0, Math.min(n - 1, Math.floor((x - L) / band)));
      const d = S[i], gain = kinds.reduce((t, k) => t + d[k], 0);
      hl.setAttribute('x', X(i) - band / 2); hl.setAttribute('width', band); hl.setAttribute('visibility', 'visible');
      dot.setAttribute('cx', X(i)); dot.setAttribute('cy', Yc(cums[i])); dot.setAttribute('visibility', 'visible');
      const nodes = [h('strong', { text: labelOf(d.t, data.hourly, true) })];
      if (!d.n) nodes.push(h('div', { class: 'muted', text: T('Aucun rapport') }));
      kinds.forEach((k) => { if (d[k] > 0) nodes.push(popRow(COLORS[k], T(data.kinds[k]), '+' + short(d[k]))); });
      if (d.loss > 0) nodes.push(popRow(COLORS.loss, T('Pertes'), '−' + short(d.loss)));
      if (d.n) nodes.push(h('hr'), popRow(null, T('Net') + ' (' + d.n + ' ' + T('rapports') + ')', signed(gain - d.loss), gain - d.loss >= 0 ? 'good' : 'bad'));
      nodes.push(popRow(COLORS.net, T('Net cumulé'), signed(cums[i]), cums[i] >= 0 ? 'good' : 'bad'));
      pop.show((X(i) / W) * rect.width, nodes);
    };
    svg.addEventListener('mousemove', pick);
    svg.addEventListener('click', pick);
    svg.addEventListener('mouseleave', () => { hl.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); pop.hide(); });
  }

  // ------------------------------------------------------------ Points du compte
  function scores(box) {
    const S = data.scores || [];
    box.innerHTML = '';
    if (S.length < 2) return;
    const W = Math.max(300, Math.round(box.clientWidth || 600)), H = W < 560 ? 170 : 230, L = 52, R = 12, Tp = 12, B = 22;
    const vs = S.map((s) => s.v);
    const ticks = niceTicks(Math.min(...vs), Math.max(...vs), 3);
    const Y = (v) => Tp + (1 - (v - ticks[0]) / (ticks[ticks.length - 1] - ticks[0] || 1)) * (H - Tp - B);
    const X = (i) => L + (S.length === 1 ? 0.5 : i / (S.length - 1)) * (W - L - R);
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart tr-score', role: 'img', 'aria-label': T('Points de') + ' ' + full(vs[0]) + ' ' + T('à') + ' ' + full(vs[vs.length - 1]) });
    const g = svgEl('g', { class: 'grid' }, svg);
    ticks.forEach((v) => { svgEl('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v) }, g); svgEl('text', { x: L - 6, y: Y(v) + 4, 'text-anchor': 'end' }, g).textContent = short(v); });
    const xy = S.map((s, i) => [X(i), Y(s.v)]);
    const d = window.RGSmooth ? window.RGSmooth(xy) : 'M' + xy.map((p) => p.join(' ')).join('L');
    svgEl('path', { d: d + `L${X(S.length - 1)} ${H - B}L${X(0)} ${H - B}Z`, class: 'area' }, svg);
    svgEl('path', { d, class: 'line' }, svg);
    [0, S.length - 1].forEach((i) => svgEl('text', { x: X(i), y: H - 6, 'text-anchor': i ? 'end' : 'start' }, svg).textContent = labelOf(S[i].t, false, false));
    const hv = svgEl('line', { y1: Tp, y2: H - B, class: 'hover-line', visibility: 'hidden' }, svg);
    const dot = svgEl('circle', { r: 4.5, class: 'dot', visibility: 'hidden' }, svg);
    box.append(svg);
    const pop = popup(box);
    svg.addEventListener('mousemove', (e) => {
      const rect = svg.getBoundingClientRect(), x = (e.clientX - rect.left) / rect.width * W;
      const i = Math.max(0, Math.min(S.length - 1, Math.round((x - L) / ((W - L - R) / Math.max(1, S.length - 1)))));
      hv.setAttribute('x1', X(i)); hv.setAttribute('x2', X(i)); hv.setAttribute('visibility', 'visible');
      dot.setAttribute('cx', X(i)); dot.setAttribute('cy', Y(S[i].v)); dot.setAttribute('visibility', 'visible');
      const step = i > 0 ? S[i].v - S[i - 1].v : null;
      pop.show(X(i) / W * rect.width, [h('strong', { text: labelOf(S[i].t, false, true) }),
        popRow(null, T('Points'), full(S[i].v)), step !== null ? popRow(null, T('Sur la journée'), (step >= 0 ? '+' : '−') + full(Math.abs(step)), step >= 0 ? 'good' : 'bad') : null,
        S[i].r ? popRow(null, T('Rang'), '#' + full(S[i].r)) : null].filter(Boolean));
    });
    svg.addEventListener('mouseleave', () => { hv.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); pop.hide(); });
  }

  // ------------------------------------------------------------ Orion : barres par jour + cumul (deux panneaux, même axe du temps)
  function ostack(box) {
    const mode = box.dataset.ostack, S = ((data.orion || {}).series) || [];
    const keys = mode === 'mil' ? [['dv', '#00a888', T('Détruit chez l\'ennemi')]] : [['res', COLORS.resources, T('Ressources')], ['sv', COLORS.ships, T('Vaisseaux')]];
    const fmt = short;
    box.innerHTML = '';
    if (!S.length || !S.some((d) => keys.some((k) => d[k[0]] > 0))) {
      box.append(h('p', { class: 'muted tr-nodata', text: mode === 'mil' ? T('Aucun combat Orion reconnu sur la période.') : T('Pas de récompense sur la période.') })); return;
    }
    const W = Math.max(320, Math.round(box.clientWidth || 760)), narrow = W < 560;
    const L = narrow ? 44 : 58, R = 10, H1 = narrow ? 150 : (mode === 'mil' ? 160 : 210), GAP = 26, H2 = narrow ? 60 : 76, B = 22, H = H1 + GAP + H2 + B;
    const tot = (d) => keys.reduce((t, k) => t + (d[k[0]] || 0), 0);
    const ticks = niceTicks(0, Math.max(1, ...S.map(tot)), narrow ? 3 : 4), y1 = ticks[ticks.length - 1];
    const Y = (v) => 8 + (1 - v / (y1 || 1)) * (H1 - 8);
    const n = S.length, band = (W - L - R) / n, bw = Math.max(1, Math.min(28, band * 0.72)), X = (i) => L + i * band + band / 2;
    let cum = 0; const cums = S.map((d) => (cum += tot(d)));
    const ct = niceTicks(0, Math.max(1, cums[n - 1]), 2), Yc = (v) => H1 + GAP + 6 + (1 - v / (ct[ct.length - 1] || 1)) * (H2 - 10);
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart tr-bars', role: 'img', 'aria-label': (mode === 'mil' ? T('Valeur détruite chez l\'ennemi par jour') : T('Gains Orion par jour')) + ' : ' + fmt(cums[n - 1]) });
    const g = svgEl('g', { class: 'grid' }, svg);
    ticks.forEach((v) => { svgEl('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), class: v === 0 ? 'zero' : '' }, g); svgEl('text', { x: L - 6, y: Y(v) + 4, 'text-anchor': 'end' }, g).textContent = short(v); });
    const gap = bw >= 6 ? 1 : 0;
    S.forEach((d, i) => {
      let y = Y(0);
      keys.forEach(([k, c]) => {
        if (!(d[k] > 0)) return;
        const hh = Y(0) - Y(d[k]), top = y - hh;
        svgEl('rect', { x: X(i) - bw / 2, y: top + gap, width: bw, height: Math.max(0.8, hh - gap), rx: Math.min(2, bw / 4), fill: c }, svg);
        y = top;
      });
    });
    const g2 = svgEl('g', { class: 'grid' }, svg);
    svgEl('text', { x: L, y: H1 + GAP - 4, class: 'ttl' }, g2).textContent = T('Cumul');
    ct.forEach((v) => { svgEl('line', { x1: L, x2: W - R, y1: Yc(v), y2: Yc(v), class: v === 0 ? 'zero' : '' }, g2); svgEl('text', { x: L - 6, y: Yc(v) + 4, 'text-anchor': 'end' }, g2).textContent = short(v); });
    const line = 'M' + cums.map((v, i) => X(i).toFixed(1) + ' ' + Yc(v).toFixed(1)).join('L');
    svgEl('path', { d: line + `L${X(n - 1)} ${Yc(0)}L${X(0)} ${Yc(0)}Z`, class: 'tr-cum-area' }, svg);
    svgEl('path', { d: line, class: 'tr-cum-line' }, svg);
    svgEl('text', { x: Math.min(X(n - 1), W - R - 2), y: Yc(cums[n - 1]) - 8, 'text-anchor': 'end', class: 'vlabel' }, svg).textContent = fmt(cums[n - 1]);
    const every = Math.max(1, Math.ceil(n / (narrow ? 4 : 10)));
    S.forEach((d, i) => {
      if ((i % every !== 0 && i !== n - 1) || (i !== n - 1 && n - 1 - i < every * 0.8)) return;
      svgEl('text', { x: X(i), y: H - 6, 'text-anchor': i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle', class: 'xl' }, svg).textContent = labelOf(d.t, false, false);
    });
    if (keys.length > 1) {
      const lg = h('div', { class: 'tr-olegend' }, keys.map(([, c, lb]) => h('span', {}, h('i', { class: 'sw', style: 'background:' + c }), lb)));
      box.append(lg);
    }
    const hl = svgEl('rect', { y: 0, height: H - B, class: 'tr-hl', visibility: 'hidden' }, svg);
    const dot = svgEl('circle', { r: 4, class: 'tr-cum-dot', visibility: 'hidden' }, svg);
    box.append(svg);
    const pop = popup(box);
    const pick = (e) => {
      const rect = svg.getBoundingClientRect(), x = (e.clientX - rect.left) / rect.width * W;
      const i = Math.max(0, Math.min(n - 1, Math.floor((x - L) / band))), d = S[i];
      hl.setAttribute('x', X(i) - band / 2); hl.setAttribute('width', band); hl.setAttribute('visibility', 'visible');
      dot.setAttribute('cx', X(i)); dot.setAttribute('cy', Yc(cums[i])); dot.setAttribute('visibility', 'visible');
      const nodes = [h('strong', { text: labelOf(d.t, false, true) })];
      if (mode === 'mil') nodes.push(popRow('#00a888', T('Détruit'), short(d.dv) + ' MSU'), popRow(null, T('Points militaires'), full(d.pts)), popRow(null, T('Combats Orion'), full(d.c)));
      else {
        if (!d.n) nodes.push(h('div', { class: 'muted', text: T('Aucune récompense') }));
        keys.forEach(([k, c, lb]) => { if (d[k] > 0) nodes.push(popRow(c, lb, short(d[k]) + ' MSU')); });
        if (d.n) nodes.push(popRow(null, T('Récompenses'), full(d.n)), popRow(null, T('Vaisseaux gagnés'), full(d.ships)));
      }
      nodes.push(h('hr'), popRow(COLORS.net, T('Cumul'), fmt(cums[i])));
      pop.show((X(i) / W) * rect.width, nodes);
    };
    svg.addEventListener('mousemove', pick); svg.addEventListener('click', pick);
    svg.addEventListener('mouseleave', () => { hl.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); pop.hide(); });
  }

  // Sous-onglets (vrais onglets ARIA : flèches, Début/Fin) ; le panneau ouvert est retenu pour la session
  function initSubtabs(scope) { $$('[data-subtabs]', scope).forEach((root) => {
    if (root.dataset.bound) return; root.dataset.bound = '1';
    const tabs = $$('[role="tab"]', root), key = 'rg-subtab-' + root.dataset.subtabs;
    const show = (t, focus) => {
      tabs.forEach((x) => { const on = x === t; x.setAttribute('aria-selected', String(on)); x.tabIndex = on ? 0 : -1; const p = document.getElementById(x.getAttribute('aria-controls')); if (p) { p.hidden = !on; if (on) { p.classList.remove('tr-ofade'); void p.offsetWidth; p.classList.add('tr-ofade'); } } });
      if (focus) t.focus();
      try { sessionStorage.setItem(key, t.id); } catch (e) { /* stockage indisponible */ }
    };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => { show(t); reloadSub(t); });
      t.addEventListener('keydown', (e) => {
        const j = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : null;
        if (j === null) return; e.preventDefault(); show(tabs[(j + tabs.length) % tabs.length], true);
      });
    });
    let saved = null; try { saved = sessionStorage.getItem(key); } catch (e) { saved = null; }
    const st = saved && document.getElementById(saved); if (st && tabs.includes(st)) show(st);
  }); }
  initSubtabs(document);
  // « Voir plus » : affiche les lignes masquées du tableau du même panneau
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-more]'); if (!b) return;
    const open = b.getAttribute('aria-expanded') !== 'true', p = b.closest('[role="tabpanel"]') || b.parentNode;
    $$('.tr-omore-row', p).forEach((r) => { r.hidden = !open; });
    b.setAttribute('aria-expanded', String(open)); b.textContent = open ? T('Réduire') : b.dataset.label;
  });

  // Dessin, et redessin à la largeur quand la fenêtre change
  // Chargement à l'approche : chaque graphique n'est dessiné que lorsqu'il arrive près de l'écran
  const draw1 = (el) => { if (el.matches('[data-donut]')) donut(el); else if (el.matches('[data-bars]')) bars(el); else if (el.matches('[data-ostack]')) ostack(el); else scores(el); el.classList.add('drawn'); };
  const CHARTS = '[data-donut], [data-bars], [data-scores], [data-ostack]';
  const io = 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { io.unobserve(e.target); draw1(e.target); } }), { rootMargin: '300px 0px' }) : null;
  const observe = (scope) => $$(CHARTS, scope).forEach((c) => { if (c.classList.contains('drawn')) return; if (io) io.observe(c); else draw1(c); });
  observe(document);

  // ------------------------------------------------------------ Rechargement des données à chaque clic sur un onglet
  // La page est redemandée au serveur (mêmes filtres) ; seul le panneau ouvert est remplacé, puis ses graphiques redessinés.
  let pending = null, pendingAt = 0;
  const fetchPage = () => {
    if (pending && Date.now() - pendingAt < 2500) return pending;
    pendingAt = Date.now();
    pending = fetch(location.pathname + location.search, { credentials: 'same-origin', headers: { 'X-Requested-With': 'fetch' }, cache: 'no-store' })
      .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
      .then((html) => {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        try { data = JSON.parse((doc.getElementById('tr-data') || {}).textContent || '{}'); } catch (e) { /* on garde les données actuelles */ }
        // Pastilles de la barre d'onglets (nombre de rapports du journal…)
        $$('.tr-nav a').forEach((a) => { const n = doc.querySelector('.tr-nav a[href="' + a.getAttribute('href') + '"] .tr-badge'), b = $('.tr-badge', a); if (n && b) b.textContent = n.textContent; });
        return doc;
      });
    pending.catch(() => { pending = null; });
    return pending;
  };
  const hydrate = (scope) => { $$('.reveal', scope).forEach((e) => e.classList.add('in')); initSubtabs(scope); observe(scope); };
  const busy = (el, on) => { if (el) el.classList.toggle('tr-loading', on); };
  // Grand onglet : tout le chapitre (de son titre au suivant)
  function reloadPanel(panel, id) {
    if (!panel || !window.fetch || !window.DOMParser) return;
    busy(panel, true);
    fetchPage().then((doc) => {
      const head = doc.getElementById(id); if (!head || !head.classList.contains('tr-chapter')) return;
      const frag = document.createDocumentFragment();
      for (let n = head.nextSibling; n && !(n.nodeType === 1 && (n.classList.contains('tr-chapter') || n.hasAttribute('data-modal') || n.tagName === 'SCRIPT')); n = n.nextSibling) frag.appendChild(document.importNode(n, true));
      while (panel.lastChild && panel.lastChild !== panel.firstChild) panel.removeChild(panel.lastChild);
      panel.appendChild(frag);
      hydrate(panel);
    }).catch(() => {}).finally(() => busy(panel, false));
  }
  // Sous-onglet : son panneau, plus les chiffres clés et les pastilles du bloc
  function reloadSub(tab) {
    const pid = tab.getAttribute('aria-controls'), panel = document.getElementById(pid), root = tab.closest('[data-subtabs]');
    if (!panel || !window.fetch || !window.DOMParser) return;
    busy(panel, true);
    fetchPage().then((doc) => {
      const np = doc.getElementById(pid); if (!np) return;
      panel.innerHTML = np.innerHTML;
      $$('[role="tab"] .tr-badge', root).forEach((b) => { const n = doc.querySelector('#' + b.parentNode.id + ' .tr-badge'); if (n) b.textContent = n.textContent; });
      const k = root.previousElementSibling, nk = doc.querySelector('.tr-okpis');
      if (k && k.classList.contains('tr-okpis') && nk) k.innerHTML = nk.innerHTML;
      hydrate(panel);
    }).catch(() => {}).finally(() => busy(panel, false));
  }
  window.RGTrack = { reloadPanel };
  let rw = window.innerWidth, timer = null;
  window.addEventListener('resize', () => {
    if (Math.abs(window.innerWidth - rw) < 30) return;
    rw = window.innerWidth; clearTimeout(timer);
    timer = setTimeout(() => { $$('[data-bars].drawn').forEach(bars); $$('[data-scores].drawn').forEach(scores); $$('[data-ostack].drawn').forEach(ostack); }, 150);
  });

  // ------------------------------------------------------------ Fenêtre modale : détail d'un rapport
  const back = $('[data-modal]');
  if (!back) return;
  const box = $('.tr-modal', back), body = $('[data-modal-body]', back), title = $('#trm-title', back);
  let opener = null, current = 0;
  const RES = { metal: 'Métal', crystal: 'Cristal', deuterium: 'Deutérium' };

  const close = () => {
    if (back.hidden) return;
    back.hidden = true; document.body.classList.remove('tr-noscroll'); current = 0;
    if (opener && opener.focus) opener.focus();
  };
  const trap = (e) => {
    if (back.hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key !== 'Tab') return;
    const f = $$('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])', box).filter((x) => x.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], lastF = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === box)) { e.preventDefault(); lastF.focus(); }
    else if (!e.shiftKey && document.activeElement === lastF) { e.preventDefault(); first.focus(); }
  };
  document.addEventListener('keydown', trap);
  back.addEventListener('mousedown', (e) => { if (e.target === back) close(); });
  $$('[data-close]', back).forEach((b) => b.addEventListener('click', close));

  // Pavé de ressources (métal, cristal, deutérium) avec total en unités standard
  const resBlock = (label, r, cls) => {
    const tot = (r.metal || 0) + 1.5 * (r.crystal || 0) + 3 * (r.deuterium || 0);
    return h('div', { class: 'tr-mres ' + (cls || '') },
      h('span', { class: 'l', text: T(label) }),
      h('span', { class: 'v', text: short(Math.abs(tot)) }),
      h('span', { class: 's' }, ['metal', 'crystal', 'deuterium'].filter((k) => r[k]).map((k) => h('span', {}, h('i', { class: 'sw', style: 'background:' + COLORS[k] }), T(RES[k]) + ' ' + short(Math.abs(r[k]))))));
  };
  const stat = (label, value, cls, sub) => h('div', { class: 'tr-mres ' + (cls || '') }, h('span', { class: 'l', text: T(label) }), h('span', { class: 'v', text: value }), sub ? h('span', { class: 's', text: sub }) : null);
  const SIDE = { attacker: 'Attaquant', defender: 'Défenseur' };

  function renderBattle(b, r) {
    const out = [];
    const mine = b.mySide, won = b.winner === 'draw' ? null : b.winner === mine;
    out.push(h('div', { class: 'tr-mchips' },
      h('span', { class: 'chip ' + (b.winner === 'draw' ? 'warn' : won ? 'good' : 'bad'), text: b.winner === 'draw' ? T('Match nul') : won ? T('Victoire') : T('Défaite') }),
      mine ? h('span', { class: 'chip', text: mine === 'attacker' ? T('Tu attaquais') : T('Tu défendais') }) : null,
      b.rounds ? h('span', { class: 'chip muted', text: b.rounds + ' ' + T('tour(s)') }) : null,
      b.moonChance !== null ? h('span', { class: 'chip ' + (b.moonCreated ? 'good' : 'muted'), text: (b.moonCreated ? T('Lune créée') : T('Chance de lune')) + ' ' + b.moonChance + U('pct') }) : null));
    const grid = h('div', { class: 'tr-mgrid' });
    if (b.loot && (b.loot.metal || b.loot.crystal || b.loot.deuterium)) grid.append(resBlock(mine === 'defender' ? 'Butin volé' : 'Butin' + (b.lootPct ? ' (' + b.lootPct + ' %)' : ''), b.loot, mine === 'defender' ? 'bad' : 'good'));
    if (b.debris && (b.debris.metal || b.debris.crystal || b.debris.deuterium)) grid.append(resBlock('Champ de débris', b.debris));
    b.sides.forEach((s) => { if (s.lostValue !== null) grid.append(stat('Pertes ' + (s.side === mine ? '(toi)' : '(adversaire)'), short(s.lostValue), s.side === mine && s.lostValue > 0 ? 'bad' : '', T('sur') + ' ' + short(s.engaged) + ' ' + T('engagés'))); });
    out.push(grid);
    const sides = h('div', { class: 'tr-msides' });
    b.sides.forEach((s) => {
      const col = h('div', { class: 'tr-mside ' + (s.side === mine ? 'me' : '') }, h('h3', {}, T(SIDE[s.side]), b.winner === s.side ? h('span', { class: 'chip good', text: T('vainqueur') }) : null));
      if (!s.fleets.length) col.append(h('p', { class: 'muted small', text: T('Pas de flotte dans le rapport.') }));
      s.fleets.forEach((f) => {
        col.append(h('div', { class: 'tr-mfleet' },
          h('strong', { text: (f.name || T('Inconnu')) + (f.alliance ? ' [' + f.alliance + ']' : '') }), f.me ? h('span', { class: 'chip ally', text: T('toi') }) : null,
          f.coords ? h('span', { class: 'muted small', text: f.coords }) : null));
        if (!f.units.length) { col.append(h('p', { class: 'muted small', text: T('Aucune unité (ou détail non transmis).') })); return; }
        const tb = h('tbody');
        f.units.forEach((u) => tb.append(h('tr', { class: u.defense ? 'def' : '' },
          h('th', { scope: 'row', title: T(u.name) }, h('span', { class: 'full', text: T(u.name) }), h('span', { class: 'abbr', text: u.short })),
          h('td', { class: 'num', text: full(u.start) }),
          h('td', { class: 'num ' + (u.lost ? 'bad' : 'muted'), text: u.left === null ? '?' : u.lost ? '−' + full(u.lost) : '0' }),
          h('td', { class: 'num', text: u.left === null ? '?' : full(u.left) }))));
        col.append(h('div', { class: 'table-wrap' }, h('table', { class: 't tr-units' },
          h('thead', {}, h('tr', {}, h('th', { scope: 'col', text: T('Unité') }), h('th', { scope: 'col', class: 'num', text: T('Engagées') }), h('th', { scope: 'col', class: 'num', text: T('Perdues') }), h('th', { scope: 'col', class: 'num', text: T('Restantes') }))),
          tb)));
      });
      if (s.estimated) col.append(h('p', { class: 'muted small', text: T('Pertes par type estimées à proportion : le rapport ne donne que leur valeur totale.') }));
      sides.append(col);
    });
    out.push(sides);
    return out;
  }

  function render(r) {
    const kids = [];
    title.textContent = T(r.kindLabel) + (r.resultLabel ? ' · ' + T(r.resultLabel) : '');
    kids.push(h('p', { class: 'tr-mmeta muted' },
      h('span', { text: r.when }),
      r.coords ? (r.coordsUrl ? h('a', { href: r.coordsUrl, text: '[' + r.coords + ']' }) : h('span', { text: '[' + r.coords + ']' })) : null,
      r.note ? h('span', {}, T(r.kind === 'combat' ? 'contre' : 'note') + ' ', h('strong', { text: r.note })) : null));
    if (r.kind === 'anomaly') { renderOrion(r); return; }
    if (r.battle) kids.push(...renderBattle(r.battle, r));
    else {
      const grid = h('div', { class: 'tr-mgrid' });
      const res = r.resources;
      const sv = r.shipsValue || 0, hasRes = res.metal || res.crystal || res.deuterium;
      if (sv > 0) grid.append(stat('Gain total', short(r.msu + sv), 'good', T('ressources') + ' ' + short(r.msu) + ' + ' + T('vaisseaux') + ' ' + short(sv)));
      if (hasRes) grid.append(resBlock(r.kind === 'debris' ? 'Récolté' : r.kind === 'combat' && r.msu < 0 ? 'Butin volé' : sv > 0 ? 'Ressources' : 'Gains', res, r.msu < 0 ? 'bad' : 'good'));
      if (r.darkmatter) grid.append(stat('Antimatière', full(r.darkmatter), 'good'));
      if (r.artifacts) grid.append(stat('Artéfacts', full(r.artifacts), 'good'));
      if (r.lfExp) { const LFN = { humans: 'Humains', rocktal: 'Roctas', mechas: 'Mécas', kaelesh: 'Kaeleshs' };
        grid.append(stat('XP formes de vie', '+' + full(r.lfExp), 'good', Object.keys(r.lfExpBy || {}).map((k) => T(LFN[k] || k) + ' +' + full(r.lfExpBy[k])).join(' · '))); }
      if (r.ships) grid.append(stat(r.kind === 'debris' ? 'Recycleurs' : 'Vaisseaux', full(r.ships)));
      if (r.lost) grid.append(stat('Pertes', short(r.lost), 'bad'));
      if (r.enemyLost) grid.append(stat('Pertes infligées', short(r.enemyLost)));
      if (r.debris) grid.append(stat('Débris créés', short(r.debris)));
      if (grid.children.length) kids.push(grid);
      if (r.shipsFound && r.shipsFound.length) {
        kids.push(h('div', { class: 'table-wrap' }, h('table', { class: 't tr-mships' },
          h('caption', { class: 'l', text: T('Vaisseaux reçus') + ' — ' + T('valeur au coût de construction') }),
          h('thead', {}, h('tr', {}, h('th', { scope: 'col', text: T('Type') }), h('th', { class: 'num', scope: 'col', text: T('Nombre') }), h('th', { class: 'num', scope: 'col', text: T('Valeur') }))),
          h('tbody', {}, r.shipsFound.map((x) => h('tr', {}, h('th', { scope: 'row', text: T(x.label) }), h('td', { class: 'num', text: full(x.n) }), h('td', { class: 'num', text: short(x.value) })))))));
      }
      else kids.push(h('p', { class: 'muted', text: T('Rien de gagné ni de perdu.') }));
      if (r.kind === 'combat' && !r.hasRaw) kids.push(h('p', { class: 'muted small', text: T('Rapport ancien : le détail des flottes n\'a pas été transmis (extension antérieure à la version 1.32).') }));
    }
    if (r.text) {
      // Le texte commence par le titre (date + objet) : on ne le répète pas
      let txt = r.text;
      if (r.title && txt.indexOf(r.title) === 0) txt = txt.slice(r.title.length).trim();
      if (txt) kids.push(h('div', { class: 'tr-mtext' }, h('span', { class: 'l', text: T('Message du jeu') }), h('blockquote', { text: txt })));
    }
    body.replaceChildren(...kids);
  }

  // Message du jeu remis en forme comme dans la messagerie : phrase (coordonnées en gras), puis blocs « Récompense reçue » / « Butin »
  // en grille nom · quantité. Si le texte ne se laisse pas découper, il est affiché tel quel.
  function gameMsg(txt) {
    const HEAD = /(Récompense reçue|Butin|Reward received|Loot)/i;
    const parts = txt.split(HEAD);
    const intro = parts[0].replace(/\s+\.\s*$/, '.').trim();
    const RESC = { 'métal': COLORS.metal, 'metal': COLORS.metal, 'cristal': COLORS.crystal, 'crystal': COLORS.crystal, 'deutérium': COLORS.deuterium, 'deuterium': COLORS.deuterium, 'antimatière': COLORS.darkmatter, 'dark matter': COLORS.darkmatter };
    const sentence = h('p', { class: 'tro-gintro' });
    intro.split(/(\[\d+:\d+:\d+\])/).forEach((x) => { if (/^\[\d+:\d+:\d+\]$/.test(x)) sentence.append(h('strong', { text: x })); else if (x) sentence.append(x.replace(/`/g, '’')); });
    const wrap = h('div', { class: 'tro-gmsg' }, sentence);
    let any = false;
    for (let i = 1; i < parts.length; i += 2) {
      const items = [], re = /([^\d]+?)\s+(\d{1,3}(?:[.\u00a0\u202f ]\d{3})+|\d+)(?=\s|$)/g;
      let m; while ((m = re.exec(parts[i + 1] || ''))) items.push([m[1].replace(/^[\s.:]+/, '').trim(), m[2]]);
      if (!items.length) continue;
      any = true;
      wrap.append(h('div', { class: 'tro-gblock' }, h('span', { class: 'tro-ghead', text: T(parts[i]) }),
        h('div', { class: 'tro-ggrid' }, items.map(([n, q]) => {
          const c = RESC[n.toLowerCase()];
          return h('div', { class: 'tro-gitem' }, h('i', { class: 'tro-gdot' + (c ? '' : ' ship'), style: c ? 'background:' + c : null }), h('span', { class: 'n', text: T(n) }), h('span', { class: 'q', text: q }));
        }))));
    }
    return any || intro ? wrap : h('blockquote', { text: txt });
  }

  // Récompense Orion : bandeau, composition du gain, vaisseaux en cartes, message du jeu replié
  function renderOrion(r) {
    title.textContent = T('Récompense Orion');
    const res = r.resources, sv = r.shipsValue || 0, resV = res.metal + res.crystal * 1.5 + res.deuterium * 3, total = resV + sv;
    const coordsEl = (c, url) => url ? h('a', { href: url, text: '[' + c + ']' }) : h('span', { text: '[' + c + ']' });
    const rk = r.rank && r.rank.of > 1 ? r.rank : null;
    const hero = h('div', { class: 'tro-hero' },
      h('div', { class: 'tro-hero-l' },
        h('span', { class: 'tro-kicker', text: T('Mission d\'anomalie') }),
        h('h3', { class: 'tro-mission', text: r.mission || T('Récompense') }),
        h('p', { class: 'tro-route' }, r.coords ? coordsEl(r.coords, r.coordsUrl) : null,
          r.dest ? h('span', { class: 'tro-arrow', 'aria-hidden': 'true', text: '→' }) : null,
          r.dest ? h('span', {}, (r.dest.place ? T(r.dest.place) + ' ' : '') + '[' + r.dest.coords + ']') : null,
          h('span', { class: 'tro-when', text: r.when }))),
      h('div', { class: 'tro-hero-r' },
        h('span', { class: 'tro-total', 'data-count': String(Math.round(total)), text: short(total) }),
        h('span', { class: 'tro-unit', text: 'MSU' }),
        rk ? h('span', { class: 'tro-rank' + (rk.rank === 1 ? ' top' : '') }, rk.rank === 1 ? '★ ' + T('Meilleure récompense') : rk.rank + (rk.rank === 1 ? 're' : 'e') + ' ' + T('sur') + ' ' + rk.of) : null));
    const kids = [hero];
    // Composition : ressources (par type) et vaisseaux, sur une même barre
    if (total > 0) {
      const parts = [['metal', res.metal, COLORS.metal, 'Métal'], ['crystal', res.crystal * 1.5, COLORS.crystal, 'Cristal'], ['deuterium', res.deuterium * 3, COLORS.deuterium, 'Deutérium'], ['ships', sv, COLORS.ships, 'Vaisseaux']].filter((p) => p[1] > 0);
      const bar = h('div', { class: 'tro-bar', role: 'img', 'aria-label': parts.map((p) => T(p[3]) + ' ' + pct(p[1] / total * 100)).join(', ') },
        parts.map((p) => h('i', { style: 'flex:' + p[1] + ';background:' + p[2], title: T(p[3]) + ' · ' + short(p[1]) + ' MSU' })));
      const leg = h('div', { class: 'tro-legend' }, parts.map((p) => h('div', {},
        h('i', { class: 'sw', style: 'background:' + p[2] }),
        h('span', { class: 'n', text: T(p[3]) }),
        h('strong', { text: p[0] === 'ships' ? short(sv) : short(res[p[0]]) }),
        h('span', { class: 'muted', text: pct(p[1] / total * 100) }))));
      kids.push(h('section', { class: 'tro-comp' }, h('span', { class: 'l', text: T('Composition du gain') }), bar, leg));
    }
    if (r.items && r.items.length) kids.push(h('section', { class: 'tro-ships' }, h('span', { class: 'l', text: T('Objets reçus') }),
      h('div', { class: 'tro-grid' }, r.items.map((it) => h('div', { class: 'tro-card best' }, h('span', { class: 'tro-cn', text: '🎁 ' + T('Objet') }), h('span', { class: 'tro-cq', style: 'font-size:16px', text: it.name }), h('span', { class: 'tro-cv', text: '×' + full(it.n || 1) }))))));
    const extra = [];
    if (r.darkmatter) extra.push([T('Antimatière'), full(r.darkmatter)]);
    if (r.artifacts) extra.push([T('Artéfacts'), full(r.artifacts)]);
    if (r.lfExp) extra.push([T('XP formes de vie'), '+' + full(r.lfExp)]);
    if (extra.length) kids.push(h('div', { class: 'tro-extra' }, extra.map((x) => h('div', {}, h('span', { class: 'muted', text: x[0] }), h('strong', { text: x[1] })))));
    // Vaisseaux : une carte par type, triées par valeur ; barre = part de la valeur des vaisseaux
    if (r.shipsFound && r.shipsFound.length) {
      const list = r.shipsFound.slice().sort((a, b) => b.value - a.value), top = list[0].value || 1, svc = list.reduce((t, x) => t + x.value, 0) || sv;
      kids.push(h('section', { class: 'tro-ships' },
        h('div', { class: 'tro-ships-h' }, h('span', { class: 'l', text: T('Vaisseaux reçus') }), h('span', { class: 'muted small', text: full(r.ships || list.reduce((t, x) => t + x.n, 0)) + ' ' + T('vaisseaux') + ' · ' + short(sv) + ' MSU ' + T('au coût de construction') })),
        h('div', { class: 'tro-grid' }, list.map((x, i) => h('div', { class: 'tro-card' + (i === 0 ? ' best' : '') },
          h('span', { class: 'tro-cn', text: T(x.label) }),
          h('span', { class: 'tro-cq', text: full(x.n) }),
          h('span', { class: 'tro-cbar' }, h('i', { style: 'width:' + Math.max(3, x.value / top * 100).toFixed(1) + '%' })),
          h('span', { class: 'tro-cv' }, short(x.value) + ' MSU', h('span', { class: 'muted', text: ' · ' + pct(svc ? x.value / svc * 100 : 0) })))))));
    } else if (!total && !(r.items && r.items.length)) kids.push(h('p', { class: 'muted', text: T('Rien de gagné.') }));
    if (r.text) {
      let txt = r.text; if (r.title && txt.indexOf(r.title) === 0) txt = txt.slice(r.title.length).trim();
      if (txt) kids.push(h('details', { class: 'tro-msg' }, h('summary', { text: T('Message du jeu') }), gameMsg(txt)));
    }
    body.replaceChildren(...kids);
    // Compteur du gain total (sauf mouvement réduit)
    const tEl = $('.tro-total', body);
    if (tEl && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) {
      const t0 = performance.now(), D = 700;
      (function step(now) { const k = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - k, 3); tEl.textContent = short(total * e); if (k < 1) requestAnimationFrame(step); else tEl.textContent = short(total); })(t0);
    }
  }

  async function open(id, from) {
    opener = from || document.activeElement;
    current = id;
    title.textContent = T('Détail du rapport');
    body.replaceChildren(h('p', { class: 'muted', text: T('Chargement…') }));
    back.hidden = false; document.body.classList.add('tr-noscroll');
    box.focus();
    try {
      const res = await fetch('/compte/suivi/rapport/' + id, { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
      if (!res.ok) throw new Error(res.status === 401 ? T('Session expirée : recharge la page.') : T('Rapport introuvable.'));
      const r = await res.json();
      if (current !== id) return;
      render(r);
      const c = $('[data-close]', back); if (c) c.focus();
    } catch (e) {
      body.replaceChildren(h('p', { class: 'bad', text: e.message || T('Impossible de charger le rapport.') }));
    }
  }
  // Ouverture : bouton « Détail », clic sur la ligne (hors liens), records
  document.addEventListener('click', (e) => {
    const t = e.target.closest && e.target.closest('[data-report]');
    if (!t || back.contains(t)) return;
    if (e.target.closest('a') || (e.target.closest('button') && !e.target.closest('button[data-report]'))) return;
    e.preventDefault();
    const btn = t.matches('button') ? t : $('button[data-report]', t);
    open(+t.dataset.report, btn || t);
  });
})();

// Statistiques par jour : afficher / réduire les jours plus anciens que les 14 derniers
document.addEventListener('click', function (e) {
  var b = e.target.closest && e.target.closest('.tr-more-btn'); if (!b) return;
  (function () {
    var open = b.getAttribute('aria-expanded') !== 'true';
    document.querySelectorAll('#par-jour .tr-more').forEach(function (r) { r.hidden = !open; });
    b.setAttribute('aria-expanded', String(open));
    b.textContent = open ? 'Réduire aux 14 derniers jours' : 'Voir les ' + b.dataset.n + ' jours précédents';
  })();
});

// ---------- Apparitions au défilement, compteurs, sommaire actif ----------
(function () {
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var els = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window) || reduce) { els.forEach(function (e) { e.classList.add('in'); }); }
  else {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); if (e.target.classList.contains('tr-kpis')) count(e.target); } }); }, { rootMargin: '0px 0px -8% 0px' });
    els.forEach(function (e) { io.observe(e); });
  }
  // Compteurs des indicateurs : « +12,63 Md », « 41,7 × », « 100 % », « 523 »
  function count(root) {
    if (reduce) return;
    root.querySelectorAll('.kpi .value').forEach(function (v) {
      // Séparateurs de la langue affichée : « 12,63 » (fr, de, es) ou « 12.63 » (en)
      var lang = document.documentElement.lang || 'fr', ds = (1.5).toLocaleString(lang).charAt(1), ts = ds === ',' ? '.' : ',';
      var t = v.textContent, m = /^([^\d]*)(\d[\d\s\u202f\u00a0.,]*\d|\d)(.*)$/.exec(t.trim());
      if (!m) return;
      var raw = m[2].replace(/[\s\u202f\u00a0]/g, '').split(ts).join(''), dec = (raw.split(ds)[1] || '').length, target = parseFloat(raw.replace(ds, '.'));
      if (!isFinite(target) || target === 0) return;
      var t0 = performance.now(), D = 900;
      (function step(now) {
        var k = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - k, 3), x = target * e;
        v.textContent = m[1] + x.toLocaleString(lang, { minimumFractionDigits: dec, maximumFractionDigits: dec }) + m[3];
        if (k < 1) requestAnimationFrame(step); else v.textContent = t;
      })(t0);
    });
  }
  // Onglets : chaque chapitre (titre .tr-chapter et ce qui le suit) devient un panneau ; un seul affiché à la fois
  var nav = document.querySelector('.tr-nav');
  var heads = [].slice.call(document.querySelectorAll('.tr-chapter'));
  if (nav && heads.length > 1) {
    var panels = {};
    heads.forEach(function (h, i) {
      var p = document.createElement('div');
      p.className = 'tr-panel'; p.id = 'tab-' + h.id; p.setAttribute('role', 'tabpanel'); p.setAttribute('aria-labelledby', 'tl-' + h.id);
      h.parentNode.insertBefore(p, h);
      var n = h.nextSibling;
      while (n && !(n.nodeType === 1 && (n.classList.contains('tr-chapter') || n.classList.contains('tr-modal-back') || n.hasAttribute('data-modal')))) { var nx = n.nextSibling; p.appendChild(n); n = nx; }
      p.insertBefore(h, p.firstChild);
      var num = h.querySelector('span'); if (num) num.textContent = String(i + 1).padStart(2, '0');
      panels[h.id] = p;
    });
    var tabs = [].slice.call(nav.querySelectorAll('a')).filter(function (a) { return panels[a.getAttribute('href').slice(1)]; });
    nav.setAttribute('role', 'tablist');
    tabs.forEach(function (a) { var id = a.getAttribute('href').slice(1); a.setAttribute('role', 'tab'); a.id = 'tl-' + id; a.setAttribute('aria-controls', 'tab-' + id); });
    var show = function (id, push) {
      if (!panels[id]) id = heads[0].id;
      Object.keys(panels).forEach(function (k) { panels[k].hidden = k !== id; });
      tabs.forEach(function (a) { var on = a.getAttribute('href') === '#' + id; a.classList.toggle('on', on); a.setAttribute('aria-selected', String(on)); a.tabIndex = on ? 0 : -1; if (on) a.scrollIntoView({ block: 'nearest', inline: 'nearest' }); });
      var p = panels[id]; p.classList.remove('tr-enter'); void p.offsetWidth; p.classList.add('tr-enter');
      p.querySelectorAll('.reveal').forEach(function (e) { e.classList.add('in'); });
      if (push) history.replaceState(null, '', '#' + id);
      // Graphiques d'un panneau qui devient visible : un léger redimensionnement pour qu'ils prennent la bonne largeur
      window.dispatchEvent(new Event('scroll'));
    };
    tabs.forEach(function (a, i) {
      a.addEventListener('click', function (e) { e.preventDefault(); var id = a.getAttribute('href').slice(1); show(id, true); if (window.RGTrack) window.RGTrack.reloadPanel(panels[id], id); var top = nav.getBoundingClientRect().top + window.scrollY - 8; if (window.scrollY > top) window.scrollTo({ top: top, behavior: 'smooth' }); });
      a.addEventListener('keydown', function (e) { var j = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : -1; if (j < 0 || j >= tabs.length) return; e.preventDefault(); tabs[j].focus(); tabs[j].click(); });
    });
    // Liens internes (#journal, #partage…) et hash au chargement : ouvrent le bon onglet
    var fromHash = function () { var id = location.hash.slice(1); var p = id && (panels[id] || (document.getElementById(id) && document.getElementById(id).closest('.tr-panel'))); show(p ? p.id.replace(/^tab-/, '') : heads[0].id, false); };
    window.addEventListener('hashchange', fromHash);
    document.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('a[href^="#"]'); if (!a || a.closest('.tr-nav')) return; var id = a.getAttribute('href').slice(1); var t = document.getElementById(id); var p = t && t.closest('.tr-panel'); if (p && p.hidden) { e.preventDefault(); show(p.id.replace(/^tab-/, ''), true); setTimeout(function () { t.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60); } });
    fromHash();
    // Fond de la barre seulement quand elle est collée en haut
    // (position réelle à chaque fois : la hauteur des onglets change, une position mémorisée au chargement devient fausse)
    var stick = function () { nav.classList.toggle('stuck', window.scrollY > 0 && nav.getBoundingClientRect().top <= 1); };
    window.addEventListener('scroll', stick, { passive: true }); window.addEventListener('resize', stick); stick();
  }
})();

/* Infobulle des histogrammes jour par jour */
(function () {
  var tip = null;
  document.addEventListener('mouseover', function (e) {
    var t = e.target.closest && e.target.closest('.tr-evo .hit'); if (!t) { if (tip) tip.hidden = true; return; }
    if (!tip) { tip = document.createElement('div'); tip.className = 'tr-tip'; document.body.appendChild(tip); }
    var r = t.getBoundingClientRect(); tip.textContent = t.getAttribute('data-tip'); tip.hidden = false;
    var bar = t.previousElementSibling && t.previousElementSibling.classList.contains('bar') ? t.previousElementSibling.getBoundingClientRect() : r;
    tip.style.left = (r.left + r.width / 2) + 'px'; tip.style.top = Math.max(8, bar.top) + 'px';
  });
  window.addEventListener('scroll', function () { if (tip) tip.hidden = true; }, { passive: true });
})();
