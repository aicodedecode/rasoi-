/* Kitchen inventory on the catalogue, recipe and cook pages:
   - catalogue cards: "You have everything" / "Missing 2", and Rasoi.KitchenCan for the "Can cook now" chip (static.js)
   - recipe page: the same line for the chosen servings, with "Add missing to shopping list"
   - recipe page + cook mode's Finished screen: "I cooked this" opens a sheet that previews the deduction (each line
     can be unticked or edited), takes it out of the kitchen on confirm, and offers one-tap Undo.
   Nothing loads unless the kitchen has items (or the "Can cook now" filter is on): assets/js/kitchen.js and
   api/recipes.json are fetched on demand. User and recipe text goes in with textContent only. */
(function () {
  'use strict';
  var R = window.Rasoi, boot = document.querySelector('[data-kitchen-boot]');
  if (!R || !boot) return;
  var t = R.t, fmt = R.fmt, KEY = 'rasoi.kitchen.v1';
  var K = null, DATA = null, store = null, loading = null;

  function hasItems() { try { var d = JSON.parse(localStorage.getItem(KEY)); return !!(d && Array.isArray(d.items) && d.items.length); } catch (e) { return false; } }
  function script(src) {
    return new Promise(function (ok, bad) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = bad; document.head.appendChild(s); });
  }
  function load() {
    if (loading) return loading;
    loading = Promise.all([
      R.Kitchen ? Promise.resolve() : script(boot.getAttribute('data-js')),
      fetch(boot.getAttribute('data-api'), { headers: { Accept: 'application/json' } }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    ]).then(function (res) { K = R.Kitchen; DATA = res[1]; store = K.createStore(); return DATA; });
    loading.catch(function () { loading = null; });
    return loading;
  }
  function bi(el, key, arg) {
    el.textContent = '';
    var en = document.createElement('span'), hi = document.createElement('span');
    en.setAttribute('data-l', 'en'); hi.setAttribute('data-l', 'hi'); hi.lang = 'hi';
    var pair = R.i18nPair ? R.i18nPair(key) : null;
    en.textContent = fmt(pair ? pair[0] : t(key), arg); hi.textContent = fmt(pair ? pair[1] : t(key), arg);
    el.appendChild(en); el.appendChild(hi);
  }
  function h(tag, cls, text) { return R.el(tag, cls, text); }
  function unitLabel(u) { var k = 'k.u.' + (u || 'pcs'), v = t(k); return v === k ? u : v; }
  function amount(q, u) { if (q === null || q === undefined) return t('k.some'); var s = K.amountText(q, u); return s.slice(0, s.length - u.length) + unitLabel(u); }
  function needText(n) { if (!n) return t('k.st.skip'); var q = Math.round(n.qty * 100) / 100; var pc = unitLabel('pcs'); return n.unit === '' || n.unit === 'pcs' ? R.formatQty(q) + ' ' + (pc === 'pcs' && q <= 1 ? 'pc' : pc) : R.qtyText(q, n.unit); }
  function ingsOfIndex(r) { return r.ing.map(K.ingFromRow); }

  // ------------------------------------------------------------------ catalogue cards + "Can cook now"
  var grid = document.querySelector('[data-grid]');
  function paintCards() {
    var items = store.items(), opts = { basics: store.basics() }, can = {}, st = {};
    DATA.recipes.forEach(function (r) { var s = K.status(ingsOfIndex(r), r.servings, r.servings, items, DATA, opts); st[r.id] = s; can[r.id] = s.canCook; });
    R.KitchenCan = can;
    if (grid) grid.querySelectorAll('.rcard[data-recipe-id]').forEach(function (c) {
      var s = st[c.getAttribute('data-recipe-id')], body = c.querySelector('.rcard-body'), p = c.querySelector('[data-kst]');
      if (!s || !body || !items.length) { if (p) p.remove(); return; }
      if (!p) { p = document.createElement('p'); p.setAttribute('data-kst', ''); body.appendChild(p); }
      p.className = 'rcard-stock ' + (s.canCook ? 'is-ok' : 'is-miss');
      if (s.canCook) bi(p, 'k.haveall'); else if (s.missing === 1) bi(p, 'k.missing1'); else bi(p, 'k.missingn', s.missing);
    });
    try { document.dispatchEvent(new CustomEvent('rasoi:kitchen')); } catch (e) { /* old browsers */ }
  }
  if (grid) {
    var wantFilter = /(?:^|[?&])cook=now(?:&|$)/.test(location.search);
    var startCards = function () { load().then(paintCards, function () { R.KitchenCan = {}; }); };
    if (hasItems()) startCards();
    else { R.KitchenCan = {}; if (wantFilter) document.dispatchEvent(new CustomEvent('rasoi:kitchen')); }
    document.addEventListener('rasoi:cards', function () { if (DATA) paintCards(); });
    window.addEventListener('storage', function (ev) { if (ev.key === KEY && hasItems()) startCards(); });
  }

  // ------------------------------------------------------------------ recipe / cook page
  var recEl = document.getElementById('recipe-data');
  if (!recEl) return;
  var recipe;
  try { recipe = JSON.parse(recEl.textContent); } catch (e) { return; }
  function servings() {
    var n = document.querySelector('[data-servings-num]') || document.querySelector('[data-cook-servings]');
    var v = n ? parseInt(n.textContent, 10) : NaN;
    return v >= 1 && v <= 50 ? v : recipe.servings;
  }
  function ings() { return recipe.ingredients.map(function (i) { return { id: i.id, name: i.name, hi: i.hi || null, qty: i.qty, unit: i.unit || '', key: i.key, search: i.search }; }); }
  function lname(l) { var hi = l.ing && l.ing.hi; return R.lang() === 'hi' && hi ? hi : l.name; }

  function toList(lines) {
    var s = servings(), n = 0;
    lines.forEach(function (l) {
      var ing = l.ing, q, u;
      if (l.status === 'short') { q = l.short; u = l.unit; }
      else { var sc = R.scaleIngredient(ing.qty, ing.unit, ing.name, recipe.servings, s); q = sc.qty; u = sc.unit; }
      R.List.upsert({ id: recipe.id + ':' + ing.id, recipeId: recipe.id, recipeTitle: recipe.title, recipeSlug: recipe.slug, recipeUrl: recipe.url,
                      name: ing.name, hi: ing.hi || null, recipeHi: recipe.hi || null, key: ing.key, qty: q, unit: u, search: ing.search || ing.name, servings: s });
      n++;
    });
    R.refreshCount();
    R.toast(fmt(t('k.missingadded'), n));
  }

  // status line on the recipe page
  var stBox = document.querySelector('[data-kstatus]');
  function paintStatus() {
    if (!stBox || !DATA) return;
    var items = store.items();
    if (!items.length) { stBox.hidden = true; return; }
    var s = K.status(ings(), recipe.servings, servings(), items, DATA, { basics: store.basics() });
    var txt = stBox.querySelector('[data-kstatus-text]'), btn = stBox.querySelector('[data-kmissing]');
    stBox.hidden = false;
    stBox.classList.toggle('is-ok', s.canCook);
    var names = s.missingLines.map(lname).join(', ');
    txt.textContent = (s.canCook ? t('k.haveall') : (s.missing === 1 ? t('k.missing1') : fmt(t('k.missingn'), s.missing))) + (names ? ': ' : '');
    if (R.lang() === 'hi') txt.lang = 'hi'; else txt.removeAttribute('lang');
    if (names) { var nm = document.createElement('span'); nm.lang = R.lang() === 'hi' ? 'hi' : 'en'; nm.textContent = names; txt.appendChild(nm); }
    btn.hidden = s.canCook;
    // Idempotent (QA A1): items go on the list by id, so a second tap adds nothing; the button says so.
    var lines0 = s.missingLines, on = lines0.length > 0 && lines0.every(function (l) { return R.List.has(recipe.id + ':' + l.ing.id); });
    btn.classList.toggle('is-added', on); btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    var bl = btn.querySelector('span'); if (bl) { bl.textContent = t(on ? 'k.addeddone' : 'k.addmissing'); if (R.lang() === 'hi') bl.lang = 'hi'; else bl.removeAttribute('lang'); }
    btn.onclick = function () {
      if (R.tooSoon(btn)) return;
      if (btn.classList.contains('is-added')) { R.toast(t('toast.added2')); return; }
      toList(K.status(ings(), recipe.servings, servings(), store.items(), DATA, { basics: store.basics() }).missingLines);
      paintStatus();
    };
  }
  if (stBox && hasItems()) load().then(paintStatus, function () {});
  document.addEventListener('click', function (ev) { if (ev.target.closest('[data-scale]')) setTimeout(paintStatus, 0); });
  document.addEventListener('rasoi:lang', paintStatus);

  // ------------------------------------------------------------------ "I cooked this" sheet
  var sheet = null, lines = [], last = null;
  function build() {
    sheet = document.createElement('dialog');
    sheet.className = 'sheet ksheet'; sheet.setAttribute('aria-labelledby', 'ksheet-title'); sheet.setAttribute('data-ksheet', '');
    var head = h('div', 'sheet-head'); head.appendChild(h('span', 'sheet-grip')); head.lastChild.setAttribute('aria-hidden', 'true');
    var h2 = h('h2', '', ''); h2.id = 'ksheet-title'; h2.tabIndex = -1; h2.setAttribute('autofocus', ''); head.appendChild(h2);
    var x = h('button', 'icon-btn sheet-x'); x.type = 'button'; x.setAttribute('data-ksheet-close', '');
    x.innerHTML = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/></svg>';
    head.appendChild(x);
    var body = h('div', 'sheet-body'); body.appendChild(h('p', 'hint ksheet-sub')); var ul = h('ul', 'kd-list'); ul.setAttribute('data-kd-list', ''); body.appendChild(ul);
    var short = h('p', 'kd-short'); short.setAttribute('data-kd-short', ''); short.hidden = true; body.appendChild(short);
    var foot = h('div', 'sheet-foot ksheet-foot');
    var ok = h('button', 'btn btn-chilli'); ok.type = 'button'; ok.setAttribute('data-kd-confirm', '');
    var miss = h('button', 'btn btn-outline-ink'); miss.type = 'button'; miss.setAttribute('data-kd-missing', '');
    foot.appendChild(ok); foot.appendChild(miss);
    sheet.appendChild(head); sheet.appendChild(body); sheet.appendChild(foot);
    document.body.appendChild(sheet);
    x.addEventListener('click', function () { sheet.close(); });
    sheet.addEventListener('click', function (ev) { if (ev.target === sheet) sheet.close(); });
    ok.addEventListener('click', confirm);
    miss.addEventListener('click', function () { toList(K.shortfalls(lines)); });
  }
  function stLabel(l) {
    if (l.status === 'short') return fmt(t('k.st.short'), amount(l.short, l.unit));
    if (l.status === 'missing') return t('k.st.missing');
    if (l.status === 'assumed') return t('k.st.assumed');
    if (l.status === 'skip') return t('k.st.skip');
    if (l.status === 'default') return fmt(t('k.st.default'), needText(l.need));
    if (l.status === 'nounit') return fmt(t('k.st.nounit'), l.need ? R.qtyText(Math.round(l.need.qty * 100) / 100, l.need.unit) : '', unitLabel(l.unit));
    if (l.status === 'unknown') return t('k.st.unknown');
    return '';
  }
  function paintSheet() {
    var s = servings();
    var hd = sheet.querySelector('#ksheet-title'); hd.textContent = t('k.sheet'); if (R.lang() === 'hi') hd.lang = 'hi'; else hd.removeAttribute('lang');
    var sub = sheet.querySelector('.ksheet-sub'), ul = sheet.querySelector('[data-kd-list]'), ok = sheet.querySelector('[data-kd-confirm]'), miss = sheet.querySelector('[data-kd-missing]');
    ul.textContent = '';
    var items = store.items();
    if (!items.length) {
      sub.textContent = t('k.emptykitchen');
      var a = h('a', 'btn btn-ink', t('k.gokitchen')); a.href = boot.getAttribute('data-kitchen-url'); var li0 = h('li', 'kd-empty'); li0.appendChild(a); ul.appendChild(li0);
      ok.hidden = true; miss.hidden = true; sheet.querySelector('[data-kd-short]').hidden = true;
      return;
    }
    sub.textContent = fmt(t('k.sheetsub'), s);
    lines = K.plan(ings(), recipe.servings, s, items, DATA, { basics: store.basics() });
    lines.forEach(function (l, i) {
      var li = h('li', 'kd-line'); li.setAttribute('data-status', l.status); li.setAttribute('data-key', l.key);
      var id = 'kd-' + i, box = h('input', 'form-check-input'); box.type = 'checkbox'; box.id = id; box.checked = !!l.on;
      var editable = !!l.itemId && l.status !== 'unknown';
      box.disabled = !editable;
      var lab = h('label', 'kd-name'); lab.htmlFor = id;
      var nm = h('span', 'kd-ing', lname(l)); nm.lang = R.lang() === 'hi' ? 'hi' : 'en'; lab.appendChild(nm);
      lab.appendChild(h('span', 'kd-need', fmt(t('k.need'), needText(l.need))));
      var note = stLabel(l); if (note) lab.appendChild(h('span', 'kd-note', note));
      li.appendChild(box); li.appendChild(lab);
      if (editable) {
        var take = h('div', 'kd-take');
        var inp = h('input', 'form-control form-control-sm'); inp.type = 'number'; inp.min = '0'; inp.step = 'any'; inp.inputMode = 'decimal';
        inp.value = String(l.amount || 0); inp.setAttribute('aria-label', fmt(t('k.amount'), lname(l), unitLabel(l.unit)));
        inp.setAttribute('data-kd-amount', '');
        take.appendChild(h('span', 'kd-minus', '−')); take.lastChild.setAttribute('aria-hidden', 'true');
        take.appendChild(inp); take.appendChild(h('span', 'kd-unit', unitLabel(l.unit)));
        take.appendChild(h('span', 'kd-have', fmt(t('k.have'), amount(l.have, l.unit))));
        inp.addEventListener('input', function () { var v = parseFloat(inp.value); l.amount = isFinite(v) && v >= 0 ? v : 0; if (l.amount > 0 && !box.checked) { box.checked = true; l.on = true; } count(); });
        box.addEventListener('change', function () { l.on = box.checked; count(); });
        li.appendChild(take);
      }
      ul.appendChild(li);
    });
    var sf = K.shortfalls(lines), shortEl = sheet.querySelector('[data-kd-short]');
    shortEl.hidden = !sf.length;
    shortEl.textContent = sf.length ? fmt(t('k.shortn'), sf.map(lname).join(', ')) : '';
    miss.hidden = !sf.length; miss.textContent = t('k.addmissing');
    ok.hidden = false;
    count();
  }
  function count() {
    var n = lines.filter(function (l) { return l.on && l.amount > 0; }).length, ok = sheet.querySelector('[data-kd-confirm]');
    ok.textContent = fmt(t('k.confirm'), n); ok.disabled = n === 0;
  }
  function confirm() {
    var entry = K.apply(store, lines, { recipeId: recipe.id, slug: recipe.slug, title: recipe.title, servings: servings() });
    last = entry;
    sheet.close();
    undoToast(fmt(t('k.donen'), entry.lines.length), entry);
    paintStatus();
  }
  function undoToast(msg, entry) {
    // One snackbar (replaces any toast on screen, QA A1); Undo stays for 9 s.
    var hnd = R.snack(msg, t('k.undo'), function () {
      if (K.undo(store, entry.id, DATA)) R.toast(fmt(t('k.undone'), R.lang() === 'hi' && recipe.hi ? recipe.hi : recipe.title));
      paintStatus();
    }, 9000);
    if (hnd) { hnd.el.setAttribute('data-kundo-toast', ''); hnd.el.querySelector('button').setAttribute('data-kundo', entry.id); }
  }
  function open() {
    load().then(function () {
      if (!sheet) build();
      paintSheet();
      if (!sheet.open) { if (typeof sheet.showModal === 'function') sheet.showModal(); else sheet.setAttribute('open', ''); }
    }, function () { R.toast(t('k.loadfail')); });
  }
  document.querySelectorAll('[data-cooked]').forEach(function (b) { b.hidden = false; b.addEventListener('click', function () { if (!R.tooSoon(b, 600)) open(); }); });
  R.KitchenSheet = { open: open, last: function () { return last; } };
})();
