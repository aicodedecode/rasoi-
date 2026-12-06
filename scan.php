<?php
// Scan (सब्ज़ी स्कैन): photo of the fridge / sabzi basket -> a review grid you confirm -> Kitchen inventory or
// "What can I cook?". Detection is the optional on-device Smart Scan (assets/js/ai.js + scan-worker.js, opt-in, nothing uploaded);
// without it, or when it fails, the same review grid is filled from the manual picker (assets/js/produce.js).
// Everything runs in the browser (assets/js/scan.js); docs/SCAN.md explains the flow.
declare(strict_types=1);
require __DIR__ . '/includes/bootstrap.php';
require __DIR__ . '/includes/layout.php';

render_header('Scan your fridge', [
    'active' => 'kitchen',
    'scripts' => ['kitchen.js', 'produce.js', 'scan.js', 'ai-core.js', 'ai.js'],
    'canonical' => url('scan.php'),
    'noindex' => true,
    'description' => 'Take a photo of your fridge or sabzi basket, check what Rasoi found, and add it to your kitchen in one tap. Runs on your phone; nothing is uploaded.',
    'i18n' => ['sc.', 'pk.', 'k.', 'ai.', 'loc.'],
]);
?>
<main id="main" class="wrap scan" data-scan data-api="<?= e(url('api.php', ['v' => 'recipes'])) ?>" data-kitchen-url="<?= e(url('inventory.php')) ?>" data-pantry-url="<?= e(url('pantry.php')) ?>" data-cooknow-url="<?= e(url('index.php', ['cook' => 'now'])) ?>">
  <section class="intro intro-tight">
    <h1><?= icon('camera') ?> <?= t('sc.title') ?></h1>
    <p class="lede"><?= t('sc.lede') ?></p>
  </section>

  <section class="panel scan-start" aria-labelledby="sc-start-title">
    <h2 id="sc-start-title" class="visually-hidden"><?= t('sc.start') ?></h2>
    <div class="scan-btns">
      <label class="btn btn-chilli scan-cam"><input type="file" accept="image/*" capture="environment" class="visually-hidden" data-scan-photo="camera"><?= icon('camera') ?><span><?= t('sc.camera') ?></span></label>
      <label class="btn btn-outline-ink"><input type="file" accept="image/*" class="visually-hidden" data-scan-photo="gallery"><span><?= t('sc.gallery') ?></span></label>
      <button type="button" class="btn btn-outline-ink" data-scan-manual><span><?= t('sc.manual') ?></span></button>
    </div>
    <p class="scan-status" data-scan-status role="status" aria-live="polite"></p>
    <div class="scan-progress" data-scan-busy hidden><div class="ai-progress"><span></span></div><button type="button" class="btn btn-sm btn-quiet" data-scan-cancel><?= t('ai.cancel') ?></button></div>

    <div class="ai-panel scan-ai" <?= ai_attrs('scan') ?> aria-labelledby="sc-ai-title">
      <h3 id="sc-ai-title" class="scan-ai-title"><?= t('sc.aititle') ?></h3>
      <p class="hint" data-ai-needs><?= t('sc.aihint') ?></p>
      <p class="hint" data-ai-unsupported hidden><?= t('sc.aino') ?></p>
      <div class="ai-row" data-ai-needs>
        <button type="button" class="btn btn-sm btn-outline-ink" data-ai-enable="scan" data-ai-label="ai.enable"><?= t('ai.enable') ?></button>
      </div>
      <div data-ai-progress hidden><div class="ai-progress"><span></span></div><button type="button" class="btn btn-sm btn-quiet" data-ai-cancel><?= t('ai.cancel') ?></button></div>
      <p class="ai-status" data-ai-status aria-live="polite"></p>
    </div>
    <p class="hint scan-privacy"><?= t('sc.privacy') ?></p>
  </section>

  <section class="scan-review" data-scan-review hidden aria-labelledby="sc-review-title">
    <div class="scan-review-head">
      <img class="scan-photo" data-scan-preview alt="" hidden>
      <div>
        <h2 id="sc-review-title"><?= t('sc.review') ?></h2>
        <p class="hint" data-scan-sub><?= t('sc.reviewhint') ?></p>
      </div>
    </div>
    <ul class="scan-grid" data-scan-grid></ul>
    <p class="note scan-empty" data-scan-empty hidden><?= t('sc.empty') ?></p>
    <div class="scan-chips" data-scan-chips hidden>
      <p class="scan-chips-title" data-scan-chip-title><?= t('sc.unsure') ?></p>
      <div class="scan-chip-list" data-scan-chip-list></div>
    </div>
    <p class="scan-more-wrap"><button type="button" class="btn btn-outline-ink" data-scan-more><?= icon('plus') ?><span><?= t('sc.more') ?></span></button></p>
    <div class="scan-actions">
      <button type="button" class="btn btn-chilli" data-scan-add disabled></button>
      <button type="button" class="btn btn-ink" data-scan-recipes disabled><span><?= t('sc.recipes') ?></span></button>
    </div>
  </section>
</main>
<?php render_footer();
