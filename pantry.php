<?php
// "What can I cook?" — pantry matcher. Works in the browser from api.php data (and offline from cache).
declare(strict_types=1);
require __DIR__ . '/includes/bootstrap.php';
require __DIR__ . '/includes/layout.php';

render_header('What can I cook? Pantry matcher', [
    'active' => 'pantry',
    'scripts' => ['produce.js', 'pantry.js', 'ai-core.js', 'ai.js'],
    'canonical' => url('pantry.php'),
    'description' => 'Tell Rasoi what is in your kitchen and get Indian recipes ranked by how many ingredients you already have, with one-tap grocery links for the rest.',
    'i18n' => ['p.', 'cat.', 'tag.', 'r.buy', 'r.addall', 'buy.', 'diet.', 'u.', 'ai.', 'k.usekitchen', 'k.usedkitchen', 'k.nokitchen', 'k.addeddone', 'pk.', 'k.u.', 'k.less', 'k.more'],
]);
$common = ['onion', 'tomato', 'potato', 'paneer', 'curd', 'milk', 'rice', 'atta', 'besan', 'chicken', 'egg', 'ginger', 'garlic',
           'green chilli', 'coriander leaves', 'ghee', 'coconut', 'toor dal', 'moong dal', 'chana dal', 'urad dal', 'lemon',
           'garam masala', 'coriander seeds', 'curry leaves', 'cashews', 'spinach', 'green peas', 'fish', 'mutton'];
?>
<main id="main" class="wrap pantry" data-pantry data-api="<?= e(url('api.php', ['v' => 'recipes'])) ?>">
  <section class="intro intro-tight">
    <h1><?= t('p.title') ?></h1>
    <p class="lede"><?= t('p.lede') ?></p>
  </section>

  <div class="pantry-layout">
    <section class="panel pantry-pick" aria-labelledby="pick-title">
      <h2 id="pick-title" class="panel-title"><?= t('p.have') ?></h2>
      <form class="pantry-add" data-pantry-add>
        <label for="pantry-input" class="visually-hidden"><?= t('p.add') ?></label>
        <input class="form-control" id="pantry-input" list="pantry-keys" autocomplete="off" maxlength="40" <?= t_attr('placeholder', 'p.addph') ?>>
        <datalist id="pantry-keys"></datalist>
        <button class="btn btn-ink" type="submit"><?= icon('plus') ?><?= t('p.addbtn') ?></button>
      </form>
      <p class="pantry-pickers">
        <button type="button" class="btn btn-outline-ink btn-sm" data-pantry-picker><?= icon('plus') ?><span><?= t('p.picker') ?></span></button>
        <a class="btn btn-quiet btn-sm" href="<?= e(url('scan.php')) ?>"><?= icon('camera') ?><span><?= t('sc.title') ?></span></a>
      </p>
      <ul class="chip-list" data-pantry-have aria-live="polite"></ul>
      <p class="hint" data-pantry-none><?= t('p.common') ?>:</p>
      <div class="pick-grid" data-pantry-common>
        <?php foreach ($common as $k): ?>
          <button type="button" class="pick" data-pick="<?= e($k) ?>" aria-pressed="false"><?= bi($k, ingredient_hi_safe($k)) ?></button>
        <?php endforeach; ?>
      </div>
      <label class="check pantry-opt"><input class="form-check-input" type="checkbox" data-pantry-basics checked> <span><?= t('p.basics') ?></span></label>
      <label class="check pantry-opt"><input class="form-check-input" type="checkbox" data-pantry-veg> <span><?= t('p.veg') ?></span></label>
      <div class="pantry-btns">
        <button type="button" class="btn btn-outline-ink btn-sm" data-pantry-kitchen><?= icon('jar') ?><span><?= t('k.usekitchen') ?></span></button>
        <button type="button" class="btn btn-quiet btn-sm" data-pantry-clear><?= t('p.clear') ?></button>
      </div>
      <a class="btn btn-chilli pantry-jump" href="#pantry-results" data-pantry-jump hidden></a>

      <section class="ai-panel" <?= ai_attrs('fridge') ?> aria-labelledby="ai-fridge-title">
        <p class="hint"><?= t('ai.badge') ?></p>
        <h3 id="ai-fridge-title"><?= t('ai.fridge.title') ?></h3>
        <p><?= t('ai.fridge.lede') ?></p>
        <div class="ai-row">
          <button type="button" class="btn btn-outline-ink" data-ai-enable="scan"><?= t('ai.enable') ?></button>
          <label class="btn btn-ink" data-ai-use hidden><input type="file" accept="image/*" capture="environment" class="visually-hidden" data-ai-photo><?= t('ai.fridge.photo') ?></label>
          <label class="btn btn-outline-ink" data-ai-use hidden><input type="file" accept="image/*" class="visually-hidden" data-ai-photo><?= t('ai.fridge.pick') ?></label>
        </div>
        <div data-ai-progress hidden><div class="ai-progress"><span></span></div><button type="button" class="btn btn-sm btn-quiet" data-ai-cancel><?= t('ai.cancel') ?></button></div>
        <p class="ai-status" data-ai-status aria-live="polite"></p>
        <img class="ai-photo" data-ai-preview hidden <?= t_attr('alt', 'ai.fridge.yourphoto') ?>>
        <form data-ai-confirm hidden>
          <ul class="ai-found" data-ai-found></ul>
          <p class="hint" data-ai-also></p>
          <div class="ai-row">
            <button type="submit" class="btn btn-ink btn-sm"><?= t('ai.fridge.add') ?></button>
            <button type="button" class="btn btn-quiet btn-sm" data-ai-discard><?= t('ai.fridge.discard') ?></button>
          </div>
        </form>
        <p class="hint"><a href="<?= e(url('ai.php')) ?>"><?= t('ai.settings') ?></a></p>
      </section>
    </section>

    <section class="pantry-results" id="pantry-results" aria-labelledby="res-title">
      <h2 id="res-title" class="visually-hidden"><?= t('p.matching') ?></h2>
      <p class="results-count" data-pantry-count aria-live="polite"><?= t('p.loading') ?></p>
      <ol class="match-list" data-pantry-results></ol>
      <noscript><p class="note">The pantry matcher runs in your browser and needs JavaScript.</p></noscript>
    </section>
  </div>
</main>
<?php render_footer();
