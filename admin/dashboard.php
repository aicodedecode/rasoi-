<?php
declare(strict_types=1);
require __DIR__ . '/../includes/admin.php';
require __DIR__ . '/../includes/repo.php';

$admin = require_admin();
$pdo = db_or_fail();
$one = static fn(string $sql) => (int)$pdo->query($sql)->fetchColumn();
$stats = [
    'recipes' => $one('SELECT COUNT(*) FROM recipes'),
    'veg' => $one("SELECT COUNT(*) FROM recipes WHERE diet = 'veg'"),
    'pending' => $one("SELECT COUNT(*) FROM reviews WHERE status = 'pending'"),
    'approved' => $one("SELECT COUNT(*) FROM reviews WHERE status = 'approved'"),
    'week' => $one('SELECT COUNT(*) FROM reviews WHERE created_at > (NOW() - INTERVAL 7 DAY)'),
    'ingredients' => $one('SELECT COUNT(*) FROM ingredients'),
];
$avg = $pdo->query("SELECT AVG(rating) FROM reviews WHERE status = 'approved'")->fetchColumn();
$by = static function (string $col) use ($pdo): array {
    $allowed = ['region', 'category', 'cuisine'];
    if (!in_array($col, $allowed, true)) {
        return [];
    }
    return $pdo->query("SELECT $col AS k, COUNT(*) AS n FROM recipes GROUP BY $col ORDER BY n DESC, k")->fetchAll();
};
$tagCounts = array_fill_keys(array_keys(TAGS), 0);
foreach ($pdo->query('SELECT tags FROM recipes') as $row) {
    foreach (parse_tags($row['tags']) as $t) {
        $tagCounts[$t]++;
    }
}
$top = $pdo->query("SELECT r.slug, r.title, AVG(v.rating) a, COUNT(*) n FROM reviews v JOIN recipes r ON r.id = v.recipe_id
                    WHERE v.status = 'approved' GROUP BY r.id, r.slug, r.title ORDER BY a DESC, n DESC LIMIT 5")->fetchAll();
$recent = $pdo->query("SELECT v.author, v.rating, v.status, v.created_at, r.title FROM reviews v JOIN recipes r ON r.id = v.recipe_id ORDER BY v.created_at DESC, v.id DESC LIMIT 5")->fetchAll();

function bars(array $rows, ?array $labels = null): void
{
    $max = max(1, ...array_map(static fn($r) => (int)$r['n'], $rows ?: [['n' => 1]]));
    echo '<ul class="bars">';
    foreach ($rows as $r) {
        $label = $labels[$r['k']] ?? ($r['k'] === '' ? '—' : $r['k']);
        echo '<li><span>' . e($label) . '</span><span class="bar"><span data-w="' . (int)round($r['n'] * 100 / $max) . '"></span></span><span class="num">' . (int)$r['n'] . '</span></li>';
    }
    echo '</ul>';
}

render_header('Dashboard', ['admin' => true, 'active' => 'dashboard', 'noindex' => true, 'body' => 'admin-body', 'scripts' => ['admin.js']]);
?>
<main id="main" class="wrap admin">
  <div class="intro-row">
    <div>
      <h1>Kitchen office</h1>
      <p class="lede">Signed in as <?= e($admin['username']) ?></p>
    </div>
    <div class="row-actions">
      <a class="btn btn-chilli" href="<?= e(url('admin/edit.php')) ?>"><?= icon('plus') ?>New recipe</a>
      <form method="post" action="<?= e(url('admin/logout.php')) ?>"><?= csrf_field() ?><button class="btn btn-quiet" type="submit"><?= icon('logout') ?>Sign out</button></form>
    </div>
  </div>

  <div class="stat-grid">
    <div class="stat"><p class="stat-n"><?= $stats['recipes'] ?></p><p class="stat-l">Recipes (<?= $stats['veg'] ?> veg)</p></div>
    <a class="stat<?= $stats['pending'] ? ' stat-alert' : '' ?>" href="<?= e(url('admin/reviews.php', ['status' => 'pending'])) ?>"><p class="stat-n"><?= $stats['pending'] ?></p><p class="stat-l">Reviews waiting</p></a>
    <div class="stat"><p class="stat-n"><?= $stats['approved'] ?></p><p class="stat-l">Published reviews</p></div>
    <div class="stat"><p class="stat-n"><?= $avg !== null && $avg !== false ? e(number_format((float)$avg, 1)) : '—' ?></p><p class="stat-l">Average rating</p></div>
    <div class="stat"><p class="stat-n"><?= $stats['week'] ?></p><p class="stat-l">Reviews this week</p></div>
    <div class="stat"><p class="stat-n"><?= $stats['ingredients'] ?></p><p class="stat-l">Ingredient lines</p></div>
  </div>

  <div class="dash-grid">
    <section class="panel"><h2>By region</h2><?php bars($by('region')); ?></section>
    <section class="panel"><h2>By course</h2><?php bars($by('category'), CATEGORIES); ?></section>
    <section class="panel"><h2>Diet &amp; festival tags</h2><?php bars(array_map(static fn($k, $n) => ['k' => $k, 'n' => $n], array_keys($tagCounts), $tagCounts), TAGS); ?></section>
    <section class="panel"><h2>By cuisine</h2><?php bars($by('cuisine')); ?></section>
    <section class="panel"><h2>Top rated</h2>
      <?php if (!$top): ?><p class="note">No published reviews yet.</p><?php else: ?><ol><?php foreach ($top as $t): ?><li><a href="<?= e(recipe_url($t['slug'])) ?>"><?= e($t['title']) ?></a> · <?= e(number_format((float)$t['a'], 1)) ?> ★ (<?= (int)$t['n'] ?>)</li><?php endforeach; ?></ol><?php endif; ?>
    </section>
    <section class="panel"><h2>Latest reviews</h2>
      <?php if (!$recent): ?><p class="note">None yet.</p><?php else: ?><ul><?php foreach ($recent as $v): ?><li><?= e($v['author']) ?> on <?= e($v['title']) ?> · <?= (int)$v['rating'] ?>★ <span class="status status-<?= e($v['status']) ?>"><?= e($v['status']) ?></span></li><?php endforeach; ?></ul><p><a href="<?= e(url('admin/reviews.php')) ?>">Manage reviews</a></p><?php endif; ?>
    </section>
  </div>
</main>
<?php render_footer();
