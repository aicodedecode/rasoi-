# Hindi recipe content (v3.6)

When हिंदी is selected, every recipe is in Hindi: title, description, make-ahead note, ingredient names, amounts
(कप, छोटा चम्मच, बड़े चम्मच, ग्राम, चुटकी…), ingredient notes, steps, step timers, serving tips and substitutions, cuisine
names, cook mode (including read-aloud, which uses a Hindi voice when the phone has one), the shopping list (and the
WhatsApp share text), planner-made lists, and the kitchen "missing" lines. Search takes Hindi words (राजमा, पनीर, आलू,
छोले), and प्याज़ / प्याज or आँच / आंच count as the same word.

## Where it lives

| File | What |
|---|---|
| `tools/recipes_hi.json` | The Hindi text, keyed by recipe slug: `title, cuisine, description, advance_prep, serving_tips, substitutions, ingredients[i].{name, note}, steps[n]`. Same order as `tools/recipes.json`. **This is the file to edit by hand.** |
| `tools/hindi/names.txt`, `notes.txt`, `cuisines.txt` | Every ingredient name (405), ingredient note (537) and cuisine (54), written by hand, `English|हिंदी`. |
| `tools/hindi/reviewed.json` | Lines read and rewritten by hand (they win over everything else). |
| `tools/make_hindi.py` | Builds `recipes_hi.json` from the above. Without `--draft` it keeps the long text already in the file, so hand edits survive. |
| `tools/check_hindi.py` | Fails if a recipe, field, ingredient or step has no Hindi, if counts differ, or if a step's numbers (amounts, minutes, whistles) differ from the English step. Run by `tests/hindi.test.js`. |

At build time `includes/store.php` (`recipes_with_hindi()`) attaches the Hindi to each recipe row (`description_hi`,
`ingredients[i].name_hi`, `steps[n].instruction_hi`…). Pages render both languages side by side
(`<span data-l="en">…</span><span data-l="hi" lang="hi">…</span>`) and CSS shows the one in `<html data-lang>`, so the
switch is instant, needs no reload and works offline from the saved page. Scripts that write text (servings scaler,
cook mode, list, planner, kitchen sheet) carry `hi` fields and write both spans (`Rasoi.setBi`).

Kitchen deduction, the pantry matcher, list merging and the store links keep working on the canonical ingredient key
and the English search term, never on the displayed text.

Amounts inside Hindi steps scale with servings too: `scaleText()` (JS) and `scale_text()` (PHP) understand
`छोटा/बड़ा चम्मच`, `कप`, `ग्राम`, `किलो`, `मिली`, `लीटर` and switch `बड़ा` ↔ `बड़े` with the amount.

## How the text was made (honest method)

* **Short text by hand:** all 405 ingredient names, 537 ingredient notes, 54 cuisines and the unit words, in the words a
  home cook uses (हल्दी, जीरा, अदरक-लहसुन पेस्ट, कसूरी मेथी, हरा धनिया, राई, अरहर दाल, कुकर, मिक्सी).
* **Long text (1,483 steps, descriptions, tips, substitutions, make-ahead notes):** a machine-translation draft, then
  `post_edit()` in `tools/make_hindi.py`: 93 word rules plus a few sentence rules that replace literal or bookish words with kitchen
  Hindi (टेबल स्पून → बड़ा चम्मच, धनिया पत्ती → हरा धनिया, प्रयोग करें → इस्तेमाल करें, रद्द करना (“set aside”) → अलग रख दें,
  "with a little heat" गर्मी → तीखापन, सरसों के बीज छिड़कें → राई चटकाएँ, -िये / -ो imperatives → -ें, Hindi full stops,
  "vegan" always वीगन, never शाकाहारी), keeps the cooker in "pressure cook" steps, and normalises ½ / ¼ amounts.
* **Read line by line and rewritten by hand: all 302 recipes** (`tools/hindi/reviewed.json`, 302 slugs). Every
  description, make-ahead note, serving tip, substitution and step was compared with `tools/recipes.json` and rewritten
  in North-Indian home-kitchen Hindi (भूनें, तड़का, धीमी आँच, कुकर, मिक्सी; कप / छोटा चम्मच / बड़ा चम्मच), region by
  region (North 106, South 76, West 61, East 39, North-East 20), keeping every number, temperature and time and every
  step. Regional dish words stay as cooks say them (करील, ङारी, अखुनी, खार, पखाल). The machine draft and `post_edit()`
  remain only as the fallback for new recipes that have not been reviewed yet.

## Checks

* `python3 tools/check_hindi.py [--warn]`: reports how many recipes are reviewed by hand, and fails on a missing
  field, count mismatch, a step whose numbers differ from the English, a temperature unit (°C/°F) lost or added,
  leftover Latin-script words beyond the allowed loanwords (cooker brand names, °C, etc.), or vendor/model names in
  the text. `--warn` also prints softer warnings.
* `node tests/hindi.test.js`: completeness and parity (302 recipes, 1,483 steps, 3,466 ingredients), no mostly-English
  step, वीगन, Hindi unit words, JS/PHP parity of Hindi step scaling and folding.
* `node tests/v360.browser.test.js static /rasoi- hindi`: a recipe fully in Hindi at 390×844, instant switch and back,
  persisted after reload, Hindi amounts and step amounts scale, list (Hindi names and amounts, instant switch), cook
  mode (and read-aloud text), planner → list, kitchen status, Hindi search, offline recipe in Hindi.
