/* Kitchen page (inventory.php): quick add by typing or voice with a checked preview, the stock list (search, sort,
   +/- steppers, edit, delete, low stock -> shopping list), cooking history with undo, backup / import / clear.
   Logic lives in assets/js/kitchen.js. All user text goes in with textContent / value; innerHTML is never used. */
(function () {
  'use strict';
  var R = window.Rasoi, K = R && R.Kitchen, root = document.querySelector('[data-kitchen]');
  if (!R || !K || !root) return;
  var t = R.t, fmt = R.fmt, store = K.createStore(), data = null, rows = [];
  var $ = function (s) { return root.querySelector(s); };
  var input = $('[data-kq-input]'), form = $('[data-kq-form]'), status = $('[data-kq-status]'), preview = $('[data-kq-preview]'),
      rowsEl = $('[data-kq-rows]'), addBtn = $('[data-kq-add]'), errEl = $('[data-kq-error]'), list = $('[data-ks-list]'),
      lowSec = $('[data-ks-low]'), lowList = $('[data-ks-lowlist]'), emptyEl = $('[data-ks-empty]'), search = $('[data-ks-search]'),
      sortSel = $('[data-ks-sort]'), countEl = $('[data-ks-count]'), histEl = $('[data-kh-list]'), histEmpty = $('[data-kh-empty]');

  function hiLang(el) { if (R.lang() === 'hi') el.lang = 'hi'; else el.removeAttribute('lang'); return el; }
  function el(tag, cls, text) { return R.el(tag, cls, text); }
  function setText(e, s) { e.textContent = s; hiLang(e); }
  var tpl = document.querySelector('template[data-kicons]');
  function icon(name) {
    var u = tpl && tpl.content.querySelector('use[href="#i-' + name + '"]');
    return u ? u.parentNode.cloneNode(true) : document.createTextNode('');
  }
  function iconBtn(name, label, cls) {
    var b = el('button', 'icon-btn icon-btn-sm' + (cls ? ' ' + cls : '')); b.type = 'button';
    b.appendChild(icon(name)); b.setAttribute('aria-label', label); b.title = label;
    return b;
  }
  function unitLabel(u) { var k = 'k.u.' + (u || 'pcs'), v = t(k); return v === k ? u : v; }
  var prof = R.Profile ? R.Profile.get() : { units: 'auto' };
  /** One way to write amounts everywhere on the page (QA: "units display consistent"): 1.5 kg / 750 g, or always
      g / ml when the profile says so. */
  function amount(q, u) {
    if (q === null || q === undefined) return t('k.some');
    if (prof.units === 'small' && (u === 'kg' || u === 'l')) { q = q * 1000; u = u === 'kg' ? 'g' : 'ml'; }
    var s = K.amountText(q, u);
    return s.slice(0, s.length - u.length) + unitLabel(u);
  }
  function nameOf(key, fallback) {
    if (!key || key.indexOf('custom:') === 0) return fallback || (key ? key.slice(7) : '');
    return R.lang() === 'hi' && data && data.hi[key] ? data.hi[key] : key;
  }
  function unitSelect(value, id, labelKey) {
    var s = el('select', 'form-select form-select-sm'); if (id) s.id = id;
    K.STORE_UNITS.forEach(function (u) { var o = el('option', '', unitLabel(u)); o.value = u; if (u === value) o.selected = true; s.appendChild(o); });
    if (labelKey) s.setAttribute('aria-label', t(labelKey));
    return s;
  }
  function qtyInput(value, label) {
    var i = el('input', 'form-control form-control-sm kq-qty'); i.type = 'number'; i.min = '0'; i.step = 'any'; i.inputMode = 'decimal';
    i.value = value === null || value === undefined ? '' : String(value); i.setAttribute('aria-label', label);
    return i;
  }

  // ------------------------------------------------------------------ quick add + preview
  function readList() {
    if (!data) return;
    rows = K.parse(input.value, data).slice(0, 60);
    renderPreview();
  }
  function renderPreview() {
    rowsEl.textContent = '';
    errEl.hidden = true;
    if (!rows.length) {
      preview.hidden = !input.value.trim();
      if (!preview.hidden) { errEl.hidden = false; setText(errEl, t('k.nothing')); }
      setText(addBtn, fmt(t('k.addn'), 0)); addBtn.disabled = true;
      return;
    }
    preview.hidden = false;
    rows.forEach(function (r, i) {
      var li = el('li', 'kq-row'), state = r.error ? 'error' : (r.choices && !r.key ? 'ask' : (r.choices ? 'check' : (r.key ? 'ok' : 'custom')));
      li.setAttribute('data-state', state);
      var head = el('p', 'kq-head'), raw = el('span', 'kq-raw', '“' + r.raw + '”'); raw.lang = /[\u0900-\u097f]/.test(r.raw) ? 'hi' : 'en';
      head.appendChild(raw); li.appendChild(head);
      var line = el('div', 'kq-line');
      var nameBox = el('div', 'kq-name');
      if (r.choices) {
        var sel = el('select', 'form-select form-select-sm'); sel.setAttribute('aria-label', fmt(t('k.which'), '') + ' ' + r.name);
        if (!r.key) { var o0 = el('option', '', t('k.pick')); o0.value = ''; sel.appendChild(o0); }
        r.choices.forEach(function (k) { var o = el('option', '', nameOf(k)); o.value = k; if (k === r.key) o.selected = true; sel.appendChild(o); });
        sel.addEventListener('change', function () { r.key = sel.value || null; li.setAttribute('data-state', r.key ? 'check' : 'ask'); });
        var q = el('span', 'kq-ask', t('k.which')); nameBox.appendChild(q); nameBox.appendChild(sel);
      } else if (r.key) {
        var ar = el('span', 'kq-arrow', '→'); ar.setAttribute('aria-hidden', 'true');
        head.appendChild(ar); head.appendChild(el('strong', 'kq-key', nameOf(r.key)));
        nameBox = null;
      } else {
        var ni = el('input', 'form-control form-control-sm'); ni.type = 'text'; ni.maxLength = 40; ni.value = r.name;
        ni.setAttribute('aria-label', t('k.name'));
        ni.addEventListener('input', function () { r.name = ni.value.trim(); if (r.name) { r.error = null; li.setAttribute('data-state', 'custom'); } });
        nameBox.appendChild(ni);
        nameBox.appendChild(el('span', 'kq-hint', r.error ? fmt(t('k.noname'), r.raw) : t('k.custom')));
      }
      if (nameBox) line.appendChild(nameBox);
      var amt = el('div', 'kq-amt');
      var qi = qtyInput(r.qty, t('k.qty') + ' ' + (r.name || r.raw));
      qi.addEventListener('input', function () { var v = parseFloat(qi.value); r.qty = isFinite(v) && v >= 0 ? v : null; });
      var us = unitSelect(r.unit, null, 'k.unit');
      us.addEventListener('change', function () { r.unit = us.value; });
      amt.appendChild(qi); amt.appendChild(us);
      var x = iconBtn('close', fmt(t('k.removerow'), r.name || r.raw));
      x.addEventListener('click', function () { rows.splice(rows.indexOf(r), 1); renderPreview(); });
      amt.appendChild(x);
      line.appendChild(amt);
      li.appendChild(line);
      rowsEl.appendChild(li);
      li.setAttribute('data-i', i);
    });
    setText(addBtn, fmt(t('k.addn'), rows.length)); addBtn.disabled = false;
  }
  form.addEventListener('submit', function (ev) { ev.preventDefault(); readList(); });
  input.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); readList(); } });
  $('[data-kq-discard]').addEventListener('click', function () { rows = []; preview.hidden = true; input.focus(); });
  preview.addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (rows.some(function (r) { return r.choices && !r.key; })) { errEl.hidden = false; setText(errEl, t('k.mustpick')); return; }
    if (rows.some(function (r) { return !r.key && !r.name; })) { errEl.hidden = false; setText(errEl, fmt(t('k.noname'), (rows.filter(function (r) { return !r.key && !r.name; })[0] || {}).raw || '')); return; }
    var now = Date.now();
    var withDefaults = rows.map(function (r) {   // where it is kept, use-by and low mark from the produce catalogue
      if (!r.key || !R.Produce || !R.Produce.item(r.key)) return r;
      var d = R.Produce.defaults(r.key, now);
      return Object.assign({}, r, { loc: d.loc, expires: d.expires, low: d.low });
    });
    var n = store.add(withDefaults, data, now).length;
    rows = []; input.value = ''; preview.hidden = true;
    R.toast(fmt(t('k.added'), n));
    render();
  });

  // ------------------------------------------------------------------ voice: Web Speech (en-IN / hi-IN), else on-device Whistle
  function appendText(text) {
    text = String(text || '').trim();
    if (!text) return;
    var cur = input.value.trim().replace(/[,\s]+$/, '');
    input.value = (cur ? cur + ', ' : '') + text;
    readList();
  }
  root.addEventListener('rasoi:transcript', function (ev) { appendText(ev.detail); });
  document.addEventListener('rasoi:dictation', function (ev) { appendText(ev.detail); });
  document.addEventListener('rasoi:dictate-ready', function () { $('[data-kq-nomic]').hidden = true; });

  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var micBtn = $('[data-kq-mic]'), micLabel = $('[data-kq-mic-label]'), langSel = $('[data-kq-lang]'), rec = null;
  if (typeof SR === 'function') {
    $('[data-kq-voice]').hidden = false;
    $('[data-kq-note]').hidden = false;
    var pref = null; try { pref = localStorage.getItem('rasoi.kitchen.speech'); } catch (e) { /* private mode */ }
    langSel.value = pref === 'hi-IN' || pref === 'en-IN' ? pref : (R.lang() === 'hi' ? 'hi-IN' : 'en-IN');
    langSel.addEventListener('change', function () { try { localStorage.setItem('rasoi.kitchen.speech', langSel.value); } catch (e) { /* ignore */ } });
    var stopUi = function () { rec = null; micBtn.setAttribute('aria-pressed', 'false'); setText(micLabel, t('k.mic')); micBtn.classList.remove('is-live'); };
    micBtn.addEventListener('click', function () {
      if (rec) { try { rec.stop(); } catch (e) { stopUi(); } return; }
      var finals = [], r;
      try { r = new SR(); } catch (e) { setText(status, fmt(t('k.micerr'), e.message)); return; }
      rec = r;
      r.lang = langSel.value; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
      r.onresult = function (ev) {
        var interim = '';
        for (var i = ev.resultIndex; i < ev.results.length; i++) {
          var tr = ev.results[i][0] ? ev.results[i][0].transcript : '';
          if (ev.results[i].isFinal) finals.push(tr); else interim += tr;
        }
        setText(status, fmt(t('k.heard'), (finals.join(' ') + ' ' + interim).trim()));
      };
      r.onerror = function (ev) {
        var e = ev && ev.error;
        var msg = e === 'not-allowed' || e === 'service-not-allowed' ? t('k.micdenied') : e === 'no-speech' ? t('k.nospeech') : e === 'network' ? t('k.micnet') : e === 'aborted' ? '' : fmt(t('k.micerr'), e || '?');
        setText(status, msg);
        finals = [];
      };
      r.onend = function () { stopUi(); if (finals.length) appendText(finals.join(', ')); };
      micBtn.setAttribute('aria-pressed', 'true'); micBtn.classList.add('is-live'); setText(micLabel, t('k.micstop'));
      setText(status, t('k.listening'));
      try { r.start(); } catch (e) { stopUi(); setText(status, fmt(t('k.micerr'), e.message)); }
    });
  } else {
    $('[data-kq-nomic]').hidden = false;   // ai.js shows the on-device panel instead when Whistle is downloaded
  }

  // ------------------------------------------------------------------ stock list
  var editing = null, locFilter = '', selecting = false, picked = {};
  function sorted(items) {
    var by = sortSel.value, q = R.searchFold(search.value);
    var out = items.filter(function (it) {
      if (locFilter && (it.loc || '') !== locFilter) return false;
      if (!q) return true;
      return R.searchFold(it.name + ' ' + it.key + ' ' + (data && data.hi[it.key] || '')).indexOf(q) !== -1;
    });
    out.sort(function (a, b) {
      if (by === 'recent') return String(b.updated).localeCompare(String(a.updated));
      if (by === 'expiry') { var da = K.daysLeft(a), db = K.daysLeft(b); if (da !== db) return (da === null ? 1e6 : da) - (db === null ? 1e6 : db); }
      if (by === 'low') { var la = K.isLow(a, data) ? 0 : 1, lb = K.isLow(b, data) ? 0 : 1; if (la !== lb) return la - lb; }
      return nameOf(a.key, a.name).localeCompare(nameOf(b.key, b.name), R.lang() === 'hi' ? 'hi' : 'en');
    });
    return out;
  }
  function dateText(iso) {
    try { return new Date(iso).toLocaleDateString(R.lang() === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short' }); } catch (e) { return ''; }
  }
  function itemRow(it) {
    var li = el('li', 'ks-item' + (K.isLow(it, data) ? ' is-low' : '')); li.setAttribute('data-item', it.id); li.setAttribute('data-key', it.key);
    if (selecting) {
      var cb = el('input', 'form-check-input ks-check'); cb.type = 'checkbox'; cb.checked = !!picked[it.id]; cb.setAttribute('data-ks-pickitem', it.id);
      cb.setAttribute('aria-label', fmt(t('kv.selectone'), nameOf(it.key, it.name)));
      cb.addEventListener('change', function () { if (cb.checked) picked[it.id] = 1; else delete picked[it.id]; paintBulk(); });
      li.appendChild(cb);
    }
    var main = el('div', 'ks-main');
    var nm = el('strong', 'ks-name', nameOf(it.key, it.name)); main.appendChild(nm);
    var meta = el('span', 'ks-meta');
    if (it.loc) { var lc = el('span', 'ks-loc ks-loc-' + it.loc, t('loc.' + it.loc)); meta.appendChild(lc); }
    var dl = K.daysLeft(it);
    if (dl !== null) {
      var ex = el('span', 'ks-exp' + (dl < 0 ? ' is-expired' : (dl <= 2 ? ' is-soon' : '')), dl < 0 ? fmt(t('kv.expired'), -dl) : (dl === 0 ? t('kv.today') : fmt(t(dl === 1 ? 'kv.left1' : 'kv.leftn'), dl)));
      ex.setAttribute('data-ks-exp', String(dl)); meta.appendChild(ex);
    }
    if (!meta.childNodes.length) meta.appendChild(el('span', 'ks-date', fmt(t('k.updated'), dateText(it.updated))));
    main.appendChild(meta);
    li.appendChild(main);
    var qty = el('div', 'ks-qty');
    var label = nameOf(it.key, it.name), stepN = K.step(it.unit, it.qty || 0);
    var minus = iconBtn('minus', fmt(t('k.less'), label)), plus = iconBtn('plus', fmt(t('k.more'), label));
    var out = el('output', 'ks-amt', amount(it.qty, it.unit)); out.setAttribute('data-amt', '');
    minus.disabled = !(it.qty > 0);
    minus.addEventListener('click', function () { store.update(it.id, { qty: Math.max(0, (it.qty || 0) - stepN) }); render(); });
    plus.addEventListener('click', function () { store.update(it.id, { qty: (it.qty || 0) + stepN }); render(); });
    qty.appendChild(minus); qty.appendChild(out); qty.appendChild(plus);
    li.appendChild(qty);
    var act = el('div', 'ks-act');
    var ed = iconBtn('edit', fmt(t('k.edit'), label)), del = iconBtn('trash', fmt(t('k.delete'), label), 'icon-btn-danger');
    ed.addEventListener('click', function () { editing = editing === it.id ? null : it.id; render(); });
    del.addEventListener('click', function () { removeWithUndo([it.id], label); });
    act.appendChild(ed); act.appendChild(del);
    li.appendChild(act);
    if (editing === it.id) li.appendChild(editForm(it));
    return li;
  }
  function editForm(it) {
    var f = el('form', 'ks-edit'); f.noValidate = true;
    var g1 = el('div', 'ks-edit-row'), g2 = el('div', 'ks-edit-row');
    var l1 = el('span', 'ks-edit-label', t('k.qty')), q = qtyInput(it.qty, t('k.qty')), u = unitSelect(it.unit, null, 'k.unit');
    g1.appendChild(l1); g1.appendChild(q); g1.appendChild(u);
    var l2 = el('span', 'ks-edit-label', t('k.lowat')), lq = qtyInput(it.low ? it.low.qty : null, t('k.lowat')), lu = unitSelect(it.low ? it.low.unit : it.unit, null, 'k.unit');
    lq.placeholder = t('k.nolowat');
    g2.appendChild(l2); g2.appendChild(lq); g2.appendChild(lu);
    var g3 = el('div', 'ks-edit-row');
    var l3 = el('span', 'ks-edit-label', t('kv.where')), ls = el('select', 'form-select form-select-sm'); ls.setAttribute('aria-label', t('kv.where'));
    [''].concat(K.LOCS).forEach(function (v) { var o = el('option', '', v ? t('loc.' + v) : t('kv.noloc')); o.value = v; if ((it.loc || '') === v) o.selected = true; ls.appendChild(o); });
    var ed = el('input', 'form-control form-control-sm'); ed.type = 'date'; ed.value = it.expires || ''; ed.setAttribute('aria-label', t('kv.useby'));
    var l4 = el('span', 'ks-edit-label', t('kv.useby'));
    g3.appendChild(l3); g3.appendChild(ls); g3.appendChild(l4); g3.appendChild(ed);
    var bar = el('div', 'kq-actions');
    var sv = el('button', 'btn btn-sm btn-ink', t('k.save')); sv.type = 'submit';
    var cn = el('button', 'btn btn-sm btn-quiet', t('k.cancel')); cn.type = 'button';
    cn.addEventListener('click', function () { editing = null; render(); });
    bar.appendChild(sv); bar.appendChild(cn);
    f.appendChild(g1); f.appendChild(g2); f.appendChild(g3); f.appendChild(bar);
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var v = parseFloat(q.value), lv = parseFloat(lq.value);
      store.update(it.id, { qty: isFinite(v) ? Math.max(0, v) : null, unit: u.value, low: isFinite(lv) && lv > 0 ? { qty: lv, unit: lu.value } : null,
                            loc: ls.value, expires: /^\d{4}-\d\d-\d\d$/.test(ed.value) ? ed.value : '' });
      editing = null; render();
    });
    setTimeout(function () { q.focus(); }, 0);
    return f;
  }
  function renderStock() {
    var items = store.items(), shown = sorted(items);
    list.textContent = '';
    shown.forEach(function (it) { list.appendChild(itemRow(it)); });
    setText(countEl, items.length ? '(' + items.length + ')' : '');
    emptyEl.hidden = shown.length > 0;
    if (!shown.length) setText(emptyEl, !items.length ? t('k.empty') : (search.value.trim() ? fmt(t('k.nomatch'), search.value.trim()) : fmt(t('kv.emptyloc'), t('loc.' + (locFilter || 'pantry')))));
    // location chips with counts
    root.querySelectorAll('[data-ks-loc]').forEach(function (b) {
      var v = b.getAttribute('data-ks-loc'), n = v ? items.filter(function (it) { return it.loc === v; }).length : items.length;
      b.setAttribute('aria-pressed', v === locFilter ? 'true' : 'false');
      b.querySelector('[data-ks-loccount]').textContent = n ? '(' + n + ')' : '';
    });
    $('[data-ks-locs]').hidden = !items.length;
    // v3.8: an empty kitchen shows three small steps instead of empty tools
    var steps = $('[data-ks-steps]'), tools = $('[data-ks-tools]');
    if (steps) steps.hidden = items.length > 0;
    if (tools) tools.hidden = !items.length;
    $('.ks-selectbar').hidden = !items.length;
    // Restock: low or empty items, one tap puts the usual amount back
    var low = items.filter(function (it) { return K.isLow(it, data); });
    lowSec.hidden = !low.length;
    lowList.textContent = '';
    low.forEach(function (it) {
      var li = el('li', 'ks-lowline'); li.appendChild(el('span', 'ks-lowname', nameOf(it.key, it.name))); li.appendChild(el('span', 'ks-amt', amount(it.qty, it.unit)));
      var d = R.Produce && R.Produce.item(it.key), add = d && K.convert(d.qty, d.unit, it.unit, it.key, data);
      if (add) {
        var b = el('button', 'btn btn-sm btn-outline-ink ks-restock', fmt(t('kv.restockbtn'), (function () { var td = K.tidy(add, it.unit); return amount(td.qty, td.unit); })())); b.type = 'button'; b.setAttribute('data-ks-restock', it.id);
        b.addEventListener('click', function () {
          if (R.tooSoon(b)) return;
          var pd = R.Produce.defaults(it.key);
          store.update(it.id, { qty: (it.qty || 0) + add, expires: pd.loc === (it.loc || pd.loc) ? pd.expires : it.expires || '' });
          R.toast(fmt(t('kv.restocked'), nameOf(it.key, it.name))); render();
        });
        li.appendChild(b);
      }
      lowList.appendChild(li);
    });
    renderSoon(items);
    paintBulk();
  }
  // Use soon: what expires in the next 2 days (or has), and the recipes that use the most of it, popular first.
  function renderSoon(items) {
    var sec = $('[data-ks-soon]'), ul = $('[data-ks-soonlist]'), rec = $('[data-ks-soonrec]'), rt = $('[data-ks-soonrec-title]');
    var soon = K.useSoon(items);
    sec.hidden = !soon.length;
    ul.textContent = ''; rec.textContent = '';
    soon.forEach(function (it) {
      var dl = K.daysLeft(it), li = el('li', 'ks-soonchip' + (dl < 0 ? ' is-expired' : ''));
      li.appendChild(el('span', '', nameOf(it.key, it.name)));
      li.appendChild(el('span', 'ks-exp', dl < 0 ? fmt(t('kv.expired'), -dl) : (dl === 0 ? t('kv.today') : fmt(t(dl === 1 ? 'kv.left1' : 'kv.leftn'), dl))));
      ul.appendChild(li);
    });
    var list = data ? K.recipesFor(soon.map(function (it) { return it.key; }), data.recipes, 4) : [];
    rt.hidden = !list.length;
    list.forEach(function (x) {
      var li = el('li', ''), a = el('a', 'ks-soonrec-link', R.lang() === 'hi' && x.r.hi ? x.r.hi : x.r.title); a.href = x.r.url;
      li.appendChild(a); li.appendChild(el('span', 'hint', ' · ' + fmt(t('kv.uses'), x.uses.map(function (k) { return nameOf(k); }).join(', '))));
      rec.appendChild(li);
    });
  }
  // ---- locations, select mode, bulk actions
  root.querySelectorAll('[data-ks-loc]').forEach(function (b) {
    b.addEventListener('click', function () { locFilter = b.getAttribute('data-ks-loc'); renderStock(); });
  });
  var selBtn = $('[data-ks-select]'), bulk = $('[data-ks-bulk]');
  selBtn.addEventListener('click', function () {
    selecting = !selecting; picked = {};
    selBtn.setAttribute('aria-pressed', selecting ? 'true' : 'false'); setText(selBtn, t(selecting ? 'kv.done' : 'kv.select'));
    renderStock();
  });
  function pickedIds() { var have = {}; store.items().forEach(function (it) { have[it.id] = 1; }); return Object.keys(picked).filter(function (id) { return have[id]; }); }
  function paintBulk() {
    var ids = pickedIds();
    bulk.hidden = !selecting;
    setText($('[data-ks-bulkn]'), fmt(t('kv.nsel'), ids.length));
    bulk.querySelectorAll('button, select').forEach(function (b) { b.disabled = !ids.length; });
  }
  $('[data-ks-move]').addEventListener('change', function (ev) {
    var v = ev.target.value; ev.target.value = '';
    if (!v) return;
    var n = store.bulk(pickedIds(), { loc: v }); picked = {}; render();
    R.snack(fmt(t('kv.moved'), n, t('loc.' + v)), t('toast.undo'), function () { store.undoLast(); render(); });
  });
  $('[data-ks-bulkused]').addEventListener('click', function () {
    var n = store.bulk(pickedIds(), { qty: 0 }); picked = {}; render();
    R.snack(fmt(t('kv.usedn'), n), t('toast.undo'), function () { store.undoLast(); render(); });
  });
  $('[data-ks-bulkdel]').addEventListener('click', function () {
    if (R.tooSoon(bulk, 500)) return;
    var n = store.bulk(pickedIds(), 'delete'); picked = {}; render();
    R.snack(fmt(t('toast.delmany'), n), t('toast.undo'), function () { store.undoLast(); render(); });
  });
  $('[data-ks-bulklist]').addEventListener('click', function () {
    var ids = pickedIds(), n = 0;
    store.items().forEach(function (it) { if (ids.indexOf(it.id) === -1) return; toListItem(it); n++; });
    R.refreshCount(); R.toast(fmt(t('k.lowadded'), n));
  });
  function toListItem(it) {
    var name = it.key.indexOf('custom:') === 0 ? it.name : it.key;
    var need = it.low ? K.convert(it.low.qty, it.low.unit, it.unit, it.key, data) : null;
    var buy = need !== null ? Math.max(need * 2 - (it.qty || 0), 0) : null;
    R.List.upsert({ id: 'kitchen:' + it.id, recipeId: 0, recipeTitle: t('k.lowtitle'), recipeSlug: '', recipeUrl: R.base + '/inventory/',
                    name: name, key: it.key, qty: buy ? Math.round(buy * 100) / 100 : null, unit: buy ? it.unit : '', search: name, servings: 0 });
  }
  // ---- "Pick from list": the produce picker, merged with place + use-by defaults
  $('[data-ks-pick]').addEventListener('click', function () {
    if (!R.Produce) return;
    R.Produce.picker({ multi: true, done: function (sel) {
      if (!sel.length) return;
      var now = Date.now();
      var add = sel.map(function (s) { var d = R.Produce.defaults(s.key, now); return { key: s.key, name: s.key, qty: s.qty, unit: s.unit, loc: d.loc, expires: d.expires, low: d.low }; });
      var n = store.add(add, data, now).length;
      R.toast(fmt(t('k.added'), n)); render();
    } });
  });
  // ---- history of every change, with "Undo last change"
  function renderEvents() {
    var ev = store.events(), ul = $('[data-kev-list]'), u = $('[data-kev-undo]');
    ul.textContent = '';
    $('[data-kev-empty]').hidden = ev.length > 0;
    u.hidden = !(ev[0] && Array.isArray(ev[0].prev) && !ev[0].undone);
    ev.slice(0, 20).forEach(function (e) {
      var li = el('li', 'kev-item' + (e.undone ? ' is-undone' : ''));
      li.appendChild(el('span', 'kev-kind kev-' + e.kind, t('kv.ev.' + e.kind)));
      li.appendChild(el('span', 'kev-names', (e.names || []).map(function (n) { return nameOf(n, n); }).join(', ')));
      li.appendChild(el('span', 'ks-date', dateText(e.at)));
      ul.appendChild(li);
    });
  }
  $('[data-kev-undo]').addEventListener('click', function () { if (store.undoLast()) { R.toast(t('toast.undone')); render(); } });
  $('[data-ks-lowadd]').addEventListener('click', function () {
    var low = store.items().filter(function (it) { return K.isLow(it, data); });
    low.forEach(toListItem);
    R.refreshCount();
    R.toast(fmt(t('k.lowadded'), low.length));
  });
  search.addEventListener('input', renderStock);
  sortSel.addEventListener('change', renderStock);
  var basics = $('[data-ks-basics]');
  basics.checked = store.basics();
  basics.addEventListener('change', function () { store.setBasics(basics.checked); });

  // ------------------------------------------------------------------ history
  function renderHistory() {
    var log = store.log().slice(0, 8);
    histEl.textContent = '';
    histEmpty.hidden = log.length > 0;
    var byId = {};
    (data ? data.recipes : []).forEach(function (r) { byId[r.id] = r; });
    log.forEach(function (e) {
      var li = el('li', 'kh-item' + (e.undone ? ' is-undone' : ''));
      var r = byId[e.recipeId], ttl = r ? (R.lang() === 'hi' && r.hi ? r.hi : r.title) : (e.title || '');
      var head = el('p', 'kh-head');
      if (r) { var a = el('a', '', ttl); a.href = r.url; head.appendChild(a); } else head.appendChild(el('span', '', ttl));
      head.appendChild(el('span', 'ks-date', ' · ' + dateText(e.at)));
      li.appendChild(head);
      li.appendChild(el('p', 'hint', fmt(t('k.histline'), e.servings, (e.lines || []).length)));
      if (e.undone) li.appendChild(el('p', 'hint', t('k.wasundone')));
      else {
        var u = el('button', 'btn btn-sm btn-outline-ink', t('k.undo')); u.type = 'button'; u.setAttribute('data-kh-undo', e.id);
        u.addEventListener('click', function () { if (K.undo(store, e.id, data)) { R.toast(fmt(t('k.undone'), ttl)); render(); } });
        li.appendChild(u);
      }
      histEl.appendChild(li);
    });
  }

  // ------------------------------------------------------------------ backup
  $('[data-kb-export]').addEventListener('click', function () {
    var blob = new Blob([K.exportJson(store)], { type: 'application/json' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = 'rasoi-kitchen-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  });
  $('[data-kb-import]').addEventListener('change', function (ev) {
    var f = ev.target.files && ev.target.files[0];
    ev.target.value = '';
    if (!f || f.size > 2e6) { if (f) R.toast(t('k.badfile')); return; }
    f.text().then(function (txt) {
      var b;
      try { b = K.parseBackup(txt); } catch (e) { R.toast(t('k.badfile')); return; }
      var snap = store.data(), slog = store.log();
      store.replaceAll(b.items); store.saveLog(b.log);
      if (b.profile && R.Profile) R.Profile.save(b.profile);
      render();
      R.snack(fmt(t('toast.imported'), b.items.length), t('toast.undo'), function () { store.save(snap); store.saveLog(slog); render(); R.toast(t('toast.undone')); }, 9000);
    });
  });
  $('[data-kb-clear]').addEventListener('click', function () {
    // Clear at once with Undo (QA C1: no confirm overlay to stack).
    var snap = store.data(), slog = store.log();
    store.clear(); render();
    R.snack(t('toast.kitchencleared'), t('toast.undo'), function () { store.save(snap); store.saveLog(slog); render(); R.toast(t('toast.undone')); }, 9000);
  });

  /** Delete now; one shared "N items deleted · Undo" snackbar puts them all back (QA C1). */
  function removeWithUndo(ids, label) {
    if (R.tooSoon(list, 350)) return;   // the next row slides under the finger: a double tap must not delete it too
    var snap = store.data();
    ids.forEach(function (id) { store.remove(id); });
    if (editing && ids.indexOf(editing) !== -1) editing = null;
    render();
    R.undoable('kitchen', fmt(t('toast.delone'), label), t('toast.delmany'), function () { store.save(snap); render(); });
  }
  R.KitchenPage = { removeWithUndo: removeWithUndo };

  function render() { renderStock(); renderHistory(); renderEvents(); }
  window.addEventListener('storage', function (ev) { if (!ev.key || ev.key.indexOf('rasoi.kitchen') === 0) render(); });
  document.addEventListener('rasoi:lang', function () { render(); if (!preview.hidden) renderPreview(); });

  render();
  if (R.Produce) R.Produce.load().then(render, function () { /* offline before first visit: no defaults */ });
  fetch(root.getAttribute('data-api'), { headers: { Accept: 'application/json' } })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (j) { data = j; render(); root.setAttribute('data-ready', '1'); if (input.value.trim()) readList(); })
    .catch(function () { setText(status, t('k.loadfail')); });
})();
