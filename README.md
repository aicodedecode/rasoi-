# Rasoi: Indian Recipe App

Home-style Indian recipes from every region, with a servings scaler, one-tap grocery links, a "What can I cook?" pantry matcher, a weekly meal planner, approximate nutrition, an English/Hindi switch, visitor reviews and a step-by-step cook mode. It installs on Android as an app and keeps the recipes you open for offline cooking. Plain PHP 8 + MySQL, no Composer, no build step. Made to drop onto Hostinger shared hosting.

Repository: <https://github.com/aicodedecode/rasoi->

**Live demo: <https://aicodedecode.github.io/rasoi-/>** (the static edition on GitHub Pages; see [Static edition](#static-edition-github-pages)).

## Features

### Recipes

- **90 seeded recipes** from every corner of India. By region: North 33, South 23, West 16, East 12, North-East 6. They cover 27 cuisines, including Punjabi, Kashmiri, Rajasthani, Bengali, Odia, Bihari, Assamese, Naga, Khasi, Sikkimese, Tamil, Chettinad, Kerala, Karnataka, Andhra, Hyderabadi, Gujarati, Maharashtrian, Goan and Konkani.
- **Every course:** mains and curries (35), sweets (15), breakfast (10), drinks (7), chutneys and sides (6), rice (5), breads (4), street food (4) and snacks (4).
- **Each recipe has** a Hindi name, its cuisine, a spice level (none, mild, medium or hot), veg/non-veg (FSSAI-style mark), prep and cook time, servings, plan-ahead notes (soaking, marinating, fermenting), plating tips and **swaps & tips** (substitutions such as "no kudampuli? use tamarind", or how to make it Jain or vegan).
- **Diet and festival tags:** vegan (31), Jain (29), no onion-garlic (40), gluten-free (75), and Navratri vrat, Diwali, Holi, Eid, Durga Puja, Onam, Pongal, Ganesh Chaturthi and Christmas. `tools/build_seed.py` refuses to build if a tag contradicts the ingredient list (for example "vegan" with ghee, or "Jain" with onion, potato or ginger).
- **Local illustrations, no hotlinked images.** Every dish gets a generated SVG brass-thali plate. Its composition follows the dish (curry katori, rice mound, dosa, idli, vada, samosa, barfi, modak, puri, appam, chutney, pav, sweets, chai kulhad, lassi glass) and its colour comes from the recipe.

### Cooking and shopping

- **Servings scaler** (1–50) that rounds the way a cook would (½, ¼, ⅓, and grams to the nearest 5).
- **Buy ingredients:** every ingredient opens URL-encoded search links for Blinkit, Zepto, BigBasket, Amazon India and JioMart.
- **Shopping list** (in `localStorage`, no account needed): merges matching items across recipes, lets you tick things off as you shop, and can be **shared on WhatsApp** or **printed**.
- **What can I cook?** (`/pantry.php`): pick common ingredients or type your own, in English or Hindi ("दही" finds curd, "onions" finds onion). Recipes are ranked by the share of their ingredients you already have. Each one lists what is missing, with buy links and one tap to add the missing items to your list. You can also tell it "I have the basics" (salt, sugar, oil, turmeric, chilli powder, cumin, mustard seeds, hing) or ask for vegetarian dishes only.
- **Weekly meal planner** (`/planner.php`, `localStorage`): put dishes on breakfast, lunch and dinner for Monday to Sunday, set the servings for each, then **make one shopping list for the whole week**. Ingredients are scaled per entry and merged, so idli twice in the week becomes one line of idli rice. Any recipe page can also add itself to the planner.
- **Cook mode:** one step per screen with timers that keep running, an alarm, a screen wake lock, a "Get ready" checklist scaled to your servings and a **Finished!** screen.
- **Print-friendly recipe card:** the **Print card** button prints a clean two-column card of the recipe.

### Information

- **Approximate nutrition per serving** (kcal, protein, carbs, fat), worked out from a small per-ingredient table (averages from IFCT 2017 and USDA FoodData Central) with unit-to-gram conversions. Deep-frying oil is counted as roughly what the food absorbs. The panel says "Approximate", shows how many ingredients were counted (at least 85% for every seeded recipe), and is not medical advice.
- **Similar recipes:** four suggestions on each recipe page, ranked by shared ingredients, course, region and diet.
- **Search and filters:** free-text search over English and Hindi names, cuisine, description and ingredients. Region chips, diet and festival chips, and filters for cuisine, veg/non-veg, course, tag, maximum spice and total time.
- **Ratings and reviews:** visitors leave 1–5 stars and a few words. Reviews stay hidden until an admin publishes them. The form needs no account or cookie, and it is CSRF-protected, rate-limited and filtered for spam (see [SECURITY.md](SECURITY.md)).

### Language and install

- **English / हिंदी switch** in the header. It changes the labels and recipe names and is remembered on the device. Every page carries both languages and CSS shows one, so there is no flash and it also works offline. The Hind Devanagari font is self-hosted and only loads when Hindi text is shown.
- **Installable PWA:** it has a web app manifest, maskable icons and app shortcuts (pantry, planner, list), so Android offers "Install app". A service worker precaches the app shell and keeps the last 80 recipes you opened, so they open **offline**, as do the list, planner and pantry. A page you have never opened shows a friendly offline screen. The service worker respects the strict CSP.

### SEO

- **Clean URLs:** `/recipe/paneer-butter-masala` and `/cook/paneer-butter-masala` (through `.htaccess`). The old `recipe.php?r=…` links still work and point to the clean URL as canonical.
- **Meta, OpenGraph and Twitter tags** with a share card image, plus **JSON-LD `Recipe`** data on every recipe: ingredients, steps, times, yield, nutrition, suitable diets and, once reviews are published, `aggregateRating`.
- **`/sitemap.xml`** (home, pantry, planner and every recipe) and **`/robots.txt`** (which keeps out the admin area).

### Admin (`/admin/`)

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

To regenerate the screenshots, start the app and headless Chromium, then run `node tools/screenshots.js http://127.0.0.1:8000`. For the admin shots, also set `ADMIN_COOKIE=rasoi_admin=<session id>`.

## Requirements

- PHP **8.1+** with `pdo_mysql` and `mbstring` (Hostinger's default PHP versions work)
- MySQL 5.7+ / MariaDB 10.3+
- Apache or LiteSpeed for the `.htaccess` rules (Hostinger uses LiteSpeed). Clean URLs need `mod_rewrite`. If your host lacks it, set `'pretty_urls' => false` in `config.php`.

## Local setup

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

Open <http://127.0.0.1:8000/install.php>. Enter the database password from `config.php` (this proves you own the site), choose an admin username and password, and press **Install**. That imports `database.sql` (the schema and 90 recipes) and creates your admin.

You can also import `database.sql` yourself (`mysql -u rasoi -p rasoi < database.sql`) and create the admin from the command line:

```bash
php tools/create_admin.php chef          # prompts for the password (hidden)
```

### Upgrading from v1 (29 recipes)

Back up first. Then import the new `database.sql` in phpMyAdmin (or with `mysql … < database.sql`). It replaces the recipe, ingredient, step and review tables with the v2 schema and the 90 recipes, and it keeps your `admins` table, so your login still works. Recipes you added yourself in v1 are replaced too, so export them first or re-enter them. Finally, add `pretty_urls` and `app_secret` to your `config.php` (see `config.sample.php`).

## Deploying to Hostinger (shared hosting)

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

## Static edition (GitHub Pages)

GitHub Pages cannot run PHP or MySQL, so the live demo is a **static export** of the app, built by `tools/build_static.php`. It renders the real PHP templates once, with the same CSS, JS, fonts and SVG plates, and writes plain files under `static/`:

| Path | What |
|---|---|
| `index.html`, `saved/` | catalogue with all 90 cards. Search, region chips, diet/festival chips and filters run in the browser (`assets/js/static.js`) with the same rules and `?q=&region=…` URLs as the PHP version |
| `recipe/<slug>/index.html` | one pre-rendered page per recipe (for SEO): canonical URL, OpenGraph/Twitter tags and JSON-LD `Recipe` |
| `cook/<slug>/index.html` | cook mode; `?servings=` rescales the checklist in the browser |
| `pantry/`, `planner/`, `list/`, `offline/`, `404.html` | pantry matcher, weekly planner, shopping list, offline screen, not-found page |
| `api/recipes.json` | the recipe index the pantry and planner read (same as `api.php`) |
| `data/recipes.json` | full export of every recipe: ingredients with buy links and Hindi names, steps and timers, nutrition, tags, swaps, similar recipes and the SVG plate |
| `manifest.webmanifest`, `sw.js` | PWA, with the service worker scoped to the base path (`/rasoi-/`) |
| `sitemap.xml`, `robots.txt`, `.nojekyll` | sitemap with `https://aicodedecode.github.io/rasoi-/` URLs |

Everything works under the `/rasoi-/` sub-path: English/हिंदी switch, favourites, scaler, buy links, shopping list (merge, WhatsApp, print), pantry, planner → list, cook mode with timers, and offline reading of pages you have opened.

**Left out of the static edition:** visitor ratings and reviews (the section is in the page but hidden), the admin area (dashboard, recipe editing, review moderation, CSV import/export) and `install.php`. The footer says so: "Static edition; full version with reviews & admin runs on PHP hosting". To change recipes, use the PHP version (or `tools/recipes_*.py` + `build_seed.py`), then rebuild.

### Rebuild and publish

The build reads the recipes from the database in `config.php`, so import `database.sql` (or use your live data) first. It needs PHP 8.1+ with `pdo_mysql`; no web server.

```bash
php tools/build_static.php                                 # -> ./static (git-ignored), base /rasoi-
#   --out=DIR  --base=/my-path  --origin=https://example.org   for another host or path ("--base=/" for a domain root)

# check it in headless Chromium (serves ./static like GitHub Pages and goes offline half-way):
chromium --headless --remote-debugging-port=9222 about:blank &
node tests/static.test.js static /rasoi-
# optional: also compare search/filter results with a running PHP instance
PHP_BASE=http://127.0.0.1:8000 node tests/static.test.js static /rasoi-

# publish: the build output is the root of the gh-pages branch
git worktree add ../rasoi-gh-pages gh-pages
rsync -a --delete --exclude .git static/ ../rasoi-gh-pages/
cd ../rasoi-gh-pages && git add -A && git commit -m "Static build" && git push origin gh-pages
```

GitHub Pages serves the `gh-pages` branch from its root (*Settings → Pages → Deploy from a branch → gh-pages / (root)*). After changing `sw.js` or the assets, the build gives the service worker a new cache version by itself.

## Admin credentials

There is **no default admin account or password**. You create the first admin during install (a password of at least 10 characters, stored only as an Argon2id or bcrypt hash). `database.sql` does not seed any user. `config.php` (database credentials and app secret) is git-ignored and blocked from the web by `.htaccess`.

## Project layout

```
index.php        catalogue: search, region + diet/festival chips, filters, saved view
recipe.php       recipe: scaler, buy links, nutrition, swaps, similar, planner, reviews, JSON-LD
cook.php         step-by-step cook mode with timers and Finished screen
pantry.php       "What can I cook?" pantry matcher
planner.php      weekly meal planner -> shopping list
list.php         shopping list (localStorage), WhatsApp share, print
review.php       review endpoint (signed token, rate limit, moderation queue)
api.php          read-only recipe index (JSON) for pantry + planner
sitemap.php, robots.php, offline.php, manifest.webmanifest, sw.js
install.php      one-time installer (delete after use)
admin/           login, dashboard, recipes (edit, delete), reviews, CSV import/export, password, logout
includes/        bootstrap, helpers, ingredients (catalogue + nutrition), reviews, csv, i18n,
                 repo (queries), layout, icons/SVG art, recipe_form, admin
assets/          css/app.css, js/ (lang, core, app, catalogue, recipe, list, cook, pantry, planner, admin), fonts/, img/
database.sql     schema + seed (generated; do not edit by hand)
tools/           recipes_data.py + recipes_more.py + build_seed.py, build_static.php (GitHub Pages export),
                 create_admin.php, dev-router.php, screenshots.js
tests/           unit.php, form.php, features.php, core.test.js, v2.test.js, smoke.sh, browser.test.js,
                 static.test.js (static edition), run-all.sh
```

To change the seed recipes, edit `tools/recipes_data.py` (the original 29) or `tools/recipes_more.py` (the v2 additions), then run `python3 tools/build_seed.py`. It checks the tags against the ingredients, prints counts by region, cuisine, course and tag, and writes `database.sql` and `tests/fixtures/seed.json`.

## Tests

```bash
php tests/unit.php                 # helpers: escaping, fractions, scaling, store URLs, CSRF
php tests/form.php                 # admin form validation
php tests/features.php             # v2: tags, ingredient keys, nutrition (whole seed), similar, reviews, CSV, i18n
node tests/core.test.js            # browser logic: scaling, list merge, WhatsApp text, store URLs
node tests/v2.test.js              # pantry ranking, key matching, planner store, plan -> list
# with the app running and freshly installed:
ADMIN_USER=chef ADMIN_PASS='…' bash tests/smoke.sh http://127.0.0.1:8000
# end-to-end in headless Chromium (start: chromium --headless --remote-debugging-port=9222 about:blank)
node tests/browser.test.js http://127.0.0.1:8000
# static edition: build, then test it under /rasoi-/
php tools/build_static.php && node tests/static.test.js static /rasoi-
# or everything at once
ADMIN_USER=chef ADMIN_PASS='…' bash tests/run-all.sh http://127.0.0.1:8000
```

The latest run was against PHP 8.4, MariaDB 11.8 and headless Chromium 156. It passed unit 42, form 17, features 150, core 7, v2 9, smoke 175, browser 90 and static 103, for **593 checks**. (Without internet access the Bootstrap CDN cannot load; the browser suite then reports that one console error and passes 89.) The browser suite runs in a throw-away browser context and really takes the service worker offline to test offline reading; the static suite stops its own web server to do the same.

## Notes

- Grocery links open each store's **search page**. Stores sometimes change their URLs; they are defined once in `includes/helpers.php` (`store_links`) and mirrored in `assets/js/core.js` (`storeLinks`).
- Favourites, the shopping list, the pantry and the planner live in the visitor's browser (`localStorage`), so they don't sync across devices.
- Nutrition is an estimate from average ingredient values; brands, cuts and how much oil you use change it.
- **Gluten-free** assumes gluten-free asafoetida (most Indian hing is cut with wheat flour). Recipes that use hing say so in their tips.
- **Jain** means no onion, garlic or root vegetables (potato, carrot, ginger and similar). Some families also avoid fermented or yeasted foods, honey or eating after sunset; check against your own practice.
- Hindi covers the interface labels and recipe names. The descriptions, ingredients and steps are still in English.
- Bootstrap 5.3.3 CSS loads from jsDelivr with Subresource Integrity, and the service worker caches it for offline use. The app's own CSS includes a minimal reset, so pages stay usable if the CDN is blocked.
- After changing `sw.js` or adding precached files, bump `VERSION` in `sw.js` so installed apps refresh their cache.

## Credits & licence

- Code: [MIT](LICENSE).
- Fonts: [Eczar](https://fonts.google.com/specimen/Eczar) (Rosetta Type, Vaibhav Singh) and [Hind](https://fonts.google.com/specimen/Hind), Latin and Devanagari (Indian Type Foundry), both under the SIL Open Font License 1.1. See `assets/fonts/OFL.txt`.
- Nutrition reference values: Indian Food Composition Tables 2017 (NIN, ICMR) and USDA FoodData Central, rounded.
- Recipes are home-style versions written for this project. Taste and adjust salt and chilli as you cook.
