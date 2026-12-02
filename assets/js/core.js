/* Rasoi core: pure helpers + localStorage stores. No DOM. Mirrors includes/helpers.php.
   Works as a browser global (window.Rasoi) and as a CommonJS module for tests. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) { module.exports = api; } else { root.Rasoi = api; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var FRACTIONS = [['0', 0], ['¼', 0.25], ['⅓', 1 / 3], ['½', 0.5], ['⅔', 2 / 3], ['¾', 0.75], ['1', 1]];

  function formatQty(q) {
    if (q === null || q === undefined || isNaN(q)) return '';
    q = Number(q);
    if (q >= 20) return String(Math.round(q));
    var whole = Math.floor(q), frac = q - whole, best = '0', bestDist = 2;
    FRACTIONS.forEach(function (f) {
      var d = Math.abs(frac - f[1]);
      if (d < bestDist - 1e-9) { bestDist = d; best = f[0]; }
    });
    if (best === '1') return String(whole + 1);
    if (best === '0') return whole === 0 ? '¼' : String(whole);
    return (whole > 0 ? String(whole) : '') + best;
  }

  // PHP round() rounds half away from zero; Math.round rounds half up. Same for positive numbers.
  function scaleQty(q, from, to) {
    if (q === null || q === undefined) return null;
    if (!(from > 0) || !(to > 0)) return q;
    var v = q * to / from;
    if (v >= 100) return Math.round(v / 5) * 5;
    if (v >= 10) return Math.round(v);
    return Math.max(Math.round(v * 4) / 4, 0.25);
  }

  var PLURAL = { cup: 'cups', bunch: 'bunches', sprig: 'sprigs', pinch: 'pinches', inch: 'inches' };
  function unitLabel(unit, qty) {
    unit = unit || '';
    return (qty !== null && qty > 1 && PLURAL[unit]) ? PLURAL[unit] : unit;
  }

  function qtyText(qty, unit) {
    var s = (formatQty(qty) + ' ' + unitLabel(unit, qty)).trim();
    return s === '' ? 'to taste' : s;
  }

  // Same output as PHP urlencode() / rawurlencode().
  function phpUrlencode(s) {
    return rawUrlencode(s).replace(/%20/g, '+');
  }
  function rawUrlencode(s) {
    return encodeURIComponent(String(s)).replace(/[!'()*~]/g, function (c) {
      return '%' + c.charCodeAt(0).toString(16).toUpperCase();
    });
  }

  function storeLinks(term) {
    var q = phpUrlencode(term);
    return [
      { id: 'blinkit', name: 'Blinkit', url: 'https://blinkit.com/s/?q=' + q },
      { id: 'zepto', name: 'Zepto', url: 'https://www.zepto.com/search?query=' + q },
      { id: 'bigbasket', name: 'BigBasket', url: 'https://www.bigbasket.com/ps/?q=' + q },
      { id: 'amazon', name: 'Amazon India', url: 'https://www.amazon.in/s?k=' + q },
      { id: 'jiomart', name: 'JioMart', url: 'https://www.jiomart.com/search/' + rawUrlencode(term) }
    ];
  }

  function norm(s) { return String(s || '').trim().toLowerCase().replace(/\s+/g, ' '); }

  /** Merge list items with the same ingredient name + unit. */
  function mergeList(items) {
    var map = {}, order = [];
    (items || []).forEach(function (it) {
      var key = norm(it.name) + '|' + norm(it.unit);
      var m = map[key];
      if (!m) {
        m = map[key] = { key: key, name: String(it.name).trim(), unit: it.unit || '', qty: null, plusExtra: false,
                         recipes: [], ids: [], search: it.search || it.name };
        order.push(key);
      }
      if (it.qty === null || it.qty === undefined) {
        if (m.qty !== null) m.plusExtra = true; else m.unknown = true;
      } else {
        if (m.unknown) { m.plusExtra = true; m.unknown = false; }
        m.qty = Math.round(((m.qty || 0) + Number(it.qty)) * 100) / 100;
      }
      if (it.recipeTitle && m.recipes.indexOf(it.recipeTitle) === -1) m.recipes.push(it.recipeTitle);
      m.ids.push(it.id);
    });
    return order.map(function (k) { return map[k]; });
  }

  function listText(merged, appName) {
    var lines = ['Shopping list' + (appName ? ' (' + appName + ')' : '') + ':'];
    merged.forEach(function (m) {
      var q = m.qty === null ? '' : qtyText(m.qty, m.unit) + ' ';
      lines.push('• ' + q + m.name + (m.qty === null ? ' (as needed)' : '') + (m.plusExtra ? ' + extra' : ''));
    });
    return lines.join('\n');
  }

  function whatsappUrl(text) { return 'https://wa.me/?text=' + encodeURIComponent(text); }

  // ---------- storage (fails soft: private mode / blocked storage) ----------
  function read(key, fallback) {
    try { var v = JSON.parse(localStorage.getItem(key)); return v === null ? fallback : v; } catch (e) { return fallback; }
  }
  function write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
  }

  var FAV_KEY = 'rasoi.saved.v1', LIST_KEY = 'rasoi.list.v1';
  var Saved = {
    all: function () { var v = read(FAV_KEY, []); return Array.isArray(v) ? v.map(Number) : []; },
    has: function (id) { return Saved.all().indexOf(Number(id)) !== -1; },
    toggle: function (id) {
      id = Number(id); var s = Saved.all(), i = s.indexOf(id);
      if (i === -1) s.push(id); else s.splice(i, 1);
      write(FAV_KEY, s); return i === -1;
    }
  };
  var List = {
    data: function () {
      var d = read(LIST_KEY, null);
      if (!d || !Array.isArray(d.items)) d = { items: [], got: {} };
      if (!d.got || typeof d.got !== 'object') d.got = {};
      return d;
    },
    save: function (d) { return write(LIST_KEY, d); },
    items: function () { return List.data().items; },
    has: function (id) { return List.items().some(function (x) { return x.id === id; }); },
    upsert: function (item) {
      var d = List.data(), i = d.items.findIndex(function (x) { return x.id === item.id; });
      if (i === -1) d.items.push(item); else d.items[i] = item;
      List.save(d);
    },
    remove: function (ids) {
      var d = List.data();
      d.items = d.items.filter(function (x) { return ids.indexOf(x.id) === -1; });
      List.save(d);
    },
    removeRecipe: function (recipeId) {
      var d = List.data();
      d.items = d.items.filter(function (x) { return Number(x.recipeId) !== Number(recipeId); });
      List.save(d);
    },
    setGot: function (key, val) { var d = List.data(); if (val) d.got[key] = 1; else delete d.got[key]; List.save(d); },
    clear: function () { List.save({ items: [], got: {} }); }
  };

  /** Replace every planner-generated item (ids starting "p:") with a fresh set. */
  List.replacePlan = function (items) {
    var d = List.data();
    d.items = d.items.filter(function (x) { return String(x.id).indexOf('p:') !== 0; }).concat(items);
    List.save(d);
  };

  // ---------- pantry matcher ----------
  function normKey(s) { return norm(s).replace(/[^a-z\u0900-\u097f -]/g, '').trim(); }

  /** Map typed text to a known ingredient key: exact, Hindi name, then best partial match (most used first). */
  function matchKey(typed, keyCounts, hiMap) {
    var t = normKey(typed);
    if (!t) return null;
    var keys = Object.keys(keyCounts || {});
    if (keys.indexOf(t) !== -1) return t;
    var sing = t.replace(/ies$/, 'y').replace(/(?:es|s)$/, '');
    if (keys.indexOf(sing) !== -1) return sing;
    for (var k in (hiMap || {})) { if (norm(hiMap[k]) === t) return k; }
    var best = null, bestN = -1;
    keys.forEach(function (k) {
      if ((k.indexOf(t) !== -1 || (sing.length > 2 && k.indexOf(sing) !== -1)) && keyCounts[k] > bestN) { best = k; bestN = keyCounts[k]; }
    });
    return best;
  }

  /**
   * Rank recipes by the share of their (non-staple) ingredients the cook already has.
   * recipes: [{id, diet, time, ing: [[id, name, qty, unit, search, key], ...]}]
   * opts: {basics: bool, staples: [keys], vegOnly: bool}
   * Returns [{recipe, pct, have: [keys], missing: [ing rows]}] best first; recipes with no match are left out.
   */
  function pantryMatch(recipes, have, opts) {
    opts = opts || {};
    var haveSet = {}, staple = {};
    (have || []).forEach(function (k) { haveSet[k] = 1; });
    (opts.staples || []).forEach(function (k) { staple[k] = 1; });
    var out = [];
    (recipes || []).forEach(function (r) {
      if (opts.vegOnly && r.diet !== 'veg') return;
      var seen = {}, need = [], got = [], missing = [];
      r.ing.forEach(function (row) {
        var k = row[5];
        if (seen[k]) return;
        seen[k] = 1;
        if (k === 'water' || (opts.basics && staple[k])) return;
        need.push(k);
        if (haveSet[k]) got.push(k); else missing.push(row);
      });
      if (!got.length || !need.length) return;
      out.push({ recipe: r, pct: Math.round(got.length * 100 / need.length), have: got, missing: missing });
    });
    out.sort(function (a, b) {
      return b.pct - a.pct || a.missing.length - b.missing.length || (a.recipe.time || 0) - (b.recipe.time || 0) || a.recipe.id - b.recipe.id;
    });
    return out;
  }

  // ---------- weekly planner ----------
  var PLAN_KEY = 'rasoi.plan.v1', MEALS = ['breakfast', 'lunch', 'dinner'];
  var Plan = {
    data: function () {
      var d = read(PLAN_KEY, null);
      if (!d || typeof d.slots !== 'object' || d.slots === null) d = { slots: {} };
      return d;
    },
    slot: function (day, meal) { return Plan.data().slots[day + ':' + meal] || []; },
    add: function (day, meal, id, servings) {
      day = Number(day); if (!(day >= 0 && day <= 6) || MEALS.indexOf(meal) === -1) return false;
      var d = Plan.data(), k = day + ':' + meal;
      (d.slots[k] = d.slots[k] || []).push({ id: Number(id), servings: Math.max(1, Math.min(50, Number(servings) || 1)) });
      return write(PLAN_KEY, d);
    },
    setServings: function (day, meal, idx, servings) {
      var d = Plan.data(), s = d.slots[day + ':' + meal];
      if (s && s[idx]) { s[idx].servings = Math.max(1, Math.min(50, Number(servings) || 1)); write(PLAN_KEY, d); }
    },
    remove: function (day, meal, idx) {
      var d = Plan.data(), s = d.slots[day + ':' + meal];
      if (s) { s.splice(idx, 1); if (!s.length) delete d.slots[day + ':' + meal]; write(PLAN_KEY, d); }
    },
    count: function () { var n = 0, s = Plan.data().slots; for (var k in s) n += s[k].length; return n; },
    clear: function () { write(PLAN_KEY, { slots: {} }); }
  };

  /** Turn the week plan into shopping-list items, scaled per entry. Same recipe twice = summed by mergeList. */
  function planToListItems(plan, byId) {
    var items = [];
    Object.keys(plan.slots || {}).sort().forEach(function (slot) {
      (plan.slots[slot] || []).forEach(function (entry, n) {
        var r = byId[entry.id];
        if (!r) return;
        r.ing.forEach(function (row) {
          if (row[5] === 'water') return;
          items.push({ id: 'p:' + slot + ':' + n + ':' + row[0], recipeId: r.id, recipeTitle: r.title, recipeSlug: r.slug, recipeUrl: r.url,
                       name: row[1], qty: scaleQty(row[2], r.servings, entry.servings), unit: row[3], search: row[4], servings: entry.servings });
        });
      });
    });
    return items;
  }

  return { formatQty: formatQty, scaleQty: scaleQty, unitLabel: unitLabel, qtyText: qtyText,
           storeLinks: storeLinks, mergeList: mergeList, listText: listText, whatsappUrl: whatsappUrl,
           matchKey: matchKey, pantryMatch: pantryMatch, planToListItems: planToListItems, MEALS: MEALS,
           Saved: Saved, List: List, Plan: Plan };
});
