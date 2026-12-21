/* Radar : planètes récentes, lien entre les points du radar et la liste, copie des coordonnées. */
(function () {
  // Dernières planètes utilisées (dans ce navigateur seulement).
  var KEY = 'rg_radar_from', from = (document.getElementById('rd-recent') || {}).dataset ? document.getElementById('rd-recent').dataset.from || null : null, list = [];
  try { list = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) {}
  if (from) { list = [from].concat(list.filter(function (x) { return x !== from; })).slice(0, 5); try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) {} }
  var box = document.getElementById('rd-recent');
  if (box && list.length) {
    box.hidden = false;
    list.forEach(function (c) { var a = document.createElement('button'); a.type = 'button'; a.className = 'chip'; a.textContent = c; a.addEventListener('click', function () { document.getElementById('rd-from').value = c; var fm = a.closest('section').querySelector('form'); if (fm.requestSubmit) fm.requestSubmit(); else fm.submit(); }); box.appendChild(a); });
  }
  // Survol d'un point du radar ↔ carte de la liste.
  document.querySelectorAll('.blip').forEach(function (b) {
    var card = document.getElementById(b.getAttribute('data-row'));
    b.addEventListener('mouseenter', function () { card && card.classList.add('on'); });
    b.addEventListener('mouseleave', function () { card && card.classList.remove('on'); });
    b.addEventListener('click', function (e) { e.preventDefault(); if (card) { card.scrollIntoView({ block: 'center', behavior: 'smooth' }); card.classList.add('flash'); setTimeout(function () { card.classList.remove('flash'); }, 1200); } });
  });
  document.querySelectorAll('.rd-card').forEach(function (c) {
    var blip = document.querySelector('.blip[data-row="' + c.id + '"]');
    c.addEventListener('mouseenter', function () { blip && blip.classList.add('on'); });
    c.addEventListener('mouseleave', function () { blip && blip.classList.remove('on'); });
  });
  document.querySelectorAll('[data-copy]').forEach(function (b) {
    b.addEventListener('click', function () { if (navigator.clipboard) navigator.clipboard.writeText(b.getAttribute('data-copy')); var t = b.textContent; b.textContent = (window.T ? T('Copié') : 'Copié'); setTimeout(function () { b.textContent = t; }, 900); });
  });
})();

// Formulaire → adresse lisible : /fr/dawn/radar/6:50:8 (réglages par défaut omis).
(function () {
  var f = document.getElementById('rd-form');
  if (!f) return;
  var DEF = { portee: '30', vitesse: '12000', pct: '100', longue: '1' };
  f.addEventListener('submit', function (e) {
    var from = (f.elements.depuis.value || '').trim();
    if (!/^\d{1,2}:\d{1,3}:\d{1,2}$/.test(from)) return;
    e.preventDefault();
    var q = new URLSearchParams();
    Object.keys(DEF).forEach(function (k) { var v = f.elements[k] && f.elements[k].value; if (v && v !== DEF[k]) q.set(k, v); });
    location.href = f.dataset.base + '/' + from + (q.toString() ? '?' + q : '');
  });
})();
