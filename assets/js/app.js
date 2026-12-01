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
      if (label) label.textContent = on ? 'Saved' : 'Save';
    });
  };

  document.addEventListener('click', function (ev) {
    var btn = ev.target.closest('[data-save]');
    if (!btn) return;
    ev.preventDefault();
    var on = R.Saved.toggle(btn.getAttribute('data-save'));
    R.paintSaved();
    R.toast(on ? 'Saved to your recipes' : 'Removed from saved');
    document.dispatchEvent(new CustomEvent('rasoi:saved'));
  });

  // Keep tabs in sync.
  window.addEventListener('storage', function () { R.refreshCount(); R.paintSaved(); });

  R.paintSaved();
  R.refreshCount();
})();
