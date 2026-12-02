/* Static edition only (GitHub Pages, built by tools/build_static.php): there is no PHP at runtime, so
   - the catalogue's search, region/diet/festival chips and filters run here, over the pre-rendered cards,
     with the same rules as find_recipes() in includes/repo.php and the same ?q=&region=… URLs;
   - cook mode rescales its "Get ready" checklist from ?servings= (the PHP version does this on the server). */
(function () {
  'use strict';
  var R = window.Rasoi;
  if (!R) return;
  function ready(fn) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn); else fn(); }
  function fold(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
  function bi(el, en, hi) {
    el.textContent = '';
    var a = document.createElement('span'); a.setAttribute('data-l', 'en'); a.textContent = en;
    var b = document.createElement('span'); b.setAttribute('data-l', 'hi'); b.lang = 'hi'; b.textContent = hi;
    el.appendChild(a); el.appendChild(b);
  }

  // ------------------------------------------------------------------ catalogue
  var dataEl = document.getElementById('catalogue-data');
  if (dataEl) ready(function () {
    var data;
    try { data = JSON.parse(dataEl.textContent); } catch (e) { return; }
    var grid = document.querySelector('[data-grid]');
    if (!grid) return;
    var savedOnly = grid.hasAttribute('data-saved-only');
    var form = document.querySelector('form.finder');
    var byId = {}, cuisines = {};
    data.recipes.forEach(function (r) { r.folded = fold(r.text); byId[r.id] = r; if (r.cuisine) cuisines[r.cuisine] = true; });
    var cards = Array.prototype.slice.call(grid.querySelectorAll('[data-recipe-id]'));
    var KEYS = ['q', 'region', 'diet', 'category', 'time', 'tag', 'spice', 'cuisine'];

    // Same normalisation as read_filters(): unknown values are ignored.
    function read(src) {
      var g = function (k) { var v = src.get(k); return v === null ? '' : String(v); };
      var f = {
        q: g('q').trim().slice(0, 80),
        region: data.regions.indexOf(g('region')) >= 0 ? g('region') : '',
        diet: data.diets.indexOf(g('diet')) >= 0 ? g('diet') : '',
        category: data.categories.indexOf(g('category')) >= 0 ? g('category') : '',
        time: data.times.indexOf(g('time')) >= 0 ? g('time') : '',
        tag: data.tags.indexOf(g('tag')) >= 0 ? g('tag') : '',
        spice: ['0', '1', '2', '3'].indexOf(g('spice')) >= 0 ? g('spice') : '',
        cuisine: cuisines[g('cuisine')] ? g('cuisine') : ''
      };
      return f;
    }
    function has(f) { return KEYS.some(function (k) { return f[k] !== ''; }); }
    function match(r, f) {
      if (f.q !== '' && r.folded.indexOf(fold(f.q)) < 0) return false;
      if (f.region && r.region !== f.region) return false;
      if (f.diet && r.diet !== f.diet) return false;
      if (f.category && r.category !== f.category) return false;
      if (f.time && r.time > Number(f.time)) return false;
      if (f.tag && r.tags.indexOf(f.tag) < 0) return false;
      if (f.spice && r.spice > Number(f.spice)) return false;
      if (f.cuisine && r.cuisine !== f.cuisine) return false;
      return true;
    }
    function href(f, extra) {
      var p = new URLSearchParams();
      KEYS.forEach(function (k) { var v = extra && k in extra ? extra[k] : f[k]; if (v) p.set(k, v); });
      var s = p.toString();
      return location.pathname + (s ? '?' + s : '');
    }

    var cur = read(new URLSearchParams(location.search));
    function apply(f) {
      cur = f;
      var shown = 0, saved = 0;
      cards.forEach(function (c) {
        var id = c.getAttribute('data-recipe-id'), r = byId[id];
        var isSaved = !savedOnly || R.Saved.has(id);
        if (savedOnly && isSaved) saved++;
        var on = !!r && match(r, f) && isSaved;
        c.hidden = !on;
        if (on) shown++;
      });
      var filtered = has(f);
      grid.hidden = shown === 0;
      var savedEmpty = document.querySelector('[data-saved-empty]');
      if (savedEmpty) savedEmpty.hidden = saved !== 0;
      var empty = document.querySelector('[data-static-empty]');
      if (empty) empty.hidden = !(shown === 0 && !(savedOnly && saved === 0));
      var count = document.querySelector('[data-results-count]');
      if (count) {
        if (savedOnly) bi(count, shown + (shown === 1 ? ' saved recipe' : ' saved recipes') + (filtered ? ' match' : ''), shown + ' सहेजे व्यंजन' + (filtered ? ' मिले' : ''));
        else bi(count, shown + ' ' + (shown === 1 ? 'recipe' : 'recipes') + (filtered ? ' match' : ''), shown + ' व्यंजन' + (filtered ? ' मिले' : ''));
      }
      // Form, chips and "Clear" follow the current filters.
      if (form) {
        KEYS.forEach(function (k) { var el = form.elements[k]; if (el && el !== document.activeElement && el.value !== f[k]) el.value = f[k]; });
        var det = form.querySelector('.finder-filters');
        if (det && filtered && KEYS.some(function (k) { return k !== 'q' && f[k] !== ''; })) det.open = true;
      }
      var clear = document.querySelector('[data-static-clear]');
      if (clear) { clear.hidden = !filtered; clear.href = location.pathname; }
      var regionChips = document.querySelectorAll('nav.quick:not(.quick-tags) .qchip');
      Array.prototype.forEach.call(regionChips, function (a, i) {
        var g = i === 0 ? '' : data.regions[i - 1];
        a.href = href(f, { region: g });
        if (f.region === g) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
      });
      data.tags.forEach(function (tg) {
        var a = document.querySelector('.quick-tags .tchip-' + tg);
        if (!a) return;
        var on = f.tag === tg;
        a.href = href(f, { tag: on ? '' : tg });
        if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
      });
    }
    function go(f, replace) {
      var u = href(f);
      try { history[replace ? 'replaceState' : 'pushState'](null, '', u); } catch (e) { /* file:// or sandboxed */ }
      apply(f);
    }

    if (form) {
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var p = new URLSearchParams();
        KEYS.forEach(function (k) { var el = form.elements[k]; if (el && el.value) p.set(k, el.value); });
        go(read(p));
      });
      var q = form.elements.q, timer = null;
      if (q) q.addEventListener('input', function () {
        clearTimeout(timer);
        timer = setTimeout(function () { var f = Object.assign({}, cur, { q: q.value.trim().slice(0, 80) }); go(f, true); }, 200);
      });
    }
    document.addEventListener('click', function (ev) {
      var a = ev.target.closest('.quick a');
      if (!a || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button) return;
      ev.preventDefault();
      go(read(new URL(a.href, location.href).searchParams));
    });
    var reapply = function () { setTimeout(function () { apply(cur); }, 0); };   // after catalogue.js's own pass
    window.addEventListener('popstate', function () { apply(read(new URLSearchParams(location.search))); });
    document.addEventListener('rasoi:saved', reapply);
    window.addEventListener('storage', reapply);
    apply(cur);
  });

  // ------------------------------------------------------------------ cook mode: ?servings=
  var cook = document.querySelector('[data-cook]'), recipeEl = cook && document.getElementById('recipe-data');
  if (recipeEl) {
    var recipe;
    try { recipe = JSON.parse(recipeEl.textContent); } catch (e) { recipe = null; }
    var s = parseInt(new URLSearchParams(location.search).get('servings'), 10);
    if (recipe && s >= 1 && s <= 50 && s !== recipe.servings) {
      var rows = cook.querySelectorAll('.mise li');
      recipe.ingredients.forEach(function (ing, i) {
        var q = rows[i] && rows[i].querySelector('.ing-qty');
        if (q) q.textContent = R.qtyText(R.scaleQty(ing.qty, recipe.servings, s), ing.unit);
      });
      var sub = cook.querySelector('.cook-sub');
      if (sub) sub.textContent = sub.textContent.replace(/^For \d+ servings?/, 'For ' + s + ' ' + (s === 1 ? 'serving' : 'servings'));
    }
  }
})();
