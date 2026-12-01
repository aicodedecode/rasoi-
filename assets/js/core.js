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

  return { formatQty: formatQty, scaleQty: scaleQty, unitLabel: unitLabel, qtyText: qtyText,
           storeLinks: storeLinks, mergeList: mergeList, listText: listText, whatsappUrl: whatsappUrl,
           Saved: Saved, List: List };
});
