<?php
declare(strict_types=1);
require __DIR__ . '/includes/bootstrap.php';
require __DIR__ . '/includes/repo.php';
require __DIR__ . '/includes/layout.php';

$pdo = db_or_fail();
$slug = is_string($_GET['r'] ?? null) ? $_GET['r'] : '';
$r = preg_match('/^[a-z0-9-]{1,120}$/', $slug) ? find_recipe_by_slug($pdo, $slug) : null;
if (!$r) {
    fail_page(404, 'Recipe not found', 'We could not find that recipe to cook. Pick one from the collection.');
}
$base = (int)$r['servings'];
$servings = filter_var($_GET['servings'] ?? $base, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 50]]) ?: $base;
$steps = $r['steps'];
$count = count($steps);
$back = recipe_url($r['slug']);

render_header('Cooking: ' . $r['title'], ['body' => 'cook-body', 'bare' => true, 'scripts' => ['cook.js'], 'noindex' => true]);
?>
<div class="cook" data-cook data-total="<?= $count + 2 ?>">
<?php if (is_static_site()): // Static edition: assets/js/static.js rescales the checklist from ?servings= ?>
  <script type="application/json" id="recipe-data"><?= recipe_client_json($r) ?></script>
<?php endif; ?>
  <header class="cook-bar">
    <a class="icon-btn" href="<?= e($back) ?>" aria-label="Leave cook mode"><?= icon('close') ?></a>
    <div class="cook-bar-title">
      <p class="cook-dish"><?= e($r['title']) ?></p>
      <p class="cook-pos" data-cook-pos aria-live="polite">Get ready</p>
    </div>
    <span class="cook-timers" data-running-timers hidden></span>
  </header>
  <div class="cook-progress" role="progressbar" aria-label="Recipe progress" aria-valuemin="0" aria-valuemax="<?= $count ?>" aria-valuenow="0" data-progress><span data-progress-fill></span></div>

  <main id="main" class="cook-stage">
    <section class="cook-screen" data-screen="0" aria-labelledby="s0-title">
      <h1 id="s0-title" class="cook-heading">Get everything ready</h1>
      <p class="cook-sub">For <?= (int)$servings ?> <?= $servings === 1 ? 'serving' : 'servings' ?>. Tick things off as you lay them out.</p>
      <?php if (!empty($r['advance_prep'])): ?><p class="callout"><?= icon('clock') ?><span><strong>Plan ahead.</strong> <?= e($r['advance_prep']) ?></span></p><?php endif; ?>
      <ul class="mise">
        <?php foreach ($r['ingredients'] as $i):
            $q = scale_qty($i['quantity'], $base, $servings);
            $qt = trim(format_qty($q) . ' ' . unit_label($i['unit'], $q)); ?>
          <li><label><input type="checkbox" class="form-check-input"> <span class="ing-qty"><?= $qt === '' ? 'to taste' : e($qt) ?></span> <span><?= e($i['name']) ?><?php if ($i['note'] !== ''): ?><span class="ing-note">, <?= e($i['note']) ?></span><?php endif; ?></span></label></li>
        <?php endforeach; ?>
      </ul>
    </section>

    <?php foreach ($steps as $n => $s): $num = $n + 1; ?>
      <section class="cook-screen" data-screen="<?= $num ?>" aria-labelledby="s<?= $num ?>-title">
        <h2 id="s<?= $num ?>-title" class="cook-step-num">Step <?= $num ?> <span>of <?= $count ?></span></h2>
        <p class="cook-text"><?= e($s['instruction']) ?></p>
        <?php if ($s['timer_seconds']): $sec = (int)$s['timer_seconds']; ?>
          <div class="timer" data-timer="<?= $sec ?>" data-step="<?= $num ?>">
            <p class="timer-face"><?= icon('timer') ?><span class="timer-read" data-timer-read><?= sprintf('%d:%02d', intdiv($sec, 60), $sec % 60) ?></span></p>
            <div class="timer-ctrl">
              <button type="button" class="btn btn-ink" data-timer-toggle>Start timer</button>
              <button type="button" class="btn btn-quiet" data-timer-reset>Reset</button>
            </div>
            <p class="timer-done" data-timer-done hidden role="status">Time's up. Check the pan.</p>
          </div>
        <?php endif; ?>
      </section>
    <?php endforeach; ?>

    <section class="cook-screen cook-finish" data-screen="<?= $count + 1 ?>" aria-labelledby="fin-title">
      <div class="finish-art"><?= dish_art($r, 'hero') ?></div>
      <h2 id="fin-title" class="cook-heading">Finished! Your <?= e($r['title']) ?> is ready.</h2>
      <?php if (!empty($r['serving_tips'])): ?>
        <div class="serve"><h3>Plating &amp; serving</h3><p><?= e($r['serving_tips']) ?></p></div>
      <?php endif; ?>
      <div class="finish-actions">
        <button type="button" class="btn btn-outline-ink" data-save="<?= (int)$r['id'] ?>" aria-pressed="false"><?= icon('heart') ?><span data-save-label>Save</span></button>
        <a class="btn btn-ink" href="<?= e($back) ?>">Back to recipe</a>
        <a class="btn btn-quiet" href="<?= e(url('')) ?>">Find the next dish</a>
      </div>
    </section>
  </main>

  <nav class="cook-nav" aria-label="Steps">
    <button type="button" class="btn btn-outline-ink cook-prev" data-cook-prev disabled><?= icon('left') ?>Back</button>
    <button type="button" class="btn btn-chilli cook-next" data-cook-next>Start<?= icon('right') ?></button>
  </nav>
</div>
<?php render_footer();
