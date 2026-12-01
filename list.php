<?php
declare(strict_types=1);
require __DIR__ . '/includes/bootstrap.php';
require __DIR__ . '/includes/layout.php';

render_header('Shopping list', ['active' => 'list', 'scripts' => ['list.js'], 'noindex' => true]);
?>
<main id="main" class="wrap list-page">
  <section class="intro intro-row">
    <div>
      <h1>Shopping list</h1>
      <p class="lede">Everything you ticked, with matching items merged. Tap a store to search it there.</p>
    </div>
    <div class="list-tools" data-list-tools hidden>
      <a class="btn btn-whatsapp" data-share href="https://wa.me/" target="_blank" rel="noopener noreferrer"><?= icon('whatsapp') ?>Share on WhatsApp</a>
      <button type="button" class="btn btn-outline-ink" data-print><?= icon('print') ?>Print</button>
    </div>
  </section>

  <div data-list-root>
    <noscript><p class="note">Your shopping list is saved in this browser and needs JavaScript to show.</p></noscript>
  </div>

  <template id="tpl-empty">
    <div class="empty">
      <?= icon('basket', 'empty-icon') ?>
      <h2>Your list is empty</h2>
      <p>Open a recipe and tick the ingredients you need, or add the whole recipe at once.</p>
      <a class="btn btn-ink" href="<?= e(url('index.php')) ?>">Browse recipes</a>
    </div>
  </template>
</main>
<?php render_footer();
