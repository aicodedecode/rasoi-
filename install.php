<?php
// One-time installer: imports database.sql and creates the first admin account.
// It locks itself once an admin exists. Delete this file after installing.
declare(strict_types=1);
require __DIR__ . '/includes/bootstrap.php';
require __DIR__ . '/includes/layout.php';
require __DIR__ . '/includes/admin.php';

function install_page(string $title, callable $body): never
{
    render_header($title, ['bare' => true, 'noindex' => true, 'body' => 'admin-body']);
    echo '<main id="main" class="page-narrow install">';
    $body();
    echo '</main>';
    render_footer();
    exit;
}

/** Split database.sql into statements. Statements end with ";" at end of line; comments are dropped. */
function sql_statements(string $sql): array
{
    $lines = array_filter(explode("\n", str_replace("\r", '', $sql)), static fn($l) => !str_starts_with(ltrim($l), '--'));
    $parts = preg_split('/;\s*\n/', implode("\n", $lines) . "\n") ?: [];
    return array_values(array_filter(array_map('trim', $parts), static fn($s) => $s !== ''));
}

if (!app_config()) {
    install_page('Set up', function () {
        echo '<h1>Almost there</h1><p class="lede">Create <code>config.php</code> first.</p><ol class="steps-plain">'
            . '<li>Copy <code>config.sample.php</code> to <code>config.php</code> (same folder).</li>'
            . '<li>Fill in your MySQL database name, user and password.</li>'
            . '<li>Reload this page.</li></ol>';
    });
}

try {
    $pdo = db();
} catch (Throwable $ex) {
    error_log('[rasoi install] ' . $ex->getMessage());
    install_page('Database connection failed', function () {
        echo '<h1>Can’t reach the database</h1><p class="lede">Check the host, database name, user and password in <code>config.php</code>, and that the user has access to that database.</p>';
    });
}

$hasAdmins = false;
try {
    $hasAdmins = (int)$pdo->query('SELECT COUNT(*) FROM admins')->fetchColumn() > 0;
} catch (Throwable $ex) {
    $hasAdmins = false; // table missing: fresh install
}
if ($hasAdmins) {
    http_response_code(403);
    install_page('Already installed', function () {
        echo '<h1>Already installed</h1><p class="lede">An admin account exists, so the installer is locked. Delete <code>install.php</code> from the server.</p>'
            . '<p><a class="btn btn-ink" href="' . e(url('admin/login.php')) . '">Go to sign in</a></p>';
    });
}

$hasRecipes = false;
try {
    $hasRecipes = (int)$pdo->query('SELECT COUNT(*) FROM recipes')->fetchColumn() > 0;
} catch (Throwable $ex) {
    $hasRecipes = false;
}

$error = null;
$username = 'admin';
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
    require_post_csrf();
    $username = trim((string)($_POST['username'] ?? ''));
    $pw = (string)($_POST['password'] ?? '');
    $import = !$hasRecipes || !empty($_POST['import']);
    $dbPass = (string)(app_config()['db']['pass'] ?? '');
    if (!hash_equals($dbPass, (string)($_POST['db_pass'] ?? ''))) {
        // Proves the person installing can read config.php, so a stranger who finds
        // install.php before you do cannot create the first admin account.
        $error = 'That is not the database password from config.php.';
    } elseif (!preg_match('/^[A-Za-z0-9_.-]{3,60}$/', $username)) {
        $error = 'Username: 3–60 letters, numbers, dots, dashes or underscores.';
    } elseif ($p = password_problem($pw, (string)($_POST['confirm'] ?? ''))) {
        $error = $p;
    } else {
        $sql = (string)file_get_contents(__DIR__ . '/database.sql');
        $statements = sql_statements($sql);
        if (!$import) {
            // Keep existing recipes: only create the admin tables.
            $statements = array_values(array_filter($statements, static fn($s) => preg_match('/^CREATE TABLE IF NOT EXISTS (admins|login_attempts|reviews)/', $s)));
        }
        try {
            foreach ($statements as $s) {
                $pdo->exec($s);
            }
            $pdo->prepare('INSERT INTO admins (username, password_hash) VALUES (?, ?)')->execute([$username, password_hash($pw, password_algo())]);
            $count = (int)$pdo->query('SELECT COUNT(*) FROM recipes')->fetchColumn();
        } catch (Throwable $ex) {
            error_log('[rasoi install] ' . $ex->getMessage());
            $error = 'The import failed. Check the database user has CREATE, DROP, INSERT and ALTER rights, then try again.';
        }
        if (!$error) {
            install_page('Installed', function () use ($count, $username) {
                echo '<h1>Your kitchen is open</h1><p class="lede">' . (int)$count . ' recipes are in the database and the admin <strong>' . e($username) . '</strong> is ready.</p>'
                    . '<p class="callout"><strong>Now delete <code>install.php</code></strong> from the server. It is locked, but it should not stay online.</p>'
                    . '<p><a class="btn btn-chilli" href="' . e(url('admin/login.php')) . '">Sign in</a> <a class="btn btn-quiet" href="' . e(url('index.php')) . '">See the site</a></p>';
            });
        }
    }
}

install_page('Install', function () use ($error, $username, $hasRecipes) {
    ?>
    <h1>Install <?= e(app_name()) ?></h1>
    <p class="lede">This creates the tables, loads the sample recipes and sets up your admin account. There is no default password — you choose it here.</p>
    <?php if ($error): ?><p class="alert-line" role="alert"><?= e($error) ?></p><?php endif; ?>
    <form method="post" class="stack">
      <?= csrf_field() ?>
      <div class="field"><label for="db_pass">Database password (from config.php)</label><input class="form-control" type="password" id="db_pass" name="db_pass" required autocomplete="off" aria-describedby="db-hint"><p class="hint" id="db-hint">Confirms you own this site. It is only compared, never stored or shown.</p></div>
      <div class="field"><label for="username">Admin username</label><input class="form-control" id="username" name="username" value="<?= e($username) ?>" required maxlength="60" autocomplete="username"></div>
      <div class="field"><label for="password">Password</label><input class="form-control" type="password" id="password" name="password" required minlength="10" maxlength="200" autocomplete="new-password" aria-describedby="pw-hint"><p class="hint" id="pw-hint">At least 10 characters. Stored as a bcrypt/argon hash, never in plain text.</p></div>
      <div class="field"><label for="confirm">Repeat password</label><input class="form-control" type="password" id="confirm" name="confirm" required autocomplete="new-password"></div>
      <?php if ($hasRecipes): ?>
        <label class="check"><input class="form-check-input" type="checkbox" name="import" value="1"> Re-import the sample recipes (replaces all existing recipes)</label>
      <?php endif; ?>
      <button class="btn btn-chilli btn-lg" type="submit">Install</button>
    </form>
    <?php
});
