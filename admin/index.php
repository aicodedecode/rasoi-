<?php
declare(strict_types=1);
require __DIR__ . '/../includes/admin.php';

$admin = require_admin();
$pdo = db_or_fail();
$rows = $pdo->query('SELECT r.id, r.slug, r.title, r.region, r.category, r.diet, r.updated_at,
        (SELECT COUNT(*) FROM ingredients i WHERE i.recipe_id = r.id) AS ing_count,
        (SELECT COUNT(*) FROM steps s WHERE s.recipe_id = r.id) AS step_count
        FROM recipes r ORDER BY r.title')->fetchAll();
$msg = flash();

render_header('Recipes', ['admin' => true, 'active' => 'recipes', 'noindex' => true, 'body' => 'admin-body', 'scripts' => ['admin.js']]);
?>
<main id="main" class="wrap admin">
  <div class="intro-row">
    <div>
      <h1>Recipes</h1>
      <p class="lede">Signed in as <?= e($admin['username']) ?> · <?= count($rows) ?> recipes</p>
    </div>
    <div class="row-actions">
      <a class="btn btn-chilli" href="<?= e(url('admin/edit.php')) ?>"><?= icon('plus') ?>New recipe</a>
      <form method="post" action="<?= e(url('admin/logout.php')) ?>"><?= csrf_field() ?><button class="btn btn-quiet" type="submit"><?= icon('logout') ?>Sign out</button></form>
    </div>
  </div>
  <?php if ($msg): ?><p class="ok-line" role="status"><?= e($msg) ?></p><?php endif; ?>

  <div class="table-wrap">
    <table class="admin-table">
      <thead><tr><th scope="col">Recipe</th><th scope="col">Region</th><th scope="col">Course</th><th scope="col" class="num">Ingredients</th><th scope="col" class="num">Steps</th><th scope="col"><span class="visually-hidden">Actions</span></th></tr></thead>
      <tbody>
      <?php foreach ($rows as $r): ?>
        <tr>
          <th scope="row"><span class="cell-title"><?= diet_mark($r['diet']) ?><a href="<?= e(url('recipe.php', ['r' => $r['slug']])) ?>"><?= e($r['title']) ?></a></span></th>
          <td><?= e($r['region']) ?></td>
          <td><?= e(CATEGORIES[$r['category']] ?? $r['category']) ?></td>
          <td class="num"><?= (int)$r['ing_count'] ?></td>
          <td class="num"><?= (int)$r['step_count'] ?></td>
          <td class="actions">
            <a class="btn btn-sm btn-outline-ink" href="<?= e(url('admin/edit.php', ['id' => $r['id']])) ?>"><?= icon('edit') ?>Edit</a>
            <form method="post" action="<?= e(url('admin/delete.php')) ?>" data-confirm="Delete “<?= e($r['title']) ?>”? This cannot be undone.">
              <?= csrf_field() ?><input type="hidden" name="id" value="<?= (int)$r['id'] ?>">
              <button class="btn btn-sm btn-danger-quiet" type="submit"><?= icon('trash') ?>Delete</button>
            </form>
          </td>
        </tr>
      <?php endforeach; ?>
      <?php if (!$rows): ?><tr><td colspan="6" class="empty-cell">No recipes yet. Add your first one.</td></tr><?php endif; ?>
      </tbody>
    </table>
  </div>
</main>
<?php render_footer();
