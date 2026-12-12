<?php
// Kitchen (रसोई भंडार): what is in the kitchen, with amounts. Everything runs in the browser (assets/js/kitchen.js +
// inventory.js) and is kept in localStorage on this device; the page itself is static.
declare(strict_types=1);
require __DIR__ . '/includes/bootstrap.php';
require __DIR__ . '/includes/layout.php';

render_header('Kitchen inventory', [
    'active' => 'kitchen',
    'scripts' => ['kitchen.js', 'produce.js', 'inventory.js', 'ai-core.js', 'ai.js'],
    'canonical' => url('inventory.php'),
    'noindex' => true,
    'description' => 'Your kitchen stock on this device: add by typing or speaking ("1kg gobi, 2 litre doodh"), and Rasoi takes ingredients out when you cook.',
    'i18n' => ['k.', 'ai.', 'nav.', 'pk.', 'loc.', 'kv.'],
]);
?>
<main id="main" class="wrap kitchen" data-kitchen data-api="<?= e(url('api.php', ['v' => 'recipes'])) ?>" data-list-url="<?= e(url('list.php')) ?>" data-home="<?= e(url('')) ?>">
  <section class="intro intro-tight intro-row">
    <div>
      <h1><?= t('k.title') ?></h1>
      <p class="lede"><?= t('k.lede') ?></p>
    </div>
    <?php // v3.8: one primary action on this screen (add what you bought); the other ways in sit in this ⋯ menu ?>
    <?= menu_open('k.tools', 'page-more') ?>
      <a class="menu-item" href="<?= e(url('scan.php')) ?>" data-scan-link><?= icon('camera') ?><span><?= t('sc.title') ?></span></a>
      <button type="button" class="menu-item" data-ks-pick><?= icon('plus') ?><span><?= t('kv.pick') ?></span></button>
      <a class="menu-item" href="<?= e(url('index.php', ['cook' => 'now'])) ?>" data-ks-cancook><?= icon('pot') ?><span><?= t('k.cancooknow') ?></span></a>
      <a class="menu-item" href="<?= e(url('pantry.php')) ?>"><?= icon('jar') ?><span><?= t('k.cancook') ?></span></a>
    <?= menu_close() ?>
  </section>

  <div class="kitchen-layout">
    <section class="panel kq" aria-labelledby="kq-title">
      <h2 id="kq-title" class="visually-hidden"><?= t('k.quick') ?></h2>
      <form class="kq-form" data-kq-form novalidate>
        <label for="kq-input" class="kq-label"><?= t('k.quicklabel') ?></label>
        <textarea class="form-control kq-input" id="kq-input" rows="3" maxlength="1500" autocomplete="off" autocapitalize="off" spellcheck="false" data-kq-input <?= t_attr('placeholder', 'k.quickph') ?> aria-describedby="kq-hint"></textarea>
        <div class="kq-actions">
          <button type="submit" class="btn btn-chilli"><?= icon('check') ?><span><?= t('k.read') ?></span></button>
          <span class="kq-voice" data-kq-voice hidden>
            <button type="button" class="btn btn-outline-ink kq-mic" data-kq-mic aria-pressed="false"><?= icon('mic') ?><span data-kq-mic-label><?= t('k.mic') ?></span></button>
            <label class="visually-hidden" for="kq-lang"><?= t('k.speechlang') ?></label>
            <select class="form-select kq-lang" id="kq-lang" data-kq-lang>
              <option value="en-IN">English</option>
              <option value="hi-IN" lang="hi">हिंदी</option>
            </select>
          </span>
        </div>
        <p class="ai-status" data-kq-status aria-live="polite"></p>
        <p class="hint kq-note" data-kq-nomic hidden><?= t('k.nomic') ?></p>
        <?= fold_open(t('k.howto'), 'data-fold="howto"') ?><p class="hint" id="kq-hint"><?= t('k.quickhint') ?></p><p class="hint kq-note" data-kq-note hidden><?= t('k.chromenote') ?></p><?= fold_close() ?>
      </form>

      <div class="ai-panel kq-whistle" <?= ai_attrs('dictate') ?>>
        <p class="hint"><?= t('k.whistle') ?></p>
        <button type="button" class="btn btn-sm btn-outline-ink" data-dictate-ptt aria-pressed="false"><?= icon('mic') ?><span><?= t('k.whistlehold') ?></span></button>
        <p class="ai-status" data-ai-status aria-live="polite"></p>
      </div>

      <form class="kq-preview" data-kq-preview hidden novalidate>
        <h3 class="kq-preview-title"><?= t('k.preview') ?></h3>
        <ul class="kq-rows" data-kq-rows></ul>
        <p class="kq-error" data-kq-error role="alert" hidden></p>
        <div class="kq-actions">
          <button type="submit" class="btn btn-chilli" data-kq-add></button>
          <button type="button" class="btn btn-quiet" data-kq-discard><?= t('k.discard') ?></button>
        </div>
      </form>
    </section>

    <section class="kitchen-stock" aria-labelledby="ks-title">
      <div class="ks-head">
        <h2 id="ks-title" class="panel-title"><?= t('k.stock') ?> <span class="ks-count" data-ks-count></span></h2>
      </div>
      <ol class="steps3" data-ks-steps hidden <?= t_attr('aria-label', 'k.steps') ?>>
        <li><b><?= t('k.step1') ?></b><span><?= t('k.step1t') ?></span></li>
        <li><b><?= t('k.step2') ?></b><span><?= t('k.step2t') ?></span></li>
        <li><b><?= t('k.step3') ?></b><span><?= t('k.step3t') ?></span></li>
      </ol>
      <div class="ks-tools" data-ks-tools>
        <label class="visually-hidden" for="ks-search"><?= t('k.search') ?></label>
        <input class="form-control" type="search" id="ks-search" data-ks-search maxlength="40" autocomplete="off" <?= t_attr('placeholder', 'k.search') ?>>
        <label class="visually-hidden" for="ks-sort"><?= t('k.sort') ?></label>
        <select class="form-select" id="ks-sort" data-ks-sort>
          <option value="name" data-text-hi="<?= e(tr('k.sort.name', 'hi')) ?>"><?= e(tr('k.sort.name')) ?></option>
          <option value="expiry" data-text-hi="<?= e(tr('kv.sort.expiry', 'hi')) ?>"><?= e(tr('kv.sort.expiry')) ?></option>
          <option value="recent" data-text-hi="<?= e(tr('k.sort.recent', 'hi')) ?>"><?= e(tr('k.sort.recent')) ?></option>
          <option value="low" data-text-hi="<?= e(tr('k.sort.low', 'hi')) ?>"><?= e(tr('k.sort.low')) ?></option>
        </select>
      </div>

      <section class="ks-soon" data-ks-soon hidden aria-labelledby="ks-soon-title">
        <h3 id="ks-soon-title"><?= t('kv.soon') ?></h3>
        <ul class="ks-soonlist" data-ks-soonlist></ul>
        <p class="hint ks-soon-rec-title" data-ks-soonrec-title hidden><?= t('kv.soonrec') ?></p>
        <ul class="ks-soonrec" data-ks-soonrec></ul>
      </section>

      <section class="ks-low" data-ks-low hidden aria-labelledby="ks-low-title">
        <h3 id="ks-low-title"><?= t('kv.restock') ?></h3>
        <ul class="ks-list" data-ks-lowlist></ul>
        <button type="button" class="btn btn-sm btn-outline-ink" data-ks-lowadd><?= icon('basket') ?><span><?= t('k.lowlist') ?></span></button>
      </section>

      <div class="ks-locs" role="group" data-ks-locs <?= t_attr('aria-label', 'kv.where') ?>>
        <button type="button" class="lchip" data-ks-loc="" aria-pressed="true"><?= t('kv.all') ?> <span data-ks-loccount></span></button>
        <button type="button" class="lchip" data-ks-loc="fridge" aria-pressed="false"><?= t('loc.fridge') ?> <span data-ks-loccount></span></button>
        <button type="button" class="lchip" data-ks-loc="freezer" aria-pressed="false"><?= t('loc.freezer') ?> <span data-ks-loccount></span></button>
        <button type="button" class="lchip" data-ks-loc="pantry" aria-pressed="false"><?= t('loc.pantry') ?> <span data-ks-loccount></span></button>
      </div>
      <div class="ks-selectbar">
        <button type="button" class="btn btn-sm btn-quiet" data-ks-select aria-pressed="false"><?= t('kv.select') ?></button>
      </div>

      <ul class="ks-list" data-ks-list aria-live="polite"></ul>
      <div class="ks-bulk" data-ks-bulk hidden role="toolbar" <?= t_attr('aria-label', 'kv.bulk') ?>>
        <span class="ks-bulk-n" data-ks-bulkn aria-live="polite"></span>
        <label class="visually-hidden" for="ks-move"><?= t('kv.move') ?></label>
        <select class="form-select form-select-sm" id="ks-move" data-ks-move>
          <option value="" data-text-hi="<?= e(tr('kv.move', 'hi')) ?>"><?= e(tr('kv.move')) ?></option>
          <option value="fridge" data-text-hi="<?= e(tr('loc.fridge', 'hi')) ?>"><?= e(tr('loc.fridge')) ?></option>
          <option value="freezer" data-text-hi="<?= e(tr('loc.freezer', 'hi')) ?>"><?= e(tr('loc.freezer')) ?></option>
          <option value="pantry" data-text-hi="<?= e(tr('loc.pantry', 'hi')) ?>"><?= e(tr('loc.pantry')) ?></option>
        </select>
        <button type="button" class="btn btn-sm btn-outline-ink" data-ks-bulklist><?= t('kv.tolist') ?></button>
        <button type="button" class="btn btn-sm btn-outline-ink" data-ks-bulkused><?= t('kv.usedup') ?></button>
        <button type="button" class="btn btn-sm btn-danger-quiet" data-ks-bulkdel><?= icon('trash') ?><span><?= t('kv.delete') ?></span></button>
      </div>
      <p class="note ks-empty" data-ks-empty hidden><?= t('k.empty') ?></p>
      <noscript><p class="note">The kitchen runs in your browser and needs JavaScript.</p></noscript>

      <label class="check pantry-opt"><input class="form-check-input" type="checkbox" data-ks-basics> <span><?= t('k.basics') ?></span></label>

      <?= fold_open(t('k.records'), 'data-fold="records"') ?>
      <section class="ks-history" aria-labelledby="kh-title">
        <h3 id="kh-title"><?= t('k.history') ?></h3>
        <ul class="kh-list" data-kh-list></ul>
        <p class="hint" data-kh-empty><?= t('k.nohistory') ?></p>
      </section>

      <details class="ks-events" data-kev>
        <summary><h3 class="kev-title"><?= t('kv.history') ?></h3></summary>
        <button type="button" class="btn btn-sm btn-outline-ink" data-kev-undo hidden><?= t('kv.undolast') ?></button>
        <ul class="kev-list" data-kev-list></ul>
        <p class="hint" data-kev-empty><?= t('kv.nohistory') ?></p>
      </details>

      <section class="ks-backup" aria-labelledby="kb-title">
        <h3 id="kb-title"><?= t('k.backup') ?></h3>
        <p class="hint"><?= t('k.privacy') ?></p>
        <div class="kq-actions">
          <button type="button" class="btn btn-sm btn-outline-ink" data-kb-export><?= t('k.export') ?></button>
          <label class="btn btn-sm btn-outline-ink"><input type="file" accept="application/json,.json" class="visually-hidden" data-kb-import><?= t('k.import') ?></label>
          <button type="button" class="btn btn-sm btn-danger-quiet" data-kb-clear><?= t('k.clear') ?></button>
        </div>
      </section>
      <?= fold_close() ?>
    </section>
  </div>
</main>
<template data-kicons><?= icon('plus') ?><?= icon('minus') ?><?= icon('edit') ?><?= icon('trash') ?><?= icon('close') ?></template>
<?php render_footer();
