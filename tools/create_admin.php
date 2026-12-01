<?php
// CLI only: create an admin or reset an existing admin's password.
//   php tools/create_admin.php <username>
// The password is read from the terminal (hidden) or from STDIN when piped.
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
require __DIR__ . '/../includes/bootstrap.php';

$username = $argv[1] ?? '';
if (!preg_match('/^[A-Za-z0-9_.-]{3,60}$/', $username)) {
    fwrite(STDERR, "Usage: php tools/create_admin.php <username>\n");
    exit(2);
}

$tty = function_exists('posix_isatty') ? posix_isatty(STDIN) : stream_isatty(STDIN);
if ($tty) {
    fwrite(STDOUT, 'New password (min 10 chars): ');
    shell_exec('stty -echo');
}
$pw = rtrim((string)fgets(STDIN), "\r\n");
if ($tty) {
    shell_exec('stty echo');
    fwrite(STDOUT, "\n");
}
if (strlen($pw) < 10) {
    fwrite(STDERR, "Password must be at least 10 characters.\n");
    exit(1);
}

$pdo = db();
$pdo->exec("CREATE TABLE IF NOT EXISTS admins (id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY, username VARCHAR(60) NOT NULL UNIQUE, password_hash VARCHAR(255) NOT NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
$st = $pdo->prepare('INSERT INTO admins (username, password_hash) VALUES (?, ?) ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash)');
$st->execute([$username, password_hash($pw, password_algo())]);
fwrite(STDOUT, "Admin '$username' saved.\n");
