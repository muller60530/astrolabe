/* Radar Galactique — page publique d'un combat partagé : affichage dans le design choisi, copie et réutilisation. */
(function () {
  'use strict';
  const R = window.RadarReport;
  const root = document.querySelector('[data-combat-view]');
  const dataEl = document.getElementById('combat-data');
  if (!R || !root || !dataEl) return;
  const T = window.T || ((x) => x);
  const D = JSON.parse(dataEl.textContent);
  const B = D.battle;
  B.harvests = D.harvests || [];
  const opts = Object.assign({ lang: (document.documentElement.lang || 'fr').slice(0, 2) }, D.opts || {});
  const stage = root.querySelector('[data-cr-stage]');
  const skins = root.querySelector('[data-cr-skins]');
  const M = () => R.model(B, opts);

  // Même rendu que l'image du convertisseur : le design, la disposition et les options choisis à l'enregistrement
  const canvas = document.createElement('canvas');
  canvas.className = 'cr-canvas';
  canvas.setAttribute('role', 'img');
  function draw() {
    const m = M();
    R.drawCard(canvas, m, opts);
    canvas.setAttribute('aria-label', m.title);
    if (canvas.parentNode !== stage) { stage.innerHTML = ''; stage.appendChild(canvas); }
    skins.innerHTML = '';
    for (const k in R.SKINS) {
      const S = R.SKINS[k];
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'cv-skin'; b.title = S.label; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(k === opts.skin));
      b.style.background = S.thumb ? 'url(' + S.thumb + ') right center/cover,' + S.bg[1] : 'linear-gradient(135deg,' + S.bg[0] + ',' + S.bg[1] + ')'; b.style.color = S.ink;
      b.innerHTML = '<span class="pv" aria-hidden="true"><i style="background:' + S.accent + ';width:46%"></i><i style="background:' + S.att + ';width:72%"></i><i style="background:' + S.def + ';width:58%"></i></span><span class="nm"></span>';
      b.querySelector('.nm').textContent = T(S.label);
      b.addEventListener('click', () => { opts.skin = k; draw(); });
      skins.appendChild(b);
    }
  }
  draw();

  const flash = (btn, msg) => { const old = btn.textContent; btn.textContent = msg; setTimeout(() => { btn.textContent = old; }, 1400); };
  const copy = (btn, s) => { if (navigator.clipboard) navigator.clipboard.writeText(s).then(() => flash(btn, T('Copié'))); };
  const act = (k, fn) => { const b = root.querySelector('[data-cr="' + k + '"]'); if (b) b.addEventListener('click', () => fn(b)); };
  act('link', (b) => { if (navigator.share && /Mobi|Android/i.test(navigator.userAgent)) navigator.share({ title: document.title, url: location.href }).catch(() => {}); else copy(b, location.href); });
  act('discord', (b) => copy(b, R.toDiscord(M(), opts) + '\n' + location.href));
  act('bbcode', (b) => copy(b, R.toBBCode(M(), opts) + '\n[url=' + location.href + ']' + location.href + '[/url]'));
  act('png', () => {
    const c = document.createElement('canvas');
    R.drawCard(c, M(), opts);
    const a = document.createElement('a'); a.download = 'combat-radar-galactique.png'; a.href = c.toDataURL('image/png'); a.click();
  });
  act('edit', () => {
    try { sessionStorage.setItem('radar.convert.open', JSON.stringify({ battle: B, harvests: B.harvests, opts })); } catch (e) {}
    location.href = '/outils/convertisseur';
  });
  const sim = root.querySelector('[data-cr="sim"]');
  if (sim) {
    const pick = (role) => { const o = {}; B.participants.filter((p) => p.role === role).forEach((p) => { for (const id in p.start) o[id] = (o[id] || 0) + (+p.start[id] || 0); }); return Object.keys(o).filter((id) => o[id] > 0).map((id) => id + ':' + o[id]).join(','); };
    const tech = (role) => { const p = B.participants.find((x) => x.role === role); return p && p.tech ? [p.tech.weapons, p.tech.shields, p.tech.armour].map((x) => x == null ? 0 : +(x / 10).toFixed(1)).join(',') : ''; };
    sim.href = '/outils/simulateur#' + new URLSearchParams({ a: pick('attacker'), d: pick('defender'), ta: tech('attacker'), td: tech('defender') }).toString();
  }
})();
