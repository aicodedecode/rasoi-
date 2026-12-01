/* Recipe page: servings scaler, tick-to-list, add whole recipe, cook-mode link. */
(function () {
  'use strict';
  var R = window.Rasoi, el = document.getElementById('recipe-data');
  if (!R || !el) return;
  var recipe = JSON.parse(el.textContent);
  var base = recipe.servings, servings = base;
  var MIN = 1, MAX = 50;

  var params = new URLSearchParams(location.search);
  var s = parseInt(params.get('servings'), 10);
  if (s >= MIN && s <= MAX) servings = s;

  function itemId(ing) { return recipe.id + ':' + ing.id; }
  function scaled(ing) { return R.scaleQty(ing.qty, base, servings); }
  function toItem(ing) {
    return { id: itemId(ing), recipeId: recipe.id, recipeTitle: recipe.title, recipeSlug: recipe.slug,
             name: ing.name, qty: scaled(ing), unit: ing.unit, search: ing.search, servings: servings };
  }

  function paint() {
    document.querySelectorAll('[data-servings-num]').forEach(function (n) { n.textContent = servings; });
    var lbl = document.querySelector('[data-serves-label]');
    if (lbl) lbl.textContent = servings;
    recipe.ingredients.forEach(function (ing) {
      var q = document.querySelector('[data-qty-for="' + ing.id + '"]');
      if (q) q.textContent = R.qtyText(scaled(ing), ing.unit);
      var box = document.querySelector('[data-list-toggle="' + ing.id + '"]');
      if (box) box.checked = R.List.has(itemId(ing));
    });
    document.querySelectorAll('[data-cook-link]').forEach(function (a) {
      var u = new URL(a.href, location.href);
      u.searchParams.set('servings', servings);
      a.href = u.pathname + u.search;
    });
    document.querySelectorAll('[data-scale="-1"]').forEach(function (b) { b.disabled = servings <= MIN; });
    document.querySelectorAll('[data-scale="1"]').forEach(function (b) { b.disabled = servings >= MAX; });
  }

  document.addEventListener('click', function (ev) {
    var sc = ev.target.closest('[data-scale]');
    if (sc) {
      servings = Math.min(MAX, Math.max(MIN, servings + parseInt(sc.getAttribute('data-scale'), 10)));
      // Items already on the list follow the new serving size.
      recipe.ingredients.forEach(function (ing) { if (R.List.has(itemId(ing))) R.List.upsert(toItem(ing)); });
      paint(); R.refreshCount();
      return;
    }
    if (ev.target.closest('[data-add-all]')) {
      recipe.ingredients.forEach(function (ing) { R.List.upsert(toItem(ing)); });
      paint(); R.refreshCount();
      R.toast('Added ' + recipe.ingredients.length + ' ingredients for ' + servings + ' servings');
    }
  });

  document.addEventListener('change', function (ev) {
    var box = ev.target.closest('[data-list-toggle]');
    if (!box) return;
    var ing = recipe.ingredients.find(function (i) { return String(i.id) === box.getAttribute('data-list-toggle'); });
    if (!ing) return;
    if (box.checked) { R.List.upsert(toItem(ing)); R.toast(ing.name + ' added to your list'); }
    else { R.List.remove([itemId(ing)]); R.toast(ing.name + ' removed from your list'); }
    R.refreshCount();
  });

  // Close any other open "Buy" menu when one opens.
  document.querySelectorAll('details.buy').forEach(function (d) {
    d.addEventListener('toggle', function () {
      if (!d.open) return;
      document.querySelectorAll('details.buy[open]').forEach(function (o) { if (o !== d) o.open = false; });
    });
  });
  document.addEventListener('keydown', function (ev) {
    if (ev.key !== 'Escape') return;
    var open = document.querySelector('details.buy[open]');
    if (open) { open.open = false; open.querySelector('summary').focus(); }
  });

  window.addEventListener('storage', paint);
  paint();
})();
