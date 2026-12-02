<?php
// Called by tools/build_seed.py: reads [[slug, [[name, search], ...]], ...] as JSON on stdin and prints one line
// per ingredient-key problem (a catch-all key, or two different ingredients in one recipe sharing a key).
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { exit(1); }
require dirname(__DIR__) . '/includes/helpers.php';
require dirname(__DIR__) . '/includes/ingredients.php';
$in = json_decode((string)stream_get_contents(STDIN), true) ?: [];
foreach ($in as [$slug, $ings]) {
    $seen = [];
    foreach ($ings as [$name, $search]) {
        $k = ingredient_key((string)$name, $search === null ? null : (string)$search);
        if (in_array($k, ['spice blend', 'other'], true)) {
            echo "$slug: '$name' falls into the catch-all key '$k'\n";
        }
        $seen[$k][] = (string)$name;
    }
    foreach ($seen as $k => $names) {
        if (count($names) > 1 && !ingredient_same_thing($names, $k)) {
            echo "$slug: different ingredients share the key '$k': " . implode(' + ', $names) . "\n";
        }
    }
}
