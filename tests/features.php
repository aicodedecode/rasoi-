<?php
// Tests for v2 pure logic: tags, ingredient keys, nutrition, similar recipes, reviews, CSV, i18n.
// Run: php tests/features.php
declare(strict_types=1);
require __DIR__ . '/../includes/helpers.php';
require __DIR__ . '/../includes/ingredients.php';
require __DIR__ . '/../includes/reviews.php';
require __DIR__ . '/../includes/recipe_form.php';
require __DIR__ . '/../includes/csv.php';
require __DIR__ . '/../includes/i18n.php';
require_once __DIR__ . '/../includes/repo.php';

$pass = 0; $fail = 0;
function check(string $name, $expected, $actual): void {
    global $pass, $fail;
    if ($expected === $actual) { $pass++; return; }
    $fail++;
    fwrite(STDERR, "FAIL: $name\n  expected: " . var_export($expected, true) . "\n  actual:   " . var_export($actual, true) . "\n");
}
function ok(string $name, bool $cond, string $info = ''): void { check($name . ($info !== '' ? " ($info)" : ''), true, $cond); }

// ---- vocabularies
check('parse_tags whitelists + orders', ['vegan', 'jain', 'diwali'], parse_tags('diwali, JAIN,vegan,bogus,<script>'));
check('parse_tags array input', ['gluten-free'], parse_tags(['gluten-free', 'x']));
check('parse_tags empty', [], parse_tags(''));
check('iso duration', 'PT1H20M', iso_duration(80));
check('iso duration hours only', 'PT2H', iso_duration(120));
check('iso duration zero', 'PT0M', iso_duration(0));
check('iso duration minutes', 'PT45M', iso_duration(45));
check('tip lines', ['a', 'b'], tip_lines("a\r\n\n  b  \n"));
check('categories include sides + breads', true, isset(CATEGORIES['side'], CATEGORIES['bread']));

// ---- ingredient keys (pantry matcher)
$keys = [
    ['Onions', null, 'onion'], ['Shallots (sambar onions)', null, 'onion'], ['Tomato purée', 'tomato puree', 'tomato'],
    ['Thick curd (dahi)', 'curd', 'curd'], ['Full-fat milk', 'full cream milk', 'milk'], ['Fresh cream', null, 'cream'],
    ['Thin coconut milk', null, 'thin coconut milk'], ['Coconut milk', null, 'coconut milk'], ['Fresh grated coconut', null, 'coconut'],
    ['Ginger-garlic paste', null, 'ginger-garlic paste'], ['Dry ginger powder (sonth)', null, 'dry ginger'], ['Ginger', null, 'ginger'],
    ['Kashmiri red chilli powder', null, 'kashmiri chilli powder'], ['Red chilli powder', null, 'red chilli powder'], ['Green chillies', null, 'green chilli'],
    ['Dried red chillies', null, 'dried red chilli'], ['Bay leaf', 'tej patta', 'bay leaf'], ['Whole wheat flour (atta)', 'atta', 'atta'],
    ['Makki ka atta (maize flour)', null, 'maize flour'], ['Kuttu atta (buckwheat flour)', null, 'buckwheat flour'],
    ['Buttermilk (chaas)', null, 'buttermilk'], ['Butter', null, 'butter'], ['Ghee or oil', null, 'ghee'], ['Mustard oil', null, 'mustard oil'],
    ['Oil', 'refined oil', 'oil'], ['Kudampuli (Malabar tamarind)', null, 'kokum'], ['Tamarind', null, 'tamarind'],
    ['Chole masala', null, 'chole masala'], ['Sambar powder', null, 'sambar powder'], ['Garam masala', null, 'garam masala'],
    ['Amchur (dry mango powder)', 'amchur powder', 'amchur'], ['Ripe mango pulp', null, 'mango'], ['Rose water', null, 'rose water'],
    ['Ice cubes', null, 'water'], ['Rohu or katla fish', null, 'fish'], ['Chicken stock', null, 'stock'], ['Egg noodles', null, 'noodles'],
    ['Eggs', null, 'egg'], ['Pav (bread rolls)', null, 'bread'], ['Pav bhaji masala', null, 'pav bhaji masala'], ['Coconut vinegar', null, 'vinegar'],
    ['Basmati rice', null, 'rice'], ['Cooked rice', null, 'cooked rice'], ['Rice flour', null, 'rice flour'], ['Toor dal', null, 'toor dal'],
    ['Whole black urad dal', null, 'urad dal'], ['Kabuli chana (chickpeas)', null, 'chickpeas'], ['Some Unknown Leaves', null, 'some unknown leave'],
];
foreach ($keys as [$name, $search, $want]) {
    check("key: $name", $want, ingredient_key($name, $search));
}
// B3/B4/D7: distinct things get distinct keys; no catch-all "spice blend"; salts and oils are not mixed up.
$distinct = [
    ['Baking soda', null, 'baking soda'], ['Instant yeast', null, 'yeast'], ['Dry yeast', 'yeast', 'yeast'], ['Soy sauce', null, 'soy sauce'],
    ['Rose water', 'rose water', 'rose water'], ['Kewra water', null, 'kewra water'], ['Nutmeg', 'jaiphal', 'nutmeg'], ['Star anise', null, 'star anise'],
    ['Nigella seeds (kalonji)', 'kalonji', 'nigella'], ['Panch phoron', null, 'panch phoron'], ['Eno fruit salt', 'eno', 'eno'],
    ['Black salt (kala namak)', null, 'black salt'], ['Sendha namak (rock salt)', null, 'sendha namak'], ['Salt', 'non iodised salt', 'salt'],
    ['Oil', 'groundnut oil', 'oil'], ['Groundnut oil', null, 'oil'], ['Peanuts', null, 'peanut'], ['Green chutney', 'green chutney', 'green chutney'],
    ['Dry garlic chutney', null, 'dry garlic chutney'], ['Mint leaves', 'pudina', 'mint'], ['Chilli flakes', null, 'chilli flakes'],
    ['Kashmiri chilli powder', null, 'kashmiri chilli powder'], ['Mace (javitri)', null, 'mace'],
];
foreach ($distinct as [$name, $search, $want]) {
    check("distinct key: $name", $want, ingredient_key($name, $search));
}
$seed = json_decode((string)file_get_contents(__DIR__ . '/fixtures/seed.json'), true);
$blend = [];
$collide = [];
foreach ($seed as $r) {
    $seen = [];
    foreach ($r['ingredients'] as $i) {
        $k = ingredient_key($i['name'], $i['search_term']);
        if ($k === 'spice blend') { $blend[] = $r['slug'] . ': ' . $i['name']; }
        $seen[$k][] = $i['name'];
    }
    foreach ($seen as $k => $names) {
        if (count($names) > 1 && !ingredient_same_thing($names, $k)) { $collide[] = $r['slug'] . ' ' . $k . ' = ' . implode(' + ', $names); }
    }
}
ok('no ingredient falls into a catch-all key', !$blend, implode('; ', array_slice($blend, 0, 6)));
ok('two different ingredients in one recipe never share a key', !$collide, implode('; ', array_slice($collide, 0, 6)));
$lemonRice = array_values(array_filter($seed, static fn($r) => $r['slug'] === 'lemon-rice'))[0];
ok('D7 lemon-rice oil counts as oil (≈360 kcal from 3 tbsp), not peanuts', recipe_nutrition($lemonRice['ingredients'], (int)$lemonRice['servings'])['fat'] >= 12);
foreach (['ghee', 'garam masala', 'coriander seeds', 'green chilli', 'ginger-garlic paste'] as $k) {
    ok("U4 staple: $k", is_staple($k));
}
ok('Eno / black salt / sendha namak are not staples (so they show as missing)', !is_staple('eno') && !is_staple('black salt') && !is_staple('sendha namak'));
// B13: Hinglish names for the pantry
$alias = ingredient_aliases();
foreach (['aloo' => 'potato', 'alu' => 'potato', 'dahi' => 'curd', 'jeera' => 'cumin', 'pyaz' => 'onion', 'tamatar' => 'tomato', 'adrak' => 'ginger',
          'lehsun' => 'garlic', 'haldi' => 'turmeric', 'mirch' => 'green chilli', 'chawal' => 'rice', 'atta' => 'atta', 'besan' => 'besan', 'paneer' => 'paneer',
          'dhaniya' => 'coriander leaves', 'gobi' => 'cauliflower', 'palak' => 'spinach', 'matar' => 'green peas', 'chillies' => 'green chilli'] as $hinglish => $key) {
    check("alias $hinglish", $key, $alias[$hinglish] ?? null);
}
$cat = ingredient_catalogue();
ok('every alias points at a catalogue key', !array_diff(array_unique(array_values($alias)), array_keys($cat)));

// B14: search is word-order-insensitive, knows Hinglish/spelling variants and forgives a typo
$sc = json_decode((string)file_get_contents(__DIR__ . '/fixtures/search-cases.json'), true);
foreach ($sc['cases'] as [$q, $text, $want]) {
    check("search '$q' in " . strtok($text, "\n"), $want, search_matches($q, $text));
}


// Search ranking, intents, "did you mean" and autocomplete (same cases as tests/core.test.js)
$rc = json_decode((string)file_get_contents(__DIR__ . '/fixtures/search-rank-cases.json'), true);
foreach ($rc['order'] as $c) {
    $items = [];
    foreach ($c['rows'] as $pos => $row) {
        $s = search_score($c['q'], $row);
        if ($s > 0) { $items[] = [$s, $pos, $pos]; }
    }
    check("rank '{$c['q']}': {$c['why']}", $c['want'], search_rank($items));
}
foreach ($rc['intents'] as [$q, $cur, $want]) {
    $got = search_intents($q, $cur);
    check("intents '$q'", $want, ['q' => $got['q'], 'f' => $got['f']]);
}
$dv = [];
foreach ($rc['dym_vocab'] as [$w, $n]) { $dv[$w] = $n; }
foreach ($rc['dym'] as [$q, $want]) {
    check("did you mean '$q'", $want, search_did_you_mean($q, $dv));
}
foreach ($rc['suggest'] as [$q, $want]) {
    check("suggest '$q'", $want, array_column(search_suggest($q, $rc['suggest_entries']), 0));
}
check('intent removed from the query in read_filters', ['dal', 'high-protein', '30'], (static function () { $f = read_filters(['q' => 'quick high protein dal']); return [$f['q'], $f['goal'], $f['time']]; })());
check('a chosen filter beats a typed one', ['veg', 'non-veg'], (static function () { $f = read_filters(['q' => 'veg', 'diet' => 'non-veg']); return [$f['q'], $f['diet']]; })());
ok('synonym groups are lower-case, folded and short words are safe', !array_filter(search_synonyms(), static fn($g) => (bool)array_filter($g, static fn($w) => $w !== search_fold($w) || strlen($w) < 3)));

ok('staples include salt/oil/turmeric', count(array_intersect(['salt', 'oil', 'turmeric', 'water'], staple_keys())) === 4);
ok('onion is not a staple', !is_staple('onion'));
check('hindi label', 'प्याज़', ingredient_hi('onion'));

// ---- grams + nutrition
check('grams: 2 tbsp ghee', 26.0, ingredient_grams('ghee', 2.0, 'tbsp'));
check('grams: 1 cup rice', 185.0, ingredient_grams('rice', 1.0, 'cup'));
check('grams: 3 onions', 330.0, ingredient_grams('onion', 3.0, ''));
check('grams: 500 g', 500.0, ingredient_grams('chicken', 500.0, 'g'));
check('grams: 1 l milk', 1030.0, ingredient_grams('milk', 1.0, 'l'));
check('grams: to taste is zero', 0.0, ingredient_grams('salt', null, ''));
check('grams: frying oil mostly stays in the pan', 21.8, round(ingredient_grams('oil', 1.0, 'cup', 'for deep frying'), 1));
check('grams: shallow frying counts in full', 54.0, ingredient_grams('oil', 4.0, 'tbsp', 'for shallow frying'));
check('grams: unknown unit -> null', null, ingredient_grams('chicken', 2.0, 'handful'));
$n = recipe_nutrition([
    ['name' => 'Basmati rice', 'quantity' => 1.0, 'unit' => 'cup', 'note' => '', 'search_term' => null],   // 185 g: 666 kcal
    ['name' => 'Ghee', 'quantity' => 1.0, 'unit' => 'tbsp', 'note' => '', 'search_term' => null],         // 13 g: 117 kcal
    ['name' => 'Salt', 'quantity' => null, 'unit' => '', 'note' => '', 'search_term' => null],
    ['name' => 'Mystery herb', 'quantity' => 1.0, 'unit' => 'sprig', 'note' => '', 'search_term' => null],
], 2);
check('nutrition kcal per serving (rounded to 10)', 390, $n['kcal']);
check('nutrition protein', 7, $n['protein']);   // IFCT 2017 rice: 7.9 g protein / 100 g
check('nutrition carbs', 72, $n['carbs']);     // IFCT available carbohydrate
check('nutrition fat', 7, $n['fat']);
check('nutrition coverage counted', 3, $n['counted']);
check('nutrition coverage total', 4, $n['total']);

// Every seeded recipe: most ingredients understood, and plausible numbers.
$fx = json_decode((string)file_get_contents(__DIR__ . '/fixtures/seed.json'), true);
ok('fixture has 75+ recipes', is_array($fx) && count($fx) >= 75, (string)count($fx ?? []));
$low = [];
foreach ($fx as $r) {
    $nn = recipe_nutrition($r['ingredients'], (int)$r['servings']);
    if ($nn['counted'] / max(1, $nn['total']) < 0.85) {
        $low[] = $r['slug'] . ' ' . $nn['counted'] . '/' . $nn['total'];
    }
    if ($nn['kcal'] < 5 || $nn['kcal'] > 1000) {
        $low[] = $r['slug'] . ' kcal ' . $nn['kcal'];
    }
    // macros should roughly add up to the energy (4/4/9 kcal per g), within 25 %
    $calc = $nn['protein'] * 4 + $nn['carbs'] * 4 + $nn['fat'] * 9;
    if ($nn['kcal'] >= 100 && abs($calc - $nn['kcal']) > 0.25 * $nn['kcal']) {
        $low[] = $r['slug'] . ' macro mismatch ' . $calc . ' vs ' . $nn['kcal'];
    }
}
ok('every recipe: ≥85% ingredients counted, 5–1000 kcal, macros consistent', !$low, implode('; ', array_slice($low, 0, 5)));
$jainBad = [];
foreach ($fx as $r) {
    if (in_array('jain', $r['tags'], true)) {
        foreach ($r['ingredients'] as $i) {
            if (in_array(ingredient_key($i['name'], $i['search_term']), ['onion', 'garlic', 'potato', 'ginger', 'carrot', 'ginger-garlic paste', 'egg'], true)) {
                $jainBad[] = $r['slug'] . ':' . $i['name'];
            }
        }
    }
}
ok('Jain recipes have no onion, garlic, potato, ginger, carrot', !$jainBad, implode(', ', $jainBad));
$regions = array_count_values(array_column($fx, 'region'));
ok('every region has 6+ recipes', min($regions) >= 6, json_encode($regions));

// ---- similar recipes
$all = [
    ['id' => 1, 'category' => 'main', 'region' => 'North', 'diet' => 'veg', 'keys' => ['paneer', 'tomato', 'cream', 'salt']],
    ['id' => 2, 'category' => 'main', 'region' => 'North', 'diet' => 'veg', 'keys' => ['paneer', 'tomato', 'cream', 'butter']],
    ['id' => 3, 'category' => 'sweet', 'region' => 'East', 'diet' => 'veg', 'keys' => ['milk', 'sugar']],
    ['id' => 4, 'category' => 'main', 'region' => 'South', 'diet' => 'non-veg', 'keys' => ['chicken', 'tomato', 'salt']],
];
$sim = similar_recipes($all[0], $all, 2, ['salt']);
check('similar: best match first', 2, $sim[0]['id']);
check('similar: excludes itself', false, in_array(1, array_column($sim, 'id'), true));
check('similar: limit', 2, count($sim));

// ---- reviews
[$d, $err] = validate_review(['author' => "  Asha\x07  K ", 'rating' => '5', 'body' => "Lovely!\r\n\r\n\r\n\r\nMade it twice.", 'website' => '']);
check('review: valid', [], $err);
check('review: author cleaned', 'Asha K', $d['author']);
check('review: newlines collapsed', "Lovely!\n\nMade it twice.", $d['body']);
check('review: rating int', 5, $d['rating']);
[, $err] = validate_review(['author' => 'A', 'rating' => '9', 'body' => 'short']);
ok('review: author/rating/body errors', isset($err['author'], $err['rating'], $err['body']));
[, $err] = validate_review(['author' => 'Bot', 'rating' => '5', 'body' => 'Great recipe, really great.', 'website' => 'http://spam.example']);
ok('review: honeypot flagged', isset($err['spam']));
[, $err] = validate_review(['author' => 'Spammer', 'rating' => '4', 'body' => 'buy http://a.example and http://b.example now']);
ok('review: links rejected', isset($err['body']));
[, $err] = validate_review(['author' => ['x'], 'rating' => [], 'body' => null]);
ok('review: garbage input does not crash', isset($err['author'], $err['rating'], $err['body']));
[$d, ] = validate_review(['author' => 'Ravi', 'rating' => '4', 'body' => "Nice \u{202E}reversed\u{200B} text"]);
check('review: bidi/zero-width controls stripped', 'Nice reversed text', $d['body']);
$key = str_repeat('k', 64);
$vis = visitor_hash('203.0.113.7', $key);
check('visitor hash is hex 64', 64, strlen($vis));
ok('visitor hash hides ip', !str_contains($vis, '203'));
$tok = review_token($key, 12, $vis, 1000);
check('token ok', 'ok', review_token_check($tok, $key, 12, $vis, 1010));
check('token too fast', 'too-fast', review_token_check($tok, $key, 12, $vis, 1001));
check('token expired', 'expired', review_token_check($tok, $key, 12, $vis, 1000 + 86401));
check('token other recipe', 'invalid', review_token_check($tok, $key, 13, $vis, 1010));
check('token other visitor', 'invalid', review_token_check($tok, $key, 12, visitor_hash('198.51.100.1', $key), 1010));
check('token other key', 'invalid', review_token_check($tok, str_repeat('z', 64), 12, $vis, 1010));
check('token tampered time', 'invalid', review_token_check('999.' . substr($tok, 5), $key, 12, $vis, 1010));
check('token garbage', 'invalid', review_token_check(['x'], $key, 12, $vis, 1010));
check('rate limit: under', false, review_rate_limited(2, 9));
check('rate limit: burst', true, review_rate_limited(3, 3));
check('rate limit: daily', true, review_rate_limited(0, 10));
check('origin: same host', true, origin_allowed('http://127.0.0.1:8000', '127.0.0.1:8000'));
check('origin: https domain', true, origin_allowed('https://rasoi.example.in', 'rasoi.example.in'));
check('origin: other site', false, origin_allowed('https://evil.example', 'rasoi.example.in'));
check('origin: other port', false, origin_allowed('http://127.0.0.1:9999', '127.0.0.1:8000'));
check('origin: suffix trick', false, origin_allowed('https://rasoi.example.in.evil.example', 'rasoi.example.in'));
check('origin: missing header allowed (token still applies)', true, origin_allowed(null, 'x'));
check('stars', '★★★★☆', stars_text(4.4));

// ---- CSV
check('csv guard formula', "'=HYPERLINK(\"x\")", csv_guard('=HYPERLINK("x")'));
check('csv guard plus', "'+91 99", csv_guard('+91 99'));
check('csv guard plain', 'Dal', csv_guard('Dal'));
check('csv unguard', '=1+1', csv_unguard("'=1+1"));
check('csv unguard leaves apostrophes', "'tis", csv_unguard("'tis"));
$recipe = [
    'slug' => 'jeera-rice', 'title' => 'Jeera Rice', 'title_hi' => 'जीरा चावल', 'region' => 'North', 'cuisine' => 'Punjabi', 'category' => 'rice',
    'diet' => 'veg', 'spice' => 0, 'tags' => 'vegan,gluten-free', 'prep_minutes' => 5, 'cook_minutes' => 20, 'servings' => 4, 'accent' => '#CA8A04',
    'description' => '=cmd|evil', 'advance_prep' => null, 'serving_tips' => 'Serve with dal, raita.', 'substitutions' => "Use ghee.\nAdd peas.",
    'ingredients' => [
        ['name' => 'Basmati rice', 'quantity' => 1.0, 'unit' => 'cup', 'note' => 'washed, soaked', 'search_term' => 'basmati rice'],
        ['name' => 'Salt', 'quantity' => null, 'unit' => '', 'note' => '', 'search_term' => null],
        ['name' => 'Cumin | seeds', 'quantity' => 1.5, 'unit' => 'tsp', 'note' => '', 'search_term' => 'jeera'],
    ],
    'steps' => [['instruction' => 'Temper cumin in ghee.', 'timer_seconds' => null], ['instruction' => 'Cook covered.', 'timer_seconds' => 900]],
];
$csv = csv_encode([recipe_to_csv_row($recipe)]);
ok('csv starts with BOM + header', str_starts_with($csv, "\xEF\xBB\xBFslug,title,title_hi"));
ok('csv keeps Hindi', str_contains($csv, 'जीरा चावल'));
ok('csv neutralises formula cell', str_contains($csv, "'=cmd|evil"));
[$items, $errs] = csv_parse_recipes($csv);
check('csv parse: no errors', [], $errs);
check('csv parse: 1 row', 1, count($items));
[$data, $verr] = validate_recipe_input($items[0]['input']);
check('csv roundtrip validates', [], $verr);
check('csv roundtrip title', 'Jeera Rice', $data['title']);
check('csv roundtrip hindi', 'जीरा चावल', $data['title_hi']);
check('csv roundtrip description restored', '=cmd|evil', $data['description']);
check('csv roundtrip tags', ['vegan', 'gluten-free'], $data['tags']);
check('csv roundtrip spice', 0, $data['spice']);
check('csv roundtrip ingredients', 3, count($data['ingredients']));
check('csv roundtrip to-taste qty', null, $data['ingredients'][1]['quantity']);
check('csv roundtrip pipe in name made safe', 'Cumin / seeds', $data['ingredients'][2]['name']);
check('csv roundtrip search term', 'basmati rice', $data['ingredients'][0]['search_term']);
check('csv roundtrip timer', 900, $data['steps'][1]['timer_seconds']);
check('csv roundtrip no timer', null, $data['steps'][0]['timer_seconds']);
check('csv roundtrip subs', "Use ghee.\nAdd peas.", $data['substitutions']);
[$i2, $e2] = csv_parse_recipes("title,region\nX,North\n");
ok('csv: missing columns rejected', $e2 && str_contains($e2[0], 'Missing column'));
[, $e3] = csv_parse_recipes("\xC3\x28 not utf8");
ok('csv: non-UTF-8 rejected', $e3 && str_contains($e3[0], 'UTF-8'));
[, $e4] = csv_parse_recipes(str_repeat('x', CSV_MAX_BYTES + 1));
ok('csv: size cap', $e4 && str_contains($e4[0], '2 MB'));
[$i5, ] = csv_parse_recipes("title,region,category,diet,description,ingredients,steps\nPoha,West,breakfast,veg,Quick.,\"1 | cup | Poha\nSalt\",\"Rinse. | 2\nCook.\"\n");
[$d5, $e5] = validate_recipe_input($i5[0]['input']);
check('csv: short ingredient forms + defaults', [], $e5);
check('csv: "Salt" alone is to taste', null, $d5['ingredients'][1]['quantity']);
check('csv: default spice mild', 1, $d5['spice']);

// ---- recipe form v2 fields
[$d6, $e6] = validate_recipe_input(['title' => 'X', 'region' => 'East', 'category' => 'side', 'diet' => 'veg', 'description' => 'd', 'spice' => '7',
    'tags' => ['vegan', 'evil'], 'title_hi' => ' हिंदी ', 'cuisine' => 'Odia', 'ing' => ['name' => ['a']], 'step' => ['text' => ['b']]]);
ok('form: spice range enforced', isset($e6['spice']));
check('form: tags whitelisted', ['vegan'], $d6['tags']);
check('form: hindi trimmed', 'हिंदी', $d6['title_hi']);
check('form: side course allowed', false, isset($e6['category']));

// ---- i18n
check('bi renders both, escaped', '<span data-l="en">A&lt;b&gt;</span><span data-l="hi" lang="hi">ए</span>', bi('A<b>', 'ए'));
check('bi without hindi', "What's", bi("What's", null));
check('t english', 'Recipes', tr('nav.recipes'));
check('t hindi', 'व्यंजन', tr('nav.recipes', 'hi'));
ok('t_attr has both languages', str_contains(t_attr('placeholder', 'search.ph'), 'data-placeholder-hi="पनीर'));
ok('every tag has a Hindi label', count(array_filter(array_keys(TAGS), static fn($k) => tr('tag.' . $k, 'hi') === TAGS[$k])) === 0);
ok('i18n json is safe in a script block', !str_contains(i18n_json(['r.']), '</'));

echo "$pass passed, $fail failed\n";
exit($fail === 0 ? 0 : 1);
