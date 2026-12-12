#!/usr/bin/env bash
# Run every test suite. The static and regression suites need headless Chromium; the PHP-edition smoke and
# browser suites also need a running, freshly installed PHP instance:
#   php -S 127.0.0.1:8000 tools/dev-router.php &
#   chromium --headless --remote-debugging-port=9222 about:blank &
#   ADMIN_USER=chef ADMIN_PASS='…' bash tests/run-all.sh http://127.0.0.1:8000
set -u
BASE="${1:-http://127.0.0.1:8000}"
cd "$(dirname "$0")/.."
status=0
run() { echo "--- $*"; "$@" || status=1; }
for f in $(git ls-files '*.php' 2>/dev/null || find . -name '*.php'); do php -l "$f" >/dev/null || { echo "syntax error: $f"; status=1; }; done
for f in assets/js/*.js sw.js tests/*.js tests/lib/*.js tools/*.js; do node --check "$f" || status=1; done
run python3 tools/build_seed.py
git diff --quiet -- database.sql tools/recipes.json tests/fixtures/seed.json 2>/dev/null || { echo "tools/recipes.json or database.sql is out of date with tools/recipes_*.py: commit the regenerated files"; }
run php tests/unit.php
run php tests/form.php
run php tests/features.php
run php tests/health.php
php tools/check_nutrients.php   # warns about ingredients with no nutrient data; never fails
run node tests/core.test.js
run node tests/v2.test.js
run node tests/sw.test.js
run node tests/photos.test.js
run node tests/ai.test.js
run python3 tools/fetch_photos.py --check
run python3 tests/seed_check.test.py
run node tests/kitchen.test.js
run node tests/v34.test.js
run node tests/v351.test.js
# static web app (needs headless Chromium on :9222, no PHP server)
run php tools/build_static.php
if [ -n "${ADMIN_USER:-}" ]; then
  run env PHP_BASE="$BASE" node tests/static.test.js static /rasoi-
else
  run node tests/static.test.js static /rasoi-
fi
run node tests/regress.test.js static /rasoi-
run node tests/health.test.js static /rasoi-
run node tests/kitchen.browser.test.js static /rasoi-
# v3.4 phone regressions (touch taps at 390x844), one group per run so each stays well under two minutes
for g in buy timer delete dialogs popular scan profile kitchen; do run node tests/v34.browser.test.js static /rasoi- "$g"; done
# v3.5.1 audit regressions (touch taps at 390x844)
run node tests/v351.browser.test.js static /rasoi-
# v3.6: full Hindi recipe content (completeness + parity), click-to-load recipe videos, A16/A17 touch targets
run node tests/hindi.test.js
run node tests/v360.browser.test.js static /rasoi- hindi
run node tests/v360.browser.test.js static /rasoi- video
run node tests/v360.browser.test.js static /rasoi- touch
# v3.6.1: ingredient rows line up when names wrap (recipe, cook mode, list; en/hi; 360/390/430; light/dark) + nothing hides under the tab bar
run node tests/v361.browser.test.js static /rasoi- rows
run node tests/v361.browser.test.js static /rasoi- nav
# v3.7: planner dish picker, Fill my week, shuffle/swap/lock, servings, copy last week, week list minus the Kitchen; home hero; pantry -> /scan/
run node tests/v370.test.js
for g in picker fill list week hindi touch offline home pantry; do run node tests/v370.browser.test.js static /rasoi- "$g"; done
# v3.8 simplified: visible-control budget per screen, folds, ⋯ menus + sheets close (Esc / Android back / tap elsewhere), Hindi, dark contrast, 44 px
for g in budget folds close hindi dark touch; do run node tests/v380.browser.test.js static /rasoi- "$g"; done
# photos + on-device AI in the browser (fetches the pinned model weights with curl into tests/.models/ for the end-to-end part)
run node tests/ai.browser.test.js static /rasoi-
run node tests/scan.browser.test.js static /rasoi-
# no AI vendor/model names in what a visitor sees or hears (i18n, every built page, rendered DOM in en + hi)
run node tests/brand.test.js static /rasoi-
# PHP edition (legacy): needs a running, freshly installed instance
if [ -n "${ADMIN_USER:-}" ]; then
  run bash tests/smoke.sh "$BASE"
  run node tests/browser.test.js "$BASE"
else
  echo "(skipping PHP-edition smoke + browser tests: set ADMIN_USER and ADMIN_PASS)"
fi
exit $status
