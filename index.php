<?php
declare(strict_types=1);
require __DIR__ . '/includes/bootstrap.php';
require __DIR__ . '/includes/repo.php';
require __DIR__ . '/includes/layout.php';

$pdo = db_or_fail();
$f = read_filters($_GET);
$recipes = find_recipes($pdo, $f);
$hasFilters = $f['q'] !== '' || $f['region'] !== '' || $f['diet'] !== '' || $f['category'] !== '' || $f['time'] !== '';
$saved = $f['saved'] === '1';

render_header($saved ? 'Saved recipes' : 'Indian recipes from every region', ['active' => $saved ? 'saved' : 'recipes', 'scripts' => ['catalogue.js']]);

function select_field(string $name, string $label, array $options, string $current): void
{
    echo '<div class="field"><label for="f-' . e($name) . '">' . e($label) . '</label><select class="form-select" id="f-' . e($name) . '" name="' . e($name) . '">';
    echo '<option value="">Any</option>';
    foreach ($options as $value => $text) {
        $value = (string)$value;
        echo '<option value="' . e($value) . '"' . ($value === $current ? ' selected' : '') . '>' . e($text) . '</option>';
    }
    echo '</select></div>';
}
?>
<main id="main" class="wrap">
  <section class="intro" aria-labelledby="page-title">
    <?php if ($saved): ?>
      <h1 id="page-title">Your saved recipes</h1>
      <p class="lede">Dishes you hearted, kept on this device.</p>
    <?php else: ?>
      <h1 id="page-title">What's cooking today?</h1>
      <p class="lede">Home-style recipes from Amritsar to Alleppey. Scale the servings, send the ingredients to your grocery app, then cook it step by step.</p>
    <?php endif; ?>
  </section>

  <form class="finder" method="get" action="<?= e(url('index.php')) ?>" role="search">
    <?php if ($saved): ?><input type="hidden" name="saved" value="1"><?php endif; ?>
    <div class="finder-search">
      <label for="f-q" class="visually-hidden">Search recipes or ingredients</label>
      <?= icon('search', 'finder-icon') ?>
      <input class="form-control" type="search" id="f-q" name="q" value="<?= e($f['q']) ?>" placeholder="Paneer, dosa, biryani…" maxlength="80" autocomplete="off">
      <button class="btn btn-chilli" type="submit">Search</button>
    </div>
    <nav class="quick" aria-label="Browse by region">
      <?php
      $keep = array_filter(['q' => $f['q'], 'diet' => $f['diet'], 'category' => $f['category'], 'time' => $f['time'], 'saved' => $f['saved']]);
      echo '<a class="qchip" href="' . e(url('index.php', $keep)) . '"' . ($f['region'] === '' ? ' aria-current="true"' : '') . '>All India</a>';
      foreach (REGIONS as $g) {
          echo '<a class="qchip" href="' . e(url('index.php', $keep + ['region' => $g])) . '"' . ($f['region'] === $g ? ' aria-current="true"' : '') . '>' . e($g) . '</a>';
      }
      ?>
    </nav>
    <details class="finder-filters" <?= $hasFilters ? 'open' : '' ?>>
      <summary><?= icon('filter') ?> Filters<?php if ($hasFilters): ?> <span class="pill">on</span><?php endif; ?></summary>
      <div class="filter-grid">
        <?php
        select_field('region', 'Region', array_combine(REGIONS, REGIONS), $f['region']);
        select_field('diet', 'Veg / non-veg', DIETS, $f['diet']);
        select_field('category', 'Course', CATEGORIES, $f['category']);
        select_field('time', 'Total time', TIME_BUCKETS, $f['time']);
        ?>
        <div class="filter-actions">
          <button class="btn btn-ink" type="submit">Apply</button>
          <?php if ($hasFilters): ?><a class="btn btn-quiet" href="<?= e(url('index.php', $saved ? ['saved' => '1'] : [])) ?>">Clear all</a><?php endif; ?>
        </div>
      </div>
    </details>
  </form>

  <div class="results-bar">
    <p class="results-count" data-results-count aria-live="polite"><?= count($recipes) ?> <?= count($recipes) === 1 ? 'recipe' : 'recipes' ?><?= $hasFilters ? ' match' : '' ?></p>
  </div>

  <?php if (!$recipes): ?>
    <div class="empty">
      <?= icon('pan', 'empty-icon') ?>
      <h2>Nothing in the pot</h2>
      <p>No recipe matches those filters. Try a broader search, or clear the filters.</p>
      <a class="btn btn-ink" href="<?= e(url('index.php')) ?>">Show all recipes</a>
    </div>
  <?php else: ?>
    <ul class="rgrid" data-grid <?= $saved ? 'data-saved-only' : '' ?>>
      <?php foreach ($recipes as $r) { echo recipe_card($r); } ?>
    </ul>
    <?php if ($saved): ?>
      <div class="empty" data-saved-empty hidden>
        <?= icon('heart', 'empty-icon') ?>
        <h2>No saved recipes yet</h2>
        <p>Tap the heart on any recipe to keep it here.</p>
        <a class="btn btn-ink" href="<?= e(url('index.php')) ?>">Browse recipes</a>
      </div>
      <noscript><p class="note">Saved recipes are stored in your browser and need JavaScript.</p></noscript>
    <?php endif; ?>
  <?php endif; ?>
</main>
<?php render_footer();
