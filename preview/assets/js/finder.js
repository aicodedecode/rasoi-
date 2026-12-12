/* Catalogue finder, both editions: the "Filters" bottom sheet (a modal <dialog>: focus stays inside, Esc and the
   Android back gesture close it, so does a tap on the backdrop or a swipe down on its header), the cuisine finder inside
   it and "Clear all". Filtering itself is the server's (PHP edition, on submit) or assets/js/static.js's (live). */
(function () {
  'use strict';
  var form = document.querySelector('form[data-finder]'), sheet = document.getElementById('filters-sheet');
  if (!form || !sheet || typeof sheet.showModal !== 'function') return;
  var openBtn = form.querySelector('[data-filters-open]');

  function open() {
    if (sheet.open) return;
    sheet.showModal();
    openBtn.setAttribute('aria-expanded', 'true');
    var first = sheet.querySelector('input:checked') || sheet.querySelector('input');
    if (first && matchMedia('(pointer: fine)').matches) first.focus(); else sheet.querySelector('[data-filters-close]').focus();
  }
  function close() {
    if (!sheet.open) return;
    sheet.close();
  }
  sheet.addEventListener('close', function () { openBtn.setAttribute('aria-expanded', 'false'); openBtn.focus({ preventScroll: true }); });
  openBtn.addEventListener('click', open);
  // v3.8: the "More filters" chip at the end of the quick row opens the same sheet
  Array.prototype.forEach.call(form.querySelectorAll('[data-filters-open]'), function (b) { if (b !== openBtn) b.addEventListener('click', open); });
  sheet.querySelector('[data-filters-close]').addEventListener('click', close);
  // A tap on the dimmed backdrop lands on the <dialog> itself.
  sheet.addEventListener('click', function (ev) { if (ev.target === sheet) close(); });
  form.addEventListener('submit', function () { close(); });
  window.RasoiFinder = { open: open, close: close };

  // Swipe down on the sheet's header to close (touch only; the close button and Esc do the same).
  var head = sheet.querySelector('.sheet-head'), y0 = null;
  head.addEventListener('touchstart', function (ev) { y0 = ev.touches[0].clientY; }, { passive: true });
  head.addEventListener('touchmove', function (ev) {
    if (y0 === null) return;
    var dy = Math.max(0, ev.touches[0].clientY - y0);
    sheet.style.transform = dy ? 'translateY(' + dy + 'px)' : '';
  }, { passive: true });
  head.addEventListener('touchend', function (ev) {
    if (y0 === null) return;
    var dy = ev.changedTouches[0].clientY - y0;
    y0 = null; sheet.style.transform = '';
    if (dy > 80) close();
  });

  // Clear all: every group back to "Any" (static.js applies it live; the PHP edition on "Show recipes").
  sheet.querySelector('[data-filters-clear]').addEventListener('click', function () {
    sheet.querySelectorAll('input[type=radio][value=""]').forEach(function (r) { r.checked = true; });
    var find = sheet.querySelector('[data-cuisine-find]');
    if (find) { find.value = ''; filterCuisines(''); }
    form.dispatchEvent(new CustomEvent('rasoi:clear', { bubbles: true }));
    form.dispatchEvent(new Event('change', { bubbles: true }));
  });

  // Cuisine finder: 54 cuisines, so a box that narrows the list.
  var find = sheet.querySelector('[data-cuisine-find]'), none = sheet.querySelector('[data-cuisine-none]');
  function fold(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\u0900-\u097f]+/g, ' ').trim(); }
  function filterCuisines(v) {
    var q = fold(v), shown = 0;
    sheet.querySelectorAll('.cuisine-list .ochip[data-name]').forEach(function (l) {
      var on = !q || (' ' + l.getAttribute('data-name')).indexOf(' ' + q) !== -1 || l.getAttribute('data-name').indexOf(q) !== -1;
      l.hidden = !on; if (on) shown++;
    });
    if (none) none.hidden = shown !== 0;
  }
  if (find) {
    find.addEventListener('input', function () { filterCuisines(find.value); });
    find.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') ev.preventDefault(); });
  }
})();
