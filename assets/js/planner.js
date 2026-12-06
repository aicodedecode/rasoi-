/* Weekly meal planner: 7 days x breakfast / lunch / dinner, stored in localStorage (rasoi.plan.v1).
   "Make shopping list" turns the week into scaled list items that the List page merges. textContent only. */
(function () {
  'use strict';
  var R = window.Rasoi, root = document.querySelector('[data-planner]');
  if (!R || !root) return;
  var ICON_PEOPLE = '<svg class="icon" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8.5" r="3"/><path d="M3.5 19c.6-3 2.8-4.8 5.5-4.8s4.9 1.8 5.5 4.8"/><path d="M15.5 5.8a3 3 0 0 1 0 5.4M17 14.4c1.9.5 3.1 2 3.5 4.6"/></svg>';
  var ICON_X = '<svg class="icon" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
  var week = root.querySelector('[data-week]'), summary = root.querySelector('[data-plan-summary]');
  var listBtn = root.querySelector('[data-plan-list]'), clearBtn = root.querySelector('[data-plan-clear]');
  var byId = {}, byTitle = {}, recipes = [];

  var h = R.el, t = R.t, fmt = R.fmt;
  function setText(el, text) { el.textContent = text; if (R.lang() === 'hi') el.lang = 'hi'; else el.removeAttribute('lang'); }
  function title(r) { return R.lang() === 'hi' && r.hi ? r.hi : r.title; }
  function todayIndex() { return (new Date().getDay() + 6) % 7; } // Monday = 0

  function render() {
    week.textContent = '';
    var plan = R.Plan.data(), n = R.Plan.count();
    setText(summary, n ? (n === 1 ? t('pl.count1') : fmt(t('pl.count'), n)) : t('pl.hint'));
    listBtn.disabled = !n; clearBtn.disabled = !n;
    for (var d = 0; d < 7; d++) {
      var day = h('section', 'day' + (d === todayIndex() ? ' is-today' : ''));
      day.setAttribute('aria-label', R.t('day.' + d));
      day.appendChild(h('h2', 'day-name', R.t('day.' + d)));
      R.MEALS.forEach(function (meal) {
        var box = h('div', 'meal');
        box.appendChild(h('h3', 'meal-name', R.t('meal.' + meal)));
        var ul = h('ul', 'meal-items');
        (plan.slots[d + ':' + meal] || []).forEach(function (entry, idx) {
          var r = byId[entry.id];
          if (!r) return;
          var li = h('li', 'meal-item');
          var a = h('a', 'meal-dish', title(r)); a.href = r.url + (r.url.indexOf('?') === -1 ? '?' : '&') + 'servings=' + entry.servings;   // B19
          var sv = h('label', 'meal-serv');
          var num = h('input', 'form-control form-control-sm'); num.type = 'number'; num.min = 1; num.max = 50; num.value = entry.servings; num.inputMode = 'numeric';
          num.setAttribute('aria-label', fmt(t('pl.servings'), title(r)));
          (function (dd, mm, ii) { num.addEventListener('change', function () { R.Plan.setServings(dd, mm, ii, num.value); render(); }); })(d, meal, idx);
          sv.insertAdjacentHTML('afterbegin', ICON_PEOPLE); sv.appendChild(num); sv.title = t('pl.serv');
          var x = h('button', 'icon-btn icon-btn-sm'); x.type = 'button'; x.innerHTML = ICON_X; x.setAttribute('aria-label', fmt(t('pl.remove'), title(r)));
          (function (dd, mm, ii, name) { x.addEventListener('click', function () {
            var snap = R.Plan.data(); R.Plan.remove(dd, mm, ii); render();
            R.undoable('plan', fmt(t('toast.delone'), name), t('toast.delmany'), function () { R.Plan.save(snap); render(); });
          }); })(d, meal, idx, title(r));
          li.appendChild(a); li.appendChild(sv); li.appendChild(x); ul.appendChild(li);
        });
        box.appendChild(ul);
        var form = h('form', 'meal-add');
        var inp = h('input', 'form-control'); inp.setAttribute('list', 'plan-recipes'); inp.placeholder = t('pl.dish'); inp.maxLength = 160;
        inp.setAttribute('aria-label', fmt(t('pl.adddish'), t('meal.' + meal), t('day.' + d)));
        form.appendChild(inp);
        (function (dd, mm) {
          form.addEventListener('submit', function (ev) {
            ev.preventDefault();
            if (inp.dataset.done) return;
            var r = byTitle[inp.value.trim().toLowerCase()] || (R.pickDish ? R.pickDish(inp.value, recipes) : null);   // "rajma" -> Rajma Masala (A11)
            if (!r) { R.toast(t('pl.pick')); return; }
            inp.dataset.done = '1';
            R.Plan.add(dd, mm, r.id, (R.Profile && R.Profile.get().servings) || r.servings); render();
            var again = week.querySelector('[aria-label="' + R.t('day.' + dd) + '"]');
            if (again) { var f = again.querySelectorAll('.meal-add input')[R.MEALS.indexOf(mm)]; if (f) f.focus(); }
          });
          inp.addEventListener('change', function () { if (!inp.dataset.done && byTitle[inp.value.trim().toLowerCase()]) form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event('submit')); });
        })(d, meal);
        box.appendChild(form);
        day.appendChild(box);
      });
      week.appendChild(day);
    }
  }

  listBtn.addEventListener('click', function () {
    var items = R.planToListItems(R.Plan.data(), byId);
    R.List.replacePlan(items);
    R.refreshCount();
    location.href = root.getAttribute('data-list-url');
  });
  clearBtn.addEventListener('click', function () {
    var snap = R.Plan.data();
    R.Plan.clear(); render();
    R.snack(t('toast.weekcleared'), t('toast.undo'), function () { R.Plan.save(snap); render(); R.toast(t('toast.undone')); });
  });
  document.addEventListener('rasoi:lang', function () { fillDatalist(); render(); });
  window.addEventListener('storage', render);

  function fillDatalist() {
    var dl = document.getElementById('plan-recipes');
    dl.textContent = '';
    recipes.forEach(function (r) { var o = document.createElement('option'); o.value = title(r); dl.appendChild(o); });
  }

  fetch(root.getAttribute('data-api'), { headers: { Accept: 'application/json' } })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (j) {
      recipes = j.recipes;
      recipes.forEach(function (r) { byId[r.id] = r; byTitle[r.title.toLowerCase()] = r; if (r.hi) byTitle[r.hi.toLowerCase()] = r; });
      fillDatalist();
      render();
    })
    .catch(function () { setText(summary, t('pl.loadfail')); });
})();
