<?php
// Data access. Every query uses bound parameters; whitelisted values only for ORDER BY etc.
declare(strict_types=1);
require_once __DIR__ . '/ingredients.php';
require_once __DIR__ . '/reviews.php';
require_once __DIR__ . '/store.php';

/** Normalise GET filters to known values only. */
function read_filters(array $src): array
{
    $f = [
        'q'        => trim(mb_substr((string)($src['q'] ?? ''), 0, 80)),
        'region'   => in_array($src['region'] ?? '', REGIONS, true) ? $src['region'] : '',
        'diet'     => array_key_exists($src['diet'] ?? '', DIETS) ? $src['diet'] : '',
        'category' => array_key_exists($src['category'] ?? '', CATEGORIES) ? $src['category'] : '',
        'time'     => array_key_exists($src['time'] ?? '', TIME_BUCKETS) ? (string)$src['time'] : '',
        'tag'      => array_key_exists($src['tag'] ?? '', TAGS) ? $src['tag'] : '',
        'spice'    => in_array($src['spice'] ?? '', ['0', '1', '2', '3'], true) ? $src['spice'] : '',
        'cuisine'  => is_string($src['cuisine'] ?? null) && preg_match('/^[\p{L} ()\/.-]{1,60}$/u', $src['cuisine']) ? $src['cuisine'] : '',
        'saved'    => ($src['saved'] ?? '') === '1' ? '1' : '',
        'goal'     => in_array($src['goal'] ?? '', HEALTH_GOALS, true) ? $src['goal'] : '',
    ];
    // Filter words typed into the search ("high protein dal", "quick breakfast", "jain") become filters: see search_intents().
    $it = search_intents($f['q'], $f);
    foreach ($it['f'] as $k => $v) {
        $f[$k] = $v;
    }
    $f['q'] = $it['q'];
    return $f;
}

/** What a recipe is searched by, field by field (search_score() weights them): title, Hindi title, cuisine, tag labels, ingredient names, description. */
function recipe_search_fields(array $r, array $ingredientNames): array
{
    $tags = array_map(static fn($t) => TAGS[$t] ?? $t, parse_tags($r['tags'] ?? ''));
    $cuisine = (string)($r['cuisine'] ?? '') . (!empty($r['cuisine_hi']) ? "\n" . $r['cuisine_hi'] : '');
    return [(string)$r['title'], (string)($r['title_hi'] ?? ''), $cuisine, implode("\n", $tags), implode("\n", $ingredientNames), (string)$r['description']];
}

/** The same as one string, for search_matches(): titles, cuisine, description, ingredient names and tag labels. */
function recipe_search_text(array $r, array $ingredientNames): string
{
    $f = recipe_search_fields($r, $ingredientNames);
    return implode("\n", [$f[0], $f[1], $f[2], $f[5], $f[4], $f[3]]);
}

/** Ingredient names a recipe is searched by: English and Hindi (v3.6), so "आलू" or "पनीर" finds it as well as "aloo" or "paneer". */
function recipe_ingredient_names(array $r): array
{
    return array_values(array_unique(array_merge(array_column($r['ingredients'], 'name'), array_filter(array_column($r['ingredients'], 'name_hi')))));
}

/** Text search over already-filtered rows, best match first (catalogue order breaks ties). $names: [id => ingredient names]. */
function rank_by_query(array $rows, string $q, array $names): array
{
    $syn = search_synonyms();
    $items = [];
    foreach ($rows as $pos => $r) {
        $s = search_score($q, recipe_search_fields($r, $names[(int)$r['id']] ?? []), $syn);
        if ($s > 0) {
            $items[] = [$s, $pos, $r];
        }
    }
    return search_rank($items);
}

/** The catalogue filters for one recipe row (store edition; the SQL in find_recipes() applies the same rules). */
function recipe_passes_filters(array $r, array $f, array $ingredients): bool
{
    if (($f['q'] ?? '') !== '' && !search_matches($f['q'], recipe_search_text($r, array_column($ingredients, 'name')))) {
        return false;
    }
    return (($f['region'] ?? '') === '' || $r['region'] === $f['region'])
        && (($f['diet'] ?? '') === '' || $r['diet'] === $f['diet'])
        && (($f['category'] ?? '') === '' || $r['category'] === $f['category'])
        && (($f['time'] ?? '') === '' || recipe_total_minutes($r) <= (int)$f['time'])
        && (($f['tag'] ?? '') === '' || in_array($f['tag'], parse_tags($r['tags'] ?? ''), true))
        && (($f['spice'] ?? '') === '' || (int)$r['spice'] <= (int)$f['spice'])
        && (($f['cuisine'] ?? '') === '' || $r['cuisine'] === $f['cuisine'])
        && (($f['goal'] ?? '') === '' || in_array($f['goal'], recipe_goals($r + ['ingredients' => $ingredients]), true));
}

/** Popularity 0-100 per recipe slug (tools/popularity.json, an editorial estimate: docs/POPULARITY.md). Unknown slugs score 40. */
function recipe_popularity(): array
{
    static $pop = null;
    if ($pop === null) {
        $j = json_decode((string)@file_get_contents(dirname(__DIR__) . '/tools/popularity.json'), true);
        $pop = is_array($j['scores'] ?? null) ? array_map('intval', $j['scores']) : [];
    }
    return $pop;
}
function popularity_of(string $slug): int
{
    return recipe_popularity()[$slug] ?? 40;
}
/** The catalogue's default order: most popular first, then A-Z. Search ties keep this order (search_rank sorts by position). */
function catalogue_sort(array $rows): array
{
    usort($rows, static fn($a, $b) => popularity_of((string)$b['slug']) <=> popularity_of((string)$a['slug']) ?: strcasecmp($a['title'], $b['title']));
    return $rows;
}
/** The sort control on the catalogue: popular (default), az, quick, protein. Only applies when there is no search query. */
const CATALOGUE_SORTS = ['popular', 'az', 'quick', 'protein'];
function catalogue_resort(PDO|RecipeStore $pdo, array $rows, string $sort): array
{
    if ($sort === 'az') {
        usort($rows, static fn($a, $b) => strcasecmp($a['title'], $b['title']));
    } elseif ($sort === 'quick') {
        $pos = array_flip(array_map(static fn($r) => (int)$r['id'], $rows));
        usort($rows, static fn($a, $b) => recipe_total_minutes($a) <=> recipe_total_minutes($b) ?: $pos[(int)$a['id']] <=> $pos[(int)$b['id']]);
    } elseif ($sort === 'protein') {
        $h = recipe_health_index($pdo);
        $pos = array_flip(array_map(static fn($r) => (int)$r['id'], $rows));
        usort($rows, static fn($a, $b) => ($h[(int)$b['id']]['n']['protein'] ?? 0) <=> ($h[(int)$a['id']]['n']['protein'] ?? 0) ?: $pos[(int)$a['id']] <=> $pos[(int)$b['id']]);
    }
    return $rows;
}

function find_recipes(PDO|RecipeStore $pdo, array $f): array
{
    if ($pdo instanceof RecipeStore) {
        $out = [];
        $names = [];
        $nf = ['q' => ''] + $f;
        foreach ($pdo->all() as $r) {
            if (recipe_passes_filters($r, $nf, $r['ingredients'])) {
                $out[] = $r + ['avg_rating' => null, 'review_count' => 0];
                $names[(int)$r['id']] = recipe_ingredient_names($r);
            }
        }
        $out = catalogue_sort($out);
        return ($f['q'] ?? '') === '' ? $out : rank_by_query($out, $f['q'], $names);
    }
    $where = [];
    $args = [];
    // Text search (any word order, synonyms, typos) runs in PHP over the filtered rows: see search_matches().
    if ($f['region'] !== '') {
        $where[] = 'r.region = :region';
        $args[':region'] = $f['region'];
    }
    if ($f['diet'] !== '') {
        $where[] = 'r.diet = :diet';
        $args[':diet'] = $f['diet'];
    }
    if ($f['category'] !== '') {
        $where[] = 'r.category = :category';
        $args[':category'] = $f['category'];
    }
    if ($f['time'] !== '') {
        $where[] = '(r.prep_minutes + r.cook_minutes + r.passive_minutes) <= :maxtime';
        $args[':maxtime'] = (int)$f['time'];
    }
    if (($f['tag'] ?? '') !== '') {
        $where[] = 'FIND_IN_SET(:tag, r.tags) > 0';
        $args[':tag'] = $f['tag'];
    }
    if (($f['spice'] ?? '') !== '') {
        $where[] = 'r.spice <= :spice';
        $args[':spice'] = (int)$f['spice'];
    }
    if (($f['cuisine'] ?? '') !== '') {
        $where[] = 'r.cuisine = :cuisine';
        $args[':cuisine'] = $f['cuisine'];
    }
    $sql = 'SELECT r.id, r.slug, r.title, r.title_hi, r.region, r.cuisine, r.category, r.diet, r.spice, r.tags, r.prep_minutes, r.cook_minutes, r.passive_minutes, r.servings, r.accent, r.description,
                   rs.avg_rating, COALESCE(rs.review_count, 0) AS review_count
            FROM recipes r
            LEFT JOIN (SELECT recipe_id, AVG(rating) AS avg_rating, COUNT(*) AS review_count FROM reviews WHERE status = \'approved\' GROUP BY recipe_id) rs ON rs.recipe_id = r.id'
            . ($where ? ' WHERE ' . implode(' AND ', $where) : '') . ' ORDER BY r.title';
    $st = $pdo->prepare($sql);
    $st->execute($args);
    $rows = catalogue_sort($st->fetchAll());
    if (($f['goal'] ?? '') !== '' && $rows) {
        $health = recipe_health_index($pdo);
        $rows = array_values(array_filter($rows, static fn($r) => in_array($f['goal'], $health[(int)$r['id']]['goals'] ?? [], true)));
    }
    if ($f['q'] === '' || !$rows) {
        return $rows;
    }
    $names = [];
    foreach ($pdo->query('SELECT recipe_id, name FROM ingredients ORDER BY recipe_id, position, id') as $i) {
        $names[(int)$i['recipe_id']][] = $i['name'];
    }
    return rank_by_query($rows, $f['q'], $names);
}

function find_recipe_by_slug(PDO|RecipeStore $pdo, string $slug): ?array
{
    if ($pdo instanceof RecipeStore) {
        $r = $pdo->bySlug($slug);
        return $r ? hydrate_recipe($pdo, $r) : null;
    }
    $st = $pdo->prepare('SELECT * FROM recipes WHERE slug = ?');
    $st->execute([$slug]);
    $r = $st->fetch();
    return $r ? hydrate_recipe($pdo, $r) : null;
}

function find_recipe_by_id(PDO|RecipeStore $pdo, int $id): ?array
{
    if ($pdo instanceof RecipeStore) {
        $r = $pdo->byId($id);
        return $r ? hydrate_recipe($pdo, $r) : null;
    }
    $st = $pdo->prepare('SELECT * FROM recipes WHERE id = ?');
    $st->execute([$id]);
    $r = $st->fetch();
    return $r ? hydrate_recipe($pdo, $r) : null;
}

function hydrate_recipe(PDO|RecipeStore $pdo, array $r): array
{
    $r['passive_minutes'] = (int)($r['passive_minutes'] ?? 0);
    if ($pdo instanceof RecipeStore) {
        $rows = $r['ingredients'];
    } else {
        $st = $pdo->prepare('SELECT id, name, quantity, unit, note, search_term FROM ingredients WHERE recipe_id = ? ORDER BY position, id');
        $st->execute([$r['id']]);
        $rows = $st->fetchAll();
    }
    $r['ingredients'] = array_map(static function (array $i): array {
        $i['quantity'] = $i['quantity'] === null ? null : (float)$i['quantity'];
        $i['search'] = ($i['search_term'] ?? '') !== '' ? $i['search_term'] : $i['name'];
        $i['key'] = ingredient_key($i['name'], $i['search_term']);
        return $i;
    }, $rows);
    if (!($pdo instanceof RecipeStore)) {
        $st = $pdo->prepare('SELECT id, instruction, timer_seconds FROM steps WHERE recipe_id = ? ORDER BY position, id');
        $st->execute([$r['id']]);
        $r['steps'] = $st->fetchAll();
    }
    return $r;
}

function unique_slug(PDO $pdo, string $base, ?int $exceptId): string
{
    $slug = $base;
    $n = 2;
    while (true) {
        $st = $pdo->prepare('SELECT id FROM recipes WHERE slug = ? AND id <> ?');
        $st->execute([$slug, $exceptId ?? 0]);
        if (!$st->fetch()) {
            return $slug;
        }
        $slug = substr($base, 0, 110) . '-' . $n++;
    }
}

/** Public JSON shape used by recipe/cook pages (only the fields the browser needs). */
function recipe_client_json(array $r): string
{
    $data = [
        'id'       => (int)$r['id'],
        'slug'     => $r['slug'],
        'title'    => $r['title'],
        'hi'       => $r['title_hi'] ?? null,
        'url'      => recipe_url($r['slug']),
        'servings' => (int)$r['servings'],
        'diet' => $r['diet'], 'tags' => parse_tags($r['tags'] ?? ''), 'spice' => (int)$r['spice'],
        'ingredients' => array_map(static fn(array $i): array => [
            'id' => (int)$i['id'], 'name' => $i['name'], 'qty' => $i['quantity'],
            'unit' => $i['unit'], 'note' => $i['note'], 'search' => $i['search'], 'key' => $i['key'],
            'staple' => is_staple($i['key']),
            'hi' => ($i['name_hi'] ?? '') !== '' ? $i['name_hi'] : null, 'note_hi' => ($i['note_hi'] ?? '') !== '' ? $i['note_hi'] : null,
        ], $r['ingredients']),
        'steps' => array_map(static fn(array $s): array => [
            'text' => $s['instruction'], 'timer' => $s['timer_seconds'] === null ? null : (int)$s['timer_seconds'],
            'hi' => ($s['instruction_hi'] ?? '') !== '' ? $s['instruction_hi'] : null,
        ], $r['steps']),
    ];
    // JSON_HEX_* keeps "</script>" and quotes inert inside a <script type="application/json"> block.
    return json_encode($data, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
}

/** Distinct cuisines with recipe counts, for the filter. */
function cuisine_options(PDO|RecipeStore $pdo): array
{
    if ($pdo instanceof RecipeStore) {
        $n = [];
        foreach ($pdo->all() as $r) {
            if ($r['cuisine'] !== '') {
                $n[$r['cuisine']] = ($n[$r['cuisine']] ?? 0) + 1;
            }
        }
        ksort($n, SORT_STRING | SORT_FLAG_CASE);
        $out = [];
        foreach ($n as $k => $c) {
            $out[$k] = $k . ' (' . $c . ')';
        }
        return $out;
    }
    $rows = $pdo->query("SELECT cuisine, COUNT(*) n FROM recipes WHERE cuisine <> '' GROUP BY cuisine ORDER BY cuisine")->fetchAll();
    $out = [];
    foreach ($rows as $r) {
        $out[$r['cuisine']] = $r['cuisine'] . ' (' . (int)$r['n'] . ')';
    }
    return $out;
}

/**
 * Light index of every recipe with its ingredient list (for the pantry matcher, planner, similar recipes).
 * Ingredient rows: [name, qty, unit, search, key].
 */
function recipe_index(PDO|RecipeStore $pdo): array
{
    $recipes = [];
    if ($pdo instanceof RecipeStore) {
        $rows = catalogue_sort($pdo->all());
        foreach ($rows as $r) {
            $r['ing'] = array_map(static fn($i) => [
                'id' => (int)$i['id'], 'name' => $i['name'], 'qty' => $i['quantity'] === null ? null : (float)$i['quantity'],
                'unit' => $i['unit'], 'search' => ($i['search_term'] ?? '') !== '' ? $i['search_term'] : $i['name'],
                'key' => ingredient_key($i['name'], $i['search_term']), 'hi' => $i['name_hi'] ?? '',
            ], $r['ingredients']);
            unset($r['ingredients'], $r['steps']);
            $recipes[] = $r;
        }
        return $recipes;
    }
    foreach ($pdo->query('SELECT id, slug, title, title_hi, region, cuisine, category, diet, spice, tags, servings, accent, prep_minutes, cook_minutes, passive_minutes, description FROM recipes ORDER BY title') as $r) {
        $r['id'] = (int)$r['id'];
        $r['ing'] = [];
        $recipes[$r['id']] = $r;
    }
    foreach ($pdo->query('SELECT recipe_id, id, name, quantity, unit, search_term FROM ingredients ORDER BY recipe_id, position, id') as $i) {
        $rid = (int)$i['recipe_id'];
        if (!isset($recipes[$rid])) {
            continue;
        }
        $recipes[$rid]['ing'][] = [
            'id' => (int)$i['id'], 'name' => $i['name'], 'qty' => $i['quantity'] === null ? null : (float)$i['quantity'],
            'unit' => $i['unit'], 'search' => ($i['search_term'] ?? '') !== '' ? $i['search_term'] : $i['name'],
            'key' => ingredient_key($i['name'], $i['search_term']),
        ];
    }
    return catalogue_sort(array_values($recipes));
}

/** Compact JSON for the browser (pantry + planner). Cached by the service worker for offline use. */
function recipe_index_json(array $index): string
{
    $out = ['recipes' => [], 'staples' => staple_keys(), 'hi' => [], 'syn' => search_synonyms()];   // syn: the planner's dish picker searches like the catalogue
    $keys = [];
    foreach ($index as $r) {
        $out['recipes'][] = [
            'id' => $r['id'], 'slug' => $r['slug'], 'url' => recipe_url($r['slug']), 'title' => $r['title'], 'hi' => $r['title_hi'],
            'region' => $r['region'], 'category' => $r['category'], 'diet' => $r['diet'], 'spice' => (int)$r['spice'],
            'tags' => parse_tags($r['tags']), 'servings' => (int)$r['servings'], 'time' => recipe_total_minutes($r), 'pop' => popularity_of((string)$r['slug']),
            'cuisine' => $r['cuisine'] ?? '',
            'ing' => array_map(static fn($i) => [$i['id'], $i['name'], $i['qty'], $i['unit'], $i['search'], $i['key'],
                                                ingredient_weight($i['name'], $i['search'], $i['qty'], (string)$i['unit']), ($i['hi'] ?? '') ?: null], $r['ing']),
        ];
        foreach ($r['ing'] as $i) {
            $keys[$i['key']] = ($keys[$i['key']] ?? 0) + 1;
        }
    }
    arsort($keys);
    $out['keys'] = $keys;                       // ingredient key => number of recipes using it
    $out['alias'] = array_filter(ingredient_aliases(), static fn($k) => isset($keys[$k]));   // Hinglish → key
    foreach (array_keys($keys) as $k) {
        if ($h = ingredient_hi($k)) {
            $out['hi'][$k] = $h;
        }
    }
    // Kitchen inventory (assets/js/kitchen.js): grams per unit of each key (the nutrition catalogue's spoon, cup and
    // piece weights) plus tools/kitchen_units.json (piece weights, densities, "to taste" defaults, ambiguous words).
    $cat = ingredient_catalogue();
    $out['units'] = [];
    foreach (array_keys($keys) as $k) {
        if (!empty($cat[$k][3])) {
            $out['units'][$k] = $cat[$k][3];
        }
    }
    $out['units'] = (object)$out['units'];
    $kf = dirname(__DIR__) . '/tools/kitchen_units.json';
    $out['kitchen'] = is_file($kf) ? json_decode((string)file_get_contents($kf), true, 64, JSON_THROW_ON_ERROR) : (object)[];
    return json_encode($out, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
}

// ---------------------------------------------------------------- reviews

function rating_summary(PDO|RecipeStore $pdo, int $recipeId): array
{
    if ($pdo instanceof RecipeStore) {
        return ['count' => 0, 'avg' => null];   // static edition: no reviews
    }
    $st = $pdo->prepare("SELECT COUNT(*) n, AVG(rating) a FROM reviews WHERE recipe_id = ? AND status = 'approved'");
    $st->execute([$recipeId]);
    $r = $st->fetch();
    return ['count' => (int)$r['n'], 'avg' => $r['n'] ? round((float)$r['a'], 1) : null];
}

function approved_reviews(PDO|RecipeStore $pdo, int $recipeId, int $limit = 20): array
{
    if ($pdo instanceof RecipeStore) {
        return [];
    }
    $st = $pdo->prepare("SELECT id, author, rating, body, created_at FROM reviews WHERE recipe_id = ? AND status = 'approved' ORDER BY created_at DESC, id DESC LIMIT " . max(1, min(100, $limit)));
    $st->execute([$recipeId]);
    return $st->fetchAll();
}

/** [submissions in the last 10 minutes, in the last 24 hours] for one visitor hash. */
function recent_review_counts(PDO $pdo, string $visitor): array
{
    $st = $pdo->prepare('SELECT SUM(created_at > (NOW() - INTERVAL 10 MINUTE)) a, COUNT(*) b FROM reviews WHERE ip_hash = ? AND created_at > (NOW() - INTERVAL 1 DAY)');
    $st->execute([$visitor]);
    $r = $st->fetch();
    return [(int)$r['a'], (int)$r['b']];
}

function insert_review(PDO $pdo, int $recipeId, array $d, string $visitor): int
{
    $pdo->prepare('INSERT INTO reviews (recipe_id, author, rating, body, ip_hash) VALUES (?, ?, ?, ?, ?)')
        ->execute([$recipeId, $d['author'], $d['rating'], $d['body'], $visitor]);
    return (int)$pdo->lastInsertId();
}

/** "Did you mean" vocabulary over every recipe (PHP edition empty state; the static app builds it in the browser). */
function catalogue_vocab(PDO|RecipeStore $pdo): array
{
    $rows = [];
    if ($pdo instanceof RecipeStore) {
        foreach ($pdo->all() as $r) {
            $rows[] = recipe_search_fields($r, array_column($r['ingredients'], 'name'));
        }
        return search_vocab($rows);
    }
    $names = [];
    foreach ($pdo->query('SELECT recipe_id, name FROM ingredients ORDER BY recipe_id, position, id') as $i) {
        $names[(int)$i['recipe_id']][] = $i['name'];
    }
    foreach ($pdo->query('SELECT id, title, title_hi, cuisine, tags, description FROM recipes ORDER BY title') as $r) {
        $rows[] = recipe_search_fields($r, $names[(int)$r['id']] ?? []);
    }
    return search_vocab($rows);
}

/** Similar recipes for the recipe page, from the light index. */
function similar_for(PDO|RecipeStore $pdo, array $r, int $n = 4): array
{
    $all = array_map(static fn($x) => $x + ['keys' => array_column($x['ing'], 'key')], recipe_index($pdo));
    $target = ['id' => (int)$r['id'], 'category' => $r['category'], 'region' => $r['region'], 'diet' => $r['diet'],
               'keys' => array_column($r['ingredients'], 'key')];
    return similar_recipes($target, $all, $n, staple_keys());
}

/**
 * Static edition: what the browser needs to search and filter the pre-rendered catalogue
 * the same way find_recipes() does (title, Hindi title, cuisine, description, ingredient names).
 */
function catalogue_static_json(PDO|RecipeStore $pdo, array $recipes): string
{
    $names = [];
    if ($pdo instanceof RecipeStore) {
        foreach ($pdo->all() as $r) {
            // English and Hindi ingredient names, so "आलू" or "पनीर" finds a recipe as well as "aloo" or "paneer"
            $names[$r['id']] = recipe_ingredient_names($r);
        }
    } else {
        foreach ($pdo->query('SELECT recipe_id, name FROM ingredients ORDER BY recipe_id, position, id') as $i) {
            $names[(int)$i['recipe_id']][] = $i['name'];
        }
    }
    $out = ['recipes' => [], 'regions' => REGIONS, 'diets' => array_keys(DIETS), 'categories' => array_keys(CATEGORIES),
            'times' => array_map('strval', array_keys(TIME_BUCKETS)), 'tags' => array_keys(TAGS), 'goals' => HEALTH_GOALS, 'syn' => search_synonyms(),
            'intents' => search_intent_rules(), 'recipeUrl' => recipe_url('__slug__')];
    $health = recipe_health_index($pdo);
    foreach ($recipes as $r) {
        $id = (int)$r['id'];
        $out['recipes'][] = [
            'id' => $id, 'region' => $r['region'], 'cuisine' => $r['cuisine'], 'category' => $r['category'], 'diet' => $r['diet'],
            'spice' => (int)$r['spice'], 'time' => recipe_total_minutes($r), 'tags' => parse_tags($r['tags'] ?? ''),
            'goals' => $health[$id]['goals'] ?? [],
            'slug' => $r['slug'], 'pop' => popularity_of((string)$r['slug']), 'p' => round((float)($health[$id]['n']['protein'] ?? 0), 1),
            'sf' => recipe_search_fields($r, $names[$id] ?? []),
        ];
    }
    return json_encode($out, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
}

// ---------------------------------------------------------------- health goals (includes/nutrition.php)

/** Every recipe's per-serving nutrition and health goals, keyed by id: [id => ['recipe' => row, 'n' => nutrition, 'goals' => [...]]]. */
function recipe_health_index(PDO|RecipeStore $pdo): array
{
    static $cache = [];
    $k = spl_object_id($pdo);
    if (isset($cache[$k])) {
        return $cache[$k];
    }
    $rows = $pdo instanceof RecipeStore ? $pdo->all() : array_filter(array_map(static fn($r) => find_recipe_by_id($pdo, (int)$r['id']), find_recipes($pdo, read_filters([]))));
    $out = [];
    foreach ($rows as $r) {
        $n = recipe_nutrition($r['ingredients'], (int)$r['servings']);
        $out[(int)$r['id']] = ['recipe' => $r, 'n' => $n, 'goals' => recipe_goals($r, $n)];
    }
    return $cache[$k] = $out;
}

/** Recipes meeting one goal, sorted by that goal's nutrient (health_goal_meta()), as [['recipe', 'n', 'goals'], ...]. */
function recipes_for_goal(PDO|RecipeStore $pdo, string $goal): array
{
    $meta = health_goal_meta()[$goal] ?? null;
    if (!$meta) {
        return [];
    }
    $list = array_values(array_filter(recipe_health_index($pdo), static fn($x) => in_array($goal, $x['goals'], true)));
    usort($list, static function ($a, $b) use ($meta) {
        $c = ($a['n']['raw'][$meta['sort']] <=> $b['n']['raw'][$meta['sort']]) * $meta['dir'];
        return $c ?: strcasecmp($a['recipe']['title'], $b['recipe']['title']);
    });
    return $list;
}

// ---------------------------------------------------------------- recipe videos (tools/videos.json, docs/VIDEOS.md)

/** Checked YouTube videos for a recipe, Hindi first: [{id, lang, channel, title}]. Empty when none was good enough. */
function recipe_videos(string $slug): array
{
    static $all = null;
    if ($all === null) {
        $f = dirname(__DIR__) . '/tools/videos.json';
        $d = is_file($f) ? json_decode((string)file_get_contents($f), true) : null;
        $all = is_array($d['videos'] ?? null) ? $d['videos'] : [];
    }
    $out = [];
    foreach ($all[$slug] ?? [] as $v) {
        if (is_string($v['id'] ?? null) && preg_match('/^[A-Za-z0-9_-]{11}$/', $v['id'])) {
            $out[] = ['id' => $v['id'], 'lang' => (string)($v['lang'] ?? ''), 'channel' => (string)($v['channel'] ?? ''), 'title' => (string)($v['title'] ?? '')];
        }
    }
    return $out;
}

/** YouTube search for a dish, for dishes without a checked video. */
function youtube_search_url(string $title): string
{
    return 'https://www.youtube.com/results?search_query=' . rawurlencode(trim((string)preg_replace('/\s*\(.*?\)/', '', $title)) . ' recipe');
}
