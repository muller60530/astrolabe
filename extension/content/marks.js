/*
 * Joueurs et alliances marqués en couleur (comme les listes colorées d'AntiGame).
 * Les marques restent dans ce navigateur, par univers : { joueur (identifiant du jeu) | alliance (sigle) → couleur }.
 * Elles colorent le nom partout où le jeu l'affiche avec son identifiant (galaxie, classements, alliance…),
 * et la ligne de la galaxie. On marque depuis la fiche d'un joueur (clic sur son pseudo en galaxie).
 * Réglage : « gx.colors » (actif par défaut).
 */
(function () {
  'use strict';
  const api = globalThis.browser || chrome;
  const host = location.host;
  const COLORS = [['red', '#ff4d4d', 'Ennemi'], ['orange', '#ff9a3c', 'À surveiller'], ['yellow', '#f2d23c', 'Cible'], ['green', '#4cd964', 'Ami'], ['blue', '#4ea3ff', 'Allié'], ['violet', '#b78cff', 'Autre']];
  const HEX = Object.fromEntries(COLORS.map(([k, c]) => [k, c]));
  let all = {}, UI = {};
  const mine = () => Object.assign({ p: {}, a: {}, n: {} }, all[host]);
  const on = () => UI['gx.colors'] !== false;

  const css = document.createElement('style');
  css.textContent = '.radar-mk-note{margin-left:3px;cursor:help;font-size:11px}.mk .mkn{flex-basis:100%;width:100%;margin-top:4px;resize:vertical;font:11px/1.35 Verdana,Arial,sans-serif;background:#0d1620;color:#cfe3f5;border:1px solid #2c3b4b;border-radius:3px;padding:3px 5px}' + COLORS.map(([k, c]) => `.radar-mk-${k}{color:${c}!important;font-weight:700}.radar-mkrow-${k}{box-shadow:inset 3px 0 0 ${c}}`).join('');
  (document.head || document.documentElement).appendChild(css);

  function apply() {
    const m = mine();
    document.querySelectorAll('[class*="radar-mk-"], [class*="radar-mkrow-"]').forEach((n) => {
      n.className = n.className.replace(/\s*radar-mk(row)?-\w+/g, '');
    });
    document.querySelectorAll('.radar-mk-note').forEach((x) => x.remove());
    if (!on()) return;
    document.querySelectorAll('[rel^="player"]').forEach((n) => {
      const id = (/^player(\d+)$/.exec(n.getAttribute('rel')) || [])[1];
      // Note sur le joueur : 📝 après son nom, le texte au survol
      const note = id && m.n[id];
      if (note && !(n.nextElementSibling && n.nextElementSibling.classList.contains('radar-mk-note'))) {
        const s2 = document.createElement('span'); s2.className = 'radar-mk-note'; s2.textContent = '📝'; s2.title = note; n.after(s2);
      }
      const c = id && m.p[id];
      if (!c) return;
      n.classList.add('radar-mk-' + c);
      const row = n.closest('.galaxyRow, #galaxytable tr.row, #galaxyContent .row');
      if (row) row.classList.add('radar-mkrow-' + c);
    });
    if (Object.keys(m.a).length) {
      document.querySelectorAll('.cellAlliance, .allytagwrapper, .ally-tag, [rel^="alliance"]').forEach((n) => {
        const tag = (n.textContent || '').replace(/[\[\]\s]/g, '').trim();
        const c = tag && m.a[tag.toLowerCase()];
        if (!c) return;
        n.classList.add('radar-mk-' + c);
        const row = n.closest('.galaxyRow, #galaxytable tr.row, #galaxyContent .row');
        if (row && ![...row.classList].some((x) => x.startsWith('radar-mkrow-'))) row.classList.add('radar-mkrow-' + c);
      });
    }
  }

  function save(kind, key, color) {
    const m = Object.assign({ p: {}, a: {}, n: {} }, all[host]);
    m[kind] = Object.assign({}, m[kind]);
    if (color) m[kind][key] = color; else delete m[kind][key];
    all = Object.assign({}, all, { [host]: m });
    api.storage.local.set({ marks: all });
    apply();
  }

  /** Palette pour la fiche joueur : kind 'p' (identifiant du jeu) ou 'a' (sigle d'alliance). */
  function palette(kind, key, label) {
    const wrap = document.createElement('div'); wrap.className = 'mk';
    const cur = mine()[kind][kind === 'a' ? String(key).toLowerCase() : String(key)];
    const lab = document.createElement('span'); lab.className = 'mkl'; lab.textContent = label; wrap.append(lab);
    COLORS.forEach(([k, c, name]) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'mkb' + (cur === k ? ' on' : ''); b.style.background = c; b.title = name;
      b.addEventListener('click', () => { save(kind, kind === 'a' ? String(key).toLowerCase() : String(key), k); wrap.querySelectorAll('.mkb').forEach((x) => x.classList.toggle('on', x === b)); });
      wrap.append(b);
    });
    const x = document.createElement('button'); x.type = 'button'; x.className = 'mkb none'; x.textContent = '✕'; x.title = 'Retirer la marque';
    x.addEventListener('click', () => { save(kind, kind === 'a' ? String(key).toLowerCase() : String(key), null); wrap.querySelectorAll('.mkb').forEach((y) => y.classList.remove('on')); });
    wrap.append(x);
    // Note libre sur le joueur (flotte vue, horaires, diplomatie…), gardée dans ce navigateur
    if (kind === 'p') {
      const ta = document.createElement('textarea'); ta.className = 'mkn'; ta.rows = 2; ta.maxLength = 500;
      ta.placeholder = 'Note sur ce joueur (gardée dans ton navigateur)'; ta.value = mine().n[String(key)] || '';
      let tm = 0;
      ta.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => save('n', String(key), ta.value.trim() || null), 400); });
      wrap.append(ta);
    }
    return wrap;
  }
  window.RadarMarks = { palette, colors: COLORS, hex: HEX, get: () => mine() };

  api.storage.local.get(['marks', 'inPageUI'], (s) => { all = (s && s.marks) || {}; UI = (s && s.inPageUI) || {}; apply(); });
  api.storage.onChanged.addListener((ch) => {
    if (ch.marks) all = ch.marks.newValue || {};
    if (ch.inPageUI) UI = ch.inPageUI.newValue || {};
    if (ch.marks || ch.inPageUI) apply();
  });
  let t = 0;
  new MutationObserver((list) => {
    if (list.every((r) => [...r.addedNodes].every((n) => n.nodeType !== 1 || (n.className && String(n.className).startsWith('radar'))))) return;
    clearTimeout(t); t = setTimeout(apply, 250);
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
