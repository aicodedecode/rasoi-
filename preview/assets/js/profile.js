/* Profile page (/profile/): fills the form from Rasoi.Profile (assets/js/core.js), saves on "Save" (and on every
   change after the first save), shows how many recipes fit, and clears with Undo. Values are cleaned by
   Profile.clean() before they are stored; nothing here is put into the page as HTML. */
(function () {
  'use strict';
  var R = window.Rasoi, root = document.querySelector('[data-profile-page]');
  if (!R || !root || !R.Profile) return;
  var form = root.querySelector('[data-profile-form]'), sum = root.querySelector('[data-pr-summary]'), t = R.t, fmt = R.fmt;
  var index = null, GROUPS = Object.keys(R.Profile.GROUPS);

  function fill(p) {
    form.elements.name.value = p.name;
    form.elements.servings.value = p.servings || '';
    form.elements.weight.value = p.weight || '';
    setRadio('diet', p.diet); setRadio('spice', p.spice === null ? '' : String(p.spice)); setRadio('region', p.region);
    setRadio('lang', p.lang || (R.lang() === 'hi' ? 'hi' : 'en')); setRadio('units', p.units); setRadio('video', p.video === false ? 'off' : 'on');
    each('avoid', function (b) { b.checked = p.avoid.indexOf(b.value) !== -1; });
    each('goals', function (b) { b.checked = p.goals.indexOf(b.value) !== -1; });
    form.elements.custom.value = p.avoid.filter(function (a) { return GROUPS.indexOf(a) === -1; }).join(', ');
  }
  function each(name, fn) { Array.prototype.forEach.call(form.querySelectorAll('input[name="' + name + '"]'), fn); }
  function setRadio(name, v) { each(name, function (b) { b.checked = b.value === v; }); }
  function radio(name) { var b = form.querySelector('input[name="' + name + '"]:checked'); return b ? b.value : ''; }
  function read() {
    var avoid = [];
    each('avoid', function (b) { if (b.checked) avoid.push(b.value); });
    String(form.elements.custom.value || '').split(/[,،\n]+/).forEach(function (w) { w = w.trim(); if (w) avoid.push(w); });
    var goals = [];
    each('goals', function (b) { if (b.checked) goals.push(b.value); });
    return { name: form.elements.name.value, servings: form.elements.servings.value, diet: radio('diet') || 'any', avoid: avoid, spice: radio('spice'),
             goals: goals, weight: form.elements.weight.value, lang: radio('lang'), region: radio('region'), units: radio('units') || 'auto', video: radio('video') !== 'off' };
  }
  function summary(p) {
    if (!index) return;
    var n = index.recipes.filter(function (r) {
      var names = r.ing.map(function (row) { return row[1]; });
      return R.dietFits(r, names, p.diet) && !(p.avoid.length && R.avoidHits(names, p.avoid).length);
    }).length;
    sum.textContent = fmt(t('pr.fit'), n, index.recipes.length); if (R.lang() === 'hi') sum.lang = 'hi'; else sum.removeAttribute('lang');
  }
  var saved = R.Profile.isSet();
  function save(quiet) {
    var p = R.Profile.save(read());
    if (p.lang && window.RasoiLang && window.RasoiLang.get() !== p.lang) window.RasoiLang.set(p.lang);
    paintAvatar(p); summary(p); saved = true;
    if (p.video === false) document.documentElement.setAttribute('data-video', 'off'); else document.documentElement.removeAttribute('data-video');
    if (!quiet) R.toast(t('pr.saved'));
    return p;
  }
  form.addEventListener('submit', function (ev) { ev.preventDefault(); save(false); });
  form.addEventListener('change', function () { var p = R.Profile.clean(read()); summary(p); if (saved) save(true); });
  root.querySelectorAll('[data-pr-step]').forEach(function (b) {
    b.addEventListener('click', function () {
      var v = parseInt(form.elements.servings.value, 10) || 0;
      v = Math.max(1, Math.min(20, v + parseInt(b.getAttribute('data-pr-step'), 10)));
      form.elements.servings.value = v;
      form.dispatchEvent(new Event('change'));
    });
  });
  root.querySelector('[data-pr-clear]').addEventListener('click', function () {
    var snap = R.Profile.get();
    R.Profile.clear(); saved = false; fill(R.Profile.get()); paintAvatar(R.Profile.get()); summary(R.Profile.get());
    R.snack(t('pr.cleared'), t('toast.undo'), function () { R.Profile.save(snap); saved = true; fill(R.Profile.get()); paintAvatar(snap); summary(snap); });
  });
  function paintAvatar(p) {
    document.querySelectorAll('[data-profile-initial]').forEach(function (s) { s.textContent = p.name ? p.name.charAt(0).toUpperCase() : ''; s.hidden = !p.name; });
  }

  fill(R.Profile.get());
  fetch(root.getAttribute('data-api'), { headers: { Accept: 'application/json' } }).then(function (r) { return r.ok ? r.json() : null; })
    .then(function (j) { index = j; summary(R.Profile.clean(read())); }).catch(function () {});
  document.addEventListener('rasoi:lang', function () { summary(R.Profile.clean(read())); });
  R.ProfilePage = { save: save, read: read };
})();
