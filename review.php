<?php
// Visitor review endpoint.
//   GET  review.php?token=<recipe id>   -> {"token": "..."} fresh signed form token (no cookies)
//   POST review.php                      -> stores a *pending* review; an admin approves it before it shows.
// Answers JSON when the browser asks for it (recipe.js), otherwise redirects back to the recipe.
declare(strict_types=1);
require __DIR__ . '/includes/bootstrap.php';
require __DIR__ . '/includes/repo.php';

$pdo = db_or_fail();
$wantsJson = str_contains((string)($_SERVER['HTTP_ACCEPT'] ?? ''), 'application/json');
$visitor = visitor_hash((string)($_SERVER['REMOTE_ADDR'] ?? ''), app_secret());

function respond(int $code, string $status, string $message, ?array $recipe, bool $json, array $extra = []): never
{
    http_response_code($code);
    header('Cache-Control: no-store');
    if ($json || !$recipe) {
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['ok' => $status === 'thanks', 'status' => $status, 'message' => $message] + $extra, JSON_UNESCAPED_UNICODE);
        exit;
    }
    header('Location: ' . recipe_url($recipe['slug'], ['review' => $status]) . '#reviews', true, 303);
    exit;
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method === 'GET' && isset($_GET['token'])) {
    $id = filter_var($_GET['token'], FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    $st = $pdo->prepare('SELECT id FROM recipes WHERE id = ?');
    $st->execute([$id ?: 0]);
    if (!$id || !$st->fetch()) {
        respond(404, 'not-found', 'Recipe not found.', null, true);
    }
    respond(200, 'token', '', null, true, ['token' => review_token(app_secret(), (int)$id, $visitor, time())]);
}
if ($method !== 'POST') {
    header('Allow: GET, POST');
    respond(405, 'method', 'Method not allowed.', null, true);
}
if (!origin_allowed($_SERVER['HTTP_ORIGIN'] ?? null, (string)($_SERVER['HTTP_HOST'] ?? ''))) {
    respond(403, 'origin', 'Reviews can only be sent from this site.', null, true);
}

$id = filter_var($_POST['recipe_id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
$st = $pdo->prepare('SELECT id, slug FROM recipes WHERE id = ?');
$st->execute([$id ?: 0]);
$recipe = $st->fetch() ?: null;
if (!$recipe) {
    respond(404, 'not-found', 'Recipe not found.', null, true);
}

$tok = review_token_check($_POST['token'] ?? null, app_secret(), (int)$recipe['id'], $visitor, time());
if ($tok === 'invalid' || $tok === 'expired') {
    respond(400, 'expired', 'That form was open a long time. Please reload the page and send your review again.', $recipe, $wantsJson);
}
[$data, $errors] = validate_review($_POST);
if ($tok === 'too-fast' || isset($errors['spam'])) {
    // Bots: answer like success so they learn nothing, but store nothing.
    respond(200, 'thanks', 'Thank you! Your review will appear once the kitchen office has had a look.', $recipe, $wantsJson);
}
if ($errors) {
    respond(422, 'invalid', implode(' ', $errors), $recipe, $wantsJson, ['errors' => $errors]);
}
[$recent10, $recentDay] = recent_review_counts($pdo, $visitor);
if (review_rate_limited($recent10, $recentDay)) {
    header('Retry-After: 600');
    respond(429, 'limited', 'You have sent several reviews in a short time. Please try again a little later.', $recipe, $wantsJson);
}
insert_review($pdo, (int)$recipe['id'], $data, $visitor);
respond(201, 'thanks', 'Thank you! Your review will appear once the kitchen office has had a look.', $recipe, $wantsJson);
