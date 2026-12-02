<?php
// CLI helper for tests/static.test.js: catalogue results from the PHP rules (find_recipes over tools/recipes.json),
// so the browser's search and filters can be checked against them without a database.
//   php tests/find.php 'q=paneer' 'region=South&tag=vegan'   → {"q=paneer": [ids…], …}
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { exit(1); }
define('RASOI_CONFIG_OVERRIDE', ['data_file' => dirname(__DIR__) . '/tools/recipes.json', 'static_site' => true]);
require dirname(__DIR__) . '/includes/bootstrap.php';
require dirname(__DIR__) . '/includes/repo.php';
$store = db_or_fail();
$out = [];
foreach (array_slice($argv, 1) as $q) {
    parse_str($q, $get);
    $out[$q] = array_map(static fn($r) => (int)$r['id'], find_recipes($store, read_filters($get)));
}
echo json_encode($out), "\n";
