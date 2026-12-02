/* Admin: add/remove ingredient & step rows, confirm destructive submits. */
(function () {
  'use strict';
  var uid = 1000;
  document.addEventListener('click', function (ev) {
    var add = ev.target.closest('[data-add-row]');
    if (add) {
      var wrap = document.querySelector('[data-rows="' + add.getAttribute('data-add-row') + '"]');
      var rows = wrap.querySelectorAll('[data-row]');
      var clone = rows[rows.length - 1].cloneNode(true);
      uid++;
      clone.querySelectorAll('input, textarea').forEach(function (f) { f.value = ''; });
      clone.querySelectorAll('[id]').forEach(function (f) {
        var old = f.id, nid = old.replace(/-\d+$/, '-' + uid);
        f.id = nid;
        var lab = clone.querySelector('label[for="' + old + '"]');
        if (lab) lab.htmlFor = nid;
      });
      wrap.appendChild(clone);
      var first = clone.querySelector('input, textarea');
      if (first) first.focus();
      return;
    }
    var rm = ev.target.closest('[data-remove-row]');
    if (rm) {
      var row = rm.closest('[data-row]');
      var siblings = row.parentNode.querySelectorAll('[data-row]');
      if (siblings.length > 1) {
        var nextFocus = row.nextElementSibling || row.previousElementSibling;
        row.remove();
        var f = nextFocus && nextFocus.querySelector('input, textarea');
        if (f) f.focus();
      } else {
        row.querySelectorAll('input, textarea').forEach(function (f) { f.value = ''; });
      }
    }
  });
  document.addEventListener('submit', function (ev) {
    var msg = ev.target.getAttribute('data-confirm');
    if (msg && !window.confirm(msg)) ev.preventDefault();
  });
})();
/* Dashboard bars (width set through CSSOM so the CSP needs no inline styles) and bulk-delete confirm. */
(function () {
  'use strict';
  document.querySelectorAll('.bar > span[data-w]').forEach(function (b) { b.style.width = Math.max(0, Math.min(100, Number(b.getAttribute('data-w')))) + '%'; });
  document.addEventListener('submit', function (ev) {
    var msg = ev.target.getAttribute('data-confirm-delete');
    if (msg && ev.submitter && ev.submitter.value === 'delete' && !window.confirm(msg)) ev.preventDefault();
  });
})();
