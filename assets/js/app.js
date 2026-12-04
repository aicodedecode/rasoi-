/* Site-wide behaviour: save (heart) buttons, list count in nav, toasts. */
(function () {
  'use strict';
  var R = window.Rasoi;
  if (!R) return;
  document.documentElement.classList.add('js');

  R.toast = function (msg) {
    var zone = document.querySelector('[data-toast]');
    if (!zone) return;
    var el = document.createElement('p');
    el.className = 'toast-msg';
    el.textContent = msg;
    zone.appendChild(el);
    setTimeout(function () { el.classList.add('out'); }, 2400);
    setTimeout(function () { el.remove(); }, 2900);
  };

  /** Ask the service worker to keep pages for offline use (cook mode of an opened recipe, saved recipes). */
  R.warm = function (urls) {
    if (!('serviceWorker' in navigator) || !urls || !urls.length) return;
    navigator.serviceWorker.ready.then(function (reg) {
      if (reg.active) reg.active.postMessage({ type: 'warm', urls: urls });
    }).catch(function () {});
  };

  R.refreshCount = function () {
    var n = R.mergeList(R.List.items()).length;
    document.querySelectorAll('[data-list-count]').forEach(function (el) {
      el.textContent = n;
      el.hidden = n === 0;
      el.setAttribute('aria-label', n + ' items');
    });
  };

  R.paintSaved = function () {
    document.querySelectorAll('[data-save]').forEach(function (btn) {
      var on = R.Saved.has(btn.getAttribute('data-save'));
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      var label = btn.querySelector('[data-save-label]');
      if (label) { label.textContent = R.t(on ? 'save.on' : 'save.off'); if (R.lang() === 'hi') label.lang = 'hi'; else label.removeAttribute('lang'); }
    });
  };

  document.addEventListener('click', function (ev) {
    var btn = ev.target.closest('[data-save]');
    if (!btn) return;
    ev.preventDefault();
    var on = R.Saved.toggle(btn.getAttribute('data-save'));
    R.paintSaved();
    if (on && btn.getAttribute('data-warm')) R.warm(btn.getAttribute('data-warm').split(' '));   // saved = readable offline (U12)
    R.toast(R.t(on ? 'toast.saved' : 'toast.unsaved'));
    document.dispatchEvent(new CustomEvent('rasoi:saved'));
  });

  // Keep tabs in sync.
  window.addEventListener('storage', function () { R.refreshCount(); R.paintSaved(); });
  document.addEventListener('rasoi:lang', function () { R.paintSaved(); });

  // Page dictionary (only on pages that render JS text): R.t('key') in the current language.
  var dict = {};
  try { var d = document.getElementById('i18n-data'); if (d) dict = JSON.parse(d.textContent); } catch (e) { dict = {}; }
  R.lang = function () { return document.documentElement.getAttribute('data-lang') === 'hi' ? 'hi' : 'en'; };
  R.i18nPair = function (key) { return dict[key] || null; };
  R.t = function (key) { var p = dict[key]; return p ? p[R.lang() === 'hi' ? 1 : 0] : key; };
  /** R.fmt('{1} of {2}', a, b) */
  R.fmt = function (str) { var a = arguments; return String(str).replace(/\{(\d)\}/g, function (m, n) { return a[+n] === undefined ? '' : String(a[+n]); }); };
  /** An element whose text is in the page language; Hindi gets lang="hi" so it renders in the Devanagari face (B11). */
  R.el = function (tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) { el.textContent = text; if (R.lang() === 'hi' && /[\u0900-\u097F]/.test(text)) el.lang = 'hi'; }
    return el;
  };
  R.base = document.body.getAttribute('data-base') || '';

  // Print buttons (recipe card, list)
  document.addEventListener('click', function (ev) { if (ev.target.closest('[data-print]')) window.print(); });

  // Offline support: register the service worker (scope = app root).
  if ('serviceWorker' in navigator && document.body.getAttribute('data-sw') && location.protocol !== 'file:') {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register(document.body.getAttribute('data-sw'), { scope: R.base + '/' }).catch(function () { /* offline mode is optional */ });
    });
  }

  R.paintSaved();
  R.refreshCount();
})();
