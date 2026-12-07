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

render_header('Cooking: ' . $r['title'], ['body' => 'cook-body', 'bare' => true, 'scripts' => ['cook.js', 'cooked.js', 'ai-core.js', 'ai.js'], 'noindex' => true, 'i18n' => ['c.', 'ai.', 'k.']]);
?>
<div class="cook" data-cook data-total="<?= $count + 2 ?>">
  <script type="application/json" id="recipe-data"><?= recipe_client_json($r) ?></script>
  <header class="cook-bar">
    <a class="icon-btn" href="<?= e($back) ?>" <?= t_attr('aria-label', 'c.leave') ?>><?= icon('close') ?></a>
    <div class="cook-bar-title">
      <p class="cook-dish"><?= bi($r['title'], $r['title_hi'] ?? null) ?></p>
      <p class="cook-pos" data-cook-pos aria-live="polite"><?= e(tr('c.ready')) ?></p>
    </div>
    <div class="cook-timers" data-running-timers hidden></div>
    <p class="visually-hidden" data-timer-live aria-live="assertive" aria-atomic="true"></p>
  </header>
  <div class="cook-progress" role="progressbar" <?= t_attr('aria-label', 'c.progress') ?> aria-valuemin="0" aria-valuemax="<?= $count ?>" aria-valuenow="0" data-progress><span data-progress-fill></span></div>
  <div class="voice-bar" <?= ai_attrs('voice') ?> role="group" <?= t_attr('aria-label', 'ai.voice.title') ?>>
    <button type="button" class="btn btn-sm btn-outline-ink" data-voice-read aria-pressed="false"><?= t('ai.voice.read') ?></button>
    <button type="button" class="btn btn-sm btn-outline-ink" data-ai-enable="whistle" data-ai-label="ai.enablevoice"><?= t('ai.enablevoice') ?></button>
    <button type="button" class="btn btn-sm btn-outline-ink" data-voice-ptt aria-pressed="false" hidden><?= t('ai.voice.ptt') ?></button>
    <button type="button" class="btn btn-sm btn-outline-ink" data-voice-listen aria-pressed="false" hidden><?= t('ai.voice.listen') ?></button>
    <span data-ai-progress hidden><span class="ai-progress"><span></span></span><button type="button" class="btn btn-sm btn-quiet" data-ai-cancel><?= t('ai.cancel') ?></button></span>
    <p class="ai-status" data-ai-status aria-live="polite"></p>
    <p class="ai-status voice-heard" data-voice-heard aria-live="polite"></p>
    <p class="hint"><?= t('ai.voice.english') ?> <a href="<?= e(url('ai.php')) ?>"><?= t('ai.settings') ?></a></p>
  </div>

  <main id="main" class="cook-stage">
    <section class="cook-screen" data-screen="0" aria-labelledby="s0-title">
      <h1 id="s0-title" class="cook-heading"><?= t('c.readyh') ?></h1>
      <p class="cook-sub"><?= bi('For ', 'इतने लोगों के लिए: ') ?><span data-cook-servings><?= (int)$servings ?></span><?= bi(' servings. Tick things off as you lay them out.', '। जो चीज़ें रख लें, उन पर टिक करें।') ?></p>
      <?php if (!empty($r['advance_prep'])): ?><p class="callout"><?= icon('clock') ?><span><strong><?= t('r.ahead') ?></strong> <span><?= bi($r['advance_prep'], $r['advance_prep_hi'] ?? null) ?></span></span></p><?php endif; ?>
      <ul class="mise">
        <?php foreach ($r['ingredients'] as $i):
            [$q, $u] = scale_ingredient($i['quantity'], $i['unit'], $i['name'], $base, $servings); ?>
          <li><label><input type="checkbox" class="form-check-input"> <span class="ing-qty" data-mise-qty><?= qty_bi($q, (string)$u) ?></span> <span><?= bi($i['name'], $i['name_hi'] ?? null) ?><?php if ($i['note'] !== ''): ?><span class="ing-note">, <?= bi($i['note'], $i['note_hi'] ?? null) ?></span><?php endif; ?></span></label></li>
        <?php endforeach; ?>
      </ul>
    </section>

    <?php foreach ($steps as $n => $s): $num = $n + 1; ?>
      <section class="cook-screen" data-screen="<?= $num ?>" aria-labelledby="s<?= $num ?>-title">
         <h2 id="s<?= $num ?>-title" class="cook-step-num"><?= t('c.stepn') ?> <?= $num ?> <span><?= t('c.of') ?> <?= $count ?></span></h2>
        <p class="cook-text" data-step-text="<?= (int)$n ?>"><?= bi(scale_text($s['instruction'], $base, $servings), ($s['instruction_hi'] ?? '') !== '' ? scale_text($s['instruction_hi'], $base, $servings) : null) ?></p>
        <?php if ($s['timer_seconds']): $sec = (int)$s['timer_seconds']; ?>
          <div class="timer" data-timer="<?= $sec ?>" data-step="<?= $num ?>">
            <p class="timer-face"><?= icon('timer') ?><span class="timer-read" data-timer-read><?= sprintf('%d:%02d', intdiv($sec, 60), $sec % 60) ?></span></p>
            <div class="timer-ctrl">
              <button type="button" class="btn btn-ink" data-timer-toggle><?= e(tr('c.tstart')) ?></button>
              <button type="button" class="btn btn-quiet" data-timer-reset><?= t('c.treset') ?></button>
            </div>
            <p class="timer-done" data-timer-done hidden><?= t('c.tdone') ?></p>
          </div>
        <?php endif; ?>
      </section>
    <?php endforeach; ?>

    <section class="cook-screen cook-finish" data-screen="<?= $count + 1 ?>" aria-labelledby="fin-title">
      <div class="finish-art"><?= ($fp = recipe_photo($r['slug'])) ? photo_img($fp, $r['title'], 'finish') : dish_art($r, 'hero') ?></div>
      <h2 id="fin-title" class="cook-heading"><?= bi(str_replace('{1}', $r['title'], tr('c.done')), str_replace('{1}', (string)($r['title_hi'] ?: $r['title']), tr('c.done', 'hi'))) ?></h2>
      <?php if (!empty($r['serving_tips'])): ?>
        <div class="serve"><h3><?= t('c.plating') ?></h3><p><?= bi($r['serving_tips'], $r['serving_tips_hi'] ?? null) ?></p></div>
      <?php endif; ?>
      <div class="finish-actions">
        <button type="button" class="btn btn-outline-ink" data-save="<?= (int)$r['id'] ?>" data-warm="<?= e(recipe_url($r['slug']) . ' ' . cook_url($r['slug'], ['servings' => (int)$r['servings']])) ?>" aria-pressed="false"><?= icon('heart') ?><span data-save-label>Save</span></button>
        <button type="button" class="btn btn-chilli" data-cooked hidden><?= icon('check') ?><span><?= t('k.cooked') ?></span></button>
        <a class="btn btn-ink" href="<?= e($back) ?>"><?= t('c.backrecipe') ?></a>
        <a class="btn btn-quiet" href="<?= e(url('')) ?>"><?= t('c.nextdish') ?></a>
      </div>
      <?= kitchen_boot() ?>
    </section>
  </main>

  <nav class="cook-nav" <?= t_attr('aria-label', 'c.steps') ?>>
    <button type="button" class="btn btn-outline-ink cook-prev" data-cook-prev disabled><?= icon('left') ?><?= t('c.back') ?></button>
    <button type="button" class="btn btn-chilli cook-next" data-cook-next><span data-next-label><?= e(tr('c.start')) ?></span><?= icon('right') ?></button>
  </nav>
</div>
<?php render_footer();
