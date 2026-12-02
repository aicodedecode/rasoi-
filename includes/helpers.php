<?php
// Pure helper functions. No database, no output. Unit-tested in tests/unit.php.
declare(strict_types=1);

/** Escape for HTML text and attribute context. */
function e($value): string
{
    return htmlspecialchars((string)($value ?? ''), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/** Escape for HTML text nodes only (quotes may stay literal). */
function e_text($value): string
{
    return htmlspecialchars((string)($value ?? ''), ENT_NOQUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/** Kitchen-friendly quantity: 1.5 -> "1½", 0.33 -> "⅓", 250 -> "250". */
function format_qty(?float $q): string
{
    if ($q === null) {
        return '';
    }
    if ($q >= 20) {
        return (string)(int)round($q);
    }
    $whole = (int)floor($q);
    $frac = $q - $whole;
    $map = ['0' => 0.0, '¼' => 0.25, '⅓' => 1 / 3, '½' => 0.5, '⅔' => 2 / 3, '¾' => 0.75, '1' => 1.0];
    $best = '0';
    $bestDist = 2.0;
    foreach ($map as $glyph => $val) {
        $d = abs($frac - $val);
        if ($d < $bestDist - 1e-9) {
            $bestDist = $d;
            $best = (string)$glyph;
        }
    }
    if ($best === '1') {
        return (string)($whole + 1);
    }
    if ($best === '0') {
        return $whole === 0 ? '¼' : (string)$whole;
    }
    return ($whole > 0 ? (string)$whole : '') . $best;
}

/** Scale a quantity from one serving count to another, rounded the way a cook would. */
function scale_qty(?float $q, int $from, int $to): ?float
{
    if ($q === null) {
        return null;
    }
    if ($from <= 0 || $to <= 0) {
        return $q;
    }
    $v = $q * $to / $from;
    if ($v >= 100) {
        return (float)(round($v / 5) * 5);
    }
    if ($v >= 10) {
        return (float)round($v);
    }
    $r = round($v * 4) / 4;
    return (float)max($r, 0.25);
}

/** Catalogue search: does $q match $text? (Refined in the search commit; mirrors searchMatch() in core.js.) */
function search_matches(string $q, string $text): bool
{
    return $q === '' || str_contains(mb_strtolower($text), mb_strtolower(trim($q)));
}

/** URL-safe slug. */
function slugify(string $text): string
{
    $text = strtolower(trim($text));
    $text = preg_replace('/[^a-z0-9]+/', '-', $text) ?? '';
    $text = trim($text, '-');
    return $text === '' ? 'recipe' : substr($text, 0, 120);
}

/** Grocery search links for one ingredient. Keys are stable store ids. */
function store_links(string $term): array
{
    $q = urlencode($term);
    return [
        'blinkit'   => ['name' => 'Blinkit',      'url' => 'https://blinkit.com/s/?q=' . $q],
        'zepto'     => ['name' => 'Zepto',        'url' => 'https://www.zepto.com/search?query=' . $q],
        'bigbasket' => ['name' => 'BigBasket',    'url' => 'https://www.bigbasket.com/ps/?q=' . $q],
        'amazon'    => ['name' => 'Amazon India', 'url' => 'https://www.amazon.in/s?k=' . $q],
        'jiomart'   => ['name' => 'JioMart',      'url' => 'https://www.jiomart.com/search/' . rawurlencode($term)],
    ];
}

/** Pluralise the few count-like units used in recipes ("2 cups", "3 sprigs"). */
function unit_label(string $unit, ?float $qty): string
{
    $plural = ['cup' => 'cups', 'bunch' => 'bunches', 'sprig' => 'sprigs', 'pinch' => 'pinches', 'inch' => 'inches'];
    if ($qty !== null && $qty > 1 && isset($plural[$unit])) {
        return $plural[$unit];
    }
    return $unit;
}

function format_minutes(int $m): string
{
    if ($m < 60) {
        return $m . ' min';
    }
    $h = intdiv($m, 60);
    $r = $m % 60;
    return $h . ' hr' . ($r ? ' ' . $r . ' min' : '');
}

function csrf_token(): string
{
    if (empty($_SESSION['csrf']) || !is_string($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf'];
}

function csrf_valid($token): bool
{
    return is_string($token)
        && isset($_SESSION['csrf'])
        && is_string($_SESSION['csrf'])
        && hash_equals($_SESSION['csrf'], $token);
}

function valid_hex_color($value, string $fallback): string
{
    return (is_string($value) && preg_match('/^#[0-9A-Fa-f]{6}$/', $value)) ? strtoupper($value) : $fallback;
}

/** Fixed vocabularies, shared by public filters and admin validation. */
const REGIONS = ['North', 'South', 'East', 'West', 'North-East'];
const CATEGORIES = [
    'main'      => 'Mains & curries',
    'rice'      => 'Rice & biryani',
    'breakfast' => 'Breakfast',
    'bread'     => 'Breads',
    'street'    => 'Street food',
    'snack'     => 'Snacks',
    'side'      => 'Chutneys & sides',
    'sweet'     => 'Sweets',
    'drink'     => 'Drinks',
];
const DIETS = ['veg' => 'Vegetarian', 'non-veg' => 'Non-vegetarian'];
const TIME_BUCKETS = ['30' => 'Under 30 min', '60' => 'Under 1 hour', '120' => 'Under 2 hours'];

/** Diet and festival tags (stored comma-separated in recipes.tags). Order = display order. */
const TAGS = [
    'vegan'            => 'Vegan',
    'jain'             => 'Jain',
    'no-onion-garlic'  => 'No onion-garlic',
    'gluten-free'      => 'Gluten-free',
    'navratri'         => 'Navratri vrat',
    'diwali'           => 'Diwali',
    'holi'             => 'Holi',
    'eid'              => 'Eid',
    'durga-puja'       => 'Durga Puja',
    'onam'             => 'Onam',
    'pongal'           => 'Pongal',
    'ganesh-chaturthi' => 'Ganesh Chaturthi',
    'christmas'        => 'Christmas',
];
const DIET_TAGS = ['vegan', 'jain', 'no-onion-garlic', 'gluten-free'];
const SPICE_LEVELS = [0 => 'No heat', 1 => 'Mild', 2 => 'Medium', 3 => 'Hot'];
const MEALS = ['breakfast' => 'Breakfast', 'lunch' => 'Lunch', 'dinner' => 'Dinner'];

/** Comma list -> whitelisted, de-duplicated tag keys in canonical order. */
function parse_tags($value): array
{
    $in = is_array($value) ? $value : explode(',', (string)$value);
    $in = array_map(static fn($t) => strtolower(trim((string)$t)), $in);
    return array_values(array_filter(array_keys(TAGS), static fn($k) => in_array($k, $in, true)));
}

/** Minutes -> ISO 8601 duration for schema.org (PT1H20M). */
function iso_duration(int $minutes): string
{
    $minutes = max(0, $minutes);
    $h = intdiv($minutes, 60);
    $m = $minutes % 60;
    return 'PT' . ($h ? $h . 'H' : '') . ($m || !$h ? $m . 'M' : '');
}

/** Substitutions text (one tip per line) -> list of non-empty lines. */
function tip_lines(?string $text): array
{
    return array_values(array_filter(array_map('trim', preg_split('/\R/', (string)$text) ?: []), static fn($l) => $l !== ''));
}

/**
 * Rank other recipes by likeness to $target.
 * Each recipe: ['id', 'category', 'region', 'diet', 'keys' => [ingredient keys]].
 * Score: shared ingredients (Jaccard, ignoring staples) weighs most, then course, region and diet.
 */
function similar_recipes(array $target, array $all, int $n = 4, array $ignore = []): array
{
    $tk = array_values(array_diff(array_unique($target['keys'] ?? []), $ignore));
    $scored = [];
    foreach ($all as $r) {
        if ((int)$r['id'] === (int)$target['id']) {
            continue;
        }
        $rk = array_values(array_diff(array_unique($r['keys'] ?? []), $ignore));
        $union = count(array_unique(array_merge($tk, $rk)));
        $jac = $union ? count(array_intersect($tk, $rk)) / $union : 0;
        $score = $jac * 10
            + ($r['category'] === $target['category'] ? 3 : 0)
            + ($r['region'] === $target['region'] ? 1.5 : 0)
            + ($r['diet'] === $target['diet'] ? 1 : 0);
        $scored[] = [$score, $r];
    }
    usort($scored, static fn($a, $b) => $b[0] <=> $a[0] ?: (int)$a[1]['id'] <=> (int)$b[1]['id']);
    return array_map(static fn($x) => $x[1], array_slice($scored, 0, $n));
}
