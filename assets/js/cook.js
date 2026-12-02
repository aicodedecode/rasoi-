/* Cook mode: one screen at a time, progress, per-step timers that keep running between steps,
   keyboard arrows, screen wake lock. Without JS every step is simply listed. */
(function () {
  'use strict';
  var root = document.querySelector('[data-cook]');
  if (!root) return;
  root.classList.add('is-stepped');

  // Quantities follow ?servings= in the browser too, so a cached copy of this page is right offline.
  var R = window.Rasoi, recipe = null;
  try { recipe = JSON.parse(document.getElementById('recipe-data').textContent); } catch (e) { recipe = null; }
  var servings = parseInt(new URLSearchParams(location.search).get('servings'), 10);
  if (!(servings >= 1 && servings <= 50)) servings = recipe ? recipe.servings : 0;
  if (R && recipe) {
    var qs = root.querySelectorAll('[data-mise-qty]');
    recipe.ingredients.forEach(function (ing, i) {
      var sc = R.scaleIngredient(ing.qty, ing.unit, ing.name, recipe.servings, servings);
      if (qs[i]) qs[i].textContent = R.qtyText(sc.qty, sc.unit);
    });
    root.querySelectorAll('[data-step-text]').forEach(function (p) {
      var st = recipe.steps[parseInt(p.getAttribute('data-step-text'), 10)];
      if (st) p.textContent = R.scaleText(st.text, recipe.servings, servings);
    });
    root.querySelectorAll('[data-cook-servings]').forEach(function (n) { n.textContent = servings; });
  }
  var screens = Array.prototype.slice.call(root.querySelectorAll('[data-screen]'));
  var last = screens.length - 1, steps = last - 1, cur = 0;
  var prev = root.querySelector('[data-cook-prev]'), next = root.querySelector('[data-cook-next]');
  var pos = root.querySelector('[data-cook-pos]'), bar = root.querySelector('[data-progress]');
  var fill = root.querySelector('[data-progress-fill]'), pill = root.querySelector('[data-running-timers]');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var nextLabel = next.innerHTML.replace('Start', '%');

  function show(i, dir) {
    i = Math.max(0, Math.min(last, i));
    screens.forEach(function (s, n) {
      s.hidden = n !== i;
      s.classList.remove('enter-fwd', 'enter-back');
    });
    var s = screens[i];
    if (!reduce && dir) { void s.offsetWidth; s.classList.add(dir > 0 ? 'enter-fwd' : 'enter-back'); }
    cur = i;
    prev.disabled = i === 0;
    next.hidden = i === last;
    next.innerHTML = nextLabel.replace('%', i === 0 ? 'Start cooking' : (i === last - 1 ? 'Finish' : 'Next step'));
    pos.textContent = i === 0 ? 'Get ready' : (i === last ? 'Finished' : 'Step ' + i + ' of ' + steps);
    var done = Math.min(i, steps);
    fill.style.width = (steps ? (done / steps) * 100 : 100) + '%';
    bar.setAttribute('aria-valuenow', String(done));
    bar.setAttribute('aria-valuetext', pos.textContent);
    var h = s.querySelector('h1, h2');
    if (h && dir) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
    window.scrollTo(0, 0);
    if (i === last) root.classList.add('is-finished'); else root.classList.remove('is-finished');
    try { history.replaceState(null, '', '#step-' + i); } catch (e) {}
  }

  prev.addEventListener('click', function () { show(cur - 1, -1); });
  next.addEventListener('click', function () { show(cur + 1, 1); });
  document.addEventListener('keydown', function (ev) {
    if (ev.target && ev.target.closest && ev.target.closest('input, textarea, select')) return;
    if (ev.key === 'ArrowRight') { show(cur + 1, 1); }
    if (ev.key === 'ArrowLeft') { show(cur - 1, -1); }
  });

  // ---------------- timers ----------------
  var timers = [];
  root.querySelectorAll('[data-timer]').forEach(function (el) {
    var t = { el: el, total: parseInt(el.getAttribute('data-timer'), 10), left: 0, end: 0, running: false, step: el.getAttribute('data-step') };
    t.left = t.total;
    t.read = el.querySelector('[data-timer-read]');
    t.btn = el.querySelector('[data-timer-toggle]');
    t.done = el.querySelector('[data-timer-done]');
    t.btn.addEventListener('click', function () { t.running ? pause(t) : start(t); });
    el.querySelector('[data-timer-reset]').addEventListener('click', function () { t.running = false; t.left = t.total; t.done.hidden = true; el.classList.remove('is-done', 'is-running'); paint(t); });
    timers.push(t);
  });
  function fmt(sec) { sec = Math.max(0, Math.ceil(sec)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); }
  function start(t) { if (t.left <= 0) t.left = t.total; t.end = Date.now() + t.left * 1000; t.running = true; t.done.hidden = true; t.el.classList.remove('is-done'); t.el.classList.add('is-running'); paint(t); unlockAudio(); }
  function pause(t) { t.left = Math.max(0, (t.end - Date.now()) / 1000); t.running = false; t.el.classList.remove('is-running'); paint(t); }
  function paint(t) {
    t.read.textContent = fmt(t.running ? (t.end - Date.now()) / 1000 : t.left);
    t.btn.textContent = t.running ? 'Pause' : (t.left < t.total && t.left > 0 ? 'Resume' : 'Start timer');
  }
  function tick() {
    var others = [];
    timers.forEach(function (t) {
      if (!t.running) return;
      var left = (t.end - Date.now()) / 1000;
      if (left <= 0) {
        t.running = false; t.left = 0; t.el.classList.remove('is-running'); t.el.classList.add('is-done');
        t.done.hidden = false; alarm(); paint(t);
        if (String(cur) !== t.step && window.Rasoi) window.Rasoi.toast('Step ' + t.step + ' timer is done');
        return;
      }
      paint(t);
      if (String(cur) !== t.step) others.push('Step ' + t.step + ' · ' + fmt(left));
    });
    pill.hidden = others.length === 0;
    pill.textContent = others.join('  ');
  }
  setInterval(tick, 250);

  var ctx = null;
  function unlockAudio() { try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
  function alarm() {
    if (navigator.vibrate) navigator.vibrate([300, 150, 300]);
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
  var lock = null;
  function wake() { if ('wakeLock' in navigator && document.visibilityState === 'visible') navigator.wakeLock.request('screen').then(function (l) { lock = l; }).catch(function () {}); }
  document.addEventListener('visibilitychange', wake);
  wake();

  var m = /^#step-(\d+)$/.exec(location.hash);
  show(m ? parseInt(m[1], 10) : 0, 0);
})();
