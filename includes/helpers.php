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
    if ($q == 0.0) {
        return '0';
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

/** Snap to what a cook measures: whole numbers, or a whole plus ¼ ⅓ ½ ⅔ ¾. Mirrors snap() in assets/js/core.js. */
function snap_qty(float $v): float
{
    if ($v >= 100) {
        return (float)(round($v / 5) * 5);
    }
    if ($v >= 10) {
        return (float)round($v);
    }
    $whole = floor($v);
    $frac = $v - $whole;
    $best = 0.0;
    $d = 2.0;
    foreach ([0, 0.25, 1 / 3, 0.5, 2 / 3, 0.75, 1] as $f) {
        $x = abs($frac - $f);
        if ($x < $d - 1e-9) {
            $d = $x;
            $best = (float)$f;
        }
    }
    return $whole + $best;
}

/** Scale a quantity from one serving count to another, rounded the way a cook would. */
function scale_qty(?float $q, int $from, int $to): ?float
{
    if ($q === null) {
        return null;
    }
    if ($from <= 0 || $to <= 0 || $from === $to) {
        return $q;
    }
    return max(snap_qty($q * $to / $from), 0.25);
}

/** Counted things (cardamom, bay leaf, pinches, cloves of garlic) stay whole. */
function qty_is_whole(string $unit, string $name): bool
{
    return (bool)preg_match('/^(pinch|pinches|sprigs?|cloves?|pcs|pieces?|sticks?|slices?)$/', $unit)
        || ($unit === '' && preg_match('/cardamom|elaichi|\bcloves?\b|laung|bay lea|tej patta|star anise|dried red chill|whole red chill|peppercorn|\beggs?\b|tea bag|green chill|kokum|cinnamon stick|bread slice|\bpav\b/i', $name));
}

/** Scale one ingredient: [qty, unit]. Small spoon amounts step down cup → tbsp → tsp → pinch. Mirrors scaleIngredient(). */
function scale_ingredient(?float $q, string $unit, string $name, int $from, int $to): array
{
    if ($q === null || $from <= 0 || $to <= 0 || $from === $to) {
        return [$q, $unit];
    }
    $v = $q * $to / $from;
    if (qty_is_whole($unit, $name)) {
        return [(float)max(1, round($v)), $unit];
    }
    if ($unit === 'cup' && $v < 0.25) {
        $v *= 16;
        $unit = 'tbsp';
    }
    if ($unit === 'tbsp' && $v < 0.25) {
        $v *= 3;
        $unit = 'tsp';
    }
    if ($unit === 'tsp' && $v < 0.2) {
        return [(float)max(1, round($v * 16)), 'pinch'];
    }
    return [max(snap_qty($v), 0.25), $unit];
}

/** "1½ cups", "2 pinches", "to taste". */
function qty_text(?float $q, string $unit): string
{
    $s = trim(format_qty($q) . ' ' . unit_label($unit, $q));
    return $s === '' ? 'to taste' : $s;
}

/** Scale measured amounts in step text ("1 tsp chilli", "½–1 cup water", Hindi "1 छोटा चम्मच", "2 कप"); times and counts stay. Mirrors scaleText(). */
function scale_text(string $text, int $from, int $to): string
{
    if ($from <= 0 || $to <= 0 || $from === $to) {
        return $text;
    }
    $num = '(?:\d+(?:\.\d+)?\s?[¼½¾⅓⅔]?|[¼½¾⅓⅔])';
    $parse = static function (string $s): float {
        $s = preg_replace('/\s/u', '', $s) ?? $s;
        preg_match('/^(\d+(?:\.\d+)?)?([¼½¾⅓⅔])?$/u', $s, $m);
        $g = ['¼' => 0.25, '½' => 0.5, '¾' => 0.75, '⅓' => 1 / 3, '⅔' => 2 / 3];
        return (isset($m[1]) && $m[1] !== '' ? (float)$m[1] : 0.0) + (isset($m[2]) ? $g[$m[2]] : 0.0);
    };
    $units = '(tsp|tbsp|cups?|g|kg|ml|l|litres?|liters?|(?:छोटा|छोटे|छोटी|बड़ा|बड़े|बड़ी)\s?चम्मच|कप|ग्राम|किलो|मिली|लीटर)';
    return preg_replace_callback('/(' . $num . ')(?:(\s?(?:–|-|to|से)\s?)(' . $num . '))?(\s)' . $units . '(?![A-Za-z\x{0900}-\x{097F}])/u',
        static function (array $m) use ($parse, $from, $to): string {
            $x = scale_qty($parse($m[1]), $from, $to);
            $y = isset($m[3]) && $m[3] !== '' ? scale_qty($parse($m[3]), $from, $to) : null;
            $unit = $m[5];
            $top = $y ?? $x;
            if (preg_match('/^cups?$/', $unit)) {
                $unit = $top > 1 ? 'cups' : 'cup';
            } elseif (preg_match('/^(छोट|बड़)[ाेी](\s?)चम्मच$/u', $unit, $sp)) {
                $unit = $sp[1] . ($top > 1 ? 'े' : 'ा') . $sp[2] . 'चम्मच';
            }
            return format_qty($x) . ($y !== null ? $m[2] . format_qty($y) : '') . $m[4] . $unit;
        }, $text) ?? $text;
}

/** Hindi unit words for recipe units (कप, छोटा चम्मच, ग्राम…); "2 बड़े चम्मच", "3 कलियाँ". Mirrors unitLabelHi() in core.js. */
function unit_label_hi(string $unit, ?float $qty): string
{
    $many = $qty !== null && $qty > 1 && format_qty($qty) !== '1';
    $map = [
        'tsp' => ['छोटा चम्मच', 'छोटे चम्मच'], 'tbsp' => ['बड़ा चम्मच', 'बड़े चम्मच'], 'cup' => ['कप', 'कप'], 'pinch' => ['चुटकी', 'चुटकी'],
        'inch' => ['इंच', 'इंच'], 'g' => ['ग्राम', 'ग्राम'], 'kg' => ['किलो', 'किलो'], 'ml' => ['मिली', 'मिली'], 'l' => ['लीटर', 'लीटर'],
        'clove' => ['कली', 'कलियाँ'], 'cloves' => ['कली', 'कलियाँ'], 'sprig' => ['डंठल', 'डंठल'], 'bunch' => ['गड्डी', 'गड्डी'],
        'lemon-size' => ['नींबू जितनी', 'नींबू जितनी'], 'small ball' => ['छोटी गोली', 'छोटी गोली'], 'pcs' => ['नग', 'नग'],
    ];
    return isset($map[$unit]) ? $map[$unit][$many ? 1 : 0] : $unit;
}

/** "1 छोटा चम्मच", "½ कप"; no amount = "स्वाद अनुसार". */
function qty_text_hi(?float $q, string $unit): string
{
    $s = trim(format_qty($q) . ' ' . unit_label_hi($unit, $q));
    return $s === '' ? 'स्वाद अनुसार' : $s;
}

/** Both languages of an amount (for bi()). */
function qty_bi(?float $q, string $unit): string
{
    return bi(qty_text($q, $unit), qty_text_hi($q, $unit));
}

/**
 * Words that mean the same thing in a recipe search: Hinglish names, English names and common spellings.
 * Shipped to the browser in the catalogue data, so assets/js/core.js searchMatch() uses the same list.
 */
function search_synonyms(): array
{
    return [
        ['potato', 'potatoes', 'aloo', 'alu', 'batata'], ['cauliflower', 'gobi', 'gobhi', 'phool gobi'], ['cabbage', 'patta gobi', 'bandh gobi'],
        ['curd', 'dahi', 'yogurt', 'yoghurt'], ['cumin', 'jeera', 'zeera'], ['onion', 'onions', 'pyaz', 'pyaaz', 'kanda'], ['tomato', 'tomatoes', 'tamatar'],
        ['ginger', 'adrak'], ['garlic', 'lehsun', 'lahsun', 'lasun'], ['turmeric', 'haldi'], ['chilli', 'chillies', 'chili', 'mirch', 'mirchi'],
        ['rice', 'chawal', 'chaawal'], ['flour', 'atta', 'aata'], ['besan', 'gram flour'], ['paneer', 'panir', 'cottage cheese'],
        ['coriander', 'dhaniya', 'dhania'], ['spinach', 'palak'], ['peas', 'matar', 'mattar'], ['carrot', 'gajar'], ['brinjal', 'baingan', 'eggplant'],
        ['chickpeas', 'chana', 'chole', 'chhole'], ['kidney beans', 'rajma', 'rajmah'], ['lentils', 'dal', 'daal', 'dhal'], ['milk', 'doodh', 'dudh'],
        ['sugar', 'cheeni', 'chini'], ['jaggery', 'gur', 'gud'], ['coconut', 'nariyal'], ['chicken', 'murgh', 'murg', 'murga'],
        ['mutton', 'gosht', 'lamb', 'goat'], ['fish', 'machli', 'machhi', 'maach', 'meen'], ['prawns', 'prawn', 'jhinga', 'shrimp', 'chingri'],
        ['egg', 'eggs', 'anda', 'ande'], ['biryani', 'biriyani', 'briyani', 'biriani', 'biryanee'], ['kheer', 'payasam', 'payesh', 'kheeri'],
        ['dosa', 'dosai', 'dose'], ['mint', 'pudina'], ['fenugreek', 'methi'], ['lemon', 'nimbu', 'lime'], ['semolina', 'sooji', 'suji', 'rava'],
        ['butter', 'makhan', 'makkhan', 'makhani'], ['cream', 'malai'], ['sweet', 'mithai', 'meetha'], ['cardamom', 'elaichi'], ['saffron', 'kesar'],
        ['tamarind', 'imli'], ['jackfruit', 'kathal'], ['lotus stem', 'nadru', 'kamal kakdi'], ['pickle', 'achar', 'achaar'],
        // millets, pulses and vegetables people search by their Hindi, regional or English name
        ['ragi', 'nachni', 'nachani', 'mandua', 'finger millet'], ['jowar', 'jwari', 'sorghum'], ['bajra', 'bajri', 'pearl millet'], ['millet', 'millets', 'siridhanya'],
        ['soya', 'soy', 'soyabean', 'soybean', 'soya chunks', 'nutrela', 'meal maker'], ['lauki', 'ghiya', 'dudhi', 'bottle gourd', 'sorakaya'],
        ['bhindi', 'okra', 'lady finger', 'ladyfinger', 'vendakkai'], ['karela', 'bitter gourd', 'pavakkai', 'karla'], ['arbi', 'colocasia', 'taro', 'kachu', 'arvi'],
        ['moong', 'mung', 'green gram'], ['masoor', 'masur', 'red lentil', 'red lentils'], ['toor', 'tuvar', 'arhar', 'pigeon pea', 'pigeon peas'],
        ['urad', 'urid', 'black gram'], ['sprouts', 'sprouted', 'ankurit'], ['drumstick', 'drumsticks', 'moringa', 'sahjan', 'murungakkai', 'shevga'],
        ['makhana', 'fox nut', 'foxnut', 'lotus seed'], ['sabudana', 'sago', 'tapioca pearls'], ['poha', 'flattened rice', 'beaten rice', 'chira', 'chuda'],
        ['capsicum', 'shimla mirch', 'bell pepper'], ['corn', 'makai', 'makki', 'bhutta', 'maize'], ['pumpkin', 'kaddu', 'sitaphal', 'kumro'],
        ['cucumber', 'kheera', 'kakdi'], ['peanut', 'peanuts', 'moongfali', 'mungfali', 'shengdana', 'groundnut'], ['sesame', 'til seeds', 'ellu', 'gingelly'],
        ['mustard', 'sarson', 'shorshe', 'kasundi'], ['curry leaves', 'kadi patta', 'kadhi patta', 'karivepaku'], ['raw banana', 'kachha kela', 'plantain', 'vazhakkai'],
        ['yam', 'suran', 'jimikand', 'elephant foot'], ['ash gourd', 'petha', 'kumbalanga'], ['raw mango', 'kairi', 'kacchi keri', 'mangai'],
        ['mushroom', 'mushrooms', 'khumb', 'dhingri'], ['beetroot', 'beet', 'chukandar'], ['radish', 'mooli', 'muli'], ['black eyed beans', 'lobia', 'chawli', 'cowpea'],
        ['tofu', 'bean curd'], ['ghee', 'clarified butter'], ['kala chana', 'black chickpeas'], ['khichdi', 'khichri', 'khichuri', 'kichdi'],
        ['idli', 'idly'], ['paratha', 'parantha'], ['roti', 'chapati', 'phulka'], ['halwa', 'halva', 'sheera'], ['ladoo', 'laddu', 'laddoo', 'ladu'],
    ];
}

/**
 * Folded query with each multi-word synonym ("lady finger", "bottle gourd") swapped for its group's first one-word
 * name (bhindi, lauki), so the phrase is searched as one word. Mirrors searchExpand() in assets/js/core.js.
 */
function search_expand(string $q, array $syn): string
{
    $fq = search_fold($q);
    if (!str_contains($fq, ' ')) {
        return $fq;
    }
    foreach ($syn as $group) {
        $one = null;
        foreach ($group as $w) {
            if (!str_contains($w, ' ')) {
                $one = $w;
                break;
            }
        }
        if ($one === null) {
            continue;
        }
        foreach ($group as $w) {
            if (str_contains($w, ' ') && str_contains(' ' . $fq . ' ', ' ' . $w . ' ')) {
                $fq = trim(str_replace(' ' . $w . ' ', ' ' . $one . ' ', ' ' . $fq . ' '));
            }
        }
    }
    return $fq;
}

/** Lower-case, accents off, punctuation to spaces; Devanagari kept. */
function search_fold(string $s): string
{
    $s = mb_strtolower($s);
    if (class_exists('Normalizer')) {
        $s = (string)Normalizer::normalize($s, Normalizer::FORM_D);
    }
    $s = strtr($s, ['é' => 'e', 'è' => 'e', 'ê' => 'e', 'ë' => 'e', 'á' => 'a', 'à' => 'a', 'â' => 'a', 'ä' => 'a', 'í' => 'i', 'î' => 'i', 'ï' => 'i',
                    'ó' => 'o', 'ô' => 'o', 'ö' => 'o', 'ú' => 'u', 'û' => 'u', 'ü' => 'u', 'ç' => 'c', 'ñ' => 'n']);
    $s = preg_replace('/[\x{0300}-\x{036f}\x{093C}]/u', '', $s) ?? $s;   // Hindi: nukta dropped, chandrabindu = anusvara (mirrors core.js)
    $s = str_replace('ँ', 'ं', $s);
    $s = preg_replace('/[^a-z0-9\x{0900}-\x{097F}]+/u', ' ', $s) ?? $s;
    return trim($s);
}

/** Typos forgiven for a query word: none under 5 letters, 1 for 5–6, 2 from 7 (Latin words only). */
function search_slack(string $w): int
{
    $n = strlen($w);
    return preg_match('/[^a-z]/', $w) ? 0 : ($n < 5 ? 0 : ($n < 7 ? 1 : 2));
}

/**
 * Catalogue search: every query word must be found (any order), as a substring of the text, through a
 * synonym (aloo ↔ potato) or within a typo or two of a word in the text (biriyani → biryani).
 * Mirrors searchMatch() in assets/js/core.js; both run tests/fixtures/search-cases.json.
 */
function search_matches(string $q, string $text, ?array $syn = null): bool
{
    $syn ??= search_synonyms();
    $tokens = array_values(array_filter(explode(' ', search_expand($q, $syn)), static fn($t) => $t !== ''));
    if (!$tokens) {
        return true;
    }
    $hay = ' ' . search_fold($text) . ' ';
    $words = array_unique(array_filter(explode(' ', $hay), static fn($w) => $w !== ''));
    foreach ($tokens as $tok) {
        $alts = [$tok];
        foreach ($syn as $group) {
            if (in_array($tok, $group, true)) {
                $alts = array_merge($alts, $group);
            }
        }
        $found = false;
        foreach (array_unique($alts) as $a) {
            if (str_contains($hay, strlen($a) < 3 ? ' ' . $a : $a)) {
                $found = true;
                break;
            }
            $slack = search_slack($a);
            if ($slack) {
                foreach ($words as $w) {
                    if (abs(strlen($w) - strlen($a)) <= $slack && levenshtein($a, $w) <= $slack) {
                        $found = true;
                        break 2;
                    }
                }
            }
        }
        if (!$found) {
            return false;
        }
    }
    return true;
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
    if ($qty !== null && $qty > 1 && isset($plural[$unit]) && format_qty($qty) !== '1') {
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

/** Short form for cards, so it never wraps: "45 min", "3h 40m", "2h". */
function format_minutes_compact(int $m): string
{
    if ($m < 60) {
        return $m . ' min';
    }
    $r = $m % 60;
    return intdiv($m, 60) . 'h' . ($r ? ' ' . $r . 'm' : '');
}

function format_minutes_compact_hi(int $m): string
{
    if ($m < 60) {
        return $m . ' मिनट';
    }
    $r = $m % 60;
    return intdiv($m, 60) . ' घं' . ($r ? ' ' . $r . ' मि' : '');
}

/** Total time the cook waits for or works on: prep + cook + passive (soak, ferment, marinate). */
function recipe_total_minutes(array $r): int
{
    return (int)$r['prep_minutes'] + (int)$r['cook_minutes'] + (int)($r['passive_minutes'] ?? 0);
}

/** "1 घंटा 20 मिनट" */
function format_minutes_hi(int $m): string
{
    if ($m < 60) {
        return $m . ' मिनट';
    }
    $h = intdiv($m, 60);
    $r = $m % 60;
    return $h . ' घंटे' . ($r ? ' ' . $r . ' मिनट' : '');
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
    'salad'     => 'Salads',
    'soup'      => 'Soups',
];
/** Static edition: cards rendered into the home page before "Show all" (the rest sit in a <template>). */
const CATALOGUE_FIRST = 24;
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
    'easy-digest'      => 'Easy to digest',
    'millet'           => 'Millet',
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
    return array_values(array_filter(array_map('trim', preg_split('/\R/u', (string)$text) ?: []), static fn($l) => $l !== ''));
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

require_once __DIR__ . '/search.php';
