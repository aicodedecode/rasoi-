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
  function scaled(ing) { return R.scaleIngredient(ing.qty, ing.unit, ing.name, base, servings); }
  function toItem(ing) {
    var sc = scaled(ing);
    return { id: itemId(ing), recipeId: recipe.id, recipeTitle: recipe.title, recipeSlug: recipe.slug, recipeUrl: recipe.url,
             name: ing.name, key: ing.key, qty: sc.qty, unit: sc.unit, search: ing.search, servings: servings };
  }

  function paint() {
    document.querySelectorAll('[data-servings-num]').forEach(function (n) { n.textContent = servings; });
    var lbl = document.querySelector('[data-serves-label]');
    if (lbl) lbl.textContent = servings;
    recipe.ingredients.forEach(function (ing) {
      var q = document.querySelector('[data-qty-for="' + ing.id + '"]');
      if (q) { var sc = scaled(ing); q.textContent = R.qtyText(sc.qty, sc.unit); }
      var box = document.querySelector('[data-list-toggle="' + ing.id + '"]');
      if (box) box.checked = R.List.has(itemId(ing));
    });
    document.querySelectorAll('[data-step-text]').forEach(function (p) {
      var st = recipe.steps[parseInt(p.getAttribute('data-step-text'), 10)];
      if (st) p.textContent = R.scaleText(st.text, base, servings);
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

  // ---- add to weekly planner
  var planBtn = document.querySelector('[data-plan-open]'), planForm = document.querySelector('[data-plan-form]');
  if (planBtn && planForm) {
    planBtn.hidden = false;
    planBtn.addEventListener('click', function () {
      planForm.hidden = !planForm.hidden;
      planBtn.setAttribute('aria-expanded', planForm.hidden ? 'false' : 'true');
      if (!planForm.hidden) planForm.querySelector('select').focus();
    });
    planForm.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var day = planForm.elements.day.value, meal = planForm.elements.meal.value;
      R.Plan.add(day, meal, recipe.id, servings);
      planForm.hidden = true; planBtn.setAttribute('aria-expanded', 'false');
      R.toast(recipe.title + ' → ' + R.t('day.' + day) + ', ' + R.t('meal.' + meal));
    });
  }

  // ---- reviews: send with fetch when JS is on (falls back to a normal form post)
  var form = document.querySelector('[data-review-form]');
  if (form && window.fetch) {
    var tokenEl = form.querySelector('[data-review-token]'), errEl = form.querySelector('[data-review-error]'), fresh = false;
    // A page from the offline cache may carry an old token: get a fresh one as soon as the visitor starts.
    form.addEventListener('focusin', function () {
      if (fresh) return; fresh = true;
      fetch(form.action + '?token=' + encodeURIComponent(recipe.id), { headers: { Accept: 'application/json' }, credentials: 'same-origin' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) { if (j && j.token) tokenEl.value = j.token; })
        .catch(function () { fresh = false; });
    });
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      errEl.hidden = true;
      var btn = form.querySelector('button[type="submit"]');
      btn.disabled = true;
      fetch(form.action, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' }, credentials: 'same-origin' })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          btn.disabled = false;
          if (j.ok) {
            form.reset();
            var done = document.createElement('p');
            done.className = 'ok-line'; done.setAttribute('role', 'status'); done.textContent = j.message;
            form.replaceWith(done);
          } else {
            errEl.textContent = j.message || 'Something went wrong. Please try again.';
            errEl.hidden = false;
          }
        })
        .catch(function () { btn.disabled = false; errEl.textContent = 'You seem to be offline. Your review was not sent.'; errEl.hidden = false; });
    });
  }

  window.addEventListener('storage', paint);
  paint();
})();
