<?php
declare(strict_types=1);
require __DIR__ . '/includes/bootstrap.php';
require __DIR__ . '/includes/repo.php';
require __DIR__ . '/includes/layout.php';

$pdo = db_or_fail();
$slug = is_string($_GET['r'] ?? null) ? $_GET['r'] : '';
$r = preg_match('/^[a-z0-9-]{1,120}$/', $slug) ? find_recipe_by_slug($pdo, $slug) : null;
if (!$r) {
    fail_page(404, 'Recipe not found', 'That recipe may have been renamed or removed. Have a look through the full collection instead.');
}
$total = (int)$r['prep_minutes'] + (int)$r['cook_minutes'];
$servings = (int)$r['servings'];

render_header($r['title'], [
    'active' => 'recipes',
    'description' => $r['description'],
    'scripts' => ['recipe.js'],
]);
?>
<main id="main" class="wrap recipe" data-recipe-page>
  <script type="application/json" id="recipe-data"><?= recipe_client_json($r) ?></script>
  <p class="crumb"><a href="<?= e(url('index.php')) ?>"><?= icon('left') ?>All recipes</a></p>

  <article>
    <header class="recipe-head">
      <div class="recipe-art"><?= dish_art($r, 'hero') ?></div>
      <div class="recipe-intro">
        <p class="recipe-tags">
          <?= diet_mark($r['diet']) ?>
          <a href="<?= e(url('index.php', ['region' => $r['region']])) ?>"><?= e($r['region']) ?> India</a>
          <span aria-hidden="true">·</span>
          <a href="<?= e(url('index.php', ['category' => $r['category']])) ?>"><?= e(CATEGORIES[$r['category']] ?? $r['category']) ?></a>
        </p>
        <h1><?= e($r['title']) ?></h1>
        <p class="lede"><?= e($r['description']) ?></p>
        <dl class="facts">
          <div><dt>Prep</dt><dd><?= e(format_minutes((int)$r['prep_minutes'])) ?></dd></div>
          <div><dt>Cook</dt><dd><?= e((int)$r['cook_minutes'] ? format_minutes((int)$r['cook_minutes']) : 'No cooking') ?></dd></div>
          <div><dt>Total</dt><dd><?= e(format_minutes($total)) ?></dd></div>
          <div><dt>Serves</dt><dd data-serves-label><?= $servings ?></dd></div>
        </dl>
        <div class="recipe-actions">
          <a class="btn btn-chilli btn-lg" data-cook-link href="<?= e(url('cook.php', ['r' => $r['slug'], 'servings' => $servings])) ?>"><?= icon('play') ?>Start cooking</a>
          <button type="button" class="btn btn-outline-ink" data-save="<?= (int)$r['id'] ?>" aria-pressed="false"><?= icon('heart') ?><span data-save-label>Save</span></button>
        </div>
        <?php if (!empty($r['advance_prep'])): ?>
          <p class="callout"><?= icon('clock') ?><span><strong>Plan ahead.</strong> <?= e($r['advance_prep']) ?></span></p>
        <?php endif; ?>
      </div>
    </header>

    <div class="recipe-body">
      <section class="panel ingredients" aria-labelledby="ing-title">
        <div class="panel-head">
          <h2 id="ing-title">Ingredients</h2>
          <div class="scaler" role="group" aria-label="Servings">
            <button type="button" class="step-btn" data-scale="-1" aria-label="Fewer servings"><?= icon('minus') ?></button>
            <output class="scaler-out" data-servings aria-live="polite"><span data-servings-num><?= $servings ?></span> <span class="scaler-unit">servings</span></output>
            <button type="button" class="step-btn" data-scale="1" aria-label="More servings"><?= icon('plus') ?></button>
          </div>
        </div>
        <p class="hint">Tick what you need to buy and it goes straight to your shopping list.</p>
        <ul class="ing-list">
          <?php foreach ($r['ingredients'] as $i):
              $qtyText = trim(format_qty($i['quantity']) . ' ' . unit_label($i['unit'], $i['quantity']));
              $links = store_links($i['search']); ?>
            <li class="ing" data-ing="<?= (int)$i['id'] ?>">
              <input class="form-check-input ing-tick" type="checkbox" id="ing-<?= (int)$i['id'] ?>" data-list-toggle="<?= (int)$i['id'] ?>">
              <label class="ing-label" for="ing-<?= (int)$i['id'] ?>">
                <span class="ing-qty" data-qty-for="<?= (int)$i['id'] ?>"><?= $qtyText === '' ? 'to taste' : e($qtyText) ?></span>
                <span class="ing-name"><?= e($i['name']) ?><?php if ($i['note'] !== ''): ?><span class="ing-note">, <?= e($i['note']) ?></span><?php endif; ?></span>
              </label>
              <details class="buy">
                <summary aria-label="Buy <?= e($i['name']) ?> online"><?= icon('basket') ?><span>Buy</span></summary>
                <ul class="buy-menu">
                  <?php foreach ($links as $key => $l): ?>
                    <li><a href="<?= e($l['url']) ?>" target="_blank" rel="noopener noreferrer" class="store store-<?= e($key) ?>"><?= e($l['name']) ?><?= icon('external') ?></a></li>
                  <?php endforeach; ?>
                </ul>
              </details>
            </li>
          <?php endforeach; ?>
        </ul>
        <div class="panel-foot">
          <button type="button" class="btn btn-ink" data-add-all><?= icon('basket') ?>Add all to list</button>
          <a class="btn btn-quiet" href="<?= e(url('list.php')) ?>">Open list</a>
        </div>
      </section>

      <section class="method" aria-labelledby="method-title">
        <h2 id="method-title">Method</h2>
        <ol class="steps">
          <?php foreach ($r['steps'] as $n => $s): ?>
            <li>
              <p><?= e($s['instruction']) ?></p>
              <?php if ($s['timer_seconds']): ?><p class="step-timer"><?= icon('timer') ?>About <?= e(format_minutes(max(1, intdiv((int)$s['timer_seconds'], 60)))) ?></p><?php endif; ?>
            </li>
          <?php endforeach; ?>
        </ol>
        <?php if (!empty($r['serving_tips'])): ?>
          <div class="serve">
            <h3>To serve</h3>
            <p><?= e($r['serving_tips']) ?></p>
          </div>
        <?php endif; ?>
        <p><a class="btn btn-chilli" data-cook-link href="<?= e(url('cook.php', ['r' => $r['slug'], 'servings' => $servings])) ?>"><?= icon('play') ?>Cook this step by step</a></p>
      </section>
    </div>
  </article>
</main>
<?php render_footer();
