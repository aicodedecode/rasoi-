#!/usr/bin/env bash
# HTTP smoke tests against a running instance (installed, with an admin account).
#   php -S 127.0.0.1:8000 tools/dev-router.php &
#   ADMIN_USER=chef ADMIN_PASS='your-password' bash tests/smoke.sh http://127.0.0.1:8000
set -u
BASE="${1:-http://127.0.0.1:8000}"
U="${ADMIN_USER:?set ADMIN_USER}"; P="${ADMIN_PASS:?set ADMIN_PASS}"
JAR="$(mktemp)"; trap 'rm -f "$JAR"' EXIT
pass=0; fail=0
ok()   { pass=$((pass+1)); }
bad()  { fail=$((fail+1)); echo "FAIL: $*"; }
status() { curl -s -o /dev/null -w '%{http_code}' "$@"; }
expect_status() { local want="$1"; shift; local got; got=$(status "$@"); [ "$got" = "$want" ] && ok || bad "$* -> $got (want $want)"; }
expect_body() { local needle="$1"; shift; curl -s "$@" | grep -qF -- "$needle" && ok || bad "$* missing: $needle"; }
expect_no_body() { local needle="$1"; shift; curl -s "$@" | grep -qF -- "$needle" && bad "$* unexpectedly contains: $needle" || ok; }
csrf() { curl -s -c "$JAR" -b "$JAR" "$1" | grep -o 'name="csrf" value="[a-f0-9]*"' | head -1 | sed 's/.*value="//;s/"//'; }

echo "== public pages"
expect_status 200 "$BASE/index.php"
expect_body "What's cooking today?" "$BASE/index.php"
expect_body 'class="rcard"' "$BASE/index.php"
expect_body "29 recipes" "$BASE/index.php"
expect_body "Paneer" "$BASE/index.php?q=paneer"
expect_body "1 recipe match" "$BASE/index.php?q=chettinad"
expect_body "Masala Dosa" "$BASE/index.php?region=South&category=breakfast"
expect_no_body "Butter Chicken" "$BASE/index.php?diet=veg"
expect_body "Nothing in the pot" "$BASE/index.php?q=zzzznotadish"
expect_body "Mango Lassi" "$BASE/index.php?time=30"
expect_body 'data-saved-only' "$BASE/index.php?saved=1"
expect_status 200 "$BASE/recipe.php?r=butter-chicken"
expect_body "Kasuri methi" "$BASE/recipe.php?r=butter-chicken"
expect_body "https://www.amazon.in/s?k=Kasuri+methi" "$BASE/recipe.php?r=butter-chicken"
expect_body "https://blinkit.com/s/?q=boneless+chicken" "$BASE/recipe.php?r=butter-chicken"
expect_body "https://www.bigbasket.com/ps/?q=fresh+cream" "$BASE/recipe.php?r=butter-chicken"
expect_body "https://www.zepto.com/search?query=" "$BASE/recipe.php?r=butter-chicken"
expect_body "https://www.jiomart.com/search/" "$BASE/recipe.php?r=butter-chicken"
expect_body 'id="recipe-data"' "$BASE/recipe.php?r=butter-chicken"
expect_body "Plan ahead." "$BASE/recipe.php?r=butter-chicken"
expect_status 404 "$BASE/recipe.php?r=does-not-exist"
expect_status 404 "$BASE/recipe.php?r=%27%20OR%201%3D1--"
expect_status 200 "$BASE/cook.php?r=pav-bhaji&servings=8"
expect_body "Get everything ready" "$BASE/cook.php?r=pav-bhaji&servings=8"
expect_body "For 8 servings" "$BASE/cook.php?r=pav-bhaji&servings=8"
expect_body 'ing-qty">6</span> <span>Potatoes' "$BASE/cook.php?r=pav-bhaji&servings=8" # 3 potatoes for 4 -> 6 for 8
expect_body "Finished!" "$BASE/cook.php?r=pav-bhaji"
expect_body 'data-timer="480"' "$BASE/cook.php?r=pav-bhaji"
expect_body "For 4 servings" "$BASE/cook.php?r=pav-bhaji&servings=abc"
expect_status 200 "$BASE/list.php"
expect_body "tpl-empty" "$BASE/list.php"

echo "== escaping / injection"
expect_no_body '<script>alert(1)</script>' "$BASE/index.php?q=%3Cscript%3Ealert(1)%3C%2Fscript%3E"
expect_body '&lt;script&gt;alert(1)&lt;/script&gt;' "$BASE/index.php?q=%3Cscript%3Ealert(1)%3C%2Fscript%3E"
expect_status 200 "$BASE/index.php?region=%27%3B%20DROP%20TABLE%20recipes%3B--"
expect_body "29 recipes" "$BASE/index.php?region=%27%3B%20DROP%20TABLE%20recipes%3B--" # bad filter ignored
expect_status 200 "$BASE/index.php?q[]=x&region[]=y"

echo "== headers"
H=$(curl -s -D - -o /dev/null "$BASE/index.php")
echo "$H" | grep -qi "content-security-policy: default-src 'self'" && ok || bad "CSP header"
echo "$H" | grep -qi "x-frame-options: DENY" && ok || bad "XFO header"
echo "$H" | grep -qi "x-content-type-options: nosniff" && ok || bad "nosniff header"
echo "$H" | grep -qi "set-cookie" && bad "public page sets a cookie" || ok

echo "== blocked files"
for p in config.php config.sample.php database.sql includes/helpers.php tools/recipes_data.py tools/create_admin.php tests/unit.php; do
  expect_status 403 "$BASE/$p"
done
expect_status 403 "$BASE/install.php"   # locked after install

echo "== admin auth"
expect_status 302 "$BASE/admin/index.php"
expect_status 302 "$BASE/admin/edit.php"
expect_status 302 "$BASE/admin/delete.php"   # unauthenticated -> login
T=$(csrf "$BASE/admin/login.php")
curl -s -c "$JAR" -b "$JAR" -X POST --data-urlencode "csrf=$T" --data-urlencode "username=$U" --data-urlencode "password=wrong-password" "$BASE/admin/login.php" | grep -qF "do not match" && ok || bad "wrong password rejected"
expect_status 302 -c "$JAR" -b "$JAR" -X POST --data-urlencode "csrf=$T" --data-urlencode "username=$U" --data-urlencode "password=$P" "$BASE/admin/login.php"
expect_status 200 -b "$JAR" "$BASE/admin/index.php"
expect_body "Signed in as $U" -b "$JAR" "$BASE/admin/index.php"
expect_status 405 -b "$JAR" "$BASE/admin/delete.php"   # GET never deletes

echo "== admin create / edit / delete (+ CSRF)"
T=$(csrf "$BASE/admin/edit.php")
FORM=(--data-urlencode "title=Smoke Test Jeera Rice <b>x</b>" -d region=North -d category=rice -d diet=veg -d prep_minutes=5 -d cook_minutes=20 -d servings=4 -d accent=%23CA8A04
      --data-urlencode "description=Cumin rice used by the smoke test." -d "ing[name][]=Basmati rice" -d "ing[quantity][]=1" -d "ing[unit][]=cup" -d "ing[note][]=" -d "ing[search][]="
      -d "step[text][]=Cook the rice." -d "step[timer][]=15")
expect_status 400 -b "$JAR" -c "$JAR" -X POST -d "csrf=bad" "${FORM[@]}" "$BASE/admin/edit.php"
expect_status 303 -b "$JAR" -c "$JAR" -X POST --data-urlencode "csrf=$T" "${FORM[@]}" "$BASE/admin/edit.php"
expect_body "Smoke Test Jeera Rice &lt;b&gt;x&lt;/b&gt;" "$BASE/index.php?q=smoke"
NEWID=$(curl -s -b "$JAR" "$BASE/admin/index.php" | grep -o 'edit.php?id=[0-9]*' | sed 's/.*=//' | sort -n | tail -1)
[ -n "$NEWID" ] && ok || bad "new recipe id"
expect_body "Smoke Test Jeera Rice" -b "$JAR" "$BASE/admin/edit.php?id=$NEWID"
expect_status 303 -b "$JAR" -c "$JAR" -X POST --data-urlencode "csrf=$T" "${FORM[@]}" -d "ing[name][]=Ghee" -d "ing[quantity][]=1" -d "ing[unit][]=tbsp" -d "ing[note][]=" -d "ing[search][]=" "$BASE/admin/edit.php?id=$NEWID"
expect_body "Ghee" "$BASE/recipe.php?r=smoke-test-jeera-rice-b-x-b"
curl -s -b "$JAR" -X POST --data-urlencode "csrf=$T" -d "title=" "$BASE/admin/edit.php" | grep -qF "Give the recipe a title." && ok || bad "validation message shown"
expect_status 400 -b "$JAR" -c "$JAR" -X POST -d "csrf=nope" -d "id=$NEWID" "$BASE/admin/delete.php"
expect_status 200 "$BASE/recipe.php?r=smoke-test-jeera-rice-b-x-b"
expect_status 303 -b "$JAR" -c "$JAR" -X POST --data-urlencode "csrf=$T" -d "id=$NEWID" "$BASE/admin/delete.php"
expect_status 404 "$BASE/recipe.php?r=smoke-test-jeera-rice-b-x-b"

echo "== logout"
expect_status 303 -b "$JAR" -c "$JAR" -X POST --data-urlencode "csrf=$T" "$BASE/admin/logout.php"
expect_status 302 -b "$JAR" "$BASE/admin/index.php"

echo "$pass passed, $fail failed"
[ "$fail" -eq 0 ]
