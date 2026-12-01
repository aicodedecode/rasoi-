<?php
declare(strict_types=1);
require __DIR__ . '/../includes/admin.php';

require_admin();
require_post_csrf();
$id = filter_var($_POST['id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
if ($id) {
    $pdo = db_or_fail();
    $st = $pdo->prepare('SELECT title FROM recipes WHERE id = ?');
    $st->execute([$id]);
    $title = $st->fetchColumn();
    if ($title !== false) {
        // ingredients + steps go with it (ON DELETE CASCADE)
        $pdo->prepare('DELETE FROM recipes WHERE id = ?')->execute([$id]);
        flash('Deleted “' . $title . '”.');
    }
}
header('Location: ' . url('admin/index.php'), true, 303);
