/* Site-wide behaviour: save (heart) buttons, list count in nav, toasts. */
(function () {
  'use strict';
  var R = window.Rasoi;
  if (!R) return;
  document.documentElement.classList.add('js');

  // ---- one message at a time (QA-2026-12-04 A1/C1): a new toast or snackbar REPLACES the one on screen instead
  // of stacking, a plain toast goes away after 3 s, a snackbar with an action (Undo) after 6 s.
  var slot = null, slotTimer = 0, slotOut = 0;
  function zoneEl() { return document.querySelector('[data-toast]'); }
  function clearSlot() {
    clearTimeout(slotTimer); clearTimeout(slotOut);
    if (slot && slot.parentNode) slot.parentNode.removeChild(slot);
    slot = null;
  }
  function show(el, ms) {
    var zone = zoneEl();
    if (!zone) return null;
    clearSlot();
    zone.textContent = '';   // anything a page put there itself
    slot = el; zone.appendChild(el);
    slotTimer = setTimeout(function () { el.classList.add('out'); slotOut = setTimeout(function () { if (slot === el) clearSlot(); }, 450); }, ms);
    return el;
  }
  R.toast = function (msg) {
    var el = document.createElement('p');
    el.className = 'toast-msg';
    el.textContent = msg;
    if (R.lang && R.lang() === 'hi' && /[\u0900-\u097F]/.test(msg)) el.lang = 'hi';
    show(el, 3000);
    return el;
  };
  /** A toast with one action button ("Undo"). Returns {el, update(msg), close()}. */
  R.snack = function (msg, label, onAction, ms) {
    var el = document.createElement('p'), span = document.createElement('span'), b = document.createElement('button');
    el.className = 'toast-msg toast-action'; el.setAttribute('data-snack', '');
    span.textContent = msg; b.type = 'button'; b.className = 'toast-btn'; b.textContent = label; b.setAttribute('data-snack-action', '');
    if (R.lang && R.lang() === 'hi') { if (/[\u0900-\u097F]/.test(msg)) span.lang = 'hi'; if (/[\u0900-\u097F]/.test(label)) b.lang = 'hi'; }
    var done = false;
    b.addEventListener('click', function () { if (done) return; done = true; clearSlot(); onAction(); });
    el.appendChild(span); el.appendChild(b);
    show(el, ms || 6000);
    return { el: el, update: function (m) { span.textContent = m; show(el, ms || 6000); }, close: function () { if (slot === el) clearSlot(); } };
  };
  /**
   * Delete / clear with Undo instead of a confirm box (QA C1). Deletes that follow each other while the snackbar is
   * up share it: "3 items deleted · Undo" puts all three back. group: a name for the kind of delete; undo: fn.
   */
  var undoGroup = null;
  R.undoable = function (group, msgOne, msgMany, undo) {
    if (undoGroup && undoGroup.group === group && undoGroup.h && slot === undoGroup.h.el) {
      undoGroup.fns.push(undo);
      undoGroup.h.update(R.fmt(msgMany, undoGroup.fns.length));
      return;
    }
    var g = { group: group, fns: [undo], h: null };
    g.h = R.snack(msgOne, R.t('toast.undo'), function () { g.fns.slice().reverse().forEach(function (f) { try { f(); } catch (e) {} }); undoGroup = null; R.toast(R.t('toast.undone')); });
    undoGroup = g;
  };
  /** True when this button was already pressed in the last ms (a double or triple tap): the caller ignores it. */
  R.tooSoon = function (el, ms) {
    var now = Date.now(), last = Number(el.getAttribute('data-tapped') || 0);
    el.setAttribute('data-tapped', String(now));
    return now - last < (ms || 450);
  };

  // ---- dialogs never stack: opening one closes any other (QA D1), and showModal() on an open one is a no-op.
  if (window.HTMLDialogElement && HTMLDialogElement.prototype.showModal && !HTMLDialogElement.prototype.__rasoi) {
    var sm = HTMLDialogElement.prototype.showModal;
    HTMLDialogElement.prototype.showModal = function () {
      if (this.open) return;
      var me = this;
      Array.prototype.forEach.call(document.querySelectorAll('dialog[open]'), function (d) { if (d !== me) d.close(); });
      return sm.call(this);
    };
    HTMLDialogElement.prototype.__rasoi = true;
  }

  // ---- "Buy" menus (<details class="buy">) and, since v3.8, every "⋯" menu (<details class="menu">): one open at a
  // time, closed by a tap anywhere else, by picking an item, by Esc and when the page scrolls a screen away (QA A2).
  var MENU = 'details.buy, details.menu';
  function closeBuy(except) { Array.prototype.forEach.call(document.querySelectorAll('details.buy[open], details.menu[open]'), function (d) { if (d !== except) d.open = false; }); }
  document.addEventListener('pointerdown', function (ev) { var d = ev.target.closest && ev.target.closest(MENU); closeBuy(d); }, true);
  document.addEventListener('toggle', function (ev) { var d = ev.target; if (d && d.matches && d.matches(MENU) && d.open) closeBuy(d); }, true);
  // picking an item closes its menu; a servings stepper and an ingredient's "Add to list" toggle keep it open (a fast
  // double tap must never fall through to the row underneath)
  document.addEventListener('click', function (ev) {
    var a = ev.target.closest && ev.target.closest('details.buy a, details.menu .menu-list a, details.menu .menu-list button');
    if (!a || a.closest('[data-serv], [data-scale], .meal-serv, [data-list-toggle]')) return;   // steppers and the list toggle keep it open
    var d = a.closest('details'); setTimeout(function () { d.open = false; }, 0);
  });
  // Android back / the back gesture closes an open menu instead of leaving the page (v3.5.1 A2). Chromium asks
  // close watchers first (native <dialog> sheets already get this); without CloseWatcher, back works as before.
  var buyWatch = null;
  document.addEventListener('toggle', function (ev) {
    var d = ev.target;
    if (!d || !d.matches || !d.matches(MENU) || typeof window.CloseWatcher !== 'function') return;
    if (d.open) {
      if (buyWatch) buyWatch.destroy();
      try { var w = buyWatch = new window.CloseWatcher(); w.onclose = function () { if (buyWatch === w) buyWatch = null; d.open = false; }; } catch (e) { buyWatch = null; }
    } else if (buyWatch && !document.querySelector('details.buy[open], details.menu[open]')) { buyWatch.destroy(); buyWatch = null; }
  }, true);
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') { var o = document.querySelector('details.buy[open], details.menu[open]'); if (o) { o.open = false; var sm2 = o.querySelector('summary'); if (sm2) sm2.focus(); } } });

  // ---- v3.8 collapsible sections (<details class="fold">): a link to something inside one opens it
  function openTo(hash) {
    if (!hash || hash.length < 2) return;
    var el; try { el = document.querySelector(hash); } catch (e) { return; }
    if (!el) return;
    var n = 0;
    for (var d = el.closest('details:not([open])'); d; d = d.parentElement && d.parentElement.closest('details:not([open])')) { d.open = true; n++; }
    if (n) el.scrollIntoView();
  }
  openTo(location.hash);
  // a menu low on the screen opens upwards, so the tab bar never covers it
  document.addEventListener('toggle', function (ev) {
    var d = ev.target;
    if (!d || !d.matches || !d.matches('details.menu') || !d.open) return;
    var r = d.getBoundingClientRect(), list = d.querySelector('.menu-list'), h = list ? list.offsetHeight : 0;
    d.classList.toggle('menu-up', r.bottom + h + 84 > window.innerHeight && r.top - h > 64);   // 84: the phone tab bar + a gap
  }, true);
  // printing a recipe card shows what the folds hold
  window.addEventListener('beforeprint', function () { Array.prototype.forEach.call(document.querySelectorAll('details.fold:not([open])'), function (d) { d.open = true; d.setAttribute('data-print-opened', ''); }); });
  window.addEventListener('afterprint', function () { Array.prototype.forEach.call(document.querySelectorAll('details[data-print-opened]'), function (d) { d.open = false; d.removeAttribute('data-print-opened'); }); });
  window.addEventListener('hashchange', function () { openTo(location.hash); });

  // (<option data-text-hi> follows the language: assets/js/lang.js)

  // ---- floating timer chip: a cook-mode timer the cook chose to keep running shows on every other page with Stop.
  var TKEY = 'rasoi.timers.v1', chipZone = null, chipTick = 0, buzzed = {};
  function kept() {
    var all; try { all = JSON.parse(localStorage.getItem(TKEY)) || {}; } catch (e) { all = {}; }
    var here = document.body.getAttribute('data-cook-slug'), out = [];
    Object.keys(all).forEach(function (slug) {
      var e = all[slug]; if (!e || !e._keep || slug === here) return;
      var ends = Object.keys(e).filter(function (k) { return k.charAt(0) !== '_' && e[k] && e[k].end; }).map(function (k) { return e[k].end; });
      if (!ends.length) return;
      out.push({ slug: slug, title: e._title || '', url: e._url || '', end: Math.min.apply(null, ends) });
    });
    return out;
  }
  function stopKept(slug) {
    var all; try { all = JSON.parse(localStorage.getItem(TKEY)) || {}; } catch (e) { all = {}; }
    delete all[slug];
    try { localStorage.setItem(TKEY, JSON.stringify(all)); } catch (e) { /* ignore */ }
    paintChips();
  }
  function mmss(sec) { sec = Math.max(0, Math.ceil(sec)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); }
  function paintChips() {
    var list = kept();
    if (!list.length) { if (chipZone) { chipZone.remove(); chipZone = null; } clearInterval(chipTick); chipTick = 0; return; }
    if (!chipZone) {
      chipZone = document.createElement('div'); chipZone.className = 'tchips'; chipZone.setAttribute('data-timer-chips', '');
      chipZone.setAttribute('role', 'status');
      document.body.appendChild(chipZone);
    }
    chipZone.textContent = '';
    list.forEach(function (k) {
      var left = (k.end - Date.now()) / 1000, done = left <= 0;
      var row = document.createElement('div'); row.className = 'tchip' + (done ? ' is-done' : ''); row.setAttribute('data-timer-chip', k.slug);
      var a = document.createElement('a'); a.href = k.url || '#'; a.className = 'tchip-go';
      a.textContent = '⏱ ' + (done ? R.t('toast.tdone') : mmss(left)) + ' · ' + k.title;
      var b = document.createElement('button'); b.type = 'button'; b.className = 'tchip-stop'; b.setAttribute('data-timer-chip-stop', k.slug);
      b.textContent = R.t('toast.tstop'); b.setAttribute('aria-label', R.t('toast.tstop') + ': ' + k.title);
      if (R.lang() === 'hi') { b.lang = 'hi'; }
      b.addEventListener('click', function () { stopKept(k.slug); });
      row.appendChild(a); row.appendChild(b); chipZone.appendChild(row);
      if (done && !buzzed[k.slug]) { buzzed[k.slug] = 1; try { if (navigator.vibrate) navigator.vibrate([300, 150, 300]); } catch (e) {} }
    });
    if (!chipTick) chipTick = setInterval(paintChips, 1000);
  }
  R.paintTimerChips = paintChips;
  window.addEventListener('storage', function (ev) { if (!ev.key || ev.key === TKEY) paintChips(); });

  /** Ask the service worker to keep pages for offline use (cook mode of an opened recipe, saved recipes). */
  R.warm = function (urls) {
    if (!('serviceWorker' in navigator) || !urls || !urls.length) return;
    navigator.serviceWorker.ready.then(function (reg) {
      if (reg.active) reg.active.postMessage({ type: 'warm', urls: urls });
    }).catch(function () {});
  };

  R.refreshCount = function () {
    var n = R.mergeList(R.List.items()).length;
    document.querySelectorAll('[data-list-count]').forEach(function (el) {
      el.textContent = n;
      el.hidden = n === 0;
      el.setAttribute('aria-label', n + ' items');
    });
  };

  R.paintSaved = function () {
    document.querySelectorAll('[data-save]').forEach(function (btn) {
      var on = R.Saved.has(btn.getAttribute('data-save'));
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      var label = btn.querySelector('[data-save-label]');
      if (label) { label.textContent = R.t(on ? 'save.on' : 'save.off'); if (R.lang() === 'hi') label.lang = 'hi'; else label.removeAttribute('lang'); }
    });
  };

  document.addEventListener('click', function (ev) {
    var btn = ev.target.closest('[data-save]');
    if (!btn) return;
    ev.preventDefault();
    var on = R.Saved.toggle(btn.getAttribute('data-save'));
    R.paintSaved();
    if (on && btn.getAttribute('data-warm')) R.warm(btn.getAttribute('data-warm').split(' '));   // saved = readable offline (U12)
    R.toast(R.t(on ? 'toast.saved' : 'toast.unsaved'));
    document.dispatchEvent(new CustomEvent('rasoi:saved'));
  });

  // Keep tabs in sync.
  window.addEventListener('storage', function () { R.refreshCount(); R.paintSaved(); });
  document.addEventListener('rasoi:lang', function () { R.paintSaved(); });

  // Page dictionary (only on pages that render JS text): R.t('key') in the current language.
  var dict = {};
  try { var d = document.getElementById('i18n-data'); if (d) dict = JSON.parse(d.textContent); } catch (e) { dict = {}; }
  R.lang = function () { return document.documentElement.getAttribute('data-lang') === 'hi' ? 'hi' : 'en'; };
  R.i18nPair = function (key) { return dict[key] || null; };
  R.t = function (key) { var p = dict[key]; return p ? p[R.lang() === 'hi' ? 1 : 0] : key; };
  /** R.fmt('{1} of {2}', a, b) */
  R.fmt = function (str) { var a = arguments; return String(str).replace(/\{(\d)\}/g, function (m, n) { return a[+n] === undefined ? '' : String(a[+n]); }); };
  /** An element whose text is in the page language; Hindi gets lang="hi" so it renders in the Devanagari face (B11). */
  R.el = function (tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) { el.textContent = text; if (R.lang() === 'hi' && /[\u0900-\u097F]/.test(text)) el.lang = 'hi'; }
    return el;
  };
  R.base = document.body.getAttribute('data-base') || '';

  // Print buttons (recipe card, list)
  document.addEventListener('click', function (ev) { if (ev.target.closest('[data-print]')) window.print(); });

  // Offline support: register the service worker (scope = app root).
  if ('serviceWorker' in navigator && document.body.getAttribute('data-sw') && location.protocol !== 'file:') {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register(document.body.getAttribute('data-sw'), { scope: R.base + '/' }).catch(function () { /* offline mode is optional */ });
    });
  }

  R.paintSaved();
  R.refreshCount();
  paintChips();
  // header avatar: the profile's initial
  if (R.Profile) { var pn = R.Profile.get().name; document.querySelectorAll('[data-profile-initial]').forEach(function (s) { s.textContent = pn ? pn.charAt(0).toUpperCase() : ''; s.hidden = !pn; }); }
})();
