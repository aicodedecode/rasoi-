<?php
// Nutrition engine and health goals. Pure functions, no database. Tested in tests/health.php.
//
// Per-serving nutrition is worked out from each ingredient's grams and the IFCT 2017-based table in
// tools/nutrients.json (per 100 g as bought; USDA FoodData Central for foods IFCT does not list).
// The goal tags (high-protein, diabetes-friendly, ...) are computed from those numbers with the
// thresholds in HEALTH_THRESHOLDS; docs/HEALTH.md explains each one and where it comes from.
// Everything here is approximate on purpose and is general guidance, not medical advice.
declare(strict_types=1);

/** Goal keys, in the order the hub, the badges and the filter list them. */
const HEALTH_GOALS = ['high-protein', 'weight', 'high-fibre', 'iron-rich', 'diabetes', 'heart', 'easy-digest', 'salad', 'soup'];

/**
 * Per-serving thresholds (see docs/HEALTH.md for the reasoning and sources).
 *  protein_main / protein_light: high-protein for meals (main, rice, street food) / everything else; and protein must give
 *      at least protein_energy of the dish's energy (ICMR-NIN: 10–15 % is the usual diet, so 15 % is "more than usual").
 *  fibre: 20 % of ICMR-NIN's ~30 g/day (15 g per 1000 kcal).
 *  iron: 25 % of the ICMR-NIN 2020 EAR for adult women (15 mg/day), rounded up to 4 mg.
 *  diabetes: no added sugar, fibre ≥ diabetes_fibre, available carbs ≤ carbs_max, saturated fat ≤ diabetes_satfat,
 *      energy ≤ diabetes_kcal,
 *      not deep-fried, and at least whole_share of the carbs from legumes / whole grains / millets (waived for
 *      low-carb dishes, under lowcarb g of carbs).
 *  heart: sodium ≤ sodium mg (under a third of WHO's < 2000 mg/day), saturated fat ≤ satfat g, not deep-fried,
 *      ≤ 10 g added sugar; not for sweets and drinks.
 *  weight: energy ≤ kcal_main (meals) / kcal_light (others), fat ≤ weight_fat_energy of the energy, not deep-fried,
 *      added sugar ≤ weight_sugar g, and some protein or fibre to keep you full.
 */
const HEALTH_THRESHOLDS = [
    'protein_main' => 20, 'protein_light' => 10, 'protein_energy' => 0.15,
    'fibre' => 6,
    'iron' => 4.0,
    'diabetes_fibre' => 4, 'carbs_max' => 45, 'whole_share' => 0.4, 'lowcarb' => 15, 'diabetes_satfat' => 7, 'diabetes_kcal' => 500,
    'sodium' => 600, 'satfat' => 5,
    'kcal_main' => 400, 'kcal_light' => 250, 'weight_fat_energy' => 0.4, 'weight_sugar' => 5, 'weight_protein' => 6, 'weight_fibre' => 3,
    'easy_spice' => 2, 'easy_fat' => 20,
];
/** Meals use the higher protein and energy bars; every other course is a light dish. */
const MEAL_CATEGORIES = ['main', 'rice', 'street'];
/** Courses that never get the diet goals (sweets and drinks are treats or sides of a meal). */
const TREAT_CATEGORIES = ['sweet', 'drink'];
/** Hand-picked gentle, bland dishes for sick days (recipes can also carry the "easy-digest" tag in their data). */
const EASY_DIGEST_SLUGS = ['moong-dal-khichdi', 'idli', 'tomato-rasam', 'ven-pongal', 'dalma', 'kanda-poha', 'sabudana-khichdi', 'appam'];
const SALAD_RX = '/\b(salad|kosambari|kachumber|koshimbir|sundal|chaat salad)\b/i';
const SOUP_RX = '/\b(soup|shorba|rasam|saaru|thukpa|yakhni soup|broth)\b/i';

/** The table: ['generic_units' => [...], 'foods' => [[key, match, per100, units?, src, flags...], ...]]. */
function nutrient_table(): array
{
    static $t = null;
    if ($t === null) {
        $file = dirname(__DIR__) . '/tools/nutrients.json';
        $t = json_decode((string)@file_get_contents($file), true);
        if (!is_array($t) || !isset($t['foods'])) {
            throw new RuntimeException("Nutrient table not found or invalid: $file (run python3 tools/make_nutrients.py)");
        }
        foreach ($t['foods'] as &$f) {
            $f['rx'] = '/' . $f['match'] . '/u';
        }
        unset($f);
    }
    return $t;
}

/** The nutrient row for one ingredient (first matching row wins), or null when the table has nothing for it. */
function nutrient_food(string $name, ?string $search = null): ?array
{
    static $cache = [];
    $text = mb_strtolower(trim(preg_replace('/\s+/', ' ', $name . ' ' . ($search ?? '')) ?? ''));
    if (array_key_exists($text, $cache)) {
        return $cache[$text];
    }
    foreach (nutrient_table()['foods'] as $f) {
        if (preg_match($f['rx'], $text)) {
            return $cache[$text] = $f;
        }
    }
    return $cache[$text] = null;
}

/** Grams for a quantity + unit of a table food, or null when the unit can't be converted. "To taste" is zero. */
function nutrient_grams(?array $food, ?float $qty, string $unit, string $note = ''): ?float
{
    if ($qty === null) {
        return 0.0;
    }
    if ($food === null) {
        return null;
    }
    $unit = mb_strtolower(trim($unit));
    $per = $food['units'] ?? [];
    $generic = nutrient_table()['generic_units'];
    if (isset($per[$unit])) {
        $g = $qty * $per[$unit];
    } elseif ($unit !== '' && isset($generic[$unit])) {
        $g = $qty * $generic[$unit];
    } else {
        return null;
    }
    // Deep-frying oil is mostly left in the pan: count roughly what the food absorbs.
    if (preg_match('/\bfor (deep[- ])?frying\b/', mb_strtolower($note))) {
        $g *= 0.1;
    }
    return (float)$g;
}

/**
 * Approximate nutrition per serving.
 * $ingredients: [['name','quantity','unit','note','search_term'], ...]
 * Returns kcal (rounded to 10), protein, carbs, fat (g, int), fibre, satfat, iron (1 decimal), calcium, sodium
 * (mg, rounded to 10), sugar (added sugar, g), counted/total ingredients, unknown (names with no nutrient data),
 * share (fraction of the carbs from legume / whole / refined foods), fried_parts (an already-fried ingredient),
 * and raw (the unrounded per-serving values).
 */
function recipe_nutrition(array $ingredients, int $servings): array
{
    $names = ['kcal', 'protein', 'carbs', 'fat', 'fibre', 'satfat', 'iron', 'calcium', 'sodium', 'sugar'];
    $tot = array_fill_keys($names, 0.0);
    $carb = ['legume' => 0.0, 'whole' => 0.0, 'refined' => 0.0];
    $known = 0;
    $unknown = [];
    $friedParts = false;
    foreach ($ingredients as $i) {
        $food = nutrient_food((string)$i['name'], $i['search_term'] ?? ($i['search'] ?? null));
        $q = $i['quantity'] === null ? null : (float)$i['quantity'];
        $g = $food === null && $q === null ? 0.0 : nutrient_grams($food, $q, (string)($i['unit'] ?? ''), (string)($i['note'] ?? ''));
        if ($food === null || $g === null) {
            if ($food === null) {
                $unknown[] = (string)$i['name'];
            }
            continue;
        }
        foreach ($names as $k) {
            $tot[$k] += (float)$food['per100'][$k] * $g / 100;
        }
        $c = (float)$food['per100']['carbs'] * $g / 100;
        foreach ($carb as $k => $_) {
            if (!empty($food[$k])) {
                $carb[$k] += $c;
            }
        }
        if (!empty($food['fried']) && $g > 0) {
            $friedParts = true;
        }
        $known++;
    }
    $s = max(1, $servings);
    $raw = array_map(static fn($v) => $v / $s, $tot);
    $share = array_map(static fn($v) => $tot['carbs'] > 0 ? $v / $tot['carbs'] : 0.0, $carb);
    return [
        'kcal'    => (int)(round($raw['kcal'] / 10) * 10),
        'protein' => (int)round($raw['protein']),
        'carbs'   => (int)round($raw['carbs']),
        'fat'     => (int)round($raw['fat']),
        'fibre'   => round($raw['fibre'], 1),
        'satfat'  => round($raw['satfat'], 1),
        'iron'    => round($raw['iron'], 1),
        'calcium' => (int)(round($raw['calcium'] / 10) * 10),
        'sodium'  => (int)(round($raw['sodium'] / 10) * 10),
        'sugar'   => (int)round($raw['sugar']),
        'counted' => $known,
        'total'   => count($ingredients),
        'unknown' => $unknown,
        'share'   => $share,
        'fried_parts' => $friedParts,
        'raw'     => $raw,
    ];
}

/** True when the dish is deep-fried: frying oil in the list, "deep-fry" in the method, or an already-fried ingredient. */
function recipe_is_fried(array $r, ?array $n = null): bool
{
    foreach ($r['ingredients'] ?? [] as $i) {
        if (preg_match('/\bfor (deep[- ])?frying\b/i', (string)($i['note'] ?? ''))) {
            return true;
        }
    }
    foreach ($r['steps'] ?? [] as $s) {
        if (preg_match('/\bdeep[- ]?fr(y|ies|ied|ying)\b/i', (string)($s['instruction'] ?? $s['text'] ?? ''))) {
            return true;
        }
    }
    $n ??= recipe_nutrition($r['ingredients'] ?? [], (int)($r['servings'] ?? 1));
    return (bool)$n['fried_parts'];
}

/** Raw tag list of a recipe (the data may carry tags, such as easy-digest, that parse_tags() does not know yet). */
function recipe_raw_tags(array $r): array
{
    $t = $r['tags'] ?? [];
    return is_array($t) ? array_map('strval', $t) : array_values(array_filter(array_map('trim', explode(',', (string)$t))));
}

/**
 * Health goals a recipe meets, in HEALTH_GOALS order. $r needs category, servings, ingredients and (for the fried
 * check) steps; tags, spice, slug and title refine easy-digest, salad and soup.
 */
function recipe_goals(array $r, ?array $n = null): array
{
    $T = HEALTH_THRESHOLDS;
    $n ??= recipe_nutrition($r['ingredients'] ?? [], (int)($r['servings'] ?? 1));
    $raw = $n['raw'];
    $cat = (string)($r['category'] ?? 'main');
    $meal = in_array($cat, MEAL_CATEGORIES, true);
    $treat = in_array($cat, TREAT_CATEGORIES, true);
    $fried = recipe_is_fried($r, $n);
    $tags = recipe_raw_tags($r);
    $title = (string)($r['title'] ?? '') . ' ' . (string)($r['slug'] ?? '');
    $kcal = max(1.0, $raw['kcal']);
    $goals = [];

    if ($cat !== 'sweet' && $raw['protein'] >= ($meal ? $T['protein_main'] : $T['protein_light']) && $raw['protein'] * 4 / $kcal >= $T['protein_energy']) {
        $goals[] = 'high-protein';
    }
    if (!$treat && !$fried && $raw['kcal'] <= ($meal ? $T['kcal_main'] : $T['kcal_light']) && $raw['fat'] * 9 / $kcal <= $T['weight_fat_energy']
        && $raw['sugar'] <= $T['weight_sugar']
        && ($raw['protein'] >= $T['weight_protein'] || $raw['fibre'] >= $T['weight_fibre'])) {
        $goals[] = 'weight';
    }
    if ($raw['fibre'] >= $T['fibre']) {
        $goals[] = 'high-fibre';
    }
    if ($raw['iron'] >= $T['iron']) {
        $goals[] = 'iron-rich';
    }
    $base = $raw['carbs'] < $T['lowcarb'] || ($n['share']['legume'] + $n['share']['whole']) >= $T['whole_share'];
    if (!$treat && !$fried && $raw['sugar'] < 0.5 && $raw['fibre'] >= $T['diabetes_fibre'] && $raw['carbs'] <= $T['carbs_max']
        && $raw['satfat'] <= $T['diabetes_satfat'] && $raw['kcal'] <= $T['diabetes_kcal'] && $base) {
        $goals[] = 'diabetes';
    }
    if (!$treat && !$fried && $raw['sodium'] <= $T['sodium'] && $raw['satfat'] <= $T['satfat'] && $raw['sugar'] <= 10) {
        $goals[] = 'heart';
    }
    $easy = in_array('easy-digest', $tags, true) || in_array((string)($r['slug'] ?? ''), EASY_DIGEST_SLUGS, true);
    if ($easy && !$fried && (int)($r['spice'] ?? 1) <= $T['easy_spice'] && $raw['fat'] <= $T['easy_fat']) {
        $goals[] = 'easy-digest';
    }
    if ($cat === 'salad' || preg_match(SALAD_RX, $title)) {
        $goals[] = 'salad';
    }
    if ($cat === 'soup' || preg_match(SOUP_RX, $title)) {
        $goals[] = 'soup';
    }
    return $goals;
}

/**
 * Hub metadata per goal: anchor id, the nutrient it is sorted by (and direction), how the value is shown,
 * and whether the card needs the medical disclaimer. Labels and tips live in includes/i18n.php (goal.*, goaltip.*).
 */
function health_goal_meta(): array
{
    return [
        'high-protein' => ['id' => 'gym', 'sort' => 'protein', 'dir' => -1, 'unit' => 'g', 'show' => 'protein', 'medical' => false],
        'weight'       => ['id' => 'weight', 'sort' => 'kcal', 'dir' => 1, 'unit' => 'kcal', 'show' => 'kcal', 'medical' => false],
        'high-fibre'   => ['id' => 'fibre', 'sort' => 'fibre', 'dir' => -1, 'unit' => 'g', 'show' => 'fibre', 'medical' => false],
        'iron-rich'    => ['id' => 'iron', 'sort' => 'iron', 'dir' => -1, 'unit' => 'mg', 'show' => 'iron', 'medical' => false],
        'diabetes'     => ['id' => 'diabetes', 'sort' => 'fibre', 'dir' => -1, 'unit' => 'g', 'show' => 'carbs', 'medical' => true],
        'heart'        => ['id' => 'heart', 'sort' => 'sodium', 'dir' => 1, 'unit' => 'mg', 'show' => 'sodium', 'medical' => true],
        'easy-digest'  => ['id' => 'sick', 'sort' => 'fat', 'dir' => 1, 'unit' => 'kcal', 'show' => 'kcal', 'medical' => false],
        'salad'        => ['id' => 'salad', 'sort' => 'protein', 'dir' => -1, 'unit' => 'g', 'show' => 'protein', 'medical' => false],
        'soup'         => ['id' => 'soup', 'sort' => 'kcal', 'dir' => 1, 'unit' => 'kcal', 'show' => 'kcal', 'medical' => false],
    ];
}

/** Daily protein for strength training, [low, high] g/day at 1.6–2.2 g per kg (ISSN; Morton 2018; Schoenfeld & Aragon 2018). */
function protein_target(float $kg): array
{
    return [(int)round($kg * 1.6), (int)round($kg * 2.2)];
}

/** Protein per meal, g, at 0.4 g/kg over four meals (Schoenfeld & Aragon 2018). */
function protein_per_meal(float $kg): int
{
    return (int)round($kg * 0.4);
}

/** Ingredient names with no nutrient data, with how many recipes use each, most used first. For the build check. */
function nutrition_unknown_report(array $recipes): array
{
    $out = [];
    foreach ($recipes as $r) {
        foreach ($r['ingredients'] ?? [] as $i) {
            if (nutrient_food((string)$i['name'], $i['search_term'] ?? null) === null) {
                $out[(string)$i['name']] = ($out[(string)$i['name']] ?? 0) + 1;
            }
        }
    }
    arsort($out);
    return $out;
}
