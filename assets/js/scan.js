/* Scan page (/scan/): photo -> review grid -> Kitchen or "What can I cook?". See docs/SCAN.md.
   1. Photo from the camera (capture=environment) or the gallery. Any image type the browser can decode, including
      files Android hands over with an empty MIME type; turned upright from its EXIF orientation and scaled down to
      768 px before anything else (12 MP camera photos made the old pantry scan slow or crash).
   2. If Smart Scan (opt-in, assets/js/ai.js -> Rasoi.ScanAI, v3.5 image-text matching over the kitchen's own
      vocabulary) is on, it runs on the phone and returns kitchen keys directly: the sure ones (calibrated, see
      RasoiAI.SCAN_CAL) come pre-ticked; up to 3 unsure ones are offered as "Not sure — is it one of these?" chips
      and are only added when tapped. Nothing that is not food is ever shown.
      If it is off, unsupported, slow (> 45 s) or fails, the page says so and the manual picker fills the grid:
      never a dead end.
   3. The review grid: one tile per item with icon, English + Hindi name, confidence, an amount stepper and a unit
      the cook picks (a scan cannot count or weigh, so it starts at 1), include/skip toggle, "Not this? Change" and
      "Add more". Nothing is added until you confirm.
   4. "Add to Kitchen" merges into the inventory with place + expiry defaults; "Find recipes" ticks the pantry.
   All text goes in with textContent. */
(function () {
  'use strict';
  var R = window.Rasoi, root = document.querySelector('[data-scan]');
  if (!R || !root || !R.Produce) return;
  var t = R.t, fmt = R.fmt, K = R.Kitchen, P = R.Produce;
  var $ = function (s) { return root.querySelector(s); };
  var statusEl = $('[data-scan-status]'), review = $('[data-scan-review]'), grid = $('[data-scan-grid]'), preview = $('[data-scan-preview]'),
      addBtn = $('[data-scan-add]'), recBtn = $('[data-scan-recipes]'), emptyEl = $('[data-scan-empty]'),
      busy = $('[data-scan-busy]'), sub = $('[data-scan-sub]'), chipsEl = $('[data-scan-chips]');
  var api = null, rows = [], run = 0, MAX_SIDE = 768, TIMEOUT = 45000;
  // v3.7: opened from "What can I cook?" (/scan/?then=pantry): "Find recipes" is the main next step
  if (/[?&]then=pantry\b/.test(location.search) && recBtn && addBtn && recBtn.parentNode === addBtn.parentNode) {
    recBtn.classList.remove('btn-ink'); recBtn.classList.add('btn-chilli');
    addBtn.classList.remove('btn-chilli'); addBtn.classList.add('btn-outline-ink');
    addBtn.parentNode.insertBefore(recBtn, addBtn);
  }

  function hiLang(el) { if (R.lang() === 'hi') el.lang = 'hi'; else el.removeAttribute('lang'); return el; }
  function say(msg, kind) { statusEl.textContent = msg; hiLang(statusEl); statusEl.setAttribute('data-kind', kind || ''); }
  function h(tag, cls, text) { return R.el(tag, cls, text); }
  function loadApi() {
    if (api) return Promise.resolve(api);
    return fetch(root.getAttribute('data-api'), { headers: { Accept: 'application/json' } }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (j) { api = j; return j; });
  }

  // ------------------------------------------------------------------ 1. the photo
  function looksLikeImage(f) { return !!f && (/^image\//.test(f.type || '') || (!f.type && /\.(jpe?g|png|webp|gif|bmp|heic|heif|avif)$/i.test(f.name || ''))); }
  /** File -> upright canvas, longest side <= max. createImageBitmap honours EXIF orientation with imageOrientation
      'from-image'; older browsers fall back to an <img> (which Chrome also turns upright). */
  function decode(file, max) {
    function draw(src, w, h) {
      var s = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s));
      var g = c.getContext('2d', { willReadFrequently: true });
      g.imageSmoothingQuality = 'high';
      g.drawImage(src, 0, 0, c.width, c.height);
      return c;
    }
    var viaImg = function () {
      return new Promise(function (ok, bad) {
        var u = URL.createObjectURL(file), img = new Image();
        img.onload = function () { try { ok(draw(img, img.naturalWidth, img.naturalHeight)); } catch (e) { bad(e); } URL.revokeObjectURL(u); };
        img.onerror = function () { URL.revokeObjectURL(u); bad(new Error('decode')); };
        img.src = u;
      });
    };
    if (typeof createImageBitmap !== 'function') return viaImg();
    return createImageBitmap(file, { imageOrientation: 'from-image' }).then(function (bmp) {
      var c = draw(bmp, bmp.width, bmp.height); if (bmp.close) bmp.close(); return c;
    }, viaImg);
  }
  root.querySelectorAll('[data-scan-photo]').forEach(function (input) {
    input.addEventListener('change', function () {
      var file = input.files && input.files[0];
      input.value = '';   // the same photo can be picked again
      if (!file) return;
      if (!looksLikeImage(file)) { say(t('sc.notimage'), 'error'); return; }
      photo(file);
    });
  });
  $('[data-scan-manual]').addEventListener('click', function () { showReview(); openPicker(); });
  $('[data-scan-cancel]').addEventListener('click', function () { run++; if (R.ScanAI) R.ScanAI.cancel(); busy.hidden = true; fallback(t('sc.cancelled')); });

  function photo(file) {
    var mine = ++run;
    showChips([]);
    say(t('sc.reading'));
    decode(file, MAX_SIDE).then(function (canvas) {
      if (mine !== run) return;
      try { preview.src = canvas.toDataURL('image/jpeg', 0.8); preview.hidden = false; preview.alt = t('sc.yourphoto'); } catch (e) { preview.hidden = true; }
      showReview();
      root.setAttribute('data-scan-size', canvas.width + 'x' + canvas.height);
      var ai = R.ScanAI, st = ai ? ai.state() : 'unsupported';
      if (!ai || st === 'off' || st === 'unsupported') { fallback(t(ai ? 'sc.aioff' : 'sc.aiunsupported')); return; }
      detect(canvas, mine);
    }, function () {
      if (mine !== run) return;
      fallback(/hei[cf]$/i.test(file.name || '') ? t('sc.heic') : t('sc.badphoto'));
    });
  }

  // ------------------------------------------------------------------ 2. detection (optional)
  function detect(canvas, mine) {
    say(t('sc.looking')); busy.hidden = false;
    var t0 = Date.now(), timer = null;
    var timeout = new Promise(function (ok, bad) { timer = setTimeout(function () { bad(new Error('timeout')); }, TIMEOUT); });
    Promise.all([loadApi(), P.load()]).then(function () {
      return Promise.race([R.ScanAI.describe(canvas), timeout]);
    }).then(function (res) {
      clearTimeout(timer);
      if (mine !== run) return;
      busy.hidden = true;
      // Only catalogue items: the picker, the tiles and the kitchen defaults all come from produce.json.
      var ticked = res.ticked.filter(function (x) { return P.item(x.key); }), chips = res.chips.filter(function (x) { return P.item(x.key); });
      root.setAttribute('data-scan-last', JSON.stringify({ ticked: ticked.map(function (x) { return x.key; }), suggest: chips.map(function (x) { return x.key; }),
        found: ticked.map(function (x) { return x.key; }), top: res.top, ms: res.ms || (Date.now() - t0), ep: res.ep || '' }));
      ticked.forEach(function (x) { addRow(x.key, { score: x.score, source: 'scan' }); });
      showChips(chips);
      paint();
      review.scrollIntoView({ block: 'start' });
      if (ticked.length) say(fmt(t('sc.found'), ticked.length), 'ok');
      else if (chips.length) say(t('sc.foundunsure'), 'warn');
      else fallback(t('sc.nothing'));
    }).catch(function (err) {
      clearTimeout(timer);
      if (mine !== run) return;
      busy.hidden = true;
      fallback(err && err.message === 'timeout' ? t('sc.slow') : (err && err.message === 'cancelled' ? t('sc.cancelled') : fmt(t('sc.failed'), t(window.RasoiAI && RasoiAI.userError ? RasoiAI.userError(err && err.message || '') : 'ai.err.generic').replace(/[.。।]\s*$/, ''))));
    });
  }
  /** "Not sure — is it one of these?": up to 3 tap-to-add chips. Nothing is added until a chip is tapped. */
  var chipKeys = [];
  function showChips(list) {
    chipKeys = (list || []).map(function (x) { return x.key; }).filter(function (k) { return !rows.some(function (r) { return r.key === k; }); });
    paintChips();
  }
  function paintChips() {
    if (!chipsEl) return;
    var box = chipsEl.querySelector('[data-scan-chip-list]'), title = chipsEl.querySelector('[data-scan-chip-title]');
    box.textContent = '';
    chipsEl.hidden = !chipKeys.length;
    if (title) { title.textContent = t('sc.unsure'); hiLang(title); }
    chipKeys.forEach(function (k) {
      var it = P.item(k); if (!it) return;
      var b = h('button', 'chip scan-chip'); b.type = 'button'; b.setAttribute('data-scan-chip', k);
      b.setAttribute('aria-label', fmt(t('sc.unsure.add'), R.lang() === 'hi' ? it.hi : it.en));
      var ic = h('span', 'scan-chip-icon', it.icon); ic.setAttribute('aria-hidden', 'true');
      var nm = h('span', '', R.lang() === 'hi' ? it.hi : it.en); if (R.lang() === 'hi') nm.lang = 'hi';
      b.appendChild(ic); b.appendChild(nm);
      var plus = h('span', 'scan-chip-plus', '+'); plus.setAttribute('aria-hidden', 'true'); b.appendChild(plus);
      b.addEventListener('click', function () {
        chipKeys = chipKeys.filter(function (x) { return x !== k; });
        addRow(k, { source: 'chip' });
        paint(); paintChips();
        say(fmt(t('sc.ready'), rows.filter(function (r) { return r.on; }).length), 'ok');
      });
      box.appendChild(b);
    });
  }
  /** Detection unavailable or failed: say why, keep the photo, open the picker so the cook can tick what they see. */
  function fallback(msg) {
    say(msg, 'warn');
    showReview();
    paint();
    openPicker();
  }

  // ------------------------------------------------------------------ 3. review grid
  function showReview() { review.hidden = false; }
  function addRow(key, meta) {
    var it = P.item(key), exists = rows.filter(function (r) { return r.key === key; })[0];
    if (exists) { if (meta && meta.score) exists.score = Math.max(exists.score || 0, meta.score); return exists; }
    var d = P.defaults(key), seen = meta && (meta.source === 'scan' || meta.source === 'chip');
    // A photo cannot count or weigh: scanned items start at 1 in a whole unit (g -> pcs, ml -> l) and the cook picks
    // the unit and amount. Items picked by hand keep what the picker set.
    var u0 = seen ? wholeUnit(d.unit) : (meta && meta.unit || d.unit || 'pcs');
    var r = { key: key, qty: seen ? 1 : (meta && meta.qty || d.qty || 1), unit: u0, on: true,
              score: meta && meta.score || 0, source: meta && meta.source || 'hand', it: it };
    rows.push(r);
    return r;
  }
  function wholeUnit(u) { return u === 'g' ? 'pcs' : (u === 'ml' ? 'l' : (u || 'pcs')); }
  /** The units a tile offers: the item's usual one first, then the other sensible ones. */
  function unitsFor(r) {
    var d = P.defaults(r.key), liquid = d.unit === 'l' || d.unit === 'ml';
    var list = [r.unit, wholeUnit(d.unit), d.unit].concat(liquid ? ['l', 'ml', 'packet'] : ['pcs', 'kg', 'g', 'bunch', 'packet']);
    return list.filter(function (u, i) { return u && list.indexOf(u) === i; });
  }
  function label(r) { return r.it ? { en: r.it.en, hi: r.it.hi, icon: r.it.icon } : { en: r.key, hi: api && api.hi[r.key] || '', icon: '🥫' }; }
  function unitLabel(u) { var k = 'k.u.' + (u || 'pcs'), v = t(k); return v === k ? u : v; }
  function gramsHint(r) {
    if (r.unit !== 'pcs' || !api || !K) return '';
    var g = K.convert(r.qty, 'pcs', 'g', r.key, api);
    return g ? '≈ ' + (g >= 1000 ? (Math.round(g / 100) / 10) + ' kg' : Math.round(g / 10) * 10 + ' g') : '';
  }
  function paint() {
    grid.textContent = '';
    rows.forEach(function (r, i) { grid.appendChild(tile(r, i)); });
    var n = rows.filter(function (r) { return r.on; }).length;
    emptyEl.hidden = rows.length > 0;
    addBtn.textContent = fmt(t('sc.add'), n); hiLang(addBtn);
    addBtn.disabled = n === 0; recBtn.disabled = n === 0;
    if (sub) { sub.textContent = t(rows.length ? 'sc.reviewhint' : 'sc.reviewempty'); hiLang(sub); }
  }
  function tile(r, i) {
    var L = label(r), li = h('li', 'scan-tile' + (r.on ? '' : ' is-off'));
    li.setAttribute('data-scan-item', r.key);
    var top = h('div', 'scan-top');
    var tog = h('button', 'scan-toggle'); tog.type = 'button'; tog.setAttribute('aria-pressed', r.on ? 'true' : 'false');
    tog.setAttribute('data-scan-toggle', '');
    tog.setAttribute('aria-label', fmt(t(r.on ? 'sc.skip' : 'sc.include'), L.en));
    var ic = h('span', 'scan-icon', L.icon); ic.setAttribute('aria-hidden', 'true');
    var names = h('span', 'scan-names');
    var en = h('span', 'scan-en', L.en); en.lang = 'en'; names.appendChild(en);
    if (L.hi) { var hn = h('span', 'scan-hi', L.hi); hn.lang = 'hi'; names.appendChild(hn); }
    var conf = h('span', 'scan-conf', r.source === 'scan' ? fmt(t('sc.sure'), Math.round(r.score * 100)) : t(r.source === 'chip' ? 'sc.chosen' : 'sc.byhand'));
    conf.setAttribute('data-scan-conf', r.source);
    names.appendChild(conf);
    var tick = h('span', 'scan-tick', r.on ? '✓' : ''); tick.setAttribute('aria-hidden', 'true');
    tog.appendChild(ic); tog.appendChild(names); tog.appendChild(tick);
    tog.addEventListener('click', function () { r.on = !r.on; paint(); focusTile(i, '[data-scan-toggle]'); });
    top.appendChild(tog);
    li.appendChild(top);
    var qty = h('div', 'scan-qty');
    var minus = h('button', 'icon-btn icon-btn-sm', '−'), plus = h('button', 'icon-btn icon-btn-sm', '+');
    minus.type = plus.type = 'button';
    minus.setAttribute('aria-label', fmt(t('k.less'), L.en)); plus.setAttribute('aria-label', fmt(t('k.more'), L.en));
    minus.setAttribute('data-scan-minus', ''); plus.setAttribute('data-scan-plus', '');
    var out = h('output', 'scan-amt', String(Math.round(r.qty * 100) / 100)); out.setAttribute('data-scan-amt', '');   // the unit is in the select next to it
    var gh = h('span', 'scan-g', gramsHint(r));
    var st = function () { return P.step(r.unit, r.qty); };
    minus.disabled = !r.on; plus.disabled = !r.on;
    minus.addEventListener('click', function () { r.qty = Math.max(st(), Math.round((r.qty - st()) * 100) / 100); paint(); focusTile(i, '[data-scan-minus]'); });
    plus.addEventListener('click', function () { r.qty = Math.round((r.qty + st()) * 100) / 100; paint(); focusTile(i, '[data-scan-plus]'); });
    var sel = h('select', 'scan-unit'); sel.setAttribute('data-scan-unit', ''); sel.disabled = !r.on;
    sel.setAttribute('aria-label', fmt(t('sc.unit'), L.en));
    unitsFor(r).forEach(function (u) { var o = h('option', '', unitLabel(u)); o.value = u; if (u === r.unit) o.selected = true; sel.appendChild(o); });
    sel.addEventListener('change', function () {
      r.unit = sel.value; r.qty = (r.unit === 'g' || r.unit === 'ml') ? 250 : 1;
      paint(); focusTile(i, '[data-scan-unit]');
    });
    qty.appendChild(minus); qty.appendChild(out); qty.appendChild(plus); qty.appendChild(sel); qty.appendChild(gh);
    li.appendChild(qty);
    var ch = h('button', 'linkish scan-change', t('sc.change')); ch.type = 'button'; ch.setAttribute('data-scan-change', '');
    ch.addEventListener('click', function () {
      P.picker({ multi: false, title: fmt(t('sc.changeto'), L.en), done: function (sel) {
        if (!sel.length) return;
        var nk = sel[0].key;
        if (nk === r.key) return;
        var dup = rows.filter(function (x) { return x.key === nk; })[0];
        if (dup) { rows.splice(rows.indexOf(r), 1); dup.on = true; }
        else { var d = P.defaults(nk); r.key = nk; r.it = P.item(nk); r.qty = d.qty || 1; r.unit = d.unit || 'pcs'; r.source = 'hand'; r.on = true; }
        paint();
      } });
    });
    li.appendChild(ch);
    return li;
  }
  function focusTile(i, sel) { var li = grid.children[i]; var b = li && li.querySelector(sel); if (b && !b.disabled) b.focus({ preventScroll: true }); }
  document.addEventListener('rasoi:lang', function () { paintChips(); });
  function openPicker() {
    var selected = {};
    rows.forEach(function (r) { if (r.on) selected[r.key] = { qty: r.qty, unit: r.unit }; });
    P.picker({ multi: true, selected: selected, allowEmpty: true, doneLabel: t('sc.pickdone'), done: function (sel) {
      var keep = {};
      sel.forEach(function (s) { keep[s.key] = s; });
      // Items from the photo the cook didn't untick stay; picked ones are added or updated.
      rows = rows.filter(function (r) { return keep[r.key] || r.source === 'scan' && !P.item(r.key); });
      sel.forEach(function (s) { var r = addRow(s.key, { qty: s.qty, unit: s.unit, source: 'hand' }); r.qty = s.qty; r.unit = s.unit; r.on = true; });
      paint();
      if (rows.length) say(fmt(t('sc.ready'), rows.filter(function (r) { return r.on; }).length), 'ok');
      setTimeout(function () { review.scrollIntoView({ block: 'start' }); }, 50);
    } });
  }
  $('[data-scan-more]').addEventListener('click', openPicker);

  // ------------------------------------------------------------------ 4. confirm
  addBtn.addEventListener('click', function () {
    if (R.tooSoon(addBtn, 800)) return;
    var on = rows.filter(function (r) { return r.on; });
    if (!on.length || !K) return;
    Promise.all([loadApi(), P.load()]).then(function () {
      var store = K.createStore(), now = Date.now();
      var add = on.map(function (r) { var d = P.defaults(r.key, now); return { key: r.key, name: r.key, qty: r.qty, unit: r.unit, loc: d.loc, expires: d.expires, low: d.low }; });
      store.add(add, api, now, { source: 'scan' });
      rows = []; paint(); showChips([]);
      review.hidden = true; preview.hidden = true;
      say(fmt(t('sc.added'), on.length), 'ok');
      var a = h('a', 'btn btn-sm btn-ink scan-go', t('sc.open')); a.href = root.getAttribute('data-kitchen-url');
      statusEl.appendChild(document.createTextNode(' ')); statusEl.appendChild(a);
      // the next step after stocking up: recipes the kitchen can cook now (v3.5.1 A4: "Open Kitchen" was the only way on)
      var c = h('a', 'btn btn-sm btn-chilli scan-go', t('sc.cook')); c.href = root.getAttribute('data-cooknow-url');
      statusEl.appendChild(document.createTextNode(' ')); statusEl.appendChild(c);
      R.toast(fmt(t('sc.added'), on.length));
    }, function () { say(t('k.loadfail'), 'error'); });
  });
  recBtn.addEventListener('click', function () {
    var keys = rows.filter(function (r) { return r.on; }).map(function (r) { return r.key; });
    var s = R.Store.get('rasoi.pantry.v1', {}) || {};
    var have = Array.isArray(s.have) ? s.have : [];
    keys.forEach(function (k) { if (have.indexOf(k) === -1) have.push(k); });
    s.have = have.slice(0, 80);
    R.Store.set('rasoi.pantry.v1', s);
    location.href = root.getAttribute('data-pantry-url');
  });

  document.addEventListener('rasoi:lang', function () { if (!review.hidden) paint(); });
  P.load().catch(function () { say(t('k.loadfail'), 'error'); });
  loadApi().catch(function () { /* offline and not cached yet: the picker still works */ });
  R.ScanPage = { rows: function () { return rows; }, fallback: fallback, decode: decode };
})();
