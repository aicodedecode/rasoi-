<?php
// On-device AI: what it does, what it downloads, and the switch to delete the models again.
declare(strict_types=1);
require __DIR__ . '/includes/bootstrap.php';
require __DIR__ . '/includes/layout.php';

render_header('On-device AI', [
    'canonical' => url('ai.php'),
    'scripts' => ['ai-core.js', 'ai.js'],
    'i18n' => ['ai.'],
    'description' => 'Optional on-device AI in Rasoi: scan your fridge into the kitchen and cook hands-free by voice. The models run in your browser; nothing is uploaded.',
]);
?>
<main id="main" class="wrap ai-page">
  <section class="intro intro-tight">
    <h1><?= t('ai.settings') ?></h1>
    <p class="lede"><?= bi('Two optional helpers that run entirely in your browser, on this device. Nothing you photograph or say is uploaded, and nothing is downloaded until you turn a helper on.',
        'दो वैकल्पिक सहायक जो पूरी तरह आपके ब्राउज़र में, इसी डिवाइस पर चलते हैं। आपकी फ़ोटो या आवाज़ कहीं अपलोड नहीं होती, और जब तक आप सहायक चालू न करें, कुछ डाउनलोड नहीं होता।') ?></p>
  </section>

  <section class="panel credits-block" aria-labelledby="ai-what">
    <h2 id="ai-what" class="panel-title"><?= bi('What it does', 'यह क्या करता है') ?></h2>
    <ul lang="en">
      <li><strong>Smart Scan</strong> (<a href="<?= e(url('scan.php')) ?>">Scan your fridge</a> and <a href="<?= e(url('pantry.php')) ?>">What can I cook?</a>): photograph your fridge, sabzi basket or shelf; the scan model compares the photo, and close-up parts of it, with the vegetables, fruit, dairy, eggs, meat and staples in Rasoi's own list, in English and Hindi names. Items it is sure of come ticked, others are offered as "Not sure" suggestions, and nothing is added until you confirm. Scan model (~<?= e((string)round((63642858 + 21872216) / 1e6)) ?> MB), once.</li>
      <li><strong>Voice cook mode</strong> (in any recipe's cook mode): say "next", "back", "repeat", "start timer" or "stop timer", holding the button or hands-free. The voice model understands English (also German, French, Spanish, Italian, Dutch and Polish) but not Hindi yet, so the commands are English for now. "Read steps aloud" uses your browser's own voice and needs no download. About <?= e((string)round((16919407 + 1241703) / 1e6)) ?> MB, once.</li>
      <li>The models are saved in this browser's storage and work offline after the first download. Clearing site data, or the Delete buttons below, removes them.</li>
    </ul>
  </section>

  <section class="panel credits-block" <?= ai_attrs('settings') ?> aria-labelledby="ai-models-title">
    <h2 id="ai-models-title" class="panel-title"><?= t('ai.models.title') ?></h2>
    <p class="note" data-ai-unsupported hidden><?= t('ai.unsupported') ?></p>
    <ul class="ai-models" data-ai-models data-ai-needs></ul>
    <p class="hint" data-ai-storage data-ai-needs></p>
  </section>
  <noscript><p class="note">On-device AI needs JavaScript.</p></noscript>

  <p class="hint"><a href="<?= e(url('licenses.php')) ?>"><?= t('footer.licenses') ?></a></p>
</main>
<?php render_footer();
