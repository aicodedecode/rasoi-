<?php
declare(strict_types=1);
require __DIR__ . '/includes/bootstrap.php';
require __DIR__ . '/includes/repo.php';
require __DIR__ . '/includes/layout.php';

$pdo = db_or_fail();
$f = read_filters($_GET);
$recipes = find_recipes($pdo, $f);
$hasFilters = $f['q'] !== '' || $f['region'] !== '' || $f['diet'] !== '' || $f['category'] !== '' || $f['time'] !== ''
    || $f['tag'] !== '' || $f['spice'] !== '' || $f['cuisine'] !== '' || $f['goal'] !== '';
$saved = $f['saved'] === '1';
$n = count($recipes);

render_header($saved ? 'Saved recipes' : 'Indian recipes from every region', [
    'active' => $saved ? 'saved' : 'recipes',
    'scripts' => ['catalogue.js'],
    'canonical' => $saved || $hasFilters ? null : url(''),
    'noindex' => $saved,
    'description' => $n . ' home-style Indian recipes from every region: Punjabi, Bengali, Kerala, Gujarati, Goan, Kashmiri, North-East and more. Vegan, Jain and festival dishes with a pantry matcher, meal planner and cook mode.',
]);

/** Filter <select> with bilingual option labels (the live label follows the page language via lang.js). */
function select_field(string $name, string $labelKey, array $options, string $current, string $prefix = ''): void
{
    echo '<div class="field"><label for="f-' . e($name) . '">' . t($labelKey) . '</label><select class="form-select" id="f-' . e($name) . '" name="' . e($name) . '">';
    echo '<option value="" data-text-hi="' . e(tr('f.any', 'hi')) . '">' . e(tr('f.any')) . '</option>';
    foreach ($options as $value => $text) {
        $value = (string)$value;
        $hi = $prefix !== '' ? tr($prefix . $value, 'hi') : $text;
        echo '<option value="' . e($value) . '"' . ($value === $current ? ' selected' : '') . ' data-text-hi="' . e($hi) . '">' . e($text) . '</option>';
    }
    echo '</select></div>';
}
$keep = array_filter(['q' => $f['q'], 'diet' => $f['diet'], 'category' => $f['category'], 'time' => $f['time'], 'saved' => $f['saved'],
                      'tag' => $f['tag'], 'spice' => $f['spice'], 'cuisine' => $f['cuisine'], 'goal' => $f['goal']]);
?>
<main id="main" class="wrap">
  <section class="intro" aria-labelledby="page-title">
    <?php if ($saved): ?>
      <h1 id="page-title"><?= t('saved.title') ?></h1>
      <p class="lede"><?= t('saved.lede') ?></p>
    <?php else: ?>
      <h1 id="page-title"><?= t('home.title') ?></h1>
      <p class="lede"><?= t('home.lede') ?></p>
      <p class="intro-links">
        <a class="btn btn-outline-ink" href="<?= e(url('pantry.php')) ?>"><?= icon('jar') ?><?= t('p.title') ?></a>
        <a class="btn btn-quiet" href="<?= e(url('planner.php')) ?>"><?= icon('calendar') ?><?= t('pl.title') ?></a>
        <a class="btn btn-quiet" href="<?= e(url('health.php')) ?>" data-health-link><?= icon('pulse') ?><?= t('footer.health') ?></a>
      </p>
    <?php endif; ?>
  </section>

  <form class="finder" method="get" action="<?= e(url('index.php')) ?>" role="search">
    <?php if ($saved): ?><input type="hidden" name="saved" value="1"><?php endif; ?>
    <div class="finder-search">
      <label for="f-q" class="visually-hidden"><?= t('search.label') ?></label>
      <?= icon('search', 'finder-icon') ?>
      <input class="form-control" type="search" id="f-q" name="q" value="<?= e($f['q']) ?>" <?= t_attr('placeholder', 'search.ph') ?> maxlength="80" autocomplete="off">
      <button class="btn btn-chilli" type="submit"><?= t('search.btn') ?></button>
    </div>
    <nav class="quick" aria-label="Browse by region">
      <?php
      $noRegion = $keep;
      echo '<a class="qchip" href="' . e(url('index.php', $noRegion)) . '"' . ($f['region'] === '' ? ' aria-current="true"' : '') . '>' . t('region.all') . '</a>';
      foreach (REGIONS as $g) {
          echo '<a class="qchip" href="' . e(url('index.php', $noRegion + ['region' => $g])) . '"' . ($f['region'] === $g ? ' aria-current="true"' : '') . '>' . t('region.' . $g) . '</a>';
      }
      ?>
    </nav>
    <nav class="quick quick-tags" aria-label="Browse by diet or festival">
      <?php
      $noTag = array_filter(['q' => $f['q'], 'region' => $f['region'], 'diet' => $f['diet'], 'category' => $f['category'], 'time' => $f['time'], 'saved' => $f['saved'], 'spice' => $f['spice'], 'cuisine' => $f['cuisine'], 'goal' => $f['goal']]);
      foreach (['vegan', 'jain', 'gluten-free', 'navratri', 'diwali', 'holi', 'eid', 'onam'] as $tg) {
          $on = $f['tag'] === $tg;
          echo '<a class="tchip tchip-' . e($tg) . '" href="' . e(url('index.php', $on ? $noTag : $noTag + ['tag' => $tg])) . '"' . ($on ? ' aria-current="true"' : '') . '>' . t('tag.' . $tg) . '</a>';
      }
      ?>
    </nav>
    <nav class="quick quick-goals" aria-label="Browse by health goal">
      <?php
      $noGoal = array_filter(['q' => $f['q'], 'region' => $f['region'], 'diet' => $f['diet'], 'category' => $f['category'], 'time' => $f['time'], 'saved' => $f['saved'], 'tag' => $f['tag'], 'spice' => $f['spice'], 'cuisine' => $f['cuisine']]);
      foreach (HEALTH_GOALS as $gl) {
          $on = $f['goal'] === $gl;
          echo '<a class="gchip gchip-' . e($gl) . '" data-goal="' . e($gl) . '" href="' . e(url('index.php', $on ? $noGoal : $noGoal + ['goal' => $gl])) . '"' . ($on ? ' aria-current="true"' : '') . '>' . t('goal.' . $gl) . '</a>';
      }
      ?>
    </nav>
    <details class="finder-filters" <?= $hasFilters ? 'open' : '' ?>>
      <summary><?= icon('filter') ?> <?= t('filters') ?><?php if ($hasFilters): ?> <span class="pill"><?= t('filters.on') ?></span><?php endif; ?></summary>
      <div class="filter-grid">
        <?php
        select_field('region', 'f.region', array_combine(REGIONS, REGIONS), $f['region'], 'region.');
        select_field('cuisine', 'f.cuisine', cuisine_options($pdo), $f['cuisine']);
        select_field('diet', 'f.diet', DIETS, $f['diet'], 'diet.');
        select_field('category', 'f.category', CATEGORIES, $f['category'], 'cat.');
        select_field('tag', 'f.tag', TAGS, $f['tag'], 'tag.');
        select_field('spice', 'f.spice', ['0' => 'No heat', '1' => 'Mild or less', '2' => 'Medium or less', '3' => 'Any heat'], $f['spice'], 'spice.');
        select_field('time', 'f.time', TIME_BUCKETS, $f['time'], 'time.');
        select_field('goal', 'f.goal', array_combine(HEALTH_GOALS, array_map(static fn($g) => tr('goal.' . $g), HEALTH_GOALS)), $f['goal'], 'goal.');
        ?>
        <div class="filter-actions">
          <button class="btn btn-ink" type="submit"><?= t('f.apply') ?></button>
          <?php if ($hasFilters): ?><a class="btn btn-quiet" href="<?= e(url('index.php', $saved ? ['saved' => '1'] : [])) ?>"><?= t('f.clear') ?></a><?php endif; ?>
          <?php if (is_static_site()): ?><a class="btn btn-quiet" data-static-clear hidden href="<?= e(url('index.php', $saved ? ['saved' => '1'] : [])) ?>"><?= t('f.clear') ?></a><?php endif; ?>
        </div>
      </div>
    </details>
  </form>

  <div class="results-bar">
    <p class="results-count" data-results-count aria-live="polite"><?= bi($n . ' ' . ($n === 1 ? 'recipe' : 'recipes') . ($hasFilters ? ' match' : ''), $n . ' व्यंजन' . ($hasFilters ? ' मिले' : '')) ?></p>
  </div>

  <?php if (!$recipes): ?>
    <div class="empty">
      <?= icon('pan', 'empty-icon') ?>
      <h2><?= t('empty.title') ?></h2>
      <p><?= t('empty.text') ?></p>
      <a class="btn btn-ink" href="<?= e(url('')) ?>"><?= t('empty.all') ?></a>
    </div>
  <?php else: ?>
    <?php
    // Static edition: the first cards are in the page, the rest wait in a <template> (no DOM, layout or paint cost)
    // until the visitor scrolls near the end, presses "Show all" or filters (assets/js/static.js). Keeps the home
    // page light with 300+ recipes. The PHP edition filters on the server and renders every match.
    $first = (is_static_site() && !$saved) ? array_slice($recipes, 0, CATALOGUE_FIRST) : $recipes;
    $rest = array_slice($recipes, count($first));
    ?>
    <ul class="rgrid" data-grid <?= $saved ? 'data-saved-only' : '' ?>>
      <?php foreach ($first as $r) { echo recipe_card($r); } ?>
    </ul>
    <?php if ($rest): ?>
      <template data-more-cards><?php foreach ($rest as $r) { echo recipe_card($r); } ?></template>
      <p class="more-wrap"><button type="button" class="btn btn-quiet" data-more><?= bi('Show all ' . count($recipes) . ' recipes', 'सभी ' . count($recipes) . ' व्यंजन दिखाएँ') ?></button></p>
    <?php endif; ?>
    <?php if ($saved): ?>
      <div class="empty" data-saved-empty hidden>
        <?= icon('heart', 'empty-icon') ?>
        <h2><?= t('saved.empty') ?></h2>
        <p><?= t('saved.emptytext') ?></p>
        <a class="btn btn-ink" href="<?= e(url('')) ?>"><?= t('l.browse') ?></a>
      </div>
      <noscript><p class="note">Saved recipes are stored in your browser and need JavaScript.</p></noscript>
    <?php endif; ?>
  <?php endif; ?>
  <?php if (is_static_site()): // Static edition: search + filters run in the browser (assets/js/static.js) ?>
    <div class="empty" data-static-empty hidden>
      <?= icon('pan', 'empty-icon') ?>
      <h2><?= t('empty.title') ?></h2>
      <p><?= t('empty.text') ?></p>
      <a class="btn btn-ink" href="<?= e(url('')) ?>"><?= t('empty.all') ?></a>
    </div>
    <script type="application/json" id="catalogue-data"><?= catalogue_static_json($pdo, $recipes) ?></script>
  <?php endif; ?>
</main>
<?php render_footer();
