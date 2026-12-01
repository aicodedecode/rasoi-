<?php
declare(strict_types=1);
require __DIR__ . '/../includes/admin.php';

$admin = require_admin();
$pdo = db_or_fail();
$error = null;
$done = false;
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
    require_post_csrf();
    $st = $pdo->prepare('SELECT password_hash FROM admins WHERE id = ?');
    $st->execute([$admin['id']]);
    $hash = (string)$st->fetchColumn();
    $new = (string)($_POST['new'] ?? '');
    if (!password_verify((string)($_POST['current'] ?? ''), $hash)) {
        $error = 'Your current password is not right.';
    } elseif ($p = password_problem($new, (string)($_POST['confirm'] ?? ''))) {
        $error = $p;
    } else {
        $pdo->prepare('UPDATE admins SET password_hash = ? WHERE id = ?')->execute([password_hash($new, password_algo()), $admin['id']]);
        login_admin((int)$admin['id']); // rotate the session id after a credential change
        $done = true;
    }
}

render_header('Change password', ['admin' => true, 'active' => 'password', 'noindex' => true, 'body' => 'admin-body']);
?>
<main id="main" class="page-narrow">
  <h1>Change password</h1>
  <?php if ($done): ?><p class="ok-line" role="status">Password updated.</p><?php endif; ?>
  <?php if ($error): ?><p class="alert-line" role="alert"><?= e($error) ?></p><?php endif; ?>
  <form method="post" class="stack">
    <?= csrf_field() ?>
    <div class="field"><label for="current">Current password</label><input class="form-control" type="password" id="current" name="current" autocomplete="current-password" required></div>
    <div class="field"><label for="new">New password</label><input class="form-control" type="password" id="new" name="new" autocomplete="new-password" minlength="10" maxlength="200" required aria-describedby="new-hint"><p class="hint" id="new-hint">At least 10 characters.</p></div>
    <div class="field"><label for="confirm">Repeat new password</label><input class="form-control" type="password" id="confirm" name="confirm" autocomplete="new-password" required></div>
    <button class="btn btn-chilli" type="submit">Update password</button>
  </form>
</main>
<?php render_footer();
