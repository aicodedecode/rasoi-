<?php
// CLI helper for tests/core.test.js: the PHP search engine's answers over the real recipes (tools/recipes.json), so the
// browser copy in assets/js/core.js can be checked against it result for result (ranking, intents, did-you-mean, autocomplete).
//   php tests/search_dump.php  → {"rows": [[id, fields]...], "syn": [...], "rules": [...], "rank": {q: [ids]}, ...}
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { exit(1); }
define('RASOI_CONFIG_OVERRIDE', ['data_file' => dirname(__DIR__) . '/tools/recipes.json', 'static_site' => true]);
require dirname(__DIR__) . '/includes/bootstrap.php';
require dirname(__DIR__) . '/includes/repo.php';
$store = db_or_fail();
$all = find_recipes($store, read_filters([]));
$rows = [];
foreach ($all as $r) {
    $rows[] = [(int)$r['id'], recipe_search_fields($r, array_column($r['ingredients'], 'name'))];
}
$fields = array_column($rows, 1);
$syn = search_synonyms();
$queries = ['paneer', 'dal', 'butter chicken', 'chicken butter', 'aloo', 'alu gobi', 'biriyani', 'ragi', 'nachni', 'bhindi', 'lady finger', 'soya', 'nutrela',
    'lauki', 'ghiya', 'moong', 'mung', 'toor', 'arhar', 'urad', 'drumstick', 'moringa', 'masala dosa', 'dosa masala', 'kerala', 'chettinad', 'chiken', 'panner',
    'पनीर', 'ढोकला', 'coconut rice', 'fish curry', 'egg', 'sprouts', 'karela', 'arbi', 'jowar', 'bajra', 'masoor', 'idly', 'laddu', 'khichri'];
$out = ['rows' => $rows, 'syn' => $syn, 'rules' => search_intent_rules(), 'rank' => [], 'intents' => [], 'dym' => [], 'suggest' => []];
foreach ($queries as $q) {
    $items = [];
    foreach ($rows as $pos => [$id, $f]) {
        $s = search_score($q, $f, $syn);
        if ($s > 0) { $items[] = [$s, $pos, [$id, $s]]; }
    }
    $out['rank'][$q] = search_rank($items);
}
foreach (['high protein dal', 'quick veg breakfast', 'jain sweets', 'no onion garlic dal', 'south indian dosa', 'gym chicken', 'under 30 minutes', 'nonveg', 'diabetic roti', 'paneer'] as $q) {
    $it = search_intents($q);
    $out['intents'][$q] = ['q' => $it['q'], 'f' => (object)$it['f'], 'spans' => (object)$it['spans']];
}
$vocab = search_vocab($fields);
$out['vocab'] = array_map(null, array_map('strval', array_keys($vocab)), array_values($vocab));
foreach (['chikn', 'panner', 'biriyanni', 'masla dosa', 'rajmaa', 'dhoklaa', 'idlly sambhar', 'xyzqw', 'paneer', 'gulabjamun', 'samosaa'] as $q) {
    $out['dym'][$q] = search_did_you_mean($q, $vocab, $syn);
}
$entries = search_entries($fields);
$out['entries_n'] = count($entries);
foreach (['pa', 'pan', 'dos', 'masala d', 'ben', 'aloo', 'chick', 'पनी', 'ra', 'kh', 'veg', 'x'] as $q) {
    $out['suggest'][$q] = search_suggest($q, $entries, 6, $syn);
}
echo json_encode($out, JSON_UNESCAPED_UNICODE), "\n";
