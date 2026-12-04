<?php
// Writes tests/fixtures/kitchen-index.json: the kitchen parts of api/recipes.json (keys, Hindi labels, aliases, staples,
// unit weights) plus a few recipes, so tests/kitchen.test.js runs without a build. Re-run after changing
// includes/ingredients.php or tools/kitchen_units.json:   php tools/kitchen_fixture.php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
define('RASOI_CONFIG_OVERRIDE', ['static_site' => true, 'base_path' => '/rasoi-', 'pretty_urls' => true, 'debug' => false,
    'data_file' => dirname(__DIR__) . '/tools/recipes.json']);
$root = dirname(__DIR__);
require $root . '/includes/bootstrap.php';
require $root . '/includes/repo.php';
$pdo = db_or_fail();
$j = json_decode(recipe_index_json(recipe_index($pdo)), true, 512, JSON_THROW_ON_ERROR);
$keep = ['aloo-gobi', 'jeera-aloo', 'masala-chai', 'anda-bhurji', 'paneer-butter-masala', 'kanda-poha'];
$j['recipes'] = array_values(array_filter($j['recipes'], static fn($r) => in_array($r['slug'], $keep, true)));
unset($j['kitchen']);   // the test reads tools/kitchen_units.json itself
file_put_contents($root . '/tests/fixtures/kitchen-index.json', json_encode($j, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n");
echo count($j['recipes']) . " recipes, " . count($j['keys']) . " keys -> tests/fixtures/kitchen-index.json\n";
