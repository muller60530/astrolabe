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
  $$('[data-copy]').forEach((el) => {
    el.style.cursor = 'copy';
    el.title = 'Cliquer pour copier';
    el.addEventListener('click', () => {
      navigator.clipboard && navigator.clipboard.writeText(el.textContent.trim()).then(() => {
        const old = el.textContent; el.textContent = 'Copié !'; setTimeout(() => { el.textContent = old; }, 1200);
      });
    });
  });

  // Confirmation avant les actions destructrices
  $$('button.danger').forEach((b) => b.addEventListener('click', (e) => {
    if (!confirm((window.T || String)('Confirmer cette action ?'))) e.preventDefault();
  }));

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
