# Rasoi: Indian Recipe App

Home-style Indian recipes from every region, **most popular first**, with a servings scaler, one-tap grocery links, a "What can I cook?" pantry matcher, a **kitchen inventory** you fill by typing or speaking ("1kg gobi, 300gm chilli, 2 litre doodh") that cooking a recipe takes out of, a **Scan your fridge** page (photo → check what was found → kitchen, with a picture picker when detection is off), a **profile** that sets your servings, diet and region, a weekly meal planner, approximate nutrition, an English/Hindi switch, visitor reviews and a step-by-step cook mode. It installs on Android as an app and keeps the recipes you open for offline cooking.

**Rasoi is a static web app.** It is plain HTML, CSS and JS served from GitHub Pages, with no server, database or account. The recipes live in one data file, `tools/recipes.json`, and one command rebuilds the whole site from it. A packaged Android app is planned on top of the same static build. Until then, "Install app" from Chrome gives you the PWA.

**Live app: <https://aicodedecode.github.io/rasoi-/>**

Repository: <https://github.com/aicodedecode/rasoi->

Optional **on-device AI** (off until you turn it on): recognise vegetables, fruit, eggs, paneer and more in a fridge or sabzi photo on the Scan page (v3.5: image–text matching against Rasoi's own 86-item list), and cook hands-free with voice commands. It runs in your browser on bundled runtimes; nothing is uploaded.

**v3.6:** every recipe is fully in Hindi when हिंदी is selected (steps, ingredients, notes, cook mode, list), and each recipe has a **Watch video** button that opens a privacy-mode YouTube player only when tapped. See [docs/HINDI.md](docs/HINDI.md) and [docs/VIDEOS.md](docs/VIDEOS.md).

The repository also keeps the original **PHP + MySQL edition** (`*.php`, `admin/`, `database.sql`). It adds visitor reviews and an admin area. It is optional and legacy: it is still tested, but it is not how Rasoi is deployed. See [PHP edition (legacy, optional)](#php-edition-legacy-optional).

## Quick start (static web app)

You need PHP 8.1+ on the command line to render the templates (no web server and no MySQL), Python 3 to edit recipes, and Node 18+ with Chromium for the browser tests.

```bash
git clone https://github.com/aicodedecode/rasoi-.git rasoi && cd rasoi
php tools/build_static.php                 # tools/recipes.json -> ./static (base /rasoi-)

# preview: the site lives under the /rasoi-/ sub-path, as on GitHub Pages
mkdir -p /tmp/site && ln -sfn "$PWD/static" /tmp/site/rasoi-
(cd /tmp/site && python3 -m http.server 8100)  # open http://127.0.0.1:8100/rasoi-/
```

To serve it from a domain root instead, build with `--base=/` and serve `static/` directly.

## Features

### Recipes

- **302 seeded recipes** from every corner of India. By region: North 106, South 76, West 61, East 39, North-East 20. They cover 54 cuisine labels, including Punjabi, Kashmiri, Himachali, Garhwali, Kumaoni, Awadhi, Rajasthani, Sindhi, Bengali, Odia, Bihari, Jharkhandi, Assamese, Manipuri, Mizo, Naga, Khasi, Tripuri, Sikkimese, Arunachali, Tamil, Chettinad, Kerala, Karnataka, Kodava, Mangalorean, Andhra, Hyderabadi, Gujarati, Kutchi, Maharashtrian, Malvani, Parsi, Goan and Konkani. 244 are vegetarian and 58 non-vegetarian (10 of them egg dishes).
- **Every course:** mains and curries (107), sweets (37), breakfast (33), chutneys and sides (22), rice (19), snacks (19), drinks (17), breads (13), **salads (13)**, **soups (12)** and street food (10).
- **Each recipe has** a Hindi name, its cuisine, a spice level (none, mild, medium or hot), veg/non-veg (FSSAI-style mark), prep and cook time, servings, plan-ahead notes (soaking, marinating, fermenting), plating tips and **swaps & tips** (substitutions such as "no kudampuli? use tamarind", or how to make it Jain or vegan).
- **Diet and festival tags:** vegan (137), Jain (76), no onion-garlic (110), gluten-free (255), millet (14), easy to digest (14, sick-day food), and Navratri vrat, Diwali, Holi, Eid, Durga Puja, Onam, Pongal, Ganesh Chaturthi and Christmas. `tools/build_seed.py` refuses to build if a tag contradicts the ingredient list (for example "vegan" with ghee, or "Jain" with onion, potato or ginger).
- **Real dish photos (209 of 302), self-hosted.** Each photo was picked by hand from Wikimedia Commons to show that dish, under a licence that allows reuse (CC0, public domain, CC BY or CC BY-SA). They are downloaded once by `tools/fetch_photos.py`, cropped to 4:3 and served from this site as WebP (800 and 400 px wide, each under 80 KB), never hotlinked. Every recipe page shows a credit line under its photo (author, licence link, source page), and [/credits](https://aicodedecode.github.io/rasoi-/credits/) lists them all. Photos are `<img srcset sizes width height>` (no layout shift), lazy on the catalogue and eager with `fetchpriority=high` as the recipe page's hero. They are the `og:image` (an 800×600 JPEG, for link previews that don't take WebP) and the JSON-LD `image`.
- **SVG plate as the fallback.** 93 recipes (for example kosha mangsho, nadru yakhni, curd rice, patra, karanji and most of the health salads and soups) have no free photo that actually shows the dish, so they keep the generated brass-thali plate; `tools/photos.json` says why for each one. Its composition follows the dish (curry katori, rice mound, dosa, idli, vada, samosa, barfi, modak, puri, appam, chutney, pav, sweets, chai kulhad, lassi glass) and its colour comes from the recipe.

- **Popular first** ([docs/POPULARITY.md](docs/POPULARITY.md)): the catalogue opens with Butter Chicken, Paneer Butter Masala, Biryani, Dal Makhani and Masala Dosa, not A–Z. The order comes from `tools/popularity.json`, an editorial estimate (0–100), not measured data. **Sort** offers Popular, A–Z, Quickest and Highest protein (in Hindi too, and kept in the URL), and search ties break by popularity.

### Scan, picker and profile (v3.4)

- **Scan your fridge** (`/scan/`, [docs/SCAN.md](docs/SCAN.md)): take a photo or pick one from the gallery. It is turned upright from EXIF and scaled to 768 px on the phone. With **Smart Scan** turned on, the on-device scan model pre-ticks only what it is sure of and offers up to three **"Not sure — is it one of these?"** chips; either way you get a **review grid** (English and Hindi names, how sure it was, an amount stepper and a unit you pick, skip, **Not this? Change**) and nothing is saved until you tap **Add to Kitchen** or **Find recipes**. Measured on 17 photos (v3.5), 88% of pre-ticked items are right and it finds 79% of what is there (v3.4.1: 27% / 17%); confirmation stays mandatory and the manual picker is one tap away.
- **Picture picker** (`assets/data/produce.json`): 86 vegetables, fruits, dals and grains, masale, dairy and eggs, and meat and fish with emoji, Hindi names and Hinglish search (`pyaz`, `भिंडी`). Picked tiles get a quantity stepper. Each item knows its usual amount, where it is kept, its shelf life and its low-stock mark. Scan, the Kitchen and What can I cook? all use it.
- **Profile** (`/profile/`, the avatar in the header; saved on this phone, no login): how many people you cook for (recipes and the planner open at that many servings), diet (everything, vegetarian, veg + eggs, Jain, vegan, non-veg), foods to avoid, spice level, health goals, weight (for the protein calculator), home region (its popular dishes come first), language and units. The catalogue hides what does not fit and says so, with **Show all** for one visit. Recipe pages warn about anything on your avoid list.

### Cooking and shopping

- **Servings scaler** (1–50) that rounds the way a cook would (½, ¼, ⅓, and grams to the nearest 5).
- **Buy ingredients:** every ingredient opens URL-encoded search links for Blinkit, Zepto, BigBasket, Amazon India and JioMart.
- **Shopping list** (in `localStorage`, no account needed): merges matching items across recipes, lets you tick things off as you shop, and can be **shared on WhatsApp** or **printed**.
- **What can I cook?** (`/pantry.php`): pick common ingredients or type your own, in English or Hindi ("दही" finds curd, "onions" finds onion). Recipes are ranked by the share of their ingredients you already have. Each one lists what is missing, with buy links and one tap to add the missing items to your list. You can also tell it "I have the basics" (salt, sugar, oil, turmeric, chilli powder, cumin, mustard seeds, hing) or ask for vegetarian dishes only.
- **Kitchen inventory (रसोई भंडार)** (`/inventory/`, the **Kitchen** tab, `localStorage`): what is in your kitchen, with amounts. [docs/INVENTORY.md](docs/INVENTORY.md) explains how it works.
  - **Quick add by typing or speaking.** One box reads lists like "1kg gobi, 1kg salt, 300gm chilli, 2 litre doodh, 12 ande, aadha kilo pyaz, 250 g paneer". It understands Hinglish and Devanagari (*ek/do/teen, aadha, dedh, dhai, sawa, paune, paav = 250 g, dozen, gaddi*, एक किलो गोभी, २ लीटर दूध), numbers stuck to units (`300gm`) and speech without commas. It shows a preview where every line can be fixed. Ambiguous words ask which one ("chilli": green, dried red or powder; "dal": which dal).
  - **Voice:** the browser's speech recognition in **English (India) or हिंदी**, which in Chrome sends audio to Google, as the page says. Without it, **Phone voice (offline)** (the on-device voice model, English) is used if you downloaded it; otherwise the mic is hidden.
  - **The stock list:** search, sort, +/- steppers, edit, delete and a low-stock mark per item. **Running low** items go to the shopping list in one tap.
  - **I cooked this** on every recipe and on cook mode's Finished screen. It previews what comes out of the kitchen for the servings you chose, converting units through a per-ingredient weight table: 2 onions from stock kept in kg, salt in tsp from stock in g. Every line can be unticked or edited. Stock never goes below zero, shortfalls are listed, and **Undo** is one tap. A cooking history keeps the date, recipe, servings and amounts.
  - **Recipe status:** cards and recipe pages say **You have everything** or **Missing 2**. A **Can cook now** chip filters the catalogue, and **Add missing to shopping list** covers the rest. The pantry matcher can **use what's in my kitchen**.
  - **Where it is kept and use-by (v3.4):** fridge, freezer or pantry shelf for each item, with chips to filter by place; use-by dates from the picker's shelf life; a **Use soon** strip with recipes that use what is about to go off; **Restocked +5 kg** for low items; **Select** mode to move, finish or delete several at once; a change history with **Undo last change**; and **Pick from list** with the picture picker.
  - **Backup:** export and import the kitchen (and your profile) as JSON, or clear it all; every delete, clear and import has **Undo** instead of a confirm box.
- **Weekly meal planner** (`/planner.php`, `localStorage`): put dishes on breakfast, lunch and dinner for Monday to Sunday, set the servings for each, then **make one shopping list for the whole week**. Ingredients are scaled per entry and merged, so idli twice in the week becomes one line of idli rice. Any recipe page can also add itself to the planner.
- **Cook mode:** one step per screen with timers that keep running, an alarm, a screen wake lock, a "Get ready" checklist scaled to your servings and a **Finished!** screen.
- **Print-friendly recipe card:** the **Print card** button prints a clean two-column card of the recipe.

### Information

- **Approximate nutrition per serving**: kcal, protein, carbs, fat, fibre, iron, calcium, sodium, saturated fat and added sugar. It is worked out from each ingredient's grams and `tools/nutrients.json`, a 333-food table (208 rows straight from IFCT 2017, the rest from USDA FoodData Central), with unit-to-gram conversions per food. Deep-frying oil is counted as roughly what the food absorbs, and sodium includes the recipe's salt. The panel says "Approximate", shows how many ingredients were counted (all of them for every seeded recipe), and is not medical advice.
- **Health modes** ([docs/HEALTH.md](docs/HEALTH.md)): every recipe is tagged with the goals it meets, using thresholds from ICMR-NIN, WHO, DASH, ADA/RSSDI and ISSN. The goals are high-protein (≥ 20 g a meal, ≥ 10 g a light dish), weight-conscious, high-fibre (≥ 6 g), iron-rich (≥ 4 mg), diabetes-friendly, heart-healthy / low-sodium (≤ 600 mg), easy to digest, salads and soups. The **Health hub** (`/health/`) has a card for each goal: matching recipes sorted by the nutrient that matters, a short evidence-based tip (pair iron with vitamin C and keep tea an hour away; spread protein across meals; under 5 g of salt a day…) and, on the gym card, a protein calculator (1.6–2.2 g/kg). The catalogue gets health-goal chips and a **Health goal** filter (`?goal=diabetes`). Recipe pages show goal badges, a "For gym: X g protein" line, and "General guidance, not medical advice; follow your doctor/dietitian" next to any diabetes or BP badge. Current goal counts: high-protein 61, weight-conscious 56, high-fibre 96, iron-rich 38, diabetes-friendly 57, heart-healthy 52, easy to digest 22, salads 13, soups 14. Everything is in Hindi too. `php tools/check_nutrients.php` warns about ingredients with no nutrient data.
- **Similar recipes:** four suggestions on each recipe page, ranked by shared ingredients, course, region and diet.
- **Search that ranks:** results come best match first. A word in the English or Hindi title counts most, then the cuisine and tags, then the ingredients, then the description; an exact word beats the start of a word, which beats a synonym, which beats a typo, and the whole query in the title ("butter chicken") or every word in the title gets a bonus. Ties keep the catalogue order. It knows Hinglish and regional names (aloo/potato, ragi/nachni/mandua/finger millet, jowar, bajra, soya/nutrela, lauki/ghiya/dudhi/bottle gourd, bhindi/okra/lady finger, karela, arbi/colocasia, moong, masoor, toor/arhar, urad, sprouts, drumstick/moringa/sahjan and more), forgives a typo or two (biriyani, chiken, panner), and turns filter words into filters: "high protein dal" searches dal with the high-protein goal, "quick breakfast" is breakfast under 30 minutes, and jain, vegan, no onion garlic, diabetic, sugar free, veg / non veg, salad, soup, sweets, south indian and similar work the same way (rule-based and offline; `search_intent_rules()`). Results update as you type (150 ms), with a live count, matched words highlighted in card titles, up to six suggestions (recipes, cuisines, ingredients) in an accessible combobox, and "Did you mean …?" when nothing matches. The PHP edition (`includes/search.php`) and the browser (`assets/js/core.js`) share every rule and are checked result for result against each other.
- **Compact filters:** a sticky search bar with a **Filters** button (it shows how many filters are on), one sideways-scrolling row of quick chips (Veg, Under 30 min, High protein, Breakfast, Diabetes-friendly, Salads, Soups, Vegan, Jain, Sweets, Navratri) and one row of removable chips for the filters in use. **Filters** opens a bottom sheet on phones and a side panel on wider screens (a modal `<dialog>`: Esc, the Android back gesture, the backdrop or a swipe down close it) with Region, Veg/non-veg, Course, Total time, Spice, Health goal, Diet or festival and a searchable list of the 54 cuisines, **Clear all** and **Show N recipes**. Choices apply as you tap them. Everything is in Hindi too.
- **Ratings and reviews** *(PHP edition only)*: visitors leave 1–5 stars and a few words. Reviews stay hidden until an admin publishes them. The form needs no account or cookie, and it is CSRF-protected, rate-limited and filtered for spam (see [SECURITY.md](SECURITY.md)).

### On-device AI (optional)

Both helpers are hidden in browsers that can't run them (no WebAssembly, Web Workers, Cache Storage or a secure context), and nothing about them loads until you use them: the home and recipe pages carry no AI code at all, and the pantry and cook pages only load a small script that shows an **Enable on-device AI (~N MB)** button.

- **Smart Scan** (Scan and pantry pages, scan model, about 86 MB once): take a photo or pick one from the gallery. Since v3.5 the photo and overlapping crops of it are matched against the 86 picker items, described in English and Hindi transliteration ("aloo potatoes", "pyaz onions", "bhindi okra"), plus background things it should ignore; sure items come ticked, unsure ones are chips you tap, and nothing that is not food is shown. See [docs/SCAN.md](docs/SCAN.md).
- **Voice cook mode** (cook mode, voice model, about 18 MB once): hold **Hold to talk**, or turn on **Hands-free**, and say "next", "back"/"previous", "repeat", "start timer" or "stop timer". **Read steps aloud** speaks each step with the browser's own voice (Web Speech) and needs no download. The voice model understands English, German, French, Spanish, Italian, Dutch and Polish but **not Hindi**, so the commands are English only for now (the parser already knows agla, peeche, timer shuru, ruko and दोबारा for when a model can hear them).
- **How Smart Scan runs (v3.5):** the image half of a 4-bit CLIP ViT-B/32 model (MIT, pinned revision + SHA-256, 63.6 MB, from Hugging Face after opt-in) on ONNX Runtime Web 1.22.0 (MIT, vendored unmodified in `assets/vendor/ort/1.22.0/`, WebGPU or WebAssembly) in `assets/js/scan-worker.js`; both kept in Cache Storage `scan-models-v1`. The text half ran once at build time (`tools/scan_labels.js` → `assets/data/scan-labels.json`). The service worker makes `/scan/` cross-origin isolated so the runtime can use several threads.
- **How voice runs:** Cactus 4.0.0 (`cactus.js` 63 KB + `cactus.wasm` 1.24 MB, Apache-2.0, unmodified, under `assets/vendor/cactus/4.0.0/` with its LICENSE and a NOTICE) runs in a Web Worker (`assets/js/ai-worker.js`), one per model. The build is single-threaded without SharedArrayBuffer, so it works on GitHub Pages without COOP/COEP headers. The weights download from Hugging Face at pinned revisions (`Cactus-Compute/mirage@3d03cee`, `Cactus-Compute/whistle@88cb00e`; CORS allowed), with a progress bar and **Cancel**, are checked against their SHA-256, and are kept in Cache Storage (`cactus-models-4.0.0`) so later visits and offline use load them from the device. The **On-device AI** page (footer link, `/ai/`) shows what is saved and deletes it. Photos and audio never leave the device.
- **Naming in the UI (v3.4.1):** pages, both languages, toasts, error messages, the manifest and meta tags use neutral names only (On-device AI, Smart Scan, Voice cook mode, Phone voice (offline), Scan model, Voice model); the engine and model names stay in code identifiers, file paths and comments, which are not shown. Worker errors are mapped to plain advice (`RasoiAI.userError()` → `ai.err.*`) so no file or model name is echoed. `tests/brand.test.js` enforces this. The licences the bundled runtime needs are on **Open-source licenses** (footer link, `/licenses/`); see [docs/LICENSES.md](docs/LICENSES.md).
- The optional natural-language search with Needle 3 was not built.

### Language and install

- **English / हिंदी switch** in the header. It changes the labels and recipe names and is remembered on the device. Every page carries both languages and CSS shows one, so there is no flash and it also works offline. The Hind Devanagari font is self-hosted and only loads when Hindi text is shown.
- **Installable PWA:** it has a web app manifest, maskable icons and app shortcuts (Kitchen, Scan, planner, list), so Android offers "Install app". A service worker precaches the app shell and keeps the last 120 recipes you opened, so they open **offline**, as do the list, planner, pantry, Kitchen, Scan (with the picker) and profile. Photos are cached as you view them (up to 150, oldest dropped first), not precached. A page you have never opened shows a friendly offline screen. The service worker respects the strict CSP.

### SEO

- **Clean URLs:** `/recipe/paneer-butter-masala` and `/cook/paneer-butter-masala` (through `.htaccess`). The old `recipe.php?r=…` links still work and point to the clean URL as canonical.
- **Meta, OpenGraph and Twitter tags** with a share card image, plus **JSON-LD `Recipe`** data on every recipe: ingredients, steps, times, yield, nutrition, suitable diets and, once reviews are published, `aggregateRating`.
- **`/sitemap.xml`** (home, pantry, planner and every recipe) and **`/robots.txt`** (which keeps out the admin area).

### Admin (`/admin/`, PHP edition only)

- **Dashboard:** recipe and review counts, reviews waiting, average rating, reviews this week, bars by region, course, tag and cuisine, top-rated dishes and the latest reviews.
- **Recipes:** add, edit and delete recipes with their ingredients and steps, including the Hindi name, cuisine, spice level, tags and swaps & tips.
- **Reviews:** filter by status, then publish, reject or delete in bulk.
- **CSV import / export:** export every recipe as a UTF-8 CSV (Excel shows Hindi correctly). Import a CSV with a **dry run**, choose to skip or replace existing recipes (matched by slug), and get row-by-row validation. The import is all-or-nothing, so a file with errors changes nothing. The format is described on the page.
- **Security:** password-hashed login (Argon2id or bcrypt), CSRF tokens on every form, login throttling and hardened sessions.

### Design

The design uses a warm "masala dabba" palette (turmeric, chilli, cardamom, jaggery ink on paper) and the Eczar and Hind typefaces (both from Indian type foundries, self-hosted). It is mobile-first: on phones the five sections move to a bottom tab bar within thumb reach. It has automatic dark mode, visible focus, 44px touch targets and reduced-motion support.

## Screenshots

| Catalogue | Recipe | Nutrition, swaps, similar |
|---|---|---|
| ![Catalogue](docs/screenshots/catalogue-desktop.png) | ![Recipe](docs/screenshots/recipe-desktop.png) | ![Nutrition](docs/screenshots/recipe-nutrition-desktop.png) |

| What can I cook? | Weekly planner | Reviews |
|---|---|---|
| ![Pantry](docs/screenshots/pantry-desktop.png) | ![Planner](docs/screenshots/planner-desktop.png) | ![Reviews](docs/screenshots/reviews-desktop.png) |

| Jain filter (mobile) | Hindi (mobile) | Pantry (mobile) | Week as a list | Dark mode |
|---|---|---|---|---|
| ![Mobile catalogue](docs/screenshots/catalogue-mobile.png) | ![Hindi](docs/screenshots/recipe-hindi-mobile.png) | ![Pantry mobile](docs/screenshots/pantry-mobile.png) | ![List](docs/screenshots/list-mobile.png) | ![Dark](docs/screenshots/recipe-dark-mobile.png) |

| Cook mode | Finished | Admin dashboard | CSV import / export |
|---|---|---|---|
| ![Cook mode](docs/screenshots/cook-mode-mobile.png) | ![Finished](docs/screenshots/finished-mobile.png) | ![Dashboard](docs/screenshots/admin-dashboard-desktop.png) | ![CSV](docs/screenshots/admin-csv-desktop.png) |

| Kitchen (mobile) | Quick add preview | I cooked this | Kitchen, dark | रसोई भंडार (Hindi) |
|---|---|---|---|---|
| ![Kitchen](docs/screenshots/inventory-kitchen-mobile.png) | ![Quick add](docs/screenshots/inventory-quickadd-mobile.png) | ![Deduction sheet](docs/screenshots/inventory-cook-sheet-mobile.png) | ![Kitchen dark](docs/screenshots/inventory-kitchen-dark-mobile.png) | ![Kitchen Hindi](docs/screenshots/inventory-kitchen-hindi-mobile.png) |

| Smart Scan v3.5 (potatoes + red onions) |
|---|
| ![Scan v3.5](docs/screenshots/v350-scan.png) |

| Popular first + Scan (v3.4) | Scan review | Picture picker | Profile | Use soon | Undo snackbar |
|---|---|---|---|---|---|
| ![Home](docs/screenshots/v34-home.png) | ![Scan review](docs/screenshots/v34-scan-review.png) | ![Picker](docs/screenshots/v34-picker.png) | ![Profile](docs/screenshots/v34-profile.png) | ![Use soon](docs/screenshots/v34-kitchen-usesoon.png) | ![Undo](docs/screenshots/v34-undo-snackbar.png) |

The v3.4 shots come from the static build at 390×844: `node tools/screenshots_v34.js static /rasoi-` (the scan review is a real Mirage run on `tests/fixtures/scan/sabzi-mandi.jpg`, CC BY-SA 4.0, Avinash Singh).
The kitchen shots come from the static build: `node tools/screenshots_inventory.js` (390×844).
To regenerate the screenshots, start the app and headless Chromium, then run `node tools/screenshots.js http://127.0.0.1:8000`. For the admin shots, also set `ADMIN_COOKIE=rasoi_admin=<session id>`.

## The static web app (GitHub Pages)

`tools/build_static.php` renders the app's own templates once, with the same CSS, JS, fonts and SVG plates, and writes plain files under `static/`:

| Path | What |
|---|---|
| `index.html`, `saved/` | catalogue. The home page ships its first 24 cards and loads the rest from `data/cards.html` on "Show all", on scrolling near the end or as soon as a filter is used (keeps the home document small with 300+ recipes). Ranked search, autocomplete, quick chips and the filter sheet run in the browser (`assets/js/static.js`, `assets/js/finder.js`), with `?q=&region=…` URLs you can share |
| `recipe/<slug>/index.html` | one pre-rendered page per recipe (for SEO): canonical URL, OpenGraph/Twitter tags and JSON-LD `Recipe` |
| `cook/<slug>/index.html` | cook mode; `?servings=` rescales the checklist and steps in the browser |
| `pantry/`, `inventory/`, `planner/`, `list/`, `offline/`, `404.html` | pantry matcher, kitchen inventory, weekly planner, shopping list, offline screen, not-found page |
| `api/recipes.json` | the recipe index the pantry, planner and kitchen read, with per-ingredient unit weights (`units`) and `tools/kitchen_units.json` (`kitchen`) |
| `data/recipes.json` | full export of every recipe: ingredients with buy links and Hindi names, steps and timers, nutrition, tags, swaps, similar recipes and the SVG plate. It is also the data source for the planned Android app |
| `assets/art/<slug>.svg` | the card plates as small cacheable files, loaded lazily by the catalogue |
| `assets/photos/<slug>-800.webp`, `-400.webp`, `-og.jpg` | the recipe photos (cached on view by the service worker, not precached) |
| `health/` | the Health hub: recipes by health goal, tips, protein calculator ([docs/HEALTH.md](docs/HEALTH.md)) |
| `credits/`, `ai/`, `licenses/` | photo, font and data credits; on-device AI settings (models saved, delete); open-source licence notices |
| `assets/vendor/cactus/4.0.0/` | the Cactus WebAssembly runtime with its LICENSE and NOTICE |
| `manifest.webmanifest`, `sw.js` | PWA, with the service worker scoped to the base path (`/rasoi-/`) |
| `sitemap.xml`, `robots.txt`, `.nojekyll` | sitemap with `https://aicodedecode.github.io/rasoi-/` URLs |

Everything works under the `/rasoi-/` sub-path: the English/हिंदी switch, favourites, the scaler, buy links, the shopping list (merge, WhatsApp, print), pantry, planner → list, cook mode with timers, and offline reading of pages you have opened. Visitor reviews and the admin area need a server, so they are not part of the static app.

### Change recipes, rebuild and publish

`tools/recipes.json` is the canonical dataset. It is generated from the Python sources, which are easier to edit, and the build needs no database:

```bash
# 1. edit a tools/recipes_*.py file (recipes_data, recipes_more, recipes_north/south/east/west, recipes_health), then:
python3 tools/build_seed.py                # checks tags vs ingredients, timers, units, missing ingredients;
                                           # writes tools/recipes.json (+ database.sql and tests/fixtures/seed.json)
# 2. render the site (no MySQL; PHP CLI only)
php tools/build_static.php                 # -> ./static (git-ignored), base /rasoi-
#   --out=DIR  --base=/my-path  --origin=https://example.org   for another host or path ("--base=/" for a domain root)
#   --data=FILE   build from another JSON file   |   --from-db   build from the MySQL database in config.php (PHP edition)

# 3. check it in headless Chromium (serves ./static like GitHub Pages and goes offline half-way)
chromium --headless --remote-debugging-port=9222 about:blank &
node tests/static.test.js static /rasoi-
node tests/regress.test.js static /rasoi-

# 4. publish: the build output is the root of the gh-pages branch
git worktree add ../rasoi-gh-pages gh-pages
rsync -a --delete --exclude .git static/ ../rasoi-gh-pages/
cd ../rasoi-gh-pages && git add -A && git commit -m "Static build" && git push origin gh-pages
```

**Photos:** the picks live in `tools/photos.json` (`"photos": {slug: {"file": "File:…"}}`, plus `"fallback": {slug: reason}`). To change one, set its Commons `file` (and optionally `focus_y`, 0–1, for where a tall photo is cropped), then run `python3 tools/fetch_photos.py`. It reads the author, licence and source page from the Commons API (`imageinfo` + `extmetadata`), refuses anything that isn't CC0, public domain, CC BY or CC BY-SA, and writes the three files to `assets/photos/`. `python3 tools/fetch_photos.py --check` verifies everything offline (it runs in `tests/run-all.sh`).

`build_seed.py` refuses to write anything if a recipe breaks a data rule (for example "vegan" with ghee, a step timer that does not match its text, or a step that uses an ingredient that is not in the list).

GitHub Pages serves the `gh-pages` branch from its root (*Settings → Pages → Deploy from a branch → gh-pages / (root)*). The build derives the service worker's cache version from the files it precaches, so every deploy that changes them refreshes installed apps by itself, and the pages saved for offline reading survive the update.

## PHP edition (legacy, optional)

The original server edition is kept in the repository and covered by the test suites, but Rasoi is not deployed this way. Use it only if you want visitor reviews and the admin area (dashboard, recipe editing, review moderation, CSV import/export) on PHP hosting such as Hostinger. It reads the same recipes, imported from `database.sql`.

### Requirements

- PHP **8.1+** with `pdo_mysql` and `mbstring` (Hostinger's default PHP versions work)
- MySQL 5.7+ / MariaDB 10.3+
- Apache or LiteSpeed for the `.htaccess` rules (Hostinger uses LiteSpeed). Clean URLs need `mod_rewrite`. If your host lacks it, set `'pretty_urls' => false` in `config.php`.

### Local setup

```bash
git clone https://github.com/aicodedecode/rasoi-.git rasoi && cd rasoi
cp config.sample.php config.php          # then edit the db block

# Create a database and user (example for MySQL/MariaDB)
mysql -u root -p -e "CREATE DATABASE rasoi CHARACTER SET utf8mb4;
  CREATE USER 'rasoi'@'localhost' IDENTIFIED BY 'choose-a-password';
  GRANT ALL ON rasoi.* TO 'rasoi'@'localhost';"

# Run with PHP's built-in server. The router mirrors the .htaccess rules (deny list + clean URLs).
php -S 127.0.0.1:8000 tools/dev-router.php
```

Open <http://127.0.0.1:8000/install.php>. Enter the database password from `config.php` (this proves you own the site), choose an admin username and password, and press **Install**. That imports `database.sql` (the schema and 302 recipes) and creates your admin.

You can also import `database.sql` yourself (`mysql -u rasoi -p rasoi < database.sql`) and create the admin from the command line:

```bash
php tools/create_admin.php chef          # prompts for the password (hidden)
```

#### Upgrading from v1 (29 recipes)

Back up first. Then import the new `database.sql` in phpMyAdmin (or with `mysql … < database.sql`). It replaces the recipe, ingredient, step and review tables with the current schema and the 302 recipes, and it keeps your `admins` table, so your login still works. Recipes you added yourself in v1 are replaced too, so export them first or re-enter them. Finally, add `pretty_urls` and `app_secret` to your `config.php` (see `config.sample.php`).

### Deploying to Hostinger (shared hosting)

1. **Create the database:** hPanel → *Websites → Manage → Databases → MySQL Databases*. Create a database and user, and note the full names (they look like `u123456789_rasoi`). The host is `localhost`.
2. **Upload the files:** hPanel → *Files → File Manager* → `public_html/` (or a sub-folder such as `public_html/recipes/`). Upload a zip of the repository and extract it. You can also connect via *Git* in hPanel and deploy from `https://github.com/aicodedecode/rasoi-`.
3. **Configure:** in File Manager, copy `config.sample.php` to `config.php` and fill in the database name, user and password. Leave `base_path` as `null` (it is auto-detected, sub-folders included). Set `app_secret` to 64 random hex characters (`php -r "echo bin2hex(random_bytes(32));"`). It signs review forms and hashes visitor IPs.
4. **PHP version:** hPanel → *Advanced → PHP Configuration*. Choose PHP 8.1 or newer.
5. **Install:** visit `https://your-domain/install.php` (or `/recipes/install.php`), enter the DB password, and create your admin.
6. **Delete `install.php`** from File Manager. It locks itself once an admin exists, but there is no reason to leave it online.
7. **HTTPS:** enable the free SSL in hPanel. Then set `'force_https' => true` and `'canonical_host' => 'your-domain'` in `config.php`. The canonical host is also used for the sitemap, canonical links and OpenGraph URLs. HTTPS is required for the service worker, the offline mode and "Install app".
8. **Sub-folder installs:** if `/recipe/…` links return 404, add `RewriteBase /recipes/` under `RewriteEngine On` in `.htaccess`.
9. **Search engines:** submit `https://your-domain/sitemap.xml` in Google Search Console.
10. Sign in at `https://your-domain/admin/` to see the dashboard, moderate reviews and add recipes.

**Forgot the admin password?** Use hPanel → *Advanced → SSH Access*, then run `php tools/create_admin.php <username>` in the site folder. Or import a fresh admin row from phpMyAdmin with a hash made by `php -r "echo password_hash('new-password', PASSWORD_DEFAULT);"`.

### Admin credentials

There is **no default admin account or password**. You create the first admin during install (a password of at least 10 characters, stored only as an Argon2id or bcrypt hash). `database.sql` does not seed any user. `config.php` (database credentials and app secret) is git-ignored and blocked from the web by `.htaccess`.

## Project layout

```
tools/           recipes.json (canonical data) <- recipes_*.py via build_seed.py;
                 nutrients.json (ingredient nutrient table, IFCT 2017) <- make_nutrients.py; check_nutrients.php;
                 photos.json + fetch_photos.py (recipe photos from Wikimedia Commons);
                 kitchen_units.json (piece weights, densities, "to taste" defaults, ambiguous words) + kitchen_fixture.php;
                 popularity.json (editorial popularity scores, docs/POPULARITY.md); scan_quality.js (measures Scan on tests/fixtures/scan/);
                 build_static.php (the static web app); create_admin.php, dev-router.php, screenshots.js, screenshots_inventory.js, screenshots_v34.js
static/          build output (git-ignored), published to the gh-pages branch
assets/          css/app.css, js/ (lang, core, app, static, catalogue, recipe, list, cook, pantry, planner, admin,
                 kitchen (inventory logic), inventory (Kitchen page), cooked (I cooked this, card status),
                 ai-core, ai, ai-worker, produce (picture picker), scan (Scan page), profile), data/produce.json,
                 fonts/, img/, photos/, vendor/cactus/4.0.0/
tests/           unit.php, form.php, features.php, search_dump.php, core.test.js, v2.test.js, regress.test.js, sw.test.js,
                 photos.test.js, ai.test.js, ai.browser.test.js, seed_check.test.py, static.test.js, smoke.sh,
                 kitchen.test.js, kitchen.browser.test.js, v34.test.js, v34.browser.test.js, fixtures/scan/ (photos + credits + quality.json),
                 browser.test.js, run-all.sh

PHP templates (rendered by build_static.php; served directly only by the PHP edition):
index.php        catalogue: ranked search, quick chips, filter sheet, active-filter chips, saved view
recipe.php       recipe: scaler, buy links, nutrition, swaps, similar, planner, reviews, JSON-LD
cook.php         step-by-step cook mode with timers and Finished screen
pantry.php       "What can I cook?" pantry matcher
inventory.php    Kitchen inventory (रसोई भंडार): quick add by text or voice, places, use-by, Use soon, low stock, bulk, history, backup
scan.php         Scan your fridge: photo -> optional on-device detection -> review grid -> Kitchen / recipes
profile.php      profile: servings, diet, avoid list, spice, goals, weight, region, language, units
planner.php      weekly meal planner -> shopping list
list.php         shopping list (localStorage), WhatsApp share, print
credits.php      photo and software credits
ai.php           on-device AI settings: what it does, models saved on this device, delete
health.php       health hub: recipes by health goal (gym, weight, fibre, iron, diabetes, BP, sick-day, salads, soups)
review.php       review endpoint (signed token, rate limit, moderation queue)
api.php          read-only recipe index (JSON) for pantry + planner
sitemap.php, robots.php, offline.php, manifest.webmanifest, sw.js
install.php      one-time installer (delete after use)
admin/           login, dashboard, recipes (edit, delete), reviews, CSV import/export, password, logout
includes/        bootstrap, helpers, ingredients (catalogue + nutrition), reviews, csv, i18n,
                 repo (queries), layout, icons/SVG art, recipe_form, admin
database.sql     schema + seed for the PHP edition (generated; do not edit by hand)
```

To change the seed recipes, edit the file that holds them: `tools/recipes_data.py` (the original 29), `tools/recipes_more.py` (the v2 additions), `tools/recipes_north.py`, `recipes_south.py`, `recipes_east.py` (East and North-East), `recipes_west.py` or `recipes_health.py` (salads, soups, high-protein, millet and sick-day food). Then run `python3 tools/build_seed.py`. It checks the data, prints counts by region, cuisine, course and tag, and writes `tools/recipes.json`, `database.sql` and `tests/fixtures/seed.json`.

## Tests

```bash
php tests/unit.php                 # helpers: escaping, fractions, scaling, store URLs, CSRF
php tests/form.php                 # admin form validation
php tests/features.php             # v2: tags, ingredient keys, nutrition (whole seed), similar, reviews, CSV, i18n
php tests/health.php               # health modes: nutrient table, unit -> grams, per-serving maths, goal thresholds, /health/ render
node tests/core.test.js            # browser logic: scaling, list merge, WhatsApp text, store URLs, search ranking/intents/suggestions (parity with PHP)
node tests/v2.test.js              # pantry ranking, key matching, planner store, plan -> list
node tests/sw.test.js              # service worker caches: deploys keep offline pages, cook mode warm-up, photos on view
node tests/photos.test.js          # every recipe: a credited, freely licensed photo (files exist, sizes) or a listed fallback
node tests/ai.test.js              # Smart Scan pins, vocabulary, crops, decision rule; voice commands (English + Hindi), audio helpers
node tests/brand.test.js static /rasoi-   # no AI vendor/model names in what a visitor sees or hears (both languages, rendered DOM)
python3 tests/seed_check.test.py   # build_seed.py rejects the known classes of data error
node tests/kitchen.test.js         # kitchen: quick-add parser (English, Hinglish, Devanagari, speech), units, merge, deduction, undo, backup
                                   # (data: tests/fixtures/kitchen-index.json; refresh with php tools/kitchen_fixture.php)
node tests/v34.test.js             # v3.4 logic: Rasoi.Store, profile cleaning and diet fit, places/use-by/Use soon, history + undo, bulk, produce catalogue, popularity
# static web app: build, then test it under /rasoi-/ in headless Chromium
# (start: chromium --headless --remote-debugging-port=9222 about:blank)
php tools/build_static.php && node tests/static.test.js static /rasoi- && node tests/regress.test.js static /rasoi-
node tests/health.test.js static /rasoi-       # health hub, goal filter, recipe nutrition panel in Chromium
node tests/ai.browser.test.js static /rasoi-   # photos + on-device AI in Chromium, end to end with the real runtimes and models
node tests/scan.browser.test.js static /rasoi- # /scan/ end to end with the real scan model (potato + onion photo, chips, units, isolation)
node tests/kitchen.browser.test.js static /rasoi-   # kitchen: quick add -> preview -> add, cook -> deduct -> undo, low stock, Can cook now, mic fallback
# v3.4 phone regressions with real touch taps at 390x844, one group per run (each well under two minutes):
for g in buy timer delete dialogs popular scan profile kitchen; do node tests/v34.browser.test.js static /rasoi- $g; done
# PHP edition, with the app running and freshly installed:
ADMIN_USER=chef ADMIN_PASS='…' bash tests/smoke.sh http://127.0.0.1:8000
node tests/browser.test.js http://127.0.0.1:8000
# or everything at once (without ADMIN_USER it skips only the two PHP-server suites)
ADMIN_USER=chef ADMIN_PASS='…' bash tests/run-all.sh http://127.0.0.1:8000
```

The latest run (2026-12-06, v3.5.1, 302 recipes) was against PHP 8.4 and headless Chromium 156, each suite on its own (`run-all.sh` runs them all but takes several minutes, more than some shells allow). It passed unit 75, form 17, features 266, health 195, core 183, v2 14, sw 13, photos 214, ai 26, seed_check 20, kitchen 105, v34 13, v351 7, static 136, regress 77, health-browser 37, ai-browser 43, scan-browser 22, brand 72, kitchen-browser 67, v34-browser 106 (buy 13, timer 9, delete 13, dialogs 6, popular 11, scan 25, profile 11, kitchen 18) and v351-browser 30, for **1,738 checks**, 0 failures. The PHP-edition smoke (176) and browser (97) suites need a running MariaDB-backed install and were last run before v3.4. The tests read the recipe count from `tools/recipes.json`, so they don't need editing when recipes are added. (With `PHP_BASE` set, as in `run-all.sh` with an admin login, the static suite compares against the running PHP site and skips its ranking-order check, so it counts 135.) See [docs/QA.md](docs/QA.md) for what each suite covers and the phone checklist.

`tests/ai.browser.test.js` runs the real worker, `cactus.wasm` and both models in Chromium: Mirage on a CC0 photo of a vegetable bin finds tomato and onion (about 2.4 s), and Whistle turns synthesised speech into "next" and "start timer" commands that move cook mode and start the step timer. It fetches the pinned weights with curl into `tests/.models/` (git-ignored) and points the page at that local copy (`window.__RASOI_AI_MODEL_BASE__`), because the test browser may have no internet; the Hugging Face download itself is the one step it does not exercise. If the weights can't be fetched, it skips the end-to-end part and says so. The browser and static suites run in a throw-away browser context and really take the service worker offline to test offline reading; the static and regression suites serve `static/` themselves under `/rasoi-/`.

## Notes

- Grocery links open each store's **search page**. Stores sometimes change their URLs; they are defined once in `includes/helpers.php` (`store_links`) and mirrored in `assets/js/core.js` (`storeLinks`).
- Favourites, the shopping list, the pantry, the kitchen inventory and the planner live in the visitor's browser (`localStorage`), so they don't sync across devices.
- Nutrition is an estimate from average ingredient values; brands, cuts and how much oil and salt you use change it. The health goals are general guidance, not medical advice.
- **Gluten-free** assumes gluten-free asafoetida (most Indian hing is cut with wheat flour). Recipes that use hing say so in their tips.
- **Jain** means no onion, garlic or root vegetables (potato, carrot, ginger and similar). Some families also avoid fermented or yeasted foods, honey or eating after sunset; check against your own practice.
- Hindi covers the interface labels and recipe names. The descriptions, ingredients and steps are still in English.
- No CDN or third-party requests: the CSS (including the few Bootstrap Reboot rules the app relied on), JS, fonts, photos and the AI runtime are all self-hosted. The one exception is the on-device AI weights, which the browser fetches from Hugging Face only after you tap Enable; the CSP allows that (`connect-src 'self' https://huggingface.co https://*.hf.co`, which also covers the scan model's CDN redirect) plus `'wasm-unsafe-eval'` for the WebAssembly runtime, and is otherwise `'self'` only.
- The static build sets the service worker's cache version by itself: the release name from `sw.js` plus a content hash (`rasoi-v3.4.0-static-…`), so you can see which release a phone has. For the PHP edition, bump `VERSION` in `sw.js` after changing `sw.js` or any precached file.

## Credits & licence

- Code: [MIT](LICENSE).
- Recipe photos: Wikimedia Commons contributors, each under its own free licence (CC0, public domain, CC BY 2.0/3.0, CC BY-SA 2.0–4.0), credited under every photo and on `/credits/`. The metadata is in `tools/photos.json`. CC BY-SA photos stay CC BY-SA after resizing and cropping.
- On-device AI: [Cactus](https://github.com/cactus-compute/cactus) runtime 4.0.0, and the Whistle (voice) and former Mirage models, by Cactus Compute, Apache License 2.0 (`assets/vendor/cactus/4.0.0/LICENSE`, `NOTICE`). Smart Scan (v3.5): ONNX Runtime Web 1.22.0, MIT (`assets/vendor/ort/1.22.0/LICENSE`, `ThirdPartyNotices.txt`); CLIP ViT-B/32 image encoder (OpenAI, ONNX export by Xenova), MIT, downloaded after opt-in. See [docs/LICENSES.md](docs/LICENSES.md).
- Fonts: [Eczar](https://fonts.google.com/specimen/Eczar) (Rosetta Type, Vaibhav Singh) and [Hind](https://fonts.google.com/specimen/Hind), Latin and Devanagari (Indian Type Foundry), both under the SIL Open Font License 1.1. See `assets/fonts/OFL.txt`.
- Nutrition reference values: Indian Food Composition Tables 2017 (Longvah et al., NIN-ICMR) and USDA FoodData Central, rounded (`tools/nutrients.json`). Health thresholds and tips: ICMR-NIN Dietary Guidelines 2024 and Nutrient Requirements 2020, WHO, NHLBI DASH, ADA 2025, RSSDI 2022, ISSN (see [docs/HEALTH.md](docs/HEALTH.md)).
- Recipes are home-style versions written for this project. Taste and adjust salt and chilli as you cook.
