<?php
// Weekly meal planner (localStorage). Recipe data comes from api.php so it also works offline.
// v3.7: a dish picker sheet instead of typing, "Fill my week" from the profile and the Kitchen, shuffle / swap /
// lock per meal, servings per meal, copy last week, and the week -> shopping list minus what the Kitchen has.
declare(strict_types=1);
require __DIR__ . '/includes/bootstrap.php';
require __DIR__ . '/includes/layout.php';

render_header('Weekly meal planner', [
    'active' => 'planner',
    'scripts' => ['kitchen.js', 'planner.js'],
    'canonical' => url('planner.php'),
    'description' => 'Plan a week of Indian breakfasts, lunches and dinners, let Rasoi fill it from your profile and kitchen, and turn it into one merged shopping list.',
    'i18n' => ['pl.', 'meal.', 'day.', 'cat.', 'region.', 'diet.'],
]);
?>
<main id="main" class="wrap planner" data-planner data-api="<?= e(url('api.php', ['v' => 'recipes'])) ?>" data-list-url="<?= e(url('list.php')) ?>">
  <section class="intro intro-tight">
    <h1><?= t('pl.title') ?></h1>
    <p class="lede"><?= t('pl.lede') ?></p>
  </section>
  <div class="plan-tools" data-plan-tools>
    <button type="button" class="btn btn-chilli" data-plan-fill disabled><?= icon('sparkle') ?><span data-plan-fill-text><?= t('pl.fill') ?></span></button>
    <?php // v3.8: one primary action; the week's other actions sit in this ⋯ menu ?>
    <?= menu_open('pl.tools', 'plan-more') ?>
      <button type="button" class="menu-item" data-plan-list disabled><?= icon('basket') ?><span><?= t('pl.makelist') ?></span></button>
      <button type="button" class="menu-item" data-plan-copy hidden><?= icon('calendar') ?><span><?= t('pl.copy') ?></span></button>
      <button type="button" class="menu-item" data-plan-clear disabled><?= icon('trash') ?><span><?= t('pl.clear') ?></span></button>
    <?= menu_close() ?>
  </div>
  <p class="results-count" data-plan-summary aria-live="polite"><?= t('pl.loading') ?></p>
  <nav class="day-jump" <?= t_attr('aria-label', 'pl.jump') ?>>
    <?php for ($d = 0; $d < 7; $d++): ?><a href="#day-<?= $d ?>" data-day-jump="<?= $d ?>"><?= t('day.' . $d) ?></a><?php endfor; ?>
  </nav>
  <div class="week" data-week></div>

  <dialog class="sheet pick-sheet" id="pick-sheet" aria-labelledby="pick-title" data-pick-sheet>
    <div class="sheet-head">
      <span class="sheet-grip" aria-hidden="true"></span>
      <h2 id="pick-title" data-pick-title><?= t('pl.add') ?></h2>
      <button type="button" class="icon-btn sheet-x" data-pick-close <?= t_attr('aria-label', 'pl.pk.close') ?>><?= icon('close') ?></button>
    </div>
    <form class="pick-tools" data-pick-form role="search">
      <label for="pick-q" class="visually-hidden"><?= t('pl.pk.label') ?></label>
      <div class="pick-search"><?= icon('search', 'finder-icon') ?><input class="form-control pick-q" type="search" id="pick-q" data-pick-q autocomplete="off" enterkeyhint="go" spellcheck="false" maxlength="60"></div>
      <div class="pick-chips" role="group" <?= t_attr('aria-label', 'pl.pk.filters') ?> data-pick-chips></div>
      <p class="pick-meta"><span data-pick-count data-n="0"></span> <span class="pick-fits" data-pick-fits hidden></span></p>
    </form>
    <div class="sheet-body pick-body" data-pick-list></div>
  </dialog>
  <noscript><p class="note">The planner is saved in your browser and needs JavaScript.</p></noscript>
</main>
<?php render_footer();
