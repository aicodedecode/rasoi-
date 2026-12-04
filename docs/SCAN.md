# Scan your fridge (`/scan/`)

**Scan** turns a photo of your fridge, sabzi basket or shelf into kitchen stock. It is reached from the **Scan your fridge** button on Home, the **Scan** button on the Kitchen page and the "Scan" install shortcut. Detection is optional and runs on the phone; whether or not it is on, you check every item before anything is saved.

| File | What it does |
|---|---|
| `scan.php` → `static/scan/index.html` | The page: camera and gallery inputs, the opt-in detection panel, the review grid |
| `assets/js/scan.js` | Photo decoding, the review grid, Add to Kitchen / Find recipes |
| `assets/js/ai.js` (`Rasoi.ScanAI`) | Opt-in Mirage download and `describe(canvas)` in a Web Worker (`ai-worker.js`, Cactus 4.0.0) |
| `assets/js/ai-core.js` (`visionToKeys`) | Maps what Mirage saw to kitchen keys (minimum score 0.3) |
| `assets/js/produce.js` + `assets/data/produce.json` | The manual picker and the defaults (amount, unit, place, shelf life, low mark) for 86 items |

## Flow

1. **Photo.** **Take a photo** opens the rear camera (`<input type=file accept="image/*" capture=environment>`). **Choose from gallery** has no `capture`. Any image the browser can decode is accepted, including files Android hands over with an empty MIME type. The photo is turned upright from its EXIF orientation (`createImageBitmap(…, {imageOrientation: 'from-image'})`, with an `<img>` fallback) and scaled so its longest side is at most **768 px** before anything else happens. Full 12 MP camera photos made the old pantry scan slow or crash. The photo stays visible next to the results, and it never leaves the phone.
2. **Detection (optional).** If on-device detection is on, Mirage describes the photo (objects and packet text) and `visionToKeys` maps the labels to kitchen keys through the produce catalogue, the recipe ingredient names, Hindi names and Hinglish aliases ("pepper" → capsicum, "cherry tomatoes" → tomato). Food words no recipe uses are listed apart ("Also seen (not in any recipe yet): …") and are not ticked.
3. **Review grid.** Each item gets a tile with its icon, English and Hindi names, how sure the model was ("49% sure", shown in red below 50%) or "Added by you", an amount stepper in a sensible unit (≈ grams under piece counts), a tap to skip, and **Not this? Change**, which opens the picker in single-pick mode. **Add more** opens the picker. Nothing is saved yet.
4. **Confirm.** **Add N to Kitchen** merges only the ticked items into the inventory, each with its usual place (fridge, freezer or pantry shelf) and a use-by date from `produce.json`. The status line then links to the Kitchen. **Find recipes** ticks the items in **What can I cook?** (`/pantry/`) instead.

## Fallback: never a dead end

Detection is **off until you turn it on** (a one-time download of about 23 MB, then it works offline). When it is off, unsupported (no WebAssembly, Worker, Cache Storage or secure context), still downloading, slower than **45 s**, or it fails, the page says so in plain words and opens the **manual picker** with the photo still on screen:

- 86 items in 6 groups (Sabzi 36, Dal & grains 15, Masale 13, Fruits 10, Dairy & eggs 8, Meat & fish 4), each with an emoji, English and Hindi names
- search in English, Hinglish or Devanagari (`pyaz` → Onion, `भिंडी` → Okra)
- multi-select with a quantity stepper on each picked tile, at 44 px targets
- **Pick by hand** on the Scan page opens the picker without a photo, and the pantry page and Kitchen use the same picker

## Measured quality

`node tools/scan_quality.js` runs the real Mirage model (Cactus 4.0.0, the pinned weights in `tests/.models/`) on freely licensed photos and scores the result against a hand-made list of what is visibly in each photo, counting only items in the produce catalogue. Measured on 2026-12-04 in headless Chromium on a desktop CPU (`tests/fixtures/scan/quality.json`):

| Photo (`tests/fixtures/`) | What is in it | Mirage found | Precision | Recall | Model time |
|---|---|---|---|---|---|
| `scan/okra-potato-onion-tomato.jpg` | okra, potato, onion, tomato, raw banana | tomato, french beans, cucumber, bread | 25% | 20% | 2.3 s |
| `scan/colours-of-india-veg.jpg` | green chilli, tomato, onion, potato | tomato | 100% | 25% | 1.6 s |
| `scan/sabzi-mandi.jpg` | tomato, carrot, capsicum, brinjal, cucumber, coriander, potato | tomato, cabbage, mango, capsicum, cucumber | 60% | 43% | 2.5 s |
| `scan/limes-gourds-brinjal.jpg` | lemon, brinjal | chicken | 0% | 0% | 1.8 s |
| `veg-bin.jpg` (CC0) | brinjal, cucumber, tomato, carrot | tomato, cucumber, onion | 67% | 50% | 1.6 s |
| **Mean** | | | **50%** | **28%** | ≈ 2 s |

In plain words: Mirage gets about half of what it names right and finds about a quarter of what is there. It does well with tomatoes, cucumbers and capsicum. It misses okra, onions, potatoes, green chillies and lemons, and it confuses gourds and greens with other vegetables. **This is why confirmation is mandatory and the picker is one tap away.** The numbers are for these five market photos. A fridge shelf with packets may score differently, and a phone CPU is slower than the desktop used here (the 45 s timeout covers it).

The photos are from Wikimedia Commons under CC BY 2.0 and CC BY-SA 4.0. Authors, licences and source pages are in `tests/fixtures/scan/credits.json`. `veg-bin.jpg` is CC0. They are test fixtures and are not shipped in the site.

To re-measure after a model or mapping change:

```bash
node tests/ai.browser.test.js static /rasoi-   # fetches the pinned weights into tests/.models/ once
php tools/build_static.php && node tools/scan_quality.js static   # rewrites tests/fixtures/scan/quality.json
```

## Limits

- Mirage is a small general model, not a produce classifier. Indian vegetables it was not trained on (tinda, parwal, kundru, arbi) are rarely named correctly; pick them by hand.
- Amounts are not seen. Every detected item starts at the usual purchase amount (4 tomatoes, 1 kg onions) and you adjust it.
- Detection needs a one-time ~23 MB download from Hugging Face (`Cactus-Compute/mirage@3d03cee`, SHA-256 checked) and is English-only in its labels; the review grid shows Hindi names from the catalogue.
- Use-by dates are cautious home estimates from `produce.json` (USDA FoodKeeper ranges and FSSAI home-storage advice), counted from the day you add the item. They are reminders, not safety rules.
- The page needs JavaScript.
