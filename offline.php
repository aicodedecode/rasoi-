<?php
// Fallback page the service worker shows when a page is not cached and the network is down.
declare(strict_types=1);
require __DIR__ . '/includes/bootstrap.php';
require __DIR__ . '/includes/layout.php';

render_header('Offline', ['noindex' => true]);
?>
<main id="main" class="page-narrow">
  <?= icon('pot', 'empty-icon') ?>
  <h1><?= t('offline.title') ?></h1>
  <p class="lede"><?= t('offline.text') ?></p>
  <ul class="offline-list" data-offline-list></ul>
  <p><a class="btn btn-ink" href="<?= e(url('list.php')) ?>"><?= t('nav.list') ?></a> <a class="btn btn-quiet" href="<?= e(url('planner.php')) ?>"><?= t('nav.planner') ?></a></p>
</main>
<?php render_footer();
