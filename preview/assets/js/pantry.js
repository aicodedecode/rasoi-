/* "What can I cook?" pantry matcher. Data from api.php (cached offline by the service worker).
   All recipe / user text goes in with textContent; innerHTML only for the static icon markup below. */
(function () {
  'use strict';
  var R = window.Rasoi, root = document.querySelector('[data-pantry]');
  if (!R || !root) return;
  var KEY = 'rasoi.pantry.v1';
  var ICON_BASKET = '<svg class="icon" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10h16l-1.6 8.3a2 2 0 0 1-2 1.7H7.6a2 2 0 0 1-2-1.7Z"/><path d="m8.5 10 3-5.5M15.5 10l-3-5.5M9.5 14v2.5M14.5 14v2.5"/></svg>';
  var ICON_X = '<svg class="icon" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
  var data = null;
  var state = (function () {
    var s; try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { s = null; }
    s = s && typeof s === 'object' ? s : {};
    return { have: Array.isArray(s.have) ? s.have.filter(function (k) { return typeof k === 'string'; }).slice(0, 80) : [], basics: s.basics !== false, veg: !!s.veg };
  })();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignore */ } }
  var h = R.el, t = R.t, fmt = R.fmt;
  function setText(el, text) { el.textContent = text; if (R.lang() === 'hi') el.lang = 'hi'; else el.removeAttribute('lang'); }
  function label(k) { return R.lang() === 'hi' && data && data.hi[k] ? data.hi[k] : k; }
  function title(r) { return R.lang() === 'hi' && r.hi ? r.hi : r.title; }

  var haveEl = root.querySelector('[data-pantry-have]'), results = root.querySelector('[data-pantry-results]'),
      count = root.querySelector('[data-pantry-count]'), input = root.querySelector('#pantry-input'),
      jump = root.querySelector('[data-pantry-jump]');

  function addKey(k) {
    if (k && state.have.indexOf(k) === -1) { state.have.push(k); save(); render(); }
  }
  function removeKey(k) { state.have = state.have.filter(function (x) { return x !== k; }); save(); render(); }

  function renderHave() {
    haveEl.textContent = '';
    state.have.forEach(function (k) {
      var li = h('li', 'chip'), sp = h('span', 'chip-text', label(k));
      var x = h('button', 'chip-x'); x.type = 'button'; x.innerHTML = ICON_X; x.setAttribute('aria-label', fmt(t('p.remove'), label(k)));
      x.addEventListener('click', function () { removeKey(k); });
      li.appendChild(sp); li.appendChild(x); haveEl.appendChild(li);
    });
    root.querySelectorAll('[data-pick]').forEach(function (b) {
      b.setAttribute('aria-pressed', state.have.indexOf(b.getAttribute('data-pick')) !== -1 ? 'true' : 'false');
    });
  }

  function renderResults() {
    results.textContent = '';
    if (!data) return;
    if (jump) jump.hidden = true;
    if (!state.have.length) { setText(count, fmt(t('p.ready'), data.recipes.length)); return; }
    var m = R.pantryMatch(data.recipes, state.have, { basics: state.basics, staples: data.staples, vegOnly: state.veg });
    // The matches sit below the picker, a screen or more down on a phone: one tap takes you there (v3.5.1 A5).
    if (jump && m.length) { setText(jump, m.length === 1 ? t('p.jump1') : fmt(t('p.jump'), m.length)); jump.hidden = false; }
    setText(count, m.length ? (m.length === 1 ? t('p.count1') : fmt(t('p.count'), m.length)) : t('p.none'));
    m.slice(0, 30).forEach(function (x) {
      var r = x.recipe, li = h('li', 'match' + (x.pct === 100 ? ' is-full' : ''));
      li.setAttribute('data-score', x.score);
      var head = h('div', 'match-head');
      var a = h('a', 'match-title', title(r)); a.href = r.url;
      var pct = h('span', 'match-pct', x.pct + '%');
      pct.setAttribute('role', 'img');
      pct.setAttribute('aria-label', fmt(t('p.pct'), x.pct));
      head.appendChild(a); head.appendChild(pct); li.appendChild(head);
      var bar = h('div', 'match-bar'); var fill = h('span'); fill.style.width = x.pct + '%'; bar.appendChild(fill); li.appendChild(bar);
      li.appendChild(h('p', 'match-meta', t('cat.' + r.category) + ' · ' + r.time + ' ' + t('u.min') + ' · ' + t(r.diet === 'veg' ? 'diet.vegshort' : 'diet.nonvegshort')));
      if (x.missing.length) {
        var miss = h('div', 'match-missing');
        miss.appendChild(h('p', 'match-need', fmt(t('p.missing'), x.missing.length)));
        var ul = h('ul', 'miss-list');
        x.missing.forEach(function (row) {
          var mli = h('li', 'miss');
          var d = h('details', 'buy'), s = h('summary');
          s.innerHTML = ICON_BASKET; var nm = h('span', '', row[1]); nm.lang = 'en'; s.appendChild(nm);
          s.setAttribute('aria-label', fmt(t('buy.aria'), row[1]));
          d.appendChild(s);
          var menu = h('ul', 'buy-menu');
          R.storeLinks(row[4] || row[1]).forEach(function (st) {
            var sa = h('a', 'store store-' + st.id, st.name); sa.href = st.url; sa.target = '_blank'; sa.rel = 'noopener noreferrer';
            var sl = h('li'); sl.appendChild(sa); menu.appendChild(sl);
          });
          d.appendChild(menu); mli.appendChild(d); ul.appendChild(mli);
        });
        miss.appendChild(ul);
        var add = h('button', 'btn btn-sm btn-outline-ink'); add.type = 'button';
        var onList = function () { return x.missing.every(function (row) { return R.List.has(r.id + ':' + row[0]); }); };
        var addLbl = h('span', '', t(onList() ? 'k.addeddone' : 'p.addmissing'));
        add.innerHTML = ICON_BASKET; add.appendChild(addLbl);
        add.classList.toggle('is-added', onList());
        add.addEventListener('click', function () {
          if (R.tooSoon(add)) return;
          if (onList()) { R.toast(t('toast.added2')); return; }   // idempotent (QA A1)
          x.missing.forEach(function (row) {
            R.List.upsert({ id: r.id + ':' + row[0], recipeId: r.id, recipeTitle: r.title, recipeSlug: r.slug, recipeUrl: r.url,
                            name: row[1], key: row[5], qty: row[2], unit: row[3], search: row[4], servings: r.servings });
          });
          R.refreshCount();
          R.toast(fmt(t('p.added'), x.missing.length, title(r)));
          addLbl.textContent = t('k.addeddone'); add.classList.add('is-added');
        });
        miss.appendChild(add);
        li.appendChild(miss);
      } else {
        li.appendChild(h('p', 'match-ready', t('p.all')));
      }
      results.appendChild(li);
    });
  }

  function render() { renderHave(); renderResults(); }

  // Rasoi.Pantry: the ingredient index, what is ticked, and a way to add (the fridge-photo scan lives on /scan/ since v3.7).
  R.Pantry = {
    data: function () { return data; },
    have: function () { return state.have.slice(); },
    add: function (keys) {
      (keys || []).forEach(function (k) { if (typeof k === 'string' && data && data.keys[k] !== undefined && state.have.indexOf(k) === -1) state.have.push(k); });
      save(); render();
    }
  };

  root.querySelector('[data-pantry-add]').addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (!data) return;
    var k = R.matchKey(input.value, data.keys, data.hi, data.alias);
    if (k) { addKey(k); input.value = ''; } else { R.toast(fmt(t('p.unknown'), input.value.trim())); }
  });
  root.querySelectorAll('[data-pick]').forEach(function (b) {
    b.addEventListener('click', function () {
      var k = b.getAttribute('data-pick');
      if (state.have.indexOf(k) === -1) addKey(k); else removeKey(k);
    });
  });
  var basics = root.querySelector('[data-pantry-basics]'), veg = root.querySelector('[data-pantry-veg]');
  basics.checked = state.basics; veg.checked = state.veg;
  basics.addEventListener('change', function () { state.basics = basics.checked; save(); render(); });
  veg.addEventListener('change', function () { state.veg = veg.checked; save(); render(); });
  // The Kitchen page's stock (rasoi.kitchen.v1): tick every ingredient you have some of.
  var useKitchen = root.querySelector('[data-pantry-kitchen]');
  if (useKitchen) useKitchen.addEventListener('click', function () {
    if (!data) return;
    var items = [];
    try { var kd = JSON.parse(localStorage.getItem('rasoi.kitchen.v1')); items = kd && Array.isArray(kd.items) ? kd.items : []; } catch (e) { items = []; }
    var keys = items.filter(function (it) { return it && typeof it.key === 'string' && data.keys[it.key] !== undefined && !(typeof it.qty === 'number' && it.qty <= 0); })
                    .map(function (it) { return it.key; });
    if (!keys.length) { R.toast(t('k.nokitchen')); return; }
    keys.forEach(function (k) { if (state.have.indexOf(k) === -1) state.have.push(k); });
    save(); render();
    R.toast(fmt(t('k.usedkitchen'), keys.length));
  });
  // The picture picker (assets/js/produce.js): vegetables, fruit, dairy, dals, masale… with Hindi names.
  var pickBtn = root.querySelector('[data-pantry-picker]');
  if (pickBtn && R.Produce) pickBtn.addEventListener('click', function () {
    var sel = {}; state.have.forEach(function (k) { sel[k] = {}; });
    R.Produce.picker({ multi: true, selected: sel, allowEmpty: true, doneLabel: t('pk.selected'), done: function (rows) {
      var keep = {}; rows.forEach(function (r) { keep[r.key] = 1; });
      // keys the picker knows follow the picker; the rest (typed, from the kitchen) stay
      state.have = state.have.filter(function (k) { return keep[k] || !R.Produce.item(k); });
      rows.forEach(function (r) { if (state.have.indexOf(r.key) === -1) state.have.push(r.key); });
      save(); render();
    } });
  });
  root.querySelector('[data-pantry-clear]').addEventListener('click', function () { state.have = []; save(); render(); });
  document.addEventListener('rasoi:lang', render);

  fetch(root.getAttribute('data-api'), { headers: { Accept: 'application/json' } })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (j) {
      data = j;
      var dl = document.getElementById('pantry-keys');
      Object.keys(j.keys).forEach(function (k) {
        if (k === 'water') return;
        var o = document.createElement('option'); o.value = k; if (j.hi[k]) o.label = j.hi[k]; dl.appendChild(o);
      });
      render();
    })
    .catch(function () { setText(count, t('p.loadfail')); });
  renderHave();
})();
