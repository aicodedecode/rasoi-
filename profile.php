<?php
// Profile (मेरी प्रोफ़ाइल): local, no login. Name, household size, diet, avoid list / allergies, spice, health goals,
// weight, language, home region and units. Stored on this device only (Rasoi.Profile in assets/js/core.js) and
// read by the catalogue (hides what you avoid, nudges your region), recipe pages (servings, warnings), the planner,
// the health calculator and the kitchen (units). Backed up together with the kitchen (Kitchen -> Backup).
declare(strict_types=1);
require __DIR__ . '/includes/bootstrap.php';
require __DIR__ . '/includes/layout.php';

render_header('Your profile', [
    'active' => 'profile',
    'scripts' => ['profile.js'],
    'canonical' => url('profile.php'),
    'noindex' => true,
    'description' => 'Your cooking profile on this device: household size, diet, foods to avoid, spice level and health goals. No account, nothing uploaded.',
    'i18n' => ['pr.'],
]);
/** A group of radio or checkbox chips. */
function chip_group(string $type, string $name, string $legendKey, array $options): void
{
    echo '<fieldset class="fgroup pr-group"><legend>' . t($legendKey) . '</legend><div class="ochips">';
    foreach ($options as $value => $labelKey) {
        echo '<label class="ochip"><input type="' . e($type) . '" name="' . e($name) . '" value="' . e((string)$value) . '"><span>' . t($labelKey) . '</span></label>';
    }
    echo '</div></fieldset>';
}
?>
<main id="main" class="wrap profile" data-profile-page data-api="<?= e(url('api.php', ['v' => 'recipes'])) ?>" data-kitchen-url="<?= e(url('inventory.php')) ?>">
  <section class="intro intro-tight">
    <h1><?= t('pr.title') ?></h1>
    <p class="lede"><?= t('pr.lede') ?></p>
  </section>

  <form class="panel pr-form" data-profile-form novalidate>
    <div class="pr-row">
      <label for="pr-name" class="pr-label"><?= t('pr.name') ?></label>
      <input class="form-control" id="pr-name" name="name" maxlength="40" autocomplete="given-name" <?= t_attr('placeholder', 'pr.nameph') ?>>
    </div>
    <div class="pr-row">
      <label for="pr-servings" class="pr-label"><?= t('pr.servings') ?></label>
      <div class="pr-stepper">
        <button type="button" class="step-btn" data-pr-step="-1" <?= t_attr('aria-label', 'pr.fewer') ?>><?= icon('minus') ?></button>
        <input class="form-control pr-num" id="pr-servings" name="servings" type="number" inputmode="numeric" min="1" max="20" placeholder="—">
        <button type="button" class="step-btn" data-pr-step="1" <?= t_attr('aria-label', 'pr.more') ?>><?= icon('plus') ?></button>
      </div>
      <p class="hint"><?= t('pr.servingshint') ?></p>
    </div>
    <?php chip_group('radio', 'diet', 'pr.diet', ['any' => 'pr.diet.any', 'veg' => 'pr.diet.veg', 'egg' => 'pr.diet.egg', 'jain' => 'pr.diet.jain', 'vegan' => 'pr.diet.vegan', 'nonveg' => 'pr.diet.nonveg']); ?>
    <?= fold_open(t('pr.avoidt'), 'data-fold="avoid"') ?>
    <?php chip_group('checkbox', 'avoid', 'pr.avoid', ['dairy' => 'pr.av.dairy', 'nuts' => 'pr.av.nuts', 'peanut' => 'pr.av.peanut', 'gluten' => 'pr.av.gluten', 'egg' => 'pr.av.egg',
        'fish' => 'pr.av.fish', 'shellfish' => 'pr.av.shellfish', 'sesame' => 'pr.av.sesame', 'soy' => 'pr.av.soy', 'mushroom' => 'pr.av.mushroom', 'onion-garlic' => 'pr.av.onion-garlic']); ?>
    <div class="pr-row">
      <label for="pr-custom" class="pr-label"><?= t('pr.custom') ?></label>
      <input class="form-control" id="pr-custom" name="custom" maxlength="200" autocomplete="off" <?= t_attr('placeholder', 'pr.customph') ?>>
      <p class="hint"><?= t('pr.customhint') ?></p>
    </div>
    <?= fold_close() ?>
    <?= fold_open(t('pr.health'), 'data-fold="health"') ?>
    <?php chip_group('radio', 'spice', 'pr.spice', ['' => 'pr.spice.any', '0' => 'pr.spice.0', '1' => 'pr.spice.1', '2' => 'pr.spice.2', '3' => 'pr.spice.3']); ?>
    <?php chip_group('checkbox', 'goals', 'pr.goals', ['high-protein' => 'goal.high-protein', 'weight' => 'goal.weight', 'high-fibre' => 'goal.high-fibre', 'iron-rich' => 'goal.iron-rich',
        'diabetes' => 'goal.diabetes', 'heart' => 'goal.heart', 'easy-digest' => 'goal.easy-digest']); ?>
    <div class="pr-row">
      <label for="pr-weight" class="pr-label"><?= t('pr.weight') ?></label>
      <input class="form-control pr-num" id="pr-weight" name="weight" type="number" inputmode="decimal" min="25" max="250" step="1" placeholder="—">
      <p class="hint"><?= t('pr.weighthint') ?></p>
    </div>
    <?= fold_close() ?>
    <?= fold_open(t('pr.app'), 'data-fold="app"') ?>
    <?php chip_group('radio', 'region', 'pr.region', ['' => 'pr.region.any', 'North' => 'region.North', 'South' => 'region.South', 'East' => 'region.East', 'West' => 'region.West', 'North-East' => 'region.North-East']); ?>
    <?php chip_group('radio', 'lang', 'pr.lang', ['en' => 'pr.lang.en', 'hi' => 'pr.lang.hi']); ?>
    <?php chip_group('radio', 'units', 'pr.units', ['auto' => 'pr.units.auto', 'small' => 'pr.units.small']); ?>
    <?php chip_group('radio', 'video', 'pr.video', ['on' => 'pr.video.on', 'off' => 'pr.video.off']); ?>
    <?= fold_close() ?>
    <p class="pr-summary" data-pr-summary aria-live="polite"></p>
    <div class="pr-actions">
      <button type="submit" class="btn btn-chilli" data-pr-save><?= t('pr.save') ?></button>
      <button type="button" class="btn btn-quiet" data-pr-clear><?= t('pr.clear') ?></button>
    </div>
    <p class="hint"><?= t('pr.privacy') ?> <a href="<?= e(url('inventory.php')) ?>#kb-title"><?= t('pr.backup') ?></a></p>
  </form>
  <?= is_static_site() ? trust_line('trust-card') : '' ?>
</main>
<?php render_footer();
