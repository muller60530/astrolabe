/**
 * Actions sans rechargement, pour tout le site.
 *
 * Tout formulaire du contenu (#contenu) est envoyé en arrière-plan : le serveur répond comme d'habitude
 * (redirection puis page), et seul le contenu est remplacé, messages compris. L'adresse suit (historique),
 * la position de défilement est gardée quand on reste sur la même page, une barre de chargement s'affiche.
 *
 * Exceptions : data-full sur le formulaire (rechargement complet voulu), target, autre site,
 * connexion/déconnexion (l'en-tête change), fichier renvoyé (téléchargé tel quel).
 * Après remplacement : scripts du contenu relancés, puis évènement « rg:swap » (onglets, graphiques…).
 */
(function () {
  'use strict';
  if (!window.fetch || !window.DOMParser || !window.FormData) return;
  var main = document.getElementById('contenu');
  if (!main) return;
  var FULL = /^\/(connexion|deconnexion|inscription|compte\/(profil|supprimer)|discord\/(connexion|bot\/ajouter))/;
  var busy = false;

  var bar = document.createElement('div');
  bar.className = 'rg-load';
  bar.setAttribute('aria-hidden', 'true');
  document.body.appendChild(bar);
  var style = document.createElement('style');
  style.textContent = '.rg-load{position:fixed;left:0;top:0;height:3px;width:0;z-index:9999;background:linear-gradient(90deg,#f5b544,#5cc8ff);box-shadow:0 0 8px rgba(245,181,68,.6);opacity:0;transition:width .4s ease,opacity .3s}'
    + '.rg-load.on{opacity:1;width:70%;transition:width 8s cubic-bezier(.1,.7,.2,1),opacity .2s}.rg-load.done{opacity:0;width:100%;transition:width .2s,opacity .4s .2s}'
    + '#contenu.rg-busy{cursor:progress}#contenu.rg-busy form[aria-busy=true]{opacity:.65;pointer-events:none;transition:opacity .2s}';
  document.head.appendChild(style);

  function start(form, btn) {
    busy = true;
    bar.className = 'rg-load'; void bar.offsetWidth; bar.className = 'rg-load on';
    main.classList.add('rg-busy');
    if (form) form.setAttribute('aria-busy', 'true');
    if (btn) { btn.dataset.rgTxt = btn.innerHTML; btn.disabled = true; }
  }
  function stop(form, btn) {
    busy = false;
    bar.className = 'rg-load done';
    main.classList.remove('rg-busy');
    if (form) form.removeAttribute('aria-busy');
    if (btn && btn.isConnected) { btn.disabled = false; }
  }

  function runScripts(root) {
    root.querySelectorAll('script').forEach(function (old) {
      var src = old.getAttribute('src');
      // Script commun déjà chargé par la page (hors contenu) : pas rechargé
      if (src && [].some.call(document.scripts, function (x) { return !main.contains(x) && x.getAttribute('src') === src; })) return;
      var s = document.createElement('script');
      for (var i = 0; i < old.attributes.length; i++) s.setAttribute(old.attributes[i].name, old.attributes[i].value);
      s.setAttribute('data-rg-swap', '');
      if (!src) s.textContent = old.textContent;
      old.parentNode.replaceChild(s, old);
    });
  }

  function swap(html, url, push, keepScroll) {
    var doc = new DOMParser().parseFromString(html, 'text/html');
    var fresh = doc.getElementById('contenu');
    if (!fresh) return false;
    var y = window.scrollY;
    main.innerHTML = fresh.innerHTML;
    main.className = fresh.className;
    if (doc.title) document.title = doc.title;
    var u = new URL(url, location.href);
    // Une redirection perd l'ancre (#onglet) : sur la même page, l'onglet ouvert reste ouvert
    if (!u.hash && u.pathname === location.pathname && location.hash) u.hash = location.hash;
    var same = u.pathname + u.search === location.pathname + location.search;
    if (push && !same) history.pushState({ rg: 1 }, '', u.pathname + u.search + u.hash);
    else if (u.hash !== location.hash || !same) history.replaceState({ rg: 1 }, '', u.pathname + u.search + u.hash);
    runScripts(main);
    document.dispatchEvent(new CustomEvent('rg:swap', { detail: { root: main } }));
    if (window.RGCharts && window.RGCharts.init) { try { window.RGCharts.init(main); } catch (e) { /* graphique optionnel */ } }
    if (same && keepScroll) window.scrollTo(0, y);
    else if (u.hash && document.getElementById(u.hash.slice(1))) document.getElementById(u.hash.slice(1)).scrollIntoView({ block: 'start' });
    else main.scrollIntoView({ block: 'start' });
    var fl = main.querySelector('.flash');
    if (fl && same) { fl.setAttribute('tabindex', '-1'); var r = fl.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) fl.scrollIntoView({ block: 'center' }); }
    return true;
  }

  function download(res) {
    return res.blob().then(function (b) {
      var name = (res.headers.get('Content-Disposition') || '').match(/filename\*?=(?:UTF-8'')?"?([^";]+)/i);
      var a = document.createElement('a');
      a.href = URL.createObjectURL(b); a.download = name ? decodeURIComponent(name[1]) : 'radar';
      document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    });
  }

  function go(url, opts, form, btn, push) {
    start(form, btn);
    return fetch(url, Object.assign({ credentials: 'same-origin', redirect: 'follow', headers: { 'X-Requested-With': 'fetch' } }, opts))
      .then(function (res) {
        var ct = res.headers.get('Content-Type') || '';
        if (/attachment/i.test(res.headers.get('Content-Disposition') || '') || (ct && ct.indexOf('text/html') < 0)) return download(res);
        return res.text().then(function (html) {
          if (!swap(html, res.url || url, push, opts && opts.method === 'POST')) location.href = res.url || url;
        });
      })
      .catch(function () { if (form) { form.dataset.full = '1'; HTMLFormElement.prototype.submit.call(form); } else location.href = url; })
      .finally(function () { stop(form, btn); });
  }

  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (e.defaultPrevented || busy || !(f instanceof HTMLFormElement) || !main.contains(f)) return;
    if (f.hasAttribute('data-full') || f.dataset.full || (f.target && f.target !== '_self')) return;
    var action = new URL(f.getAttribute('action') || location.href, location.href);
    if (action.origin !== location.origin || FULL.test(action.pathname)) return;
    var btn = e.submitter || null;
    if (btn && (btn.hasAttribute('data-full') || btn.hasAttribute('formtarget'))) return;
    var method = ((btn && btn.getAttribute('formmethod')) || f.getAttribute('method') || 'get').toUpperCase();
    if (btn && btn.getAttribute('formaction')) action = new URL(btn.getAttribute('formaction'), location.href);
    var fd;
    try { fd = new FormData(f, btn || undefined); } catch (err) { fd = new FormData(f); if (btn && btn.name) fd.append(btn.name, btn.value); }
    e.preventDefault();
    if (method === 'GET') {
      var q = new URLSearchParams();
      fd.forEach(function (v, k) { if (typeof v === 'string') q.append(k, v); });
      action.search = q.toString();
      go(action.href, { method: 'GET' }, f, btn, true);
    } else {
      go(action.href, { method: 'POST', body: fd }, f, btn, true);
    }
  });

  // Retour arrière : la page précédente est rechargée en arrière-plan
  window.addEventListener('popstate', function (e) {
    if (e.state && e.state.rg) go(location.href, { method: 'GET' }, null, null, false);
  });
  history.replaceState(Object.assign({}, history.state || {}, { rg: 1 }), '');
})();
