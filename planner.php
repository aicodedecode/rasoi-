<?php
// Weekly meal planner (localStorage). Recipe data comes from api.php so it also works offline.
declare(strict_types=1);
require __DIR__ . '/includes/bootstrap.php';
require __DIR__ . '/includes/layout.php';

render_header('Weekly meal planner', [
    'active' => 'planner',
    'scripts' => ['planner.js'],
    'canonical' => url('planner.php'),
    'description' => 'Plan a week of Indian breakfasts, lunches and dinners and turn it into one merged shopping list.',
    'i18n' => ['pl.', 'meal.', 'day.', 'cat.'],
]);
?>
<main id="main" class="wrap planner" data-planner data-api="<?= e(url('api.php', ['v' => 'recipes'])) ?>" data-list-url="<?= e(url('list.php')) ?>">
  <section class="intro intro-row">
    <div>
      <h1><?= t('pl.title') ?></h1>
      <p class="lede"><?= t('pl.lede') ?></p>
    </div>
    <div class="list-tools">
      <button type="button" class="btn btn-chilli" data-plan-list disabled><?= icon('basket') ?><?= t('pl.makelist') ?></button>
      <button type="button" class="btn btn-quiet" data-plan-clear disabled><?= t('pl.clear') ?></button>
    </div>
  </section>
  <p class="results-count" data-plan-summary aria-live="polite"><?= t('pl.loading') ?></p>
  <div class="week" data-week></div>
  <datalist id="plan-recipes"></datalist>
  <noscript><p class="note">The planner is saved in your browser and needs JavaScript.</p></noscript>
</main>
<?php render_footer();
