<?php
declare(strict_types=1);
require_once __DIR__ . '/icons.php';
require_once __DIR__ . '/i18n.php';


function app_name(): string
{
    return (string)cfg('app_name', 'Rasoi');
}

/**
 * @param array $o  active: nav key; body: extra body class; description: meta; admin: bool; scripts: list of js files;
 *                  canonical: path for <link rel=canonical> + og:url; og_type; jsonld: JSON string; i18n: dictionary prefixes for JS
 */
function render_header(string $title, array $o = []): void
{
    $active = $o['active'] ?? '';
    $bodyClass = trim('app ' . ($o['body'] ?? ''));
    $desc = $o['description'] ?? 'Real Indian recipes from every region, with a servings scaler, one-tap grocery links, a pantry matcher, a weekly planner and a step-by-step cook mode.';
    $GLOBALS['__page_scripts'] = $o['scripts'] ?? [];
    $GLOBALS['__page_admin'] = !empty($o['admin']);
    $GLOBALS['__page_bare'] = !empty($o['bare']);
    $GLOBALS['__page_i18n'] = $o['i18n'] ?? [];
    $fullTitle = $title . ' · ' . app_name();
    $canonical = isset($o['canonical']) ? absolute_url($o['canonical']) : null;
    if (cfg('preview', false)) {
        $o['noindex'] = true;   // v3.8 preview build (tools/build_static.php --preview): never indexed
    }
    $isPublic = empty($o['admin']) && empty($o['noindex']);
    ?>
<!doctype html>
<html lang="en-IN" data-lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<?php if (is_static_site()): ?><meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https://huggingface.co https://*.hf.co; worker-src 'self'; media-src 'self' blob:; frame-src https://www.youtube-nocookie.com; manifest-src 'self'; base-uri 'self'; form-action 'self'; object-src 'none'">
<meta name="referrer" content="strict-origin-when-cross-origin">
<?php endif; ?>
<title><?= e($fullTitle) ?></title>
<meta name="description" content="<?= e($desc) ?>">
<meta name="theme-color" content="#FBF5E9" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#1C130D" media="(prefers-color-scheme: dark)">
<?php if (!empty($o['noindex'])): ?><meta name="robots" content="noindex, nofollow"><?php endif; ?>
<?php if ($canonical): ?><link rel="canonical" href="<?= e($canonical) ?>"><?php endif; ?>
<?php if ($isPublic): ?>
<meta property="og:site_name" content="<?= e(app_name()) ?>">
<meta property="og:title" content="<?= e($title) ?>">
<meta property="og:description" content="<?= e($desc) ?>">
<meta property="og:type" content="<?= e($o['og_type'] ?? 'website') ?>">
<meta property="og:locale" content="en_IN">
<?php if (!empty($o['og_image'])): ?>
<meta property="og:image" content="<?= e($o['og_image']) ?>">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="800">
<meta property="og:image:height" content="600">
<?php if (!empty($o['og_image_alt'])): ?><meta property="og:image:alt" content="<?= e($o['og_image_alt']) ?>"><?php endif; ?>
<?php else: ?>
<meta property="og:image" content="<?= e(absolute_url(url('assets/img/og-card.png'))) ?>">
<?php endif; ?>
<?php if ($canonical): ?><meta property="og:url" content="<?= e($canonical) ?>"><?php endif; ?>
<meta name="twitter:card" content="summary_large_image">
<?php endif; ?>
<link rel="icon" href="<?= e(asset('img/favicon.svg')) ?>" type="image/svg+xml">
<link rel="apple-touch-icon" href="<?= e(url('assets/img/icon-192.png')) ?>">
<link rel="manifest" href="<?= e(url('manifest.webmanifest')) ?>">
<link rel="preload" href="<?= e(url('assets/fonts/eczar-latin.woff2')) ?>" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="<?= e(url('assets/fonts/hind-400.woff2')) ?>" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="<?= e(url('assets/fonts/hind-500.woff2')) ?>" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="<?= e(url('assets/fonts/hind-600.woff2')) ?>" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="<?= e(asset('css/app.css')) ?>">
<script src="<?= e(asset('js/lang.js')) ?>"></script>
<?php if (!empty($o['jsonld'])): ?><script type="application/ld+json"><?= $o['jsonld'] ?></script><?php endif; ?>
</head>
<body class="<?= e($bodyClass) ?>" data-base="<?= e(base_path()) ?>" data-sw="<?= e(url('sw.js')) ?>" data-produce="<?= e(asset('data/produce.json')) ?>">
<a class="skip-link" href="#main"><?= t('a11y.skip') ?></a>
<?php if (empty($o['bare'])): ?>
<header class="site-header">
  <div class="wrap header-inner">
    <a class="brand" href="<?= e(url($GLOBALS['__page_admin'] ? 'admin/index.php' : '')) ?>" aria-label="<?= e(app_name()) ?> home">
      <svg class="brand-mark" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18" class="bm-rim"/><circle cx="20" cy="20" r="7" class="bm-c"/><circle cx="20" cy="8.5" r="4" class="bm-1"/><circle cx="31.5" cy="20" r="4" class="bm-2"/><circle cx="20" cy="31.5" r="4" class="bm-3"/><circle cx="8.5" cy="20" r="4" class="bm-4"/></svg>
      <span class="brand-word"><?= e(app_name()) ?></span>
      <?php if ($GLOBALS['__page_admin']): ?><span class="brand-tag">Kitchen office</span><?php elseif (cfg('preview', false)): ?><span class="brand-tag" data-preview-tag><?= bi('Preview', 'प्रीव्यू') ?></span><?php endif; ?>
    </a>
    <?php if ($GLOBALS['__page_admin']): ?>
    <nav class="admin-nav" aria-label="Kitchen office">
      <a href="<?= e(url('admin/dashboard.php')) ?>" <?= $active === 'dashboard' ? 'aria-current="page"' : '' ?>>Dashboard</a>
      <a href="<?= e(url('admin/index.php')) ?>" <?= $active === 'recipes' ? 'aria-current="page"' : '' ?>>Recipes</a>
      <a href="<?= e(url('admin/reviews.php')) ?>" <?= $active === 'reviews' ? 'aria-current="page"' : '' ?>>Reviews</a>
      <a href="<?= e(url('admin/csv.php')) ?>" <?= $active === 'csv' ? 'aria-current="page"' : '' ?>>CSV</a>
      <a href="<?= e(url('admin/password.php')) ?>" <?= $active === 'password' ? 'aria-current="page"' : '' ?>>Password</a>
      <a href="<?= e(url('')) ?>">Site</a>
    </nav>
    <?php else: ?>
    <nav class="main-nav" aria-label="Main">
      <a href="<?= e(url('')) ?>" <?= $active === 'recipes' ? 'aria-current="page"' : '' ?>><?= icon('pot') ?><span><?= t('nav.recipes') ?></span></a>
      <a href="<?= e(url('inventory.php')) ?>" <?= in_array($active, ['kitchen', 'pantry'], true) ? 'aria-current="page"' : '' ?>><?= icon('jar') ?><span><?= t('nav.kitchen') ?></span></a>
      <a href="<?= e(url('planner.php')) ?>" <?= $active === 'planner' ? 'aria-current="page"' : '' ?>><?= icon('calendar') ?><span><?= t('nav.planner') ?></span></a>
      <a href="<?= e(url('index.php', ['saved' => '1'])) ?>" <?= $active === 'saved' ? 'aria-current="page"' : '' ?>><?= icon('heart') ?><span><?= t('nav.saved') ?></span></a>
      <a href="<?= e(url('list.php')) ?>" <?= $active === 'list' ? 'aria-current="page"' : '' ?>><?= icon('basket') ?><span><?= t('nav.list') ?></span><span class="nav-count" data-list-count hidden></span></a>
    </nav>
    <?php // The visible word is the button's name (WCAG 2.5.3); the tooltip explains it in the current language. ?>
    <a class="avatar-btn" href="<?= e(url('profile.php')) ?>" data-profile-link <?= $active === 'profile' ? 'aria-current="page"' : '' ?> <?= t_attr('aria-label', 'pr.title') ?> <?= t_attr('title', 'pr.title') ?>><?= icon('user') ?><span class="avatar-initial" data-profile-initial hidden></span></a>
    <button type="button" class="lang-btn" data-lang-toggle <?= t_attr('title', 'lang.switch.label') ?>><?= icon('language') ?><span><span data-l="en" lang="hi">हिंदी</span><span data-l="hi" lang="en">English</span></span></button>
    <?php endif; ?>
  </div>
</header>
<?php endif; ?>
<?php
}

function render_footer(): void
{
    ?>
<?php if (empty($GLOBALS['__page_admin']) && empty($GLOBALS['__page_bare'])): ?>
<footer class="site-footer">
  <div class="wrap footer-inner">
    <?= is_static_site() ? trust_line() : '' ?>
    <p class="footer-about"><?= e(app_name()) ?> — <?= t('footer.about') ?></p>
    <p class="footer-links"><a href="<?= e(url('health.php')) ?>" data-health-link><?= t('footer.health') ?></a> <span aria-hidden="true">·</span> <a href="<?= e(url('credits.php')) ?>"><?= t('footer.credits') ?></a> <span aria-hidden="true">·</span> <a href="<?= e(url('ai.php')) ?>"><?= t('footer.ai') ?></a> <span aria-hidden="true">·</span> <a href="<?= e(url('licenses.php')) ?>"><?= t('footer.licenses') ?></a></p>
    <?php if (is_static_site()): ?>
    <p class="static-note"><?= t('footer.static') ?></p>
    <?php else: ?>
    <p><a href="<?= e(url('admin/login.php')) ?>"><?= t('footer.admin') ?></a></p>
    <?php endif; ?>
  </div>
</footer>
<?php endif; ?>
<?= !empty($GLOBALS['__art_used']) ? art_sprite() : '' ?><?= icon_sprite() ?>
<div class="toast-zone" aria-live="polite" aria-atomic="true" data-toast></div>
<?php if (empty($GLOBALS['__page_admin'])): // strings page scripts show (toasts, Save/Saved, …) in both languages ?><script type="application/json" id="i18n-data"><?= i18n_json(array_merge(['save.', 'toast.'], $GLOBALS['__page_i18n'] ?? [])) ?></script><?php endif; ?>
<script src="<?= e(asset('js/core.js')) ?>" defer></script>
<script src="<?= e(asset('js/app.js')) ?>" defer></script>
<?php if (is_static_site()): ?><script src="<?= e(asset('js/static.js')) ?>" defer></script><?php endif; ?>
<?php foreach ($GLOBALS['__page_scripts'] ?? [] as $s): ?>
<script src="<?= e(asset('js/' . $s)) ?>" defer></script>
<?php endforeach; ?>
</body>
</html>
<?php
}

/**
 * Attributes of an on-device AI panel (hidden until assets/js/ai.js finds the browser can run it).
 * The worker, the shared logic and the pinned Cactus runtime get versioned URLs like every other asset.
 */
function ai_attrs(string $kind): string
{
    return 'data-ai="' . e($kind) . '" data-ai-worker="' . e(asset('js/ai-worker.js')) . '" data-ai-core="' . e(asset('js/ai-core.js'))
        . '" data-ai-js="' . e(asset('vendor/cactus/4.0.0/cactus.js')) . '" data-ai-wasm="' . e(asset('vendor/cactus/4.0.0/cactus.wasm'))
        // Smart Scan (v3.5): its own worker on the vendored image runtime, plus the kitchen vocabulary vectors.
        . '" data-ai-scan-worker="' . e(asset('js/scan-worker.js')) . '" data-ai-scan-js="' . e(asset('vendor/ort/1.22.0/ort.webgpu.min.js'))
        . '" data-ai-scan-dir="' . e(url('assets/vendor/ort/1.22.0/')) . '" data-ai-scan-wasm="' . e(url('assets/vendor/ort/1.22.0/ort-wasm-simd-threaded.jsep.wasm'))
        . '" data-ai-scan-labels="' . e(asset('data/scan-labels.json')) . '" hidden';
}

/** Where assets/js/cooked.js finds the kitchen logic and data (loaded on demand, only when the kitchen has items). */
function kitchen_boot(): string
{
    return '<span hidden data-kitchen-boot data-js="' . e(asset('js/kitchen.js')) . '" data-api="' . e(url('api.php', ['v' => 'recipes']))
        . '" data-kitchen-url="' . e(url('inventory.php')) . '"></span>';
}

/** Chilli marks for the spice level (0–3), with a text label for screen readers. */
function spice_mark(int $level): string
{
    $level = max(0, min(3, $level));
    $GLOBALS['__spice_used'] = true;
    $o = '<span class="spice spice-' . $level . '" title="' . e(SPICE_LEVELS[$level]) . '">';
    for ($i = 1; $i <= 3; $i++) {
        $o .= '<svg class="chilli' . ($i <= $level ? ' on' : '') . '" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><use href="#i-spice"/></svg>';
    }
    return $o . '<span class="visually-hidden">' . e(SPICE_LEVELS[$level]) . '</span></span>';
}

/** Small star rating, e.g. ★ 4.5 (12). */
function rating_mark(?float $avg, int $count): string
{
    if (!$count || $avg === null) {
        return '';
    }
    return '<span class="rating" aria-label="Rated ' . e(number_format($avg, 1)) . ' out of 5 from ' . $count . ' reviews">'
        . icon('star', 'star-on') . '<span>' . e(number_format($avg, 1)) . '</span><span class="rating-n">(' . $count . ')</span></span>';
}

/** Diet tag chips (vegan, Jain, gluten-free…) for a recipe. */
function tag_chips(array $tags, bool $dietOnly = false, int $max = 99): string
{
    $o = '';
    $n = 0;
    foreach ($tags as $t) {
        if (($dietOnly && !in_array($t, DIET_TAGS, true)) || ($t === 'no-onion-garlic' && in_array('jain', $tags, true) && $dietOnly)) {
            continue;
        }
        if ($n++ >= $max) {
            break;
        }
        $o .= '<span class="tag tag-' . e($t) . '">' . t('tag.' . $t) . '</span>';
    }
    return $o;
}

/** v3.8: a "⋯" menu (<details class="menu">): one tap opens it, a tap elsewhere, Esc or Android back closes it (assets/js/app.js). */
function menu_open(string $labelKey, string $class = '', string $summaryAttrs = ''): string
{
    return '<details class="menu' . ($class !== '' ? ' ' . e($class) : '') . '"><summary class="menu-btn" ' . t_attr('aria-label', $labelKey) . ' ' . t_attr('title', $labelKey) . ($summaryAttrs !== '' ? ' ' . $summaryAttrs : '') . '>'
        . icon('more') . '</summary><div class="menu-list">';
}
function menu_close(): string
{
    return '</div></details>';
}
/** v3.8: a collapsible section (<details class="fold">) with a plain title; closed by default. */
function fold_open(string $titleHtml, string $attrs = '', bool $open = false): string
{
    return '<details class="fold"' . ($attrs !== '' ? ' ' . $attrs : '') . ($open ? ' open' : '') . '><summary class="fold-head"><span class="fold-title">' . $titleHtml . '</span>' . icon('down', 'fold-chev') . '</summary><div class="fold-body">';
}
function fold_close(): string
{
    return '</div></details>';
}
/** v3.8: the trust line (true for the static edition: no sign-in, no ads, no analytics, works offline). */
function trust_line(string $class = ''): string
{
    return '<p class="trust' . ($class !== '' ? ' ' . e($class) : '') . '" data-trust>' . t('trust') . '</p>';
}

/** Recipe card used on the catalogue and in "similar recipes". */
function recipe_card(array $r, string $tag = 'li'): string
{
    $total = recipe_total_minutes($r);
    $href = recipe_url($r['slug']);
    $tags = parse_tags($r['tags'] ?? '');
    $hi = $r['title_hi'] ?? null;
    ob_start(); ?>
<<?= $tag ?> class="rcard" data-recipe-id="<?= (int)$r['id'] ?>">
  <a class="rcard-link" href="<?= e($href) ?>">
    <div class="rcard-art"><?= card_art($r) ?></div>
    <div class="rcard-body">
      <h2 class="rcard-title"><?= bi($r['title'], $hi) ?></h2>
      <?php // v3.8: one quiet line (veg dot + time); region, category, spice, serves and diet tags live on the recipe page ?>
      <p class="rcard-time"><?= diet_mark($r['diet']) ?><span><?= bi(format_minutes_compact($total), format_minutes_compact_hi($total)) ?></span><?= rating_mark(isset($r['avg_rating']) ? (float)$r['avg_rating'] : null, (int)($r['review_count'] ?? 0)) ?></p>
    </div>
  </a>
  <button type="button" class="save-btn" data-save="<?= (int)$r['id'] ?>" data-warm="<?= e($href . ' ' . cook_url($r['slug'], ['servings' => (int)$r['servings']])) ?>" aria-pressed="false" aria-label="Save <?= e($r['title']) ?>" data-aria-label-en="Save <?= e($r['title']) ?>" data-aria-label-hi="<?= e(($hi ?: $r['title']) . ' सहेजें') ?>"><?= icon('heart') ?></button>
</<?= $tag ?>>
<?php
    return (string)ob_get_clean();
}

/** Hindi label for a pantry key (falls back to the key) without loading the catalogue on every page. */
function ingredient_hi_safe(string $key): ?string
{
    require_once __DIR__ . '/ingredients.php';
    return ingredient_hi($key);
}
