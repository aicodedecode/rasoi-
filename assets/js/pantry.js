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
  function h(tag, cls, text) { var el = document.createElement(tag); if (cls) el.className = cls; if (text !== undefined) el.textContent = text; return el; }
  function label(k) { return R.lang() === 'hi' && data && data.hi[k] ? data.hi[k] : k; }
  function title(r) { return R.lang() === 'hi' && r.hi ? r.hi : r.title; }

  var haveEl = root.querySelector('[data-pantry-have]'), results = root.querySelector('[data-pantry-results]'),
      count = root.querySelector('[data-pantry-count]'), input = root.querySelector('#pantry-input');

  function addKey(k) {
    if (k && state.have.indexOf(k) === -1) { state.have.push(k); save(); render(); }
  }
  function removeKey(k) { state.have = state.have.filter(function (x) { return x !== k; }); save(); render(); }

  function renderHave() {
    haveEl.textContent = '';
    state.have.forEach(function (k) {
      var li = h('li', 'chip'), sp = h('span', 'chip-text', label(k));
      var x = h('button', 'chip-x'); x.type = 'button'; x.innerHTML = ICON_X; x.setAttribute('aria-label', 'Remove ' + k);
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
    if (!state.have.length) { count.textContent = data.recipes.length + ' recipes ready to match. Pick a few ingredients to start.'; return; }
    var m = R.pantryMatch(data.recipes, state.have, { basics: state.basics, staples: data.staples, vegOnly: state.veg });
    count.textContent = m.length ? m.length + (m.length === 1 ? ' recipe uses' : ' recipes use') + ' what you have' : 'No recipe uses those yet. Add a few more ingredients.';
    m.slice(0, 30).forEach(function (x) {
      var r = x.recipe, li = h('li', 'match' + (x.pct === 100 ? ' is-full' : ''));
      li.setAttribute('data-score', x.score);
      var head = h('div', 'match-head');
      var a = h('a', 'match-title', title(r)); a.href = r.url;
      var pct = h('span', 'match-pct', x.pct + '%');
      pct.setAttribute('aria-label', x.pct + ' percent of ingredients in your pantry');
      head.appendChild(a); head.appendChild(pct); li.appendChild(head);
      var bar = h('div', 'match-bar'); var fill = h('span'); fill.style.width = x.pct + '%'; bar.appendChild(fill); li.appendChild(bar);
      li.appendChild(h('p', 'match-meta', R.t('cat.' + r.category) + ' · ' + r.time + ' min · ' + (r.diet === 'veg' ? 'veg' : 'non-veg')));
      if (x.missing.length) {
        var miss = h('div', 'match-missing');
        miss.appendChild(h('p', 'match-need', 'Missing ' + x.missing.length + ':'));
        var ul = h('ul', 'miss-list');
        x.missing.forEach(function (row) {
          var mli = h('li', 'miss');
          var d = h('details', 'buy'), s = h('summary');
          s.innerHTML = ICON_BASKET; s.appendChild(h('span', '', row[1]));
          s.setAttribute('aria-label', 'Buy ' + row[1] + ' online');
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
        add.innerHTML = ICON_BASKET; add.appendChild(document.createTextNode(' Add missing to list'));
        add.addEventListener('click', function () {
          x.missing.forEach(function (row) {
            R.List.upsert({ id: r.id + ':' + row[0], recipeId: r.id, recipeTitle: r.title, recipeSlug: r.slug, recipeUrl: r.url,
                            name: row[1], key: row[5], qty: row[2], unit: row[3], search: row[4], servings: r.servings });
          });
          R.refreshCount();
          R.toast(x.missing.length + ' items added for ' + r.title);
        });
        miss.appendChild(add);
        li.appendChild(miss);
      } else {
        li.appendChild(h('p', 'match-ready', 'You have everything. Time to cook!'));
      }
      results.appendChild(li);
    });
  }

  function render() { renderHave(); renderResults(); }

  root.querySelector('[data-pantry-add]').addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (!data) return;
    var k = R.matchKey(input.value, data.keys, data.hi, data.alias);
    if (k) { addKey(k); input.value = ''; } else { R.toast('No recipe uses "' + input.value.trim() + '" yet'); }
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
    .catch(function () { count.textContent = 'Could not load the recipes. Check your connection and reload.'; });
  renderHave();
})();
