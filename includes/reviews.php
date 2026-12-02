<?php
// Visitor reviews: validation, a cookie-less signed form token, and rate-limit rules.
// Pure functions (no DB, no output). Unit-tested in tests/unit.php.
declare(strict_types=1);

const REVIEW_MIN_SECONDS = 3;        // a human takes longer than this to rate and write
const REVIEW_TOKEN_TTL = 86400;      // a form older than a day must be reloaded
const REVIEW_MAX_PER_10_MIN = 3;     // per visitor (hashed IP)
const REVIEW_MAX_PER_DAY = 10;
const REVIEW_BODY_MIN = 10;
const REVIEW_BODY_MAX = 1000;

/** Strip control characters (keep newlines/tabs) and tidy whitespace. */
function clean_text(string $s, int $max): string
{
    $s = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\x{200B}-\x{200F}\x{202A}-\x{202E}\x{2066}-\x{2069}]/u', '', $s) ?? '';
    $s = str_replace(["\r\n", "\r"], "\n", $s);
    $s = preg_replace("/\n{3,}/", "\n\n", $s) ?? $s;
    return mb_substr(trim($s), 0, $max);
}

/** Validate a submitted review. Returns [clean data, errors keyed by field]. */
function validate_review(array $in): array
{
    $err = [];
    $author = clean_text(is_string($in['author'] ?? null) ? $in['author'] : '', 60);
    $author = preg_replace('/\s+/', ' ', $author) ?? $author;
    $body = clean_text(is_string($in['body'] ?? null) ? $in['body'] : '', REVIEW_BODY_MAX + 1);
    $rating = filter_var($in['rating'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 5]]);

    if (mb_strlen($author) < 2) {
        $err['author'] = 'Add your name (at least 2 letters).';
    }
    if ($rating === false) {
        $err['rating'] = 'Choose a rating from 1 to 5 stars.';
    }
    if (mb_strlen($body) < REVIEW_BODY_MIN) {
        $err['body'] = 'Tell us a little more (at least ' . REVIEW_BODY_MIN . ' characters).';
    } elseif (mb_strlen($body) > REVIEW_BODY_MAX) {
        $err['body'] = 'Please keep it under ' . REVIEW_BODY_MAX . ' characters.';
    } elseif (preg_match_all('~https?://|www\.~i', $body) > 1) {
        $err['body'] = 'Please leave out links.';
    }
    // Honeypot: a hidden field people never see. Bots fill it in.
    if (trim((string)($in['website'] ?? '')) !== '') {
        $err['spam'] = 'This review looks automated.';
    }
    return [['author' => $author, 'rating' => $rating === false ? 0 : $rating, 'body' => $body], $err];
}

/** Privacy-friendly visitor id: we keep an HMAC of the IP, never the IP itself. */
function visitor_hash(string $ip, string $key): string
{
    return hash_hmac('sha256', 'ip|' . $ip, $key);
}

/**
 * Signed review-form token. Public pages set no cookies, so instead of a session CSRF token the form
 * carries "<issued>.<hmac(recipe, visitor, issued)>". It cannot be forged without the server key, is
 * bound to the recipe and the visitor's (hashed) IP, and expires.
 */
function review_token(string $key, int $recipeId, string $visitor, int $issued): string
{
    return $issued . '.' . hash_hmac('sha256', 'review|' . $recipeId . '|' . $visitor . '|' . $issued, $key);
}

/** 'ok' | 'invalid' | 'too-fast' | 'expired' */
function review_token_check($token, string $key, int $recipeId, string $visitor, int $now): string
{
    if (!is_string($token) || !preg_match('/^(\d{1,12})\.([a-f0-9]{64})$/', $token, $m)) {
        return 'invalid';
    }
    $issued = (int)$m[1];
    if (!hash_equals(review_token($key, $recipeId, $visitor, $issued), $token)) {
        return 'invalid';
    }
    $age = $now - $issued;
    if ($age < REVIEW_MIN_SECONDS) {
        return 'too-fast';
    }
    if ($age > REVIEW_TOKEN_TTL) {
        return 'expired';
    }
    return 'ok';
}

/** Rate-limit rule. $recent10 / $recentDay: this visitor's submissions in the last 10 min / 24 h. */
function review_rate_limited(int $recent10, int $recentDay): bool
{
    return $recent10 >= REVIEW_MAX_PER_10_MIN || $recentDay >= REVIEW_MAX_PER_DAY;
}

/** Same-origin check for POSTs when the browser sends Origin (all current browsers do on POST). */
function origin_allowed(?string $origin, string $host): bool
{
    if ($origin === null || $origin === '') {
        return true;   // older clients / privacy tools; the signed token still applies
    }
    $h = parse_url($origin, PHP_URL_HOST);
    $p = parse_url($origin, PHP_URL_PORT);
    $hostOnly = preg_replace('/:\d+$/', '', $host);
    $hostPort = preg_match('/:(\d+)$/', $host, $m) ? (int)$m[1] : null;
    return is_string($h) && strcasecmp($h, (string)$hostOnly) === 0 && ($p === null || $p === $hostPort);
}

/** "4.5" style average and star string for display. */
function stars_text(float $avg): string
{
    $full = (int)round($avg);
    return str_repeat('★', $full) . str_repeat('☆', 5 - $full);
}
