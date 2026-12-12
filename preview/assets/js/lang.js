/* Language switch (English / Hindi). Loaded in <head> so the right language shows on first paint.
   Pages carry both languages (<span data-l="en"> / <span data-l="hi">); CSS shows the one in <html data-lang>.
   Attributes are swapped from data-<attr>-en / data-<attr>-hi, and <option data-text-hi>. */
(function () {
  'use strict';
  var KEY = 'rasoi.lang', html = document.documentElement;
  function get() { try { return localStorage.getItem(KEY) === 'hi' ? 'hi' : 'en'; } catch (e) { return 'en'; } }
  function applyAttrs(lang) {
    ['placeholder', 'aria-label', 'title'].forEach(function (a) {
      document.querySelectorAll('[data-' + a + '-' + lang + ']').forEach(function (el) { el.setAttribute(a, el.getAttribute('data-' + a + '-' + lang)); });
    });
    document.querySelectorAll('option[data-text-hi]').forEach(function (o) {
      if (!o.hasAttribute('data-text-en')) o.setAttribute('data-text-en', o.textContent);
      o.textContent = o.getAttribute(lang === 'hi' ? 'data-text-hi' : 'data-text-en');
    });
  }
  function set(lang) {
    lang = lang === 'hi' ? 'hi' : 'en';
    html.setAttribute('data-lang', lang);
    html.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
    if (document.readyState !== 'loading') applyAttrs(lang);
  }
  set(get());
  // v3.6: the profile's "Show video button" setting, applied before first paint (CSS hides [data-video-ui]).
  try { var prof = JSON.parse(localStorage.getItem('rasoi.profile.v1') || 'null'); if (prof && prof.video === false) html.setAttribute('data-video', 'off'); } catch (e) { /* no profile */ }
  window.RasoiLang = {
    get: get,
    set: function (lang) {
      try { localStorage.setItem(KEY, lang); } catch (e) { /* private mode: this page only */ }
      set(lang);
      document.dispatchEvent(new CustomEvent('rasoi:lang', { detail: lang }));
    }
  };
  document.addEventListener('DOMContentLoaded', function () {
    applyAttrs(html.getAttribute('data-lang'));
    document.addEventListener('click', function (ev) {
      if (!ev.target.closest('[data-lang-toggle]')) return;
      window.RasoiLang.set(html.getAttribute('data-lang') === 'hi' ? 'en' : 'hi');
    });
  });
  window.addEventListener('storage', function (ev) { if (ev.key === KEY) set(get()); });
})();
