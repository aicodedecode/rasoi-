/* Weekly meal planner: 7 days x breakfast / lunch / dinner, stored on the device (rasoi.plan.v1 through Rasoi.Store).
   v3.7: dishes come from a picker sheet (search over every recipe in English, Hindi, Hinglish and with typos, chips for
   veg / quick / region, recently planned and saved dishes first; typing + Enter still takes the best match),
   "Fill my week" plans the empty meals from the profile and the Kitchen (Rasoi.autoPlan), each meal can be shuffled,
   swapped or locked, servings are per meal, last week can be copied, and "Add week to shopping list" leaves off what
   the Kitchen already has (Rasoi.Kitchen.weekList). textContent only for recipe and user text. */
(function () {
  'use strict';
  var R = window.Rasoi, root = document.querySelector('[data-planner]');
  if (!R || !root) return;
  var K = R.Kitchen || window.RasoiKitchen || null;
  var SVG = function (d) { return '<svg class="icon" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
  var IC = {
    people: SVG('<circle cx="9" cy="8.5" r="3"/><path d="M3.5 19c.6-3 2.8-4.8 5.5-4.8s4.9 1.8 5.5 4.8"/><path d="M15.5 5.8a3 3 0 0 1 0 5.4M17 14.4c1.9.5 3.1 2 3.5 4.6"/>'),
    x: SVG('<path d="m6 6 12 12M18 6 6 18"/>'),
    more: SVG('<circle cx="5.5" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="18.5" cy="12" r="1.6" fill="currentColor" stroke="none"/>'),
    minus: SVG('<path d="M6 12h12"/>'),
    plus: SVG('<path d="M12 6v12M6 12h12"/>'),
    shuffle: SVG('<path d="M4 7h3.5c4 0 5 10 9 10H20M4 17h3.5c1.6 0 2.7-1.6 3.6-3.6M13 9.6C13.9 8 15 7 16.5 7H20M17.5 4.5 20 7l-2.5 2.5M17.5 14.5 20 17l-2.5 2.5"/>'),
    swap: SVG('<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4.5 4.5M8 10.5h5M10.5 8v5"/>'),
    lock: SVG('<rect x="5.5" y="10.5" width="13" height="9" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>'),
    unlock: SVG('<rect x="5.5" y="10.5" width="13" height="9" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 6.8-1.2"/>')
  };
  var $ = function (s) { return root.querySelector(s); };
  var week = $('[data-week]'), summary = $('[data-plan-summary]');
  var fillBtn = $('[data-plan-fill]'), fillText = $('[data-plan-fill-text]'), listBtn = $('[data-plan-list]'), copyBtn = $('[data-plan-copy]'), clearBtn = $('[data-plan-clear]');
  var sheet = $('[data-pick-sheet]'), pickTitle = $('[data-pick-title]'), pickQ = $('[data-pick-q]'), pickForm = $('[data-pick-form]');
  var pickChips = $('[data-pick-chips]'), pickList = $('[data-pick-list]'), pickCount = $('[data-pick-count]');
  var api = null, byId = {}, recipes = [];
  var h = R.el, t = R.t, fmt = R.fmt;

  function hi() { return R.lang() === 'hi'; }
  function setText(el, text) { el.textContent = text; if (hi()) el.lang = 'hi'; else el.removeAttribute('lang'); }
  function title(r) { return hi() && r.hi ? r.hi : r.title; }
  function todayIndex() { return (new Date().getDay() + 6) % 7; } // Monday = 0
  function profile() { return R.Profile ? R.Profile.get() : { diet: 'any', avoid: [], servings: 0 }; }
  function slotName(key) { var p = key.split(':'); return fmt(t('pl.pk.title'), t('day.' + p[0]), t('meal.' + p[1])); }
  function iconBtn(cls, icon, label, act) {
    var b = h('button', 'icon-btn ' + cls); b.type = 'button'; b.innerHTML = icon; b.setAttribute('aria-label', label); b.title = label; b.setAttribute('data-act', act);
    return b;
  }
  function menuBtn(cls, icon, label, act, text) {
    var b = h('button', 'menu-item ' + cls); b.type = 'button'; b.innerHTML = icon; b.setAttribute('aria-label', label); b.setAttribute('data-act', act);
    var sp = h('span'); setText(sp, text); b.appendChild(sp);
    return b;
  }
  function refocus(sel) { var el = week.querySelector(sel); if (el && !el.disabled) el.focus({ preventScroll: true }); }

  // ------------------------------------------------------------------ the Kitchen: what can be cooked, what expires soon
  function kitchenCtx() {
    if (!K || !api) return {};
    var store = K.createStore(), items = store.items();
    if (!items.length) return { store: store, items: items };
    var basics = store.basics(), can = {}, cover = {}, soon = {};
    K.useSoon(items, Date.now(), 3).forEach(function (it) { var d = K.daysLeft(it); if (soon[it.key] === undefined || d < soon[it.key]) soon[it.key] = d; });
    recipes.forEach(function (r) {
      if (!R.mealFits(r, 'breakfast') && !R.mealFits(r, 'lunch')) return;
      var st = K.status((r.ing || []).map(K.ingFromRow), r.servings, r.servings, items, api, { basics: basics });
      if (st.canCook) can[r.id] = true;
      var counted = st.lines.filter(function (l) { return l.status !== 'assumed'; }).length;
      if (counted) cover[r.id] = st.tracked / counted;
    });
    return { store: store, items: items, can: can, cover: cover, soon: soon };
  }

  // ------------------------------------------------------------------ the week
  function render() {
    var plan = R.Plan.data(), n = 0, emptyMeals = 0, today = todayIndex();
    Object.keys(plan.slots).forEach(function (k) { n += plan.slots[k].length; });
    setText(summary, n ? (n === 1 ? t('pl.count1') : fmt(t('pl.count'), n)) : t('pl.hint'));
    listBtn.disabled = !n || !api; clearBtn.disabled = !n;
    copyBtn.hidden = !R.Plan.hasLast();
    Array.prototype.forEach.call(root.querySelectorAll('[data-day-jump]'), function (a) { a.classList.toggle('is-today', Number(a.getAttribute('data-day-jump')) === today); if (a.getAttribute('data-day-jump') == today) a.setAttribute('aria-current', 'date'); else a.removeAttribute('aria-current'); });
    var openMenu = week.querySelector('details.meal-more[open]'), openAt = openMenu && openMenu.closest('[data-slot]');
    openAt = openAt && openAt.getAttribute('data-slot') + '#' + openAt.getAttribute('data-idx');
    var keepOpen = openAt && render.keep; render.keep = false;
    week.textContent = '';
    for (var d = 0; d < 7; d++) {
      var day = h('section', 'day' + (d === today ? ' is-today' : ''));
      day.id = 'day-' + d;
      day.setAttribute('aria-label', t('day.' + d));
      var dh = h('h2', 'day-name'); setText(dh, t('day.' + d));
      if (d === today) { var tb = h('span', 'day-today'); setText(tb, t('pl.today')); dh.appendChild(document.createTextNode(' ')); dh.appendChild(tb); }
      day.appendChild(dh);
      R.MEALS.forEach(function (meal) {
        var key = d + ':' + meal, list = plan.slots[key] || [];
        if (!list.length) emptyMeals++;
        var box = h('div', 'meal' + (list.length ? '' : ' is-empty')); box.setAttribute('data-meal', key);
        var head = h('div', 'meal-head'), mh = h('h3', 'meal-name'); setText(mh, t('meal.' + meal)); head.appendChild(mh); box.appendChild(head);
        var ul = h('ul', 'meal-items');
        list.forEach(function (entry, idx) {
          var r = byId[entry.id];
          if (!r) return;
          var name = title(r), li = h('li', 'meal-item' + (entry.lock ? ' is-locked' : ''));
          li.setAttribute('data-slot', key); li.setAttribute('data-idx', String(idx));
          var a = h('a', 'meal-dish'); setText(a, name); a.href = r.url + (r.url.indexOf('?') === -1 ? '?' : '&') + 'servings=' + entry.servings;   // B19
          li.appendChild(a);
          // v3.8: the dish name and its servings show; servings, shuffle, swap, lock and remove sit in one ⋯ menu per dish
          var sn = h('span', 'meal-serv-q'); sn.innerHTML = IC.people; sn.appendChild(h('b', '', String(entry.servings))); sn.title = fmt(t('pl.servn'), entry.servings);
          li.appendChild(sn);
          var menu = h('details', 'menu meal-more'), msum = h('summary', 'menu-btn'); msum.innerHTML = IC.more;
          msum.setAttribute('aria-label', fmt(t('pl.mealmore'), name)); msum.title = fmt(t('pl.mealmore'), name);
          menu.appendChild(msum);
          var ctl = h('div', 'menu-list meal-ctl');
          var sv = h('div', 'meal-serv'); sv.setAttribute('role', 'group'); sv.setAttribute('aria-label', fmt(t('pl.servings'), name));
          var svl = h('span', 'meal-serv-label'); setText(svl, t('pl.serv')); sv.appendChild(svl);
          var less = h('button', 'step-btn'); less.type = 'button'; less.innerHTML = IC.minus; less.setAttribute('data-serv', '-1'); less.setAttribute('aria-label', fmt(t('pl.servless'), name)); less.disabled = entry.servings <= 1;
          var more = h('button', 'step-btn'); more.type = 'button'; more.innerHTML = IC.plus; more.setAttribute('data-serv', '1'); more.setAttribute('aria-label', fmt(t('pl.servmore'), name)); more.disabled = entry.servings >= 50;
          var num = h('span', 'meal-serv-n'); num.innerHTML = IC.people; num.appendChild(h('b', '', String(entry.servings)));
          num.setAttribute('aria-live', 'polite'); num.title = fmt(t('pl.servn'), entry.servings);
          sv.appendChild(less); sv.appendChild(num); sv.appendChild(more);
          ctl.appendChild(sv);
          var sh = menuBtn('meal-shuffle', IC.shuffle, fmt(t('pl.shuffle'), name), 'shuffle', t('pl.shufflet')); sh.disabled = !!entry.lock;
          ctl.appendChild(sh);
          ctl.appendChild(menuBtn('meal-swap', IC.swap, fmt(t('pl.swap'), name), 'swap', t('pl.swapt')));
          var lk = menuBtn('meal-lock', entry.lock ? IC.lock : IC.unlock, fmt(t('pl.lock'), name), 'lock', t('pl.lockt')); lk.setAttribute('aria-pressed', entry.lock ? 'true' : 'false');
          ctl.appendChild(lk);
          ctl.appendChild(menuBtn('meal-remove', IC.x, fmt(t('pl.remove'), name), 'remove', t('pl.removet')));
          menu.appendChild(ctl);
          li.appendChild(menu);
          ul.appendChild(li);
        });
        box.appendChild(ul);
        // an empty meal: a full-width "+ Add dish"; a planned one: a small + next to the meal name (one more dish, e.g. rice with dal)
        var add = h('button', list.length ? 'icon-btn meal-pick meal-pick-more' : 'btn meal-pick'); add.type = 'button'; add.setAttribute('data-act', 'add'); add.setAttribute('data-key', key);
        add.innerHTML = IC.plus;
        if (!list.length) { var at = h('span'); setText(at, t('pl.add')); add.appendChild(at); }
        add.setAttribute('aria-label', fmt(t('pl.adddish'), t('meal.' + meal), t('day.' + d))); add.title = t('pl.add');
        add.setAttribute('aria-haspopup', 'dialog'); add.setAttribute('aria-controls', 'pick-sheet');
        if (list.length) head.appendChild(add); else box.appendChild(add);
        day.appendChild(box);
      });
      week.appendChild(day);
    }
    if (keepOpen) {
      var sp = openAt.split('#'), li2 = week.querySelector('[data-slot="' + sp[0] + '"][data-idx="' + sp[1] + '"] details.meal-more');
      if (li2) li2.open = true;
    }
    fillBtn.disabled = !api;
    setText(fillText, emptyMeals ? t('pl.fill') : t('pl.shuffleall'));
  }

  week.addEventListener('click', function (ev) {
    var b = ev.target.closest('button');
    if (!b || !week.contains(b)) return;
    var act = b.getAttribute('data-act');
    if (act === 'add') { openPicker(b.getAttribute('data-key'), null, b); return; }
    var li = b.closest('[data-slot]');
    if (!li) return;
    var key = li.getAttribute('data-slot'), idx = Number(li.getAttribute('data-idx')), p = key.split(':'), d = Number(p[0]), meal = p[1];
    var entry = (R.Plan.data().slots[key] || [])[idx], r = entry && byId[entry.id];
    if (!entry || !r) return;
    var here = '[data-slot="' + key + '"][data-idx="' + idx + '"] ';
    var serv = b.getAttribute('data-serv');
    if (serv) { R.Plan.setServings(d, meal, idx, entry.servings + Number(serv)); render.keep = true; render(); refocus(here + '[data-serv="' + serv + '"]'); return; }
    if (act === 'lock') { R.Plan.setLock(d, meal, idx, !entry.lock); render.keep = true; render(); refocus(here + '.meal-lock'); return; }
    if (act === 'swap') { openPicker(key, idx, b); return; }
    if (act === 'shuffle') {
      if (R.tooSoon(b, 300)) return;
      var prof = profile(), cur = R.Plan.data();
      var out = R.autoPlan({ recipes: recipes, slots: cur.slots, only: [key], diet: prof.diet, avoid: prof.avoid, today: todayIndex(), kitchen: kitchenCtx() });
      if (!out.filled) { R.toast(t('pl.nofill')); return; }
      R.Plan.setSlots(out.slots); render(); refocus(here + '.meal-shuffle');
      var nr = byId[out.slots[key][0].id]; if (nr) R.toast(fmt(t('pl.swapped'), title(nr)));
      return;
    }
    if (act === 'remove') {
      var snap = R.Plan.data(); R.Plan.remove(d, meal, idx); render();
      R.undoable('plan', fmt(t('toast.delone'), title(r)), t('toast.delmany'), function () { R.Plan.save(snap); render(); });
    }
  });

  fillBtn.addEventListener('click', function () {
    if (!api || R.tooSoon(fillBtn, 600)) return;
    var plan = R.Plan.data(), snap = JSON.parse(JSON.stringify(plan)), empty = 0;
    for (var d = 0; d < 7; d++) R.MEALS.forEach(function (m) { if (!(plan.slots[d + ':' + m] || []).length) empty++; });
    var prof = profile();
    var out = R.autoPlan({ recipes: recipes, slots: plan.slots, diet: prof.diet, avoid: prof.avoid, servings: prof.servings || 0, today: todayIndex(), kitchen: kitchenCtx(), reshuffle: empty === 0 });
    if (!out.filled) { R.toast(t('pl.nofill')); return; }
    R.Plan.setSlots(out.slots); render();
    R.snack(fmt(empty ? t('pl.filled') : t('pl.shuffled'), out.filled), t('toast.undo'), function () { R.Plan.save(snap); render(); R.toast(t('toast.undone')); });
  });
  copyBtn.addEventListener('click', function () {
    var snap = R.Plan.data(), n = R.Plan.copyLast();
    render();
    if (!n) { R.toast(t('pl.copynone')); return; }
    R.snack(fmt(t('pl.copied'), n), t('toast.undo'), function () { R.Plan.save(snap); render(); R.toast(t('toast.undone')); });
  });
  listBtn.addEventListener('click', function () {
    if (!api || R.tooSoon(listBtn, 800)) return;
    var plan = R.Plan.data(), store = K ? K.createStore() : null, items = store ? store.items() : [];
    var res = store && items.length ? K.weekList(plan, byId, items, api, { basics: store.basics() }) : { items: R.planToListItems(plan, byId), covered: [] };
    R.List.replacePlan(res.items);
    R.refreshCount();
    var n = R.mergeList(res.items).length;
    try { sessionStorage.setItem('rasoi.flash', JSON.stringify({ k: res.covered.length ? 'l.weekkitchen' : 'l.weekadded', a: [n, res.covered.length] })); } catch (e) { /* private mode */ }
    location.href = root.getAttribute('data-list-url');
  });
  clearBtn.addEventListener('click', function () {
    var snap = R.Plan.data();
    R.Plan.clear(); render();
    R.snack(t('toast.weekcleared'), t('toast.undo'), function () { R.Plan.save(snap); render(); R.toast(t('toast.undone')); });
  });

  // ------------------------------------------------------------------ the dish picker sheet
  var pick = { key: null, idx: null, opener: null, f: { veg: false, quick: false, region: '' }, shown: [] };
  var CHIPS = ['veg', 'quick', 'region:North', 'region:South', 'region:East', 'region:West', 'region:North-East'];
  function chipOn(c) { return c === 'veg' ? pick.f.veg : (c === 'quick' ? pick.f.quick : pick.f.region === c.slice(7)); }
  function paintChips() {
    pickChips.textContent = '';
    CHIPS.forEach(function (c) {
      var b = h('button', 'pchip'); b.type = 'button'; b.setAttribute('data-pf', c); b.setAttribute('aria-pressed', chipOn(c) ? 'true' : 'false');
      setText(b, c === 'veg' ? t('pl.pk.veg') : (c === 'quick' ? t('pl.pk.quick') : t('region.' + c.slice(7))));
      pickChips.appendChild(b);
    });
  }
  pickChips.addEventListener('click', function (ev) {
    var b = ev.target.closest('.pchip'); if (!b) return;
    var c = b.getAttribute('data-pf');
    if (c === 'veg') pick.f.veg = !pick.f.veg;
    else if (c === 'quick') pick.f.quick = !pick.f.quick;
    else pick.f.region = pick.f.region === c.slice(7) ? '' : c.slice(7);
    paintChips(); paintList();
    var again = pickChips.querySelector('[data-pf="' + c + '"]'); if (again) again.focus({ preventScroll: true });
  });

  function row(r) {
    var b = h('button', 'pick-row'); b.type = 'button';
    b.setAttribute('data-id', String(r.id)); b.setAttribute('data-diet', r.diet); b.setAttribute('data-time', String(r.time || 0)); b.setAttribute('data-region', r.region);
    var dot = h('span', 'pick-dot pick-dot-' + (r.diet === 'veg' ? 'veg' : 'nonveg')); dot.setAttribute('role', 'img'); dot.setAttribute('aria-label', r.diet === 'veg' ? t('pl.pk.veg1') : t('pl.pk.nonveg1'));
    b.appendChild(dot);
    var tx = h('span', 'pick-text');
    var nm = h('span', 'pick-name'); setText(nm, title(r)); tx.appendChild(nm);
    var sub = [hi() ? r.title : (r.hi || ''), t('region.' + r.region), r.time ? fmt(t('pl.pk.min'), r.time) : ''].filter(Boolean).join(' · ');
    var sb = h('span', 'pick-sub', sub); tx.appendChild(sb);
    b.appendChild(tx);
    return b;
  }
  function section(id, label, list) {
    if (!list.length) return;
    var s = h('section', 'pick-group'); s.setAttribute('data-sec', id);
    var hh = h('h3', 'pick-sec'); setText(hh, label); s.appendChild(hh);
    list.forEach(function (r) { s.appendChild(row(r)); });
    pickList.appendChild(s);
  }
  function paintList() {
    if (!api) return;
    var q = pickQ.value.trim(), meal = pick.key ? pick.key.split(':')[1] : 'lunch';
    var o = { veg: pick.f.veg, quick: pick.f.quick, region: pick.f.region };
    pickList.textContent = ''; pickList.scrollTop = 0;
    var shown = [];
    if (q) {
      var found = R.dishSearch(q, recipes, api.syn, o);
      shown = found;
      section('found', t('pl.pk.found'), found.slice(0, 60));
    } else {
      var ok = {}, seen = {};
      R.dishSearch('', recipes, api.syn, o).forEach(function (r) { ok[r.id] = r; });
      var take = function (ids, max) { var out = []; ids.forEach(function (id) { var r = ok[id]; if (r && !seen[id] && out.length < max) { seen[id] = 1; out.push(r); } }); return out; };
      var plan = R.Plan.data(), planned = [];
      Object.keys(plan.slots).concat(plan.last ? Object.keys(plan.last.slots).map(function (k) { return 'L' + k; }) : []).forEach(function (k) {
        (k.charAt(0) === 'L' ? plan.last.slots[k.slice(1)] : plan.slots[k]).forEach(function (e) { planned.push(e.id); });
      });
      var recent = take(R.Plan.recent().concat(planned), 8);
      var saved = take(R.Saved ? R.Saved.all() : [], 12);
      var popular = R.dishSearch('', recipes, api.syn, o).filter(function (r) { return !seen[r.id] && R.mealFits(r, meal); });
      popular.forEach(function (r) { seen[r.id] = 1; });
      var rest = R.dishSearch('', recipes, api.syn, o).filter(function (r) { return !seen[r.id]; });
      section('recent', t('pl.pk.recent'), recent);
      section('saved', t('pl.pk.saved'), saved);
      section('meal', fmt(t('pl.pk.for'), t('meal.' + meal)), popular);
      section('more', t('pl.pk.more'), rest);
      shown = recent.concat(saved, popular, rest);
    }
    pick.shown = shown;
    pickCount.setAttribute('data-n', String(shown.length));
    setText(pickCount, fmt(t('pl.pk.count'), shown.length));
    if (!shown.length) { var p = h('p', 'note pick-none'); setText(p, t('pl.pk.none')); pickList.appendChild(p); }
  }
  pickQ.addEventListener('input', paintList);
  pickList.addEventListener('click', function (ev) {
    var b = ev.target.closest('.pick-row'); if (!b) return;
    choose(byId[b.getAttribute('data-id')]);
  });
  pickForm.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var q = pickQ.value.trim();
    var r = pick.shown[0] && q ? pick.shown[0] : (q && R.pickDish ? R.pickDish(q, recipes) : null);   // typing + Enter: the best match (v3.5.1 A11)
    if (!r) { R.toast(t('pl.pick')); return; }
    choose(r);
  });
  function choose(r) {
    if (!r || !pick.key) return;
    var p = pick.key.split(':'), d = Number(p[0]), meal = p[1], key = pick.key, idx = pick.idx;
    if (idx === null) R.Plan.add(d, meal, r.id, profile().servings || r.servings);
    else R.Plan.replace(d, meal, idx, r.id);
    R.Plan.noteRecent(r.id);
    pick.opener = null;
    closePicker();
    render();
    var list = R.Plan.data().slots[key] || [], at = idx === null ? list.length - 1 : idx;
    refocus('[data-slot="' + key + '"][data-idx="' + at + '"] .meal-dish');
    R.toast(idx === null ? fmt(t('pl.added'), title(r), slotName(key)) : fmt(t('pl.swapped'), title(r)));
  }
  function openPicker(key, idx, opener) {
    if (!api) return;
    pick.key = key; pick.idx = idx; pick.opener = opener || null;
    var prof = profile();
    pick.f = { veg: ['veg', 'jain', 'vegan'].indexOf(prof.diet) !== -1, quick: false, region: '' };   // a veg profile starts with Veg on
    var entry = idx === null ? null : (R.Plan.data().slots[key] || [])[idx];
    var p = key.split(':');
    setText(pickTitle, entry ? fmt(t('pl.pk.swap'), t('day.' + p[0]), t('meal.' + p[1])) : slotName(key));
    pickQ.value = '';
    pickQ.placeholder = fmt(t('pl.pk.ph'), recipes.length);
    if (hi()) pickQ.lang = 'hi'; else pickQ.removeAttribute('lang');
    paintChips(); paintList();
    if (typeof sheet.showModal === 'function') sheet.showModal(); else sheet.setAttribute('open', '');
    pickQ.focus();
  }
  function closePicker() { if (sheet.open) { if (typeof sheet.close === 'function') sheet.close(); else sheet.removeAttribute('open'); } }
  root.querySelector('[data-pick-close]').addEventListener('click', closePicker);
  sheet.addEventListener('click', function (ev) { if (ev.target === sheet) closePicker(); });   // a tap on the backdrop
  sheet.addEventListener('close', function () {                                               // also Esc and Android back
    var o = pick.opener; pick.opener = null;
    if (o && document.body.contains(o)) o.focus({ preventScroll: true });
  });

  document.addEventListener('rasoi:lang', function () { render(); if (sheet.open && pick.key) { var keep = pickQ.value; openPicker(pick.key, pick.idx, pick.opener); pickQ.value = keep; paintList(); } });
  window.addEventListener('storage', function (ev) { if (!ev.key || /^rasoi\.(plan|kitchen|profile)/.test(ev.key)) render(); });

  render();   // the week shows at once (empty boxes); dishes appear when the recipe index is in
  fetch(root.getAttribute('data-api'), { headers: { Accept: 'application/json' } })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (j) {
      api = j; recipes = j.recipes;
      recipes.forEach(function (r) { byId[r.id] = r; });
      render();
    })
    .catch(function () { setText(summary, t('pl.loadfail')); });
})();
