<?php
// Open-source licenses: the notices that bundled third-party software requires to be passed on (Apache-2.0 §4(a)
// the licence text, §4(d) the NOTICE file), printed as plain text from the files shipped in assets/vendor/.
// No branding or promotion; the product UI elsewhere uses neutral names ("On-device AI", "Smart Scan").
declare(strict_types=1);
require __DIR__ . '/includes/bootstrap.php';
require __DIR__ . '/includes/layout.php';

render_header('Open-source licenses', [
    'canonical' => url('licenses.php'),
    'noindex' => true,
    'description' => 'Licence texts and notices for third-party software bundled with Rasoi.',
]);
$vendor = __DIR__ . '/assets/vendor/cactus/4.0.0/';
$notice = (string)@file_get_contents($vendor . 'NOTICE');
$license = (string)@file_get_contents($vendor . 'LICENSE');
?>
<main id="main" class="wrap credits-page licenses-page">
  <section class="intro intro-tight">
    <h1><?= t('footer.licenses') ?></h1>
    <p class="lede"><?= bi('Rasoi bundles some third-party open-source software. Its licences ask that the notices below are passed on with it.',
        'रसोई में कुछ खुले स्रोत वाला सॉफ़्टवेयर शामिल है। उसके लाइसेंस के अनुसार नीचे की सूचनाएँ साथ में दी जाती हैं।') ?></p>
  </section>

  <section class="panel credits-block" aria-labelledby="lic-ai">
    <h2 id="lic-ai" class="panel-title"><?= bi('On-device AI runtime and models', 'ऑन-डिवाइस AI रनटाइम और मॉडल') ?></h2>
    <p><?= bi('Apache License 2.0. Notice:', 'Apache License 2.0। सूचना:') ?></p>
    <pre class="license-text" lang="en" data-license-text><?= e($notice) ?></pre>
    <details>
      <summary><?= bi('Full licence text (Apache License 2.0)', 'पूरा लाइसेंस पाठ (Apache License 2.0)') ?></summary>
      <pre class="license-text" lang="en" data-license-text><?= e($license) ?></pre>
    </details>
  </section>

  <section class="panel credits-block" aria-labelledby="lic-fonts">
    <h2 id="lic-fonts" class="panel-title"><?= bi('Fonts', 'फ़ॉन्ट') ?></h2>
    <p lang="en">Eczar (Rosetta Type, Vaibhav Singh) and Hind (Indian Type Foundry), SIL Open Font License 1.1.</p>
  </section>

  <p class="hint"><a href="<?= e(url('credits.php')) ?>"><?= bi('Photo credits', 'फ़ोटो श्रेय') ?></a></p>
</main>
<?php render_footer();
