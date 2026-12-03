# Health modes

Rasoi works out approximate nutrition per serving for every recipe from its ingredients. It then tags each recipe with the health goals it meets, using fixed thresholds that come from Indian and international guidelines. The tags drive the **Health hub** (`/health/`), the **Health goal** chips and filter on the catalogue (`?goal=high-protein`), and the badges in each recipe's nutrition panel.

> **General guidance, not medical advice; follow your doctor/dietitian.** The site shows this line next to every diabetes or BP badge and on the hub. The numbers are estimates from average food values. Brands, cuts, portion sizes and how much oil and salt you actually use all change them.

## How the numbers are made

1. **Ingredient table.** `tools/nutrients.json` has **333 foods**, each with values per 100 g as bought (raw dal, raw rice, uncooked meat): energy, protein, available carbohydrate, fat, fibre, saturated fat, iron, calcium, sodium and *added* sugar. 208 rows come straight from **IFCT 2017**. The rest (dairy products, sugar and salt, soy foods, packaged foods and spice blends IFCT doesn't list) are rounded from USDA FoodData Central or typical Indian pack labels, and each row's `src` field says which source it uses. `tools/make_nutrients.py` regenerates the file from the IFCT 2017 CSV (`npm pack ifct2017`). Edit that script, not the JSON.
2. **Matching.** Rows are matched in order: the first regular expression that matches the lower-cased "name + search term" wins. Specific rows come before general ones: coconut milk before milk, *sprouted* moong before moong dal, shallots before onion, tamarind *chutney* before tamarind. `tests/health.php` pins about 40 tricky names.
3. **Units to grams.** Each row can carry its own unit weights: 1 cup toor dal = 200 g, 1 cup atta = 120 g, 1 cup besan = 92 g, 1 tbsp ghee = 13 g, 1 tsp salt = 6 g, an onion = 110 g, a shallot = 10 g, an egg = 50 g, a garlic clove = 4 g, an inch of ginger = 6 g, a bunch of spinach = 250 g. Anything else falls back to a generic table (cup 240 ml, tbsp 15, tsp 5, pinch 0.3 g). "To taste" counts as zero. Oil marked *for deep frying* counts at 10%, roughly what the food absorbs. A count of something with no piece weight, or an unknown unit, is left out and reported.
4. **Per serving.** The engine adds up every ingredient and divides by the recipe's servings (`recipe_nutrition()` in `includes/nutrition.php`). Sodium includes all the salt in the recipe. "Added sugar" is the sugar in table sugar, jaggery, honey, syrups, condensed milk and sweet chutneys, not the natural sugar in milk or fruit.
5. **Build check.** `php tools/check_nutrients.php` lists ingredients that have no nutrient row, and quantities that can't be converted. It warns and never fails. `tools/build_static.php` prints the same warnings. Across all 90 seeded recipes, and the ~300 recipes in the new data files being written, there are currently **0 unknown ingredients**.

## Goal tags and thresholds (per serving)

Meals are `main`, `rice` and `street`. Everything else (breakfast, snack, side, bread, salad, soup, drink) is a **light dish**. Sweets and drinks never get the diet goals (weight, diabetes, heart). The constants live in `HEALTH_THRESHOLDS` in `includes/nutrition.php`.

| Goal (hub card) | Rule | Why this number |
|---|---|---|
| **High protein** (Gym & muscle) | ≥ **20 g** protein for a meal, ≥ **10 g** for a light dish; protein ≥ **15 %** of the dish's energy; never a sweet | 20–40 g of protein per meal is the dose that maximises muscle protein synthesis (ISSN). 15 % of energy is the top of ICMR-NIN's usual 10–15 % protein:energy ratio, so it means more protein than a typical Indian dish. |
| **Weight-conscious** | ≤ **400 kcal** for a meal (≤ **250** for a light dish), fat ≤ **40 %** of energy, not deep-fried, ≤ **5 g** added sugar, and ≥ 6 g protein or ≥ 3 g fibre | About a quarter of a 1,660 kcal day for a sedentary woman (ICMR-NIN 2020). ICMR-NIN 2024 advises cutting down deep-fried food and added sugar. Protein and fibre keep you full. |
| **High fibre** | ≥ **6 g** fibre | A fifth of ICMR-NIN's ~30 g/day (15 g per 1,000 kcal). |
| **Iron-rich** (Iron & ferritin) | ≥ **4 mg** iron | 25 % of the ICMR-NIN 2020 EAR for adult women (15 mg/day; the RDA is 29 mg), rounded up. |
| **Diabetes-friendly** | **No** added sugar or jaggery; ≥ **4 g** fibre; ≤ **45 g** available carbs; ≤ **7 g** saturated fat; ≤ **500 kcal**; not deep-fried; ≥ **40 %** of the carbs from dal, beans, whole grains or millets (waived when the dish has < 15 g carbs) | ADA 2025 (5.14, 5.24): emphasise legumes, whole grains and high-fibre carbs, and minimise added sugar and refined grains. RSSDI 2022: complex, low-GI carbohydrates, limit white rice, 25–40 g fibre a day, saturated fat < 7–10 % of energy. 45 g is about 3 carb exchanges, a common per-meal amount. |
| **Heart-healthy / low sodium** (BP & heart) | ≤ **600 mg** sodium; ≤ **5 g** saturated fat; not deep-fried; ≤ 10 g added sugar; not a sweet or drink | WHO and ICMR-NIN: < 2,000 mg sodium (5 g salt) a day, so 600 mg is under a third of the day in one dish. DASH limits sodium (2,300 or 1,500 mg) and saturated fat. |
| **Easy to digest** (Sick-day / recovery) | The recipe carries the `easy-digest` tag in its data, or is on the hand-picked list (`EASY_DIGEST_SLUGS`: moong dal khichdi, idli, tomato rasam, ven pongal, dalma, kanda poha, sabudana khichdi, appam); plus spice ≤ medium, not deep-fried, fat ≤ 20 g | Bland, soft, warm food. This is a hand tag, not a computed one. |
| **Salads** / **Soups** | Category `salad` / `soup`, or the name says salad, kosambari, kachumber, sundal / soup, shorba, rasam, saaru, thukpa | |

**Deep-fried** means oil marked *for frying / for deep frying*, "deep-fry" in the method, or an ingredient that is already fried (sev, farsan, birista).

Each hub card sorts its recipes by the nutrient that matters for that goal: protein high to low (gym, salads), energy low to high (weight, soups), fibre high to low (fibre, diabetes), iron high to low, sodium low to high (BP & heart), and fat low to high (sick-day). On the 90 seeded recipes the tags currently come out as: high-protein 19, weight 8, high-fibre 25, iron-rich 11, diabetes 6, heart 6, easy-digest 8, soup 2, salad 0 (the new salad recipes add more).

## Tips shown on the hub (evidence)

- **Protein:** spread it over the day, about 20–40 g at each of 3–4 meals (ISSN; Schoenfeld & Aragon 2018: 0.4 g/kg per meal over at least four meals). The daily target for strength training is 1.6–2.2 g/kg (Morton et al. 2018 meta-analysis; ISSN 1.4–2.0 g/kg). ICMR-NIN 2024 notes that gains plateau around 1.6 g/kg, advises food over protein powders, and says to combine cereal and dal about 3:1. The **protein calculator** on the gym card shows weight × 1.6–2.2 g a day and weight × 0.4 g a meal, with a kidney-disease caution. The recipe page shows "For gym: X g protein per serving", measured against 112 g a day for a 70 kg person (1.6 g/kg).
- **Iron:** eat vitamin C (lemon, amla, guava, tomato, capsicum) with plant iron. Keep tea and coffee at least an hour before and after iron-rich meals, because their tannins block absorption (ICMR-NIN 2024; NIH ODS; a stable-isotope trial found a 1-hour gap halves the inhibition). Low ferritin needs a doctor; food alone may not fix it.
- **Salt / BP:** under 5 g of salt a day in all, which is about 2 g of sodium. Watch the hidden salt in pickles, papad and namkeen, and get potassium from vegetables, fruit and dal (WHO; ICMR-NIN Guideline 11; DASH).
- **Diabetes:** pair carbs with dal, vegetables and curd, choose whole grains and millets over white rice and maida, and keep portions steady (ADA 2025; RSSDI 2022).
- **Weight:** fill half the plate with vegetables, keep cooking oil to about 20–25 g a day, and steam, grill or sauté rather than deep-fry (ICMR-NIN 2024).

## Sources

| Source | Used for |
|---|---|
| ICMR-NIN Expert Committee, *Dietary Guidelines for Indians 2024*: <https://nin.res.in/dietaryguidelines/pdfjs/locale/DGI_2024.pdf> | Salt ≤ 5 g/day (Guideline 11), added sugar < 5 % of energy, tea and coffee ≥ 1 h away from meals (iron), vitamin C fruit for iron absorption, cereal:pulse 3:1, the ~1.6 g/kg plateau and caution on protein powders, cooking methods, oil 20–30 g/day |
| ICMR-NIN, *Nutrient Requirements for Indians (RDA & EAR) 2020*, brief note: <https://www.nin.res.in/rdabook/brief_note.pdf>; short report: <https://d2y0rn4f1ve9hm.cloudfront.net/2022/12/RDA_short_report1.pdf> | Protein EAR 0.66, RDA 0.83 g/kg; iron for adult women EAR 15, RDA 29 mg (men 11 / 19); calcium RDA 1,000 mg; energy 1,660–2,710 kcal. Fibre: the 2020 short report says 40 g/2,000 kcal, and the 2024 revised summary 30 g/2,000 kcal (15 g/1,000). Rasoi uses the more conservative 30 g. |
| Longvah T, Ananthan R, Bhaskarachary K, Venkaiah K, *Indian Food Composition Tables 2017*, NIN-ICMR: <https://www.nin.res.in/ebooks/IFCT2017.pdf> (machine-readable transcription: <https://github.com/nodef/ifct2017>) | 208 of the 333 rows in `tools/nutrients.json` |
| USDA FoodData Central: <https://fdc.nal.usda.gov/> | Foods IFCT 2017 does not list (curd, butter, cream, cheese, sugar, salt, tofu, soya chunks, oats, packaged foods); approximate |
| WHO, *Sodium reduction* fact sheet (2026): <https://www.who.int/news-room/fact-sheets/detail/sodium-reduction> | < 2,000 mg sodium (< 5 g salt) a day for adults; 1 g salt = 400 mg sodium |
| NHLBI, *Following DASH*: <https://www.nhlbi.nih.gov/health/dash/following-dash> | DASH sodium limit 2,300 mg (1,500 mg lowers BP further); limits on saturated fat and sweets |
| American Diabetes Association, *Standards of Care in Diabetes—2025*, section 5: <https://diabetesjournals.org/care/article/48/Supplement_1/S86/157563/5-Facilitating-Positive-Health-Behaviors-and-Well> | Emphasise non-starchy vegetables, legumes, whole grains; minimise sugar-sweetened drinks, sweets and refined grains; ≥ 14 g fibre per 1,000 kcal; reducing overall carbs improves glycaemia |
| RSSDI Clinical Practice Recommendations 2022: <http://www.rssdi.in/newwebsite/RSSDI-Clinical-Practice-Recommendations-2022%20(1).pdf> | Complex, low-GI carbs; limit white rice; fibre 25–40 g a day; salt < 5 g a day; avoid fried foods and sugar-sweetened drinks |
| Jäger R et al., *ISSN Position Stand: protein and exercise* (2017): <https://doi.org/10.1186/s12970-017-0177-8> | 1.4–2.0 g/kg a day; 20–40 g (0.25 g/kg) per dose, every 3–4 h |
| Schoenfeld BJ, Aragon AA, *How much protein can the body use in a single meal…* (2018): <https://doi.org/10.1186/s12970-018-0215-1> | 0.4 g/kg per meal over ≥ 4 meals, 1.6–2.2 g/kg a day |
| Morton RW et al., meta-analysis, *Br J Sports Med* 2018: <https://bjsm.bmj.com/content/52/6/376.full> | No further gains in fat-free mass beyond ~1.62 g/kg (95 % CI up to 2.2) |
| NIH Office of Dietary Supplements, *Iron fact sheet*: <https://ods.od.nih.gov/factsheets/Iron-HealthProfessional/> | Vitamin C and meat enhance non-heme iron; phytate and polyphenols inhibit it |
| Ahmad Fuzi SF et al., *Am J Clin Nutr* 2017: <https://ajcn.nutrition.org/article/S0002-9165%2822%2902698-3/fulltext> | Tea 1 h after an iron meal roughly halves tea's inhibition of iron absorption |

All the pages above were fetched on 2026-12-03. The two Springer/BMC papers and the BMJ meta-analysis refused automated fetches, so their conclusions were read from the Europe PMC abstracts of the same DOIs.

## Code map

| File | What |
|---|---|
| `tools/make_nutrients.py` → `tools/nutrients.json` | the ingredient table (generator + data) |
| `includes/nutrition.php` | `nutrient_food()`, `nutrient_grams()`, `recipe_nutrition()`, `recipe_goals()`, `HEALTH_THRESHOLDS`, `health_goal_meta()`, `protein_target()` |
| `includes/repo.php` | `recipe_health_index()`, `recipes_for_goal()`, `goal` in `read_filters()` / `find_recipes()` / the static catalogue JSON |
| `health.php` → `static/health/` | the hub; `assets/js/health.js` is the protein calculator |
| `recipe.php` | the nutrition panel: 10 values, badges, gym line, disclaimer, JSON-LD fibre / sat fat / sodium |
| `index.php`, `assets/js/static.js` | goal chips and the Health goal filter |
| `includes/i18n.php` | every new label in English and Hindi (`goal.*`, `goalrule.*`, `goaltip.*`, `badge.*`, `h.*`) |
| `tools/check_nutrients.php` | the warn-only build check |
| `tests/health.php`, `tests/health.test.js` | engine, units, thresholds, hub rendering; hub, filter and recipe panel in Chromium |
