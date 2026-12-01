<?php
// Router for local development only:  php -S localhost:8000 tools/dev-router.php
// Mirrors the .htaccess rules (the PHP built-in server ignores .htaccess).
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?: '/';
$blocked = '#^/(includes|tools|tests|docs/private|\.git)(/|$)|^/(config\.php|config\.sample\.php|database\.sql|composer\.json)$|\.(py|md|sql|sh|log)$#i';
if (preg_match($blocked, $path) && $path !== '/README.md') {
    http_response_code(403);
    echo 'Forbidden';
    return true;
}
return false; // let the built-in server handle the file
