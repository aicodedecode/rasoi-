<?php
// Credits: every recipe photo with its author, licence and source, plus the fonts and data. Bundled third-party
// software licences (required notices only) are on licenses.php.
declare(strict_types=1);
require __DIR__ . '/includes/bootstrap.php';
require __DIR__ . '/includes/repo.php';
require __DIR__ . '/includes/layout.php';

$pdo = db_or_fail();
$recipes = find_recipes($pdo, read_filters([]));   // by title
$data = photo_data();
render_header('Photo and software credits', [
    'canonical' => url('credits.php'),
    'description' => 'Who took the recipe photos on Rasoi, under which licence, and where to find the originals. Plus the fonts and nutrition data Rasoi uses.',
]);
$n = 0;
foreach ($recipes as $r) {
    if (recipe_photo($r['slug'])) {
        $n++;
    }
}
?>
<main id="main" class="wrap credits-page">
  <section class="intro intro-tight">
    <h1><?= bi('Credits', 'श्रेय') ?></h1>
    <p class="lede"><?= bi('The dish photos are by Wikimedia Commons contributors and are used under the free licence each one was published with. Click a photo\'s source for the original and its full licence terms. The photos are resized and cropped to 4:3; the CC BY-SA ones remain under CC BY-SA.',
        'व्यंजनों की फ़ोटो विकिमीडिया कॉमन्स के योगदानकर्ताओं की हैं और हर फ़ोटो उसी मुक्त लाइसेंस के तहत इस्तेमाल हुई है जिसके साथ वह प्रकाशित हुई थी। मूल फ़ोटो और पूरी शर्तों के लिए स्रोत खोलें।') ?></p>
  </section>

  <section class="panel credits-block" aria-labelledby="cr-photos">
    <h2 id="cr-photos" class="panel-title"><?= bi('Recipe photos', 'व्यंजनों की फ़ोटो') ?> <span class="muted">(<?= $n ?>)</span></h2>
    <ul class="credit-list" data-credit-list>
      <?php foreach ($recipes as $r): $p = recipe_photo($r['slug']); if (!$p) { continue; } ?>
        <li class="credit-item" data-credit="<?= e($r['slug']) ?>">
          <a class="credit-thumb" href="<?= e(recipe_url($r['slug'])) ?>"><?= photo_img($p, $r['title'], 'card') ?></a>
          <div class="credit-text">
            <p class="credit-dish"><a href="<?= e(recipe_url($r['slug'])) ?>"><?= bi($r['title'], $r['title_hi'] ?? null) ?></a></p>
            <p class="credit-line"><?= photo_credit($p) ?></p>
            <p class="credit-file" lang="und"><?= e(preg_replace('/^File:/', '', (string)$p['file'])) ?></p>
          </div>
        </li>
      <?php endforeach; ?>
    </ul>
    <?php if ($data['fallback']): ?>
      <h3 class="credits-sub"><?= bi('Still illustrated', 'अभी चित्र ही') ?></h3>
      <p><?= bi('These dishes keep their drawn brass-thali plate because no freely licensed photo of that dish could be found:', 'इन व्यंजनों के लिए कोई मुक्त-लाइसेंस फ़ोटो नहीं मिली, इसलिए इनकी थाली वाली तस्वीर ही है:') ?></p>
      <ul class="fallback-list">
        <?php foreach ($recipes as $r): if (!isset($data['fallback'][$r['slug']])) { continue; } ?>
          <li><a href="<?= e(recipe_url($r['slug'])) ?>"><?= e($r['title']) ?></a>: <span lang="en"><?= e((string)$data['fallback'][$r['slug']]) ?></span></li>
        <?php endforeach; ?>
      </ul>
    <?php endif; ?>
  </section>

  <section class="panel credits-block" aria-labelledby="cr-other">
    <h2 id="cr-other" class="panel-title"><?= bi('Fonts and data', 'फ़ॉन्ट और आंकड़े') ?></h2>
    <ul lang="en">
      <li>Fonts: <a href="https://fonts.google.com/specimen/Eczar" rel="noopener" target="_blank">Eczar</a> (Rosetta Type, Vaibhav Singh) and <a href="https://fonts.google.com/specimen/Hind" rel="noopener" target="_blank">Hind</a> (Indian Type Foundry), SIL Open Font License 1.1.</li>
      <li>Nutrition reference values: Indian Food Composition Tables 2017 (Longvah et al., NIN, ICMR) and USDA FoodData Central, rounded. Health goal thresholds follow ICMR-NIN, WHO, DASH, ADA, RSSDI and ISSN guidance (see the <a href="<?= e(url('health.php')) ?>">health goals</a> page).</li>
      <li>Code: MIT licence, <a href="https://github.com/aicodedecode/rasoi-" rel="noopener" target="_blank">github.com/aicodedecode/rasoi-</a>.</li>
      <li><a href="<?= e(url('licenses.php')) ?>">Open-source licenses</a> of the bundled software.</li>
    </ul>
  </section>
</main>
<?php render_footer();
