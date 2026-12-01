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

  function h(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function render() {
    var data = R.List.data(), merged = R.mergeList(data.items);
    root.textContent = '';
    if (tools) tools.hidden = merged.length === 0;
    R.refreshCount();
    if (!merged.length) {
      root.appendChild(document.getElementById('tpl-empty').content.cloneNode(true));
      return;
    }
    var gotCount = merged.filter(function (m) { return data.got[m.key]; }).length;
    var summary = h('p', 'list-summary', merged.length + ' items · ' + gotCount + ' in the basket');
    summary.setAttribute('aria-live', 'polite');
    root.appendChild(summary);

    var ul = h('ul', 'shop-list');
    merged.forEach(function (m, idx) {
      var li = h('li', 'shop-item' + (data.got[m.key] ? ' is-got' : ''));
      var id = 'got-' + idx;
      var box = h('input', 'form-check-input');
      box.type = 'checkbox'; box.id = id; box.checked = !!data.got[m.key];
      box.addEventListener('change', function () { R.List.setGot(m.key, box.checked); render(); });
      var label = h('label', 'shop-label'); label.htmlFor = id;
      label.appendChild(h('span', 'ing-qty', m.qty === null ? 'as needed' : R.qtyText(m.qty, m.unit) + (m.plusExtra ? ' +' : '')));
      var nm = h('span', 'shop-name', m.name);
      nm.appendChild(h('span', 'shop-for', 'for ' + m.recipes.join(', ')));
      label.appendChild(nm);

      var buy = h('details', 'buy');
      var sum = h('summary');
      sum.innerHTML = ICON_BASKET; sum.appendChild(h('span', '', 'Buy'));
      sum.setAttribute('aria-label', 'Buy ' + m.name + ' online');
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
      del.type = 'button'; del.innerHTML = ICON_X; del.setAttribute('aria-label', 'Remove ' + m.name);
      del.addEventListener('click', function () { R.List.remove(m.ids); R.toast(m.name + ' removed'); render(); });

      li.appendChild(box); li.appendChild(label); li.appendChild(buy); li.appendChild(del);
      ul.appendChild(li);
    });
    root.appendChild(ul);

    // Recipes on the list
    var recipes = {};
    data.items.forEach(function (it) { recipes[it.recipeId] = { title: it.recipeTitle, slug: it.recipeSlug, servings: it.servings }; });
    var sec = h('section', 'list-recipes');
    sec.appendChild(h('h2', '', 'Recipes on this list'));
    var rl = h('ul', 'chip-list');
    Object.keys(recipes).forEach(function (rid) {
      var r = recipes[rid], li = h('li', 'chip');
      var a = h('a', '', r.title + (r.servings ? ' · serves ' + r.servings : ''));
      a.href = 'recipe.php?r=' + encodeURIComponent(r.slug) + (r.servings ? '&servings=' + encodeURIComponent(r.servings) : '');
      var x = h('button', 'chip-x'); x.type = 'button'; x.innerHTML = ICON_X;
      x.setAttribute('aria-label', 'Remove ' + r.title + ' from list');
      x.addEventListener('click', function () { R.List.removeRecipe(rid); R.toast(r.title + ' removed'); render(); });
      li.appendChild(a); li.appendChild(x); rl.appendChild(li);
    });
    sec.appendChild(rl);
    var clear = h('button', 'btn btn-quiet', 'Clear the whole list');
    clear.type = 'button';
    clear.addEventListener('click', function () {
      if (window.confirm('Clear every item from your shopping list?')) { R.List.clear(); render(); R.toast('List cleared'); }
    });
    sec.appendChild(clear);
    root.appendChild(sec);

    var share = document.querySelector('[data-share]');
    if (share) {
      var pending = merged.filter(function (m) { return !data.got[m.key]; });
      share.href = R.whatsappUrl(R.listText(pending.length ? pending : merged, document.title.split('·').pop().trim()));
    }
  }

  var printBtn = document.querySelector('[data-print]');
  if (printBtn) printBtn.addEventListener('click', function () { window.print(); });
  window.addEventListener('storage', render);
  render();
})();
