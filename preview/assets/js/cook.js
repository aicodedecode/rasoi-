/* Cook mode: one screen at a time, progress, per-step timers, keyboard arrows, screen wake lock.
   Timers keep running between steps. Leaving cook mode (back, close, another page, a reload) STOPS them, unless
   the cook taps "Keep running in background": then each stores its end time in localStorage (rasoi.timers.v1,
   with _keep/_title/_url) and the floating timer chip (assets/js/app.js) shows it on every other page with Stop.
   A tab Android discards while you are in another app is not "leaving": its saved timers come back.
   A finished timer vibrates, beeps, shows a notification when allowed and is announced to screen readers.
   Without JS every step is simply listed. */
(function () {
  'use strict';
  var root = document.querySelector('[data-cook]');
  if (!root) return;
  root.classList.add('is-stepped');
  var R = window.Rasoi || {};
  var t = R.t || function (k) { return k; }, fmtS = R.fmt || function (s) { return s; };

  // Quantities follow ?servings= in the browser too, so a cached copy of this page is right offline.
  var recipe = null;
  try { recipe = JSON.parse(document.getElementById('recipe-data').textContent); } catch (e) { recipe = null; }
  var servings = parseInt(new URLSearchParams(location.search).get('servings'), 10);
  if (!(servings >= 1 && servings <= 50)) servings = recipe ? recipe.servings : 0;
  if (R.scaleIngredient && recipe) {
    var qs = root.querySelectorAll('[data-mise-qty]');
    recipe.ingredients.forEach(function (ing, i) {
      var sc = R.scaleIngredient(ing.qty, ing.unit, ing.name, recipe.servings, servings);
      if (qs[i]) R.setBi(qs[i], R.qtyText(sc.qty, sc.unit), R.qtyTextHi(sc.qty, sc.unit));
    });
    root.querySelectorAll('[data-step-text]').forEach(function (p) {
      var st = recipe.steps[parseInt(p.getAttribute('data-step-text'), 10)];
      if (st) R.setBi(p, R.scaleText(st.text, recipe.servings, servings), st.hi ? R.scaleText(st.hi, recipe.servings, servings) : null);
    });
    root.querySelectorAll('[data-cook-servings]').forEach(function (n) { n.textContent = servings; });
  }

  var screens = Array.prototype.slice.call(root.querySelectorAll('[data-screen]'));
  var last = screens.length - 1, steps = last - 1, cur = 0;
  var prev = root.querySelector('[data-cook-prev]'), next = root.querySelector('[data-cook-next]');
  var nextLabel = next.querySelector('[data-next-label]') || next;
  var pos = root.querySelector('[data-cook-pos]'), bar = root.querySelector('[data-progress]');
  var fill = root.querySelector('[data-progress-fill]'), pill = root.querySelector('[data-running-timers]');
  var live = root.querySelector('[data-timer-live]');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function hiLang(el) { if (R.lang && R.lang() === 'hi') el.lang = 'hi'; else el.removeAttribute('lang'); }
  function say(msg) { if (!live) return; live.textContent = ''; setTimeout(function () { live.textContent = msg; hiLang(live); }, 30); }

  function posText(i) { return i === 0 ? t('c.ready') : (i === last ? t('c.finished') : fmtS(t('c.step'), i, steps)); }
  function show(i, dir) {
    i = Math.max(0, Math.min(last, i));
    screens.forEach(function (s, n) { s.hidden = n !== i; s.classList.remove('enter-fwd', 'enter-back'); });
    var s = screens[i];
    if (!reduce && dir) { void s.offsetWidth; s.classList.add(dir > 0 ? 'enter-fwd' : 'enter-back'); }
    cur = i;
    prev.disabled = i === 0;
    next.hidden = i === last;
    nextLabel.textContent = t(i === 0 ? 'c.start' : (i === last - 1 ? 'c.finish' : 'c.next')); hiLang(nextLabel);
    pos.textContent = posText(i); hiLang(pos);
    var done = Math.min(i, steps);
    fill.style.width = (steps ? (done / steps) * 100 : 100) + '%';
    bar.setAttribute('aria-valuenow', String(done));
    bar.setAttribute('aria-valuetext', pos.textContent);
    var h = s.querySelector('h1, h2');
    if (h && dir) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
    window.scrollTo(0, 0);
    root.classList.toggle('is-finished', i === last);
    try { history.replaceState(null, '', location.search + '#step-' + i); } catch (e) {}
    tick();
    try { document.dispatchEvent(new CustomEvent('rasoi:cookstep', { detail: { index: i, text: stepText(i), moved: !!dir } })); } catch (e) {}
  }
  function stepText(i) {
    var s = screens[i], p = s && s.querySelector('.cook-text'), h = s && s.querySelector('h1, h2');
    var at = R.activeText;
    return ((h && i !== 0 && i !== last ? at(h) + '. ' : '') + (p ? at(p) : (h ? at(h) : ''))).trim();
  }

  prev.addEventListener('click', function () { show(cur - 1, -1); });
  next.addEventListener('click', function () { show(cur + 1, 1); });
  document.addEventListener('keydown', function (ev) {
    if (ev.target && ev.target.closest && ev.target.closest('input, textarea, select')) return;
    if (ev.key === 'ArrowRight') { show(cur + 1, 1); }
    if (ev.key === 'ArrowLeft') { show(cur - 1, -1); }
  });

  // ---------------- timers ----------------
  var KEY = 'rasoi.timers.v1', slug = recipe ? recipe.slug : location.pathname;
  function load() { try { var v = JSON.parse(localStorage.getItem(KEY)); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } }
  var keep = false, keepBtn = null;
  function store() {
    var all = load(), mine = {};
    timers.forEach(function (x) { if (x.running) mine[x.step] = { end: x.end }; else if (x.left > 0 && x.left < x.total) mine[x.step] = { left: x.left }; });
    if (Object.keys(mine).length) {
      if (keep) { mine._keep = true; mine._title = recipe ? (R.lang && R.lang() === 'hi' && recipe.hi ? recipe.hi : recipe.title) : document.title; mine._url = location.pathname + location.search.replace(/#.*$/, ''); }
      all[slug] = mine;
    } else delete all[slug];
    try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) { /* private mode: timers live for this page only */ }
  }
  var timers = [];
  root.querySelectorAll('[data-timer]').forEach(function (el) {
    var x = { el: el, total: parseInt(el.getAttribute('data-timer'), 10), left: 0, end: 0, running: false, step: el.getAttribute('data-step') };
    x.left = x.total;
    x.read = el.querySelector('[data-timer-read]');
    x.btn = el.querySelector('[data-timer-toggle]');
    x.done = el.querySelector('[data-timer-done]');
    x.btn.addEventListener('click', function () { x.running ? pause(x) : start(x); });
    el.querySelector('[data-timer-reset]').addEventListener('click', function () {
      x.running = false; x.left = x.total; x.done.hidden = true; el.classList.remove('is-done', 'is-running'); paint(x); store();
    });
    // Pill button: jump back to the step this timer belongs to (B21).
    x.chip = document.createElement('button');
    x.chip.type = 'button'; x.chip.className = 'timer-chip'; x.chip.hidden = true;
    x.chip.addEventListener('click', function () { show(parseInt(x.step, 10), parseInt(x.step, 10) > cur ? 1 : -1); });
    pill.appendChild(x.chip);
    timers.push(x);
  });
  // "Keep running in background": without it, leaving cook mode stops the timers (the user's bug: a timer that
  // carried on after the recipe was closed).
  if (timers.length) {
    keepBtn = document.createElement('button');
    keepBtn.type = 'button'; keepBtn.className = 'timer-keep'; keepBtn.hidden = true; keepBtn.setAttribute('data-timer-keep', '');
    keepBtn.setAttribute('aria-pressed', 'false');
    keepBtn.addEventListener('click', function () { keep = !keep; store(); paintKeep(); if (R.toast) R.toast(t(keep ? 'c.keepon' : 'c.keepoff')); });
    pill.parentNode.insertBefore(keepBtn, pill.nextSibling);
  }
  // v3.5.1: Android back / the back gesture while a timer runs (and is not kept) asks "keep running or stop?" first,
  // instead of the pagehide below silently stopping it. Chromium asks the page's close watchers before going back;
  // without CloseWatcher back works as before (stops the timer, as the Keep button explains).
  var backWatch = null, backSheet = null, leaving = false, backUrl = (root.querySelector('.cook-bar a[href]') || {}).href || '';
  function armBack() {
    var want = !leaving && !keep && typeof window.CloseWatcher === 'function' && !(backSheet && backSheet.open) &&
      timers.some(function (x) { return x.running; });
    if (want && !backWatch) {
      try { var w = backWatch = new window.CloseWatcher(); w.onclose = function () { if (backWatch === w) { backWatch = null; askBack(); } }; } catch (e) { backWatch = null; }
    } else if (!want && backWatch) { var o = backWatch; backWatch = null; try { o.destroy(); } catch (e) { /* gone */ } }
  }
  function leave() {
    leaving = true; armBack();
    if (backSheet && backSheet.open) backSheet.close();
    if (history.length > 1) history.back(); else if (backUrl) location.href = backUrl;
  }
  function askBack() {
    if (!backSheet) {
      backSheet = document.createElement('dialog');
      backSheet.className = 'sheet tback'; backSheet.setAttribute('aria-labelledby', 'tback-title'); backSheet.setAttribute('data-timer-back', '');
      backSheet.innerHTML = '<div class="sheet-head"><h2 id="tback-title" tabindex="-1" autofocus></h2></div><div class="sheet-body"><p class="tback-text"></p>' +
        '<div class="tback-actions"><button type="button" class="btn btn-ink" data-tback-keep></button><button type="button" class="btn btn-outline-ink" data-tback-stop></button>' +
        '<button type="button" class="btn btn-quiet" data-tback-stay></button></div></div>';
      document.body.appendChild(backSheet);
      backSheet.querySelector('[data-tback-keep]').addEventListener('click', function () { keep = true; store(); paintKeep(); if (R.toast) R.toast(t('c.keepon')); leave(); });
      backSheet.querySelector('[data-tback-stop]').addEventListener('click', function () { stopAll(); timers.forEach(paint); leave(); });
      backSheet.querySelector('[data-tback-stay]').addEventListener('click', function () { backSheet.close(); });
      backSheet.addEventListener('click', function (ev) { if (ev.target === backSheet) backSheet.close(); });
      backSheet.addEventListener('close', function () { armBack(); });   // "Stay" (or back again on the sheet): watch again
    }
    [['#tback-title', 'c.bk.title'], ['.tback-text', 'c.bk.text'], ['[data-tback-keep]', 'c.keep'], ['[data-tback-stop]', 'c.bk.stop'], ['[data-tback-stay]', 'c.bk.stay']].forEach(function (p) {
      var el = backSheet.querySelector(p[0]); el.textContent = t(p[1]); hiLang(el);
    });
    if (!backSheet.open) { if (typeof backSheet.showModal === 'function') backSheet.showModal(); else backSheet.setAttribute('open', ''); }
  }
  function paintKeep() {
    armBack();
    if (!keepBtn) return;
    var any = timers.some(function (x) { return x.running; });
    keepBtn.hidden = !any;
    keepBtn.setAttribute('aria-pressed', keep ? 'true' : 'false');
    keepBtn.textContent = t(keep ? 'c.keeping' : 'c.keep'); hiLang(keepBtn);
  }
  function stopAll() {
    timers.forEach(function (x) { if (x.running) { x.left = Math.max(0, (x.end - Date.now()) / 1000); x.running = false; x.el.classList.remove('is-running'); } });
    var all = load(); delete all[slug];
    try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) { /* ignore */ }
  }
  // Leaving the page: stop, unless kept. (A kept timer is already saved on every change; don't rewrite it here.)
  window.addEventListener('pagehide', function () { if (!keep) stopAll(); });
  window.addEventListener('pageshow', function (ev) { if (ev.persisted) { timers.forEach(paint); tick(); } });
  function fmt(sec) { sec = Math.max(0, Math.ceil(sec)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); }
  function start(x) {
    if (x.left <= 0) x.left = x.total;
    x.end = Date.now() + x.left * 1000; x.running = true; x.done.hidden = true;
    x.el.classList.remove('is-done'); x.el.classList.add('is-running');
    paint(x); store(); paintKeep(); unlockAudio(); askNotify();
    say(fmtS(t('c.tstarted'), x.step, fmt(x.left)));
  }
  function pause(x) {
    x.left = Math.max(0, (x.end - Date.now()) / 1000); x.running = false; x.el.classList.remove('is-running');
    paint(x); store(); paintKeep(); say(fmtS(t('c.tpaused'), x.step, fmt(x.left)));
  }
  function finish(x, away) {
    x.running = false; x.left = 0; x.el.classList.remove('is-running'); x.el.classList.add('is-done');
    x.done.hidden = false; paint(x); store();
    var msg = fmtS(t(away ? 'c.taway' : 'c.tfinished'), x.step);
    alarm(); say(msg); notify(msg);
    if (String(cur) !== x.step && R.toast) R.toast(msg);
  }
  function paint(x) {
    x.read.textContent = fmt(x.running ? (x.end - Date.now()) / 1000 : x.left);
    x.btn.textContent = t(x.running ? 'c.tpause' : (x.left < x.total && x.left > 0 ? 'c.tresume' : 'c.tstart')); hiLang(x.btn);
  }
  function tick() {
    var any = false;
    timers.forEach(function (x) {
      if (x.running && x.end - Date.now() <= 0) finish(x, false);
      if (x.running) paint(x);
      var showChip = x.running && String(cur) !== x.step;
      x.chip.hidden = !showChip;
      if (showChip) {
        any = true;
        var left = fmt((x.end - Date.now()) / 1000);
        x.chip.textContent = fmtS(t('c.pill'), x.step, left); hiLang(x.chip);
        x.chip.setAttribute('aria-label', fmtS(t('c.goto'), x.step, left));
      }
    });
    pill.hidden = !any;
    paintKeep();
  }

  timers.forEach(paint);
  // Voice cook mode (assets/js/ai.js) drives the same controls as the buttons.
  R.Cook = {
    next: function () { if (cur < last) show(cur + 1, 1); },
    back: function () { if (cur > 0) show(cur - 1, -1); },
    index: function () { return cur; },
    text: function () { return stepText(cur); },
    startTimer: function () {
      var x = timers.filter(function (y) { return y.step === String(cur); })[0];
      if (!x) return false;
      if (!x.running) start(x);
      return true;
    },
    stopTimer: function () {
      var any = false;
      timers.forEach(function (x) { if (x.running) { pause(x); any = true; } });
      return any;
    }
  };
  // Restore timers saved before a reload, a tab kill or a trip to a grocery app.
  (function restore() {
    var saved = load()[slug] || {};
    keep = !!saved._keep;
    timers.forEach(function (x) {
      var s = saved[x.step];
      if (!s) return;
      if (s.end) {
        if (s.end > Date.now()) { x.end = s.end; x.left = (s.end - Date.now()) / 1000; x.running = true; x.el.classList.add('is-running'); paint(x); }
        else finish(x, true);
      } else if (s.left > 0) { x.left = s.left; paint(x); }
    });
  })();
  setInterval(tick, 250);
  // A throttled background tab still gets here soon after it becomes visible again.
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') tick(); });

  // Notifications, only after the cook starts a timer (a user gesture) and only if they allow it.
  function askNotify() {
    try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); } catch (e) {}
  }
  function notify(msg) {
    try {
      if (!('Notification' in window) || Notification.permission !== 'granted') return;
      var opts = { body: msg, tag: 'rasoi-timer-' + slug, renotify: true, vibrate: [300, 150, 300], icon: (R.base || '') + '/assets/img/icon-192.png' };
      if (navigator.serviceWorker && navigator.serviceWorker.ready) {
        navigator.serviceWorker.getRegistration().then(function (reg) {
          if (reg && reg.showNotification) reg.showNotification(t('c.notify'), opts); else new Notification(t('c.notify'), opts);
        }).catch(function () { try { new Notification(t('c.notify'), opts); } catch (e) {} });
      } else { new Notification(t('c.notify'), opts); }
    } catch (e) { /* notifications are a bonus */ }
  }

  var ctx = null;
  function unlockAudio() { try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
  function alarm() {
    if (navigator.vibrate) { try { navigator.vibrate([300, 150, 300, 150, 300]); } catch (e) {} }
    if (!ctx) return;
    [0, 0.35, 0.7].forEach(function (d) {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = 880; o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0.0001, ctx.currentTime + d);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + d + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + d + 0.3);
      o.start(ctx.currentTime + d); o.stop(ctx.currentTime + d + 0.32);
    });
  }

  // Keep the screen on while cooking, where supported.
  function wake() { if ('wakeLock' in navigator && document.visibilityState === 'visible') navigator.wakeLock.request('screen').catch(function () {}); }
  document.addEventListener('visibilitychange', wake);
  wake();

  document.addEventListener('rasoi:lang', function () { show(cur, 0); timers.forEach(paint); paintKeep(); });
  document.body.setAttribute('data-cook-slug', slug);
  var m = /^#step-(\d+)$/.exec(location.hash);
  show(m ? parseInt(m[1], 10) : 0, 0);
})();
