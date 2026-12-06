<?php
// Loaded by every page. Sets up config, error handling, headers, DB and (on demand) sessions.
declare(strict_types=1);

define('APP_ROOT', dirname(__DIR__));
require_once __DIR__ . '/helpers.php';

/** Load config.php; returns null when the app is not configured yet. */
function app_config(): ?array
{
    static $cfg = false;
    if ($cfg === false) {
        $file = APP_ROOT . '/config.php';
        $cfg = is_file($file) ? require $file : null;
        if (!is_array($cfg)) {
            $cfg = null;
        }
        // tools/build_static.php renders the pages for the static (GitHub Pages) edition with its own
        // base path, host and URL layout on top of the normal config.
        if (defined('RASOI_CONFIG_OVERRIDE') && is_array(RASOI_CONFIG_OVERRIDE)) {
            $cfg = array_replace($cfg ?? [], RASOI_CONFIG_OVERRIDE);
        }
    }
    return $cfg;
}

function cfg(string $key, $default = null)
{
    $c = app_config();
    return $c[$key] ?? $default;
}

// Errors: never leak details to visitors unless debug is explicitly on.
ini_set('display_errors', cfg('debug', false) ? '1' : '0');
ini_set('log_errors', '1');
error_reporting(E_ALL);

/** Path prefix when the app lives in a sub-folder (e.g. /recipes). */
function base_path(): string
{
    static $base = null;
    if ($base !== null) {
        return $base;
    }
    $configured = cfg('base_path');
    if (is_string($configured)) {
        return $base = rtrim($configured, '/');
    }
    $docRoot = isset($_SERVER['DOCUMENT_ROOT']) ? realpath((string)$_SERVER['DOCUMENT_ROOT']) : false;
    $appRoot = realpath(APP_ROOT);
    if ($docRoot && $appRoot && str_starts_with($appRoot, $docRoot)) {
        return $base = rtrim(str_replace('\\', '/', substr($appRoot, strlen($docRoot))), '/');
    }
    return $base = '';
}

/** True while tools/build_static.php renders the static edition (no PHP, no database at runtime). */
function is_static_site(): bool
{
    return (bool)cfg('static_site', false);
}

/** Static edition: the PHP entry points become folders / files of the generated site. */
const STATIC_PAGES = ['index.php' => '', 'pantry.php' => 'pantry/', 'inventory.php' => 'inventory/', 'planner.php' => 'planner/', 'list.php' => 'list/',
                      'offline.php' => 'offline/', 'credits.php' => 'credits/', 'ai.php' => 'ai/', 'licenses.php' => 'licenses/', 'health.php' => 'health/', 'profile.php' => 'profile/', 'scan.php' => 'scan/', 'api.php' => 'api/recipes.json', 'sitemap.php' => 'sitemap.xml', 'robots.php' => 'robots.txt'];

function url(string $path = '', array $query = []): string
{
    if (is_static_site()) {
        $p = ltrim($path, '/');
        if ($p === 'index.php' && ($query['saved'] ?? '') === '1') {
            $p = 'saved/';
            unset($query['saved']);
        } elseif (array_key_exists($p, STATIC_PAGES)) {
            if ($p === 'api.php') {
                $query = [];
            }
            $p = STATIC_PAGES[$p];
        }
        $path = $p;
    }
    $u = base_path() . '/' . ltrim($path, '/');
    if ($query) {
        $u .= '?' . http_build_query($query);
    }
    return $u;
}

/** Public recipe URL: /recipe/<slug> with pretty URLs (default), recipe.php?r=<slug> otherwise. */
function recipe_url(string $slug, array $query = []): string
{
    if (is_static_site()) {
        return url('recipe/' . rawurlencode($slug) . '/', $query);
    }
    if (cfg('pretty_urls', true)) {
        return url('recipe/' . rawurlencode($slug), $query);
    }
    return url('recipe.php', ['r' => $slug] + $query);
}

function cook_url(string $slug, array $query = []): string
{
    if (is_static_site()) {
        return url('cook/' . rawurlencode($slug) . '/', $query);
    }
    if (cfg('pretty_urls', true)) {
        return url('cook/' . rawurlencode($slug), $query);
    }
    return url('cook.php', ['r' => $slug] + $query);
}

/** scheme://host for absolute links (sitemap, canonical, OpenGraph). Never trusts a malformed Host. */
function site_origin(): string
{
    $host = (string)(cfg('canonical_host') ?: ($_SERVER['HTTP_HOST'] ?? 'localhost'));
    if (!preg_match('/^[A-Za-z0-9.-]{1,253}(:\d{1,5})?$/', $host)) {
        $host = 'localhost';
    }
    return ((is_https() || cfg('force_https', false)) ? 'https' : 'http') . '://' . $host;
}

function absolute_url(string $path): string
{
    return site_origin() . $path;
}

/** Server-side secret for signing review tokens and hashing visitor IPs. */
function app_secret(): string
{
    $s = cfg('app_secret');
    if (is_string($s) && strlen($s) >= 32) {
        return $s;
    }
    // Fallback: derived from the DB credentials, which only the server knows.
    $d = (array)cfg('db', []);
    return hash('sha256', 'rasoi-v2|' . ($d['pass'] ?? '') . '|' . ($d['name'] ?? '') . '|' . ($d['user'] ?? ''));
}

function asset(string $path): string
{
    $file = APP_ROOT . '/assets/' . $path;
    // Static edition: hash the content so rebuilds from a fresh clone keep the same URLs (and caches).
    $v = is_file($file) ? substr(is_static_site() ? md5_file($file) : md5((string)filemtime($file)), 0, 8) : '1';
    return url('assets/' . $path) . '?v=' . $v;
}

function is_https(): bool
{
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https' && cfg('trust_proxy', false));
}

function send_security_headers(): void
{
    if (headers_sent()) {
        return;
    }
    header("Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https://huggingface.co https://*.hf.co; worker-src 'self'; media-src 'self' blob:; manifest-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'");
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: strict-origin-when-cross-origin');
    header('X-Frame-Options: DENY');
    header('Permissions-Policy: camera=(), microphone=(), geolocation=(), screen-wake-lock=(self)');
    if (is_https()) {
        header('Strict-Transport-Security: max-age=31536000');
    }
}
send_security_headers();

if (cfg('force_https', false) && !is_https() && PHP_SAPI !== 'cli') {
    // Only redirect to a well-formed host (prefer the configured one) so a forged Host header
    // cannot turn this into an open redirect or poison a shared cache.
    $host = (string)(cfg('canonical_host') ?: ($_SERVER['HTTP_HOST'] ?? ''));
    if (!preg_match('/^[A-Za-z0-9.-]{1,253}(:\d{1,5})?$/', $host)) {
        http_response_code(400);
        exit('Bad request');
    }
    header('Location: https://' . $host . ($_SERVER['REQUEST_URI'] ?? '/'), true, 301);
    exit;
}

/** Strongest password hash available on this PHP build. */
function password_algo(): string|int|null
{
    return defined('PASSWORD_ARGON2ID') ? PASSWORD_ARGON2ID : PASSWORD_DEFAULT;
}

/** Shared PDO connection with real prepared statements. */
function db(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }
    $c = app_config();
    if (!$c || empty($c['db'])) {
        throw new RuntimeException('App not configured: copy config.sample.php to config.php.');
    }
    $d = $c['db'];
    $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $d['host'] ?? 'localhost', (int)($d['port'] ?? 3306), $d['name'] ?? '');
    $pdo = new PDO($dsn, $d['user'] ?? '', $d['pass'] ?? '', [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
    ]);
    return $pdo;
}

/** Start a hardened session (admin + installer only; public pages set no cookies). */
function start_session(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    session_name('rasoi_admin');
    session_set_cookie_params([
        'lifetime' => 0,
        'path'     => base_path() . '/',
        'secure'   => is_https(),
        'httponly' => true,
        'samesite' => 'Strict',
    ]);
    session_start();
    header('Cache-Control: no-store');
}

/** Render a friendly error page and stop. */
function fail_page(int $code, string $title, string $message): never
{
    http_response_code($code);
    require_once __DIR__ . '/layout.php';
    render_header($title);
    // Both languages, like every other page (the 404 page stayed English in Hindi mode: v3.5.1 A6).
    $hi = [
        'Page not found' => ['पेज नहीं मिला', 'यह पेज मेन्यू में नहीं है। हो सकता है यह हट गया हो या लिंक ग़लत लिखा हो। पूरा संग्रह देखें।'],
        'Recipe not found' => ['व्यंजन नहीं मिला', 'हो सकता है इस व्यंजन का नाम बदल गया हो या यह हटा दिया गया हो। पूरा संग्रह देखें।'],
        'Form expired' => ['फ़ॉर्म की समय सीमा ख़त्म', 'यह फ़ॉर्म बहुत देर खुला रहा। वापस जाएँ, पेज रीलोड करें और फिर कोशिश करें।'],
        'Something burnt in the kitchen' => ['रसोई में कुछ जल गया', 'एक अनचाही गड़बड़ी से यह पेज रुक गया। थोड़ी देर में फिर कोशिश करें।'],
        'The kitchen is closed for a moment' => ['रसोई थोड़ी देर के लिए बंद है', 'व्यंजनों का डेटाबेस नहीं मिला। कुछ मिनट बाद फिर कोशिश करें।'],
    ][$title] ?? [null, null];
    $two = static fn(string $en, ?string $h): string => $h === null ? e($en) : '<span data-l="en">' . e($en) . '</span><span data-l="hi" lang="hi">' . e($h) . '</span>';
    echo '<main id="main" class="page-narrow"><h1>' . $two($title, $hi[0]) . '</h1><p class="lede">' . $two($message, $hi[0] === null ? null : $hi[1]) . '</p>';
    echo '<p><a class="btn btn-ink" href="' . e(url('')) . '">' . $two('Back to all recipes', 'सभी व्यंजनों पर लौटें') . '</a></p></main>';
    render_footer();
    exit;
}

/** Last-resort handler: log the detail, show the visitor a clean page. */
set_exception_handler(static function (Throwable $ex): void {
    error_log('[rasoi] ' . get_class($ex) . ': ' . $ex->getMessage() . ' @ ' . $ex->getFile() . ':' . $ex->getLine());
    if (PHP_SAPI === 'cli') {
        fwrite(STDERR, $ex->getMessage() . "\n");
        exit(1);
    }
    // Tables missing -> the app has not been installed yet.
    if ($ex instanceof PDOException && ($ex->errorInfo[0] ?? $ex->getCode()) === '42S02' && !headers_sent()) {
        header('Location: ' . url('install.php'));
        exit;
    }
    if (cfg('debug', false)) {
        echo '<pre>' . e((string)$ex) . '</pre>';
        return;
    }
    fail_page(500, 'Something burnt in the kitchen', 'An unexpected error stopped this page. Please try again in a moment.');
});

/** Use for page-level DB access: turns a missing config / DB outage into a clear page. */
function db_or_fail(): PDO|RecipeStore
{
    // Static web app build: recipes come from tools/recipes.json, no database.
    if (is_string(cfg('data_file'))) {
        require_once __DIR__ . '/store.php';
        return RecipeStore::load(cfg('data_file'));
    }
    try {
        return db();
    } catch (Throwable $ex) {
        error_log('[rasoi] DB error: ' . $ex->getMessage());
        if (!app_config()) {
            header('Location: ' . url('install.php'));
            exit;
        }
        fail_page(503, 'The kitchen is closed for a moment', 'We could not reach the recipe database. Please try again in a few minutes.');
    }
}
