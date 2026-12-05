<?php
// Open-source licenses: the notices that bundled third-party software requires to be passed on (Apache-2.0 §4(a)
// the licence text, §4(d) the NOTICE file; MIT: the copyright and permission notice), printed as plain text from the
// files shipped in assets/vendor/, plus the licence of the scan model the browser downloads after opt-in (v3.5).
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
$scanVendor = __DIR__ . '/assets/vendor/ort/1.22.0/';
$scanLicense = (string)@file_get_contents($scanVendor . 'LICENSE');
// The scan model (image half, 4-bit weights) is MIT licensed; its files are downloaded from their pinned source after
// opt-in, never redistributed here. Recorded with its source, revision and SHA-256, like the NOTICE above.
$scanModel = "Smart Scan model: image encoder of CLIP ViT-B/32 (OpenAI), ONNX export with 4-bit weights by Xenova
"
    . "Source: https://huggingface.co/Xenova/clip-vit-base-patch32 (onnx/vision_model_q4.onnx)
"
    . "Revision: 6b7c523703ae26e39be4b03774966f8571c7f523
"
    . "SHA-256: 0769eb1d2f6f68927bbfa6e5330df4c4c3c112f89cd43eae28baafa9e6bd34b4
"
    . "Licence: MIT License

"
    . "Copyright (c) 2021 OpenAI

"
    . "Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the \"Software\"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

"
    . "The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

"
    . "THE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
";
?>
<main id="main" class="wrap credits-page licenses-page">
  <section class="intro intro-tight">
    <h1><?= t('footer.licenses') ?></h1>
    <p class="lede"><?= bi('Rasoi bundles some third-party open-source software. Its licences ask that the notices below are passed on with it.',
        'रसोई में कुछ खुले स्रोत वाला सॉफ़्टवेयर शामिल है। उसके लाइसेंस के अनुसार नीचे की सूचनाएँ साथ में दी जाती हैं।') ?></p>
  </section>

  <section class="panel credits-block" aria-labelledby="lic-ai">
    <h2 id="lic-ai" class="panel-title"><?= bi('Voice runtime and model', 'आवाज़ रनटाइम और मॉडल') ?></h2>
    <p><?= bi('Apache License 2.0. Notice:', 'Apache License 2.0। सूचना:') ?></p>
    <pre class="license-text" lang="en" data-license-text><?= e($notice) ?></pre>
    <details>
      <summary><?= bi('Full licence text (Apache License 2.0)', 'पूरा लाइसेंस पाठ (Apache License 2.0)') ?></summary>
      <pre class="license-text" lang="en" data-license-text><?= e($license) ?></pre>
    </details>
  </section>

  <section class="panel credits-block" aria-labelledby="lic-scan">
    <h2 id="lic-scan" class="panel-title"><?= bi('Smart Scan runtime and model', 'स्मार्ट स्कैन रनटाइम और मॉडल') ?></h2>
    <p><?= bi('MIT License. Runtime (bundled):', 'MIT License। रनटाइम (साथ में शामिल):') ?></p>
    <pre class="license-text" lang="en" data-license-text><?= e($scanLicense) ?></pre>
    <p class="hint"><a href="<?= e(url('assets/vendor/ort/1.22.0/ThirdPartyNotices.txt')) ?>" lang="en"><?= bi('Third-party notices of the runtime (text file)', 'रनटाइम की तृतीय-पक्ष सूचनाएँ (टेक्स्ट फ़ाइल)') ?></a></p>
    <p><?= bi('Model (downloaded after you turn Smart Scan on):', 'मॉडल (स्मार्ट स्कैन चालू करने के बाद डाउनलोड होता है):') ?></p>
    <pre class="license-text" lang="en" data-license-text><?= e($scanModel) ?></pre>
  </section>

  <section class="panel credits-block" aria-labelledby="lic-fonts">
    <h2 id="lic-fonts" class="panel-title"><?= bi('Fonts', 'फ़ॉन्ट') ?></h2>
    <p lang="en">Eczar (Rosetta Type, Vaibhav Singh) and Hind (Indian Type Foundry), SIL Open Font License 1.1.</p>
  </section>

  <p class="hint"><a href="<?= e(url('credits.php')) ?>"><?= bi('Photo credits', 'फ़ोटो श्रेय') ?></a></p>
</main>
<?php render_footer();
