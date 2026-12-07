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
  var prof = R.Profile ? R.Profile.get() : null;
  if (s >= MIN && s <= MAX) servings = s;
  else if (prof && prof.servings) servings = Math.min(MAX, prof.servings);   // household size from the profile

  // Profile warnings: avoid list / allergies, diet, spice (the catalogue hides these; a direct link still warns).
  (function warn() {
    if (!prof) return;
    var names = recipe.ingredients.map(function (i) { return i.name; });
    var hits = R.avoidHits(names, prof.avoid), bad = [];
    if (hits.length) bad.push(R.fmt(R.t('r.pwarn.avoid'), hits.map(function (h) { var k = 'pr.av.' + h, v = R.t(k); return v === k ? h : v; }).join(', ')));
    if (!R.dietFits({ diet: recipe.diet, tags: recipe.tags || [] }, names, prof.diet)) bad.push(R.fmt(R.t('r.pwarn.diet'), R.t('pr.diet.' + prof.diet)));
    if (prof.spice !== null && recipe.spice > prof.spice) bad.push(R.t('r.pwarn.spice'));
    if (!bad.length) return;
    var box = document.createElement('p'); box.className = 'note prof-warn'; box.setAttribute('data-profile-warn', ''); box.setAttribute('role', 'note');
    box.textContent = bad.join(' ');
    if (R.lang() === 'hi') box.lang = 'hi';
    var at = document.querySelector('.ingredients .hint');
    if (at) at.parentNode.insertBefore(box, at);
  })();

  function itemId(ing) { return recipe.id + ':' + ing.id; }
  // "I have it" ticks, per recipe on this device (separate from the shopping list: U3).
  var HAVE_KEY = 'rasoi.have.v1';
  function haveAll() { try { var v = JSON.parse(localStorage.getItem(HAVE_KEY)); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } }
  function haveList() { var v = haveAll()[recipe.id]; return Array.isArray(v) ? v.map(Number) : []; }
  function setHave(ingId, on) {
    var all = haveAll(), l = haveList().filter(function (x) { return x !== Number(ingId); });
    if (on) l.push(Number(ingId));
    if (l.length) all[recipe.id] = l; else delete all[recipe.id];
    try { localStorage.setItem(HAVE_KEY, JSON.stringify(all)); } catch (e) { /* private mode */ }
  }
  function scaled(ing) { return R.scaleIngredient(ing.qty, ing.unit, ing.name, base, servings); }
  function toItem(ing) {
    var sc = scaled(ing);
    return { id: itemId(ing), recipeId: recipe.id, recipeTitle: recipe.title, recipeSlug: recipe.slug, recipeUrl: recipe.url,
             name: ing.name, hi: ing.hi || null, recipeHi: recipe.hi || null, key: ing.key, qty: sc.qty, unit: sc.unit, search: ing.search, servings: servings };
  }

  function paint() {
    document.querySelectorAll('[data-servings-num]').forEach(function (n) { n.textContent = servings; });
    var lbl = document.querySelector('[data-serves-label]');
    if (lbl) lbl.textContent = servings;
    recipe.ingredients.forEach(function (ing) {
      var q = document.querySelector('[data-qty-for="' + ing.id + '"]');
      if (q) { var sc = scaled(ing); R.setBi(q, R.qtyText(sc.qty, sc.unit), R.qtyTextHi(sc.qty, sc.unit)); }
      var have = haveList().indexOf(Number(ing.id)) !== -1, on = R.List.has(itemId(ing));
      var box = document.querySelector('[data-have-toggle="' + ing.id + '"]');
      if (box) { box.checked = have; box.closest('.ing').classList.toggle('is-have', have); }
      var btn = document.querySelector('[data-list-toggle="' + ing.id + '"]');
      if (btn) {
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        var lbl = btn.querySelector('span');
        if (lbl) lbl.textContent = R.t(on ? 'r.onlist' : 'r.list');
        btn.hidden = !R.shoppable(ing);
      }
    });
    document.querySelectorAll('[data-step-text]').forEach(function (p) {
      var st = recipe.steps[parseInt(p.getAttribute('data-step-text'), 10)];
      if (st) R.setBi(p, R.scaleText(st.text, base, servings), st.hi ? R.scaleText(st.hi, base, servings) : null);
    });
    document.querySelectorAll('[data-cook-link]').forEach(function (a) {
      var u = new URL(a.href, location.href);
      u.searchParams.set('servings', servings);
      a.href = u.pathname + u.search;
    });
    paintAddAll();
    document.querySelectorAll('[data-scale="-1"]').forEach(function (b) { b.disabled = servings <= MIN; });
    document.querySelectorAll('[data-scale="1"]').forEach(function (b) { b.disabled = servings >= MAX; });
  }

  // "Add the rest to list" is a toggle (QA A3): once everything you don't have is on the list it reads
  // "Added ✓ · tap to remove", and a second tap takes those items off again instead of adding duplicates.
  function wanted() { var have = haveList(); return recipe.ingredients.filter(function (ing) { return have.indexOf(Number(ing.id)) === -1 && R.shoppable(ing); }); }
  function allOn() { var w = wanted(); return w.length > 0 && w.every(function (ing) { return R.List.has(itemId(ing)); }); }
  function paintAddAll() {
    document.querySelectorAll('[data-add-all]').forEach(function (b) {
      var on = allOn(), lbl = b.querySelector('[data-add-all-label]');
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.classList.toggle('is-added', on);
      if (lbl) { lbl.textContent = R.t(on ? 'r.addeddone' : 'r.addall'); if (R.lang() === 'hi') lbl.lang = 'hi'; else lbl.removeAttribute('lang'); }
    });
  }

  document.addEventListener('click', function (ev) {
    var tapped = ev.target.closest('[data-add-all], [data-list-toggle]');
    if (tapped && R.tooSoon(tapped)) return;   // a double tap on Android is one tap (QA A1)
    var sc = ev.target.closest('[data-scale]');
    if (sc) {
      servings = Math.min(MAX, Math.max(MIN, servings + parseInt(sc.getAttribute('data-scale'), 10)));
      // Items already on the list follow the new serving size.
      recipe.ingredients.forEach(function (ing) { if (R.List.has(itemId(ing))) R.List.upsert(toItem(ing)); });
      paint(); R.refreshCount();
      return;
    }
    if (ev.target.closest('[data-add-all]')) {
      // Everything you don't have yet, minus water and to-taste basics (B7).
      var w = wanted(), n = 0;
      if (allOn()) {
        R.List.remove(w.map(itemId));
        paint(); R.refreshCount();
        R.toast(R.fmt(R.t('r.removedall'), w.length));
        return;
      }
      w.forEach(function (ing) { if (!R.List.has(itemId(ing))) n++; R.List.upsert(toItem(ing)); });
      paint(); R.refreshCount();
      R.toast(R.fmt(R.t('toast.added'), n, servings));
      return;
    }
    var btn = ev.target.closest('[data-list-toggle]');
    if (btn) {
      var ing = byId(btn.getAttribute('data-list-toggle'));
      if (!ing) return;
      var nm = R.lang() === 'hi' && ing.hi ? ing.hi : ing.name;
      if (R.List.has(itemId(ing))) { R.List.remove([itemId(ing)]); R.toast(R.fmt(R.t('toast.removed'), nm)); }
      else { R.List.upsert(toItem(ing)); R.toast(R.fmt(R.t('toast.onlist'), nm)); }
      paint(); R.refreshCount();
    }
  });
  function byId(id) { return recipe.ingredients.find(function (i) { return String(i.id) === String(id); }); }

  document.addEventListener('change', function (ev) {
    var box = ev.target.closest('[data-have-toggle]');
    if (!box) return;
    var ing = byId(box.getAttribute('data-have-toggle'));
    if (!ing) return;
    setHave(ing.id, box.checked);
    if (box.checked && R.List.has(itemId(ing))) { R.List.remove([itemId(ing)]); R.refreshCount(); }   // got it: no need to buy
    paint();
  });

  // "Buy" menus: one open at a time, closed by a tap elsewhere or Esc (assets/js/app.js, every page).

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
  // Keep this recipe and its cook mode for offline use, so "Start cooking" works with no signal (B2).
  var cookLink = document.querySelector('[data-cook-link]');
  if (R.warm && cookLink) R.warm([location.pathname + location.search, cookLink.getAttribute('href')]);
})();

/* v3.6 recipe video: a "Watch video" button opens a sheet; only then is a youtube-nocookie.com iframe created
   (nothing from YouTube loads before the tap). Hindi video first when the page is in Hindi. Android back (a close
   watcher), Esc or the close button closes the sheet and removes the iframe, which stops the video. */
(function () {
  'use strict';
  var R = window.Rasoi || {}, sheet = document.querySelector('[data-video-sheet]'), dataEl = document.getElementById('video-data');
  if (!sheet || !dataEl) return;
  var vids = [];
  try { vids = JSON.parse(dataEl.textContent) || []; } catch (e) { vids = []; }
  if (!vids.length) return;
  var frame = sheet.querySelector('[data-video-frame]'), meta = sheet.querySelector('[data-video-meta]'), yt = sheet.querySelector('[data-video-yt]');
  var picks = Array.prototype.slice.call(sheet.querySelectorAll('[data-video-pick]'));
  var watcher = null, cur = -1;
  function lang() { return R.lang && R.lang() === 'hi' ? 'hi' : 'en'; }
  function firstFor(l) {
    for (var i = 0; i < vids.length; i++) if (vids[i].lang === l) return i;
    return 0;
  }
  function load(i) {
    var v = vids[i];
    if (!v || !/^[A-Za-z0-9_-]{11}$/.test(v.id)) return;
    cur = i;
    frame.textContent = '';
    var f = document.createElement('iframe');
    f.src = 'https://www.youtube-nocookie.com/embed/' + v.id + '?rel=0&playsinline=1&hl=' + (lang() === 'hi' ? 'hi' : 'en');
    f.title = v.title || 'YouTube';
    f.setAttribute('loading', 'lazy');
    f.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture; fullscreen');
    f.setAttribute('allowfullscreen', '');
    f.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    f.setAttribute('data-video-iframe', v.id);
    frame.appendChild(f);
    meta.textContent = (v.title || '') + (v.channel ? ' · ' + v.channel : '');
    yt.href = 'https://www.youtube.com/watch?v=' + v.id;
    picks.forEach(function (b) { b.setAttribute('aria-pressed', String(Number(b.getAttribute('data-video-pick')) === i)); });
  }
  function unload() { frame.textContent = ''; cur = -1; }
  function release() { if (watcher) { var w = watcher; watcher = null; try { w.destroy(); } catch (e) {} } }
  function open() {
    if (!sheet.open) { if (typeof sheet.showModal === 'function') sheet.showModal(); else sheet.setAttribute('open', ''); }
    load(firstFor(lang()));
    release();
    if (typeof window.CloseWatcher === 'function') {
      try { var w = watcher = new window.CloseWatcher(); w.onclose = function () { if (watcher === w) watcher = null; close(); }; } catch (e) { watcher = null; }
    }
  }
  function close() {
    unload(); release();
    if (sheet.open) { if (typeof sheet.close === 'function') sheet.close(); else sheet.removeAttribute('open'); }
  }
  document.querySelectorAll('[data-video-open]').forEach(function (b) { b.addEventListener('click', open); });
  sheet.querySelector('[data-video-close]').addEventListener('click', close);
  sheet.addEventListener('close', function () { unload(); release(); });
  sheet.addEventListener('click', function (ev) { if (ev.target === sheet) close(); });   // a tap on the backdrop
  picks.forEach(function (b) { b.addEventListener('click', function () { load(Number(b.getAttribute('data-video-pick'))); }); });
  R.Video = { open: open, close: close, current: function () { return cur < 0 ? null : vids[cur]; } };
})();
