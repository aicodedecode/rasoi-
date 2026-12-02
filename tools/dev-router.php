<?php
// Router for local development only:  php -S localhost:8000 tools/dev-router.php
// Mirrors the .htaccess rules (the PHP built-in server ignores .htaccess): deny rules + clean URLs.
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?: '/';
$blocked = '#^/(includes|tools|tests|docs/private|\.git)(/|$)|^/(config\.php|config\.sample\.php|database\.sql|composer\.json)$|\.(py|md|sql|sh|log|csv)$|/\.#i';
if (preg_match($blocked, $path) && $path !== '/README.md') {
    http_response_code(403);
    echo 'Forbidden';
    return true;
}
$root = dirname(__DIR__);
$rewrite = [
    '#^/recipe/([a-z0-9-]{1,120})/?$#' => 'recipe.php',
    '#^/cook/([a-z0-9-]{1,120})/?$#' => 'cook.php',
    '#^/sitemap\.xml$#' => 'sitemap.php',
    '#^/robots\.txt$#' => 'robots.php',
];
foreach ($rewrite as $re => $script) {
    if (preg_match($re, $path, $m)) {
        if (isset($m[1])) {
            $_GET['r'] = $m[1];
        }
        $_SERVER['SCRIPT_NAME'] = '/' . $script;
        chdir($root);
        require $root . '/' . $script;
        return true;
    }
}
if ($path === '/manifest.webmanifest') {
    header('Content-Type: application/manifest+json');
    readfile($root . '/manifest.webmanifest');
    return true;
}
if ($path === '/sw.js') {
    header('Content-Type: text/javascript; charset=utf-8');
    header('Cache-Control: no-cache');
    readfile($root . '/sw.js');
    return true;
}
return false; // let the built-in server handle the file
