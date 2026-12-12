<?php
// Health hub: recipes grouped by health goal (gym, weight, fibre, iron, diabetes, BP & heart, sick days, salads, soups),
// each sorted by the nutrient that matters for it, with a short evidence-based tip. Goals and thresholds:
// includes/nutrition.php; reasoning and sources: docs/HEALTH.md.
declare(strict_types=1);
require __DIR__ . '/includes/bootstrap.php';
require __DIR__ . '/includes/repo.php';
require __DIR__ . '/includes/layout.php';

$pdo = db_or_fail();
$meta = health_goal_meta();
render_header('Health goals: high-protein, high-fibre, iron-rich, diabetes-friendly and heart-healthy Indian recipes', [
    'active' => 'health',
    'scripts' => ['health.js'],
    'canonical' => url('health.php'),
    'description' => 'Indian recipes sorted by protein for the gym, fibre, iron, lighter plates, diabetes-friendly and low-sodium heart-healthy dishes, sick-day food, salads and soups. Approximate nutrition per serving from IFCT 2017.',
]);
$show = 8;   // recipes listed per card; the rest are one tap away in the filtered catalogue

/** One figure for a hub row, both languages. */
function hub_figure(string $what, array $n): string
{
    $v = ['protein' => [$n['protein'], 'g', 'r.protein'], 'kcal' => [$n['kcal'], 'kcal', 'r.kcal'], 'fibre' => [$n['fibre'], 'g', 'r.fibre'],
          'iron' => [$n['iron'], 'mg', 'r.iron'], 'carbs' => [$n['carbs'], 'g', 'r.carbs'], 'sodium' => [$n['sodium'], 'mg', 'r.sodium']][$what];
    $num = is_float($v[0]) ? rtrim(rtrim(number_format($v[0], 1), '0'), '.') : (string)$v[0];
    return '<span class="hfig"><b>' . e($num) . ' ' . e($v[1]) . '</b> ' . bi(mb_strtolower(tr($v[2])), tr($v[2], 'hi')) . '</span>';
}
?>
<main id="main" class="wrap health-page">
  <section class="intro" aria-labelledby="page-title">
    <h1 id="page-title"><?= t('h.title') ?></h1>
    <p class="lede"><?= t('h.lede') ?></p>
    <p class="note health-note"><?= icon('alert') ?><span><?= t('h.disclaimer') ?></span></p>
    <nav class="quick health-jump" aria-label="Health goals">
      <?php foreach ($meta as $g => $m): ?>
        <a class="qchip" href="#goal-<?= e($m['id']) ?>"><?= t('goal.' . $g) ?></a>
      <?php endforeach; ?>
    </nav>
  </section>

  <div class="health-grid">
  <?php foreach ($meta as $g => $m): $list = recipes_for_goal($pdo, $g); $cnt = count($list); ?>
    <section class="panel hcard hcard-<?= e($m['id']) ?>" id="goal-<?= e($m['id']) ?>" aria-labelledby="goal-<?= e($m['id']) ?>-title">
      <div class="panel-head">
        <h2 id="goal-<?= e($m['id']) ?>-title"><?= t('goal.' . $g) ?></h2>
        <span class="pill"><?= bi($cnt . ' ' . ($cnt === 1 ? 'recipe' : 'recipes'), $cnt . ' व्यंजन') ?></span>
      </div>
      <?php if ($m['medical']): ?><p class="note med-note"><?= icon('alert') ?><span><?= t('h.disclaimer') ?></span></p><?php endif; ?>
      <?php // v3.8: how a dish qualifies and the tip sit in one collapsible section per goal ?>
      <?= fold_open(t('h.how'), 'data-fold="how"') ?>
      <p class="hint hrule"><b><?= t('h.rule') ?>:</b> <?= t('goalrule.' . $g) ?></p>
      <div class="htip"><p><b><?= t('h.tip') ?>:</b> <?= t('goaltip.' . $g) ?></p></div>
      <?= fold_close() ?>
      <?php if ($g === 'high-protein'): [$lo, $hi] = protein_target(70.0); ?>
        <form class="protein-calc" data-protein-calc
              data-out-en="<?= e(tr('h.calcout')) ?>" data-out-hi="<?= e(tr('h.calcout', 'hi')) ?>">
          <h3 class="hcalc-title"><?= t('h.calc') ?></h3>
          <div class="hcalc-row">
            <label for="pc-kg"><?= t('h.weight') ?></label>
            <input class="form-control" id="pc-kg" name="kg" type="number" inputmode="decimal" min="30" max="200" step="1" value="70">
            <button class="btn btn-ink" type="submit"><?= t('h.calcbtn') ?></button>
          </div>
          <p class="hcalc-out" data-protein-out aria-live="polite"><?= bi(str_replace(['{1}', '{2}', '{3}'], [(string)$lo, (string)$hi, (string)protein_per_meal(70.0)], tr('h.calcout')),
              str_replace(['{1}', '{2}', '{3}'], [(string)$lo, (string)$hi, (string)protein_per_meal(70.0)], tr('h.calcout', 'hi'))) ?></p>
          <p class="hint"><?= t('h.calcnote') ?></p>
        </form>
      <?php endif; ?>
      <?php if (!$list): ?>
        <p class="muted"><?= t('h.none') ?></p>
      <?php else: ?>
        <ol class="hlist">
          <?php foreach (array_slice($list, 0, $show) as $x): $r = $x['recipe']; $n = $x['n']; ?>
            <li class="hrow"><a href="<?= e(recipe_url($r['slug'])) ?>">
              <span class="hrow-title"><?= diet_mark($r['diet']) ?><span><?= bi($r['title'], $r['title_hi'] ?? null) ?></span></span>
              <span class="hrow-figs"><?= hub_figure($m['show'], $n) ?><?php if ($g === 'diabetes'): ?><?= hub_figure('fibre', $n) ?><?php elseif ($m['show'] !== 'kcal'): ?><?= hub_figure('kcal', $n) ?><?php endif; ?></span>
            </a></li>
          <?php endforeach; ?>
        </ol>
        <p class="hcard-foot"><a class="btn btn-outline-ink" href="<?= e(url('index.php', ['goal' => $g])) ?>"><?= bi(str_replace('{1}', (string)$cnt, tr('h.seeall')), str_replace('{1}', (string)$cnt, tr('h.seeall', 'hi'))) ?></a></p>
      <?php endif; ?>
    </section>
  <?php endforeach; ?>
  </div>

  <section class="health-sources" aria-labelledby="hs-title">
    <?= fold_open('<span id="hs-title">' . bi('Where the numbers come from', 'ये आँकड़े कहाँ से आए') . '</span>', 'data-fold="sources"') ?>
    <p class="hint"><?= t('h.sources') ?></p>
    <p class="hint" lang="en">Per-serving values are worked out from each ingredient's weight and the Indian Food Composition Tables 2017 (NIN-ICMR), with USDA FoodData Central for the few foods IFCT does not list. Home cooking varies, so treat every number as approximate. How each goal is chosen, with links to the guidelines: <a href="https://github.com/aicodedecode/rasoi-/blob/main/docs/HEALTH.md">docs/HEALTH.md</a>.</p>
    <ul class="source-list" lang="en">
      <li><a href="https://www.nin.res.in/dietaryguidelines/pdfjs/locale/DGI_2024.pdf">ICMR-NIN, Dietary Guidelines for Indians 2024</a></li>
      <li><a href="https://www.nin.res.in/rdabook/brief_note.pdf">ICMR-NIN, Nutrient Requirements for Indians (RDA &amp; EAR) 2020</a></li>
      <li><a href="https://www.nin.res.in/ebooks/IFCT2017.pdf">Longvah et al., Indian Food Composition Tables 2017 (NIN)</a></li>
      <li><a href="https://www.who.int/news-room/fact-sheets/detail/sodium-reduction">WHO, Sodium reduction (less than 2 g sodium a day)</a></li>
      <li><a href="https://www.nhlbi.nih.gov/health/dash/following-dash">NHLBI, Following the DASH eating plan</a></li>
      <li><a href="https://diabetesjournals.org/care/article/48/Supplement_1/S86/157563/5-Facilitating-Positive-Health-Behaviors-and-Well">ADA, Standards of Care in Diabetes 2025, section 5</a></li>
      <li><a href="http://www.rssdi.in/newwebsite/RSSDI-Clinical-Practice-Recommendations-2022%20(1).pdf">RSSDI Clinical Practice Recommendations 2022</a></li>
      <li><a href="https://doi.org/10.1186/s12970-017-0177-8">ISSN position stand: protein and exercise (2017)</a></li>
      <li><a href="https://doi.org/10.1186/s12970-018-0215-1">Schoenfeld &amp; Aragon 2018, protein per meal</a></li>
      <li><a href="https://ods.od.nih.gov/factsheets/Iron-HealthProfessional/">NIH ODS, Iron fact sheet (absorption)</a></li>
    </ul>
    <?= fold_close() ?>
  </section>
</main>
<?php render_footer();
