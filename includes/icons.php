<?php
// One authored icon set: 24px grid, 1.75 stroke, round caps. Decorative by default (aria-hidden).
declare(strict_types=1);

function icon(string $name, string $class = ''): string
{
    static $paths = [
        'clock'    => '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
        'people'   => '<circle cx="9" cy="8.5" r="3"/><path d="M3.5 19c.6-3 2.8-4.8 5.5-4.8s4.9 1.8 5.5 4.8"/><path d="M15.5 5.8a3 3 0 0 1 0 5.4M17 14.4c1.9.5 3.1 2 3.5 4.6"/>',
        'search'   => '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>',
        'heart'    => '<path d="M12 19.5s-7.5-4.4-7.5-10A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 7.5 2.5c0 5.6-7.5 10-7.5 10Z"/>',
        'basket'   => '<path d="M4 10h16l-1.6 8.3a2 2 0 0 1-2 1.7H7.6a2 2 0 0 1-2-1.7Z"/><path d="m8.5 10 3-5.5M15.5 10l-3-5.5M9.5 14v2.5M14.5 14v2.5"/>',
        'play'     => '<path d="M8 5.5v13l10.5-6.5Z"/>',
        'check'    => '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
        'left'     => '<path d="m14.5 5.5-6.5 6.5 6.5 6.5"/>',
        'right'    => '<path d="m9.5 5.5 6.5 6.5-6.5 6.5"/>',
        'timer'    => '<circle cx="12" cy="13.5" r="7"/><path d="M12 10v3.5l2.2 1.3M10 3h4M12 3v3.5"/>',
        'share'    => '<path d="M5 12.5v5A1.5 1.5 0 0 0 6.5 19h11a1.5 1.5 0 0 0 1.5-1.5v-5"/><path d="M12 15V4.5M8 8.5l4-4 4 4"/>',
        'print'    => '<path d="M7 9V4h10v5"/><rect x="4" y="9" width="16" height="7.5" rx="1.5"/><path d="M7 14h10v6H7Z"/>',
        'plus'     => '<path d="M12 5v14M5 12h14"/>',
        'minus'    => '<path d="M5 12h14"/>',
        'close'    => '<path d="m6 6 12 12M18 6 6 18"/>',
        'external' => '<path d="M13.5 5H19v5.5M19 5l-8 8"/><path d="M17 13.5V18a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h4.5"/>',
        'filter'   => '<path d="M4 6h16M7 12h10M10 18h4"/>',
        'pot'      => '<path d="M4 10h16v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4Z"/><path d="M2 10h2M20 10h2M9 6.5c0-1 1-1.5 1-2.5M14 6.5c0-1 1-1.5 1-2.5"/>',
        'pan'      => '<path d="M3 11h13v1.5A4.5 4.5 0 0 1 11.5 17h-4A4.5 4.5 0 0 1 3 12.5Z"/><path d="M16 12h5"/>',
        'trash'    => '<path d="M5 7h14M10 7V5h4v2M7 7l.8 12h8.4L17 7"/>',
        'edit'     => '<path d="M5 19h4L19 9l-4-4L5 15Z"/><path d="m13 7 4 4"/>',
        'logout'   => '<path d="M14 5H6v14h8M10 12h10M17 9l3 3-3 3"/>',
        'whatsapp' => '<path d="M4.5 19.5 5.6 16A7.5 7.5 0 1 1 8.4 18.6Z"/><path d="M9.3 9.2c.2 2.3 2.7 4.7 5 5l1-1.2-1.6-1-.8.7a4.3 4.3 0 0 1-2-2l.7-.8-1-1.6Z"/>',
        'sparkle'  => '<path d="M12 4v4M12 16v4M4 12h4M16 12h4M6.5 6.5l2.3 2.3M15.2 15.2l2.3 2.3M17.5 6.5l-2.3 2.3M8.8 15.2l-2.3 2.3"/>',
    ];
    $d = $paths[$name] ?? '';
    return '<svg class="icon ' . e($class) . '" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' . $d . '</svg>';
}

/** FSSAI-style food mark: green square + dot (veg) / brown square + triangle (non-veg). */
function diet_mark(string $diet): string
{
    $label = $diet === 'veg' ? 'Vegetarian' : 'Non-vegetarian';
    $inner = $diet === 'veg'
        ? '<circle cx="8" cy="8" r="3.4" fill="currentColor"/>'
        : '<path d="M8 4.2 11.8 11H4.2Z" fill="currentColor"/>';
    return '<span class="diet diet-' . e($diet) . '"><svg viewBox="0 0 16 16" width="16" height="16" role="img" aria-label="' . $label . '"><rect x="1" y="1" width="14" height="14" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.6"/>' . $inner . '</svg></span>';
}

/** Pick an illustration shape from the dish name, falling back to its course. */
function art_shape(array $r): string
{
    $slug = (string)($r['slug'] ?? slugify((string)($r['title'] ?? '')));
    $map = [
        'chai' => 'kulhad', 'lassi' => 'glass', 'dosa' => 'dosa', 'paratha' => 'flatbread', 'poli' => 'flatbread',
        'biryani' => 'mound', 'rice' => 'mound', 'poha' => 'mound', 'upma' => 'mound', 'rasgulla' => 'balls',
        'momo' => 'momos', 'dhokla' => 'dhokla', 'pav' => 'pav', 'tikki' => 'patties', 'kheer' => 'sweetbowl', 'halwa' => 'sweetbowl',
    ];
    foreach ($map as $needle => $shape) {
        if (str_contains($slug, $needle)) {
            return $shape;
        }
    }
    return match ($r['category'] ?? '') {
        'drink' => 'glass', 'rice' => 'mound', 'sweet' => 'sweetbowl', 'street' => 'patties', 'snack' => 'dhokla', 'breakfast' => 'flatbread',
        default => 'curry',
    };
}

/**
 * Local SVG "plate" illustration, used instead of hotlinked photos.
 * A brass thali with a composition per dish type (curry katori, rice mound, folded dosa, pav, sweets, drinks).
 * Garnish and side bowls are seeded by recipe id so every dish gets a stable, slightly different plate.
 */
function dish_art(array $r, string $size = 'card'): string
{
    $accent = valid_hex_color($r['accent'] ?? '', '#B45309');
    $seed = ((int)($r['id'] ?? 1)) * 7919 + 104729;
    $rand = static function () use (&$seed): float {
        $seed = ($seed * 9301 + 49297) % 233280;
        return $seed / 233280;
    };
    $f = static fn(float $n): string => rtrim(rtrim(number_format($n, 1, '.', ''), '0'), '.');
    $shape = art_shape($r);
    $title = e($r['title'] ?? 'Dish');
    $o = '<svg class="dish-art dish-art-' . e($size) . '" viewBox="0 0 320 240" role="img" aria-label="Illustration of ' . $title . '" preserveAspectRatio="xMidYMid slice">';
    $o .= '<rect width="320" height="240" class="art-bg"/>';
    for ($x = 10; $x < 320; $x += 20) {
        $o .= '<circle cx="' . $x . '" cy="10" r="2.2" class="art-dot"/><circle cx="' . $x . '" cy="230" r="2.2" class="art-dot"/>';
    }

    if ($shape === 'glass' || $shape === 'kulhad') {
        $o .= '<ellipse cx="160" cy="208" rx="74" ry="10" class="art-shadow"/>';
        if ($shape === 'kulhad') {
            $o .= '<path d="M112 78h96l-14 122a8 8 0 0 1-8 7h-52a8 8 0 0 1-8-7Z" fill="#B5562E"/>';
            $o .= '<path d="M116 104h88" stroke="#8E3F1F" stroke-width="3"/>';
            $o .= '<ellipse cx="160" cy="80" rx="48" ry="9" fill="' . $accent . '"/><ellipse cx="160" cy="80" rx="48" ry="9" fill="none" stroke="#8E3F1F" stroke-width="3"/>';
            foreach ([[140, 60], [160, 50], [180, 60]] as [$sx, $sy]) {
                $o .= '<path d="M' . $sx . ' ' . ($sy + 12) . 'c-6-8 6-12 0-20" fill="none" class="art-steam" stroke-width="3" stroke-linecap="round"/>';
            }
            $o .= '<rect x="222" y="160" width="40" height="34" rx="4" class="art-roti"/><path d="M228 170h28M228 180h28" stroke="#B9853F" stroke-width="2"/>';
        } else {
            $o .= '<path d="M115 62h90l-12 140a8 8 0 0 1-8 7h-50a8 8 0 0 1-8-7Z" class="art-glass"/>';
            $o .= '<path d="M119 92h82l-9.6 108a6 6 0 0 1-6 5h-50.8a6 6 0 0 1-6-5Z" fill="' . $accent . '"/>';
            $o .= '<ellipse cx="160" cy="92" rx="41" ry="6" fill="#fff" opacity=".4"/>';
            $o .= '<path d="M150 92c4-8 12-8 16-2" fill="none" stroke="#3F7D32" stroke-width="3" stroke-linecap="round"/>';
            for ($i = 0; $i < 3; $i++) {
                $o .= '<circle cx="' . $f(140 + $rand() * 40) . '" cy="' . $f(120 + $rand() * 60) . '" r="' . $f(2 + $rand() * 2) . '" fill="#fff" opacity=".35"/>';
            }
            $o .= '<ellipse cx="236" cy="190" rx="26" ry="9" class="art-katori"/><path d="M216 186a20 14 0 0 1 40 0" fill="#E3A21A"/>';
        }
        return $o . '</svg>';
    }

    // the thali
    $o .= '<ellipse cx="160" cy="214" rx="128" ry="14" class="art-shadow"/>';
    $o .= '<circle cx="160" cy="124" r="96" class="art-brass"/><circle cx="160" cy="124" r="84" class="art-brass-inner"/>';
    for ($a = 0; $a < 360; $a += 15) {
        $o .= '<circle cx="' . $f(160 + cos(deg2rad($a)) * 90) . '" cy="' . $f(124 + sin(deg2rad($a)) * 90) . '" r="1.6" class="art-engrave"/>';
    }
    $katori = static function (float $cx, float $cy, float $r, string $fill) use ($f): string {
        return '<circle cx="' . $f($cx) . '" cy="' . $f($cy) . '" r="' . $f($r) . '" class="art-katori"/><circle cx="' . $f($cx) . '" cy="' . $f($cy) . '" r="' . $f($r * .74) . '" ' . (str_starts_with($fill, '.') ? 'class="' . substr($fill, 1) . '"' : 'fill="' . $fill . '"') . '/>';
    };
    $leaves = static function (int $n, float $cx, float $cy, float $spread) use ($rand, $f): string {
        $s = '';
        for ($i = 0; $i < $n; $i++) {
            $x = $cx + ($rand() - .5) * $spread;
            $y = $cy + ($rand() - .5) * $spread * .8;
            $s .= '<ellipse cx="' . $f($x) . '" cy="' . $f($y) . '" rx="4.5" ry="2.4" transform="rotate(' . (int)($rand() * 180) . ' ' . $f($x) . ' ' . $f($y) . ')" class="art-leaf"/>';
        }
        return $s;
    };
    // Two side bowls placed at seeded angles on the upper rim.
    $a1 = deg2rad(200 + $rand() * 30);
    $a2 = deg2rad(310 + $rand() * 30);
    $side1 = [160 + cos($a1) * 62, 124 + sin($a1) * 62];
    $side2 = [160 + cos($a2) * 64, 124 + sin($a2) * 64];

    switch ($shape) {
        case 'mound':
            $o .= $katori($side1[0], $side1[1], 17, '.art-raita');
            $o .= '<path d="M98 150c0-34 28-58 62-58s62 24 62 58c0 6-6 10-14 10H112c-8 0-14-4-14-10Z" class="art-rice"/>';
            for ($i = 0; $i < 16; $i++) {
                $x = 112 + $rand() * 96;
                $y = 106 + $rand() * 48;
                $o .= '<ellipse cx="' . $f($x) . '" cy="' . $f($y) . '" rx="' . $f(3 + $rand() * 6) . '" ry="' . $f(2 + $rand() * 3) . '" fill="' . $accent . '" opacity="' . $f(.55 + $rand() * .45) . '"/>';
            }
            $o .= $leaves(4, 160, 112, 60);
            break;
        case 'dosa':
            $o .= $katori(112, 176, 17, '.art-raita') . $katori(150, 186, 15, '#B3261E') . $katori(232, 160, 19, '#C2410C');
            $o .= '<path d="M66 132 252 82c8-2 13 6 10 13l-6 18c-2 6-8 9-14 9L70 142c-8 0-10-8-4-10Z" fill="' . $accent . '"/>';
            $o .= '<path d="M96 132 246 96M120 134 250 108" stroke="#fff" stroke-opacity=".22" stroke-width="4" stroke-linecap="round"/>';
            break;
        case 'flatbread':
            $o .= $katori($side2[0], $side2[1], 16, '#B3261E') . $katori(110, 176, 16, '.art-raita');
            $o .= '<circle cx="150" cy="128" r="50" fill="' . $accent . '"/><circle cx="174" cy="118" r="50" fill="' . $accent . '" stroke="#fff" stroke-opacity=".25" stroke-width="2"/>';
            for ($i = 0; $i < 12; $i++) {
                $o .= '<ellipse cx="' . $f(140 + $rand() * 70) . '" cy="' . $f(88 + $rand() * 60) . '" rx="' . $f(3 + $rand() * 4) . '" ry="' . $f(2 + $rand() * 2) . '" fill="#5B3410" opacity=".45"/>';
            }
            $o .= '<rect x="166" y="104" width="18" height="15" rx="3" fill="#FBE7A1" transform="rotate(-12 175 111)"/>';
            break;
        case 'balls':
            $o .= '<circle cx="160" cy="124" r="62" class="art-katori"/><circle cx="160" cy="124" r="52" fill="#F3E6C4"/>';
            foreach ([[140, 108], [178, 106], [132, 140], [168, 142], [196, 128]] as [$bx, $by]) {
                $o .= '<circle cx="' . $bx . '" cy="' . $by . '" r="17" fill="' . $accent . '" stroke="#C9B9A0" stroke-width="1.5"/><circle cx="' . ($bx - 6) . '" cy="' . ($by - 6) . '" r="4" fill="#fff" opacity=".7"/>';
            }
            break;
        case 'momos':
            $o .= $katori($side1[0], $side1[1], 18, '#B3261E');
            foreach ([[132, 120], [168, 108], [196, 132], [150, 152], [186, 162], [120, 156]] as [$mx, $my]) {
                $o .= '<circle cx="' . $mx . '" cy="' . $my . '" r="17" fill="#F7F1E6" stroke="#D8CDBB" stroke-width="1.5"/><path d="M' . ($mx - 8) . ' ' . ($my - 6) . 'q8 8 16 0M' . ($mx - 5) . ' ' . ($my - 11) . 'q5 6 10 0" fill="none" stroke="#CFC3AE" stroke-width="2" stroke-linecap="round"/>';
            }
            break;
        case 'dhokla':
            $o .= $katori($side2[0], $side2[1], 16, '#3F7D32');
            foreach ([[112, 104], [148, 98], [184, 102], [120, 140], [156, 136], [192, 140]] as [$dx, $dy]) {
                $o .= '<rect x="' . $dx . '" y="' . $dy . '" width="32" height="30" rx="4" fill="' . $accent . '"/><rect x="' . $dx . '" y="' . $dy . '" width="32" height="7" rx="3" fill="#fff" opacity=".25"/>';
                $o .= '<circle cx="' . ($dx + 9) . '" cy="' . ($dy + 14) . '" r="1.8" fill="#2B1A10"/><circle cx="' . ($dx + 21) . '" cy="' . ($dy + 20) . '" r="1.8" fill="#2B1A10"/>';
            }
            $o .= $leaves(5, 160, 128, 80);
            break;
        case 'pav':
            $o .= $katori(196, 132, 46, $accent);
            $o .= $leaves(4, 196, 128, 40);
            $o .= '<rect x="82" y="96" width="48" height="40" rx="18" class="art-roti"/><rect x="88" y="138" width="48" height="40" rx="18" class="art-roti"/>';
            $o .= '<path d="M90 104q16-8 32 0M96 146q16-8 32 0" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="4" stroke-linecap="round"/>';
            $o .= '<path d="M150 186a12 12 0 0 1 24 0Z" fill="#E3D23A"/><circle cx="138" cy="80" r="9" fill="#C4566B" opacity=".9"/>';
            break;
        case 'patties':
            $o .= '<circle cx="138" cy="122" r="32" fill="' . $accent . '"/><circle cx="184" cy="132" r="32" fill="' . $accent . '"/>';
            $o .= '<path d="M112 118c12-10 24 8 36-2s24 10 36 0 20 6 28 2" fill="none" class="art-drizzle" stroke-width="8" stroke-linecap="round"/>';
            $o .= '<path d="M118 138c12-8 26 8 40 0s26 6 40 0" fill="none" stroke="#7A2E12" stroke-width="5" stroke-linecap="round"/>';
            for ($i = 0; $i < 18; $i++) {
                $x = 116 + $rand() * 92;
                $y = 100 + $rand() * 56;
                $o .= '<path d="M' . $f($x) . ' ' . $f($y) . 'l' . $f(4 + $rand() * 4) . ' ' . $f(($rand() - .5) * 4) . '" stroke="#E7B53B" stroke-width="2" stroke-linecap="round"/>';
            }
            $o .= $leaves(5, 160, 126, 80);
            break;
        case 'sweetbowl':
            $o .= '<circle cx="160" cy="124" r="58" class="art-katori"/><circle cx="160" cy="124" r="48" fill="' . $accent . '"/>';
            $o .= '<path d="M128 110c10-12 34-16 52-8" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="5" stroke-linecap="round"/>';
            for ($i = 0; $i < 9; $i++) {
                $x = 136 + $rand() * 48;
                $y = 106 + $rand() * 38;
                $c = $i % 3 === 0 ? '#8DB255' : ($i % 3 === 1 ? '#F3E3C3' : '#C98A4B');
                $o .= '<rect x="' . $f($x) . '" y="' . $f($y) . '" width="8" height="3.5" rx="1.5" fill="' . $c . '" transform="rotate(' . (int)($rand() * 180) . ' ' . $f($x + 4) . ' ' . $f($y + 2) . ')"/>';
            }
            break;
        default: // curry
            $o .= $katori(160, 124, 50, $accent);
            $o .= '<path d="M130 112c10-10 30-14 46-6" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="5" stroke-linecap="round"/>';
            $o .= $leaves(5, 160, 126, 40);
            $o .= $katori($side1[0], $side1[1], 17, '.art-raita') . $katori($side2[0], $side2[1], 14, '#B3261E');
            $o .= '<path d="M92 168a34 34 0 0 1 54 8l-50 4Z" class="art-roti"/>';
            $o .= '<ellipse cx="214" cy="172" rx="24" ry="13" class="art-rice"/>';
    }
    return $o . '</svg>';
}
