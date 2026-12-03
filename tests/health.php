<?php
// Health modes: the IFCT-based nutrient engine (tools/nutrients.json), unit -> gram conversions,
// computed goal tags with their documented thresholds (docs/HEALTH.md) and the /health/ hub page.
// Run: php tests/health.php
declare(strict_types=1);
require __DIR__ . '/../includes/helpers.php';
require __DIR__ . '/../includes/ingredients.php';
require __DIR__ . '/../includes/i18n.php';

$pass = 0; $fail = 0;
function check(string $name, $expected, $actual): void {
    global $pass, $fail;
    if ($expected === $actual) { $pass++; return; }
    $fail++;
    fwrite(STDERR, "FAIL: $name\n  expected: " . var_export($expected, true) . "\n  actual:   " . var_export($actual, true) . "\n");
}
function ok(string $name, bool $cond, string $info = ''): void { check($name . ($info !== '' ? " ($info)" : ''), true, $cond); }
function near(string $name, float $want, ?float $got, float $tol): void { ok($name, $got !== null && abs($want - $got) <= $tol, 'want ' . $want . ' ±' . $tol . ', got ' . var_export($got, true)); }
function ing(string $name, ?float $qty, string $unit = '', string $note = '', ?string $search = null): array {
    return ['name' => $name, 'quantity' => $qty, 'unit' => $unit, 'note' => $note, 'search_term' => $search];
}
function recipe(array $ingredients, int $servings = 1, string $category = 'main', array $extra = []): array {
    return $extra + ['id' => 1, 'slug' => 'test', 'title' => 'Test', 'category' => $category, 'tags' => '', 'spice' => 1, 'servings' => $servings,
                     'ingredients' => $ingredients, 'steps' => [['instruction' => 'Cook it.', 'timer_seconds' => null]]];
}

// ---------------------------------------------------------------- the table
$tab = nutrient_table();
$foods = $tab['foods'];
ok('nutrients.json has 300+ foods', count($foods) >= 300, (string)count($foods));
$keys = array_column($foods, 'key');
check('food keys are unique', count($keys), count(array_unique($keys)));
$fields = ['kcal', 'protein', 'carbs', 'fat', 'fibre', 'satfat', 'iron', 'calcium', 'sodium', 'sugar'];
$bad = [];
foreach ($foods as $fd) {
    if (@preg_match('/' . $fd['match'] . '/u', '') === false) { $bad[] = $fd['key'] . ' regex'; }
    foreach ($fields as $k) {
        if (!isset($fd['per100'][$k]) || !is_numeric($fd['per100'][$k]) || $fd['per100'][$k] < 0) { $bad[] = $fd['key'] . " $k"; }
    }
    if ($fd['per100']['protein'] + $fd['per100']['carbs'] + $fd['per100']['fat'] + $fd['per100']['fibre'] > 101) { $bad[] = $fd['key'] . ' > 100 g'; }
    if (($fd['src'] ?? '') === '') { $bad[] = $fd['key'] . ' no source'; }
}
ok('every food: valid regex, all 10 nutrients, a source, macros under 100 g', !$bad, implode('; ', array_slice($bad, 0, 6)));
ok('most rows come straight from IFCT 2017', count(array_filter($foods, static fn($x) => str_starts_with($x['src'], 'IFCT'))) >= 180);
foreach (['toor dal', 'moong dal', 'masoor dal', 'chana dal', 'urad dal', 'rajma', 'chickpeas', 'kala chana', 'ragi flour', 'jowar', 'bajra', 'quinoa', 'oats',
          'soya chunks', 'soya bean', 'tofu', 'paneer', 'egg', 'egg white', 'chicken', 'chicken breast', 'fish', 'prawns', 'spinach', 'methi leaves',
          'amaranth leaves', 'moringa leaves', 'sprouted moong', 'almonds', 'peanuts', 'flax seeds', 'chia seeds', 'garden cress seeds', 'sesame seeds',
          'ghee', 'mustard oil', 'jaggery', 'sugar', 'honey', 'salt', 'turmeric', 'cumin', 'curd', 'milk'] as $k) {
    ok("table covers $k", in_array($k, $keys, true));
}

// ---------------------------------------------------------------- matching
foreach ([['Toor dal', null, 'toor dal'], ['Yellow moong dal', 'moong dal', 'moong dal'], ['Whole green moong', 'green moong', 'whole moong'],
          ['Sprouted moong', null, 'sprouted moong'], ['Moong sprouts', null, 'sprouted moong'], ['Coconut milk', null, 'coconut milk'],
          ['Coconut oil', null, 'coconut oil'], ['Oil (groundnut)', null, 'groundnut oil'], ['Ghee or oil', 'ghee', 'ghee'], ['Peanuts', null, 'peanuts'],
          ['Buttermilk (chaas)', 'buttermilk', 'buttermilk'], ['Butter', 'amul butter', 'butter'], ['White butter (makkhan)', null, 'white butter'],
          ['Tamarind chutney', 'imli chutney', 'sweet chutney'], ['Green chutney', null, 'chutney'], ['Shallots (sambar onions)', null, 'shallots'],
          ['Fried onions (birista)', null, 'fried onion'], ['Cooked rice', null, 'cooked rice'], ['Rice flour', null, 'rice flour'],
          ['Ragi flour', null, 'ragi flour'], ['Broken wheat (dalia)', null, 'broken wheat'], ['Roasted chana dal (dalia)', null, 'roasted chana'],
          ['Chicken stock', null, 'chicken stock'], ['Boneless chicken', null, 'chicken'], ['Kashmiri red chilli powder', null, 'red chilli powder'],
          ['Sambar powder', null, 'blend'], ['Salt', null, 'salt'], ['Black salt', 'kala namak', 'black salt'], ['Ice cubes', null, 'water'],
          ['Rose water', null, 'rose water'], ['Fresh methi leaves', null, 'methi leaves'], ['Kasuri methi', null, 'kasuri methi'],
          ['Fenugreek seeds (methi)', null, 'fenugreek seeds'], ['Soya chunks', null, 'soya chunks'], ['Firm tofu', null, 'tofu'],
          ['Hung curd', null, 'hung curd'], ['Thick curd (dahi)', 'curd', 'curd'], ['Lauki (bottle gourd)', null, 'bottle gourd'],
          ['Mixed vegetables', 'drumstick', 'mixed vegetables'], ['Drumstick', null, 'drumstick'], ['Moringa leaves', null, 'moringa leaves']] as [$n, $s, $want]) {
    check("match '$n'", $want, nutrient_food($n, $s)['key'] ?? null);
}
check('unknown ingredient -> null', null, nutrient_food('Unobtainium shavings'));

// ---------------------------------------------------------------- unit -> grams
$g = static fn(string $name, ?float $q, string $u, string $note = '') => nutrient_grams(nutrient_food($name), $q, $u, $note);
check('1 cup toor dal = 200 g', 200.0, $g('Toor dal', 1.0, 'cup'));
check('1 cup atta = 120 g', 120.0, $g('Atta', 1.0, 'cup'));
check('1 cup besan = 92 g', 92.0, $g('Besan', 1.0, 'cup'));
check('2 tbsp ghee = 26 g', 26.0, $g('Ghee', 2.0, 'tbsp'));
check('1 tbsp oil = 13.5 g', 13.5, $g('Oil', 1.0, 'tbsp'));
check('1 tsp salt = 6 g', 6.0, $g('Salt', 1.0, 'tsp'));
check('1 l milk = 1030 g', 1030.0, $g('Milk', 1.0, 'l'));
check('500 g chicken', 500.0, $g('Chicken', 500.0, 'g'));
check('0.5 kg curd', 500.0, $g('Curd', 0.5, 'kg'));
check('250 ml water', 250.0, $g('Water', 250.0, 'ml'));
check('3 onions = 330 g', 330.0, $g('Onions', 3.0, ''));
check('12 shallots = 120 g (not 12 onions)', 120.0, $g('Shallots', 12.0, ''));
check('2 eggs = 100 g', 100.0, $g('Eggs', 2.0, ''));
check('4 cloves garlic = 16 g', 16.0, $g('Garlic', 4.0, 'cloves'));
check('1 inch ginger = 6 g', 6.0, $g('Ginger', 1.0, 'inch'));
check('a whole spice counts 0.5 g', 0.5, $g('Garam masala', 1.0, ''));
check('1 bunch spinach = 250 g', 250.0, $g('Spinach', 1.0, 'bunch'));
check('generic unit fallback: 1 cup chopped cucumber', 120.0, $g('Cucumber', 1.0, 'cup'));
check('to taste counts zero', 0.0, $g('Salt', null, ''));
check('deep-frying oil: only ~10% is absorbed', 21.8, round($g('Oil', 1.0, 'cup', 'for deep frying'), 1));
check('shallow-frying oil counts in full', 54.0, $g('Oil', 4.0, 'tbsp', 'for shallow frying'));
check('a count of something with no piece weight -> null', null, $g('Toor dal', 2.0, ''));
check('unknown unit -> null', null, $g('Chicken', 2.0, 'fistful'));

// ---------------------------------------------------------------- per-serving maths (hand-checked against IFCT 2017)
$n = recipe_nutrition([ing('Toor dal', 1.0, 'cup')], 4);   // 200 g IFCT B021: 22 g protein / 100 g, 9.06 g fibre, 3.9 mg iron
near('toor dal protein per serving', 10.9, $n["raw"]["protein"], 0.2);
near('toor dal fibre per serving', 4.5, $n['fibre'], 0.1);
near('toor dal iron per serving', 1.95, $n['iron'], 0.1);
check('rounded protein is an int', 11, $n['protein']);
$salt = recipe_nutrition([ing('Salt', 1.0, 'tsp')], 4);     // 6 g * 38758 mg / 100 g = 2325 mg -> 581 per serving
check('salt -> sodium per serving (rounded to 10 mg)', 580, $salt['sodium']);
$sw = recipe_nutrition([ing('Sugar', 2.0, 'tbsp'), ing('Jaggery', 1.0, 'tbsp'), ing('Milk', 1.0, 'cup')], 1);
near('added sugar: 25 g sugar + ~12.6 g from jaggery, not the lactose in milk', 37.6, $sw["raw"]["sugar"], 0.5);
$mix = recipe_nutrition([ing('Basmati rice', 1.0, 'cup'), ing('Ghee', 1.0, 'tbsp'), ing('Salt', null), ing('Mystery herb', 1.0, 'sprig')], 2);
check('kcal per serving rounded to 10', 390, $mix['kcal']);
check('coverage: counted', 3, $mix['counted']);
check('coverage: total', 4, $mix['total']);
check('unknown ingredients are listed', ['Mystery herb'], $mix['unknown']);
ok('carb shares: rice is refined', $mix['share']['refined'] > 0.99);
$keysOut = ['kcal', 'protein', 'carbs', 'fat', 'fibre', 'satfat', 'iron', 'calcium', 'sodium', 'sugar', 'counted', 'total', 'unknown'];
ok('recipe_nutrition returns every documented key', !array_diff($keysOut, array_keys($mix)));

// ---------------------------------------------------------------- goal tags and their thresholds
$T = HEALTH_THRESHOLDS;
check('threshold: high-protein main', 20, $T['protein_main']);
check('threshold: high-protein light dish', 10, $T['protein_light']);
check('threshold: high fibre', 6, $T['fibre']);
check('threshold: iron-rich (25% of ICMR women EAR 15 mg, rounded)', 4.0, $T['iron']);
check('threshold: low sodium', 600, $T['sodium']);
check('threshold: diabetes carbs cap', 45, $T['carbs_max']);
check('threshold: diabetes fibre floor', 4, $T['diabetes_fibre']);
$goals = static fn(array $r) => recipe_goals($r);

$soyaMain = recipe([ing('Soya chunks', 100.0, 'g'), ing('Onion', 1.0, ''), ing('Tomato', 1.0, ''), ing('Oil', 1.0, 'tbsp'), ing('Salt', 0.5, 'tsp')], 2);
ok('soya chunk curry is high-protein', in_array('high-protein', $goals($soyaMain), true), json_encode(recipe_nutrition($soyaMain['ingredients'], 2)));
$riceMain = recipe([ing('Rice', 1.0, 'cup'), ing('Ghee', 1.0, 'tbsp')], 2);
ok('plain ghee rice is not high-protein', !in_array('high-protein', $goals($riceMain), true));
$snack = recipe([ing('Besan', 0.5, 'cup'), ing('Curd', 0.5, 'cup')], 1, 'snack');
$nSnack = recipe_nutrition($snack['ingredients'], 1);
ok('light dishes use the 10 g bar', $nSnack["raw"]["protein"] >= 10 && $nSnack["raw"]["protein"] < 20 && in_array('high-protein', $goals($snack), true), (string)$nSnack["raw"]["protein"]);
$sweet = recipe([ing('Paneer', 400.0, 'g'), ing('Sugar', 0.5, 'cup')], 2, 'sweet');
ok('a sweet is never tagged high-protein or weight-conscious', !array_intersect(['high-protein', 'weight', 'diabetes', 'heart'], $goals($sweet)));

$greens = recipe([ing('Spinach', 1.0, 'bunch'), ing('Bathua', 200.0, 'g'), ing('Whole masoor', 0.5, 'cup'), ing('Oil', 2.0, 'tsp'), ing('Salt', 0.25, 'tsp')], 2);
$ng = recipe_nutrition($greens['ingredients'], 2);
ok('greens + whole masoor: iron-rich', in_array('iron-rich', $goals($greens), true), (string)$ng['iron']);
ok('greens + whole masoor: high fibre', in_array('high-fibre', $goals($greens), true), (string)$ng['fibre']);
ok('greens + whole masoor: diabetes-friendly (no sugar, fibre, legume base, ≤45 g carbs)', in_array('diabetes', $goals($greens), true), json_encode($ng));
ok('greens + whole masoor: heart-healthy (low sodium, little sat fat, not fried)', in_array('heart', $goals($greens), true), json_encode($ng));

$sweetDal = recipe(array_merge($greens['ingredients'], [ing('Jaggery', 1.0, 'tsp')]), 2);
ok('any added sugar removes diabetes-friendly', !in_array('diabetes', $goals($sweetDal), true));
$friedDal = recipe(array_merge($greens['ingredients'], [ing('Oil', 1.0, 'cup', 'for deep frying')]), 2);
ok('deep-fried: not diabetes-friendly, not heart-healthy, not weight-conscious', !array_intersect(['diabetes', 'heart', 'weight'], $goals($friedDal)));
$friedSteps = $greens;
$friedSteps['steps'] = [['instruction' => 'Deep-fry the balls in batches until golden.', 'timer_seconds' => null]];
ok('deep-frying in the method also counts as fried', recipe_is_fried($friedSteps));
$salty = recipe(array_merge($greens['ingredients'], [ing('Salt', 2.0, 'tsp')]), 2);
ok('over 600 mg sodium per serving: not heart-healthy', !in_array('heart', $goals($salty), true));
$creamy = recipe(array_merge($greens['ingredients'], [ing('Fresh cream', 0.5, 'cup'), ing('Butter', 2.0, 'tbsp')]), 2);
ok('lots of saturated fat: not heart-healthy', !in_array('heart', $goals($creamy), true));
$whiteRice = recipe([ing('Rice', 1.0, 'cup'), ing('Spinach', 1.0, 'bunch'), ing('Oil', 1.0, 'tsp')], 2);
ok('white-rice based dish is not diabetes-friendly', !in_array('diabetes', $goals($whiteRice), true));
$light = recipe([ing('Moong dal', 0.5, 'cup'), ing('Bottle gourd', 2.0, 'cup'), ing('Oil', 1.0, 'tsp'), ing('Salt', 0.5, 'tsp')], 2);
ok('moong-lauki dal: weight-conscious (≤400 kcal main, not fried, no sugar)', in_array('weight', $goals($light), true), json_encode(recipe_nutrition($light['ingredients'], 2)));
$easy = recipe([ing('Rice', 0.5, 'cup'), ing('Moong dal', 0.5, 'cup')], 3, 'rice', ['tags' => 'gluten-free,easy-digest']);
ok('easy-digest comes from the recipe data (tag)', in_array('easy-digest', $goals($easy), true));
ok('curated easy-digest list includes moong-dal-khichdi', in_array('moong-dal-khichdi', EASY_DIGEST_SLUGS, true));
$salad = recipe([ing('Cucumber', 2.0, ''), ing('Tomato', 1.0, '')], 2, 'salad', ['title' => 'Kachumber Salad']);
ok('salad category -> salad', in_array('salad', $goals($salad), true));
ok('rasam / shorba / soup by name -> soup', in_array('soup', $goals(recipe([ing('Tomato', 2.0, '')], 2, 'main', ['title' => 'Tomato Rasam'])), true)
    && in_array('soup', $goals(recipe([ing('Tomato', 2.0, '')], 2, 'soup', ['title' => 'Palak Shorba'])), true));
ok('a curry is not a soup', !in_array('soup', $goals($greens), true));
check('goal order is fixed', array_keys(health_goal_meta()), HEALTH_GOALS);
foreach (HEALTH_GOALS as $gk) {
    ok("goal $gk has English + Hindi name and tip", tr('goal.' . $gk) !== 'goal.' . $gk && tr('goal.' . $gk, 'hi') !== tr('goal.' . $gk) && tr('goaltip.' . $gk, 'hi') !== 'goaltip.' . $gk);
}
check('gym protein target (1.6–2.2 g/kg)', [112, 154], protein_target(70.0));
check('protein per meal (0.4 g/kg)', 28, protein_per_meal(70.0));

// ---------------------------------------------------------------- the whole seed
$fx = json_decode((string)file_get_contents(__DIR__ . '/fixtures/seed.json'), true);
$unknown = nutrition_unknown_report($fx);
$cover = []; $tagged = array_fill_keys(HEALTH_GOALS, 0);
foreach ($fx as $r) {
    $nn = recipe_nutrition($r['ingredients'], (int)$r['servings']);
    if ($nn['counted'] / max(1, $nn['total']) < 0.95) { $cover[] = $r['slug'] . ' ' . $nn['counted'] . '/' . $nn['total']; }
    foreach (recipe_goals($r + ['steps' => []]) as $gk) { $tagged[$gk]++; }
}
ok('every seeded recipe: ≥95% of ingredients have nutrient data', !$cover, implode('; ', array_slice($cover, 0, 6)));
ok('unknown-ingredient report is a list of names with counts', is_array($unknown) && count($unknown) <= 5, json_encode($unknown));
foreach (['high-protein', 'high-fibre', 'iron-rich', 'diabetes', 'heart', 'weight', 'easy-digest', 'soup'] as $gk) {
    ok("some seeded recipes are tagged $gk", $tagged[$gk] > 0, json_encode($tagged));
}
ok('no goal swallows the whole catalogue', max($tagged) < count($fx) * 0.6, json_encode($tagged));
$byslug = array_column($fx, null, 'slug');
$rajma = recipe_nutrition($byslug['rajma-masala']['ingredients'], (int)$byslug['rajma-masala']['servings']);
ok('rajma masala: fibre ≥ 6 g per serving', $rajma['fibre'] >= 6, (string)$rajma['fibre']);
$bc = recipe_goals($byslug['butter-chicken'] + ['steps' => []]);
ok('butter chicken: high-protein but not heart-healthy', in_array('high-protein', $bc, true) && !in_array('heart', $bc, true), json_encode($bc));
$ladoo = recipe_goals($byslug['besan-ladoo'] + ['steps' => []]);
ok('besan ladoo: no health goal except maybe fibre/iron', !array_intersect(['diabetes', 'heart', 'weight', 'high-protein'], $ladoo), json_encode($ladoo));

// ---------------------------------------------------------------- hub page renders (static mode, from tools/recipes.json)
$html = (string)shell_exec(escapeshellarg(PHP_BINARY) . ' ' . escapeshellarg(__DIR__ . '/../tools/build_static.php') . ' --render=health.php --get={} --base=/rasoi- 2>&1');
ok('hub renders a full page', str_contains($html, '</html>') && str_contains($html, '<h1'), substr($html, 0, 200));
foreach (['gym', 'weight', 'fibre', 'iron', 'diabetes', 'heart', 'sick', 'salad', 'soup'] as $id) {
    ok("hub has the #$id card", str_contains($html, 'id="goal-' . $id . '"'));
}
ok('hub cards list recipes', substr_count($html, 'class="hrow"') >= 20);
ok('hub links each goal to the filtered catalogue', str_contains($html, '/rasoi-/?goal=high-protein') && str_contains($html, '/rasoi-/?goal=diabetes'));
ok('hub shows Hindi labels', str_contains($html, 'डायबिटीज़') && str_contains($html, 'प्रोटीन'));
ok('hub carries the medical disclaimer', str_contains($html, 'not medical advice') && str_contains($html, 'डॉक्टर'));
ok('hub iron tip: vitamin C, and no tea/coffee with the meal', str_contains($html, 'vitamin C') && str_contains($html, 'tea'));
ok('hub has the protein calculator', str_contains($html, 'data-protein-calc'));
ok('hub cites its sources', str_contains($html, 'ICMR-NIN') && str_contains($html, 'IFCT 2017'));

echo "$pass passed, $fail failed\n";
exit($fail ? 1 : 0);
