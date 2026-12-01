# Rasoi: Indian Recipe App

Home-style Indian recipes from every region, with a servings scaler, one-tap grocery search links, a merged shopping list and a step-by-step cook mode. Plain PHP 8 + MySQL, no Composer, no build step. Made to drop onto Hostinger shared hosting.

## Features

- **29 seeded recipes** across North, South, East, West and North-East India, covering mains and curries, rice and biryani, breakfast, street food, snacks, sweets and drinks. Each has region, veg/non-veg (FSSAI-style mark), prep and cook time, servings, description, plan-ahead notes (soaking, marinating, fermenting) and plating tips.
- **Local illustrations, no hotlinked images.** Every dish gets a generated SVG brass-thali plate whose composition follows the dish type (curry katori, rice mound, folded dosa, pav, sweets, chai kulhad, lassi glass). The colour comes from the recipe and the garnish is seeded per recipe.
- **Ingredients with quantity and unit**, plus a **servings scaler** (1–50) that rounds the way a cook would (½, ¼, ⅓, whole grams to the nearest 5).
- **Buy ingredients:** every ingredient opens URL-encoded search links for Blinkit, Zepto, BigBasket, Amazon India and JioMart. An optional per-ingredient *search term* (e.g. "jeera" for "Cumin seeds") makes searches land better.
- **Shopping list** (in `localStorage`, no account needed): tick single ingredients or add a whole recipe. Matching items are merged across recipes (same name + unit), you can tick items off as you shop, remove items or recipes, **share on WhatsApp** and **print**.
- **Cook mode:** one step per screen with a progress bar, an optional timer per step (keeps running when you move on, with an alarm tone and vibration), arrow-key navigation, screen wake lock, a "Get ready" checklist scaled to your servings, and a **Finished!** screen with plating and serving tips. Without JavaScript it falls back to a plain list of steps.
- **Search and filters:** free-text search (title, description, ingredient names), region chips, and filters for veg/non-veg, course and total time.
- **Favourites** (heart) stored in `localStorage`, with a "Saved" view.
- **Admin panel** (`/admin/`): password-hashed login (Argon2id where available, bcrypt otherwise), CSRF tokens on every form, login throttling, and add/edit/delete for recipes with their ingredients and steps (dynamic rows, per-step timers).
- **Design:** a warm "masala dabba" palette (turmeric, chilli, cardamom, jaggery ink on paper), Eczar display and Hind text faces (both from Indian type foundries, self-hosted), mobile-first, automatic dark mode, visible focus, 44px touch targets and reduced-motion support.

## Screenshots

| Catalogue | Recipe + buy links | Cook mode |
|---|---|---|
| ![Catalogue](docs/screenshots/catalogue-desktop.png) | ![Recipe](docs/screenshots/recipe-desktop.png) | ![Cook mode](docs/screenshots/cook-mode-mobile.png) |

| Finished screen | Shopping list | Dark mode |
|---|---|---|
| ![Finished](docs/screenshots/finished-mobile.png) | ![List](docs/screenshots/list-mobile.png) | ![Dark](docs/screenshots/recipe-dark-mobile.png) |

_Add your own screenshots to `docs/screenshots/` after deploying._

## Requirements

- PHP **8.1+** with `pdo_mysql` and `mbstring` (Hostinger default PHP versions work)
- MySQL 5.7+ / MariaDB 10.3+
- Apache or LiteSpeed for the `.htaccess` rules (Hostinger uses LiteSpeed)

## Local setup

```bash
git clone <your-repo-url> rasoi && cd rasoi
cp config.sample.php config.php          # then edit the db block

# Create a database and user (example for MySQL/MariaDB)
mysql -u root -p -e "CREATE DATABASE rasoi CHARACTER SET utf8mb4;
  CREATE USER 'rasoi'@'localhost' IDENTIFIED BY 'choose-a-password';
  GRANT ALL ON rasoi.* TO 'rasoi'@'localhost';"

# Run with PHP's built-in server. The router mirrors the .htaccess deny rules.
php -S 127.0.0.1:8000 tools/dev-router.php
```

Open <http://127.0.0.1:8000/install.php>. Enter the database password from `config.php` (this proves you own the site), choose an admin username and password, and press **Install**. That imports `database.sql` (schema + 29 recipes) and creates your admin.

You can also import `database.sql` yourself (`mysql -u rasoi -p rasoi < database.sql`) and create the admin from the command line:

```bash
php tools/create_admin.php chef          # prompts for the password (hidden)
```

## Deploying to Hostinger (shared hosting)

1. **Create the database:** hPanel → *Websites → Manage → Databases → MySQL Databases*. Create a database and user, and note the full names (they look like `u123456789_rasoi`). The host is `localhost`.
2. **Upload the files:** hPanel → *Files → File Manager* → `public_html/` (or a sub-folder such as `public_html/recipes/`). Upload a zip of the repository and extract it. You can also connect via *Git* in hPanel and deploy from your repository.
3. **Configure:** in File Manager, copy `config.sample.php` to `config.php` and fill in the database name, user and password. Leave `base_path` as `null` (it is auto-detected, sub-folders included).
4. **PHP version:** hPanel → *Advanced → PHP Configuration*. Choose PHP 8.1 or newer.
5. **Install:** visit `https://your-domain/install.php` (or `/recipes/install.php`), enter the DB password, and create your admin.
6. **Delete `install.php`** from File Manager. It locks itself once an admin exists, but there is no reason to leave it online.
7. **HTTPS:** enable the free SSL in hPanel. Then set `'force_https' => true` and `'canonical_host' => 'your-domain'` in `config.php`.
8. Sign in at `https://your-domain/admin/` to add or edit recipes.

**Forgot the admin password?** Use hPanel → *Advanced → SSH Access*, then run `php tools/create_admin.php <username>` in the site folder. Or import a fresh admin row from phpMyAdmin with a hash made by `php -r "echo password_hash('new-password', PASSWORD_DEFAULT);"`.

## Admin credentials

There is **no default admin account or password**. The first admin is created by you during install (password of at least 10 characters, stored only as an Argon2id or bcrypt hash). `database.sql` does not seed any user. `config.php` (database credentials) is git-ignored and blocked from the web by `.htaccess`.

## Project layout

```
index.php        catalogue: search, region chips, filters, saved view
recipe.php       recipe detail: scaler, ingredients + buy links, method
cook.php         step-by-step cook mode with timers and Finished screen
list.php         shopping list (localStorage), WhatsApp share, print
install.php      one-time installer (delete after use)
admin/           login, recipe list, edit (ingredients + steps), delete, password, logout
includes/        bootstrap (config, PDO, headers, sessions), helpers, data access, layout, icons/SVG art
assets/          css/app.css, js/ (core, app, catalogue, recipe, list, cook, admin), fonts/, img/
database.sql     schema + seed (generated; do not edit by hand)
tools/           recipes_data.py + build_seed.py (regenerate database.sql), create_admin.php, dev-router.php
tests/           unit.php, form.php, core.test.js, smoke.sh, browser.test.js
```

To change the seed recipes, edit `tools/recipes_data.py` and run `python3 tools/build_seed.py`.

## Tests

```bash
php tests/unit.php                 # helpers: escaping, fractions, scaling, store URLs, CSRF
php tests/form.php                 # admin form validation
node tests/core.test.js            # browser logic: scaling, list merge, WhatsApp text, store URLs
# with the app running and installed:
ADMIN_USER=chef ADMIN_PASS='…' bash tests/smoke.sh http://127.0.0.1:8000
# end-to-end in headless Chromium (start: chromium --headless --remote-debugging-port=9222 about:blank)
node tests/browser.test.js http://127.0.0.1:8000
```

## Notes

- Grocery links open each store's **search page**. Stores sometimes change their URLs; they are defined once in `includes/helpers.php` (`store_links`) and mirrored in `assets/js/core.js` (`storeLinks`).
- Favourites and the shopping list live in the visitor's browser (`localStorage`), so they don't sync across devices.
- Bootstrap 5.3.3 CSS loads from jsDelivr with Subresource Integrity. The app's own CSS includes a minimal reset, so pages stay usable if the CDN is blocked.

## Credits & licence

- Code: [MIT](LICENSE).
- Fonts: [Eczar](https://fonts.google.com/specimen/Eczar) (Rosetta Type, Vaibhav Singh) and [Hind](https://fonts.google.com/specimen/Hind) (Indian Type Foundry), both under the SIL Open Font License 1.1. See `assets/fonts/OFL.txt`.
- Recipes are home-style versions written for this project. Taste and adjust salt and chilli as you cook.
