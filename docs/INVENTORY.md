# Kitchen inventory (रसोई भंडार)

The **Kitchen** tab (`/inventory/`, `inventory.php`) keeps what is in your kitchen, with amounts, on your device. You add stock by typing or speaking a list ("1kg gobi, 300gm chilli, 2 litre doodh"). When you cook a recipe, **I cooked this** takes its ingredients out. Recipe cards show **You have everything** or **Missing 2**, and the catalogue's **Can cook now** chip lists the recipes your stock covers.

Everything runs in the browser and is stored in `localStorage` (`rasoi.kitchen.v1` for the stock, `rasoi.kitchen.log.v1` for the cooking history, `rasoi.kitchen.events.v1` for the change history), always through `Rasoi.Store` (`assets/js/core.js`), a small get/set/remove adapter so a cloud-sync backend can be added later without touching the pages. There is no server, account or upload. The same code is meant to ship in the Capacitor Android app.

| File | What it does |
|---|---|
| `assets/js/kitchen.js` | Pure logic and the store, with no DOM: the parser, unit conversion, merging, the deduction plan, apply, undo, backup. Unit-tested in `tests/kitchen.test.js`. |
| `assets/js/inventory.js` | The Kitchen page: quick add (typed or by voice) with a preview, the stock list, low stock, history, backup. |
| `assets/js/cooked.js` | The **I cooked this** sheet (recipe page and cook mode's Finished screen), the "Missing N" line on recipe pages, card badges and `Rasoi.KitchenCan` for the **Can cook now** chip (`assets/js/static.js`). It loads `kitchen.js` and the ingredient data only when the kitchen has items. |
| `assets/js/produce.js` + `assets/data/produce.json` | The picture picker (86 items in 6 groups with Hindi names and Hinglish synonyms) and each item's defaults: usual amount and unit, where it is kept, shelf life per place, low-stock mark. Shared with Scan ([SCAN.md](SCAN.md)) and the pantry page. |
| `tools/kitchen_units.json` | The data: piece weights, densities, "to taste" defaults, ambiguous words and extra aliases. It ships inside `api/recipes.json` as `kitchen`. |
| `api/recipes.json` → `units` | The grams per spoon, cup or piece of each ingredient, from the nutrition catalogue (`includes/ingredients.php`). |

## How a list is read

`Kitchen.parse(text, data)` turns free text into preview rows `{raw, name, key, choices, qty, unit, known}`. It runs offline and never guesses silently.

1. **Normalise.** Devanagari digits (२ → 2) are converted. Nukta and chandrabindu are folded (प्याज़ = प्याज). `1,000 g` becomes 1000 g. "1 point 5" becomes 1.5. "one and a half" / "2 and half" become 1.5 / 2.5. Numbers stuck to units are split (`300gm`, `1kg`, `12ande`, `1½kg`).
2. **Split into chunks** on commas, semicolons, new lines, `।`, `+`, and the words *and, aur, और, &, plus, then*.
3. **Split chunks into items.** Speech from Chrome usually has no commas ("1 kg gobi 1 kg salt 300 gram chilli"). A new item starts at every quantity that follows a name. When the name comes first ("gobi 1 kg aloo 2 kg"), the quantity closes that item.
4. **Quantities:**
   - digits and decimals: `1.5`
   - fractions: `1/2`, `½`, `1 1/2`, `1½`
   - English words: *one … twelve, fifteen, twenty, fifty, hundred, half, quarter, a/an* (before a unit)
   - Hinglish: *ek, do, teen, char, paanch, chhe, saat, aath, nau, das, gyarah, barah, bees*
   - Devanagari: *एक … बारह, बीस, सौ*
   - fractions in words: *aadha/आधा* ½, *dedh/डेढ़* 1½, *dhai/ढाई* 2½
   - *sawa/सवा* adds ¼: "sawa kilo" = 1¼ kg, "sawa do" = 2¼
   - *paune/पौने* takes ¼ away: "paune do kilo" = 1¾ kg
   - multipliers: *sau/hundred* ×100 ("dhai sau gram" = 250 g), *hazaar/thousand* ×1000
   - **paav/pav/pao/पाव = 250 g** when a name follows ("paav paneer", "do paav tamatar" = 500 g, "pav kilo adrak"). At the end of a chunk, "4 pav" is bread.
5. **Units** are read only straight after a quantity:

   | Written | Stored as |
   |---|---|
   | kg, kgs, kilo, kilogram, किलो | kg |
   | g, gm, gms, gram, grams, ग्राम | g |
   | ml, millilitre, मिली | ml |
   | l, lt, ltr, litre, liter, लीटर | l |
   | dozen, darjan, दर्जन | 12 pcs |
   | pcs, pc, piece, nos, nag, नग | pcs |
   | packet, pkt, pack, पैकेट | packet |
   | bunch, gaddi, गड्डी | bunch |
   | tbsp, tablespoon, chammach, चम्मच | tbsp |
   | tsp, teaspoon | tsp |
   | cup, कप | cup |

   "4 cloves garlic" becomes 20 g of garlic. With no unit, a count is pieces ("12 ande" = 12 pcs). With no quantity, the item is stored as "some" (no amount).
6. **Names → ingredients.** Filler words are dropped (*of, ka, ki, ke, some, about, lagbhag…*). The name is then matched in this order:
   1. the pantry's Hinglish aliases (*gobi → cauliflower, pyaz → onion, doodh → milk, ande → egg*)
   2. the extra aliases in `kitchen_units.json`, including Devanagari (*दूध, अंडे, गोभी, आलू*)
   3. the Hindi catalogue labels
   4. the pantry matcher, `Rasoi.matchKey`, which handles plurals and partial names

   Typos are allowed more strictly than in the pantry: 1 for words under 7 letters, 2 above. So "tamatr" is still tomato, but "maggi" does not become "malai".
   - **Ambiguous words ask.** For *chilli/mirch/mirchi*, *methi*, *dhaniya* and *chana*, the preview shows "Which one?" with the usual meaning preselected (green chilli, methi leaves, coriander leaves, chickpeas). For *dal/दाल*, nothing is preselected and **Add** refuses until you pick one.
   - **Unknown names** ("maggi") are kept as your own item (`custom:maggi`). They are tracked but never match a recipe.

The preview lets you change the ingredient, amount and unit of every line, or remove it, before **Add to kitchen**.

The user's own sentence, `1kg gobi, 1kg salt, 300gm chilli, 2 litre doodh, 12 ande, aadha kilo pyaz, 250 g paneer`, reads as:

| Line | Ingredient | Amount |
|---|---|---|
| 1kg gobi | cauliflower | 1 kg |
| 1kg salt | salt | 1 kg |
| 300gm chilli | green chilli (asks: or dried red chilli, red chilli powder, Kashmiri chilli powder) | 300 g |
| 2 litre doodh | milk | 2 l |
| 12 ande | egg | 12 pcs |
| aadha kilo pyaz | onion | 0.5 kg (stored as 500 g) |
| 250 g paneer | paneer | 250 g |

## Units and merging

Units in the same family convert directly:

- **mass:** g, kg
- **volume:** ml, l, cup = 240 ml, tbsp = 15 ml, tsp = 5 ml
- **count:** pcs, dozen = 12

Across families, Rasoi goes through grams. `Kitchen.unitGrams(key, unit)` uses:

1. **pieces** in `kitchen_units.json`
2. that file's per-ingredient **units** (garlic clove, ginger inch, coriander bunch…)
3. the nutrition catalogue's spoon, cup and piece weights (`api/recipes.json` → `units`, for example salt 6 g a tsp)
4. for spoons and cups with no weight, **density** × ml (oil 0.92, ghee 0.91, milk 1.03, anything else 1)
5. **generic** small units (pinch 0.4 g, sprig 1 g, inch 5 g)

Anything else is "can't convert" (packets of milk and litres of milk, for example), and stays on separate lines.

When new stock comes in, it is added to an existing line of the same ingredient whose unit converts: 1 kg + 500 g = 1.5 kg, and 1 kg onions + 4 onions = 1.6 kg at 150 g each. Amounts are tidied after every change: 1250 g → 1.25 kg, 0.25 kg → 250 g, 1500 ml → 1.5 l. Amounts never go below zero.

### Average weights (`tools/kitchen_units.json`)

| Item | Weight | | Item | Weight |
|---|---|---|---|---|
| onion | 150 g | | egg | 50 g |
| tomato | 100 g | | green chilli | 5 g |
| potato | 150 g | | garlic clove | 5 g |
| lemon | 50 g | | ginger, 1 inch | 6 g |
| cauliflower head | 600 g | | cabbage head | 800 g |
| capsicum | 120 g | | carrot | 70 g |
| paneer block | 200 g | | coriander bunch | 100 g |
| spinach bunch | 250 g | | bread / pav | 30 g |

These are ordinary Indian-market sizes, rounded. They are checked against USDA FoodData Central portion weights: medium onion 110 g and large 150 g, medium tomato 123 g, medium potato 173 g, large egg 50 g, garlic clove 3–5 g, medium cauliflower 575 g. Loose onions and potatoes in India are usually smaller than US produce, so 150 g is used for both. Edit the file and rebuild to change any of them.

## "I cooked this": the deduction

`Kitchen.plan(ingredients, baseServings, servings, items, data, {basics})` returns one line for each recipe ingredient (water is left out):

- **Scaling.** The need is `qty × servings ÷ base servings`, using the servings you chose with the scaler, exactly and not rounded the way the scaler displays it.
- **Status:**
  - **ok:** there is enough
  - **short:** there is some, but not enough. The shortfall is shown, and only what is there is taken.
  - **missing:** not in the kitchen, or the line is at 0
  - **assumed:** a basic you don't track, such as salt, oil or common spices. This applies only while "Assume the basics" is on, which is the default, the same as the pantry. Turn it off and untracked basics count as missing.
  - **default:** the recipe says "to taste" and a documented default is used. Per batch at the recipe's own servings, scaled: salt 5 g, sugar 5 g, oil 15 ml, ghee 10 g.
  - **skip:** "to taste" with no default. Nothing is taken.
  - **nounit:** the units can't be related (1 cup of milk against stock in packets). The line is unticked, and you can type an amount.
  - **unknown:** in stock, but with no amount
- **The same ingredient twice** (oil for the tadka and oil for frying) draws from what is left after the first line.
- In the sheet, every line can be **unticked or edited**. Amounts are in the stock's own unit. "Take out N items" applies the ticked lines with `Kitchen.apply()`.
- `Kitchen.apply()` never goes below zero. It writes a history entry with the date, recipe, servings, each amount taken with its unit, and the shortfalls.
- **Undo** (in the toast, and in "Cooked recently" on the Kitchen page) adds each amount back to the same item, converting if its unit changed meanwhile (1 kg → 400 g → back to 1 kg). It re-creates the item if you deleted it. Each entry can be undone once.

**Example: Aloo Gobi for 4** (the recipe's own servings), with the user's sentence plus 2 kg potatoes in stock:

| Ingredient | Recipe | Taken | Left |
|---|---|---|---|
| Cauliflower | 1 head | 0.6 kg | 400 g |
| Potatoes | 2 | 0.3 kg | 1.7 kg |
| Onion | 1 | 150 g | 350 g |
| Green chillies | 2 | 10 g | 290 g |
| Salt | 1¼ tsp | 7.5 g | 992.5 g |
| Tomato, ginger, Kashmiri chilli powder, amchur, coriander leaves | | not in kitchen: "Missing 5", offered for the shopping list | |
| Cumin, turmeric, coriander powder, garam masala, oil | | basics, not tracked (assumed) | |

For 8 servings, every amount doubles: cauliflower 1.2 kg, potatoes 0.6 kg.

**Add missing to shopping list** puts the shortfalls on the list. A short line adds the amount it is short by, in the stock's unit. A missing line adds the recipe's scaled amount.

## Places, use-by and Use soon (v3.4)

- **Where it is kept.** Every item has a place: **Fridge**, **Freezer** or **Pantry shelf**. Items added from the picker, from Scan or by typing take the usual place from `produce.json` (typed "6 ande" lands in the fridge, rice on the pantry shelf); edit an item to move it. A row of chips above the list (**All (7) · Fridge (4) · Freezer (1) · Pantry shelf (2)**) filters by place.
- **Use-by.** Items with a known shelf life get a use-by date counted from the day they are added (`shelf` days for that place in `produce.json`: cautious home estimates from USDA FoodKeeper ranges and FSSAI home-storage advice). Rows show "3 days left", "Use today" or "2 d past use-by". Merging the same item keeps the earlier date. You can edit or clear the date.
- **Use soon · जल्दी इस्तेमाल करें.** A strip at the top lists what expires within 2 days or is past (`Kitchen.useSoon`), soonest first, with up to four recipes that use the most of them, then the most popular (`Kitchen.recipesFor`): "Palak Paneer · uses spinach, paneer, tomato".
- **Running low · Restock.** Items under their low mark sit in a Running low box. **Restocked +5 kg** adds the usual purchase in a readable unit (5 kg, not 5000 g) and **Add low items to shopping list** sends the rest to the list.
- **Select mode and bulk actions.** **Select** shows a checkbox per row and a bar with **Move to…** (fridge, freezer, pantry shelf), **Used up** and **Delete**. Each bulk action is one history entry with **Undo**.
- **History and undo.** The change history (last 60 entries) records adds, edits, moves, restocks, deletes and cooking. **Undo last change** reverses the newest one; +/− taps on one item within a minute count as one entry.
- **Pick from list.** Besides typing and voice, **Pick from list** opens the picture picker; picking milk adds 1 l in the fridge with a use-by 3 days out and a low mark of 250 ml.
- **Deletes never ask.** Delete, Clear and Import act at once and show one snackbar with **Undo** (several deletes in a row share it: "3 items deleted"). A double tap deletes one row, not the row that slides under your finger.

## Recipe status and "Can cook now"

`Kitchen.status()` runs the same plan at the recipe's own servings (on a recipe page, the chosen servings). **You have everything** means every line is ok, default, assumed or skip, and at least one line comes from your stock. Otherwise the line reads **Missing N**, counting missing and short lines.

The catalogue computes this for every recipe once (`Rasoi.KitchenCan`). `?cook=now` (the **Can cook now** chip, static edition only) shows only those recipes. The badges and the extra script are loaded only when the kitchen has items, so the home page costs nothing extra for new visitors.

## Voice

- **Default: the browser's Web Speech API** (`SpeechRecognition` / `webkitSpeechRecognition`). It works in Chrome on Android, with a language picker for **English (en-IN)** and **हिंदी (hi-IN)**. The picker remembers your choice and starts from the page language. The mic needs a tap, and permission errors are explained ("The microphone is blocked…", "Didn't catch that", "needs an internet connection"). The page says that **Chrome sends the audio to Google's servers** to turn it into text.
- **Fallback: on-device Cactus Whistle (English only).** If the browser has no speech recognition and you already downloaded the Whistle model for voice cook mode (On-device AI settings), a "Hold to speak" button appears. The audio never leaves the phone.
- **Otherwise** the mic is hidden and a note says to type the list.
- Either way, the transcript is appended to the box and read into the preview. Nothing is added until you confirm.

## Backup

- **Export backup** downloads `rasoi-kitchen-YYYY-MM-DD.json` (`{app, kind, version: 2, items, log, profile}`). Version 2 adds each item's place and use-by date, and your profile (`/profile/`).
- **Import backup** checks the file and replaces your kitchen at once, with **Undo** in the snackbar. Unknown fields are dropped, numbers are checked, units are limited to the known list, strings are capped and the profile is cleaned (`Profile.clean`). Version 1 files still import. Files over 2 MB are refused.
- **Clear kitchen** deletes the stock and the history at once, with **Undo**.

## Security

All user text (typed lists, item names, imported files) goes into the page with `textContent` or `value`, never `innerHTML`. The only `innerHTML` is a static close icon. Imported JSON is validated by `Kitchen.cleanItem()`. The page keeps the site's CSP (`script-src 'self'`). `kitchen.js` is loaded on demand from the same origin.

## Limits

- Weights are averages, so a big cauliflower or small onions will drift. Edit the stock or the deduction line when it matters.
- Speech quality depends on the browser. Chrome's hi-IN gives Devanagari, which the parser reads. Whistle understands English only.
- "Can cook now" uses each recipe's own servings and treats untracked basics as present while the "Assume the basics" option is on.
- Items not used by any recipe are stored but never matched to recipes.
- The PHP edition renders the Kitchen page and its nav entry, but the "Can cook now" chip is in the static edition only.
- Use-by dates are estimates from the day you add an item, not from the packet. Edit the date when the packet says otherwise.
- Everything stays on this device. `Rasoi.Store` is ready for a sync adapter, but there is no sync yet.
