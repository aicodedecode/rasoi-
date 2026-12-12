/* Static edition only (GitHub Pages, built by tools/build_static.php): there is no PHP at runtime, so
   - the catalogue's search, region/diet/festival chips and filters run here, over the pre-rendered cards,
     with the same rules as find_recipes() in includes/repo.php and the same ?q=&region=… URLs;
   (cook mode rescales itself from ?servings= in assets/js/cook.js, in both editions). */
(function () {
  'use strict';
  var R = window.Rasoi;
  if (!R) return;
  function ready(fn) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn); else fn(); }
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
    data.recipes.forEach(function (r) { byId[r.id] = r; if (r.cuisine) cuisines[r.cuisine] = true; });
    var cards = Array.prototype.slice.call(grid.querySelectorAll('[data-recipe-id]'));
    // The home page ships its first cards only. The rest are in data/cards.html (static build: <template data-src>)
    // or inline in the <template>, and are added on "Show all", on scrolling near the end, or when a filter is used.
    var moreTpl = document.querySelector('template[data-more-cards]'), moreBtn = document.querySelector('[data-more]'), loading = null;
    R.cardsReady = Promise.resolve();
    function hydrate() {
      if (!moreTpl) return R.cardsReady;
      if (loading) return loading;
      var src = moreTpl.getAttribute('data-src');
      var got = src ? fetch(src).then(function (res) {
        if (!res.ok) throw new Error('cards ' + res.status);
        return res.text();
      }).then(function (html) { var t = document.createElement('template'); t.innerHTML = html; return t.content; }) : Promise.resolve(moreTpl.content);
      loading = got.then(function (frag) {
        grid.appendChild(frag);
        if (moreTpl.parentNode) moreTpl.parentNode.removeChild(moreTpl);
        moreTpl = null;
        if (moreBtn) { var w = moreBtn.closest('.more-wrap') || moreBtn; w.parentNode.removeChild(w); moreBtn = null; }
        cards = Array.prototype.slice.call(grid.querySelectorAll('[data-recipe-id]'));
        if (R.paintSaved) R.paintSaved();
        try { document.dispatchEvent(new CustomEvent('rasoi:cards')); } catch (e) { /* old browsers */ }
        apply(cur);
      }, function () { loading = null; });   // offline and not cached: keep the button, try again on the next press
      R.cardsReady = loading;
      return loading;
    }
    R.showAllCards = hydrate;
    if (moreBtn) {
      moreBtn.addEventListener('click', function () { hydrate(); });
      if ('IntersectionObserver' in window) {
        var io = new IntersectionObserver(function (es) {
          if (es.some(function (e) { return e.isIntersecting; })) { io.disconnect(); hydrate(); }
        }, { rootMargin: '600px 0px' });
        // Only once the visitor has scrolled: at load the button may already sit inside the margin on tall screens.
        window.addEventListener('scroll', function once() { window.removeEventListener('scroll', once); if (moreBtn) io.observe(moreBtn); }, { passive: true });
      }
    }
    var KEYS = ['q', 'region', 'diet', 'category', 'time', 'tag', 'spice', 'cuisine', 'goal', 'cook'];
    var order = {};
    data.recipes.forEach(function (r, i) { order[r.id] = i; });
    var lastSpans = {};   // filters that came from words typed in the box, and those words ("high protein")

    // Same normalisation as read_filters(): unknown values are ignored, and filter words in the query become filters.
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
        cuisine: cuisines[g('cuisine')] ? g('cuisine') : '',
        goal: (data.goals || []).indexOf(g('goal')) >= 0 ? g('goal') : '',
        cook: g('cook') === 'now' ? 'now' : ''   // "Can cook now": what the kitchen inventory covers (assets/js/cooked.js)
      };
      var it = R.searchIntents(f.q, f, data.intents || []);
      Object.keys(it.f).forEach(function (k) { f[k] = it.f[k]; });
      f.q = it.q;
      lastSpans = it.spans;
      return f;
    }
    function params(f, extra) {
      var p = new URLSearchParams();
      KEYS.forEach(function (k) { var v = extra && k in extra ? extra[k] : f[k]; if (v) p.set(k, v); });
      return p;
    }
    function has(f) { return KEYS.some(function (k) { return f[k] !== ''; }); }
    function nFilters(f) { return KEYS.filter(function (k) { return k !== 'q' && f[k] !== ''; }).length; }
    // ---- v3.4 profile (assets/js/core.js Rasoi.Profile): diet and avoid words hide recipes (with a "Show all"
    // override for this visit), the home region and spice level nudge the Popular order.
    var prof = R.Profile ? R.Profile.get() : null, profOff = false;
    try { profOff = sessionStorage.getItem('rasoi.profile.off') === '1'; } catch (e) { /* private mode */ }
    function ingNames(r) { return String(r.sf && r.sf[4] || '').split('\n'); }
    function profileHides(r) {
      if (!prof || profOff) return false;
      if (!R.dietFits(r, ingNames(r), prof.diet)) return true;
      return prof.avoid.length > 0 && R.avoidHits(ingNames(r), prof.avoid).length > 0;
    }
    var profActive = !!prof && (prof.diet !== 'any' && prof.diet !== 'nonveg' || prof.avoid.length > 0);
    function popKey(r) {
      var k = r.pop || 0;
      if (prof && prof.region && r.region === prof.region) k += 15;
      if (prof && prof.spice !== null && r.spice > prof.spice) k -= 10;
      return k;
    }
    var sortSel = document.querySelector('[data-sort]'), SORTS = ['popular', 'az', 'quick', 'protein'];
    function sortMode() { var v = new URLSearchParams(location.search).get('sort'); return SORTS.indexOf(v) !== -1 ? v : 'popular'; }
    var nudged = !!prof && (!!prof.region || prof.spice !== null);
    function cmpBy(mode) {
      return function (ia, ib) {
        var a = byId[ia], b = byId[ib];
        if (!a || !b) return (order[ia] || 0) - (order[ib] || 0);
        if (mode === 'az') return String(a.sf[0]).localeCompare(String(b.sf[0]), 'en', { sensitivity: 'base' });
        if (mode === 'quick') return (a.time - b.time) || ((order[ia] || 0) - (order[ib] || 0));
        if (mode === 'protein') return ((b.p || 0) - (a.p || 0)) || ((order[ia] || 0) - (order[ib] || 0));
        if (mode === 'popular-plain') return (order[ia] || 0) - (order[ib] || 0);
        return (popKey(b) - popKey(a)) || ((order[ia] || 0) - (order[ib] || 0));
      };
    }
    function passes(r, f) {
      if (profileHides(r)) return false;
      if (f.region && r.region !== f.region) return false;
      if (f.diet && r.diet !== f.diet) return false;
      if (f.category && r.category !== f.category) return false;
      if (f.time && r.time > Number(f.time)) return false;
      if (f.tag && r.tags.indexOf(f.tag) < 0) return false;
      if (f.spice && r.spice > Number(f.spice)) return false;
      if (f.cuisine && r.cuisine !== f.cuisine) return false;
      if (f.goal && (r.goals || []).indexOf(f.goal) < 0) return false;
      if (f.cook && !(R.KitchenCan && R.KitchenCan[r.id])) return false;
      return true;
    }
    /** {id: score} for the recipes that pass f (score 1 when there is no query). */
    function scores(f) {
      var out = {};
      data.recipes.forEach(function (r) {
        if (!passes(r, f)) return;
        var s = f.q !== '' ? R.searchScore(f.q, r.sf, data.syn) : 1;
        if (s > 0) out[r.id] = s;
      });
      return out;
    }
    function href(f, extra) {
      var s = params(f, extra).toString();
      return location.pathname + (s ? '?' + s : '');
    }
    var vocab = null;
    function didYouMean(f) {
      if (f.q === '') return null;
      vocab = vocab || R.searchVocab(data.recipes.map(function (r) { return r.sf; }));
      var d = R.searchDidYouMean(f.q, vocab, data.syn);
      if (d === null) return null;
      var g = Object.assign({}, f, { q: d });
      return Object.keys(scores(g)).length ? g : null;
    }
    function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    function mark(el, q) {
      if (!el) return;
      if (!el.hasAttribute('data-orig')) el.setAttribute('data-orig', el.textContent);
      var t = el.getAttribute('data-orig'), rs = q ? R.searchHighlight(q, t, data.syn) : [];
      var key = q + '|' + rs.join();
      if (el.getAttribute('data-marked') === key) return;
      el.setAttribute('data-marked', key);
      if (!rs.length) { el.textContent = t; return; }
      var html = '', at = 0;
      rs.forEach(function (x) { html += esc(t.slice(at, x[0])) + '<mark>' + esc(t.slice(x[0], x[1])) + '</mark>'; at = x[1]; });
      el.innerHTML = html + esc(t.slice(at));
    }
    var sorted = false;
    var cur = read(new URLSearchParams(location.search));
    var activeRow = document.querySelector('[data-active-chips]'), qInput = form ? form.elements.q : null;
    function labelFor(k, v) {
      if (k === 'q') return '“' + esc(v) + '”';
      if (k === 'cook') { var qc = document.querySelector('.qchip[data-k="cook"]'); return qc ? qc.innerHTML : 'Can cook now'; }   // our own server-rendered label
      var inp = form && form.querySelector('input[type=radio][name="' + k + '"][value="' + (window.CSS && CSS.escape ? CSS.escape(v) : v) + '"]');
      return inp ? inp.nextElementSibling.innerHTML : esc(v);
    }
    function paintActive(f) {
      if (!activeRow) return;
      var on = KEYS.filter(function (k) { return k !== 'q' && f[k] !== ''; }), html = '<span class="visually-hidden">' + activeRow.querySelector('.visually-hidden').innerHTML + '</span>';
      var x = '<svg class="icon" aria-hidden="true"><use href="#i-close"></use></svg>';
      var closeIcon = activeRow.querySelector('.achip .icon') || document.querySelector('.sheet-x .icon');
      if (closeIcon) x = closeIcon.outerHTML;
      var clearEl = activeRow.querySelector('[data-static-clear]'), clearHtml = clearEl ? clearEl.innerHTML : '';
      on.forEach(function (k) {
        var e = {}; e[k] = '';
        html += '<a class="achip" data-k="' + k + '" href="' + esc(href(f, e)) + '" title="' + esc((R.i18n && R.i18n('filters.remove')) || 'Remove filter') + '"><span>' + labelFor(k, f[k]) + '</span>' + x + '</a>';
      });
      html += '<a class="achip-clear" data-static-clear href="' + esc(location.pathname) + '"' + (on.length + (f.q !== '' ? 1 : 0) > 1 ? '' : ' hidden') + '>' + clearHtml + '</a>';
      activeRow.innerHTML = html;
      activeRow.hidden = on.length === 0;
    }
    function apply(f) {
      cur = f;
      if (has(f)) hydrate();
      var sc = scores(f), shown = 0, saved = 0;
      cards.forEach(function (c) {
        var id = c.getAttribute('data-recipe-id'), r = byId[id];
        var isSaved = !savedOnly || R.Saved.has(id);
        if (savedOnly && isSaved) saved++;
        var on = !!r && sc[r.id] !== undefined && isSaved;
        c.hidden = !on;
        if (on) shown++;
        var title = c.querySelector('.rcard-title');
        if (title && (f.q !== '' || title.hasAttribute('data-marked'))) {
          var parts = title.querySelectorAll('[data-l]');
          if (parts.length) Array.prototype.forEach.call(parts, function (p) { mark(p, on ? f.q : ''); }); else mark(title, on ? f.q : '');
        }
      });
      // Best match first when there is a query (ties: the catalogue's Popular order); otherwise the chosen sort.
      var mode = sortMode(), custom = mode !== 'popular' || nudged;
      if (custom && f.q === '') hydrate();
      if (f.q !== '' || sorted || custom) {
        var cmp = cmpBy(f.q !== '' ? 'popular-plain' : mode);
        var list = cards.slice().sort(function (a, b) {
          var ia = a.getAttribute('data-recipe-id'), ib = b.getAttribute('data-recipe-id');
          var sa = f.q !== '' ? (sc[ia] || 0) : 0, sb = f.q !== '' ? (sc[ib] || 0) : 0;
          if (f.q !== '') return (sb - sa) || ((order[ia] || 0) - (order[ib] || 0));
          return cmp(ia, ib);
        });
        var same = list.every(function (c, i) { return grid.children[i] === c; });
        if (!same) list.forEach(function (c) { grid.appendChild(c); });
        sorted = f.q !== '' || custom;
      }
      paintProfileNote();
      var filtered = has(f);
      if (moreTpl && !filtered) shown = data.recipes.length;   // unfiltered, before "Show all": every recipe counts
      grid.hidden = shown === 0;
      var savedEmpty = document.querySelector('[data-saved-empty]');
      if (savedEmpty) savedEmpty.hidden = saved !== 0;
      var empty = document.querySelector('[data-static-empty]');
      var isEmpty = shown === 0 && !(savedOnly && saved === 0);
      if (empty) empty.hidden = !isEmpty;
      var dym = document.querySelector('[data-dym]');
      if (dym) {
        var g = isEmpty ? didYouMean(f) : null;
        dym.hidden = !g;
        if (g) { var a = dym.querySelector('[data-dym-link]'); a.textContent = g.q; a.href = href(g); }
      }
      var count = document.querySelector('[data-results-count]');
      if (count) {
        if (savedOnly) bi(count, shown + (shown === 1 ? ' saved recipe' : ' saved recipes') + (filtered ? ' match' : ''), shown + ' सहेजे व्यंजन' + (filtered ? ' मिले' : ''));
        else bi(count, shown + ' ' + (shown === 1 ? 'recipe' : 'recipes') + (filtered ? ' match' : ''), shown + ' व्यंजन' + (filtered ? ' मिले' : ''));
      }
      var show = document.querySelector('[data-filters-show]');
      if (show) bi(show, 'Show ' + shown + ' ' + (shown === 1 ? 'recipe' : 'recipes'), shown + ' व्यंजन दिखाएँ');
      var badge = document.querySelector('[data-filters-count]'), n = nFilters(f);
      if (badge) { badge.textContent = n ? String(n) : ''; badge.hidden = !n; }
      // Form, chips and "Clear" follow the current filters.
      if (form) {
        KEYS.forEach(function (k) {
          var el = form.elements[k];
          if (!el || el === document.activeElement || el.value === f[k]) return;
          if (el.tagName) el.value = f[k];
          else Array.prototype.forEach.call(el, function (r) { r.checked = r.value === f[k]; });   // radios (RadioNodeList won't select value "")
          if (k === 'q') lastSpans = {};
        });
      }
      paintActive(f);
      Array.prototype.forEach.call(document.querySelectorAll('.quick-chips .qchip[data-k]'), function (a) {
        var k = a.getAttribute('data-k'), v = a.getAttribute('data-v'), on = f[k] === v, e = {};
        e[k] = on ? '' : v;
        a.href = href(f, e);
        if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
      });
    }
    function go(f, replace) {
      var u = href(f);
      try { history[replace || u === location.pathname + location.search ? 'replaceState' : 'pushState'](null, '', u); } catch (e) { /* file:// or sandboxed */ }
      apply(f);
    }
    function fromForm() {
      var p = new URLSearchParams();
      KEYS.forEach(function (k) { var el = form.elements[k]; if (el && el.value) p.set(k, el.value); });
      return read(p);
    }

    if (form) {
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        closeSuggest();
        var f = fromForm();
        if (qInput) { qInput.value = f.q; lastSpans = {}; }
        go(f);
      });
      // Filter sheet: every change applies at once (the "Show N recipes" button just closes it).
      form.addEventListener('change', function (ev) {
        if (ev.target === qInput || (ev.target && ev.target.hasAttribute && ev.target.hasAttribute('data-cuisine-find'))) return;
        var typed = Object.assign({}, lastSpans), f = fromForm();
        lastSpans = typed;
        go(f, true);
      });
      var timer = null;
      // Search as you type (150 ms after the last key). Filter words count while typing but stay in the box until Enter.
      if (qInput) qInput.addEventListener('input', function () {
        clearTimeout(timer);
        suggest();
        timer = setTimeout(function () {
          var base = Object.assign({}, cur);
          Object.keys(lastSpans).forEach(function (k) { base[k] = ''; });
          var p = params(base, { q: qInput.value.trim().slice(0, 80) });
          go(read(p), true);
        }, 150);
      });
    }
    document.addEventListener('click', function (ev) {
      var a = ev.target.closest('.quick a, .active-row a, [data-dym-link]');
      if (!a || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button) return;
      ev.preventDefault();
      var k = a.getAttribute('data-k');
      if (k && a.classList.contains('achip') && qInput && lastSpans[k]) {   // a chip that came from typed words: take the words out of the box too
        var phrase = lastSpans[k];
        qInput.value = (' ' + R.searchFold(qInput.value) + ' ').replace(' ' + phrase + ' ', ' ').trim();
        delete lastSpans[k];
      }
      if (a.hasAttribute('data-static-clear') && qInput) { qInput.value = ''; lastSpans = {}; }
      var f = read(new URL(a.href, location.href).searchParams);
      go(f);
    });

    // ---- autocomplete: recipe titles, cuisines and ingredients (combobox + listbox, keyboard and touch)
    var list = document.getElementById('f-q-list'), entries = null, active = -1, items = [];
    if (qInput && list) {
      qInput.setAttribute('role', 'combobox');
      qInput.setAttribute('aria-autocomplete', 'list');
      qInput.setAttribute('aria-expanded', 'false');
      qInput.setAttribute('aria-controls', 'f-q-list');
      qInput.addEventListener('keydown', function (ev) {
        if (list.hidden || !items.length) return;
        if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
          ev.preventDefault();
          setActive(ev.key === 'ArrowDown' ? (active + 1) % items.length : (active <= 0 ? items.length - 1 : active - 1));
        } else if (ev.key === 'Enter' && active >= 0) {
          ev.preventDefault(); pick(items[active]);
        } else if (ev.key === 'Escape') {
          ev.preventDefault(); closeSuggest();
        }
      });
      qInput.addEventListener('blur', function () { setTimeout(closeSuggest, 120); });
      qInput.addEventListener('focus', function () { if (qInput.value.trim().length >= 2) suggest(); });
      list.addEventListener('pointerdown', function (ev) { ev.preventDefault(); });   // keep focus in the box while tapping
      list.addEventListener('click', function (ev) {
        var li = ev.target.closest('[role=option]');
        if (li) pick(items[Number(li.getAttribute('data-i'))]);
      });
    }
    function setActive(i) {
      active = i;
      Array.prototype.forEach.call(list.children, function (li, j) { li.setAttribute('aria-selected', j === i ? 'true' : 'false'); });
      if (i >= 0) { qInput.setAttribute('aria-activedescendant', 'f-q-opt-' + i); list.children[i].scrollIntoView({ block: 'nearest' }); } else qInput.removeAttribute('aria-activedescendant');
    }
    function closeSuggest() {
      if (!list) return;
      list.hidden = true; items = []; active = -1;
      qInput.setAttribute('aria-expanded', 'false'); qInput.removeAttribute('aria-activedescendant');
    }
    var KIND = { recipe: ['Recipe', 'व्यंजन'], cuisine: ['Cuisine', 'शैली'], ingredient: ['Ingredient', 'सामग्री'] };
    function suggest() {
      if (!list) return;
      var v = qInput.value;
      if (R.searchFold(v).length < 2) { closeSuggest(); return; }
      if (!entries) {
        entries = R.searchEntries(data.recipes.map(function (r) { return r.sf; }));
        var slugByTitle = {};
        data.recipes.forEach(function (r) { slugByTitle[r.sf[0]] = r.slug; });
        entries.forEach(function (e) { if (e[1] === 'recipe') e.slug = slugByTitle[e[0]]; });
      }
      items = R.searchSuggest(v, entries, 6, data.syn);
      if (!items.length) { closeSuggest(); return; }
      list.innerHTML = items.map(function (e, i) {
        var label = e[2] ? '<span data-l="en">' + esc(e[0]) + '</span><span data-l="hi" lang="hi">' + esc(e[2]) + '</span>' : esc(e[0]);
        var k = KIND[e[1]] || KIND.ingredient;
        return '<li role="option" id="f-q-opt-' + i + '" data-i="' + i + '" aria-selected="false" class="sug sug-' + e[1] + '"><span class="sug-label">' + label +
          '</span><span class="sug-kind"><span data-l="en">' + k[0] + '</span><span data-l="hi" lang="hi">' + k[1] + '</span></span></li>';
      }).join('');
      list.hidden = false; active = -1;
      qInput.setAttribute('aria-expanded', 'true');
    }
    function pick(e) {
      if (!e) return;
      closeSuggest();
      if (e[1] === 'recipe' && e.slug) { location.href = data.recipeUrl.replace('__slug__', encodeURIComponent(e.slug)); return; }
      clearTimeout(timer);
      lastSpans = {};
      if (e[1] === 'cuisine') { qInput.value = ''; go(Object.assign({}, cur, { q: '', cuisine: e[0] })); return; }
      qInput.value = e[0];
      var base = Object.assign({}, cur);
      go(read(params(base, { q: e[0] })));
    }

    // Sort control: keeps the filters, changes ?sort= (not a filter: it doesn't count on the Filters badge).
    if (sortSel) sortSel.addEventListener('change', function () {
      var u = new URL(location.href);
      if (sortSel.value === 'popular') u.searchParams.delete('sort'); else u.searchParams.set('sort', sortSel.value);
      try { history.replaceState(null, '', u.pathname + u.search); } catch (e) { /* sandboxed */ }
      apply(cur);
    });
    // "Showing recipes for your profile · Show all" (only when the profile hides something).
    var noteEl = null;
    function paintProfileNote() {
      if (!profActive || savedOnly) return;
      var bar = document.querySelector('.results-bar');
      if (!bar) return;
      if (!noteEl) {
        noteEl = document.createElement('p'); noteEl.className = 'prof-note'; noteEl.setAttribute('data-profile-note', '');
        bar.parentNode.insertBefore(noteEl, bar.nextSibling);
      }
      var hidden = data.recipes.filter(profileHides).length;
      noteEl.textContent = '';
      var span = document.createElement('span'), b = document.createElement('button');
      b.type = 'button'; b.className = 'linkish'; b.setAttribute('data-profile-toggle', '');
      if (profOff) { bi(span, 'Showing every recipe, profile filters off.', 'सभी व्यंजन, प्रोफ़ाइल फ़िल्टर बंद।'); bi(b, 'Use my profile', 'मेरी प्रोफ़ाइल लगाएँ'); }
      else { bi(span, hidden + ' hidden by your profile (diet, avoid list).', 'आपकी प्रोफ़ाइल से ' + hidden + ' छिपाए (खान-पान, परहेज़)।'); bi(b, 'Show all', 'सब दिखाएँ'); }
      b.onclick = function () { profOff = !profOff; try { sessionStorage.setItem('rasoi.profile.off', profOff ? '1' : '0'); } catch (e) {} if (profOff) hydrate(); apply(cur); };
      noteEl.appendChild(span); noteEl.appendChild(document.createTextNode(' ')); noteEl.appendChild(b);
    }
    // Profile health goals come first in the quick chips.
    if (prof && prof.goals.length) {
      var qrow = document.querySelector('.quick-chips');
      if (qrow) prof.goals.slice().reverse().forEach(function (g) { var c = qrow.querySelector('.qchip[data-k="goal"][data-v="' + g + '"]'); if (c) qrow.insertBefore(c.closest('li') || c, qrow.firstChild); });
    }
    if (profActive) hydrate();

    var reapply = function () { setTimeout(function () { apply(cur); }, 0); };   // after catalogue.js's own pass
    document.addEventListener('rasoi:kitchen', function () { if (cur && cur.cook) apply(cur); });
    window.addEventListener('popstate', function () { var f = read(new URLSearchParams(location.search)); if (qInput && document.activeElement !== qInput) { qInput.value = f.q; } apply(f); });
    document.addEventListener('rasoi:saved', reapply);
    window.addEventListener('storage', reapply);
    // A shared link with filter words in ?q= (?q=quick+breakfast) shows them as filters in the address bar too.
    if (new URLSearchParams(location.search).get('q') !== null && href(cur) !== location.pathname + location.search && Object.keys(lastSpans).length) {
      try { history.replaceState(null, '', href(cur)); } catch (e) { /* sandboxed */ }
    }
    if (qInput) qInput.value = cur.q;
    lastSpans = {};
    apply(cur);
  });

})();
