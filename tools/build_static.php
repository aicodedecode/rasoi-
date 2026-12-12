<?php
// Build the STATIC edition of Rasoi (for GitHub Pages or any static host): no PHP or MySQL at runtime.
//
//   python3 tools/build_seed.py            # only after editing tools/recipes_*.py: refreshes tools/recipes.json
//   php tools/build_static.php [--out=static] [--base=/rasoi-] [--origin=https://aicodedecode.github.io] [--data=tools/recipes.json]
//
// No database is needed: it reads the recipes from tools/recipes.json (or, with --from-db, from the MySQL database
// configured in config.php, for the optional PHP edition) and renders
// the real PHP pages (index, recipe, cook, pantry, planner, list, offline, 404) with the app's own templates,
// CSS, JS and fonts, in "static_site" mode: links become folders under the base path
// (/rasoi-/recipe/<slug>/, /rasoi-/cook/<slug>/, /rasoi-/pantry/ …), the catalogue's search and filters
// run in the browser (assets/js/static.js), reviews and the admin area are left out.
//
// Output (default ./static): index.html, saved/, pantry/, planner/, list/, offline/, 404.html,
// recipe/<slug>/index.html (OpenGraph + JSON-LD), cook/<slug>/index.html, api/recipes.json (pantry + planner),
// data/recipes.json (full export), assets/, manifest.webmanifest, sw.js (scope = base path), sitemap.xml,
// robots.txt, .nojekyll.
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

$opts = getopt('', ['out::', 'base::', 'origin::', 'render::', 'get::', 'data::', 'from-db', 'only::', 'preview']);
// --preview (v3.8): a side-by-side preview build (e.g. --base=/rasoi-/preview --preview): every page noindex, a
// "Preview" tag by the logo, its own manifest id/name, and service-worker caches named "preview-rasoi-…" that the
// live app's worker never touches (it only cleans "rasoi-…" caches) and that never touch the live app's caches.
$preview = isset($opts['preview']);
// --only=slug,slug: render only these recipe + cook pages (quick development builds; the catalogue still lists every recipe)
$only = isset($opts['only']) ? array_filter(explode(',', (string)$opts['only'])) : null;
$fromDb = isset($opts['from-db']);
$dataFile = (string)($opts['data'] ?? dirname(__DIR__) . '/tools/recipes.json');
if (!str_starts_with($dataFile, '/')) {
    $dataFile = getcwd() . '/' . $dataFile;
}
$base = '/' . trim((string)($opts['base'] ?? '/rasoi-'), '/');
$base = $base === '/' ? '' : $base;
$origin = rtrim((string)($opts['origin'] ?? 'https://aicodedecode.github.io'), '/');
if (!preg_match('#^https?://([A-Za-z0-9.-]{1,253}(:\d{1,5})?)$#', $origin, $om)) {
    fwrite(STDERR, "--origin must look like https://example.org\n");
    exit(2);
}
define('RASOI_CONFIG_OVERRIDE', [
    'static_site'    => true,
    'base_path'      => $base,
    'canonical_host' => $om[1],
    'force_https'    => str_starts_with($origin, 'https://'),
    'pretty_urls'    => true,
    'debug'          => false,
    'preview'        => $preview,
] + ($fromDb ? [] : ['data_file' => $dataFile]));

// ---------------------------------------------------------------- child mode: render one page to STDOUT
if (isset($opts['render'])) {
    $page = (string)$opts['render'];
    $allowed = ['index.php', 'recipe.php', 'cook.php', 'pantry.php', 'inventory.php', 'planner.php', 'list.php', 'offline.php', 'credits.php', 'licenses.php', 'ai.php', 'health.php', 'profile.php', 'scan.php', '404'];
    if (!in_array($page, $allowed, true)) {
        fwrite(STDERR, "unknown page $page\n");
        exit(2);
    }
    $_GET = json_decode((string)($opts['get'] ?? '{}'), true) ?: [];
    $_SERVER['REQUEST_METHOD'] = 'GET';
    $_SERVER['REMOTE_ADDR'] = '127.0.0.1';
    $_SERVER['HTTP_HOST'] = $om[1];
    $root = dirname(__DIR__);
    chdir($root);
    if ($page === '404') {
        require $root . '/includes/bootstrap.php';
        fail_page(404, 'Page not found', 'That page is not on the menu. It may have moved, or the link may be mistyped. Have a look through the full collection instead.');
    }
    require $root . '/' . $page;
    exit(0);
}

// ---------------------------------------------------------------- main build
$root = dirname(__DIR__);
require $root . '/includes/bootstrap.php';
require $root . '/includes/repo.php';
require $root . '/includes/layout.php';

$out = (string)($opts['out'] ?? $root . '/static');
if (!str_starts_with($out, '/')) {
    $out = getcwd() . '/' . $out;
}
$out = rtrim($out, '/');
if ($out === '' || $out === $root || realpath($out) === realpath($root) || $out === '/') {
    fwrite(STDERR, "refusing to build into $out\n");
    exit(2);
}

$pdo = $fromDb ? db() : db_or_fail();
$t0 = microtime(true);

function rrmdir(string $dir): void
{
    if (!is_dir($dir)) {
        return;
    }
    $it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST);
    foreach ($it as $f) {
        $f->isDir() && !$f->isLink() ? rmdir($f->getPathname()) : unlink($f->getPathname());
    }
    rmdir($dir);
}

function put(string $out, string $rel, string $content): void
{
    $file = $out . '/' . $rel;
    if (!is_dir(dirname($file))) {
        mkdir(dirname($file), 0775, true);
    }
    file_put_contents($file, $content);
}

/** Render pages in child processes (each PHP page bootstraps itself), a few at a time. */
function render_pages(array $jobs, string $out): void
{
    global $base, $origin;
    $script = __FILE__;
    $running = [];
    $queue = $jobs;
    $max = 6;
    while ($queue || $running) {
        while ($queue && count($running) < $max) {
            [$page, $get, $dest] = array_shift($queue);
            $cmd = [PHP_BINARY, $script, '--render=' . $page, '--get=' . json_encode($get, JSON_UNESCAPED_SLASHES), '--base=' . ($base === '' ? '/' : $base), '--origin=' . $origin];
            $cmd = array_merge($cmd, $GLOBALS['fromDb'] ? ['--from-db'] : ['--data=' . $GLOBALS['dataFile']], $GLOBALS['preview'] ? ['--preview'] : []);
            $p = proc_open($cmd, [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
            if (!is_resource($p)) {
                throw new RuntimeException("cannot start renderer for $dest");
            }
            stream_set_blocking($pipes[1], false);
            stream_set_blocking($pipes[2], false);
            $running[] = ['p' => $p, 'pipes' => $pipes, 'dest' => $dest, 'buf' => '', 'err' => ''];
        }
        foreach ($running as $k => &$r) {
            $r['buf'] .= (string)stream_get_contents($r['pipes'][1]);
            $r['err'] .= (string)stream_get_contents($r['pipes'][2]);
            $st = proc_get_status($r['p']);
            if (!$st['running']) {
                $r['buf'] .= (string)stream_get_contents($r['pipes'][1]);
                $r['err'] .= (string)stream_get_contents($r['pipes'][2]);
                fclose($r['pipes'][1]);
                fclose($r['pipes'][2]);
                proc_close($r['p']);
                $html = $r['buf'];
                if ($st['exitcode'] !== 0 || trim($r['err']) !== '' || !str_contains($html, '</html>')) {
                    throw new RuntimeException("render failed for {$r['dest']} (exit {$st['exitcode']}): " . trim($r['err']));
                }
                put($out, $r['dest'], $html);
                unset($running[$k]);
            }
        }
        unset($r);
        usleep(5000);
    }
}

function copy_tree(string $from, string $to, array $skip = []): int
{
    $n = 0;
    $it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($from, FilesystemIterator::SKIP_DOTS));
    foreach ($it as $f) {
        $rel = substr($f->getPathname(), strlen($from) + 1);
        if (in_array($rel, $skip, true)) {
            continue;
        }
        if (!is_dir(dirname($to . '/' . $rel))) {
            mkdir(dirname($to . '/' . $rel), 0775, true);
        }
        copy($f->getPathname(), $to . '/' . $rel);
        $n++;
    }
    return $n;
}

rrmdir($out);
mkdir($out, 0775, true);

// ---- data
$all = [];
foreach (find_recipes($pdo, read_filters([])) as $row) {   // ordered by title
    $all[] = find_recipe_by_slug($pdo, $row['slug']);
}
$byIdOrder = $all;
usort($byIdOrder, static fn($a, $b) => (int)$a['id'] <=> (int)$b['id']);
$index = recipe_index($pdo);
$byId = [];
foreach ($index as $x) {
    $byId[$x['id']] = $x;
}
$updated = [];
// JSON data has no per-recipe timestamps: use the date tools/recipes.json last changed in git.
$dataDate = $fromDb ? '' : trim((string)@shell_exec('git -C ' . escapeshellarg($root) . ' log -1 --format=%cs -- tools/recipes.json 2>/dev/null'));
foreach ($all as $row) {
    if ($dataDate !== '' && preg_match('/^\d{4}-\d\d-\d\d$/', $dataDate)) {
        $updated[$row['slug']] = $dataDate;
    }
    if (!empty($row['updated_at'])) {
        $updated[$row['slug']] = substr((string)$row['updated_at'], 0, 10);
    }
}

// Nutrition check (warn, never fail): ingredients tools/nutrients.json has no row for are left out of the numbers.
foreach (nutrition_unknown_report($all) as $name => $cnt) {
    fwrite(STDERR, "warning: no nutrient data for \"$name\" ($cnt recipe" . ($cnt === 1 ? '' : 's') . "): add a row to tools/make_nutrients.py\n");
}

// api/recipes.json: the same index api.php serves to the pantry matcher and the planner.
put($out, 'api/recipes.json', recipe_index_json($index));

// data/recipes.json: full export of every recipe.
$export = [];
foreach ($all as $r) {
    $tags = parse_tags($r['tags'] ?? '');
    $similar = similar_for($pdo, $r, 4);
    $export[] = [
        'id' => (int)$r['id'], 'slug' => $r['slug'], 'title' => $r['title'], 'title_hi' => $r['title_hi'],
        'url' => absolute_url(recipe_url($r['slug'])), 'cook_url' => absolute_url(cook_url($r['slug'])),
        'region' => $r['region'], 'cuisine' => $r['cuisine'], 'category' => $r['category'], 'diet' => $r['diet'],
        'spice' => (int)$r['spice'], 'tags' => $tags, 'prep_minutes' => (int)$r['prep_minutes'], 'cook_minutes' => (int)$r['cook_minutes'], 'passive_minutes' => (int)$r['passive_minutes'], 'total_minutes' => recipe_total_minutes($r),
        'servings' => (int)$r['servings'], 'accent' => $r['accent'], 'description' => $r['description'],
        'advance_prep' => $r['advance_prep'], 'serving_tips' => $r['serving_tips'], 'swaps' => tip_lines($r['substitutions'] ?? ''),
        'ingredients' => array_map(static fn($i) => [
            'name' => $i['name'], 'quantity' => $i['quantity'], 'unit' => $i['unit'], 'note' => $i['note'],
            'search' => $i['search'], 'key' => $i['key'], 'hi' => ingredient_hi($i['key']),
            'buy' => array_values(array_map(static fn($l) => $l['url'], store_links($i['search']))),
        ], $r['ingredients']),
        'steps' => array_map(static fn($s) => ['text' => $s['instruction'], 'timer_seconds' => $s['timer_seconds'] === null ? null : (int)$s['timer_seconds']], $r['steps']),
        'nutrition_per_serving' => array_diff_key(recipe_nutrition($r['ingredients'], (int)$r['servings']), ['raw' => 1, 'share' => 1, 'fried_parts' => 1]),
        'health_goals' => recipe_goals($r),
        'similar' => array_map(static fn($s) => $s['slug'], $similar),
        'svg' => dish_art($r, 'hero', true),
        'photo' => ($ph = recipe_photo($r['slug'])) ? [
            'url' => absolute_url(photo_url($r['slug'], '800')), 'url_small' => absolute_url(photo_url($r['slug'], '400')), 'url_jpeg' => absolute_url(photo_url($r['slug'], 'og')),
            'width' => 800, 'height' => 600, 'author' => $ph['author'], 'author_url' => $ph['author_url'] ?? '', 'license' => $ph['license'],
            'license_url' => $ph['license_url'] ?? '', 'source' => $ph['page'], 'file' => $ph['file'],
        ] : null,
    ];
}
put($out, 'data/recipes.json', json_encode(['generated' => gmdate('c'), 'count' => count($export), 'recipes' => $export],
    JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR));

// ---- pages (rendered by the real templates)
$jobs = [
    ['index.php', [], 'index.html'],
    ['index.php', ['saved' => '1'], 'saved/index.html'],
    ['pantry.php', [], 'pantry/index.html'],
    ['inventory.php', [], 'inventory/index.html'],
    ['planner.php', [], 'planner/index.html'],
    ['list.php', [], 'list/index.html'],
    ['offline.php', [], 'offline/index.html'],
    ['credits.php', [], 'credits/index.html'],
    ['ai.php', [], 'ai/index.html'],
    ['licenses.php', [], 'licenses/index.html'],
    ['health.php', [], 'health/index.html'],
    ['profile.php', [], 'profile/index.html'],
    ['scan.php', [], 'scan/index.html'],
    ['404', [], '404.html'],
];
foreach ($all as $r) {
    if ($only !== null && !in_array($r['slug'], $only, true)) {
        continue;
    }
    $jobs[] = ['recipe.php', ['r' => $r['slug']], 'recipe/' . $r['slug'] . '/index.html'];
    $jobs[] = ['cook.php', ['r' => $r['slug']], 'cook/' . $r['slug'] . '/index.html'];
}
render_pages($jobs, $out);

// ---- catalogue: the home page ships its first cards; the rest move to data/cards.html, fetched by assets/js/static.js
// on "Show all", on scroll or when a filter is used (keeps the home document small with 300+ recipes).
$home = (string)file_get_contents($out . '/index.html');
$cardsUrl = null;
if (preg_match('~<template data-more-cards>(.*?)</template>~s', $home, $m)) {
    put($out, 'data/cards.html', $m[1]);
    $cardsUrl = url('data/cards.html') . '?v=' . substr(md5($m[1]), 0, 10);
    $home = str_replace($m[0], '<template data-more-cards data-src="' . e($cardsUrl) . '"></template>', $home);
    put($out, 'index.html', $home);
}

// ---- assets (the admin script is not needed)
$nAssets = copy_tree($root . '/assets', $out . '/assets', ['js/admin.js']);
// Card plates as small cacheable .svg files, loaded lazily by the catalogue's <img> tags (see card_art()).
foreach ($all as $r) {
    put($out, 'assets/art/' . $r['slug'] . '.svg', dish_art_file($r));
}

// ---- manifest: same app, folder URLs
$manifest = json_decode((string)file_get_contents($root . '/manifest.webmanifest'), true, 512, JSON_THROW_ON_ERROR);
$manifest['id'] = $base . '/';
$manifest['start_url'] = './';
$manifest['scope'] = './';
if ($preview) {
    $manifest['name'] .= ' (preview)';
    $manifest['short_name'] .= ' preview';
}
foreach ($manifest['shortcuts'] as &$sc) {
    $sc['url'] = STATIC_PAGES[$sc['url']] ?? $sc['url'];
}
unset($sc);
put($out, 'manifest.webmanifest', json_encode($manifest, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT) . "\n");

// ---- service worker: sw.js with the static URL layout, scoped to the base path
$sw = (string)file_get_contents($root . '/sw.js');
$assetUrls = [];
foreach (['css/app.css', 'js/lang.js', 'js/core.js', 'js/app.js', 'js/static.js', 'js/recipe.js', 'js/list.js', 'js/cook.js', 'js/catalogue.js', 'js/finder.js',
          'js/pantry.js', 'js/planner.js', 'js/health.js', 'js/kitchen.js', 'js/inventory.js', 'js/cooked.js', 'js/produce.js', 'js/scan.js', 'js/profile.js', 'js/ai.js',
          'data/produce.json', 'img/favicon.svg'] as $a) {
    $assetUrls[] = asset($a);   // exactly the versioned URLs the pages use
}
foreach (['fonts/eczar-latin.woff2', 'fonts/hind-400.woff2', 'fonts/hind-500.woff2', 'fonts/hind-600.woff2', 'fonts/hind-devanagari-400.woff2',
          'fonts/hind-devanagari-600.woff2', 'img/icon-192.png'] as $a) {
    $assetUrls[] = url('assets/' . $a);
}
$precache = array_merge(array_map('url', ['', 'saved/', 'offline/', 'list/', 'planner/', 'pantry/', 'inventory/', 'health/', 'profile/', 'scan/', 'api/recipes.json', 'manifest.webmanifest']), $cardsUrl ? [$cardsUrl] : [], $assetUrls);
// Keep the release name from sw.js (e.g. rasoi-v3.4.0) so a deploy can be checked by eye; the hash changes with any content change.
$srcVersion = preg_match("/var VERSION = '([^']*)';/", $sw, $vm) ? $vm[1] : 'rasoi';
$version = $srcVersion . '-static-' . substr(hash('sha256', $sw . json_encode($precache) . md5_file($out . '/api/recipes.json') . md5_file($out . '/index.html')), 0, 10);
$replacements = [
    '/var VERSION = \'[^\']*\';/' => "var VERSION = '" . $version . "';",
    '/var PRECACHE = \[.*?\]\.map\(function \(p\) \{ return SCOPE \+ p; \}\);/s' => 'var PRECACHE = ' . json_encode($precache, JSON_UNESCAPED_SLASHES) . ';',
    '/SCOPE \+ \'api\.php\'/' => "SCOPE + 'api/recipes.json'",
    '/SCOPE \+ \'offline\.php\'/' => "SCOPE + 'offline/'",
];
foreach ($replacements as $re => $to) {
    $sw = preg_replace($re, $to, $sw, -1, $cnt);
    if (!$cnt) {
        throw new RuntimeException("sw.js no longer matches $re: update tools/build_static.php");
    }
}
if ($preview) {   // separate cache names, so the preview and the live app never delete or trim each other's caches
    foreach (["/var VERSION = '/" => "var VERSION = 'preview-", "/PAGES = 'rasoi-pages'/" => "PAGES = 'preview-rasoi-pages'",
              "/PHOTOS = 'rasoi-photos'/" => "PHOTOS = 'preview-rasoi-photos'", "/return name\\.indexOf\\('rasoi-'\\) === 0;/" => "return name.indexOf('preview-rasoi-') === 0;"] as $re => $to) {
        $sw = preg_replace($re, $to, $sw, 1, $cnt);
        if (!$cnt) {
            throw new RuntimeException("sw.js no longer matches $re (preview): update tools/build_static.php");
        }
    }
}
$sw = "/* Static edition (generated by tools/build_static.php from sw.js; do not edit). */\n" . $sw;
put($out, 'sw.js', $sw);

// ---- sitemap + robots
$sm = '<?xml version="1.0" encoding="UTF-8"?>' . "\n" . '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' . "\n";
$urls = [[url(''), null, '1.0'], [url('health.php'), null, '0.7'], [url('pantry.php'), null, '0.6'], [url('planner.php'), null, '0.5'], [url('credits.php'), null, '0.2']];
foreach ($byIdOrder as $row) {
    $urls[] = [recipe_url($row['slug']), $updated[$row['slug']] ?? null, '0.8'];
}
foreach ($urls as [$path, $mod, $prio]) {
    $sm .= '  <url><loc>' . htmlspecialchars(absolute_url($path), ENT_XML1 | ENT_QUOTES, 'UTF-8') . '</loc>'
        . ($mod ? '<lastmod>' . htmlspecialchars($mod, ENT_XML1) . '</lastmod>' : '') . '<priority>' . $prio . '</priority></url>' . "\n";
}
if ($preview) {
    put($out, 'robots.txt', "User-agent: *\nDisallow: /\n");   // the preview is never indexed (every page also says noindex)
} else {
    put($out, 'sitemap.xml', $sm . '</urlset>' . "\n");
    // Crawlers only read robots.txt at the host root; this copy matters when the site is served from a domain root.
    put($out, 'robots.txt', "User-agent: *\nAllow: /\nSitemap: " . absolute_url(url('sitemap.xml')) . "\n");
}
put($out, '.nojekyll', '');

$pages = count($jobs);
printf("Static edition: %d recipes, %d pages, %d asset files -> %s (base %s, origin %s) in %.1fs\n",
    count($all), $pages, $nAssets, $out, $base === '' ? '/' : $base . '/', $origin, microtime(true) - $t0);
