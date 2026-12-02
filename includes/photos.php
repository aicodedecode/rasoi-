<?php
// Recipe photos: real photos from Wikimedia Commons (tools/photos.json, files in assets/photos/), each with its
// author, licence and source shown under the photo and on /credits. A recipe without a photo keeps its SVG plate.
declare(strict_types=1);

/** All photo metadata from tools/photos.json: ['photos' => [slug => meta], 'fallback' => [slug => reason]]. */
function photo_data(): array
{
    static $data = null;
    if ($data === null) {
        $file = APP_ROOT . '/tools/photos.json';
        $j = is_file($file) ? json_decode((string)file_get_contents($file), true) : null;
        $data = is_array($j) ? ['photos' => (array)($j['photos'] ?? []), 'fallback' => (array)($j['fallback'] ?? [])] : ['photos' => [], 'fallback' => []];
    }
    return $data;
}

/** Photo metadata for a recipe, or null when it has none (or its files are missing): then the SVG plate is used. */
function recipe_photo(string $slug): ?array
{
    static $seen = [];
    if (array_key_exists($slug, $seen)) {
        return $seen[$slug];
    }
    $p = photo_data()['photos'][$slug] ?? null;
    if (!is_array($p) || empty($p['page']) || empty($p['license'])) {
        return $seen[$slug] = null;
    }
    foreach (['800.webp', '400.webp', 'og.jpg'] as $v) {
        if (!is_file(APP_ROOT . '/assets/photos/' . $slug . '-' . $v)) {
            return $seen[$slug] = null;
        }
    }
    return $seen[$slug] = $p + ['slug' => $slug];
}

/** Versioned URL of one rendition: 800 or 400 (WebP), or 'og' (JPEG for link previews). */
function photo_url(string $slug, string $v): string
{
    return asset('photos/' . $slug . '-' . ($v === 'og' ? 'og.jpg' : $v . '.webp'));
}

/**
 * <img> for a recipe photo, sized to avoid layout shift (4:3).
 * $kind: card (lazy, small), hero (eager + fetchpriority=high: the recipe page's LCP), finish (lazy, cook mode).
 */
function photo_img(array $p, string $title, string $kind = 'card'): string
{
    $slug = $p['slug'];
    $srcset = photo_url($slug, '400') . ' 400w, ' . photo_url($slug, '800') . ' 800w';
    $sizes = [
        'card' => '(min-width: 75rem) 340px, (min-width: 48rem) 30vw, 50vw',
        'hero' => '(min-width: 75rem) 560px, (min-width: 56rem) 46vw, (min-width: 48rem) 22rem, 100vw',
        'finish' => '(min-width: 30rem) 22rem, 80vw',
    ][$kind] ?? '100vw';
    $alt = $kind === 'card' ? '' : (string)($p['alt'] ?? ('Photo of ' . $title));
    $load = $kind === 'hero' ? 'fetchpriority="high" decoding="async"' : 'loading="lazy" decoding="async"';
    return '<img class="dish-photo" src="' . e(photo_url($slug, $kind === 'card' ? '400' : '800')) . '" srcset="' . e($srcset) . '" sizes="' . e($sizes)
        . '" width="' . ($kind === 'card' ? 400 : 800) . '" height="' . ($kind === 'card' ? 300 : 600) . '" alt="' . e($alt) . '" ' . $load . '>';
}

/** Licence name as a link when the licence has a URL (CC), plain text otherwise (public domain). */
function photo_license_html(array $p): string
{
    $name = e((string)$p['license']);
    $u = (string)($p['license_url'] ?? '');
    if ($u !== '' && preg_match('#^https?://#', $u)) {
        return '<a href="' . e(preg_replace('#^http://#', 'https://', $u)) . '" rel="license noopener" target="_blank">' . $name . '</a>';
    }
    return $name;
}

function photo_author_html(array $p): string
{
    $a = e((string)($p['author'] ?? 'Unknown author'));
    $u = (string)($p['author_url'] ?? '');
    return ($u !== '' && preg_match('#^https://#', $u)) ? '<a href="' . e($u) . '" rel="noopener" target="_blank">' . $a . '</a>' : $a;
}

/** Credit line shown under a photo: "Photo: author · CC BY-SA 4.0 · Wikimedia Commons". */
function photo_credit(array $p): string
{
    return '<span class="pc-label">' . bi('Photo', 'फ़ोटो') . ':</span> <span class="pc-author" lang="und">' . photo_author_html($p) . '</span>'
        . ' <span aria-hidden="true">·</span> ' . photo_license_html($p)
        . ' <span aria-hidden="true">·</span> <a href="' . e((string)$p['page']) . '" rel="noopener" target="_blank">' . bi('Wikimedia Commons', 'विकिमीडिया कॉमन्स') . '</a>';
}

/** Absolute photo URLs for OpenGraph and JSON-LD (JPEG first: every link preview reads it). */
function photo_absolute_urls(string $slug): array
{
    return [absolute_url(photo_url($slug, 'og')), absolute_url(photo_url($slug, '800'))];
}
