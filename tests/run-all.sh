#!/usr/bin/env bash
# Run every test suite. The HTTP and browser suites need a running, freshly installed instance:
#   php -S 127.0.0.1:8000 tools/dev-router.php &
#   chromium --headless --remote-debugging-port=9222 about:blank &
#   ADMIN_USER=chef ADMIN_PASS='…' bash tests/run-all.sh http://127.0.0.1:8000
set -u
BASE="${1:-http://127.0.0.1:8000}"
cd "$(dirname "$0")/.."
status=0
run() { echo "--- $*"; "$@" || status=1; }
for f in $(git ls-files '*.php' 2>/dev/null || find . -name '*.php'); do php -l "$f" >/dev/null || { echo "syntax error: $f"; status=1; }; done
for f in assets/js/*.js sw.js tests/*.js tools/*.js; do node --check "$f" || status=1; done
run python3 tools/build_seed.py
git diff --quiet -- database.sql tests/fixtures/seed.json 2>/dev/null || { echo "database.sql is out of date with tools/recipes_*.py: commit the regenerated seed"; }
run php tests/unit.php
run php tests/form.php
run php tests/features.php
run node tests/core.test.js
run node tests/v2.test.js
if [ -n "${ADMIN_USER:-}" ]; then
  run bash tests/smoke.sh "$BASE"
  run node tests/browser.test.js "$BASE"
  run php tools/build_static.php
  run env PHP_BASE="$BASE" node tests/static.test.js static /rasoi-
else
  echo "(skipping smoke + browser tests: set ADMIN_USER and ADMIN_PASS)"
fi
exit $status
