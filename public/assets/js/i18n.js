/*
 * Traduction des textes créés en JavaScript, avec le dictionnaire de la page (window.RG_I18N, servi par /i18n.js).
 * Même principe que côté serveur : texte exact, puis motifs. Les éléments marqués translate="no" sont ignorés.
 */
(function () {
  'use strict';
  const D = window.RG_I18N;
  if (!D || D.lang === 'fr') { window.T = (s) => s; return; }
  const pats = (D.patterns || []).map(([re, rep]) => { try { return [new RegExp(re, 'u'), rep]; } catch (e) { return null; } }).filter(Boolean);

  function tr(text) {
    const trim = text.trim();
    if (!trim) return text;
    const has = (k) => Object.prototype.hasOwnProperty.call(D.exact, k);
    const norm = trim.replace(/[\s\u00A0\u202F]+/g, ' ');   // espaces insécables : même entrée que l'espace normal
    let out = has(trim) ? D.exact[trim] : has(norm) ? D.exact[norm] : null;
    if (out === null) {
      for (const [re, rep] of pats) {
        if (re.test(trim)) { out = trim.replace(re, rep).replace(/\{\{(.+?)\}\}/g, (m, x) => tr(x)); break; }
      }
    }
    if (out === null) return text;
    const lead = text.match(/^\s*/)[0], trail = text.match(/\s*$/)[0];
    return lead + out + trail;
  }
  window.T = tr;

  const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
  const SKIP = /^(SCRIPT|STYLE|PRE|CODE|TEXTAREA)$/;
  function walk(node) {
    if (node.nodeType === 3) {
      const p = node.parentElement;
      if (p && !SKIP.test(p.tagName) && !p.closest('[translate="no"]')) {
        const v = tr(node.nodeValue);
        if (v !== node.nodeValue) node.nodeValue = v;
      }
      return;
    }
    if (node.nodeType !== 1 || SKIP.test(node.tagName) || node.getAttribute('translate') === 'no') return;
    ATTRS.forEach((a) => { if (node.hasAttribute(a)) { const v = tr(node.getAttribute(a)); if (v !== node.getAttribute(a)) node.setAttribute(a, v); } });
    node.childNodes.forEach(walk);
  }
  const obs = new MutationObserver((muts) => {
    obs.disconnect();
    muts.forEach((m) => {
      if (m.type === 'characterData') walk(m.target);
      else m.addedNodes.forEach(walk);
    });
    obs.observe(document.body, { childList: true, subtree: true, characterData: true });
  });
  const start = () => obs.observe(document.body, { childList: true, subtree: true, characterData: true });
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
