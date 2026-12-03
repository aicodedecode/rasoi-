#!/usr/bin/env bash
# HTTP smoke tests against a running instance (installed, with an admin account).
#   php -S 127.0.0.1:8000 tools/dev-router.php &
#   ADMIN_USER=chef ADMIN_PASS='your-password' bash tests/smoke.sh http://127.0.0.1:8000
set -u
BASE="${1:-http://127.0.0.1:8000}"
U="${ADMIN_USER:?set ADMIN_USER}"; P="${ADMIN_PASS:?set ADMIN_PASS}"
JAR="$(mktemp)"; trap 'rm -f "$JAR"' EXIT
pass=0; fail=0
N=$(python3 -c "import json;print(len(json.load(open('$(dirname "$0")/../tools/recipes.json'))['recipes']))")   # recipe count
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
expect_body "$N recipes" "$BASE/index.php"
expect_body "Paneer" "$BASE/index.php?q=paneer"
curl -s "$BASE/index.php?q=chettinad" | grep -qE "[1-9] recipes? match" && ok || bad "q=chettinad finds Chettinad dishes"
expect_body "Chettinad" "$BASE/index.php?q=chettinad"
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
expect_body "data-cook-servings>8<" "$BASE/cook.php?r=pav-bhaji&servings=8"
expect_body 'data-mise-qty>6</span> <span lang="en">Potatoes' "$BASE/cook.php?r=pav-bhaji&servings=8" # 3 potatoes for 4 -> 6 for 8
expect_body "Finished!" "$BASE/cook.php?r=pav-bhaji"
expect_body 'data-timer="480"' "$BASE/cook.php?r=pav-bhaji"
expect_body "data-cook-servings>4<" "$BASE/cook.php?r=pav-bhaji&servings=abc"
expect_status 200 "$BASE/list.php"
expect_body "tpl-empty" "$BASE/list.php"

echo "== v2 public: clean URLs, SEO, filters, pantry/planner, PWA"
PBM="$BASE/recipe/paneer-butter-masala"
expect_status 200 "$PBM"
expect_body "Paneer Butter Masala" "$PBM"
expect_body "पनीर बटर मसाला" "$PBM"
expect_body '<script type="application/ld+json">' "$PBM"
expect_body '"@type":"Recipe"' "$PBM"
expect_body '"recipeIngredient":["250 g Paneer, cubed"' "$PBM"
expect_body '"totalTime":"PT45M"' "$PBM"
expect_body '"suitableForDiet":["https://schema.org/VegetarianDiet","https://schema.org/GlutenFreeDiet"]' "$PBM"
expect_body '<meta property="og:title" content="Paneer Butter Masala">' "$PBM"
expect_body "<link rel=\"canonical\" href=\"$BASE/recipe/paneer-butter-masala\">" "$PBM"
expect_body 'Nutrition per serving' "$PBM"
expect_body 'kcal' "$PBM"
expect_body 'Swaps &amp; tips' "$PBM"
expect_body 'You might also cook' "$PBM"
expect_body 'data-review-form' "$PBM"
expect_body 'data-print' "$PBM"
expect_body 'href="/cook/paneer-butter-masala?servings=4"' "$PBM"
expect_body 'rel="manifest"' "$PBM"
expect_status 404 "$BASE/recipe/not-a-real-dish"
expect_status 200 "$BASE/cook/idli?servings=2"
expect_body "data-cook-servings>2<" "$BASE/cook/idli?servings=2"
expect_body 'href="/recipe/' "$BASE/index.php"
expect_body "Mysore Pak" "$BASE/index.php?tag=jain"
expect_no_body "Butter Chicken" "$BASE/index.php?tag=jain"
expect_no_body "Rava Upma" "$BASE/index.php?tag=jain"
expect_body "Sabudana Khichdi" "$BASE/index.php?tag=navratri"
expect_body "Kosha Mangsho" "$BASE/index.php?cuisine=Bengali"
expect_no_body "Laal Maas" "$BASE/index.php?spice=1"
expect_body "Masala Dosa" "$BASE/index.php?q=%E0%A4%A1%E0%A5%8B%E0%A4%B8%E0%A4%BE"   # Hindi search: डोसा
expect_body "$N recipes" "$BASE/index.php?tag=%3Cscript%3E&spice=9&cuisine=%27%20OR%201%3D1"   # bad values ignored
expect_body "Chutneys &amp; sides" "$BASE/index.php?category=side"
expect_body "Coconut Chutney" "$BASE/index.php?category=side"
expect_status 200 "$BASE/pantry.php"
expect_body "What can I cook?" "$BASE/pantry.php"
expect_status 200 "$BASE/planner.php"
expect_body "Plan the week" "$BASE/planner.php"
API=$(curl -s "$BASE/api.php?v=recipes")
[ "$(echo "$API" | grep -o '"slug":' | wc -l)" = "$N" ] && ok || bad "api has $N recipes"
echo "$API" | grep -qF '"staples":["water","salt","sugar","ghee","oil","ginger-garlic paste"' && ok || bad "api staples"
echo "$API" | grep -qF '"url":"\/recipe\/idli"' && ok || bad "api pretty urls"
curl -s -D - -o /dev/null "$BASE/api.php?v=recipes" | grep -qi "content-type: application/json" && ok || bad "api json type"
expect_status 404 "$BASE/api.php?v=admins"
expect_status 200 "$BASE/sitemap.xml"
[ "$(curl -s "$BASE/sitemap.xml" | grep -o '<url>' | wc -l)" = "$((N + 4))" ] && ok || bad "sitemap has $((N + 4)) urls (recipes + home, health, pantry, planner)"
expect_body "<loc>$BASE/recipe/paneer-butter-masala</loc>" "$BASE/sitemap.xml"
expect_body "Disallow: /admin/" "$BASE/robots.txt"
expect_body "Sitemap: $BASE/sitemap.xml" "$BASE/robots.txt"
expect_body '"display": "standalone"' "$BASE/manifest.webmanifest"
expect_body "self.addEventListener('fetch'" "$BASE/sw.js"
expect_status 200 "$BASE/offline.php"
expect_status 200 "$BASE/assets/img/icon-512.png"
expect_status 403 "$BASE/tests/fixtures/seed.json"
expect_status 403 "$BASE/includes/csv.php"
H=$(curl -s -D - -o /dev/null "$PBM")
echo "$H" | grep -qi "content-security-policy:.*worker-src 'self'" && ok || bad "CSP worker-src"
echo "$H" | grep -qi "set-cookie" && bad "recipe page with review form sets a cookie" || ok

echo "== v2 reviews: token, origin, validation, honeypot, moderation, rate limit"
expect_status 405 "$BASE/review.php"
TOKJSON=$(curl -s "$BASE/review.php?token=1")
echo "$TOKJSON" | grep -q '"token":"[0-9]*\.[a-f0-9]\{64\}"' && ok || bad "token endpoint: $TOKJSON"
expect_status 404 "$BASE/review.php?token=99999"
RTOK=$(echo "$TOKJSON" | sed 's/.*"token":"\([^"]*\)".*/\1/')
RV=(-d recipe_id=1 -d rating=5 --data-urlencode "author=<img src=x onerror=alert(1)>Smoke Tester" --data-urlencode "body=<script>alert(1)</script> Silky gravy, my family loved it.")
expect_status 400 -X POST -H "Accept: application/json" -d token=forged "${RV[@]}" "$BASE/review.php"
expect_status 403 -X POST -H "Origin: https://evil.example" --data-urlencode "token=$RTOK" "${RV[@]}" "$BASE/review.php"
expect_status 400 -X POST -H "Accept: application/json" --data-urlencode "token=$RTOK" -d recipe_id=2 -d rating=5 -d author=Someone --data-urlencode "body=Wrong recipe for this token." "$BASE/review.php"
sleep 3
expect_status 422 -X POST -H "Accept: application/json" --data-urlencode "token=$RTOK" -d recipe_id=1 -d rating=9 -d author=X -d body=short "$BASE/review.php"
expect_status 200 -X POST -H "Accept: application/json" --data-urlencode "token=$RTOK" -d website=http://spam.example "${RV[@]}" "$BASE/review.php"   # honeypot: fake OK
expect_status 201 -X POST -H "Accept: application/json" -H "Origin: $BASE" --data-urlencode "token=$RTOK" "${RV[@]}" "$BASE/review.php"
expect_status 303 -X POST --data-urlencode "token=$RTOK" -d recipe_id=1 -d rating=4 -d author=Second --data-urlencode "body=No-JS form post works too." "$BASE/review.php"
curl -s -o /dev/null -D - -X POST --data-urlencode "token=$RTOK" -d recipe_id=1 -d rating=4 -d author=Second --data-urlencode "body=Redirect back to the recipe." "$BASE/review.php" | grep -qi "location: /recipe/butter-chicken?review=" && ok || bad "redirect to recipe"
expect_status 429 -X POST -H "Accept: application/json" --data-urlencode "token=$RTOK" "${RV[@]}" "$BASE/review.php"   # 4th in 10 minutes
expect_no_body "Smoke Tester" "$BASE/recipe/butter-chicken"      # pending until approved
expect_no_body "aggregateRating" "$BASE/recipe/butter-chicken"

echo "== escaping / injection"
expect_no_body '<script>alert(1)</script>' "$BASE/index.php?q=%3Cscript%3Ealert(1)%3C%2Fscript%3E"
expect_body '&lt;script&gt;alert(1)&lt;/script&gt;' "$BASE/index.php?q=%3Cscript%3Ealert(1)%3C%2Fscript%3E"
expect_status 200 "$BASE/index.php?region=%27%3B%20DROP%20TABLE%20recipes%3B--"
expect_body "$N recipes" "$BASE/index.php?region=%27%3B%20DROP%20TABLE%20recipes%3B--" # bad filter ignored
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

echo "== v2 admin: dashboard, review moderation, CSV export/import"
expect_status 302 "$BASE/admin/dashboard.php"
expect_status 302 "$BASE/admin/csv.php?export=1"
expect_status 302 "$BASE/admin/reviews.php"
expect_body "Kitchen office" -b "$JAR" "$BASE/admin/dashboard.php"
expect_body "Reviews waiting" -b "$JAR" "$BASE/admin/dashboard.php"
expect_body "By cuisine" -b "$JAR" "$BASE/admin/dashboard.php"
RVPAGE=$(curl -s -b "$JAR" "$BASE/admin/reviews.php?status=pending")
echo "$RVPAGE" | grep -qF '&lt;img src=x onerror=alert(1)&gt;Smoke Tester' && ok || bad "admin review list escapes author"
echo "$RVPAGE" | grep -qF '&lt;script&gt;alert(1)&lt;/script&gt;' && ok || bad "admin review list escapes body"
IDS=$(echo "$RVPAGE" | grep -o 'name="ids\[\]" value="[0-9]*"' | sed 's/.*value="//;s/"//')
[ "$(echo "$IDS" | wc -w)" = "3" ] && ok || bad "3 pending reviews (honeypot + too-fast stored nothing): $IDS"
IDARGS=(); for i in $IDS; do IDARGS+=(-d "ids[]=$i"); done
expect_status 400 -b "$JAR" -X POST -d csrf=bad -d action=approve "${IDARGS[@]}" "$BASE/admin/reviews.php"
expect_status 405 -b "$JAR" -X PUT "$BASE/admin/reviews.php"
expect_status 303 -b "$JAR" -X POST --data-urlencode "csrf=$T" -d action=approve "${IDARGS[@]}" "$BASE/admin/reviews.php"
BC=$(curl -s "$BASE/recipe/butter-chicken")
echo "$BC" | grep -qF '&lt;img src=x onerror=alert(1)&gt;Smoke Tester' && ok || bad "approved review shown, escaped"
echo "$BC" | grep -qF '<img src=x' && bad "raw review HTML on page" || ok
echo "$BC" | grep -qF '"aggregateRating":{"@type":"AggregateRating","ratingValue":4.3,"ratingCount":3' && ok || bad "JSON-LD aggregateRating"
expect_body 'class="rating"' "$BASE/index.php?q=butter+chicken"
expect_status 303 -b "$JAR" -X POST --data-urlencode "csrf=$T" -d action=delete "${IDARGS[@]}" "$BASE/admin/reviews.php"
expect_no_body "Smoke Tester" "$BASE/recipe/butter-chicken"

CSVH=$(curl -s -D - -o /tmp/rasoi-export.csv -b "$JAR" "$BASE/admin/csv.php?export=1")
echo "$CSVH" | grep -qi "content-type: text/csv" && ok || bad "csv content type"
echo "$CSVH" | grep -qi 'content-disposition: attachment; filename="rasoi-recipes-' && ok || bad "csv attachment"
head -c 60 /tmp/rasoi-export.csv | grep -qF 'slug,title,title_hi,region' && ok || bad "csv header"
grep -qF 'पनीर बटर मसाला' /tmp/rasoi-export.csv && ok || bad "csv has Hindi"
[ "$(grep -c '^[a-z0-9-]*,' /tmp/rasoi-export.csv)" -ge "$N" ] && ok || bad "csv has $N rows"
CSVF=$(mktemp --suffix=.csv)
printf 'slug,title,title_hi,region,cuisine,category,diet,spice,tags,prep_minutes,cook_minutes,servings,accent,description,advance_prep,serving_tips,substitutions,ingredients,steps\nsmoke-csv-chaas,Smoke CSV Masala Chaas,मसाला छाछ,West,Gujarati,drink,veg,0,"gluten-free,jain",5,0,2,#88AA55,"=HYPERLINK(""http://evil.example"")",,Serve cold.,Add mint.,"2 | cup | Buttermilk (chaas) | chilled | buttermilk\n0.5 | tsp | Roasted cumin powder\nSalt","Whisk everything. | 1\nServe."\n' > "$CSVF"
T=$(csrf "$BASE/admin/csv.php")
expect_status 400 -b "$JAR" -F csrf=bad -F "csv=@$CSVF;type=text/csv" "$BASE/admin/csv.php"
curl -s -b "$JAR" -F "csrf=$T" -F mode=skip -F dry_run=1 -F "csv=@$CSVF;type=text/csv" "$BASE/admin/csv.php" | grep -qF 'Dry run, nothing saved' && ok || bad "csv dry run"
expect_status 404 "$BASE/recipe/smoke-csv-chaas"
curl -s -b "$JAR" -F "csrf=$T" -F mode=skip -F "csv=@$CSVF;type=text/csv" "$BASE/admin/csv.php" | grep -qF '1 new, 0 updated' && ok || bad "csv import"
expect_body "मसाला छाछ" "$BASE/recipe/smoke-csv-chaas"
expect_body '=HYPERLINK(&quot;http://evil.example&quot;)' "$BASE/recipe/smoke-csv-chaas"
curl -s -b "$JAR" -F "csrf=$T" -F mode=skip -F "csv=@$CSVF;type=text/csv" "$BASE/admin/csv.php" | grep -qF '0 new, 0 updated, 1 skipped' && ok || bad "csv re-import skips"
curl -s -b "$JAR" -F "csrf=$T" -F mode=skip -F "csv=@/tmp/rasoi-export.csv;type=text/csv" "$BASE/admin/csv.php" | grep -qF "0 new, 0 updated, $N skipped" && ok || bad "export re-imports cleanly"
printf 'title,region,category,diet,description,ingredients,steps\nBroken,Mars,main,veg,x,a,b\nFine Dish,North,main,veg,ok,1 | cup | Rice,Cook.\n' > "$CSVF"
curl -s -b "$JAR" -F "csrf=$T" -F mode=skip -F "csv=@$CSVF;type=text/csv" "$BASE/admin/csv.php" | grep -qF 'Nothing saved, fix these rows first' && ok || bad "csv all-or-nothing"
expect_status 404 "$BASE/recipe/fine-dish"
printf '<?php echo "pwned"; ?>' > "$CSVF"
curl -s -b "$JAR" -F "csrf=$T" -F "csv=@$CSVF;type=text/csv" "$BASE/admin/csv.php" | grep -qF 'Missing column' && ok || bad "php upload treated as bad csv"
rm -f "$CSVF"
CSVID=$(curl -s -b "$JAR" "$BASE/admin/index.php" | grep -B2 -A8 'Smoke CSV Masala Chaas' | grep -o 'name="id" value="[0-9]*"' | head -1 | sed 's/.*value="//;s/"//')
[ -n "$CSVID" ] && ok || bad "csv recipe id"
expect_status 303 -b "$JAR" -c "$JAR" -X POST --data-urlencode "csrf=$T" -d "id=$CSVID" "$BASE/admin/delete.php"
expect_status 404 "$BASE/recipe/smoke-csv-chaas"

echo "== logout"
expect_status 303 -b "$JAR" -c "$JAR" -X POST --data-urlencode "csrf=$T" "$BASE/admin/logout.php"
expect_status 302 -b "$JAR" "$BASE/admin/index.php"

echo "$pass passed, $fail failed"
[ "$fail" -eq 0 ]
