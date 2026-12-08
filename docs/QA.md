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
| v351 | `node tests/v351.test.js` | planner dish picker (partial / Hindi / typo names), list ignores nameless items | 7 |
| v351-browser | `node tests/v351.browser.test.js static /rasoi-` | Android back closes a Buy menu, 44 px touch targets on 10 pages and on recipe tag/breadcrumb links, Scan → "See what I can cook", pantry "See N recipes", Hindi /saved/ count, 404, skip link and nutrition note, planner "rajma" + Enter, cook mode: Android back with a timer running asks Keep running / Stop / Stay | 30 |
| hindi | `node tests/hindi.test.js` | every recipe/field/ingredient/step has Hindi, counts match, step numbers match English (`tools/check_hindi.py`), video data shape | 27 |
| v360-browser | `node tests/v360.browser.test.js static /rasoi- <hindi\|video\|touch>` | Hindi recipe, switch, scaler, cook mode, list, planner, kitchen, search, offline; video sheet (no YouTube request before tap, youtube-nocookie iframe, chips, back/Esc closes and removes iframe, hide setting); A16/A17 touch targets | 30 / 24 / 7 |
| v370 | `node tests/v370.test.js` | planner logic: week roll-over + copy last week, locks, servings, recent picks, picker search (Hindi, typos, Hinglish, chips, profile), Fill my week (diet, avoid, no repeats, regions, Kitchen, use-soon), shuffle one / shuffle week, week list minus the Kitchen | 23 |
| v370-browser | `node tests/v370.browser.test.js static /rasoi- <picker\|fill\|list\|week\|hindi\|touch\|offline\|home\|pantry>` | planner dish picker sheet, Fill my week, shuffle / swap / lock, servings stepper, Add week to shopping list minus the Kitchen, copy last week, Hindi, 44 px at 360/390, offline; home first card above the fold; pantry → one Scan link | 23 / 20 / 5 / 5 / 11 / 16 / 4 / 12 / 4 |
| PHP smoke + browser | `bash tests/smoke.sh`, `node tests/browser.test.js` | the legacy PHP edition (needs a MariaDB-backed install) | 176 + 97, not re-run for v3.4 |

**v3.5.0 total: 1,699 checks, 0 failures** (2026-12-05, PHP 8.4, headless Chromium 156).

**v3.5.1 total: 1,738 checks counted suite by suite, 0 failures** (2026-12-06, PHP 8.4.28, headless Chromium 156). Run the browser suites one or two at a time: `static.test.js` can report a stray `ERR_FAILED` image load when several suites share one Chromium.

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

## v3.5.1 (2026-12-06): full audit fixes

From the audit in `work/AUDIT-v35.md` (project workspace). Each fix has a regression test written first.

| Found | Fix | Test |
|---|---|---|
| After a deploy, a page could open in its pre-deploy version for up to 10 minutes (GitHub Pages sends `max-age=600`; the worker's network-first fetch used the HTTP cache), with old asset hashes, and that stale copy was kept for offline | Page navigations and "warm" fetches use `cache: 'no-cache'` (revalidate, a cheap 304) | `sw.test.js` A1 |
| Android back with a Buy menu open left the recipe page | An open Buy menu registers a `CloseWatcher`; back closes the menu | `v351.browser` A2 |
| Small buttons were 36 px, the servings stepper and planner remove 40 px, the brand 34 px, planner boxes 42 px | 44 px on touch screens (`pointer: coarse`) | `v351.browser` A3 |
| Scan → "Add to Kitchen" ended at "Open Kitchen" | Adds **See what I can cook** (catalogue filtered to what the kitchen can cook now) | `v351.browser` A4 |
| Pantry: after picking ingredients the matches were a screen or more below, with no sign of them | A sticky **See N recipes** button jumps to them (phones only) | `v351.browser` A5 |
| `/saved/` count was English in Hindi mode (`catalogue.js` overwrote the bilingual count); the 404 page was English only | Both write both languages | `v351.browser` A6 |
| Planner took exact titles only: "rajma" + Enter said "Pick a dish" and the text vanished | `Rasoi.pickDish`: exact title, else the most popular title containing the words (English or Hindi), else the best search match | `v351.test` A11, `v351.browser` A11 |
| A nameless list item (old or hand-edited data) showed "undefined" | `List.data()` drops it | `v351.test` A13 |
| Recipe region/cuisine/course links and diet/festival tag pills were 22–27 px tall on phones | 44 px on touch screens; mouse users keep the compact pills | `v351.browser` A3b |
| "Skip to content" and the recipe nutrition note were English in Hindi mode | Both languages (`a11y.skip`, `r.nutrihint`) | `v351.browser` A14 |
| Cook mode: Android back with a timer running silently stopped it | Back asks **A timer is still running**: Keep running in background / Stop timer and leave / Stay in cook mode (a `CloseWatcher` while an un-kept timer runs) | `v351.browser` A15 |

Dark mode was checked by computed WCAG contrast (`work/audit35/contrast.js`) on home, a recipe, Kitchen, Scan, Planner and cook mode at 390 px, in English and Hindi, empty and with kitchen items and a plan: no text below AA (tightest 5.06:1, white on chilli buttons).

## v3.6.0 (2026-12-07): Hindi recipe content, recipe videos, A16/A17

- **Hindi recipe content** ([HINDI.md](HINDI.md)): all 302 recipes fully in Hindi (1,483 steps, 3,466 ingredients, 1,670 notes, 1,604 text fields) from `tools/recipes_hi.json`, rendered side by side so the switch needs no reload and works offline. Checked by `tests/hindi.test.js` (completeness + numeric parity) and `v360-browser hindi`.
- **Recipe videos** ([VIDEOS.md](VIDEOS.md)): a Watch video button opens a sheet with a lazy `youtube-nocookie.com` iframe; nothing from YouTube loads before the tap. 262 recipes have a Hindi video, 289 an English one, 1 regional only, 3 none (Search on YouTube). Checked by `v360-browser video`.
- **A16/A17** touch targets: `v360-browser touch`.

Release run (2026-12-07, clean `php tools/build_static.php`, headless Chromium 156 at 390 px): v360-browser video 24, hindi 30, touch 7; hindi 27; sw 14; static 136; regress 77; brand 72 — 0 failures. Screenshots `docs/screenshots/v360-hindi.png` (chole, Hindi ingredients) and `v360-video.png` (video sheet with the YouTube player poster, through the sandbox proxy).


## v3.6.1 (2026-12-07): ingredient rows line up, tab bar

- **Ingredient rows** (user report, Android ~390 px): when a name wrapped to 2-3 lines the amount sat at the top of the row while the checkbox was centred on the whole row, so "2 cups" / "4" looked raised above the checkbox. Rows now share one first line (`--row-line`, the 44 px Add / Buy height on touch): checkbox, amount, the name's first line and the Add / Buy buttons are centred on it. Same for cook-mode mise en place and the shopping list (on phones the list keeps the amount as a small line above the name; the checkbox lines up with it). 44 px tap targets kept.
- **Tab bar** (same screenshot): the page showed through under the bottom tab bar (96 % background, and on edge-to-edge Android below it, behind the gesture bar). The bar is opaque, its background runs on below it, and `scroll-padding-bottom` keeps focused / scrolled-to controls ("Add the rest to list", "I cooked this") above it. They were never stuck behind it: the footer scrolls clear of the bar at 390x844.
- Checked by `tests/v361.browser.test.js` (rows: recipe en/hi x 360/390/430 x light/dark, scaled amounts, cook mode, list; nav). Screenshot `docs/screenshots/v361-ingredients.png` (aloo paratha, 390x844).

Release run (2026-12-07, clean `php tools/build_static.php`, headless Chromium 156): v361-browser 94; v360-browser touch 7, hindi 30, video 24; v351-browser 30; static 136; regress 77; brand 72; sw 14; v34-browser buy 13, timer 9, dialogs 6, kitchen 18, delete 13 — 0 failures.


## v3.7.0 (2026-12-08): planner upgrade, shorter home hero, one scan place

### Planner audit (390x844, touch, English and Hindi, before the change)

| # | Pain point | Now |
|---|---|---|
| 1 | Dishes were typed into 21 free-text boxes backed by a native `<datalist>`: it looks different on every Android browser, shows no photos, filters or recent/saved dishes, and in Hindi mode it listed only Hindi titles, so typing "rajma" suggested nothing. A miss ended in "Pick a dish from the suggestions". | A **dish picker sheet** per meal: search over all 302 dishes with the catalogue search (English, Hindi, Hinglish synonyms, typos: "biryni", "panner", "राजमा"), chips for Veg, 30 min or less and the five regions, and with an empty search **Recently planned**, **Saved**, **Popular for <meal>**, then the rest. Typing + Enter still takes the best match (the v3.5.1 fuzzy fallback). |
| 2 | Typed names ignored the profile: "biryni" planned Hyderabadi Chicken Dum Biryani for a vegetarian. | A veg / Jain / vegan profile opens the picker with Veg on; Fill my week and shuffle only pick dishes that fit the profile's diet and avoid list. |
| 3 | Planning a week meant 21 separate entries on a 2,915 px page with no way to jump to a day. | **Fill my week** plans every empty meal; a **day strip** (Mon–Sun, today marked) jumps to a day. |
| 4 | Servings was a number field (the keyboard opened for every change). | A − / + stepper per meal (44 px), starting at the profile's household size. |
| 5 | "Make shopping list" ignored the Kitchen, so everything in stock was bought again. | **Add week to shopping list** merges amounts across recipes and leaves off what the Kitchen has (partly covered lines ask only for the rest; stock is used up meal by meal, never counted twice). The list says what it added and how many items the Kitchen covered. |
| 6 | The plan had no week: last week's dishes stayed as "this week" forever and could not be reused. Clear week dropped everything. | A plan belongs to a week. A new week opens empty and the old one is kept: **Copy last week** fills the empty meals from it. Clear week keeps last week copyable (and has Undo). A pre-3.7 plan is kept as this week. |
| 7 | No way to change one planned dish except remove + retype. | Each meal has **Shuffle** (another dish by the same rules), **Swap** (the picker, replacing it) and **Lock** (kept when the week is shuffled). With every meal planned, Fill my week becomes **Shuffle week**. |

Found while testing: on Home in Hindi (360 and 390 px) and in English at 360 px the page was 4–6 px wider than the screen (a recipe card's text column grew past its grid track), which widened the layout viewport and the tab bar. Fixed (`minmax(0, 1fr)` track, the time line may wrap); `v370-browser home` checks the page is exactly the screen wide.

### What Fill my week does

`Rasoi.autoPlan` (assets/js/core.js): breakfast dishes at breakfast, mains or rice at lunch and dinner; no dish twice in the week while the pool lasts; lunch and dinner of a day from different regions, and no region piling up; dishes the Kitchen can cook now and dishes that use most of its stock first; items that expire within 3 days go into the next meals (from today); a little randomness so Shuffle gives a different week. Locked meals are never changed. Undo puts the week back.

### Home and pantry

- **Home hero on phones** (proposal 3 of the v3.5 audit): the title plus Scan your fridge · What can I cook? on one row. The intro text stays for screen readers; Plan the week is in the tab bar and Health goals in the footer. At 390x844 the first recipe card starts at y≈386 (was 715) and its title is fully visible.
- **One scan place** (proposal 1): the pantry's on-device scan panel is gone, with its scripts. "What can I cook?" has one compact **Scan your fridge instead** link to `/scan/?then=pantry`, where **Find recipes** becomes the main button and returns to the pantry with the picks ticked. Scan → Add to Kitchen → **See what I can cook** is unchanged.

Screenshots at 390x844: `docs/screenshots/v370-planner.png` (a filled week), `v370-picker.png` (the picker, "paneer", Veg on), `v370-home.png` (home above the fold). `node tools/screenshots_v370.js` makes them from a build.

Release run (2026-12-08, clean `php tools/build_static.php`, PHP 8.4.28, headless Chromium 156, each suite on its own): v370 23; v370-browser picker 23, fill 20, list 5, week 5, hindi 11, touch 16, offline 4, home 12, pantry 4; v361-browser rows 86, nav 8; v360-browser hindi 30, video 24, touch 7; v351-browser 30; static 136; regress 77; brand 72; sw 14; hindi 27; v34-browser buy 13, timer 9, delete 13, dialogs 6, popular 11, scan 25, profile 11, kitchen 18; core 183; v2 14; v34 13; v351 7; kitchen 105; ai 26; ai-browser 38 (the pantry scan-panel checks moved to `/scan/`; the photo run is in scan-browser); scan-browser 22; kitchen-browser 67; health-browser 37; unit 75; features 266 — 0 failures.

### v3.7.1 — Hindi polish

All 302 Hindi recipes hand-reviewed (merged from `hindi-polish`; `tools/check_hindi.py --warn`: 302/302 reviewed, 0 problems, 0 warnings). Planner meal slots checked: lunch/dinner draw only from `main`/`rice` and breakfast only from `breakfast`; porridge-style one-pot meals (Zan, Galho, Sawhchiar, the khichdis) are traditionally eaten as lunch or dinner, so they keep their categories.

Release run (2026-12-08, clean `php tools/build_static.php`, headless Chromium 156, each suite on its own): hindi 27; v360-browser hindi 30; v370-browser hindi 11, picker 23; v361-browser rows 86; static 136; regress 77; brand 72; sw 14 — 0 failures.
