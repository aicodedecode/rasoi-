<?php
// Tests for admin recipe-form validation. Run: php tests/form.php
declare(strict_types=1);
require __DIR__ . '/../includes/helpers.php';
require __DIR__ . '/../includes/recipe_form.php';

$pass = 0; $fail = 0;
function ok(string $name, bool $cond): void { global $pass, $fail; if ($cond) { $pass++; } else { $fail++; fwrite(STDERR, "FAIL: $name\n"); } }

$good = [
    'title' => '  Jeera Rice ', 'region' => 'North', 'category' => 'rice', 'diet' => 'veg',
    'prep_minutes' => '5', 'cook_minutes' => '20', 'servings' => '4', 'accent' => '#CA8A04',
    'description' => 'Basmati rice tempered with cumin and ghee.', 'advance_prep' => '', 'serving_tips' => 'Serve with dal.',
    'ing' => [
        'name' => ['Basmati rice', '', 'Cumin seeds', 'Salt'],
        'quantity' => ['1', '', '1.5', ''],
        'unit' => ['cup', '', 'tsp', ''],
        'note' => ['washed', '', '', 'to taste'],
        'search' => ['basmati rice', '', 'jeera', ''],
    ],
    'step' => [
        'text' => ['Wash and soak the rice.', '   ', 'Temper cumin in ghee, add rice and water, cook covered.'],
        'timer' => ['', '', '15'],
    ],
];
[$d, $err] = validate_recipe_input($good);
ok('valid has no errors', $err === []);
ok('title trimmed', $d['title'] === 'Jeera Rice');
ok('blank ingredient rows dropped', count($d['ingredients']) === 3);
ok('quantity parsed', $d['ingredients'][1]['quantity'] === 1.5);
ok('empty quantity is null', $d['ingredients'][2]['quantity'] === null);
ok('blank steps dropped', count($d['steps']) === 2);
ok('timer minutes -> seconds', $d['steps'][1]['timer_seconds'] === 900);
ok('no timer is null', $d['steps'][0]['timer_seconds'] === null);
ok('ints cast', $d['servings'] === 4 && $d['prep_minutes'] === 5);

$bad = $good;
$bad['title'] = '';
$bad['region'] = 'Mars';
$bad['diet'] = 'vegan';
$bad['servings'] = '0';
$bad['accent'] = 'red;background:url(x)';
$bad['ing']['quantity'][0] = 'lots';
$bad['step'] = ['text' => [''], 'timer' => ['']];
[$d2, $err2] = validate_recipe_input($bad);
ok('title required', isset($err2['title']));
ok('region whitelisted', isset($err2['region']));
ok('diet whitelisted', isset($err2['diet']));
ok('servings range', isset($err2['servings']));
ok('bad qty flagged', isset($err2['ingredients']));
ok('needs a step', isset($err2['steps']));
ok('accent falls back safely', $d2['accent'] === '#B45309');

[$d3, $err3] = validate_recipe_input(['ing' => 'notarray', 'step' => null]);
ok('garbage input does not crash', is_array($err3) && isset($err3['title']));

echo "$pass passed, $fail failed\n";
exit($fail === 0 ? 0 : 1);
