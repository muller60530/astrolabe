/* Radar Galactique — comportements communs à toutes les pages. */
(function () {
  'use strict';
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const csrf = () => { const i = $('input[name=_csrf]'); return i ? i.value : ''; };

  // Recherche instantanée dans l'en-tête
  const input = $('[data-suggest]');
  if (input) {
    const box = input.parentElement.querySelector('.suggest');
    const base = input.getAttribute('data-suggest');
    const uniPath = base.replace('/api/v1', '').replace('/search', '');
    let timer = null, ctrl = null, idx = -1;
    const close = () => { box.hidden = true; box.innerHTML = ''; idx = -1; };
    const link = (href, label, extra) => {
      const a = document.createElement('a'); a.href = href;
      const s1 = document.createElement('span'); s1.textContent = label; a.appendChild(s1);
      if (extra) { const s2 = document.createElement('span'); s2.className = 'muted small'; s2.textContent = extra; a.appendChild(s2); }
      return a;
    };
    input.addEventListener('input', () => {
      clearTimeout(timer);
      const q = input.value.trim();
      if (q.length < 2) { close(); return; }
      timer = setTimeout(async () => {
        if (ctrl) ctrl.abort();
        ctrl = new AbortController();
        try {
          const r = await fetch(base + '?q=' + encodeURIComponent(q), { signal: ctrl.signal, headers: { Accept: 'application/json' } });
          if (!r.ok) return;
          const d = await r.json();
          box.innerHTML = '';
          (d.planets || []).slice(0, 3).forEach((p) => box.appendChild(link(uniPath + '/joueur/' + p.pid, p.galaxy + ':' + p.system + ':' + p.position + ' ' + (p.player_name || ''), p.name)));
          (d.players || []).slice(0, 6).forEach((p) => box.appendChild(link(uniPath + '/joueur/' + p.id, p.name + (p.tag ? ' [' + p.tag + ']' : ''), p.r_total ? 'rang ' + p.r_total : '')));
          (d.alliances || []).slice(0, 4).forEach((a) => box.appendChild(link(uniPath + '/alliance/' + a.id, '[' + a.tag + '] ' + a.name, a.member_count + ' membres')));
          box.hidden = box.children.length === 0;
          idx = -1;
        } catch (e) { /* requête annulée */ }
      }, 180);
    });
    input.addEventListener('keydown', (e) => {
      const items = $$('a', box);
      if (box.hidden || !items.length) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        idx = (idx + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        items.forEach((a, i) => a.classList.toggle('on', i === idx));
      } else if (e.key === 'Enter' && idx >= 0) { e.preventDefault(); location.href = items[idx].href; }
      else if (e.key === 'Escape') close();
    });
    document.addEventListener('click', (e) => { if (!input.parentElement.contains(e.target)) close(); });
  }

  // Copier un texte au clic
  // (délégué au document : marche aussi pour le contenu rechargé sans recharger la page)
  $$('[data-copy]').forEach((el) => { if (!el.title) el.title = 'Cliquer pour copier'; });
  document.addEventListener('click', (e) => {
    const el = e.target.closest && e.target.closest('[data-copy]'); if (!el) return;
    // data-copy="…" : copie cette valeur (lien) ; vide : copie le texte de l'élément
    const val = el.getAttribute('data-copy') || el.textContent.trim();
    navigator.clipboard && navigator.clipboard.writeText(val).then(() => {
      const old = el.textContent; el.textContent = 'Copié !'; setTimeout(() => { el.textContent = old; }, 1200);
    });
  });

  // Confirmation avant les actions destructrices : fenêtre du site (pas la boîte du navigateur).
  // RadarConfirm(message, { title, ok, cancel }) → Promise<boolean>, utilisable par les autres scripts.
  const TT = (x) => (window.T || String)(x);
  window.RadarConfirm = (message, o) => new Promise((resolve) => {
    o = o || {};
    const back = document.createElement('div'); back.className = 'rg-modal-back';
    const box = document.createElement('div'); box.className = 'rg-modal'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
    const h = document.createElement('h2'); h.id = 'rg-modal-t'; h.textContent = o.title || TT('Confirmer'); box.setAttribute('aria-labelledby', 'rg-modal-t');
    const p = document.createElement('p'); p.textContent = message || TT('Confirmer cette action ?');
    const row = document.createElement('div'); row.className = 'rg-modal-row';
    const no = document.createElement('button'); no.type = 'button'; no.textContent = o.cancel || TT('Annuler');
    const yes = document.createElement('button'); yes.type = 'button'; yes.className = 'danger'; yes.textContent = o.ok || TT('Confirmer');
    row.append(no, yes); box.append(h, p, row); back.append(box); document.body.append(back);
    const prev = document.activeElement;
    const close = (v) => { document.removeEventListener('keydown', key, true); back.remove(); if (prev && prev.focus) prev.focus(); resolve(v); };
    const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(false); } if (e.key === 'Tab') { e.preventDefault(); (document.activeElement === yes ? no : yes).focus(); } };
    document.addEventListener('keydown', key, true);
    back.addEventListener('click', (e) => { if (e.target === back) close(false); });
    no.addEventListener('click', () => close(false)); yes.addEventListener('click', () => close(true));
    requestAnimationFrame(() => no.focus());
  });
  // Boutons « danger » des formulaires : texte précis via data-confirm (sinon générique), puis envoi du formulaire
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('form button.danger, form button[data-confirm]');
    if (!b || b.dataset.confirmed === '1') return;
    e.preventDefault();
    window.RadarConfirm(b.dataset.confirm || TT('Confirmer cette action ?'), { title: b.dataset.confirmTitle, ok: b.dataset.confirmOk || b.textContent.trim() || undefined }).then((ok) => {
      if (!ok) return;
      b.dataset.confirmed = '1';
      if (b.form.requestSubmit) b.form.requestSubmit(b); else b.click();
      setTimeout(() => { delete b.dataset.confirmed; }, 1000);
    });
  }, true);

  // Notifications du navigateur (push web sans contenu : le service worker relit les alertes)
  const pushBtn = $('[data-webpush]');
  if (pushBtn) {
    const status = $('[data-webpush-status]');
    const say = (t) => { if (status) status.textContent = t; };
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) { pushBtn.disabled = true; say('Navigateur non compatible.'); }
    pushBtn.addEventListener('click', async () => {
      try {
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') { say('Autorisation refusée.'); return; }
        const reg = await navigator.serviceWorker.register('/sw.js');
        await navigator.serviceWorker.ready;
        const key = pushBtn.getAttribute('data-webpush');
        const raw = atob(key.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((key.length + 3) % 4));
        const arr = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
        const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: arr });
        const r = await fetch('/api/v1/me/webpush', { method: 'POST', credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf() }, body: JSON.stringify({ subscription: sub.toJSON() }) });
        say(r.ok ? 'Notifications activées sur ce navigateur.' : 'Échec de l\'enregistrement.');
        if (r.ok) setTimeout(() => location.reload(), 800);
      } catch (e) { say('Impossible d\'activer : ' + e.message); }
    });
  }
})();

// Admin : la case « Tous les pays » rend les autres cases inutiles.
(function () {
  var all = document.querySelector('#pays input[name="all"]');
  if (!all) return;
  var boxes = document.querySelectorAll('#pays input[name="c[]"]');
  function sync() { boxes.forEach(function (b) { b.disabled = all.checked; if (all.checked) b.checked = true; }); }
  all.addEventListener('change', sync); sync();
})();

// Page « Univers » : filtres et tri sans rechargement, gardés dans l'adresse.
(function () {
  var grid = document.getElementById('uni-grid');
  var tools = document.getElementById('uni-tools');
  if (!grid || !tools) return;
  tools.hidden = false;
  var cards = Array.prototype.slice.call(grid.querySelectorAll('.ucard'));
  var q = document.getElementById('uf-q');
  var sort = document.getElementById('uf-sort');
  var count = document.getElementById('uf-count');
  var empty = document.getElementById('uf-empty');
  var reset = document.getElementById('uf-reset');
  var togs = Array.prototype.slice.call(tools.querySelectorAll('.tog'));
  var T = window.T || function (s) { return s; };

  function pressed(attr) {
    return togs.filter(function (b) { return b.hasAttribute(attr) && b.getAttribute('aria-pressed') === 'true'; })
      .map(function (b) { return b.getAttribute(attr); });
  }
  function apply(save) {
    var text = (q.value || '').trim().toLowerCase();
    var speeds = pressed('data-speed').map(function (r) { return r.split('-').map(Number); });
    var cats = pressed('data-cat');
    var flags = pressed('data-flag');
    var shown = 0;
    cards.forEach(function (c) {
      var d = c.dataset, ok = true;
      if (text && d.name.indexOf(text) === -1) ok = false;
      if (ok && speeds.length) { var s = +d.speed; ok = speeds.some(function (r) { return s >= r[0] && s <= r[1]; }); }
      if (ok && cats.length) ok = cats.indexOf(d.cat) !== -1;
      if (ok && flags.indexOf('new') !== -1) ok = d.new === '1';
      if (ok && flags.indexOf('open') !== -1) ok = d.open === '1';
      c.hidden = !ok;
      if (ok) shown++;
    });
    var key = sort.value;
    var val = {
      players: function (d) { return -d.players; }, online: function (d) { return -d.online; },
      recent: function (d) { return -d.opened; }, old: function (d) { return +d.opened; },
      speed: function (d) { return -d.speed; }, number: function (d) { return +d.number; }
    }[key] || function (d) { return -d.players; };
    cards.slice().sort(function (a, b) { return val(a.dataset) - val(b.dataset) || a.dataset.number - b.dataset.number; })
      .forEach(function (c) { grid.appendChild(c); });
    count.textContent = T(shown + ' univers sur ' + cards.length);
    empty.hidden = shown > 0;
    var filtered = text || speeds.length || cats.length || flags.length;
    reset.hidden = !filtered;
    if (save) {
      var p = new URLSearchParams(location.search);
      ['q', 'eco', 'type', 'f', 'tri'].forEach(function (k) { p.delete(k); });
      if (text) p.set('q', text);
      if (speeds.length) p.set('eco', pressed('data-speed').join(','));
      if (cats.length) p.set('type', cats.join(','));
      if (flags.length) p.set('f', flags.join(','));
      if (key !== 'players') p.set('tri', key);
      history.replaceState(null, '', location.pathname + (p.toString() ? '?' + p : ''));
    }
  }
  // État initial depuis l'adresse.
  var p = new URLSearchParams(location.search);
  q.value = p.get('q') || '';
  if (p.get('tri')) sort.value = p.get('tri');
  var want = { 'data-speed': (p.get('eco') || '').split(','), 'data-cat': (p.get('type') || '').split(','), 'data-flag': (p.get('f') || '').split(',') };
  togs.forEach(function (b) {
    Object.keys(want).forEach(function (a) { if (b.hasAttribute(a) && want[a].indexOf(b.getAttribute(a)) !== -1) b.setAttribute('aria-pressed', 'true'); });
    b.addEventListener('click', function () { b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') === 'true' ? 'false' : 'true'); apply(true); });
  });
  q.addEventListener('input', function () { apply(true); });
  sort.addEventListener('change', function () { apply(true); });
  reset.addEventListener('click', function () { q.value = ''; togs.forEach(function (b) { b.setAttribute('aria-pressed', 'false'); }); apply(true); });
  apply(false);
  // Barre des pays : le pays choisi reste visible.
  var on = document.querySelector('.country-bar .on');
  if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'center' });
})();

// Onglets accessibles (role=tablist) : clic et flèches gauche/droite (relancé quand le contenu est remplacé sans rechargement).
function rgTablists(root) { (root || document).querySelectorAll('[role="tablist"]:not([data-rg-tl])').forEach(function (list) {
  list.setAttribute('data-rg-tl', '');
  var tabs = Array.prototype.slice.call(list.querySelectorAll('[role="tab"]'));
  function select(t, focus) {
    tabs.forEach(function (x) {
      var on = x === t;
      x.setAttribute('aria-selected', on ? 'true' : 'false');
      x.tabIndex = on ? 0 : -1;
      var p = document.getElementById(x.getAttribute('aria-controls'));
      if (p) p.hidden = !on;
    });
    if (focus) t.focus();
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { select(t); });
    t.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        select(tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length], true);
      }
    });
  });
}); }
rgTablists(document);
document.addEventListener('rg:swap', function (e) { rgTablists(e.detail && e.detail.root); });

// Actualités : changer d'onglet du classement sans recharger la page.
(function () {
  var box = document.getElementById('movers');
  if (!box || !window.fetch) return;
  box.addEventListener('click', function (e) {
    var a = e.target.closest('a[data-mv]');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    var url = a.getAttribute('href').replace(/#.*$/, '');
    box.classList.add('loading');
    fetch(url + (url.indexOf('?') < 0 ? '?' : '&') + 'partial=classement', { headers: { 'X-Requested-With': 'fetch' } })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then(function (html) { box.innerHTML = html; if (window.RGCharts) window.RGCharts.init(box); history.replaceState(null, '', url + '#classement'); })
      .catch(function () { location.href = a.href; })
      .finally(function () { box.classList.remove('loading'); });
  });
})();

// En-tête mobile : ouvrir le menu ou la recherche.
document.querySelectorAll('[data-toggle]').forEach(function (b) {
  b.addEventListener('click', function () {
    var top = document.querySelector('.top'), cls = b.getAttribute('data-toggle');
    var on = !top.classList.contains(cls);
    top.classList.remove('menu-open', 'search-open');
    if (on) top.classList.add(cls);
    document.querySelectorAll('[data-toggle]').forEach(function (x) { x.setAttribute('aria-expanded', String(top.classList.contains(x.getAttribute('data-toggle')))); });
    if (on && cls === 'search-open') { var q = document.getElementById('q'); if (q) q.focus(); }
  });
});

// Appli installable : service worker (hors ligne) et bouton « Installer l'appli ».
(function () {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('/sw.js').catch(function () {}); });
  }
  var deferred = null;
  var btns = document.querySelectorAll('[data-install]');
  var standalone0 = window.navigator.standalone || window.matchMedia('(display-mode: standalone)').matches;
  if (standalone0) document.documentElement.classList.add('is-app');
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault(); deferred = e;
    btns.forEach(function (b) { b.hidden = false; });
    // Téléphone : petite barre « Installer l'appli » au-dessus de la barre du bas (le bouton du menu est caché dans ☰)
    var later = 0; try { later = +localStorage.getItem('rg_install_later') || 0; } catch (x) {}
    if (window.matchMedia('(max-width: 860px)').matches && Date.now() - later > 14 * 864e5 && !document.querySelector('.install-bar')) {
      var T = window.T || function (t) { return t; };
      var bar = document.createElement('div'); bar.className = 'install-bar'; bar.setAttribute('role', 'dialog');
      bar.innerHTML = '<img src="/assets/img/icon-192.png" alt="" width="36" height="36"><span><strong></strong><small></small></span><button type="button" class="primary small"></button><button type="button" class="ghost small" aria-label="Plus tard">✕</button>';
      bar.querySelector('strong').textContent = T('Installer Radar Galactique');
      bar.querySelector('small').textContent = T('Une appli sur ton écran d\'accueil, plein écran, alertes comprises.');
      var bs = bar.querySelectorAll('button');
      bs[0].textContent = T('Installer');
      bs[0].addEventListener('click', function () { if (deferred) { deferred.prompt(); deferred.userChoice.finally(function () { deferred = null; bar.remove(); }); } });
      bs[1].addEventListener('click', function () { bar.remove(); try { localStorage.setItem('rg_install_later', String(Date.now())); } catch (x) {} });
      setTimeout(function () { document.body.appendChild(bar); }, 2500);
    }
  });
  btns.forEach(function (b) {
    b.addEventListener('click', function (e) {
      e.preventDefault();
      if (deferred) { deferred.prompt(); deferred.userChoice.finally(function () { deferred = null; btns.forEach(function (x) { x.hidden = true; }); }); }
    });
  });
  window.addEventListener('appinstalled', function () { btns.forEach(function (x) { x.hidden = true; }); var ib = document.querySelector('.install-bar'); if (ib) ib.remove(); });
  // iPhone / iPad : pas d'invite automatique, on explique une seule fois comment faire.
  var ios = /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream;
  var standalone = window.navigator.standalone || window.matchMedia('(display-mode: standalone)').matches;
  var seen = false;
  try { seen = localStorage.getItem('rg_ios_hint') === '1'; } catch (e) {}
  if (ios && !standalone && !seen) {
    var T = window.T || function (s) { return s; };
    var d = document.createElement('div'); d.className = 'ios-hint'; d.setAttribute('role', 'dialog');
    d.innerHTML = '<strong></strong><div></div><button type="button" class="small"></button>';
    d.querySelector('strong').textContent = T('Installer Radar Galactique');
    d.querySelector('div').textContent = T('Touche le bouton Partager, puis « Sur l\'écran d\'accueil ».');
    d.querySelector('button').textContent = T('Compris');
    d.querySelector('button').addEventListener('click', function () { d.remove(); try { localStorage.setItem('rg_ios_hint', '1'); } catch (e) {} });
    setTimeout(function () { document.body.appendChild(d); }, 4000);
  }
})();

// Bandeau « version complète disponible » : « Vu » le masque pour cette version (cookie lu par le serveur)
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-fn-seen]');
  if (!b) return;
  const box = b.closest('.full-notice');
  if (!box) return;
  document.cookie = 'rg_fn=' + encodeURIComponent(box.dataset.v || '') + ';path=/;max-age=31536000;SameSite=Lax';
  box.remove();
});

// Bouton « Partager… » : partage natif du téléphone (Discord, WhatsApp…) quand le navigateur le permet
(() => {
  if (!navigator.share) return;
  document.querySelectorAll('[data-share-url]').forEach((b) => {
    b.hidden = false;
    b.addEventListener('click', () => { navigator.share({ title: b.dataset.shareTitle || document.title, url: b.dataset.shareUrl }).catch(() => {}); });
  });
})();

// Menu principal : un seul panneau ouvert à la fois ; clic ailleurs ou Échap pour fermer
(function () {
  var ds = document.querySelectorAll('.mm-d');
  if (!ds.length) return;
  ds.forEach(function (d) { d.addEventListener('toggle', function () {
    if (!d.open) return;
    ds.forEach(function (o) { if (o !== d) o.open = false; });
    // Panneau gardé dans l'écran : décalé vers la gauche s'il dépasse à droite
    var p = d.querySelector('.mm-panel'); if (!p || getComputedStyle(p).position !== 'absolute') return;
    p.style.left = ''; p.style.right = '';
    var r = p.getBoundingClientRect(), over = r.right - (window.innerWidth - 12);
    if (over > 0) { p.style.left = (p.offsetLeft - over) + 'px'; p.style.right = 'auto'; }
    r = p.getBoundingClientRect(); if (r.left < 12) { p.style.left = (p.offsetLeft + 12 - r.left) + 'px'; }
  }); });
  document.addEventListener('click', function (e) { ds.forEach(function (d) { if (d.open && !d.contains(e.target)) d.open = false; }); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') ds.forEach(function (d) { if (d.open) { d.open = false; d.querySelector('summary').focus(); } }); });
})();
