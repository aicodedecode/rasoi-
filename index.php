<?php
declare(strict_types=1);
require __DIR__ . '/includes/bootstrap.php';
require __DIR__ . '/includes/repo.php';
require __DIR__ . '/includes/layout.php';

$pdo = db_or_fail();
$f = read_filters($_GET);
$recipes = find_recipes($pdo, $f);
$sort = in_array($_GET['sort'] ?? '', CATALOGUE_SORTS, true) ? (string)$_GET['sort'] : 'popular';
if ($f['q'] === '' && $sort !== 'popular' && !is_static_site()) {
    $recipes = catalogue_resort($pdo, $recipes, $sort);   // the static edition sorts in the browser (assets/js/static.js)
}
$hasFilters = $f['q'] !== '' || $f['region'] !== '' || $f['diet'] !== '' || $f['category'] !== '' || $f['time'] !== ''
    || $f['tag'] !== '' || $f['spice'] !== '' || $f['cuisine'] !== '' || $f['goal'] !== '';
$saved = $f['saved'] === '1';
$n = count($recipes);

render_header($saved ? 'Saved recipes' : 'Indian recipes from every region', [
    'active' => $saved ? 'saved' : 'recipes',
    'scripts' => is_static_site() ? ['catalogue.js', 'finder.js', 'cooked.js'] : ['catalogue.js', 'finder.js'],
    'i18n' => ['k.haveall', 'k.missing'],
    'canonical' => $saved || $hasFilters ? null : url(''),
    'noindex' => $saved,
    'description' => $n . ' home-style Indian recipes from every region: Punjabi, Bengali, Kerala, Gujarati, Goan, Kashmiri, North-East and more. Vegan, Jain and festival dishes with a pantry matcher, meal planner and cook mode.',
]);

/** One group of the filter sheet: radio "chips" (Any + each option), bilingual labels. */
function option_group(string $name, string $labelKey, array $options, string $current, string $prefix = '', string $extraClass = ''): void
{
    echo '<fieldset class="fgroup' . ($extraClass !== '' ? ' ' . $extraClass : '') . '"><legend>' . t($labelKey) . '</legend><div class="ochips">';
    $all = ['' => tr('f.any')] + $options;
    foreach ($all as $value => $text) {
        $value = (string)$value;
        $label = $value === '' ? t('f.any') : ($prefix !== '' ? t($prefix . $value) : e($text));
        echo '<label class="ochip"><input type="radio" name="' . e($name) . '" value="' . e($value) . '"' . ($value === $current ? ' checked' : '') . '><span>' . $label . '</span></label>';
    }
    echo '</div></fieldset>';
}
/** Label of an active filter, in both languages. */
function filter_label(string $k, string $v): string
{
    return match ($k) {
        'q' => '“' . e($v) . '”',
        'region' => t('region.' . $v), 'diet' => t('diet.' . $v), 'category' => t('cat.' . $v), 'time' => t('time.' . $v),
        'tag' => t('tag.' . $v), 'spice' => t('fspice.' . $v), 'goal' => t('goal.' . $v), default => e($v),
    };
}
const FILTER_KEYS = ['q', 'region', 'diet', 'category', 'time', 'tag', 'spice', 'cuisine', 'goal'];
/** [key, value, label key] quick chips: one horizontal row. */
const QUICK_CHIPS = [['diet', 'veg', 'quick.veg'], ['time', '30', 'time.30'], ['goal', 'high-protein', 'quick.protein'], ['category', 'breakfast', 'cat.breakfast'],
    ['goal', 'diabetes', 'quick.diabetes'], ['category', 'salad', 'cat.salad'], ['category', 'soup', 'cat.soup'], ['tag', 'vegan', 'tag.vegan'], ['tag', 'jain', 'tag.jain'],
    ['category', 'sweet', 'cat.sweet'], ['tag', 'navratri', 'tag.navratri']];
$base = $saved ? ['saved' => '1'] : [];
$current = array_filter(array_intersect_key($f, array_flip(FILTER_KEYS)), static fn($v) => $v !== '');
$nOn = count(array_diff_key($current, ['q' => 1]));
?>
<main id="main" class="wrap">
  <section class="intro<?= $saved ? '' : ' home-intro' ?>" aria-labelledby="page-title">
    <?php if ($saved): ?>
      <h1 id="page-title"><?= t('saved.title') ?></h1>
      <p class="lede"><?= t('saved.lede') ?></p>
    <?php else: ?>
      <h1 id="page-title"><?= t('home.title') ?></h1>
      <p class="lede"><?= t('home.lede') ?></p>
    <?php endif; ?>
  </section>

  <form class="finder" method="get" action="<?= e(url('index.php')) ?>" role="search" data-finder>
    <?php if ($saved): ?><input type="hidden" name="saved" value="1"><?php endif; ?>
    <div class="finder-bar">
      <div class="finder-search">
        <label for="f-q" class="visually-hidden"><?= t('search.label') ?></label>
        <?= icon('search', 'finder-icon') ?>
        <input class="form-control" type="search" id="f-q" name="q" value="<?= e($f['q']) ?>" <?= t_attr('placeholder', 'search.ph') ?> maxlength="80" autocomplete="off" enterkeyhint="search" spellcheck="false">
      </div>
      <button class="btn btn-chilli finder-go" type="submit"><?= icon('search') ?><span class="finder-go-text"><?= t('search.btn') ?></span></button>
      <button type="button" class="btn filters-btn" data-filters-open aria-haspopup="dialog" aria-controls="filters-sheet" aria-expanded="false"><?= icon('filter') ?><span class="filters-btn-text"><?= t('filters') ?></span><span class="fcount" data-filters-count <?= $nOn ? '' : 'hidden' ?>><?= $nOn ?: '' ?></span></button>
      <ul class="suggest" id="f-q-list" role="listbox" <?= t_attr('aria-label', 'search.sugg') ?> hidden></ul>
    </div>
    <?php if (!$saved): // v3.8: three big ways in, one tap each ?>
    <nav class="entry" <?= t_attr('aria-label', 'home.entry') ?>>
      <a class="entry-card entry-cook" href="<?= e(url('pantry.php')) ?>"><?= icon('jar', 'entry-icon') ?><span class="entry-name"><?= t('home.cook') ?></span><span class="entry-sub"><?= t('home.cook.sub') ?></span></a>
      <a class="entry-card entry-scan" href="<?= e(url('scan.php')) ?>" data-scan-link><?= icon('camera', 'entry-icon') ?><span class="entry-name"><?= t('home.scan') ?></span><span class="entry-sub"><?= t('home.scan.sub') ?></span></a>
      <a class="entry-card entry-plan" href="<?= e(url('planner.php')) ?>"><?= icon('calendar', 'entry-icon') ?><span class="entry-name"><?= t('home.plan') ?></span><span class="entry-sub"><?= t('home.plan.sub') ?></span></a>
    </nav>
    <?php endif; ?>
    <?php if (!$saved): // v3.8: the saved page keeps search + Filters only ?>
    <nav class="quick quick-chips" <?= t_attr('aria-label', 'quick.label') ?>>
      <?php
      if (is_static_site()) {   // "Can cook now": recipes the kitchen inventory covers (assets/js/cooked.js + static.js)
          echo '<a class="qchip qchip-cook" data-k="cook" data-v="now" href="' . e(url('index.php', $base + $current + ['cook' => 'now'])) . '">' . icon('jar') . t('quick.cooknow') . '</a>';
      }
      // v3.8: four chips show by default (CSS hides the rest unless one is on, and the profile's goals move first);
      // every filter is one tap away in the sheet through "More filters"
      foreach (QUICK_CHIPS as [$k, $v, $lk]) {
          $on = ($f[$k] ?? '') === $v;
          $q = $current;
          if ($on) { unset($q[$k]); } else { $q[$k] = $v; }
          echo '<a class="qchip" data-k="' . e($k) . '" data-v="' . e($v) . '" href="' . e(url('index.php', $base + $q)) . '"' . ($on ? ' aria-current="true"' : '') . '>' . t($lk) . '</a>';
      }
      echo '<button type="button" class="qchip qchip-more" data-filters-open aria-haspopup="dialog" aria-controls="filters-sheet">' . t('quick.more') . '</button>';
      ?>
    </nav>
    <?php endif; ?>
    <?= is_static_site() ? kitchen_boot() : '' ?>
    <dialog class="sheet" id="filters-sheet" aria-labelledby="filters-title">
      <div class="sheet-head">
        <span class="sheet-grip" aria-hidden="true"></span>
        <h2 id="filters-title"><?= t('filters.title') ?></h2>
        <button type="button" class="icon-btn sheet-x" data-filters-close <?= t_attr('aria-label', 'filters.close') ?>><?= icon('close') ?></button>
      </div>
      <div class="sheet-body">
        <?php
        option_group('region', 'f.region', array_combine(REGIONS, REGIONS), $f['region'], 'region.');
        option_group('diet', 'f.diet', DIETS, $f['diet'], 'diet.');
        option_group('category', 'f.category', CATEGORIES, $f['category'], 'cat.');
        option_group('time', 'f.time', TIME_BUCKETS, $f['time'], 'time.');
        option_group('spice', 'f.spice', ['0' => 'No heat', '1' => 'Mild or less', '2' => 'Medium or less', '3' => 'Any heat'], $f['spice'], 'fspice.');
        option_group('goal', 'f.goal', array_combine(HEALTH_GOALS, HEALTH_GOALS), $f['goal'], 'goal.');
        option_group('tag', 'f.tag', TAGS, $f['tag'], 'tag.');
        ?>
        <fieldset class="fgroup fgroup-cuisine">
          <legend><?= t('f.cuisine') ?></legend>
          <input class="form-control cuisine-find" type="search" data-cuisine-find <?= t_attr('placeholder', 'cuisine.find') ?> <?= t_attr('aria-label', 'cuisine.find') ?> aria-controls="cuisine-list" autocomplete="off">
          <div class="ochips cuisine-list" id="cuisine-list">
            <?php
            echo '<label class="ochip"><input type="radio" name="cuisine" value=""' . ($f['cuisine'] === '' ? ' checked' : '') . '><span>' . t('f.any') . '</span></label>';
            foreach (cuisine_options($pdo) as $value => $text) {
                echo '<label class="ochip" data-name="' . e(search_fold((string)$value)) . '"><input type="radio" name="cuisine" value="' . e((string)$value) . '"' . ((string)$value === $f['cuisine'] ? ' checked' : '') . '><span lang="en">' . e((string)$value) . '</span></label>';
            }
            ?>
            <p class="cuisine-none" data-cuisine-none hidden><?= t('cuisine.none') ?></p>
          </div>
        </fieldset>
      </div>
      <div class="sheet-foot">
        <button type="button" class="btn btn-quiet" data-filters-clear><?= t('f.clear') ?></button>
        <button type="submit" class="btn btn-chilli" data-filters-show><?= t('filters.show') ?></button>
      </div>
    </dialog>
  </form>

  <div class="active-row" data-active-chips <?= $nOn ? '' : 'hidden' ?>>
    <span class="visually-hidden"><?= t('filters.active') ?></span>
    <?php
    foreach ($current as $k => $v) {
        if ($k === 'q') {
            continue;   // the query is in the search box
        }
        $rest = $current;
        unset($rest[$k]);
        echo '<a class="achip" data-k="' . e($k) . '" href="' . e(url('index.php', $base + $rest)) . '" title="' . e(tr('filters.remove')) . '"><span>' . filter_label($k, (string)$v) . '</span>' . icon('close') . '</a>';
    }
    if (count($current) > 1) {
        echo '<a class="achip-clear" data-static-clear href="' . e(url('index.php', $base)) . '">' . t('f.clear') . '</a>';
    } elseif (is_static_site()) {
        echo '<a class="achip-clear" data-static-clear hidden href="' . e(url('index.php', $base)) . '">' . t('f.clear') . '</a>';
    }
    ?>
  </div>

  <div class="results-bar">
    <p class="results-count" data-results-count aria-live="polite"><?= bi($n . ' ' . ($n === 1 ? 'recipe' : 'recipes') . ($hasFilters ? ' match' : ''), $n . ' व्यंजन' . ($hasFilters ? ' मिले' : '')) ?></p>
    <?php if (!$saved): ?>
    <form class="sort-form" method="get" action="<?= e(url('index.php')) ?>" data-sort-form>
      <?php foreach ($current as $k => $v): ?><input type="hidden" name="<?= e($k) ?>" value="<?= e((string)$v) ?>"><?php endforeach; ?>
      <label for="f-sort" class="sort-label"><?= t('sort.label') ?></label>
      <select id="f-sort" name="sort" class="form-select form-select-sm" data-sort>
        <?php foreach (CATALOGUE_SORTS as $so): ?><option value="<?= e($so) ?>" data-text-hi="<?= e(tr('sort.' . $so, 'hi')) ?>"<?= $so === $sort ? ' selected' : '' ?>><?= e(tr('sort.' . $so)) ?></option><?php endforeach; ?>
      </select>
      <noscript><button type="submit" class="btn btn-sm btn-quiet"><?= t('sort.go') ?></button></noscript>
    </form>
    <?php endif; ?>
  </div>

  <?php if (!$recipes): ?>
    <div class="empty">
      <?= icon('pan', 'empty-icon') ?>
      <h2><?= t('empty.title') ?></h2>
      <p><?= t('empty.text') ?></p>
      <?php $dym = $f['q'] !== '' ? search_did_you_mean($f['q'], catalogue_vocab($pdo)) : null; ?>
      <?php if ($dym !== null): ?><p class="dym"><?= t('dym') ?> <a href="<?= e(url('index.php', $base + ['q' => $dym] + array_diff_key($current, ['q' => 1]))) ?>"><?= e($dym) ?></a>?</p><?php endif; ?>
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
      <p class="dym" data-dym hidden><?= t('dym') ?> <a href="#" data-dym-link></a>?</p>
      <a class="btn btn-ink" href="<?= e(url('')) ?>"><?= t('empty.all') ?></a>
    </div>
    <script type="application/json" id="catalogue-data"><?= catalogue_static_json($pdo, $recipes) ?></script>
  <?php endif; ?>
</main>
<?php render_footer();
