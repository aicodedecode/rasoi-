<?php
declare(strict_types=1);
require_once __DIR__ . '/icons.php';

const BOOTSTRAP_CSS = 'https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css';
const BOOTSTRAP_CSS_SRI = 'sha384-QWTKZyjpPEjISv5WaRU9OFeRpok6YctnYmDr5pNlyT2bRjXh0JMhjY6hW+ALEwIH';

function app_name(): string
{
    return (string)cfg('app_name', 'Rasoi');
}

/**
 * @param array $o  active: nav key; body: extra body class; description: meta; admin: bool; scripts: list of js files
 */
function render_header(string $title, array $o = []): void
{
    $active = $o['active'] ?? '';
    $bodyClass = trim('app ' . ($o['body'] ?? ''));
    $desc = $o['description'] ?? 'Real Indian recipes from every region, with a servings scaler, one-tap grocery links and a step-by-step cook mode.';
    $GLOBALS['__page_scripts'] = $o['scripts'] ?? [];
    $GLOBALS['__page_admin'] = !empty($o['admin']);
    $GLOBALS['__page_bare'] = !empty($o['bare']);
    ?>
<!doctype html>
<html lang="en-IN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title><?= e($title) ?> · <?= e(app_name()) ?></title>
<meta name="description" content="<?= e($desc) ?>">
<meta name="theme-color" content="#FBF5E9" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#1C130D" media="(prefers-color-scheme: dark)">
<?php if (!empty($o['noindex'])): ?><meta name="robots" content="noindex, nofollow"><?php endif; ?>
<link rel="icon" href="<?= e(asset('img/favicon.svg')) ?>" type="image/svg+xml">
<link rel="preload" href="<?= e(url('assets/fonts/eczar-latin.woff2')) ?>" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="<?= BOOTSTRAP_CSS ?>" integrity="<?= BOOTSTRAP_CSS_SRI ?>" crossorigin="anonymous">
<link rel="stylesheet" href="<?= e(asset('css/app.css')) ?>">
</head>
<body class="<?= e($bodyClass) ?>">
<a class="skip-link" href="#main">Skip to content</a>
<?php if (empty($o['bare'])): ?>
<header class="site-header">
  <div class="wrap header-inner">
    <a class="brand" href="<?= e(url($GLOBALS['__page_admin'] ? 'admin/index.php' : 'index.php')) ?>" aria-label="<?= e(app_name()) ?> home">
      <svg class="brand-mark" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18" class="bm-rim"/><circle cx="20" cy="20" r="7" class="bm-c"/><circle cx="20" cy="8.5" r="4" class="bm-1"/><circle cx="31.5" cy="20" r="4" class="bm-2"/><circle cx="20" cy="31.5" r="4" class="bm-3"/><circle cx="8.5" cy="20" r="4" class="bm-4"/></svg>
      <span class="brand-word"><?= e(app_name()) ?></span>
      <?php if ($GLOBALS['__page_admin']): ?><span class="brand-tag">Kitchen office</span><?php endif; ?>
    </a>
    <nav class="main-nav" aria-label="Main">
      <?php if ($GLOBALS['__page_admin']): ?>
        <a href="<?= e(url('admin/index.php')) ?>" <?= $active === 'recipes' ? 'aria-current="page"' : '' ?>>Recipes</a>
        <a href="<?= e(url('admin/password.php')) ?>" <?= $active === 'password' ? 'aria-current="page"' : '' ?>>Password</a>
        <a href="<?= e(url('index.php')) ?>">Site</a>
      <?php else: ?>
        <a href="<?= e(url('index.php')) ?>" <?= $active === 'recipes' ? 'aria-current="page"' : '' ?>><?= icon('pot') ?><span>Recipes</span></a>
        <a href="<?= e(url('index.php', ['saved' => '1'])) ?>" <?= $active === 'saved' ? 'aria-current="page"' : '' ?>><?= icon('heart') ?><span>Saved</span></a>
        <a href="<?= e(url('list.php')) ?>" <?= $active === 'list' ? 'aria-current="page"' : '' ?>><?= icon('basket') ?><span>List</span><span class="nav-count" data-list-count hidden></span></a>
      <?php endif; ?>
    </nav>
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
    <p><?= e(app_name()) ?> — home-style recipes from across India. Grocery links open store searches; prices and stock are theirs.</p>
    <p><a href="<?= e(url('admin/login.php')) ?>">Kitchen office</a></p>
  </div>
</footer>
<?php endif; ?>
<div class="toast-zone" aria-live="polite" aria-atomic="true" data-toast></div>
<script src="<?= e(asset('js/core.js')) ?>"></script>
<script src="<?= e(asset('js/app.js')) ?>"></script>
<?php foreach ($GLOBALS['__page_scripts'] ?? [] as $s): ?>
<script src="<?= e(asset('js/' . $s)) ?>"></script>
<?php endforeach; ?>
</body>
</html>
<?php
}

/** Recipe card used on the catalogue. */
function recipe_card(array $r): string
{
    $total = (int)$r['prep_minutes'] + (int)$r['cook_minutes'];
    $href = url('recipe.php', ['r' => $r['slug']]);
    ob_start(); ?>
<li class="rcard" data-recipe-id="<?= (int)$r['id'] ?>">
  <a class="rcard-link" href="<?= e($href) ?>">
    <div class="rcard-art"><?= dish_art($r) ?></div>
    <div class="rcard-body">
      <h2 class="rcard-title"><?= e($r['title']) ?></h2>
      <p class="rcard-meta">
        <?= diet_mark($r['diet']) ?>
        <span><?= e($r['region']) ?></span>
        <span aria-hidden="true">·</span>
        <span><?= e(CATEGORIES[$r['category']] ?? $r['category']) ?></span>
      </p>
      <p class="rcard-desc"><?= e($r['description']) ?></p>
      <p class="rcard-time"><?= icon('clock') ?><span><?= e(format_minutes($total)) ?></span><?= icon('people') ?><span>Serves <?= (int)$r['servings'] ?></span></p>
    </div>
  </a>
  <button type="button" class="save-btn" data-save="<?= (int)$r['id'] ?>" aria-pressed="false" aria-label="Save <?= e($r['title']) ?>"><?= icon('heart') ?></button>
</li>
<?php
    return (string)ob_get_clean();
}
