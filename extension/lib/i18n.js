/*
 * Radar Galactique Companion — langue de l'interface (français ou anglais).
 *
 * Les textes de l'extension sont écrits en français. En anglais, ce module traduit à l'affichage ce que Radar
 * dessine (encadrés et bandeaux « radar-… », Shadow DOM, panneau latéral, boîtes de dialogue) avec le dictionnaire
 * lib/i18n-en.js. Les pages du jeu elles-mêmes ne sont jamais modifiées.
 * Choix : réglage « uiLang » (auto, fr, en) ; auto = langue du jeu (français si le jeu est en français, sinon anglais).
 */
(function () {
  'use strict';
  if (globalThis.__radarI18n) return;
  globalThis.__radarI18n = true;
  const api = globalThis.browser || globalThis.chrome;
  const DICT = globalThis.RadarI18nEN || {};
  const inPanel = typeof location !== 'undefined' && location.protocol !== 'https:';

  function gameLang() {
    const m = document.querySelector('meta[name="ogame-language"]');
    const l = (m && m.content) || (inPanel ? navigator.language : document.documentElement.lang) || 'fr';
    return /^fr/i.test(l) ? 'fr' : 'en';
  }

  // --- Traduction d'un texte : texte exact, sinon morceaux connus (les textes sont souvent assemblés avec des nombres)
  const keys = Object.keys(DICT).filter((k) => k.length >= 6 || / /.test(k.trim())).sort((a, b) => b.length - a.length);
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let RE = null;
  const SHIPS = [[/\bGT\b/g, 'LC'], [/\bPT\b/g, 'SC'], [/\bÉCL\b/g, 'PF'], [/(\d) ?Md\b/g, '$1 B'], [/\bniv\. /g, 'lvl ']];
  const cache = new Map();
  function tr(s) {
    if (!s || !/[A-Za-zÀ-ÿ]/.test(s)) return s;
    if (cache.has(s)) return cache.get(s);
    const lead = s.match(/^\s*/)[0], tail = s.match(/\s*$/)[0], core = s.trim();
    let out = DICT[core];
    if (out == null) {
      if (!RE) RE = new RegExp(keys.map(esc).join('|'), 'g');
      out = core.replace(RE, (m) => DICT[m]);
      SHIPS.forEach(([re, to]) => { out = out.replace(re, to); });
    }
    out = lead + out + tail;
    if (cache.size > 5000) cache.clear();
    cache.set(s, out);
    return out;
  }

  const ATTRS = ['title', 'placeholder', 'aria-label', 'data-tip', 'alt'];
  const SKIP = /^(SCRIPT|STYLE|TEXTAREA|CODE|PRE)$/;
  function fixEl(el) {
    for (const a of ATTRS) { const v = el.getAttribute && el.getAttribute(a); if (v) { const t = tr(v); if (t !== v) el.setAttribute(a, t); } }
    if (el.tagName === 'INPUT' && /^(button|submit)$/i.test(el.type) && el.value) { const t = tr(el.value); if (t !== el.value) el.value = t; }
  }
  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { if (!SKIP.test((root.parentNode || {}).nodeName || '')) { const t = tr(root.nodeValue); if (t !== root.nodeValue) root.nodeValue = t; } return; }
    if (root.nodeType === 1) { if (SKIP.test(root.nodeName)) return; fixEl(root); }
    const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    let n = w.nextNode();
    while (n) {
      if (n.nodeType === 3) { if (!SKIP.test((n.parentNode || {}).nodeName || '')) { const t = tr(n.nodeValue); if (t !== n.nodeValue) n.nodeValue = t; } }
      else if (!SKIP.test(n.nodeName)) fixEl(n);
      n = w.nextNode();
    }
  }

  // Dans les pages du jeu : seulement ce que Radar ajoute (classes et identifiants « radar… » / « rg-… »)
  const OURS = '[class*="radar"],[id*="radar"],[id^="rg-"]';
  const mine = (node) => {
    const el = node.nodeType === 1 ? node : node.parentElement;
    return !!(el && el.closest && el.closest(OURS));
  };
  function observe(target, everything) {
    const handle = (n) => { if (everything || mine(n)) walk(n); };
    new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === 'childList') m.addedNodes.forEach(handle);
        else if (m.type === 'characterData') handle(m.target);
        else if (m.type === 'attributes' && (everything || mine(m.target))) fixEl(m.target);
      }
    }).observe(target, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    if (everything) walk(target);
    else if (target.querySelectorAll) target.querySelectorAll(OURS).forEach(walk);
  }

  // Shadow DOM de Radar (tout y est à nous) : retenus dès leur création, traduits une fois la langue connue
  let on = false;
  const roots = [];
  const attach = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function () {
    const r = attach.apply(this, arguments);
    if (on) { try { observe(r, true); } catch (e) { /* */ } } else roots.push(r);
    return r;
  };
  function start() {
    on = true;
    roots.splice(0).forEach((r) => { try { observe(r, true); } catch (e) { /* */ } });
    for (const k of ['confirm', 'prompt', 'alert']) {
      const f = globalThis[k];
      if (typeof f === 'function') globalThis[k] = function (msg, ...rest) { return f.call(this, tr(String(msg == null ? '' : msg)), ...rest); };
    }
    const go = () => observe(inPanel ? document.body : document.documentElement, inPanel);
    if (document.body) go(); else document.addEventListener('DOMContentLoaded', go);
  }

  globalThis.RadarI18n = { tr: (s) => s, lang: 'fr' };
  api.storage.local.get('inPageUI', (st) => {
    const want = ((st && st.inPageUI) || {}).uiLang || 'auto';
    const lang = want === 'auto' ? gameLang() : want;
    if (lang !== 'en') { roots.length = 0; Element.prototype.attachShadow = attach; return; }
    globalThis.RadarI18n = { tr, lang };
    document.documentElement.setAttribute('data-radar-lang', 'en');
    start();
  });
})();
