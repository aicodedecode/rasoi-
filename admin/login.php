<?php
declare(strict_types=1);
require __DIR__ . '/../includes/admin.php';

$pdo = db_or_fail();
if (current_admin()) {
    header('Location: ' . url('admin/dashboard.php'));
    exit;
}

$error = null;
$username = '';
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
    $username = trim((string)($_POST['username'] ?? ''));
    $password = (string)($_POST['password'] ?? '');
    if (!csrf_valid($_POST['csrf'] ?? null)) {
        $error = 'The form expired. Please try again.';
    } elseif (too_many_attempts($pdo, $username)) {
        http_response_code(429);
        $error = 'Too many failed attempts. Wait ' . LOGIN_WINDOW_MIN . ' minutes and try again.';
    } else {
        $st = $pdo->prepare('SELECT id, password_hash FROM admins WHERE username = ?');
        $st->execute([$username]);
        $row = $st->fetch();
        // Unknown user: still run a hash verification of the same algorithm/cost so response
        // time does not reveal which usernames exist.
        $hash = $row['password_hash'] ?? password_hash(bin2hex(random_bytes(16)), password_algo());
        if (password_verify($password, $hash) && $row) {
            clear_attempts($pdo, $username);
            if (password_needs_rehash($row['password_hash'], password_algo())) {
                $pdo->prepare('UPDATE admins SET password_hash = ? WHERE id = ?')->execute([password_hash($password, password_algo()), $row['id']]);
            }
            login_admin((int)$row['id']);
            header('Location: ' . url('admin/dashboard.php'));
            exit;
        }
        record_failed_attempt($pdo, $username);
        $error = 'That username and password do not match.';
    }
}

render_header('Sign in', ['admin' => true, 'noindex' => true, 'body' => 'admin-body']);
?>
<main id="main" class="page-narrow auth">
  <h1>Kitchen office</h1>
  <p class="lede">Sign in to add and edit recipes.</p>
  <?php if ($error): ?><p class="alert-line" role="alert"><?= e($error) ?></p><?php endif; ?>
  <form method="post" action="<?= e(url('admin/login.php')) ?>" class="stack">
    <?= csrf_field() ?>
    <div class="field">
      <label for="username">Username</label>
      <input class="form-control" id="username" name="username" value="<?= e($username) ?>" autocomplete="username" required maxlength="60" autofocus>
    </div>
    <div class="field">
      <label for="password">Password</label>
      <input class="form-control" id="password" name="password" type="password" autocomplete="current-password" required maxlength="200">
    </div>
    <button class="btn btn-chilli btn-lg" type="submit">Sign in</button>
  </form>
  <p class="hint">Forgot it? Reset from the server with <code>php tools/create_admin.php</code> (see README).</p>
</main>
<?php render_footer();
