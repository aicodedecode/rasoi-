# Scan your fridge (`/scan/`)

**Scan** turns a photo of your fridge, sabzi basket or shelf into kitchen stock. It is reached from the **Scan your fridge** button on Home, the **Scan** button on the Kitchen page and the "Scan" install shortcut. Detection (**Smart Scan**) is optional and runs on the phone; whether or not it is on, you check every item before anything is saved.

| File | What it does |
|---|---|
| `scan.php` → `static/scan/index.html` | The page: camera and gallery inputs, the opt-in Smart Scan panel, the review grid, the "Not sure" chips |
| `assets/js/scan.js` | Photo decoding, the review grid (amount + unit the cook picks), the chips, Add to Kitchen / Find recipes |
| `assets/js/ai.js` (`Rasoi.ScanAI`) | Opt-in download, cropping the photo into views, talking to the scan worker; also the "What can I cook?" photo panel |
| `assets/js/scan-worker.js` | Web Worker: loads the pinned runtime and model (SHA-256 checked, Cache Storage `scan-models-v1`), runs the views, scores them |
| `assets/js/ai-core.js` (`RasoiAI.SCAN`, `scanViews`, `scanProbs`, `scanDecide`, `scanCoarseEnough`, `SCAN_CAL`) | The pure parts: pins, crops, scoring and the calibrated decision rule (unit-tested in `tests/ai.test.js`) |
| `assets/data/scan-labels.json` | One vector per kitchen key (86) and per background thing (44), made by `tools/scan_labels.js` from `tools/scan_vocab.json` |
| `assets/vendor/ort/1.22.0/` | The image runtime (MIT, unmodified, with `LICENSE` and `ThirdPartyNotices.txt`) |
| `assets/js/produce.js` + `assets/data/produce.json` | The manual picker and the defaults (place, shelf life, low mark) for 86 items |

## The engine (v3.5.0)

The pre-v3.5 engine was a small general vision-language model that described the photo in words, which were then mapped to kitchen keys. On a photo of potatoes and red onions on a wire rack it said "coconut" (and "gingerbread man cookie, cooling rack"), and it measured 27% precision / 17% recall on the fixtures below. It is gone from the scan path (it stays only as an "Old scan model (no longer used)" row on `/ai/` with a Delete button, for phones that still have it saved). Voice cook mode is unchanged.

Smart Scan now uses **zero-shot image–text matching restricted to Rasoi's own vocabulary**:

1. **Vocabulary.** Every one of the 86 picker items has English names and Hindi transliterations ("aloo potatoes", "pyaz onions", "phool gobi cauliflower", "bhindi okra", "palak spinach", "hari mirch green chillies"), each put into 8 prompt templates ("a photo of {}.", "a pile of {}.", "{} in a basket.", "{} at an Indian vegetable market.", "{} in a fridge."…). Their text vectors are averaged per item. 44 **background** things (a wire rack, a plastic bag, a person, cookies, bread, cooked dishes, and produce Rasoi does not stock such as zucchini, broccoli, sweet potatoes, yams, strawberries) give the model somewhere to put what is not an ingredient; they are never shown. The text side runs once at build time (`tools/scan_labels.js`), so the phone downloads only the image side.
2. **Views.** The photo (upright, ≤ 768 px) is looked at whole (centred square) and as overlapping 2×2 and 3×3 square crops, each 224 × 224, so one onion in a corner of a mixed basket gets a crop of its own. If the whole photo and all four 2×2 crops agree on one item (a tray of eggs, a pile of tomatoes), the 3×3 crops are skipped (5 views instead of 14). Very small photos skip crops that would only be a blur.
3. **Scoring.** Each view's vector is compared with every vocabulary vector (cosine × 100, softmax). Per item: its best view.
4. **Decision** (`RasoiAI.SCAN_CAL`, calibrated on the fixtures with `tools/scan_calibrate.js`): an item is **pre-ticked** only if it is the top class of at least one view and its best view is ≥ 30%, or the whole photo alone gives it ≥ 30%. Packets, powders and grains (salt, turmeric, rice, dal, milk…) are never pre-ticked. Up to 3 others are offered as **"Not sure — is it one of these?"** chips: those ≥ 30% next to ticked items, or ≥ 12% when nothing was sure (so the cook gets a start). A chip is only added when tapped.

**Model:** the image encoder of CLIP ViT-B/32 with 4-bit weights (`Xenova/clip-vit-base-patch32`, `onnx/vision_model_q4.onnx`, revision `6b7c523`, SHA-256 pinned, 63.6 MB, MIT). **Runtime:** ONNX Runtime Web 1.22.0 (MIT), WebGPU when the browser has a usable GPU adapter, otherwise WebAssembly with SIMD; if the GPU accepts the model but fails to run it, the worker falls back to the CPU once. Neither name appears in the UI: the page says **Smart Scan** and **Scan model (~86 MB)** (see [LICENSES.md](LICENSES.md)).

Why this one: MobileCLIP (faster, smaller) is licensed for non-commercial research only, so it was ruled out. The 8-bit export of the same model (89 MB, 111 MB with the runtime) scored 82% / 74% with the same settings, no better than the 4-bit one, and would have broken the ~90 MB budget. The newest runtime release (1.31) was not used because the runtime's source repository was taken private on 2026-11-17 while its owner investigates "malicious content"; 1.22.0 dates from May 2025.

## Flow

1. **Photo.** **Take a photo** opens the rear camera (`<input type=file accept="image/*" capture=environment>`). **Choose from gallery** has no `capture`. Any image the browser can decode is accepted, including files Android hands over with an empty MIME type. The photo is turned upright from its EXIF orientation and scaled so its longest side is at most **768 px**. The photo stays visible next to the results, and it never leaves the phone.
2. **Smart Scan (optional).** As above. Only catalogue items are ever shown; nothing that is not food (no "cooling rack", no "gingerbread man cookie"); the old "Also seen" line is gone.
3. **Review grid.** Each item gets a tile with its icon, English and Hindi names, "N% sure" (scan) / "You picked it" (chip) / "Added by you" (picker), an amount stepper and a **unit the cook picks** (pcs, kg, g, bunch, packet; l, ml for liquids), a tap to skip, and **Not this? Change**. A photo cannot count or weigh, so a scanned item starts at **1** in a whole unit (1 kg onions, 1 pcs cauliflower, 1 bunch spinach); switching to g or ml starts at 250. Items picked by hand keep the picker's amount. **Add more** opens the picker. Nothing is saved yet.
4. **Confirm.** **Add N to Kitchen** merges only the ticked items into the inventory, each with its usual place and a use-by date from `produce.json`. **Find recipes** ticks the items in **What can I cook?** (`/pantry/`) instead.

## Fallback: never a dead end

Smart Scan is **off until you turn it on** (a one-time download of about 86 MB: the 63.6 MB model from its pinned source plus the 21.9 MB runtime from this site, which GitHub Pages sends gzipped as about 5 MB; then it works offline). When it is off, unsupported (no WebAssembly, Worker, Cache Storage or secure context), still downloading, slower than **45 s**, or it fails, the page says so in plain words and opens the **manual picker** with the photo still on screen. When nothing is sure it shows the chips and the **Add more** button instead.

## Speed

The scan page is made **cross-origin isolated** by the service worker (it adds COOP/COEP headers to `/scan/` and to worker scripts, since GitHub Pages cannot send headers), which lets the runtime use several CPU threads. Only `/scan/` is isolated: it loads nothing from other sites, and isolation would break the grocery-shop popups elsewhere. On a first visit before the service worker is active, it runs on one thread.

Measured in headless Chromium on the 2-core desktop CPU of the build machine, no GPU (`tests/fixtures/scan/quality.json`, `tests/scan.browser.test.js`):

| Photo | Views | One thread | Two threads (isolated `/scan/`) |
|---|---|---|---|
| one kind of item (eggs, a pile of onions) | 5 | 2.0 s | 1.2 s |
| mixed basket or stall | 14 | 5.4–6.2 s | 4.6 s |

A mid-range Android phone (4 fast cores) on the CPU path should land around 2–5 s for a mixed photo with threads, slower on a first visit; with a usable GPU (Chrome on many recent phones) it is well under that. **This was not measured on a phone**; check it with the phone checklist in [QA.md](QA.md). The model loads once per visit (about 2–3 s after it is saved).

## Measured quality

`node tools/scan_quality.js static` runs the real scan model through the `/scan/` page on 17 freely licensed photos and scores what it **pre-ticks** against a hand-made list of what is visibly in each photo (`tests/fixtures/scan/truth.json`; look-alikes such as zucchini for cucumber are listed as "ok" and not counted as wrong ticks). The v3.4.1 engine is scored the same way on the same photos (`tests/fixtures/scan/quality-before-v341.json`). Precision / recall in %, measured on 2026-12-05:

| Photo (`tests/fixtures/`) | What is in it | v3.4.1 ticked | v3.5 ticked | v3.5 "Not sure" chips | v3.4.1 P / R | v3.5 P / R | v3.5 time |
|---|---|---|---|---|---|---|---|
| `scan/okra-potato-onion-tomato.jpg` | bhindi, potato, onion, tomato, raw banana | tomato, french beans, cucumber, bread | potato, bhindi, raw banana, spring onion | — | 25 / 20 | 75 / 60 | 6.2 s |
| `scan/colours-of-india-veg.jpg` | green chilli, tomato, onion, potato | tomato | tomato, capsicum | — | 100 / 25 | 100 / 25 | 5.6 s |
| `scan/sabzi-mandi.jpg` | tomato, carrot, capsicum, brinjal, cucumber, coriander leaves, potato | tomato, cabbage, mango, capsicum, cucumber | coriander leaves, methi leaves | — | 80 / 43 | 50 / 14 | 5.5 s |
| `scan/limes-gourds-brinjal.jpg` | lemon, brinjal | chicken | lauki, cucumber, lemon | guava | 0 / 0 | 67 / 50 | 5.5 s |
| `veg-bin.jpg` | brinjal, cucumber, tomato, carrot | tomato, cucumber, onion | tomato, brinjal, cucumber, capsicum | — | 67 / 50 | 75 / 75 | 5.5 s |
| `scan/potatoes-onions-vendor.jpg` | potato, onion | garlic, tomato, chickpeas | potato, onion | brinjal | 0 / 0 | 100 / 100 | 5.4 s |
| `scan/onions-pile.jpg` | onion | coconut | onion | — | 0 / 0 | 100 / 100 | 2.0 s |
| `scan/ooty-stall.jpg` | potato, tomato, french beans, onion | tomato, chicken | tomato, potato, onion | — | 50 / 25 | 100 / 75 | 5.4 s |
| `scan/tomatoes-koyambedu.jpg` | tomato | orange | tomato | — | 0 / 0 | 100 / 100 | 2.0 s |
| `scan/tomatoes-mandi.jpg` | tomato | — | apple, guava, tomato | chickpeas | 0 / 0 | 33 / 100 | 5.4 s |
| `scan/cauliflower.jpg` | cauliflower | capsicum | cauliflower | — | 0 / 0 | 100 / 100 | 2.0 s |
| `scan/okra-bucket.jpg` | bhindi | — | bhindi | — | 0 / 0 | 100 / 100 | 2.0 s |
| `scan/green-chillies.jpg` | green chilli | chicken, lemon | green chilli | — | 0 / 0 | 100 / 100 | 2.0 s |
| `scan/spinach-bunches.jpg` | spinach | — | mustard greens, spinach | — | 0 / 0 | 100 / 100 | 5.4 s |
| `scan/paneer-cubes.jpg` | paneer | — | paneer | — | 0 / 0 | 100 / 100 | 2.0 s |
| `scan/eggs-tray.jpg` | egg | egg | egg | — | 100 / 100 | 100 / 100 | 2.0 s |
| `scan/fridge-veg.jpg` | spinach, carrot, orange, lemon, brinjal | chicken, coconut, onion, tomato, carrot | carrot, orange | turmeric | 40 / 20 | 100 / 40 | 5.4 s |
| **Mean of 17** | | | | | **27 / 17** | **88 / 79** | 4.1 s (max 6.2) |

Counted over all items instead of per photo: v3.5 82% precision / 60% recall (v3.4.1: 40% / 24%). The settings were chosen on these same photos, so the honest estimate for photos it has never seen is the **leave-one-photo-out** result of `tools/scan_calibrate.js`: **90% precision, 76% recall** (settings chosen without the photo they are scored on).

In plain words: on a photo of one or two kinds of vegetable it now gets them right; on a busy market stall it ticks the two or three it is surest of and misses the rest; it still confuses look-alike greens (spinach, mustard greens, methi) and pale tomatoes with guava or apple. **This is why confirmation stays mandatory and the picker is one tap away.**

**The user's photo** (potatoes and red onions on a wire rack, a crop of their phone screenshot, kept only on the build machine in `tests/fixtures/local/`, never committed): **Potato 89% and Onion 58% ticked**, no chips, no coconut, no non-food words. v3.4.1 had returned "Coconut 60% sure, 7 pcs ≈ 2.8 kg" for the same photo.

The photos are from Wikimedia Commons (CC BY 2.0, CC BY-SA 3.0/4.0, CC0, public domain); authors, licences and source pages are in `tests/fixtures/scan/credits.json`. `veg-bin.jpg` is CC0. They are test fixtures and are not shipped in the site.

To re-measure after a vocabulary, model or setting change:

```bash
node tests/ai.browser.test.js static /rasoi-                  # fetches the pinned weights into tests/.models/ once
NODE_PATH=<scratch>/node_modules node tools/scan_labels.js    # after editing tools/scan_vocab.json (needs @huggingface/transformers@4.3.2)
php tools/build_static.php
node tools/scan_quality.js static --local --dump /tmp/scan-dump   # rewrites quality.json; --local adds tests/fixtures/local/
node tools/scan_calibrate.js /tmp/scan-dump --show                # best SCAN_CAL + leave-one-out, no browser needed
```

## Limits

- It recognises only the 86 catalogue items (and says nothing about anything else). Indian vegetables it rarely sees in photos (tinda, parwal, kundru, arbi) and packets are weak; pick them by hand.
- Amounts are not seen: everything starts at 1 and you set the amount and unit.
- Look-alikes: leafy greens, pale tomatoes, red onions vs beetroot (now prompted apart, but not perfect), zucchini vs cucumber.
- The first download is about 86 MB (about 69 MB over the wire), best on Wi-Fi.
- Use-by dates are cautious home estimates from `produce.json`; reminders, not safety rules.
- The page needs JavaScript.

## Updating from v3.4

Phones that had turned on the old Smart Scan must download the new scan model once: on `/scan/` tap **Enable on-device AI (~86 MB)** (or **Download** next to **Scan model** on **On-device AI**, `/ai/`). The old model still sits in the browser's storage until deleted: **On-device AI** → **Old scan model (no longer used)** → **Delete** frees about 22 MB.
