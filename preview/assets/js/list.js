/* Shopping list page: merged view from localStorage, buy links, got-it ticks, share + print.
   All user/recipe text is inserted with textContent — never innerHTML. */
(function () {
  'use strict';
  var R = window.Rasoi, root = document.querySelector('[data-list-root]');
  if (!R || !root) return;
  var tools = document.querySelector('[data-list-tools]');
  var ICON_EXT = '<svg class="icon" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.5 5H19v5.5M19 5l-8 8"/><path d="M17 13.5V18a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h4.5"/></svg>';
  var ICON_X = '<svg class="icon" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
  var ICON_BASKET = '<svg class="icon" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10h16l-1.6 8.3a2 2 0 0 1-2 1.7H7.6a2 2 0 0 1-2-1.7Z"/><path d="m8.5 10 3-5.5M15.5 10l-3-5.5M9.5 14v2.5M14.5 14v2.5"/></svg>';

  var h = R.el, t = R.t, fmt = R.fmt;
  // v3.7: the planner's "Add week to shopping list" leaves a note saying what it added and what the Kitchen covered
  try {
    var flash = JSON.parse(sessionStorage.getItem('rasoi.flash') || 'null');
    sessionStorage.removeItem('rasoi.flash');
    if (flash && /^l\.week(added|kitchen)$/.test(flash.k) && Array.isArray(flash.a)) setTimeout(function () { R.toast(fmt(t(flash.k), Number(flash.a[0]) || 0, Number(flash.a[1]) || 0)); }, 60);
  } catch (e) { /* private mode */ }

  function render() {
    var data = R.List.data(), merged = R.mergeList(data.items);
    root.textContent = '';
    if (tools) tools.hidden = merged.length === 0;
    R.refreshCount();
    if (!merged.length) {
      root.appendChild(document.getElementById('tpl-empty').content.cloneNode(true));
      var sm = document.querySelector('[data-list-summary]'); if (sm) sm.hidden = true;
      return;
    }
    var isGot = function (m) { return R.isGot(m, data.got); };
    var gotCount = merged.filter(isGot).length;
    // One live region that stays put, so screen readers hear each change.
    var summary = document.querySelector('[data-list-summary]');
    if (!summary) { summary = h('p', 'list-summary'); summary.setAttribute('data-list-summary', ''); summary.setAttribute('aria-live', 'polite'); root.parentNode.insertBefore(summary, root); }
    summary.hidden = false;
    summary.textContent = fmt(t('l.summary'), merged.length, gotCount);

    var ul = h('ul', 'shop-list');
    merged.forEach(function (m, idx) {
      var got = isGot(m);
      var li = h('li', 'shop-item' + (got ? ' is-got' : ''));
      var id = 'got-' + idx;
      var box = h('input', 'form-check-input');
      box.type = 'checkbox'; box.id = id; box.checked = got;
      var hi = R.lang() === 'hi', name = hi && m.hi ? m.hi : m.name;
      box.setAttribute('aria-label', t('l.got') + ': ' + name);
      box.addEventListener('change', function () { R.List.setGot(m.key, box.checked, m.base); render(); });
      var label = h('label', 'shop-label'); label.htmlFor = id;
      label.appendChild(h('span', 'ing-qty', m.qty === null ? t('l.asneeded') : (hi ? R.qtyTextHi(m.qty, m.unit) : R.qtyText(m.qty, m.unit)) + (m.plusExtra ? ' +' : '')));
      var nm = h('span', 'shop-name'); nm.lang = hi && m.hi ? 'hi' : 'en'; nm.textContent = name;
      nm.appendChild(h('span', 'shop-for', fmt(t('l.for'), (hi ? m.recipesHi || m.recipes : m.recipes).join(', '))));
      label.appendChild(nm);

      var buy = h('details', 'buy');
      var sum = h('summary');
      sum.innerHTML = ICON_BASKET; sum.appendChild(h('span', '', t('r.buy')));
      sum.setAttribute('aria-label', fmt(t('buy.aria'), name));
      buy.appendChild(sum);
      var menu = h('ul', 'buy-menu');
      R.storeLinks(m.search || m.name).forEach(function (s) {
        var a = h('a', 'store store-' + s.id, s.name);
        a.href = s.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
        a.insertAdjacentHTML('beforeend', ICON_EXT);
        var mli = h('li'); mli.appendChild(a); menu.appendChild(mli);
      });
      buy.appendChild(menu);

      var del = h('button', 'icon-btn icon-btn-sm');
      del.type = 'button'; del.innerHTML = ICON_X; del.setAttribute('aria-label', fmt(t('x.remove'), name));
      del.addEventListener('click', function () { deleting(function () { R.List.remove(m.ids); }, name); });

      li.appendChild(box); li.appendChild(label); li.appendChild(buy); li.appendChild(del);
      ul.appendChild(li);
    });
    root.appendChild(ul);

    // Recipes on the list: servings summed over planner meals (B8)
    var sec = h('section', 'list-recipes');
    sec.appendChild(h('h2', '', t('l.recipes')));
    var rl = h('ul', 'chip-list');
    R.listRecipes(data.items).forEach(function (r) {
      var rid = r.recipeId, li = h('li', 'chip');
      var a = h('a', '', r.title + (r.servings ? ' · ' + fmt(t('l.serves'), r.servings) : '') + (r.meals > 1 ? ' · ' + fmt(t('l.meals'), r.meals) : ''));
      var href = r.url || (R.base + '/recipe.php?r=' + encodeURIComponent(r.slug));
      var per = r.meals > 1 ? 0 : r.servings;
      a.href = href + (per ? (href.indexOf('?') === -1 ? '?' : '&') + 'servings=' + encodeURIComponent(per) : '');
      var x = h('button', 'chip-x'); x.type = 'button'; x.innerHTML = ICON_X;
      x.setAttribute('aria-label', fmt(t('x.removelist'), r.title));
      x.addEventListener('click', function () { deleting(function () { R.List.removeRecipe(rid); }, r.title); });
      li.appendChild(a); li.appendChild(x); rl.appendChild(li);
    });
    sec.appendChild(rl);
    var clear = h('button', 'btn btn-quiet', t('l.clear'));
    clear.type = 'button';
    clear.addEventListener('click', function () {
      // Clear at once with Undo, not a confirm box (QA C1).
      var snap = R.List.data();
      R.List.clear(); render(); R.refreshCount();
      R.snack(t('toast.listcleared'), t('toast.undo'), function () { R.List.save(snap); render(); R.refreshCount(); R.toast(t('toast.undone')); });
    });
    sec.appendChild(clear);
    root.appendChild(sec);

    var share = document.querySelector('[data-share]');
    if (share) {
      var pending = merged.filter(function (m) { return !isGot(m); });
      share.href = R.whatsappUrl(R.listText(pending.length ? pending : merged, document.title.split('·').pop().trim(), R.lang()));
    }
  }

  /** Delete now, offer Undo in one shared snackbar (QA C1: no stacking toasts, no confirm overlays). */
  function deleting(fn, name) {
    if (R.tooSoon(root, 350)) return;
    var snap = R.List.data();
    fn(); render(); R.refreshCount();
    R.undoable('list', fmt(t('toast.delone'), name), t('toast.delmany'), function () { R.List.save(snap); render(); R.refreshCount(); });
  }

  window.addEventListener('storage', render);
  document.addEventListener('rasoi:lang', render);
  render();
})();
