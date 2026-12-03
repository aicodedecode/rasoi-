<?php
// sitemap.xml (served at /sitemap.xml by .htaccess): home, tools and every recipe.
declare(strict_types=1);
require __DIR__ . '/includes/bootstrap.php';
require __DIR__ . '/includes/repo.php';

$pdo = db_or_fail();
header('Content-Type: application/xml; charset=utf-8');
header('Cache-Control: public, max-age=3600');
$urls = [[url(''), null, '1.0'], [url('health.php'), null, '0.7'], [url('pantry.php'), null, '0.6'], [url('planner.php'), null, '0.5']];
foreach ($pdo->query('SELECT slug, updated_at FROM recipes ORDER BY id') as $r) {
    $urls[] = [recipe_url($r['slug']), substr((string)$r['updated_at'], 0, 10), '0.8'];
}
echo '<?xml version="1.0" encoding="UTF-8"?>' . "\n" . '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' . "\n";
foreach ($urls as [$path, $mod, $prio]) {
    echo '  <url><loc>' . htmlspecialchars(absolute_url($path), ENT_XML1 | ENT_QUOTES, 'UTF-8') . '</loc>'
        . ($mod ? '<lastmod>' . htmlspecialchars($mod, ENT_XML1) . '</lastmod>' : '') . '<priority>' . $prio . '</priority></url>' . "\n";
}
echo '</urlset>' . "\n";
