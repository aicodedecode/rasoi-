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
    if (q === 0) return '0';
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

  // Snap to what a cook measures: whole numbers, or a whole plus ¼ ⅓ ½ ⅔ ¾ (never a ¼ that should be ⅓).
  var SNAPS = [0, 0.25, 1 / 3, 0.5, 2 / 3, 0.75, 1];
  function snap(v) {
    if (v >= 100) return Math.round(v / 5) * 5;
    if (v >= 10) return Math.round(v);
    var whole = Math.floor(v), frac = v - whole, best = 0, d = 2;
    SNAPS.forEach(function (f) { var x = Math.abs(frac - f); if (x < d - 1e-9) { d = x; best = f; } });
    return whole + best;
  }

  // PHP round() rounds half away from zero; Math.round rounds half up. Same for positive numbers.
  function scaleQty(q, from, to) {
    if (q === null || q === undefined) return null;
    if (!(from > 0) || !(to > 0) || from === to) return q;
    return Math.max(snap(q * to / from), 0.25);
  }

  // Things you count, not measure: never "¼ cardamom" or "1¼ pinches".
  var WHOLE_UNITS = /^(pinch|pinches|sprigs?|cloves?|pcs|pieces?|sticks?|slices?)$/;
  var WHOLE_NAMES = /cardamom|elaichi|\bcloves?\b|laung|bay lea|tej patta|star anise|dried red chill|whole red chill|peppercorn|\beggs?\b|tea bag|green chill|kokum|cinnamon stick|bread slice|\bpav\b/i;
  function isWhole(unit, name) { return WHOLE_UNITS.test(unit || '') || (!unit && WHOLE_NAMES.test(name || '')); }

  /** Scale one ingredient: {qty, unit}. Small spoon amounts step down (cup → tbsp → tsp → pinch) instead of sticking at ¼. */
  function scaleIngredient(q, unit, name, from, to) {
    unit = unit || '';
    if (q === null || q === undefined) return { qty: null, unit: unit };
    if (!(from > 0) || !(to > 0) || from === to) return { qty: q, unit: unit };
    var v = q * to / from;
    if (isWhole(unit, name)) return { qty: Math.max(1, Math.round(v)), unit: unit };
    if (unit === 'cup' && v < 0.25) { v *= 16; unit = 'tbsp'; }
    if (unit === 'tbsp' && v < 0.25) { v *= 3; unit = 'tsp'; }
    if (unit === 'tsp' && v < 0.2) return { qty: Math.max(1, Math.round(v * 16)), unit: 'pinch' };
    return { qty: Math.max(snap(v), 0.25), unit: unit };
  }

  /** Scale measured amounts written in step text ("1 tsp chilli", "½–1 cup water"); times and counts stay. */
  var GLYPH = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };
  var NUM = '(?:\\d+(?:\\.\\d+)?\\s?[¼½¾⅓⅔]?|[¼½¾⅓⅔])';
  var TEXT_RE = new RegExp('(' + NUM + ')(?:(\\s?(?:–|-|to|से)\\s?)(' + NUM + '))?(\\s)(tsp|tbsp|cups?|g|kg|ml|l|litres?|liters?|(?:छोटा|छोटे|छोटी|बड़ा|बड़े|बड़ी)\\s?चम्मच|कप|ग्राम|किलो|मिली|लीटर)(?![A-Za-z\\u0900-\\u097F])', 'g');
  function parseNum(s) {
    s = s.replace(/\s/g, '');
    var m = /^(\d+(?:\.\d+)?)?([¼½¾⅓⅔])?$/.exec(s);
    return (m[1] ? parseFloat(m[1]) : 0) + (m[2] ? GLYPH[m[2]] : 0);
  }
  function scaleText(text, from, to) {
    text = String(text || '');
    if (!(from > 0) || !(to > 0) || from === to) return text;
    return text.replace(TEXT_RE, function (all, a, sep, b, sp, unit) {
      var x = scaleQty(parseNum(a), from, to), y = b ? scaleQty(parseNum(b), from, to) : null;
      var top = y === null ? x : y;
      if (/^cups?$/.test(unit)) unit = top > 1 ? 'cups' : 'cup';
      else { var spn = /^(छोट|बड़)[ाेी](\s?)चम्मच$/.exec(unit); if (spn) unit = spn[1] + (top > 1 ? 'े' : 'ा') + spn[2] + 'चम्मच'; }
      return formatQty(x) + (b ? sep + formatQty(y) : '') + sp + unit;
    });
  }

  var PLURAL = { cup: 'cups', bunch: 'bunches', sprig: 'sprigs', pinch: 'pinches', inch: 'inches' };
  function unitLabel(unit, qty) {
    unit = unit || '';
    return (qty !== null && qty > 1 && PLURAL[unit] && formatQty(qty) !== '1') ? PLURAL[unit] : unit;
  }

  function qtyText(qty, unit) {
    var s = (formatQty(qty) + ' ' + unitLabel(unit, qty)).trim();
    return s === '' ? 'to taste' : s;
  }

  // Hindi unit words (mirrors unit_label_hi() in includes/helpers.php).
  var UNIT_HI = { tsp: ['छोटा चम्मच', 'छोटे चम्मच'], tbsp: ['बड़ा चम्मच', 'बड़े चम्मच'], cup: ['कप', 'कप'], cups: ['कप', 'कप'], pinch: ['चुटकी', 'चुटकी'],
                  inch: ['इंच', 'इंच'], g: ['ग्राम', 'ग्राम'], kg: ['किलो', 'किलो'], ml: ['मिली', 'मिली'], l: ['लीटर', 'लीटर'],
                  clove: ['कली', 'कलियाँ'], cloves: ['कली', 'कलियाँ'], sprig: ['डंठल', 'डंठल'], bunch: ['गड्डी', 'गड्डी'],
                  'lemon-size': ['नींबू जितनी', 'नींबू जितनी'], 'small ball': ['छोटी गोली', 'छोटी गोली'], pcs: ['नग', 'नग'] };
  function unitLabelHi(unit, qty) {
    unit = unit || '';
    var many = qty !== null && qty !== undefined && qty > 1 && formatQty(qty) !== '1';
    return UNIT_HI[unit] ? UNIT_HI[unit][many ? 1 : 0] : unit;
  }
  function qtyTextHi(qty, unit) {
    var s = (formatQty(qty) + ' ' + unitLabelHi(unit, qty)).trim();
    return s === '' ? 'स्वाद अनुसार' : s;
  }
  /** Text of an element in the language on screen (pages carry both: <span data-l="en">…<span data-l="hi">…). */
  function activeText(el) {
    if (!el) return '';
    var lang = (typeof document !== 'undefined' && document.documentElement.getAttribute('data-lang')) === 'hi' ? 'hi' : 'en';
    var c = el.cloneNode(true);
    Array.prototype.slice.call(c.querySelectorAll('[data-l]')).forEach(function (x) { if (x.getAttribute('data-l') !== lang) x.parentNode.removeChild(x); });
    return (c.textContent || '').replace(/\s+/g, ' ').trim();
  }
  /** Fill an element with both languages of an amount (CSS shows the active one, like PHP bi()). */
  function setBi(el, en, hi) {
    el.textContent = '';
    var a = document.createElement('span'); a.setAttribute('data-l', 'en'); a.textContent = en;
    var b = document.createElement('span'); b.setAttribute('data-l', 'hi'); b.lang = 'hi'; b.textContent = hi === undefined || hi === null || hi === '' ? en : hi;
    el.appendChild(a); el.appendChild(b);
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

  // Units that convert into each other: spoons/cups in tsp, mass in g, volume in ml. Anything else only merges with itself.
  var FAMILY = { tsp: ['vol', 1], tbsp: ['vol', 3], cup: ['vol', 48], cups: ['vol', 48], g: ['mass', 1], kg: ['mass', 1000], ml: ['ml', 1], l: ['ml', 1000] };
  function family(unit) { var f = FAMILY[norm(unit)]; return f ? f[0] : 'u:' + norm(unit); }
  function toBase(qty, unit) { var f = FAMILY[norm(unit)]; return f ? qty * f[1] : qty; }
  function fromBase(base, fam) {
    if (fam === 'vol') return base >= 24 ? [base / 48, 'cup'] : (base >= 3 ? [base / 3, 'tbsp'] : [base, 'tsp']);
    if (fam === 'mass') return base >= 1000 ? [base / 1000, 'kg'] : [base, 'g'];
    if (fam === 'ml') return base >= 1000 ? [base / 1000, 'l'] : [base, 'ml'];
    return null;
  }
  function r2(x) { return Math.round(x * 100) / 100; }

  /**
   * Merge list items that are the same ingredient (canonical key, else the name) in convertible units:
   * 1 tbsp + 1 tsp kasuri methi → 1⅓ tbsp, 750 g + ½ kg paneer → 1¼ kg. Counted tomatoes and cups of purée stay apart.
   * m.base is the total in the family's base unit (tsp, g, ml) so a tick can tell when more is needed.
   */
  function mergeList(items) {
    var map = {}, order = [];
    (items || []).forEach(function (it) {
      var fam = family(it.unit), key = norm(it.key || it.name) + '|' + fam;
      var m = map[key];
      if (!m) {
        m = map[key] = { key: key, name: String(it.name).trim(), hi: it.hi || null, unit: it.unit || '', qty: null, base: null, plusExtra: false,
                         recipes: [], recipesHi: [], ids: [], units: {}, fam: fam, search: it.search || it.name };
        order.push(key);
      }
      if (it.qty === null || it.qty === undefined) {
        if (m.base !== null) m.plusExtra = true; else m.unknown = true;
      } else {
        if (m.unknown) { m.plusExtra = true; m.unknown = false; }
        m.base = (m.base || 0) + toBase(Number(it.qty), it.unit);
        m.units[norm(it.unit)] = 1;
      }
      if (!m.hi && it.hi) m.hi = it.hi;
      if (it.recipeTitle && m.recipes.indexOf(it.recipeTitle) === -1) { m.recipes.push(it.recipeTitle); m.recipesHi.push(it.recipeHi || it.recipeTitle); }
      m.ids.push(it.id);
    });
    return order.map(function (k) {
      var m = map[k], units = Object.keys(m.units);
      if (m.base !== null) {
        var conv = units.length > 1 ? fromBase(m.base, m.fam) : null;
        if (conv) { m.qty = r2(conv[0]); m.unit = conv[1]; }
        else { m.qty = r2(m.base / (FAMILY[units[0]] ? FAMILY[units[0]][1] : 1)); }
        m.base = r2(m.base);
      }
      delete m.units; delete m.fam;
      return m;
    });
  }

  /** What a tick records: the amount that was in the basket when it was ticked. */
  function gotValue(m) { return { q: m.base === undefined ? (m.qty === undefined ? null : m.qty) : m.base }; }
  /** Ticked, and the tick still covers what the list needs now (B5: more salt added → unticked). */
  function isGot(m, got) {
    var v = (got || {})[m.key];
    if (v === undefined || v === null || v === 0) return false;
    if (typeof v !== 'object') return true;            // ticks saved before amounts were recorded
    var need = m.base === undefined ? m.qty : m.base;
    return v.q === null || need === null || need === undefined || v.q + 1e-9 >= need;
  }

  /** Worth putting on a shopping list? Never water or ice; not "salt to taste" when it is a kitchen basic. */
  function shoppable(ing) {
    if (ing.key === 'water') return false;
    if ((ing.qty === null || ing.qty === undefined) && ing.staple) return false;
    return true;
  }

  /** Recipes on the list with their servings summed over planner meals (and a hand-added batch). */
  function listRecipes(items) {
    var by = {}, order = [];
    (items || []).forEach(function (it) {
      var id = String(it.recipeId), r = by[id];
      if (!r) { r = by[id] = { recipeId: it.recipeId, title: it.recipeTitle, slug: it.recipeSlug, url: it.recipeUrl, servings: 0, meals: 0, src: {} }; order.push(id); }
      var src = String(it.id).indexOf('p:') === 0 ? 'p:' + (it.entry || String(it.id).split(':').slice(1, 4).join(':')) : 'manual';
      if (!r.src[src]) { r.src[src] = 1; r.meals++; r.servings += Number(it.servings) || 0; }
    });
    return order.map(function (id) { var r = by[id]; delete r.src; return r; });
  }

  function listText(merged, appName, lang) {
    var hi = lang === 'hi';
    var lines = [(hi ? 'ख़रीदारी की सूची' : 'Shopping list') + (appName ? ' (' + appName + ')' : '') + ':'];
    merged.forEach(function (m) {
      var q = m.qty === null ? '' : (hi ? qtyTextHi(m.qty, m.unit) : qtyText(m.qty, m.unit)) + ' ';
      lines.push('• ' + q + (hi && m.hi ? m.hi : m.name) + (m.qty === null ? (hi ? ' (ज़रूरत के हिसाब से)' : ' (as needed)') : '') + (m.plusExtra ? (hi ? ' + थोड़ा और' : ' + extra') : ''));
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
      if (!d || typeof d !== 'object' || !Array.isArray(d.items)) d = { items: [], got: {} };
      // old or hand-edited data: an entry with no name would show as "undefined" on the list (v3.5.1 A13)
      d.items = d.items.filter(function (x) { return x && typeof x === 'object' && typeof x.name === 'string' && x.name.trim(); });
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
    setGot: function (key, val, q) { var d = List.data(); if (val) d.got[key] = { q: q === undefined ? null : q }; else delete d.got[key]; List.save(d); },
    clear: function () { List.save({ items: [], got: {} }); }
  };

  /** Replace every planner-generated item (ids starting "p:") with a fresh set. Hand-added items of a recipe
      the plan now covers go too, so the same dish is never counted twice (B8). */
  List.replacePlan = function (items) {
    var d = List.data(), planned = {};
    (items || []).forEach(function (x) { planned[String(x.recipeId)] = 1; });
    d.items = d.items.filter(function (x) { return String(x.id).indexOf('p:') !== 0 && !planned[String(x.recipeId)]; }).concat(items);
    List.save(d);
  };

  // ---------- pantry matcher ----------
  function normKey(s) { return norm(s).replace(/[^a-z\u0900-\u097f -]/g, '').trim(); }

  function lev(a, b) {
    if (a === b) return 0;
    var prev = [], cur, i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur = [i];
      for (j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[b.length];
  }
  /** Typos allowed for a word of this length: none under 4 letters, 1 for 4, 2 from 5. */
  function slack(n) { return n < 4 ? 0 : (n < 5 ? 1 : 2); }

  /**
   * Map typed text to a known ingredient key: exact, plural, Hindi, Hinglish alias, partial (most used first),
   * then the closest spelling within a couple of typos ("tamatr" → tomato).
   */
  function matchKey(typed, keyCounts, hiMap, alias) {
    var t = normKey(typed);
    if (!t) return null;
    keyCounts = keyCounts || {}; alias = alias || {};
    var keys = Object.keys(keyCounts);
    var forms = [t, t.replace(/ies$/, 'y'), t.replace(/ies$/, 'i'), t.replace(/es$/, ''), t.replace(/s$/, '')];
    var i, k;
    for (i = 0; i < forms.length; i++) if (keys.indexOf(forms[i]) !== -1) return forms[i];
    for (k in (hiMap || {})) { if (norm(hiMap[k]) === t) return k; }
    for (i = 0; i < forms.length; i++) if (alias[forms[i]]) return alias[forms[i]];
    var sing = forms[4], best = null, bestN = -1;
    keys.forEach(function (k) {
      if ((k.indexOf(t) !== -1 || (sing.length > 2 && k.indexOf(sing) !== -1)) && keyCounts[k] > bestN) { best = k; bestN = keyCounts[k]; }
    });
    if (best) return best;
    var bestD = slack(t.length) + 1;
    keys.concat(Object.keys(alias)).forEach(function (k) {
      if (Math.abs(k.length - t.length) > 2) return;
      var d = lev(t, k), key = keyCounts[k] !== undefined ? k : alias[k];
      if (d < bestD || (d === bestD && best && (keyCounts[key] || 0) > (keyCounts[best] || 0))) { if (d <= slack(t.length)) { bestD = d; best = key; } }
    });
    return best;
  }

  /**
   * Rank recipes for what the cook has. Each ingredient row may carry a weight (row[6]: 3 main, 2 supporting,
   * 1 seasoning; default 1), so a dish built on your chicken and tomatoes beats a three-item recipe that
   * happens to use your curd. pct = weighted share you have; score = weight you have × (½ + ½ share).
   * recipes: [{id, diet, time, ing: [[id, name, qty, unit, search, key, weight], ...]}]
   * opts: {basics: bool, staples: [keys], vegOnly: bool}
   * Returns [{recipe, pct, score, have: [keys], missing: [ing rows]}] best first; recipes with no match are left out.
   */
  function pantryMatch(recipes, have, opts) {
    opts = opts || {};
    var haveSet = {}, staple = {};
    (have || []).forEach(function (k) { haveSet[k] = 1; });
    (opts.staples || []).forEach(function (k) { staple[k] = 1; });
    var out = [];
    (recipes || []).forEach(function (r) {
      if (opts.vegOnly && r.diet !== 'veg') return;
      var seen = {}, needW = 0, gotW = 0, got = [], missing = [];
      r.ing.forEach(function (row) {
        var k = row[5], w = row[6] || 1;
        if (seen[k]) { seen[k].w = Math.max(seen[k].w, w); return; }
        if (k === 'water' || (opts.basics && staple[k])) { seen[k] = { w: 0 }; return; }
        seen[k] = { w: w, row: row };
      });
      Object.keys(seen).forEach(function (k) {
        var x = seen[k];
        if (!x.row) return;
        needW += x.w;
        if (haveSet[k]) { gotW += x.w; got.push(k); } else missing.push(x.row);
      });
      if (!got.length || !needW) return;
      var share = gotW / needW;
      out.push({ recipe: r, pct: Math.round(share * 100), score: Math.round(gotW * (0.5 + 0.5 * share) * 100) / 100, have: got, missing: missing });
    });
    out.sort(function (a, b) {
      return b.score - a.score || b.pct - a.pct || a.missing.length - b.missing.length || (a.recipe.time || 0) - (b.recipe.time || 0) || a.recipe.id - b.recipe.id;
    });
    return out;
  }

  // ---------- catalogue search (mirrors search_matches() in includes/helpers.php) ----------
  function searchFold(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u093c]/g, '').replace(/\u0901/g, '\u0902').replace(/[^a-z0-9\u0900-\u097f]+/g, ' ').trim();   // Hindi: प्याज़ = प्याज, आँच = आंच
  }
  function searchSlack(w) { return /[^a-z]/.test(w) ? 0 : (w.length < 5 ? 0 : (w.length < 7 ? 1 : 2)); }
  /** Every query word found, in any order: substring, synonym (aloo ↔ potato) or within a typo or two (biriyani). */
  /** Folded query with multi-word synonyms ("lady finger") swapped for their group's one-word name (bhindi): search_expand(). */
  function searchExpand(q, syn) {
    var fq = searchFold(q);
    if (fq.indexOf(' ') === -1) return fq;
    (syn || []).forEach(function (g) {
      var one = null;
      for (var i = 0; i < g.length; i++) if (g[i].indexOf(' ') === -1) { one = g[i]; break; }
      if (one === null) return;
      g.forEach(function (w) {
        if (w.indexOf(' ') !== -1 && (' ' + fq + ' ').indexOf(' ' + w + ' ') !== -1) fq = (' ' + fq + ' ').split(' ' + w + ' ').join(' ' + one + ' ').trim();
      });
    });
    return fq;
  }
  function searchMatch(q, text, syn) {
    var tokens = searchExpand(q, syn).split(' ').filter(Boolean);
    if (!tokens.length) return true;
    var hay = ' ' + searchFold(text) + ' ', words = hay.split(' ').filter(Boolean);
    return tokens.every(function (tok) {
      var alts = [tok];
      (syn || []).forEach(function (g) { if (g.indexOf(tok) !== -1) alts = alts.concat(g); });
      return alts.some(function (a) {
        if (hay.indexOf(a.length < 3 ? ' ' + a : a) !== -1) return true;
        var sl = searchSlack(a);
        return sl > 0 && words.some(function (w) { return Math.abs(w.length - a.length) <= sl && lev(a, w) <= sl; });
      });
    });
  }

  // ---------- ranking, intents, "did you mean", autocomplete (mirror includes/search.php; tests/fixtures/search-rank-cases.json) ----------
  var FIELD_W = [10, 10, 6, 5, 4, 2], Q_EXACT = 1000, Q_PREFIX = 750, Q_INFIX = 500, Q_TYPO = 350;
  function toks(q) { return searchFold(q).split(' ').filter(Boolean); }
  function synAlts(tok, syn) { var a = [tok]; (syn || []).forEach(function (g) { if (g.indexOf(tok) !== -1) a = a.concat(g); }); return a; }
  /** Filter words in a query -> {q: rest, f: {key: value}, spans: {key: phrase}} (search_intents()). */
  function searchIntents(q, current, rules) {
    current = current || {};
    var tok = toks(q), phrases = [];
    (rules || []).forEach(function (r, ri) { r[0].forEach(function (p, pi) { phrases.push([p.split(' '), r[1], r[2], ri * 100 + pi]); }); });
    phrases.sort(function (a, b) { return (b[0].length - a[0].length) || (a[3] - b[3]); });
    var used = tok.map(function () { return false; }), f = {}, spans = {};
    phrases.forEach(function (ph) {
      var words = ph[0], key = ph[1], value = ph[2], n = words.length;
      for (var i = 0; i + n <= tok.length; i++) {
        var hit = true;
        for (var j = 0; j < n; j++) if (used[i + j] || tok[i + j] !== words[j]) { hit = false; break; }
        if (!hit) continue;
        var have = (current[key] || '') !== '' ? String(current[key]) : (f[key] || '');
        if (have !== '' && have !== value) continue;
        if ((current[key] || '') === '') { f[key] = value; spans[key] = words.join(' '); }
        for (j = 0; j < n; j++) used[i + j] = true;
      }
    });
    if (used.indexOf(true) === -1) return { q: q, f: {}, spans: {} };
    return { q: tok.filter(function (t, i) { return !used[i]; }).join(' '), f: f, spans: spans };
  }
  function fieldQuality(alt, hay, words) {
    if (hay.indexOf(' ' + alt + ' ') !== -1) return Q_EXACT;
    if (hay.indexOf(' ' + alt) !== -1) return Q_PREFIX;
    if (alt.length >= 3 && hay.indexOf(alt) !== -1) return Q_INFIX;
    var sl = searchSlack(alt);
    if (sl) for (var i = 0; i < words.length; i++) { var w = words[i]; if (Math.abs(w.length - alt.length) <= sl && lev(alt, w) <= sl) return Q_TYPO; }
    return 0;
  }
  function uniqWords(fold) { var seen = {}, out = []; fold.split(' ').forEach(function (w) { if (w && !seen[w]) { seen[w] = 1; out.push(w); } }); return out; }
  /** Relevance of a recipe (fields: [title, Hindi title, cuisine, tags, ingredients, description]); 0 = no match. */
  function searchScore(q, fields, syn) {
    var tokens = searchExpand(q, syn).split(' ').filter(Boolean);
    if (!tokens.length) return 0;
    if (!searchMatch(q, [fields[0], fields[1], fields[2], fields[5], fields[4], fields[3]].join('\n'), syn)) return 0;
    var hays = [], words = [];
    fields.forEach(function (v, i) { var f = searchFold(v); hays[i] = ' ' + f + ' '; words[i] = uniqWords(f); });
    var score = 0, inTitle = 0;
    tokens.forEach(function (tok) {
      var alts = [[tok, 10]];
      (syn || []).forEach(function (g) { if (g.indexOf(tok) !== -1) g.forEach(function (a) { if (a !== tok) alts.push([a, 6]); }); });
      var best = 0, sum = 0, titleHit = false;
      FIELD_W.forEach(function (w, i) {
        var qb = 0;
        alts.forEach(function (a) { var qa = Math.floor(fieldQuality(a[0], hays[i], words[i]) * a[1] / 10); if (qa > qb) qb = qa; });
        var v = w * qb; sum += v; if (v > best) best = v;
        if (i < 2 && qb >= Q_PREFIX) titleHit = true;
      });
      score += 10 * best + (sum - best);
      if (titleHit) inTitle++;
    });
    var phrase = tokens.join(' '), t0 = searchFold(fields[0]), t1 = searchFold(fields[1]);
    if (inTitle === tokens.length) score += 50000;
    if (tokens.length > 1) {
      if ((' ' + t0 + ' ').indexOf(' ' + phrase) !== -1 || (' ' + t1 + ' ').indexOf(' ' + phrase) !== -1) score += 80000;
      else for (var i = 2; i <= 5; i++) if (hays[i].indexOf(' ' + phrase) !== -1) { score += 20000; break; }
    }
    if (t0.indexOf(phrase) === 0 || (t1 !== '' && t1.indexOf(phrase) === 0)) score += 30000;
    if (t0 === phrase || t1 === phrase) score += 50000;
    return score;
  }
  /** [[score, position, payload]] -> payloads, best first, ties in catalogue order. */
  function searchRank(items) { return items.slice().sort(function (a, b) { return (b[0] - a[0]) || (a[1] - b[1]); }).map(function (x) { return x[2]; }); }
  /** [[word, count]] in first-seen order: 3+ letter Latin words of titles, cuisines and ingredient names. */
  function searchVocab(rows) {
    var idx = {}, out = [];
    rows.forEach(function (f) { [f[0], f[2], f[4]].forEach(function (t) { searchFold(t).split(' ').forEach(function (w) {
      if (w.length >= 3 && /^[a-z]+$/.test(w)) { if (idx[w] === undefined) { idx[w] = out.length; out.push([w, 0]); } out[idx[w]][1]++; }
    }); }); });
    return out;
  }
  function dymSlack(n) { return n <= 3 ? 1 : (n <= 5 ? 2 : 3); }
  function searchDidYouMean(q, vocab, syn) {
    var tokens = toks(q);
    if (!tokens.length) return null;
    var changed = false, out = tokens.map(function (tok) {
      var alts = synAlts(tok, syn);
      var known = vocab.some(function (v) { return alts.some(function (a) { return v[0].indexOf(a) === 0; }); });
      if (known || !/^[a-z]+$/.test(tok) || tok.length < 3) return tok;
      var max = dymSlack(tok.length), best = null, bestD = Infinity, bestN = 0;
      vocab.forEach(function (v) {
        var w = v[0], n = v[1];
        if (Math.abs(w.length - tok.length) > max) return;
        var d = lev(tok, w);
        if (d > max) return;
        if (d < bestD || (d === bestD && (n > bestN || (n === bestN && w < (best || ''))))) { best = w; bestD = d; bestN = n; }
      });
      if (best === null) return tok;
      changed = true; return best;
    });
    return changed ? out.join(' ') : null;
  }
  var KIND_RANK = { recipe: 0, cuisine: 1, ingredient: 2 };
  /** Autocomplete: entries [[label, kind, alt]] -> the best n (search_suggest()). */
  function searchSuggest(q, entries, n, syn) {
    n = n || 6;
    var fq = searchFold(q);
    if (fq.length < 2) return [];
    var alts = fq.split(' ').map(function (t) { return synAlts(t, syn); });
    var hits = [];
    entries.forEach(function (e, pos) {
      var best = 0;
      [e[0], e[2] || ''].forEach(function (name) {
        var f = searchFold(name);
        if (f === '') return;
        var s = 0;
        if (f.indexOf(fq) === 0) s = 3;
        else {
          var hay = ' ' + f;
          if (alts.every(function (list) { return list.some(function (a) { return hay.indexOf(' ' + a) !== -1; }); })) s = 2;
          else if (fq.length >= 3 && f.indexOf(fq) !== -1) s = 1;
        }
        if (s > best) best = s;
      });
      if (best > 0) hits.push([best, KIND_RANK[e[1]] !== undefined ? KIND_RANK[e[1]] : 3, String(e[0]).length, searchFold(e[0]), pos, e]);
    });
    hits.sort(function (a, b) { return (b[0] - a[0]) || (a[1] - b[1]) || (a[2] - b[2]) || (a[3] < b[3] ? -1 : a[3] > b[3] ? 1 : 0) || (a[4] - b[4]); });
    return hits.slice(0, n).map(function (h) { return h[5]; });
  }
  function searchEntries(rows) {
    var out = [], seen = {};
    rows.forEach(function (f) { out.push([String(f[0]), 'recipe', String(f[1] || '')]); });
    [['cuisine', 2], ['ingredient', 4]].forEach(function (k) {
      rows.forEach(function (f) { String(f[k[1]] || '').split('\n').forEach(function (name) {
        name = name.trim(); var key = searchFold(name);
        if (key === '' || seen[key]) return;
        seen[key] = 1; out.push([name, k[0], '']);
      }); });
    });
    return out;
  }
  /** Where the query's words sit in a title, for <mark>: [[start, end], ...] over the original string. */
  function searchHighlight(q, title, syn) {
    var tokens = toks(q), out = [];
    if (!tokens.length) return out;
    var alts = tokens.map(function (t) { return synAlts(t, syn); }), re = /[A-Za-z0-9\u00C0-\u024F\u0900-\u097F]+/g, m;
    while ((m = re.exec(title))) {
      var w = searchFold(m[0]);
      if (!w) continue;
      var hit = alts.some(function (list) { return list.some(function (a) {
        if (a.indexOf(' ') !== -1) return false;
        if (w.indexOf(a) === 0 && (a.length >= 2 || w === a)) return true;
        var sl = searchSlack(a); return sl > 0 && Math.abs(w.length - a.length) <= sl && lev(a, w) <= sl;
      }); });
      if (hit) out.push([m.index, m.index + m[0].length]);
    }
    return out;
  }

  // ---------- weekly planner ----------
  // rasoi.plan.v1 = { week: 'YYYY-MM-DD' (its Monday), slots: { 'day:meal': [{id, servings, lock?}] }, last: { week, slots } }.
  // v3.7: a plan belongs to a week. When a new week starts it opens empty and the old one is kept as "last week"
  // (Copy last week). A plan saved before v3.7 has no week: it is kept and stamped with the current one.
  var PLAN_KEY = 'rasoi.plan.v1', RECENT_KEY = 'rasoi.plan.recent.v1', MEALS = ['breakfast', 'lunch', 'dinner'];
  function ymd(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  /** The local Monday of the week `now` falls in, as YYYY-MM-DD. */
  function weekStart(now) {
    var d = now ? new Date(now) : new Date();
    d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7);
    return ymd(d);
  }
  function cleanEntry(e) {
    if (!e || typeof e !== 'object' || !(Number(e.id) > 0)) return null;
    var o = { id: Number(e.id), servings: Math.max(1, Math.min(50, Math.round(Number(e.servings)) || 1)) };
    if (e.lock === true) o.lock = true;
    return o;
  }
  function cleanSlots(slots) {
    var out = {};
    if (!slots || typeof slots !== 'object') return out;
    Object.keys(slots).forEach(function (k) {
      var m = /^([0-6]):(breakfast|lunch|dinner)$/.exec(k);
      if (!m || !Array.isArray(slots[k])) return;
      var list = slots[k].map(cleanEntry).filter(Boolean).slice(0, 8);
      if (list.length) out[k] = list;
    });
    return out;
  }
  function slotCount(slots) { var n = 0; for (var k in slots) n += slots[k].length; return n; }
  function pread(k, fb) { return Store.get(k, fb); }
  function pwrite(k, v) { return Store.set(k, v); }
  var Plan = {
    /** The plan for the week `now` (default today); rolls a finished week over to `last`. */
    data: function (now) {
      var raw = pread(PLAN_KEY, null), wk = weekStart(now);
      var d = { week: wk, slots: {} };
      if (raw && typeof raw === 'object') {
        d.slots = cleanSlots(raw.slots);
        if (typeof raw.week === 'string' && /^\d{4}-\d\d-\d\d$/.test(raw.week)) d.week = raw.week;
        if (raw.last && typeof raw.last === 'object') { var ls = cleanSlots(raw.last.slots); if (slotCount(ls)) d.last = { week: String(raw.last.week || ''), slots: ls }; }
      }
      if (d.week < wk) {
        if (slotCount(d.slots)) d.last = { week: d.week, slots: d.slots };
        d.slots = {}; d.week = wk;
        pwrite(PLAN_KEY, d);
      }
      return d;
    },
    slot: function (day, meal) { return Plan.data().slots[day + ':' + meal] || []; },
    add: function (day, meal, id, servings) {
      day = Number(day); if (!(day >= 0 && day <= 6) || MEALS.indexOf(meal) === -1) return false;
      var d = Plan.data(), k = day + ':' + meal;
      (d.slots[k] = d.slots[k] || []).push({ id: Number(id), servings: Math.max(1, Math.min(50, Number(servings) || 1)) });
      return pwrite(PLAN_KEY, d);
    },
    /** Put another dish in a planned meal; servings stay, the lock goes. */
    replace: function (day, meal, idx, id) {
      var d = Plan.data(), s = d.slots[day + ':' + meal];
      if (!s || !s[idx]) return false;
      s[idx] = { id: Number(id), servings: s[idx].servings };
      return pwrite(PLAN_KEY, d);
    },
    setLock: function (day, meal, idx, on) {
      var d = Plan.data(), s = d.slots[day + ':' + meal];
      if (!s || !s[idx]) return false;
      if (on) s[idx].lock = true; else delete s[idx].lock;
      return pwrite(PLAN_KEY, d);
    },
    setServings: function (day, meal, idx, servings) {
      var d = Plan.data(), s = d.slots[day + ':' + meal];
      if (s && s[idx]) { s[idx].servings = Math.max(1, Math.min(50, Math.round(Number(servings)) || 1)); pwrite(PLAN_KEY, d); }
    },
    remove: function (day, meal, idx) {
      var d = Plan.data(), s = d.slots[day + ':' + meal];
      if (s) { s.splice(idx, 1); if (!s.length) delete d.slots[day + ':' + meal]; pwrite(PLAN_KEY, d); }
    },
    count: function () { return slotCount(Plan.data().slots); },
    /** Empties this week; last week stays copyable. */
    clear: function () { var d = Plan.data(); d.slots = {}; pwrite(PLAN_KEY, d); },
    save: function (d) { var c = Plan.data(); c.slots = cleanSlots(d && d.slots); if (d && d.last) c.last = d.last; return pwrite(PLAN_KEY, c); },
    setSlots: function (slots) { var d = Plan.data(); d.slots = cleanSlots(slots); return pwrite(PLAN_KEY, d); },
    hasLast: function (now) { var d = Plan.data(now); return !!(d.last && slotCount(d.last.slots)); },
    /** Copy last week's meals into the meals still empty this week. Returns how many meals were filled. */
    copyLast: function (now) {
      var d = Plan.data(now), n = 0;
      if (!d.last) return 0;
      Object.keys(d.last.slots).forEach(function (k) {
        if (d.slots[k] && d.slots[k].length) return;
        d.slots[k] = d.last.slots[k].map(function (e) { var o = { id: e.id, servings: e.servings }; if (e.lock) o.lock = true; return o; });
        n++;
      });
      if (n) pwrite(PLAN_KEY, d);
      return n;
    },
    /** Dishes picked in the planner, newest first (the picker lists them first). */
    recent: function () { var l = pread(RECENT_KEY, []); return Array.isArray(l) ? l.map(Number).filter(function (x) { return x > 0; }) : []; },
    noteRecent: function (id) {
      id = Number(id); if (!(id > 0)) return;
      var l = Plan.recent().filter(function (x) { return x !== id; }); l.unshift(id);
      pwrite(RECENT_KEY, l.slice(0, 12));
    }
  };

  // ---------- planner: dish search (the picker) and "Fill my week" ----------
  function recipeFields(r) {
    if (!r._sf) {
      var names = [];
      (r.ing || []).forEach(function (row) { names.push(row[1]); if (row[7]) names.push(row[7]); });
      r._sf = [r.title || '', r.hi || '', r.cuisine || '', (r.tags || []).join('\n'), names.join('\n'), ''];
    }
    return r._sf;
  }
  function ingNames(r) { return (r.ing || []).map(function (row) { return row[1]; }); }
  /** Does a recipe pass the picker's chips and the profile? o: {veg, quick, region, diet, avoid}. */
  function dishFits(r, o) {
    if (o.veg && r.diet !== 'veg') return false;
    if (o.quick && !(r.time > 0 && r.time <= 30)) return false;
    if (o.region && r.region !== o.region) return false;
    if (o.diet && o.diet !== 'any' && !dietFits(r, ingNames(r), o.diet)) return false;
    if (o.avoid && o.avoid.length && avoidHits(ingNames(r), o.avoid).length) return false;
    return true;
  }
  /**
   * The planner's dish picker: every recipe that fits the chips, ranked by the catalogue search (English, Hindi,
   * Hinglish synonyms, typos) when there is a query, else most popular first. Nothing for a query that matches nothing.
   */
  function dishSearch(q, recipes, syn, o) {
    o = o || {};
    var list = (recipes || []).filter(function (r) { return dishFits(r, o); });
    var f = searchFold(q || '');
    var byPop = function (a, b) { return ((b.pop || 0) - (a.pop || 0)) || String(a.title).localeCompare(String(b.title)); };
    if (!f) return list.slice().sort(byPop);
    var scored = [];
    list.forEach(function (r, i) {
      var s = searchScore(q, recipeFields(r), syn || null);
      var tt = searchFold(r.title || ''), th = searchFold(r.hi || '');
      if (tt === f || th === f) s += 1000;                                     // exact title
      else if ((' ' + tt + ' ').indexOf(' ' + f) !== -1 || (th && (' ' + th + ' ').indexOf(' ' + f) !== -1)) s += 100;   // a word of the title
      if (s > 0) scored.push([s + (r.pop || 0) / 1000, i, r]);
    });
    if (!scored.length) { var best = pickDish(q, list); return best ? [best] : []; }
    return searchRank(scored);
  }

  /** Which courses suit which meal when the planner picks for you. */
  function mealFits(r, meal) { return meal === 'breakfast' ? r.category === 'breakfast' : (r.category === 'main' || r.category === 'rice'); }
  function slotOrder(today) {
    var out = [], d0 = today >= 0 && today <= 6 ? today : 0;
    for (var i = 0; i < 7; i++) { var d = (d0 + i) % 7; MEALS.forEach(function (m) { out.push(d + ':' + m); }); }
    return out;
  }
  /**
   * "Fill my week" / shuffle. opts:
   *   recipes (api rows), slots (the current week), diet, avoid (profile), servings (profile; else each recipe's),
   *   today (0 = Monday; days from today on are filled first and get what expires soonest),
   *   kitchen: { can: {id: true} cookable now, cover: {id: 0..1} share of ingredients in stock, soon: {key: days left} },
   *   only: ['d:meal'] slots to (re)pick (shuffle one), reshuffle: re-pick every unlocked meal, rng: () => [0, 1).
   * Never repeats a dish in the week while the pool lasts, mixes regions, keeps locked meals.
   * Returns { slots, filled } (a new slots object; the input is not changed).
   */
  function autoPlan(opts) {
    opts = opts || {};
    var rng = opts.rng || Math.random, today = opts.today === undefined ? 0 : opts.today;
    var kit = opts.kitchen || {}, can = kit.can || {}, cover = kit.cover || {}, soon = kit.soon || {};
    var slots = JSON.parse(JSON.stringify(cleanSlots(opts.slots))), filled = 0;
    var fits = { diet: opts.diet, avoid: opts.avoid };
    var pool = (opts.recipes || []).filter(function (r) { return dishFits(r, fits); });
    var targets = [];
    slotOrder(today).forEach(function (k) {
      var cur = slots[k] || [];
      if (opts.only) { if (opts.only.indexOf(k) !== -1 && !(cur[0] && cur[0].lock)) targets.push(k); }
      else if (!cur.length) targets.push(k);
      else if (opts.reshuffle && !cur.some(function (e) { return e.lock; })) targets.push(k);
    });
    var was = {};
    targets.forEach(function (k) { was[k] = slots[k] || []; delete slots[k]; });
    var used = {}, regionN = {}, soonUsed = {};
    Object.keys(slots).forEach(function (k) { slots[k].forEach(function (e) { used[e.id] = (used[e.id] || 0) + 1; }); });
    var byId = {}; pool.forEach(function (r) { byId[r.id] = r; });
    Object.keys(slots).forEach(function (k) { if (k.slice(-9) !== 'breakfast') slots[k].forEach(function (e) { var r = byId[e.id]; if (r) regionN[r.region] = (regionN[r.region] || 0) + 1; }); });
    targets.forEach(function (k) {
      var day = Number(k.charAt(0)), meal = k.slice(2), dist = (day - today + 7) % 7;
      var other = MEALS.filter(function (m) { return m !== meal && m !== 'breakfast'; }).map(function (m) { var e = (slots[day + ':' + m] || [])[0]; return e && byId[e.id] ? byId[e.id].region : null; });
      var prev = (was[k] || []).map(function (e) { return e.id; });
      var cands = pool.filter(function (r) { return mealFits(r, meal) && prev.indexOf(r.id) === -1 && (opts.exclude || []).indexOf(r.id) === -1; });
      if (!cands.length) return;
      var minUse = Math.min.apply(null, cands.map(function (r) { return used[r.id] || 0; }));
      var best = null, bestS = -Infinity;
      cands.forEach(function (r) {
        var s = (r.pop || 0) / 40 + rng() * 2.5;                     // popular, with variety
        s -= ((used[r.id] || 0) - minUse) * 50;                       // no repeats while the pool lasts
        if (can[r.id]) s += 4;
        s += 2 * (cover[r.id] || 0);
        (r.ing || []).forEach(function (row) {                          // what expires soon goes into the next meals
          var left = soon[row[5]];
          if (left === undefined || left === null) return;
          var urgency = Math.max(0, 4 - Math.max(0, left)), near = Math.max(0, 4 - dist);
          s += (2 + urgency + 1.5 * near) / (1 + 2 * (soonUsed[row[5]] || 0));
        });
        if (meal !== 'breakfast') {
          s -= 1.2 * (regionN[r.region] || 0);
          if (other.indexOf(r.region) !== -1) s -= 4;                // lunch and dinner from different regions
        }
        if (s > bestS) { bestS = s; best = r; }
      });
      var serv = (was[k][0] && was[k][0].servings) || opts.servings || best.servings || 1;
      slots[k] = [{ id: best.id, servings: Math.max(1, Math.min(50, serv)) }];
      used[best.id] = (used[best.id] || 0) + 1; filled++;
      if (meal !== 'breakfast') regionN[best.region] = (regionN[best.region] || 0) + 1;
      (best.ing || []).forEach(function (row) { if (soon[row[5]] !== undefined) soonUsed[row[5]] = (soonUsed[row[5]] || 0) + 1; });
    });
    return { slots: slots, filled: filled };
  }

  // ------------------------------------------------------------------ v3.4: store + profile
  /**
   * Store: every device-local record (profile, kitchen, list, plan…) goes through these four calls, so a later
   * cloud-sync adapter can mirror or replace localStorage without touching the pages. Store.use(adapter) swaps
   * the backend ({get(key) -> string|null, set(key, string), remove(key)}); Store.on(fn) hears every change.
   */
  var storeAdapter = null, storeListeners = [];
  function lsAdapter() {
    return {
      get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
      set: function (k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
      remove: function (k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }
    };
  }
  var Store = {
    KEYS: { profile: 'rasoi.profile.v1', kitchen: 'rasoi.kitchen.v1', kitchenLog: 'rasoi.kitchen.log.v1', list: 'rasoi.list.v1', plan: 'rasoi.plan.v1', saved: 'rasoi.saved.v1' },
    use: function (a) { storeAdapter = a; },
    adapter: function () { return storeAdapter || (storeAdapter = lsAdapter()); },
    get: function (k, fb) { var raw = Store.adapter().get(k); if (raw === null || raw === undefined) return fb; try { var v = JSON.parse(raw); return v === null ? fb : v; } catch (e) { return fb; } },
    set: function (k, v) { var ok = Store.adapter().set(k, JSON.stringify(v)); storeListeners.forEach(function (f) { try { f(k, v); } catch (e) {} }); return ok; },
    remove: function (k) { Store.adapter().remove(k); storeListeners.forEach(function (f) { try { f(k, null); } catch (e) {} }); },
    on: function (fn) { storeListeners.push(fn); }
  };

  /** What "avoid / allergy" words mean in ingredient names (folded, word starts). Custom words match themselves. */
  var AVOID_GROUPS = {
    dairy: ['milk', 'ghee', 'paneer', 'curd', 'yogurt', 'dahi', 'butter', 'cream', 'malai', 'khoya', 'khoa', 'mawa', 'cheese', 'chhena', 'chena', 'buttermilk', 'condensed milk', 'milk powder', 'lassi', 'rabri'],
    nuts: ['cashew', 'almond', 'pistachio', 'walnut', 'kaju', 'badam', 'pista', 'akhrot', 'chironji', 'charoli', 'hazelnut', 'pine nut'],
    peanut: ['peanut', 'groundnut', 'moongphali', 'mungfali', 'shengdana'],
    gluten: ['atta', 'maida', 'wheat', 'semolina', 'sooji', 'suji', 'rava', 'rawa', 'bread', 'pav', 'bun', 'barley', 'dalia', 'broken wheat', 'noodles', 'vermicelli', 'seviyan', 'sattu', 'baati'],
    egg: ['egg', 'anda', 'ande'],
    fish: ['fish', 'mackerel', 'surmai', 'pomfret', 'rohu', 'hilsa', 'ilish', 'bangda', 'sardine', 'tuna', 'machli', 'macher', 'meen'],
    shellfish: ['prawn', 'shrimp', 'crab', 'lobster', 'jhinga', 'chingri', 'clam', 'mussel', 'squid'],
    sesame: ['sesame', 'til', 'gingelly'],
    soy: ['soy', 'soya', 'tofu', 'nutrela'],
    mushroom: ['mushroom'],
    'onion-garlic': ['onion', 'garlic', 'shallot', 'spring onion', 'leek', 'pyaz', 'lehsun'],
    meat: ['chicken', 'mutton', 'lamb', 'goat', 'pork', 'beef', 'keema', 'duck', 'meat', 'bacon', 'ham', 'sausage']
  };
  var DIETS_P = ['any', 'veg', 'egg', 'jain', 'vegan', 'nonveg'];
  var GOALS_P = ['high-protein', 'weight', 'high-fibre', 'iron-rich', 'diabetes', 'heart', 'easy-digest'];
  var REGIONS_P = ['North', 'South', 'East', 'West', 'North-East'];
  function cleanProfile(p) {
    p = p && typeof p === 'object' ? p : {};
    var avoid = Array.isArray(p.avoid) ? p.avoid : [];
    var out = {
      name: typeof p.name === 'string' ? p.name.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 40) : '',
      servings: (function (n) { n = parseInt(n, 10); return n >= 1 ? Math.min(20, n) : 0; })(p.servings),
      diet: DIETS_P.indexOf(p.diet) !== -1 ? p.diet : 'any',
      avoid: avoid.map(function (w) { return searchFold(String(w)).slice(0, 30); }).filter(function (w, i, a) { return w && a.indexOf(w) === i; }).slice(0, 20),
      spice: ['0', '1', '2', '3'].indexOf(String(p.spice)) !== -1 ? Number(p.spice) : null,
      goals: (Array.isArray(p.goals) ? p.goals : []).filter(function (g) { return GOALS_P.indexOf(g) !== -1; }),
      weight: (function (w) { w = parseFloat(w); return w >= 25 && w <= 250 ? Math.round(w) : null; })(p.weight),
      lang: p.lang === 'hi' ? 'hi' : (p.lang === 'en' ? 'en' : ''),
      region: REGIONS_P.indexOf(p.region) !== -1 ? p.region : '',
      units: p.units === 'small' ? 'small' : 'auto',
      video: p.video !== false && p.video !== 'off',   // v3.6: show the "Watch video" button (default on)
      updated: typeof p.updated === 'string' ? p.updated : ''
    };
    return out;
  }
  var Profile = {
    get: function () { return cleanProfile(Store.get(Store.KEYS.profile, {})); },
    save: function (p) { var c = cleanProfile(p); c.updated = new Date().toISOString(); Store.set(Store.KEYS.profile, c); return c; },
    clear: function () { Store.remove(Store.KEYS.profile); },
    isSet: function () { var p = Profile.get(); return !!(p.name || p.servings || p.diet !== 'any' || p.avoid.length || p.spice !== null || p.goals.length || p.region || p.weight); },
    clean: cleanProfile, GROUPS: AVOID_GROUPS, DIETS: DIETS_P, GOALS: GOALS_P, REGIONS: REGIONS_P
  };
  /** The avoid words a list of ingredient names hits, e.g. (['Paneer', 'Cashews'], ['dairy','nuts']) -> ['dairy', 'nuts']. */
  function avoidHits(names, avoid) {
    var text = ' ' + (names || []).map(function (n) { return searchFold(n); }).join(' | ') + ' ';
    return (avoid || []).filter(function (a) {
      var words = AVOID_GROUPS[a] || [a];
      return words.some(function (w) { w = searchFold(w); return w && (text.indexOf(' ' + w) !== -1 || text.indexOf('|' + w) !== -1); });
    });
  }
  /** Does a recipe ({diet, tags}, ingredient names) fit a profile diet? */
  function dietFits(r, names, diet) {
    if (!diet || diet === 'any' || diet === 'nonveg') return true;
    var tags = r.tags || [];
    if (diet === 'jain') return tags.indexOf('jain') !== -1;
    if (diet === 'vegan') return tags.indexOf('vegan') !== -1;
    if (r.diet === 'veg') return true;
    if (diet === 'egg') return avoidHits(names, ['meat', 'fish', 'shellfish']).length === 0;
    return false;
  }

  /** Turn the week plan into shopping-list items, scaled per entry. Same recipe twice = summed by mergeList. */
  function planToListItems(plan, byId) {
    var items = [];
    Object.keys(plan.slots || {}).sort().forEach(function (slot) {
      (plan.slots[slot] || []).forEach(function (entry, n) {
        var r = byId[entry.id];
        if (!r) return;
        r.ing.forEach(function (row) {
          if (row[5] === 'water') return;
          var sc = scaleIngredient(row[2], row[3], row[1], r.servings, entry.servings);
          items.push({ id: 'p:' + slot + ':' + n + ':' + row[0], recipeId: r.id, recipeTitle: r.title, recipeHi: r.hi || null, recipeSlug: r.slug, recipeUrl: r.url,
                       name: row[1], hi: row[7] || null, key: row[5], qty: sc.qty, unit: sc.unit, search: row[4], servings: entry.servings, entry: slot + ':' + n });
        });
      });
    });
    return items;
  }

  /** The planner's dish box (v3.5.1 A11): the exact English or Hindi title, else the most popular dish whose title
      has the typed words, else the best search match on the titles; null for junk or under 2 letters. */
  function pickDish(q, recipes) {
    var f = searchFold(q || '');
    if (f.length < 2 || !recipes || !recipes.length) return null;
    var exact = null, part = [];
    recipes.forEach(function (r) {
      var t = searchFold(r.title || ''), h = searchFold(r.hi || '');
      if (t === f || (h && h === f)) exact = exact || r;
      else if ((' ' + t + ' ').indexOf(' ' + f) !== -1 || (h && (' ' + h + ' ').indexOf(' ' + f) !== -1)) part.push(r);
    });
    if (exact) return exact;
    var byPop = function (a, b) { return (b.pop || 0) - (a.pop || 0); };
    if (part.length) return part.sort(byPop)[0];
    var best = null, bestScore = 0;
    recipes.forEach(function (r) {
      var s = searchScore(q, [r.title || '', r.hi || '', '', '', '', ''], null);
      if (s > bestScore || (s === bestScore && s > 0 && best && (r.pop || 0) > (best.pop || 0))) { best = r; bestScore = s; }
    });
    return bestScore > 0 ? best : null;
  }

  return { pickDish: pickDish, formatQty: formatQty, scaleQty: scaleQty, scaleIngredient: scaleIngredient, scaleText: scaleText, isWhole: isWhole, unitLabel: unitLabel, qtyText: qtyText, unitLabelHi: unitLabelHi, qtyTextHi: qtyTextHi, setBi: setBi, activeText: activeText,
           storeLinks: storeLinks, mergeList: mergeList, gotValue: gotValue, isGot: isGot, shoppable: shoppable, listRecipes: listRecipes, listText: listText, whatsappUrl: whatsappUrl,
           matchKey: matchKey, searchMatch: searchMatch, searchFold: searchFold, searchScore: searchScore, searchExpand: searchExpand, searchRank: searchRank, searchIntents: searchIntents,
           searchVocab: searchVocab, searchDidYouMean: searchDidYouMean, searchSuggest: searchSuggest, searchEntries: searchEntries, searchHighlight: searchHighlight, pantryMatch: pantryMatch, planToListItems: planToListItems, MEALS: MEALS,
           weekStart: weekStart, dishSearch: dishSearch, dishFits: dishFits, autoPlan: autoPlan, mealFits: mealFits,
           Saved: Saved, List: List, Plan: Plan, Store: Store, Profile: Profile, avoidHits: avoidHits, dietFits: dietFits };
});
