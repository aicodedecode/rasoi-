/* Catalogue: "Saved" view filters the server-rendered grid to favourites. */
(function () {
  'use strict';
  var R = window.Rasoi, grid = document.querySelector('[data-grid][data-saved-only]');
  if (!R || !grid) return;
  function apply() {
    var cards = grid.querySelectorAll('[data-recipe-id]'), shown = 0;
    cards.forEach(function (c) {
      var on = R.Saved.has(c.getAttribute('data-recipe-id'));
      c.hidden = !on;
      if (on) shown++;
    });
    var empty = document.querySelector('[data-saved-empty]');
    if (empty) empty.hidden = shown !== 0;
    grid.hidden = shown === 0;
    var count = document.querySelector('[data-results-count]');
    if (count) count.textContent = shown + (shown === 1 ? ' saved recipe' : ' saved recipes');
  }
  document.addEventListener('rasoi:saved', apply);
  window.addEventListener('storage', apply);
  apply();
})();
