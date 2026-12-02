<?php
// Plain-PHP unit tests for the pure helpers. Run: php tests/unit.php
declare(strict_types=1);
require __DIR__ . '/../includes/helpers.php';

$pass = 0; $fail = 0;
function check(string $name, $expected, $actual): void {
    global $pass, $fail;
    if ($expected === $actual) { $pass++; return; }
    $fail++;
    fwrite(STDERR, "FAIL: $name\n  expected: " . var_export($expected, true) . "\n  actual:   " . var_export($actual, true) . "\n");
}

// e(): HTML escaping
check('e escapes tags+quotes', '&lt;script&gt;&quot;x&#039;', e('<script>"x\''));
check('e handles null', '', e(null));

// format_qty(): kitchen-friendly fractions
check('fmt null', '', format_qty(null));
check('fmt half', '½', format_qty(0.5));
check('fmt quarter', '¼', format_qty(0.25));
check('fmt three quarters', '¾', format_qty(0.75));
check('fmt third', '⅓', format_qty(0.33));
check('fmt one and half', '1½', format_qty(1.5));
check('fmt whole', '2', format_qty(2.0));
check('fmt big', '250', format_qty(250.0));
check('fmt 2.2 -> nearest quarter', '2¼', format_qty(2.2));

// scale_qty(): proportional, sensibly rounded
check('scale null stays null', null, scale_qty(null, 4, 8));
check('scale doubles', 2.0, scale_qty(1.0, 4, 8));
check('scale halves onion', 0.5, scale_qty(1.0, 4, 2));
check('scale grams round to 5', 375.0, scale_qty(250.0, 4, 6));
check('scale tens round to 1', 17.0, scale_qty(11.0, 4, 6));
check('scale never zero', 0.25, scale_qty(0.25, 4, 1));
check('scale bad servings', 1.0, scale_qty(1.0, 0, 4));

// slugify()
check('slug basic', 'pav-bhaji', slugify('  Pav Bhaji! '));
check('slug accents/symbols', 'dal-makhani-kali-dal', slugify('Dal Makhani (Kali Dal)'));
check('slug empty fallback', 'recipe', slugify('!!!'));

// store_links(): URL-encoded search URLs for 5 stores
$links = store_links('toor dal & ghee');
check('5 stores', 5, count($links));
check('amazon url', 'https://www.amazon.in/s?k=toor+dal+%26+ghee', $links['amazon']['url']);
check('bigbasket url', 'https://www.bigbasket.com/ps/?q=toor+dal+%26+ghee', $links['bigbasket']['url']);
check('blinkit url', 'https://blinkit.com/s/?q=toor+dal+%26+ghee', $links['blinkit']['url']);
check('zepto url', 'https://www.zepto.com/search?query=toor+dal+%26+ghee', $links['zepto']['url']);
check('jiomart url', 'https://www.jiomart.com/search/toor%20dal%20%26%20ghee', $links['jiomart']['url']);

// format_minutes()
check('mins short', '45 min', format_minutes(45));
check('mins hour', '1 hr', format_minutes(60));
check('mins hour+', '1 hr 20 min', format_minutes(80));

// CSRF token round trip (session stub)
$_SESSION = [];
$t = csrf_token();
check('csrf token length', 64, strlen($t));
check('csrf same token in session', $t, csrf_token());
check('csrf valid', true, csrf_valid($t));
check('csrf invalid', false, csrf_valid('nope'));
check('csrf missing', false, csrf_valid(null));

// valid_hex_color()
check('hex ok', '#E3A21A', valid_hex_color('#E3A21A', '#000000'));
check('hex bad -> fallback', '#000000', valid_hex_color('red;}', '#000000'));

// unit_label(): plural units
check('unit plural cups', 'cups', unit_label('cup', 2.0));
check('unit singular cup', 'cup', unit_label('cup', 1.0));
check('unit half cup', 'cup', unit_label('cup', 0.5));
check('unit g unchanged', 'g', unit_label('g', 250.0));
check('unit null qty', 'sprig', unit_label('sprig', null));

// B1/B17/B18: scaling keeps thirds, has no ¼ floor for spoons, keeps whole things whole; step text follows servings.
check('fmt zero is not a quarter', '0', format_qty(0.0));
check('scale same servings is exact', 0.33, scale_qty(0.33, 4, 4));
$cases = json_decode((string)file_get_contents(__DIR__ . '/fixtures/qty-cases.json'), true);
foreach ($cases['scale'] as [$q, $u, $name, $from, $to, $want]) {
    [$sq, $su] = scale_ingredient($q === null ? null : (float)$q, $u, $name, $from, $to);
    check("scale_ingredient $q $u $name $from->$to", $want, qty_text($sq, $su));
}
foreach ($cases['text'] as [$text, $from, $to, $want]) {
    check("scale_text $from->$to: $text", $want, scale_text($text, $from, $to));
}

echo "$pass passed, $fail failed\n";
exit($fail === 0 ? 0 : 1);
