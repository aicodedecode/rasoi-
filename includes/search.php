<?php
// Catalogue search beyond yes/no matching: relevance ranking, intents ("high protein", "under 30", "jain" → filters),
// "Did you mean …?" and autocomplete. Every function here is mirrored in assets/js/core.js (searchScore, searchIntents,
// searchDidYouMean, searchSuggest) and both run tests/fixtures/search-rank-cases.json, so the PHP edition and the
// static app rank and suggest the same way. Rule-based and offline: no model, no network.
declare(strict_types=1);

/** Field order for search_score(): weights are per field. */
const SEARCH_FIELD_WEIGHTS = [10, 10, 6, 5, 4, 2];   // title, Hindi title, cuisine, tags, ingredients, description
/** Match quality, per mille: exact word > word prefix > inside a word > typo; a synonym counts 60 % of a direct hit. */
const SEARCH_Q_EXACT = 1000, SEARCH_Q_PREFIX = 750, SEARCH_Q_INFIX = 500, SEARCH_Q_TYPO = 350;

/**
 * Words in a query that mean a filter. [phrases, filter key, value]. Phrases are already folded (search_fold()).
 * Longer phrases win ("non veg" before "veg", "no onion garlic" before "no onion"). Shipped to the browser.
 */
function search_intent_rules(): array
{
    return [
        [['high protein', 'protein rich', 'protein', 'gym', 'muscle', 'bodybuilding', 'प्रोटीन'], 'goal', 'high-protein'],
        [['diabetic', 'diabetes', 'diabetes friendly', 'sugar free', 'low gi', 'low sugar', 'शुगर', 'डायबिटीज'], 'goal', 'diabetes'],
        [['weight loss', 'low calorie', 'low cal', 'weight'], 'goal', 'weight'],
        [['high fibre', 'high fiber', 'fibre', 'fiber'], 'goal', 'high-fibre'],
        [['iron rich', 'iron', 'anaemia', 'anemia'], 'goal', 'iron-rich'],
        [['heart healthy', 'low sodium', 'low salt', 'bp', 'blood pressure'], 'goal', 'heart'],
        [['easy to digest', 'sick day', 'recovery'], 'goal', 'easy-digest'],
        [['quick', 'fast', 'instant', 'jaldi', 'under 30', 'under 30 min', 'under 30 mins', 'under 30 minutes', '30 min', '30 mins', '30 minutes'], 'time', '30'],
        [['under 1 hour', 'under an hour', 'under 60', 'under 60 min', 'under 60 minutes', '1 hour'], 'time', '60'],
        [['non veg', 'nonveg', 'non vegetarian', 'मांसाहारी'], 'diet', 'non-veg'],
        [['veg', 'vegetarian', 'veggie', 'shakahari', 'शाकाहारी'], 'diet', 'veg'],
        [['no onion garlic', 'no onion no garlic', 'without onion garlic', 'without onion and garlic', 'no onion and garlic', 'no onion', 'no garlic', 'satvik', 'sattvic'], 'tag', 'no-onion-garlic'],
        [['jain', 'जैन'], 'tag', 'jain'],
        [['vegan', 'plant based', 'dairy free'], 'tag', 'vegan'],
        [['gluten free', 'no gluten'], 'tag', 'gluten-free'],
        [['vrat', 'fasting', 'upvas', 'navratri'], 'tag', 'navratri'],
        [['breakfast', 'nashta', 'naashta', 'tiffin', 'नाश्ता'], 'category', 'breakfast'],
        [['salad', 'salads', 'सलाद'], 'category', 'salad'],
        [['soup', 'soups', 'shorba', 'सूप'], 'category', 'soup'],
        [['dessert', 'desserts', 'sweets', 'mithai', 'मिठाई'], 'category', 'sweet'],
        [['snack', 'snacks'], 'category', 'snack'],
        [['drink', 'drinks', 'beverage', 'beverages'], 'category', 'drink'],
        [['street food'], 'category', 'street'],
        [['south indian', 'dakshin bharatiya'], 'region', 'South'],
        [['north indian'], 'region', 'North'],
        [['north east', 'northeast', 'north eastern', 'northeastern'], 'region', 'North-East'],
        [['east indian'], 'region', 'East'],
        [['west indian'], 'region', 'West'],
    ];
}

/**
 * Pull filter words out of a query. $current: filters already chosen (they win; a phrase that disagrees stays in the text).
 * Returns ['q' => the rest of the query, 'f' => [key => value], 'spans' => [key => phrase]].
 */
function search_intents(string $q, array $current = [], ?array $rules = null): array
{
    $rules ??= search_intent_rules();
    $tok = array_values(array_filter(explode(' ', search_fold($q)), static fn($t) => $t !== ''));
    $phrases = [];
    foreach ($rules as $ri => [$list, $key, $value]) {
        foreach ($list as $pi => $p) {
            $phrases[] = [explode(' ', $p), $key, $value, $ri * 100 + $pi];
        }
    }
    usort($phrases, static fn($a, $b) => count($b[0]) <=> count($a[0]) ?: $a[3] <=> $b[3]);
    $used = array_fill(0, count($tok), false);
    $f = [];
    $spans = [];
    foreach ($phrases as [$words, $key, $value]) {
        $n = count($words);
        for ($i = 0; $i + $n <= count($tok); $i++) {
            $hit = true;
            for ($j = 0; $j < $n; $j++) {
                if ($used[$i + $j] || $tok[$i + $j] !== $words[$j]) {
                    $hit = false;
                    break;
                }
            }
            if (!$hit) {
                continue;
            }
            $have = ($current[$key] ?? '') !== '' ? (string)$current[$key] : ($f[$key] ?? '');
            if ($have !== '' && $have !== $value) {
                continue;
            }
            if (($current[$key] ?? '') === '') {
                $f[$key] = $value;
                $spans[$key] = implode(' ', $words);
            }
            for ($j = 0; $j < $n; $j++) {
                $used[$i + $j] = true;
            }
        }
    }
    if (!in_array(true, $used, true)) {
        return ['q' => $q, 'f' => [], 'spans' => []];
    }
    $rest = [];
    foreach ($tok as $i => $t) {
        if (!$used[$i]) {
            $rest[] = $t;
        }
    }
    return ['q' => implode(' ', $rest), 'f' => $f, 'spans' => $spans];
}

/** How well one query word (or one of its synonyms) sits in one field: 0 or a SEARCH_Q_* value. */
function search_field_quality(string $alt, string $hay, array $words): int
{
    if (str_contains($hay, ' ' . $alt . ' ')) {
        return SEARCH_Q_EXACT;
    }
    if (str_contains($hay, ' ' . $alt)) {
        return SEARCH_Q_PREFIX;
    }
    if (mb_strlen($alt) >= 3 && str_contains($hay, $alt)) {
        return SEARCH_Q_INFIX;
    }
    $slack = search_slack($alt);
    if ($slack) {
        foreach ($words as $w) {
            if (abs(strlen($w) - strlen($alt)) <= $slack && levenshtein($alt, $w) <= $slack) {
                return SEARCH_Q_TYPO;
            }
        }
    }
    return 0;
}

/**
 * Relevance of a recipe for a query; 0 when search_matches() says no. Integer maths, so PHP and JS agree exactly.
 * $fields: [title, Hindi title, cuisine, tag labels, ingredient names, description] (see recipe_search_fields()).
 * Per word: 10 × the best field (weight × quality) + every other field once, so a word in the title beats one in the
 * description. Bonuses: every word in the title, the whole query as a phrase in the title (or elsewhere), title starts
 * with the query, title is the query.
 */
function search_score(string $q, array $fields, ?array $syn = null): int
{
    $syn ??= search_synonyms();
    $tokens = array_values(array_filter(explode(' ', search_expand($q, $syn)), static fn($t) => $t !== ''));
    if (!$tokens) {
        return 0;
    }
    $text = implode("\n", [$fields[0], $fields[1], $fields[2], $fields[5], $fields[4], $fields[3]]);
    if (!search_matches($q, $text, $syn)) {
        return 0;
    }
    $hays = [];
    $words = [];
    foreach ($fields as $i => $v) {
        $fold = search_fold((string)$v);
        $hays[$i] = ' ' . $fold . ' ';
        $words[$i] = array_values(array_unique(array_filter(explode(' ', $fold), static fn($w) => $w !== '')));
    }
    $score = 0;
    $inTitle = 0;
    foreach ($tokens as $tok) {
        $alts = [[$tok, 10]];
        foreach ($syn as $group) {
            if (in_array($tok, $group, true)) {
                foreach ($group as $a) {
                    if ($a !== $tok) {
                        $alts[] = [$a, 6];
                    }
                }
            }
        }
        $best = 0;
        $sum = 0;
        $titleHit = false;
        foreach (SEARCH_FIELD_WEIGHTS as $i => $w) {
            $qBest = 0;
            foreach ($alts as [$a, $mult]) {
                $qa = intdiv(search_field_quality($a, $hays[$i], $words[$i]) * $mult, 10);
                if ($qa > $qBest) {
                    $qBest = $qa;
                }
            }
            $v = $w * $qBest;
            $sum += $v;
            if ($v > $best) {
                $best = $v;
            }
            if ($i < 2 && $qBest >= SEARCH_Q_PREFIX) {
                $titleHit = true;
            }
        }
        $score += 10 * $best + ($sum - $best);
        if ($titleHit) {
            $inTitle++;
        }
    }
    $phrase = implode(' ', $tokens);
    $t0 = search_fold((string)$fields[0]);
    $t1 = search_fold((string)$fields[1]);
    if ($inTitle === count($tokens)) {
        $score += 50000;
    }
    if (count($tokens) > 1) {
        if (str_contains(' ' . $t0 . ' ', ' ' . $phrase) || str_contains(' ' . $t1 . ' ', ' ' . $phrase)) {
            $score += 80000;
        } else {
            foreach ([2, 3, 4, 5] as $i) {
                if (str_contains($hays[$i], ' ' . $phrase)) {
                    $score += 20000;
                    break;
                }
            }
        }
    }
    if (str_starts_with($t0, $phrase) || ($t1 !== '' && str_starts_with($t1, $phrase))) {
        $score += 30000;
    }
    if ($t0 === $phrase || $t1 === $phrase) {
        $score += 50000;
    }
    return $score;
}

/**
 * Sort search hits best first; ties keep their catalogue order. $items: [[score, position, payload], ...].
 * Returns the payloads.
 */
function search_rank(array $items): array
{
    usort($items, static fn($a, $b) => $b[0] <=> $a[0] ?: $a[1] <=> $b[1]);
    return array_map(static fn($x) => $x[2], $items);
}

/** Words to suggest from: folded words (3+ letters) of titles, cuisines and ingredient names, with how often each occurs. */
function search_vocab(array $fieldRows): array
{
    $v = [];
    foreach ($fieldRows as $f) {
        foreach ([$f[0], $f[2], $f[4]] as $text) {
            foreach (explode(' ', search_fold((string)$text)) as $w) {
                if (strlen($w) >= 3 && preg_match('/^[a-z]+$/', $w)) {
                    $v[$w] = ($v[$w] ?? 0) + 1;
                }
            }
        }
    }
    return $v;
}

/** Typos allowed for "Did you mean": 1 up to 3 letters, 2 up to 5, then 3 (the suggestion is only shown when it finds something). */
function search_dym_slack(int $n): int
{
    return $n <= 3 ? 1 : ($n <= 5 ? 2 : 3);
}

/**
 * "Did you mean …?" for a query that found nothing: every unknown (Latin) word is swapped for the closest known word
 * (fewest edits, then the most common, then alphabetical). A word is known when a vocabulary word starts with it or
 * with one of its synonyms. Returns null when there is nothing better to offer.
 */
function search_did_you_mean(string $q, array $vocab, ?array $syn = null): ?string
{
    $syn ??= search_synonyms();
    $tokens = array_values(array_filter(explode(' ', search_fold($q)), static fn($t) => $t !== ''));
    if (!$tokens) {
        return null;
    }
    $changed = false;
    $out = [];
    foreach ($tokens as $tok) {
        $alts = [$tok];
        foreach ($syn as $group) {
            if (in_array($tok, $group, true)) {
                $alts = array_merge($alts, $group);
            }
        }
        $known = false;
        foreach ($vocab as $w => $n) {
            foreach ($alts as $a) {
                if (str_starts_with((string)$w, $a)) {
                    $known = true;
                    break 2;
                }
            }
        }
        if ($known || !preg_match('/^[a-z]+$/', $tok) || strlen($tok) < 3) {
            $out[] = $tok;
            continue;
        }
        $max = search_dym_slack(strlen($tok));
        $best = null;
        $bestD = PHP_INT_MAX;
        $bestN = 0;
        foreach ($vocab as $w => $n) {
            $w = (string)$w;
            if (abs(strlen($w) - strlen($tok)) > $max) {
                continue;
            }
            $d = levenshtein($tok, $w);
            if ($d > $max) {
                continue;
            }
            if ($d < $bestD || ($d === $bestD && ($n > $bestN || ($n === $bestN && strcmp($w, (string)$best) < 0)))) {
                $best = $w;
                $bestD = $d;
                $bestN = $n;
            }
        }
        if ($best === null) {
            $out[] = $tok;
        } else {
            $out[] = $best;
            $changed = true;
        }
    }
    return $changed ? implode(' ', $out) : null;
}

/**
 * Autocomplete. $entries: [[label, kind, alt], ...] with kind recipe | cuisine | ingredient and alt an optional
 * second name (the Hindi title). Rank: the label (or alt) starts with the query 3, every query word starts a word of
 * it (or a synonym does) 2, the query is inside it 1; then recipe before cuisine before ingredient, shorter first,
 * then alphabetical. Returns up to $n entries.
 */
function search_suggest(string $q, array $entries, int $n = 6, ?array $syn = null): array
{
    $syn ??= search_synonyms();
    $fq = search_fold($q);
    if (mb_strlen($fq) < 2) {
        return [];
    }
    $tokens = explode(' ', $fq);
    $alts = [];
    foreach ($tokens as $i => $t) {
        $alts[$i] = [$t];
        foreach ($syn as $group) {
            if (in_array($t, $group, true)) {
                $alts[$i] = array_merge($alts[$i], $group);
            }
        }
    }
    $rank = ['recipe' => 0, 'cuisine' => 1, 'ingredient' => 2];
    $hits = [];
    foreach ($entries as $pos => $e) {
        $best = 0;
        foreach ([$e[0], $e[2] ?? ''] as $name) {
            $f = search_fold((string)$name);
            if ($f === '') {
                continue;
            }
            $s = 0;
            if (str_starts_with($f, $fq)) {
                $s = 3;
            } else {
                $hay = ' ' . $f;
                $all = true;
                foreach ($alts as $list) {
                    $one = false;
                    foreach ($list as $a) {
                        if (str_contains($hay, ' ' . $a)) {
                            $one = true;
                            break;
                        }
                    }
                    if (!$one) {
                        $all = false;
                        break;
                    }
                }
                if ($all) {
                    $s = 2;
                } elseif (mb_strlen($fq) >= 3 && str_contains($f, $fq)) {
                    $s = 1;
                }
            }
            $best = max($best, $s);
        }
        if ($best > 0) {
            $hits[] = [$best, $rank[$e[1]] ?? 3, mb_strlen((string)$e[0]), search_fold((string)$e[0]), $pos, $e];
        }
    }
    usort($hits, static fn($a, $b) => $b[0] <=> $a[0] ?: $a[1] <=> $b[1] ?: $a[2] <=> $b[2] ?: strcmp($a[3], $b[3]) ?: $a[4] <=> $b[4]);
    return array_map(static fn($h) => $h[5], array_slice($hits, 0, $n));
}

/** Autocomplete entries for a recipe list: titles (with the Hindi title), then cuisines, then ingredient names. */
function search_entries(array $fieldRows): array
{
    $out = [];
    $seen = [];
    foreach ($fieldRows as $f) {
        $out[] = [(string)$f[0], 'recipe', (string)$f[1]];
    }
    foreach (['cuisine' => 2, 'ingredient' => 4] as $kind => $i) {
        foreach ($fieldRows as $f) {
            foreach (explode("\n", (string)$f[$i]) as $name) {
                $name = trim($name);
                $k = search_fold($name);
                if ($k === '' || isset($seen[$k])) {
                    continue;
                }
                $seen[$k] = true;
                $out[] = [$name, $kind, ''];
            }
        }
    }
    return $out;
}
