<?php
// Build check for the nutrient table: lists recipe ingredients that tools/nutrients.json has no row for, and
// quantities whose unit can't be turned into grams. Those are left out of the per-serving numbers, so this WARNS and
// never fails (exit 0). Add a row to tools/make_nutrients.py and run it to fix one.
//   php tools/check_nutrients.php [tools/recipes.json]
declare(strict_types=1);
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
require dirname(__DIR__) . '/includes/helpers.php';
require dirname(__DIR__) . '/includes/ingredients.php';

$file = $argv[1] ?? dirname(__DIR__) . '/tools/recipes.json';
$data = json_decode((string)@file_get_contents($file), true);
$recipes = $data['recipes'] ?? $data;
if (!is_array($recipes)) {
    fwrite(STDERR, "cannot read recipes from $file\n");
    exit(0);
}
$unknown = nutrition_unknown_report($recipes);
$units = [];
$goals = array_fill_keys(HEALTH_GOALS, 0);
foreach ($recipes as $r) {
    foreach ($r['ingredients'] ?? [] as $i) {
        $food = nutrient_food((string)$i['name'], $i['search_term'] ?? null);
        $q = $i['quantity'] === null ? null : (float)$i['quantity'];
        if ($food && nutrient_grams($food, $q, (string)$i['unit'], (string)($i['note'] ?? '')) === null) {
            $units[] = ($r['slug'] ?? '?') . ': ' . $i['name'] . ' (' . ($i['unit'] === '' ? 'a count' : $i['unit']) . ')';
        }
    }
    foreach (recipe_goals($r) as $g) {
        $goals[$g]++;
    }
}
printf("nutrients: %d foods in tools/nutrients.json, %d recipes checked\n", count(nutrient_table()['foods']), count($recipes));
foreach ($unknown as $name => $n) {
    printf("warning: no nutrient data for \"%s\" (%d recipe%s)\n", $name, $n, $n === 1 ? '' : 's');
}
foreach ($units as $u) {
    printf("warning: can't convert to grams: %s\n", $u);
}
echo 'goals: ' . implode(', ', array_map(static fn($g, $n) => "$g $n", array_keys($goals), $goals)) . "\n";
exit(0);
