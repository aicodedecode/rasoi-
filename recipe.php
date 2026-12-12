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
$total = recipe_total_minutes($r);   // prep + cook + soak/ferment/marinate (U1)
$passive = (int)($r['passive_minutes'] ?? 0);
$servings = (int)$r['servings'];
$tags = parse_tags($r['tags'] ?? '');
$nutri = recipe_nutrition($r['ingredients'], $servings);
$goals = recipe_goals($r, $nutri);
$goalMeta = health_goal_meta();
$medical = (bool)array_intersect(['diabetes', 'heart'], $goals);
$subs = tip_lines($r['substitutions'] ?? '');
$similar = similar_for($pdo, $r, 4);
$rating = rating_summary($pdo, (int)$r['id']);
$reviews = approved_reviews($pdo, (int)$r['id']);
$visitor = visitor_hash((string)($_SERVER['REMOTE_ADDR'] ?? ''), app_secret());
$token = review_token(app_secret(), (int)$r['id'], $visitor, time());
$notice = is_string($_GET['review'] ?? null) ? $_GET['review'] : '';
$canonical = recipe_url($r['slug']);
$photo = recipe_photo($r['slug']);
$videos = recipe_videos($r['slug']);   // v3.6: checked YouTube videos (tools/videos.json), loaded only when tapped

// ---- schema.org Recipe (JSON-LD) for rich results
$ld = [
    '@context' => 'https://schema.org',
    '@type' => 'Recipe',
    'name' => $r['title'],
    'alternateName' => $r['title_hi'] ?: null,
    'description' => $r['description'],
    'url' => absolute_url($canonical),
    'image' => $photo ? photo_absolute_urls($r['slug']) : [absolute_url(url('assets/img/og-card.png'))],
    'author' => ['@type' => 'Organization', 'name' => app_name()],
    'recipeCuisine' => trim('Indian' . (!empty($r['cuisine']) ? ', ' . $r['cuisine'] : '')),
    'recipeCategory' => CATEGORIES[$r['category']] ?? $r['category'],
    'keywords' => implode(', ', array_merge([$r['region'] . ' Indian'], array_map(static fn($t) => TAGS[$t], $tags))),
    'prepTime' => iso_duration((int)$r['prep_minutes']),
    'cookTime' => iso_duration((int)$r['cook_minutes']),
    'totalTime' => iso_duration($total),
    'recipeYield' => $servings . ' servings',
    'recipeIngredient' => array_map(static fn($i) => trim(trim(format_qty($i['quantity']) . ' ' . unit_label($i['unit'], $i['quantity'])) . ' ' . $i['name'] . ($i['note'] !== '' ? ', ' . $i['note'] : '')), $r['ingredients']),
    'recipeInstructions' => array_map(static fn($s) => ['@type' => 'HowToStep', 'text' => $s['instruction']], $r['steps']),
    'nutrition' => ['@type' => 'NutritionInformation', 'calories' => $nutri['kcal'] . ' kcal', 'proteinContent' => $nutri['protein'] . ' g',
                    'carbohydrateContent' => $nutri['carbs'] . ' g', 'fatContent' => $nutri['fat'] . ' g', 'fiberContent' => $nutri['fibre'] . ' g',
                    'saturatedFatContent' => $nutri['satfat'] . ' g', 'sodiumContent' => $nutri['sodium'] . ' mg', 'servingSize' => '1 serving (approximate)'],
];
$diets = array_filter([$r['diet'] === 'veg' ? 'https://schema.org/VegetarianDiet' : null, in_array('vegan', $tags, true) ? 'https://schema.org/VeganDiet' : null,
                       in_array('gluten-free', $tags, true) ? 'https://schema.org/GlutenFreeDiet' : null]);
if ($diets) {
    $ld['suitableForDiet'] = array_values($diets);
}
if ($rating['count']) {
    $ld['aggregateRating'] = ['@type' => 'AggregateRating', 'ratingValue' => $rating['avg'], 'ratingCount' => $rating['count'], 'bestRating' => 5, 'worstRating' => 1];
}
$ld = array_filter($ld, static fn($v) => $v !== null);
$jsonld = json_encode($ld, JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);

render_header($r['title'], [
    'active' => 'recipes',
    'description' => $r['description'],
    'scripts' => ['recipe.js', 'cooked.js'],
    'canonical' => $canonical,
    'og_type' => 'article',
    'og_image' => $photo ? photo_absolute_urls($r['slug'])[0] : null,
    'og_image_alt' => $photo ? 'Photo of ' . $r['title'] : null,
    'jsonld' => $jsonld,
    'i18n' => ['day.', 'meal.', 'r.', 'toast.', 'save.', 'k.', 'pr.av.', 'pr.diet.', 'v.'],
]);
$notices = [
    'thanks' => ['ok-line', 'Thank you! Your review will appear once the kitchen office has had a look.'],
    'invalid' => ['alert-line', 'Please add your name, a star rating and a few words, then send it again.'],
    'expired' => ['alert-line', 'That form was open a long time. Please reload the page and send your review again.'],
    'limited' => ['alert-line', 'You have sent several reviews in a short time. Please try again a little later.'],
];
?>
<main id="main" class="wrap recipe" data-recipe-page>
  <script type="application/json" id="recipe-data"><?= recipe_client_json($r) ?></script>
  <p class="crumb"><a href="<?= e(url('')) ?>"><?= icon('left') ?><?= t('r.all') ?></a></p>

  <article class="recipe-card">
    <header class="recipe-head">
      <?php if ($photo): ?>
      <figure class="recipe-art has-photo">
        <div class="art-frame"><?= photo_img($photo, $r['title'], 'hero') ?></div>
        <figcaption class="photo-credit"><?= photo_credit($photo) ?></figcaption>
      </figure>
      <?php else: ?>
      <div class="recipe-art"><?= dish_art($r, 'hero') ?></div>
      <?php endif; ?>
      <div class="recipe-intro">
        <h1><?= bi($r['title'], $r['title_hi'] ?? null) ?></h1>
        <?php if (!empty($r['title_hi'])): ?><p class="title-alt"><span data-l="en" lang="hi"><?= e_text($r['title_hi']) ?></span><span data-l="hi"><?= e_text($r['title']) ?></span></p><?php endif; ?>
        <?php // v3.8: one quiet line: veg mark, total time, servings. The rest is in "About this dish" below the steps. ?>
        <p class="recipe-line">
          <?= diet_mark($r['diet']) ?><span><?= t('diet.' . ($r['diet'] === 'veg' ? 'veg' : 'non-veg')) ?></span>
          <span aria-hidden="true">·</span><?= icon('clock') ?><span><?= bi(format_minutes($total), format_minutes_hi($total)) ?></span>
          <span aria-hidden="true">·</span><?= icon('people') ?><span><?= bi(str_replace('{1}', (string)$servings, tr('serves.n')), str_replace('{1}', (string)$servings, tr('serves.n', 'hi'))) ?></span>
          <?php if ($rating['count']): ?><span aria-hidden="true">·</span><a class="rating rating-link" href="#reviews"><?= icon('star', 'star-on') ?><span><?= e(number_format((float)$rating['avg'], 1)) ?></span><span class="rating-n">(<?= $rating['count'] ?>)</span></a><?php endif; ?>
        </p>
        <div class="recipe-actions">
          <a class="btn btn-chilli btn-lg" data-cook-link href="<?= e(cook_url($r['slug'], ['servings' => $servings])) ?>"><?= icon('play') ?><?= t('r.start') ?></a>
          <button type="button" class="btn btn-outline-ink save-main" data-save="<?= (int)$r['id'] ?>" data-warm="<?= e(recipe_url($r['slug']) . ' ' . cook_url($r['slug'], ['servings' => (int)$r['servings']])) ?>" aria-pressed="false"><?= icon('heart') ?><span data-save-label>Save</span></button>
          <?= menu_open('r.morefor', 'recipe-more no-print') ?>
            <button type="button" class="menu-item" data-plan-open hidden aria-expanded="false" aria-controls="plan-add"><?= icon('calendar') ?><span><?= t('r.plan') ?></span></button>
            <?php if ($videos): ?>
            <button type="button" class="menu-item" data-video-ui data-video-open aria-haspopup="dialog" aria-controls="video-sheet"><?= icon('video') ?><span><?= t('r.video') ?></span></button>
            <?php else: ?>
            <a class="menu-item" data-video-ui data-video-search href="<?= e(youtube_search_url($r['title'])) ?>" target="_blank" rel="noopener noreferrer"><?= icon('video') ?><span><?= t('r.videosearch') ?></span></a>
            <?php endif; ?>
            <a class="menu-item" href="<?= e(url('list.php')) ?>"><?= icon('basket') ?><span><?= t('r.openlist') ?></span></a>
            <button type="button" class="menu-item" data-print><?= icon('print') ?><span><?= t('r.print') ?></span></button>
          <?= menu_close() ?>
        </div>
        <form class="plan-add" id="plan-add" data-plan-form hidden>
          <div class="field"><label for="plan-day"><?= t('r.day') ?></label><select class="form-select" id="plan-day" name="day">
            <?php for ($d = 0; $d < 7; $d++): ?><option value="<?= $d ?>" data-text-hi="<?= e(tr('day.' . $d, 'hi')) ?>"><?= e(tr('day.' . $d)) ?></option><?php endfor; ?>
          </select></div>
          <div class="field"><label for="plan-meal"><?= t('r.meal') ?></label><select class="form-select" id="plan-meal" name="meal">
            <?php foreach (MEALS as $mk => $mv): ?><option value="<?= e($mk) ?>"<?= ($mk === 'breakfast' && $r['category'] === 'breakfast') || ($mk === 'dinner' && $r['category'] !== 'breakfast') ? ' selected' : '' ?> data-text-hi="<?= e(tr('meal.' . $mk, 'hi')) ?>"><?= e($mv) ?></option><?php endforeach; ?>
          </select></div>
          <button class="btn btn-ink" type="submit"><?= icon('plus') ?><?= t('r.add') ?></button>
          <a class="btn btn-quiet" href="<?= e(url('planner.php')) ?>"><?= t('r.openplanner') ?></a>
        </form>
        <?php if (!empty($r['advance_prep'])): ?>
          <?= fold_open(icon('clock') . t('r.aheadt'), 'data-fold="ahead"') ?>
            <p class="callout"><span><strong><?= t('r.ahead') ?></strong> <span><?= bi($r['advance_prep'], $r['advance_prep_hi'] ?? null) ?></span></span></p>
          <?= fold_close() ?>
        <?php endif; ?>
      </div>
    </header>

    <div class="recipe-body">
      <div class="recipe-side">
      <section class="panel ingredients" aria-labelledby="ing-title">
        <div class="panel-head">
          <h2 id="ing-title"><?= t('r.ingredients') ?></h2>
          <div class="scaler" role="group" aria-label="Servings">
            <button type="button" class="step-btn" data-scale="-1" aria-label="Fewer servings"><?= icon('minus') ?></button>
            <output class="scaler-out" data-servings aria-live="polite"><span data-servings-num><?= $servings ?></span> <span class="scaler-unit"><?= t('r.servings') ?></span></output>
            <button type="button" class="step-btn" data-scale="1" aria-label="More servings"><?= icon('plus') ?></button>
          </div>
        </div>
        <p class="hint"><?= t('r.tick') ?></p>
        <div class="kstatus" data-kstatus hidden aria-live="polite">
          <p class="kstatus-text" data-kstatus-text></p>
          <button type="button" class="btn btn-sm btn-outline-ink" data-kmissing hidden><?= icon('basket') ?><span><?= t('k.addmissing') ?></span></button>
        </div>
        <ul class="ing-list">
          <?php foreach ($r['ingredients'] as $i):
              $qtyText = trim(format_qty($i['quantity']) . ' ' . unit_label($i['unit'], $i['quantity']));
              $links = store_links($i['search']); ?>
            <li class="ing" data-ing="<?= (int)$i['id'] ?>">
              <input class="form-check-input ing-tick" type="checkbox" id="ing-<?= (int)$i['id'] ?>" data-have-toggle="<?= (int)$i['id'] ?>">
              <label class="ing-label" for="ing-<?= (int)$i['id'] ?>">
                <span class="ing-qty" data-qty-for="<?= (int)$i['id'] ?>"><?= qty_bi($i['quantity'], (string)$i['unit']) ?></span>
                <span class="ing-name"><?= bi($i['name'], $i['name_hi'] ?? null) ?><?php if ($i['note'] !== ''): ?><span class="ing-note">, <?= bi($i['note'], $i['note_hi'] ?? null) ?></span><?php endif; ?></span>
                <span class="visually-hidden"><?= t('r.have') ?></span>
              </label>
              <span class="ing-onlist" aria-hidden="true"><?= icon('basket') ?></span>
              <details class="buy menu ing-more">
                <summary class="menu-btn" aria-label="<?= e(str_replace('{1}', $i['name'], tr('r.ingmorefor'))) ?>" data-aria-label-en="<?= e(str_replace('{1}', $i['name'], tr('r.ingmorefor'))) ?>" data-aria-label-hi="<?= e(str_replace('{1}', ($i['name_hi'] ?? '') ?: $i['name'], tr('r.ingmorefor', 'hi'))) ?>"><?= icon('more') ?></summary>
                <div class="menu-list buy-menu">
                  <button type="button" class="menu-item list-btn" data-list-toggle="<?= (int)$i['id'] ?>" aria-pressed="false" aria-label="<?= e(tr('r.tolist')) ?>: <?= e($i['name']) ?>" data-aria-label-en="<?= e(tr('r.tolist')) ?>: <?= e($i['name']) ?>" data-aria-label-hi="<?= e(tr('r.tolist', 'hi')) ?>: <?= e(($i['name_hi'] ?? '') ?: $i['name']) ?>"><?= icon('plus') ?><span><?= t('r.list') ?></span></button>
                  <p class="menu-label"><?= t('r.buyat') ?></p>
                  <ul class="menu-stores">
                  <?php foreach ($links as $key => $l): ?>
                    <li><a href="<?= e($l['url']) ?>" target="_blank" rel="noopener noreferrer" class="menu-item store store-<?= e($key) ?>"><?= e($l['name']) ?><?= icon('external') ?></a></li>
                  <?php endforeach; ?>
                  </ul>
                </div>
              </details>
            </li>
          <?php endforeach; ?>
        </ul>
        <div class="panel-foot">
          <button type="button" class="btn btn-outline-ink" data-add-all aria-pressed="false"><?= icon('basket') ?><span data-add-all-label><?= t('r.addall') ?></span></button>
          <button type="button" class="btn btn-outline-ink" data-cooked hidden><?= icon('check') ?><span><?= t('k.cooked') ?></span></button>
        </div>
        <?= kitchen_boot() ?>
      </section>

      </div>

      <section class="method" aria-labelledby="method-title">
        <h2 id="method-title"><?= t('r.method') ?></h2>
        <ol class="steps">
          <?php foreach ($r['steps'] as $n => $s): ?>
            <li>
              <p data-step-text="<?= (int)$n ?>"><?= bi($s['instruction'], $s['instruction_hi'] ?? null) ?></p>
              <?php if ($s['timer_seconds']): $tm = max(1, intdiv((int)$s['timer_seconds'], 60)); ?><p class="step-timer"><?= icon('timer') ?><?= bi(str_replace('{1}', format_minutes($tm), tr('r.about')), str_replace('{1}', format_minutes_hi($tm), tr('r.about', 'hi'))) ?></p><?php endif; ?>
            </li>
          <?php endforeach; ?>
        </ol>
        <?php if (!empty($r['serving_tips'])): ?>
          <div class="serve">
            <h3><?= t('r.serve') ?></h3>
            <p><?= bi($r['serving_tips'], $r['serving_tips_hi'] ?? null) ?></p>
          </div>
        <?php endif; ?>
        <div class="recipe-folds">
        <?= fold_open(t('r.aboutdish'), 'data-fold="about"') ?>
          <p class="lede"><?= bi($r['description'], $r['description_hi'] ?? null) ?></p>
          <p class="recipe-tags">
            <a href="<?= e(url('index.php', ['region' => $r['region']])) ?>"><?= bi($r['region'] . ' India', tr('region.' . $r['region'], 'hi') . ' भारत') ?></a>
            <?php if (!empty($r['cuisine'])): ?><span aria-hidden="true">·</span><a href="<?= e(url('index.php', ['cuisine' => $r['cuisine']])) ?>"><?= bi($r['cuisine'], $r['cuisine_hi'] ?? null) ?></a><?php endif; ?>
            <span aria-hidden="true">·</span>
            <a href="<?= e(url('index.php', ['category' => $r['category']])) ?>"><?= t('cat.' . $r['category']) ?></a>
          </p>
          <p class="recipe-badges">
            <span class="badge-spice"><?= spice_mark((int)$r['spice']) ?><?= t('spice.' . (int)$r['spice']) ?></span>
            <?php foreach ($tags as $tg): ?><a class="tag tag-<?= e($tg) ?>" href="<?= e(url('index.php', ['tag' => $tg])) ?>"><?= t('tag.' . $tg) ?></a><?php endforeach; ?>
          </p>
          <dl class="facts">
            <div><dt><?= t('r.prep') ?></dt><dd><?= bi(format_minutes((int)$r['prep_minutes']), format_minutes_hi((int)$r['prep_minutes'])) ?></dd></div>
            <div><dt><?= t('r.cook') ?></dt><dd><?= (int)$r['cook_minutes'] ? bi(format_minutes((int)$r['cook_minutes']), format_minutes_hi((int)$r['cook_minutes'])) : t('r.nocook') ?></dd></div>
            <?php if ($passive): ?><div><dt><?= t('r.passive') ?></dt><dd><?= bi(format_minutes($passive), format_minutes_hi($passive)) ?></dd></div><?php endif; ?>
            <div><dt><?= t('r.total') ?></dt><dd><?= bi(format_minutes($total), format_minutes_hi($total)) ?></dd></div>
            <div><dt><?= t('serves') ?></dt><dd data-serves-label><?= $servings ?></dd></div>
          </dl>
        <?= fold_close() ?>
      <?= fold_open(t('r.nutrition'), 'data-fold="nutrition"') ?>
      <div class="nutrition" data-nutrition>
        <p class="nutri-approx"><span class="pill pill-approx"><?= t('r.approx') ?></span></p>
        <dl class="nutri">
          <div><dt><?= t('r.kcal') ?></dt><dd><?= $nutri['kcal'] ?> <span>kcal</span></dd></div>
          <div><dt><?= t('r.protein') ?></dt><dd><?= $nutri['protein'] ?> <span>g</span></dd></div>
          <div><dt><?= t('r.carbs') ?></dt><dd><?= $nutri['carbs'] ?> <span>g</span></dd></div>
          <div><dt><?= t('r.fat') ?></dt><dd><?= $nutri['fat'] ?> <span>g</span></dd></div>
        </dl>
        <dl class="nutri nutri-more" data-nutri-more>
          <div><dt><?= t('r.fibre') ?></dt><dd><?= e(rtrim(rtrim(number_format($nutri['fibre'], 1), '0'), '.')) ?> <span>g</span></dd></div>
          <div><dt><?= t('r.iron') ?></dt><dd><?= e(rtrim(rtrim(number_format($nutri['iron'], 1), '0'), '.')) ?> <span>mg</span></dd></div>
          <div><dt><?= t('r.calcium') ?></dt><dd><?= $nutri['calcium'] ?> <span>mg</span></dd></div>
          <div><dt><?= t('r.sodium') ?></dt><dd><?= $nutri['sodium'] ?> <span>mg</span></dd></div>
          <div><dt><?= t('r.satfat') ?></dt><dd><?= e(rtrim(rtrim(number_format($nutri['satfat'], 1), '0'), '.')) ?> <span>g</span></dd></div>
          <div><dt><?= t('r.sugar') ?></dt><dd><?= $nutri['sugar'] ?> <span>g</span></dd></div>
        </dl>
        <?php if ($goals): ?>
        <p class="hbadges" data-health-badges><span class="hbadges-label"><?= t('r.health') ?>:</span>
          <?php foreach ($goals as $g): ?><a class="hbadge hbadge-<?= e($g) ?>" href="<?= e(url('health.php')) ?>#goal-<?= e($goalMeta[$g]['id']) ?>" data-goal="<?= e($g) ?>"><?= t('badge.' . $g) ?></a><?php endforeach; ?>
        </p>
        <?php endif; ?>
        <?php if ($medical): ?><p class="note med-note" data-med-note><?= icon('alert') ?><span><?= t('h.disclaimer') ?></span></p><?php endif; ?>
        <?php if ($nutri['protein'] >= 5 && $r['category'] !== 'sweet'): $pct = (string)(int)round($nutri['protein'] / 112 * 100); ?>
        <p class="gym-line" data-gym-line><?= icon('pulse') ?><span><?= bi(str_replace(['{1}', '{2}'], [(string)$nutri['protein'], $pct], tr('r.gym')), str_replace(['{1}', '{2}'], [(string)$nutri['protein'], $pct], tr('r.gym', 'hi'))) ?></span></p>
        <?php endif; ?>
        <?php $nh = [(string)$servings, (string)$nutri['counted'], (string)$nutri['total']]; ?>
        <p class="hint" data-nutri-hint><?= bi(str_replace(['{1}', '{2}', '{3}'], $nh, tr('r.nutrihint')), str_replace(['{1}', '{2}', '{3}'], $nh, tr('r.nutrihint', 'hi'))) ?> <a href="<?= e(url('health.php')) ?>"><?= t('r.healthhub') ?></a></p>
      </div>
      <?= fold_close() ?>
        <?php if ($subs): ?>
          <?= fold_open(icon('leaf') . t('r.subst'), 'data-fold="subs"') ?>
          <div class="subs" data-subs>
            <?php $subsHi = tip_lines($r['substitutions_hi'] ?? ''); ?>
            <ul><?php foreach ($subs as $k => $tip): ?><li><?= bi($tip, $subsHi[$k] ?? null) ?></li><?php endforeach; ?></ul>
          </div>
          <?= fold_close() ?>
        <?php endif; ?>
        </div>
        <p class="no-print cook-again"><a class="btn btn-outline-ink" data-cook-link href="<?= e(cook_url($r['slug'], ['servings' => $servings])) ?>"><?= icon('play') ?><?= t('r.cookstep') ?></a></p>
      </section>
    </div>
  </article>

  <?php if ($videos): ?>
  <dialog class="sheet video-sheet no-print" id="video-sheet" aria-labelledby="video-title" data-video-sheet>
    <div class="video-head">
      <h2 id="video-title"><?= t('v.title') ?></h2>
      <button type="button" class="icon-btn" data-video-close <?= t_attr('aria-label', 'v.close') ?>><?= icon('close') ?></button>
    </div>
    <div class="video-frame" data-video-frame></div>
    <p class="video-meta" data-video-meta></p>
    <div class="video-langs" role="group" <?= t_attr('aria-label', 'v.choose') ?> data-video-langs<?= count($videos) < 2 ? ' hidden' : '' ?>>
      <?php foreach ($videos as $n => $v): $lk = in_array($v['lang'], ['hi', 'en'], true) ? $v['lang'] : 'other'; ?>
      <button type="button" class="vchip" data-video-pick="<?= (int)$n ?>" aria-pressed="false"><?= t('v.lang.' . $lk) ?></button>
      <?php endforeach; ?>
    </div>
    <p class="video-links"><a data-video-yt href="https://www.youtube.com/watch?v=<?= e($videos[0]['id']) ?>" target="_blank" rel="noopener noreferrer"><?= icon('external') ?><?= t('v.open') ?></a>
      <a href="<?= e(youtube_search_url($r['title'])) ?>" target="_blank" rel="noopener noreferrer"><?= icon('search') ?><?= t('v.search') ?></a></p>
    <p class="hint"><?= t('v.note') ?></p>
    <script type="application/json" id="video-data"><?= json_encode($videos, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE) ?></script>
  </dialog>
  <?php endif; ?>

  <?php if ($similar): ?>
  <section class="similar no-print" aria-labelledby="similar-title">
    <h2 id="similar-title"><?= t('r.similar') ?></h2>
    <ul class="rgrid rgrid-compact"><?php foreach ($similar as $sr) { echo recipe_card($sr); } ?></ul>
  </section>
  <?php endif; ?>

  <?php if (is_static_site()): // Static edition: no server, so no reviews. The section stays in the page, hidden. ?>
  <section class="reviews no-print" id="reviews" aria-labelledby="reviews-title" data-static-reviews hidden>
    <h2 id="reviews-title"><?= t('r.reviews') ?></h2>
    <p class="note"><?= t('footer.static') ?></p>
  </section>
  <?php else: ?>
  <section class="reviews no-print" id="reviews" aria-labelledby="reviews-title">
    <div class="reviews-head">
      <h2 id="reviews-title"><?= t('r.reviews') ?></h2>
      <?php if ($rating['count']): ?><p class="reviews-avg"><span class="stars" aria-hidden="true"><?= stars_text((float)$rating['avg']) ?></span> <strong><?= e(number_format((float)$rating['avg'], 1)) ?></strong> / 5 · <?= $rating['count'] ?> <?= $rating['count'] === 1 ? 'review' : 'reviews' ?></p><?php endif; ?>
    </div>
    <?php if (isset($notices[$notice])): ?><p class="<?= $notices[$notice][0] ?>" role="status"><?= e($notices[$notice][1]) ?></p><?php endif; ?>
    <div class="reviews-grid">
      <div>
        <?php if (!$reviews): ?><p class="note"><?= t('r.noreviews') ?></p><?php endif; ?>
        <ol class="review-list">
          <?php foreach ($reviews as $rv): ?>
            <li class="review">
              <p class="review-meta"><span class="stars" aria-label="<?= (int)$rv['rating'] ?> out of 5"><?= stars_text((float)$rv['rating']) ?></span> <strong><?= e($rv['author']) ?></strong> <time datetime="<?= e(date('Y-m-d', strtotime($rv['created_at']))) ?>"><?= e(date('j M Y', strtotime($rv['created_at']))) ?></time></p>
              <p class="review-body"><?= nl2br(e($rv['body'])) ?></p>
            </li>
          <?php endforeach; ?>
        </ol>
      </div>
      <form class="panel review-form" method="post" action="<?= e(url('review.php')) ?>" data-review-form novalidate>
        <h3><?= t('r.writereview') ?></h3>
        <input type="hidden" name="recipe_id" value="<?= (int)$r['id'] ?>">
        <input type="hidden" name="token" value="<?= e($token) ?>" data-review-token>
        <div class="hp" aria-hidden="true"><label for="rv-website">Leave this empty</label><input id="rv-website" name="website" tabindex="-1" autocomplete="off"></div>
        <fieldset class="field star-field"><legend><?= t('r.rating') ?></legend>
          <div class="star-input">
            <?php for ($s = 5; $s >= 1; $s--): ?><input type="radio" name="rating" value="<?= $s ?>" id="rv-<?= $s ?>"><label for="rv-<?= $s ?>" title="<?= $s ?> star<?= $s > 1 ? 's' : '' ?>"><?= icon('star') ?><span class="visually-hidden"><?= $s ?> star<?= $s > 1 ? 's' : '' ?></span></label><?php endfor; ?>
          </div>
        </fieldset>
        <div class="field"><label for="rv-author"><?= t('r.yourname') ?></label><input class="form-control" id="rv-author" name="author" maxlength="60" required autocomplete="name"></div>
        <div class="field"><label for="rv-body"><?= t('r.review') ?></label><textarea class="form-control" id="rv-body" name="body" rows="4" minlength="<?= REVIEW_BODY_MIN ?>" maxlength="<?= REVIEW_BODY_MAX ?>" required></textarea></div>
        <p class="field-error" data-review-error role="alert" hidden></p>
        <button class="btn btn-chilli" type="submit"><?= icon('message') ?><?= t('r.send') ?></button>
        <p class="hint"><?= t('r.moderated') ?></p>
      </form>
    </div>
  </section>
  <?php endif; ?>
</main>
<?php render_footer();
