<?php
// Admin session, auth guard, login throttling and CSRF enforcement.
declare(strict_types=1);
require_once __DIR__ . '/bootstrap.php';
require_once __DIR__ . '/layout.php';

const LOGIN_MAX_FAILS = 5;          // per IP
const LOGIN_MAX_FAILS_USER = 20;    // per username, across all IPs (slows distributed guessing)
const LOGIN_WINDOW_MIN = 15;
const ADMIN_IDLE_SECONDS = 7200;

start_session();

function current_admin(): ?array
{
    if (empty($_SESSION['admin_id']) || empty($_SESSION['admin_seen'])) {
        return null;
    }
    if (time() - (int)$_SESSION['admin_seen'] > ADMIN_IDLE_SECONDS) {
        logout_admin();
        return null;
    }
    $st = db_or_fail()->prepare('SELECT id, username FROM admins WHERE id = ?');
    $st->execute([(int)$_SESSION['admin_id']]);
    $a = $st->fetch();
    if (!$a) {
        logout_admin();
        return null;
    }
    $_SESSION['admin_seen'] = time();
    return $a;
}

function require_admin(): array
{
    $a = current_admin();
    if (!$a) {
        header('Location: ' . url('admin/login.php'));
        exit;
    }
    return $a;
}

function login_admin(int $id): void
{
    session_regenerate_id(true);           // prevent session fixation
    $_SESSION['admin_id'] = $id;
    $_SESSION['admin_seen'] = time();
    unset($_SESSION['csrf']);              // fresh CSRF token for the new privilege level
}

function logout_admin(): void
{
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $p = session_get_cookie_params();
        setcookie(session_name(), '', ['expires' => time() - 42000, 'path' => $p['path'], 'secure' => $p['secure'], 'httponly' => true, 'samesite' => 'Strict']);
    }
    session_destroy();
}

function client_ip(): string
{
    return substr((string)($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0'), 0, 45);
}

function too_many_attempts(PDO $pdo, string $username): bool
{
    $pdo->prepare('DELETE FROM login_attempts WHERE attempted_at < (NOW() - INTERVAL 1 DAY)')->execute();
    $window = '(NOW() - INTERVAL ' . (int)LOGIN_WINDOW_MIN . ' MINUTE)';
    $st = $pdo->prepare('SELECT COUNT(*) FROM login_attempts WHERE ip = ? AND attempted_at > ' . $window);
    $st->execute([client_ip()]);
    if ((int)$st->fetchColumn() >= LOGIN_MAX_FAILS) {
        return true;
    }
    $st = $pdo->prepare('SELECT COUNT(*) FROM login_attempts WHERE username = ? AND attempted_at > ' . $window);
    $st->execute([mb_substr($username, 0, 60)]);
    return (int)$st->fetchColumn() >= LOGIN_MAX_FAILS_USER;
}

function record_failed_attempt(PDO $pdo, string $username): void
{
    $pdo->prepare('INSERT INTO login_attempts (ip, username) VALUES (?, ?)')->execute([client_ip(), mb_substr($username, 0, 60)]);
}

function clear_attempts(PDO $pdo, string $username): void
{
    $pdo->prepare('DELETE FROM login_attempts WHERE ip = ? OR username = ?')->execute([client_ip(), $username]);
}

/** Reject state-changing requests that are not POST with a valid CSRF token. */
function require_post_csrf(): void
{
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
        http_response_code(405);
        header('Allow: POST');
        exit('Method not allowed');
    }
    if (!csrf_valid($_POST['csrf'] ?? null)) {
        fail_page(400, 'Form expired', 'This form was open too long or came from another site. Go back, reload the page and try again.');
    }
}

function csrf_field(): string
{
    return '<input type="hidden" name="csrf" value="' . e(csrf_token()) . '">';
}

function flash(?string $msg = null): ?string
{
    if ($msg !== null) {
        $_SESSION['flash'] = $msg;
        return null;
    }
    $m = $_SESSION['flash'] ?? null;
    unset($_SESSION['flash']);
    return is_string($m) ? $m : null;
}

function password_problem(string $pw, string $confirm): ?string
{
    if (strlen($pw) < 10) {
        return 'Use at least 10 characters for the password.';
    }
    if (strlen($pw) > 200) {
        return 'That password is too long (200 characters max).';
    }
    if (strlen($pw) > 72 && !defined('PASSWORD_ARGON2ID')) {
        return 'On this server passwords are limited to 72 characters.';
    }
    if ($pw !== $confirm) {
        return 'The two passwords do not match.';
    }
    return null;
}
