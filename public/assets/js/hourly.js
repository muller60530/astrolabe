/* Progression heure par heure : filtre de période, barre de répartition et horloge d'activité. */
(function () {
  'use strict';
  const U = (k) => (window.RGNum ? window.RGNum.u(k) : ({ G: '\u00a0Md', M: '\u00a0M', k: '\u00a0k', pct: '\u202f%' })[k]);
  const box = document.querySelector('[data-hourly]');
  if (!box) return;
  const LOC = document.documentElement.lang || 'fr';
  const T = (s) => (window.T ? window.T(s) : s);
  const TYPES = { eco: 'Bâtiments', research: 'Recherche', fleet: 'Flotte', defense: 'Défense', lf: 'Formes de vie' };
  const rows = Array.prototype.slice.call(box.querySelectorAll('tbody tr'));
  const fmt = (v) => Math.round(v).toLocaleString(LOC);

  function render(hours) {
    const sum = {}, clock = new Array(24).fill(0);
    Object.keys(TYPES).forEach((k) => { sum[k] = 0; });
    let total = 0, shown = 0;
    rows.forEach((r) => {
      const on = +r.dataset.age < hours;
      r.hidden = !on;
      if (!on) return;
      shown++;
      total += +r.dataset.total;
      Object.keys(TYPES).forEach((k) => { sum[k] += Math.max(0, +r.dataset[k]); });
      if (+r.dataset.total !== 0) clock[+r.dataset.h]++;
    });
    const pos = Object.values(sum).reduce((a, b) => a + b, 0);
    const bar = box.querySelector('[data-sumbar]'), leg = box.querySelector('[data-sumlegend]'), clk = box.querySelector('[data-clock]');
    if (!bar) return;
    bar.innerHTML = ''; leg.innerHTML = ''; clk.innerHTML = '';
    Object.keys(TYPES).forEach((k) => {
      if (pos > 0 && sum[k] > 0) { const s = document.createElement('span'); s.className = 't-' + k; s.style.width = (100 * sum[k] / pos).toFixed(1) + '%'; s.title = T(TYPES[k]) + ' : +' + fmt(sum[k]); bar.appendChild(s); }
      const d = document.createElement('div'); d.className = 'hr-leg';
      d.innerHTML = '<i class="hr-sw t-' + k + '"></i><span class="l"></span><strong></strong><span class="p muted"></span>';
      d.querySelector('.l').textContent = T(TYPES[k]);
      d.querySelector('strong').textContent = sum[k] ? '+' + fmt(sum[k]) : '0';
      d.querySelector('.p').textContent = pos > 0 ? Math.round(100 * sum[k] / pos) + U('pct') : '';
      leg.appendChild(d);
    });
    const t = document.createElement('div'); t.className = 'hr-leg total';
    t.innerHTML = '<span class="l"></span><strong></strong><span class="p muted"></span>';
    t.querySelector('.l').textContent = T('Total');
    t.querySelector('strong').textContent = (total > 0 ? '+' : '') + fmt(total);
    t.querySelector('.p').textContent = T(shown + ' relevés');
    leg.appendChild(t);
    const max = Math.max(1, ...clock);
    clock.forEach((n, h) => {
      const c = document.createElement('span'); c.className = 'hr-h';
      c.style.setProperty('--a', n ? (0.25 + 0.75 * n / max).toFixed(2) : '0');
      c.title = h + ' h : ' + n;
      c.textContent = h % 3 === 0 ? h : '';
      clk.appendChild(c);
    });
  }
  box.querySelectorAll('[data-hrange]').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    box.querySelectorAll('[data-hrange]').forEach((x) => x.classList.toggle('on', x === a));
    render(+a.dataset.hrange);
  }));
  render(24);
})();
