/* Rasoi produce catalogue + the manual vegetable picker (QA E2: "it lacks in selecting and opting vegetable").
   - Rasoi.Produce.load()             -> Promise of assets/data/produce.json (86 items in 6 groups, Hindi names, icons,
                                         default amount + unit, where it is kept, shelf life, low-stock mark)
   - Rasoi.Produce.find(q)            -> items matching English, Hindi or a Hinglish synonym ("pyaz", "bhindi", "dhaniya")
   - Rasoi.Produce.defaults(key, now) -> {qty, unit, loc, expires, low} for a new kitchen line
   - Rasoi.Produce.picker(opts)       -> opens ONE bottom sheet (a modal <dialog>) with search, group chips and a tile
                                         grid; multi-select with an amount stepper per tile (or single-select for
                                         "Not this? Change"). opts: {multi, selected: {key: {qty, unit}}, title, done(rows)}
   Used by the Scan review (assets/js/scan.js), Kitchen "Add from list" (inventory.js) and "What can I cook?" (pantry.js).
   All text goes in with textContent; nothing from the user is parsed as HTML. */
(function () {
  'use strict';
  var R = window.Rasoi;
  if (!R) return;
  var data = null, loading = null, byKey = {};
  var t = function (k) { return R.t ? R.t(k) : k; }, fmt = R.fmt || function (s) { return s; };

  function load() {
    if (data) return Promise.resolve(data);
    if (loading) return loading;
    var url = document.body.getAttribute('data-produce') || ((R.base || '') + '/assets/data/produce.json');
    loading = fetch(url, { headers: { Accept: 'application/json' } }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (j) {
      data = j; byKey = {};
      j.items.forEach(function (it) { byKey[it.key] = it; it._fold = R.searchFold([it.key, it.en, it.hi].concat(it.syn || []).join(' ')); });
      return j;
    });
    loading.catch(function () { loading = null; });
    return loading;
  }
  function fold(s) { return R.searchFold(String(s || '')); }
  function find(q) {
    if (!data) return [];
    var f = fold(q);
    if (!f) return data.items.slice();
    var words = f.split(' ');
    return data.items.filter(function (it) { return words.every(function (w) { return (' ' + it._fold).indexOf(' ' + w) !== -1; }); });
  }
  function item(key) { return byKey[key] || null; }
  function addDays(now, days) { var d = new Date(now || Date.now()); d.setDate(d.getDate() + days); return d.toISOString().slice(0, 10); }
  /** Defaults for a new kitchen line of this key (null fields when the item isn't in the catalogue). */
  function defaults(key, now, loc) {
    var it = byKey[key];
    if (!it) return { qty: null, unit: 'pcs', loc: '', expires: '', low: null };
    var where = loc && it.shelf[loc] ? loc : it.loc, days = it.shelf[where] || it.shelf[it.loc];
    return { qty: it.qty, unit: it.unit, loc: where, expires: days ? addDays(now, days) : '', low: it.low || null };
  }
  function name(it, lang) { return (lang || (R.lang && R.lang())) === 'hi' ? it.hi : it.en; }
  function step(unit, qty) {
    if (unit === 'g' || unit === 'ml') return qty >= 1000 ? 250 : (qty >= 200 ? 50 : 25);
    if (unit === 'kg' || unit === 'l') return 0.5;
    return 1;
  }
  function amountText(q, u) { return (Math.round(q * 100) / 100) + ' ' + (t('k.u.' + u) === 'k.u.' + u ? u : t('k.u.' + u)); }

  // ------------------------------------------------------------------ the picker sheet
  var sheet = null, state = null;
  function h(tag, cls, text) { return R.el(tag, cls, text); }
  function build() {
    sheet = document.createElement('dialog');
    sheet.className = 'sheet pk-sheet'; sheet.setAttribute('aria-labelledby', 'pk-title'); sheet.setAttribute('data-picker', '');
    var head = h('div', 'sheet-head');
    var grip = h('span', 'sheet-grip'); grip.setAttribute('aria-hidden', 'true'); head.appendChild(grip);
    var h2 = h('h2', '', ''); h2.id = 'pk-title'; head.appendChild(h2);
    var x = h('button', 'icon-btn sheet-x'); x.type = 'button'; x.setAttribute('data-picker-close', '');
    x.innerHTML = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/></svg>';
    head.appendChild(x);
    var tools = h('div', 'pk-tools');
    var lab = h('label', 'visually-hidden', ''); lab.htmlFor = 'pk-q';
    var q = h('input', 'form-control pk-q'); q.type = 'search'; q.id = 'pk-q'; q.maxLength = 40; q.autocomplete = 'off'; q.setAttribute('data-picker-q', '');
    q.setAttribute('enterkeyhint', 'search');
    var groups = h('div', 'pk-groups'); groups.setAttribute('role', 'group'); groups.setAttribute('data-picker-groups', '');
    tools.appendChild(lab); tools.appendChild(q); tools.appendChild(groups);
    var body = h('div', 'sheet-body pk-body');
    var grid = h('ul', 'pk-grid'); grid.setAttribute('data-picker-grid', '');
    var none = h('p', 'hint pk-none'); none.hidden = true; none.setAttribute('data-picker-none', '');
    body.appendChild(grid); body.appendChild(none);
    var foot = h('div', 'sheet-foot');
    var count = h('p', 'pk-count'); count.setAttribute('aria-live', 'polite'); count.setAttribute('data-picker-count', '');
    var ok = h('button', 'btn btn-chilli'); ok.type = 'button'; ok.setAttribute('data-picker-done', '');
    foot.appendChild(count); foot.appendChild(ok);
    sheet.appendChild(head); sheet.appendChild(tools); sheet.appendChild(body); sheet.appendChild(foot);
    document.body.appendChild(sheet);
    x.addEventListener('click', function () { sheet.close(); });
    sheet.addEventListener('click', function (ev) { if (ev.target === sheet) sheet.close(); });
    q.addEventListener('input', paintGrid);
    q.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); q.blur(); } });
    ok.addEventListener('click', function () {
      if (!state) return;
      var rows = Object.keys(state.sel).map(function (k) { return { key: k, qty: state.sel[k].qty, unit: state.sel[k].unit }; });
      var done = state.done;
      sheet.close();
      if (done) done(rows);
    });
    sheet.addEventListener('close', function () { if (state && state.opener && state.opener.focus) { try { state.opener.focus({ preventScroll: true }); } catch (e) {} } state = null; });
  }
  function paintHead() {
    var h2 = sheet.querySelector('#pk-title'); h2.textContent = state.title || t(state.multi ? 'pk.title' : 'pk.change'); hi(h2);
    var q = sheet.querySelector('[data-picker-q]'); q.placeholder = t('pk.search'); q.setAttribute('aria-label', t('pk.search'));
    sheet.querySelector('label[for="pk-q"]').textContent = t('pk.search');
    var g = sheet.querySelector('[data-picker-groups]'); g.textContent = ''; g.setAttribute('aria-label', t('pk.groups'));
    [{ id: '', en: t('pk.all'), hi: t('pk.all') }].concat(data.groups).forEach(function (gr) {
      var b = h('button', 'ochip pk-group', gr.id ? (R.lang() === 'hi' ? gr.hi : gr.en) : t('pk.all')); b.type = 'button';
      b.setAttribute('data-picker-group', gr.id); b.setAttribute('aria-pressed', state.group === gr.id ? 'true' : 'false');
      b.addEventListener('click', function () { state.group = gr.id; paintHead(); paintGrid(); });
      g.appendChild(b);
    });
  }
  function hi(el) { if (R.lang() === 'hi') el.lang = 'hi'; else el.removeAttribute('lang'); return el; }
  function paintGrid() {
    var grid = sheet.querySelector('[data-picker-grid]'), q = sheet.querySelector('[data-picker-q]').value;
    var items = find(q).filter(function (it) { return !state.group || it.group === state.group || fold(q); });
    grid.textContent = '';
    items.forEach(function (it) { grid.appendChild(tile(it)); });
    var none = sheet.querySelector('[data-picker-none]');
    none.hidden = items.length > 0;
    if (!items.length) none.textContent = fmt(t('pk.none'), q.trim());
    paintCount();
  }
  function tile(it) {
    var li = h('li', 'pk-tile'), on = !!state.sel[it.key];
    li.setAttribute('data-picker-item', it.key);
    if (on) li.classList.add('is-on');
    var b = h('button', 'pk-pick'); b.type = 'button'; b.setAttribute('aria-pressed', on ? 'true' : 'false');
    var ic = h('span', 'pk-icon', it.icon); ic.setAttribute('aria-hidden', 'true');
    var en = h('span', 'pk-en', it.en); en.lang = 'en';
    var hn = h('span', 'pk-hi', it.hi); hn.lang = 'hi';
    b.appendChild(ic); b.appendChild(en); b.appendChild(hn);
    b.setAttribute('aria-label', it.en + ' (' + it.hi + ')');
    b.addEventListener('click', function () {
      if (!state.multi) { state.sel = {}; state.sel[it.key] = { qty: it.qty, unit: it.unit }; var rows = [{ key: it.key, qty: it.qty, unit: it.unit }], d = state.done; sheet.close(); if (d) d(rows); return; }
      if (state.sel[it.key]) delete state.sel[it.key]; else state.sel[it.key] = { qty: it.qty, unit: it.unit };
      var nt = tile(it); li.replaceWith(nt);
      var nb = nt.querySelector('.pk-pick'); if (nb) nb.focus({ preventScroll: true });
      paintCount();
    });
    li.appendChild(b);
    if (on && state.multi) {
      var s = state.sel[it.key], row = h('div', 'pk-qty');
      var minus = h('button', 'pk-step', '−'), plus = h('button', 'pk-step', '+'), out = h('output', 'pk-amt', amountText(s.qty, s.unit));
      minus.type = plus.type = 'button';
      minus.setAttribute('aria-label', fmt(t('k.less'), it.en)); plus.setAttribute('aria-label', fmt(t('k.more'), it.en));
      minus.addEventListener('click', function () { var st = step(s.unit, s.qty); s.qty = Math.max(st, Math.round((s.qty - st) * 100) / 100); out.textContent = amountText(s.qty, s.unit); });
      plus.addEventListener('click', function () { s.qty = Math.round((s.qty + step(s.unit, s.qty)) * 100) / 100; out.textContent = amountText(s.qty, s.unit); });
      row.appendChild(minus); row.appendChild(out); row.appendChild(plus);
      li.appendChild(row);
    }
    return li;
  }
  function paintCount() {
    var n = Object.keys(state.sel).length, ok = sheet.querySelector('[data-picker-done]'), c = sheet.querySelector('[data-picker-count]');
    var foot = ok.parentNode; foot.hidden = !state.multi;
    c.textContent = fmt(t('pk.selected'), n); hi(c);
    ok.textContent = state.doneLabel ? fmt(state.doneLabel, n) : fmt(t('pk.add'), n); hi(ok);
    ok.disabled = n === 0 && !state.allowEmpty;
  }
  function picker(opts) {
    opts = opts || {};
    return load().then(function () {
      if (!sheet) build();
      var sel = {};
      Object.keys(opts.selected || {}).forEach(function (k) { var v = opts.selected[k], it = byKey[k]; if (it) sel[k] = { qty: v && v.qty || it.qty, unit: v && v.unit || it.unit }; });
      state = { multi: opts.multi !== false, sel: sel, title: opts.title || '', done: opts.done, group: opts.group || '', doneLabel: opts.doneLabel || '', allowEmpty: !!opts.allowEmpty, opener: document.activeElement };
      sheet.querySelector('[data-picker-q]').value = opts.query || '';
      paintHead(); paintGrid();
      if (!sheet.open) sheet.showModal();
      var head = sheet.querySelector('#pk-title'); head.tabIndex = -1; head.focus({ preventScroll: true });
      return sheet;
    });
  }
  document.addEventListener('rasoi:lang', function () { if (sheet && sheet.open && state) { paintHead(); paintGrid(); } });

  R.Produce = { load: load, find: find, item: item, defaults: defaults, name: name, picker: picker, data: function () { return data; }, step: step };
})();
