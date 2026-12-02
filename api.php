<?php
// Read-only JSON for the pantry matcher and the meal planner: every recipe with its ingredients
// (name, qty, unit, grocery search term, canonical key). Public data only; the service worker caches it.
declare(strict_types=1);
require __DIR__ . '/includes/bootstrap.php';
require __DIR__ . '/includes/repo.php';

$pdo = db_or_fail();
if (($_GET['v'] ?? '') !== 'recipes') {
    http_response_code(404);
    header('Content-Type: application/json; charset=utf-8');
    echo '{"error":"unknown"}';
    exit;
}
$json = recipe_index_json(recipe_index($pdo));
$etag = '"' . substr(hash('sha256', $json), 0, 32) . '"';
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: public, max-age=300');
header('ETag: ' . $etag);
if (trim((string)($_SERVER['HTTP_IF_NONE_MATCH'] ?? '')) === $etag) {
    http_response_code(304);
    exit;
}
echo $json;
