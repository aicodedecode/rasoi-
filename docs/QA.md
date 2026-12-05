# QA

How Rasoi is checked before a release, and what v3.4 fixed. The bug log for the v3.4 phone pass is summarised at the end. Every bug fixed there has a regression test.

## Suites

Run each suite on its own. `tests/run-all.sh` runs them all in a few minutes, which is longer than some shells allow. The browser suites need headless Chromium (`chromium --headless --remote-debugging-port=9222 about:blank`) and a fresh static build (`php tools/build_static.php`). They serve `static/` themselves under `/rasoi-/` in a throw-away browser context.

| Suite | Command | What it covers | v3.4.0 |
|---|---|---|---|
| unit | `php tests/unit.php` | escaping, fractions, scaling, store URLs, CSRF | 75 |
| form | `php tests/form.php` | admin form validation | 17 |
| features | `php tests/features.php` | tags, ingredient keys, nutrition, similar, reviews, CSV, i18n | 266 |
| health | `php tests/health.php` | nutrient table, goal thresholds, `/health/` | 195 |
| core | `node tests/core.test.js` | scaling, list merge, search ranking (parity with PHP) | 183 |
| v2 | `node tests/v2.test.js` | pantry ranking, planner → list | 14 |
| sw | `node tests/sw.test.js` | service worker caches survive deploys, photos on view | 11 |
| photos | `node tests/photos.test.js` | every photo credited and freely licensed | 214 |
| ai | `node tests/ai.test.js` | Mirage labels → kitchen keys, voice commands | 26 |
| seed_check | `python3 tests/seed_check.test.py` | the seed builder rejects bad data | 20 |
| kitchen | `node tests/kitchen.test.js` | quick-add parser, units, merge, deduction, undo, backup | 105 |
| v34 | `node tests/v34.test.js` | `Rasoi.Store`, profile cleaning and diet fit, places/use-by/Use soon, history, bulk, produce catalogue, popularity | 13 |
| static | `node tests/static.test.js static /rasoi-` | the built site end to end, offline reading | 136 |
| regress | `node tests/regress.test.js static /rasoi-` | earlier audit bugs (360/390/768 px, dark, Hindi) | 77 |
| health-browser | `node tests/health.test.js static /rasoi-` | health hub, goal filter, nutrition panel | 37 |
| ai-browser | `node tests/ai.browser.test.js static /rasoi-` | real runtimes and models in Chromium (Smart Scan on "What can I cook?", voice, settings incl. the old scan model's Delete) | 43 |
| scan-browser | `node tests/scan.browser.test.js static /rasoi-` | v3.5 Smart Scan on `/scan/` with the real model: potato + red onion photo → potato + onion, never coconut, no non-food words, chips, amounts start at 1 with a unit you pick, confirm-before-add, `/scan/` cross-origin isolated; plus the user's own photo if `tests/fixtures/local/` has it | 22 |
| brand | `node tests/brand.test.js static /rasoi-` | no AI vendor/model names in i18n, every built page, manifest, rendered DOM (en + hi), error messages; /licenses/ notices | 72 |
| kitchen-browser | `node tests/kitchen.browser.test.js static /rasoi-` | quick add → preview → add, cook → deduct → undo | 67 |
| v34-browser | `node tests/v34.browser.test.js static /rasoi- <group>` | phone regressions with **real touch taps** at 390×844; groups buy 13, timer 9, delete 13, dialogs 6, popular 11, scan 25, profile 11, kitchen 18 | 106 |
| PHP smoke + browser | `bash tests/smoke.sh`, `node tests/browser.test.js` | the legacy PHP edition (needs a MariaDB-backed install) | 176 + 97, not re-run for v3.4 |

**v3.5.0 total: 1,699 checks, 0 failures** (2026-12-05, PHP 8.4, headless Chromium 156).

`node tools/scan_quality.js static` measures Smart Scan on the 17 fixture photos (see [SCAN.md](SCAN.md)), and `node tools/scan_calibrate.js <dump>` tunes its settings offline with a leave-one-out estimate. They are measurements, not pass/fail tests.

## Release checklist

1. `git status` is clean apart from the intended change. Run the suites above that touch it.
2. Bump `VERSION` in `sw.js` for a release (the static build appends a content hash: `rasoi-v3.4.0-static-<hash>`). Add any new page or asset to `PRECACHE` in `sw.js` **and** to the list in `tools/build_static.php`.
3. Do a clean build (`php tools/build_static.php` deletes `static/` first). Never copy files into `static/` by hand: asset URLs carry content hashes (`app.css?v=…`), and a hand-copied file keeps the old hash.
4. Run sw, static, regress, health-browser, ai-browser, brand, kitchen-browser and the v34-browser groups against the build.
5. Screenshots at 390×844 (`node tools/screenshots_v34.js`). Open each one and look for text breaking mid-word, overflow, clipped buttons and low contrast.
6. Publish: the build is the root of the `gh-pages` branch. Commit it from a temporary worktree and push `main` and `gh-pages` **fast-forward only** (never force).
7. After Pages deploys, check the live `sw.js` VERSION and that `/`, `/scan/` and `/profile/` return 200.

## Phone checklist (Android Chrome, by hand)

- Tap **Buy** on two ingredients: one menu at a time, and a tap elsewhere closes it.
- Tap + on an ingredient four times fast: it is on the list once, with one toast that closes by itself.
- Start a timer in cook mode and go back: the timer stops unless you chose **Keep running in background**.
- Delete three kitchen items in a row: one snackbar ("3 items deleted") with **Undo**, never a stack.
- **Scan:** take a photo with detection off. The picker opens with the photo visible; pick, adjust, **Add to Kitchen**.
- Turn Smart Scan on (Wi-Fi, about 86 MB), scan potatoes and onions: both ticked, no coconut, no "Also seen"; time a mixed basket (aim ≤ 5 s); check every tile name is whole (no "Capsicu-m") and the unit select fits. On `/ai/`, delete the **Old scan model** if it is listed.
- Home opens with Butter Chicken. Switch to हिंदी: the sort options are in Hindi.
- Install the app: the long-press shortcuts are Kitchen and Scan.
- Turn on airplane mode: Home, a recipe you opened, Kitchen, Scan (with the picker) and Profile still open.

## v3.4 bug log

Reported by the user on an Android phone, all fixed and covered by `tests/v34.browser.test.js`:

| Bug | Fix | Test |
|---|---|---|
| Buy popups stacked and did not close | One Buy menu at a time. It closes on a tap elsewhere, after choosing a store, or with Esc. | A2 |
| Toasts stacked when you tapped fast; Add to list added duplicates | One toast at a time (it replaces the last, closes in about 3 s), double taps ignored, Add to list / Add the rest / Add missing are toggles that read **Added ✓** | A1, A3, A4 |
| Cook-mode timers kept going after closing | Timers stop when you leave cook mode unless you choose **Keep running in background**. A kept timer shows a floating chip with Stop. | B1, B2 |
| Delete stacked confirm boxes and snackbars, and a double tap deleted the next row | Every delete or clear (kitchen, list, planner, import) acts at once with one shared **Undo** snackbar, no `confirm()`; a fast second tap is ignored | C1–C3 |
| Dialogs stacked; the page behind scrolled | Opening a dialog closes the others, the page behind a sheet is locked, Esc and Android back close it, `touch-action: manipulation` | D1–D3, G2 |
| Scan did not work on the phone | New `/scan/` page: EXIF-upright photo scaled to 768 px, opt-in on-device detection with a 45 s limit, and the manual picker whenever detection is off or fails | S0–S10 |
| Vegetable selection was hard | Picture picker with 86 items, groups, Hindi names, Hinglish and Devanagari search, a stepper per picked tile, 44 px targets | P1–P5 |
| Recipes were in A–Z order, not popular first | Popular-first order and a Sort control (`tools/popularity.json`, [POPULARITY.md](POPULARITY.md)) | F1–F3 |

Found while testing:

| Bug | Fix | Test |
|---|---|---|
| Recipe page hint said Tap "List", but phones show icon-only buttons | Hint reworded | G |
| The install shortcut opened the old pantry | Shortcuts are now Kitchen and Scan | G |
| Kitchen buttons were 36 px on phones | 44 px | K8 |
| The header overflowed at 768 px | Header fits at 360, 390 and 768 px in both languages | regress U8 and a sweep of 9 pages × 3 widths × 2 languages |
| Sort labels stayed in English in Hindi mode | Translated (लोकप्रिय…) | F5 |
| Servings did not follow the household size | Recipe pages and the planner open at the profile's servings. An empty profile keeps the recipe's own yield and never falls back to 1. | PR3 |
| Location chips drew a pill inside a pill (they reused the filter-chip class) | Own `.lchip` class | K3 |
| Restock button read "+5000 g" | Units tidied: "+5 kg" | K4 |
| Scan tiles broke names mid-word ("Capsicu / m") at 390 px | The tick is a badge on the icon, so the name gets the tile's width. All 86 names are measured to fit. | S3 |
| Unpicked picker tiles stretched to the height of picked ones and spread their text | Tiles align to the top | screenshot |
| `/scan/` loaded `ai.js` from the network even offline | `assets/js/ai.js` is precached | sw build |

Lighthouse (mobile, local static build served with gzip, 2026-12-04): Home 100 / 100 / 100 / 100 (performance, accessibility, best practices, SEO); `/scan/` 98 / 100 / 100 / 63. The SEO score is 63 because personal app pages (Scan, Kitchen, Profile) are deliberately `noindex`. Scan's CLS of 0.085 comes from the Devanagari font swapping in, and is under the 0.1 threshold.

## v3.5.0 (2026-12-05): Smart Scan engine

| Reported | Fix | Test |
|---|---|---|
| Photo of potatoes and red onions on a wire rack: "Coconut 60% sure, 7 pcs ≈ 2.8 kg" pre-ticked, "Also seen: gingerbread man cookie, cooling rack" ("It's showing wrong and not working") | New engine: image–text matching against the 86 catalogue items (English + Hindi prompts), whole photo + 2×2/3×3 crops, calibrated pre-tick bar, "Not sure" chips, background classes never shown, the old "Also seen" line removed; amounts start at 1 with a unit you pick | `tests/scan.browser.test.js`, `tests/ai.test.js`, `tools/scan_quality.js` (17 photos: 27/17 → 88/79 precision/recall) |
