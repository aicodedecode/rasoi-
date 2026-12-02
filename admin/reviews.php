<?php
declare(strict_types=1);
require __DIR__ . '/../includes/admin.php';
require __DIR__ . '/../includes/repo.php';

require_admin();
$pdo = db_or_fail();
const REVIEW_STATUSES = ['pending' => 'Waiting', 'approved' => 'Published', 'rejected' => 'Rejected'];

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if (!in_array($method, ['GET', 'HEAD', 'POST'], true)) {
    http_response_code(405);
    header('Allow: GET, POST');
    exit('Method not allowed');
}
if ($method === 'POST') {
    require_post_csrf();
    $action = (string)($_POST['action'] ?? '');
    $ids = array_values(array_filter(array_map('intval', (array)($_POST['ids'] ?? [])), static fn($i) => $i > 0));
    $ids = array_slice($ids, 0, 200);
    if ($ids && in_array($action, ['approve', 'reject', 'delete'], true)) {
        $in = implode(',', array_fill(0, count($ids), '?'));
        if ($action === 'delete') {
            $pdo->prepare("DELETE FROM reviews WHERE id IN ($in)")->execute($ids);
        } else {
            $pdo->prepare("UPDATE reviews SET status = ? WHERE id IN ($in)")->execute([$action === 'approve' ? 'approved' : 'rejected', ...$ids]);
        }
        flash(count($ids) . ' review' . (count($ids) === 1 ? '' : 's') . ' ' . ['approve' => 'published', 'reject' => 'rejected', 'delete' => 'deleted'][$action] . '.');
    }
    $back = in_array($_POST['status'] ?? '', array_keys(REVIEW_STATUSES), true) ? ['status' => $_POST['status']] : [];
    header('Location: ' . url('admin/reviews.php', $back), true, 303);
    exit;
}

$status = array_key_exists($_GET['status'] ?? '', REVIEW_STATUSES) ? $_GET['status'] : '';
$sql = 'SELECT v.id, v.author, v.rating, v.body, v.status, v.created_at, r.title, r.slug FROM reviews v JOIN recipes r ON r.id = v.recipe_id'
     . ($status ? ' WHERE v.status = ?' : '') . " ORDER BY FIELD(v.status, 'pending', 'approved', 'rejected'), v.created_at DESC LIMIT 300";
$st = $pdo->prepare($sql);
$st->execute($status ? [$status] : []);
$rows = $st->fetchAll();
$counts = array_column($pdo->query('SELECT status, COUNT(*) n FROM reviews GROUP BY status')->fetchAll(), 'n', 'status');
$msg = flash();

render_header('Reviews', ['admin' => true, 'active' => 'reviews', 'noindex' => true, 'body' => 'admin-body', 'scripts' => ['admin.js']]);
?>
<main id="main" class="wrap admin">
  <div class="intro-row"><div><h1>Reviews</h1><p class="lede">Visitor reviews stay hidden until you publish them.</p></div></div>
  <?php if ($msg): ?><p class="ok-line" role="status"><?= e($msg) ?></p><?php endif; ?>
  <nav class="quick" aria-label="Filter reviews">
    <a class="qchip" href="<?= e(url('admin/reviews.php')) ?>"<?= $status === '' ? ' aria-current="true"' : '' ?>>All (<?= array_sum($counts) ?>)</a>
    <?php foreach (REVIEW_STATUSES as $k => $v): ?><a class="qchip" href="<?= e(url('admin/reviews.php', ['status' => $k])) ?>"<?= $status === $k ? ' aria-current="true"' : '' ?>><?= e($v) ?> (<?= (int)($counts[$k] ?? 0) ?>)</a><?php endforeach; ?>
  </nav>
  <form method="post" action="<?= e(url('admin/reviews.php')) ?>" data-confirm-delete="Delete the selected reviews? This cannot be undone.">
    <?= csrf_field() ?><input type="hidden" name="status" value="<?= e($status) ?>">
    <div class="row-actions review-actions">
      <button class="btn btn-sm btn-ink" name="action" value="approve" type="submit"><?= icon('check') ?>Publish selected</button>
      <button class="btn btn-sm btn-outline-ink" name="action" value="reject" type="submit">Reject selected</button>
      <button class="btn btn-sm btn-danger-quiet" name="action" value="delete" type="submit"><?= icon('trash') ?>Delete selected</button>
    </div>
    <div class="table-wrap">
      <table class="admin-table">
        <thead><tr><th scope="col"><span class="visually-hidden">Select</span></th><th scope="col">Review</th><th scope="col">Recipe</th><th scope="col" class="num">Stars</th><th scope="col">Status</th><th scope="col">Date</th></tr></thead>
        <tbody>
        <?php foreach ($rows as $v): ?>
          <tr>
            <td><input class="form-check-input" type="checkbox" name="ids[]" value="<?= (int)$v['id'] ?>" id="rv<?= (int)$v['id'] ?>" aria-label="Select review by <?= e($v['author']) ?>"></td>
            <td><strong><?= e($v['author']) ?></strong><div class="review-admin-body"><?= e($v['body']) ?></div></td>
            <td><a href="<?= e(recipe_url($v['slug'])) ?>"><?= e($v['title']) ?></a></td>
            <td class="num"><?= (int)$v['rating'] ?></td>
            <td><span class="status status-<?= e($v['status']) ?>"><?= e(REVIEW_STATUSES[$v['status']] ?? $v['status']) ?></span></td>
            <td><?= e(date('j M Y H:i', strtotime($v['created_at']))) ?></td>
          </tr>
        <?php endforeach; ?>
        <?php if (!$rows): ?><tr><td colspan="6" class="empty-cell">No reviews here.</td></tr><?php endif; ?>
        </tbody>
      </table>
    </div>
  </form>
</main>
<?php render_footer();
