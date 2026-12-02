<?php
declare(strict_types=1);
require __DIR__ . '/includes/bootstrap.php';
require __DIR__ . '/includes/layout.php';

render_header('Shopping list', ['active' => 'list', 'scripts' => ['list.js'], 'noindex' => true, 'i18n' => ['l.', 'r.buy', 'buy.', 'x.', 'toast.', 'save.']]);
?>
<main id="main" class="wrap list-page">
  <section class="intro intro-row">
    <div>
      <h1><?= t('l.title') ?></h1>
      <p class="lede"><?= t('l.lede') ?></p>
    </div>
    <div class="list-tools" data-list-tools hidden>
      <a class="btn btn-whatsapp" data-share href="https://wa.me/" target="_blank" rel="noopener noreferrer"><?= icon('whatsapp') ?><?= t('l.share') ?></a>
      <button type="button" class="btn btn-outline-ink" data-print><?= icon('print') ?><?= t('l.print') ?></button>
    </div>
  </section>

  <div data-list-root>
    <noscript><p class="note">Your shopping list is saved in this browser and needs JavaScript to show.</p></noscript>
  </div>

  <template id="tpl-empty">
    <div class="empty">
      <?= icon('basket', 'empty-icon') ?>
      <h2><?= t('l.empty') ?></h2>
      <p><?= t('l.emptytext') ?></p>
      <a class="btn btn-ink" href="<?= e(url('')) ?>"><?= t('l.browse') ?></a> <a class="btn btn-quiet" href="<?= e(url('planner.php')) ?>"><?= t('l.plan') ?></a>
    </div>
  </template>
</main>
<?php render_footer();
