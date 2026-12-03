#!/usr/bin/env python3
"""Generate tools/nutrients.json, the ingredient nutrient table behind Rasoi's per-serving nutrition and health goals.

    npm pack ifct2017 && tar xzf ifct2017-*.tgz            # IFCT 2017 transcribed as CSV (compositions/index.csv)
    python3 tools/make_nutrients.py package/compositions/index.csv

Values are per 100 g of the ingredient as bought (raw dal, raw rice, raw meat), rounded:
  * "IFCT <code>"  - Indian Food Composition Tables 2017 (Longvah et al., NIN-ICMR), read from the CSV above.
                     Energy is IFCT's own (kJ / 4.184); carbs are IFCT available carbohydrate.
  * "IFCT <code> x f" - an IFCT food scaled for water taken up (sprouts, soaked or cooked forms).
  * "USDA"         - foods IFCT 2017 does not list (dairy products, sugar, salt, soy foods, packaged foods...),
                     rounded from USDA FoodData Central or typical Indian pack labels. Approximate.
  * "generic"      - small-quantity flavourings (spice blends, essences) given one generic profile.
Rows are matched in order: the first regex that matches the lower-cased "name search-term" wins, so specific
rows come before general ones. Fields per 100 g: kcal, protein, carbs (available), fat, fibre, satfat (g),
iron, calcium, sodium (mg), sugar (g of ADDED sugar: table sugar, jaggery, honey, syrups; 0 for whole foods).
Flags: legume, whole (whole grain or millet), refined (refined grain or starch), fried (already deep-fried).
Units: grams per unit for this food ('' = one piece); anything else falls back to the generic table.
The output is the source of truth that the PHP build reads; this script only exists to make it reproducible.
"""
import csv, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "tools", "nutrients.json")

GENERIC_UNITS = {"g": 1, "kg": 1000, "ml": 1, "l": 1000, "cup": 240, "tbsp": 15, "tsp": 5, "pinch": 0.3,
                 "sprig": 1, "inch": 5, "cloves": 4, "clove": 4, "bunch": 200, "pcs": 5, "small ball": 15, "lemon-size": 15,
                 "handful": 30, "katori": 150, "glass": 250, "slice": 30}

# unit sets reused below
U_FLOUR = {"cup": 120, "tbsp": 8, "tsp": 2.7}
U_GRAIN = {"cup": 185, "tbsp": 12}
U_DAL = {"cup": 200, "tbsp": 12, "tsp": 4}
U_OIL = {"tbsp": 13.5, "tsp": 4.5, "cup": 218, "ml": 0.92}
U_LIQ = {"cup": 240, "tbsp": 15, "tsp": 5}
U_MILK = {"cup": 245, "l": 1030, "tbsp": 15, "ml": 1.03}
U_NUT = {"tbsp": 9, "cup": 140, "": 1.2}
U_SEED = {"tbsp": 9, "tsp": 3}
U_SPICE = {"tsp": 2.5, "tbsp": 7, "": 0.5, "pinch": 0.3}
U_LEAFY = {"cup": 30, "bunch": 250, "tbsp": 2, "": 0.3}
U_VEG = {"cup": 130}

SPICE = (300, 12, 50, 9, 20, 1.5, 15, 400, 80, 0)   # generic dry spice / masala blend
F = []


def f(key, rx, src, units=None, **flags):
    F.append((key, rx, src, units or {}, flags))


# ---------------------------------------------------------------- chutneys, blends, flavourings (before their ingredients)
f("sweet chutney", r"tamarind chutney|imli chutney|saunth chutney|sonth chutney|meethi chutney|date chutney|khajur chutney", (180, 1, 44, 0.3, 2, 0.1, 1.5, 40, 300, 30), {"tbsp": 18})
f("chutney", r"chutney", (120, 2, 16, 5, 3, 1, 2, 60, 450, 0), {"tbsp": 15, "cup": 240})
f("pickle", r"\bpickle\b(?! masala)|achaar|achar\b", (190, 1.5, 8, 16, 3, 2, 2, 60, 2200, 0), {"tbsp": 15, "tsp": 5})
f("blend", r"\b(chole|pav bhaji|sambar|rasam|biryani|misal|chaat|pickle|goda|kolhapuri|kitchen king|chana|tandoori|meat|fish|chicken|sabzi|garam) masala|\b(sambar|rasam|bisi bele bath|idli podi|gunpowder|curry) powder|\bpodi\b", SPICE, U_SPICE)
f("citric acid", r"citric acid|nimbu ke phool", (0, 0, 0, 0, 0, 0, 0, 0, 0, 0), {"tsp": 4})
f("eno", r"\beno\b|fruit salt", (0, 0, 0, 0, 0, 0, 0, 0, 15000, 0), {"tsp": 5})
f("baking soda", r"baking soda|soda bicarb|meetha soda|cooking soda", (0, 0, 0, 0, 0, 0, 0, 0, 27360, 0), {"tsp": 4.6, "pinch": 0.4})
f("baking powder", r"baking powder", (53, 0, 28, 0, 0.2, 0, 11, 5876, 10600, 0), {"tsp": 4.6})
f("yeast", r"yeast", (325, 40, 14, 7.6, 27, 1, 2.2, 30, 51, 0), {"tsp": 3})
f("soy sauce", r"soy sauce", (53, 8, 5, 0.6, 0.8, 0.1, 1.5, 33, 5500, 0), {"tbsp": 16, "tsp": 5})
f("vinegar", r"vinegar", (20, 0, 1, 0, 0, 0, 0.2, 6, 2, 0), {"cup": 240, "tbsp": 15, "tsp": 5})
f("ketchup", r"ketchup|tomato sauce", (112, 1.2, 26, 0.1, 0.3, 0, 0.4, 15, 900, 22), {"tbsp": 17, "tsp": 6})
f("chilli sauce", r"chilli sauce|chili sauce|schezwan|sriracha", (100, 1.5, 20, 1, 1.5, 0.1, 1, 15, 2100, 15), {"tbsp": 17, "tsp": 6})
f("rose water", r"rose water|gulab jal", (0, 0, 0, 0, 0, 0, 0, 0, 0, 0), {"tsp": 5, "tbsp": 15})
f("kewra water", r"kewra|kewda", (0, 0, 0, 0, 0, 0, 0, 0, 0, 0), {"tsp": 5})
f("ice cream", r"ice ?cream|kulfi", (207, 3.5, 23.6, 11, 0.7, 6.8, 0.1, 128, 80, 21), {"cup": 130, "": 65, "tbsp": 15})
f("rose syrup", r"rose syrup|rooh afza|sharbat|sherbet|kokum syrup", (250, 0, 64, 0, 0, 0, 0.1, 2, 15, 62), {"tbsp": 20, "tsp": 7, "cup": 300})
f("edible camphor", r"camphor|karpooram|bhimseni", (0, 0, 0, 0, 0, 0, 0, 0, 0, 0), {"pinch": 0.05})
f("edible gum", r"edible gum|\bgond\b|\bdink\b|gum arabic|tragacanth", (330, 1, 10, 0.1, 80, 0, 2, 100, 30, 0), {"tbsp": 10, "tsp": 3.5})
f("vanilla", r"vanilla", (288, 0, 13, 0, 0, 0, 0.1, 11, 9, 0), {"tsp": 4})
f("essence", r"essence", (0, 0, 0, 0, 0, 0, 0, 0, 0, 0), {"tsp": 4})
f("food colour", r"food colou?r", (0, 0, 0, 0, 0, 0, 0, 0, 0, 0), {"pinch": 0.1})
f("tea", r"\btea\b|tea leaves|tea bag|chai patti", (0, 0, 0, 0, 0, 0, 0, 0, 0, 0), {"": 2, "tsp": 2.5})
f("coffee", r"coffee", (0, 0, 0, 0, 0, 0, 0, 0, 0, 0), {"tbsp": 5, "tsp": 2})
f("cocoa", r"cocoa", (228, 20, 21, 14, 37, 8, 13.9, 128, 21, 0), {"tbsp": 5.4, "tsp": 2})
f("chocolate", r"chocolate", (546, 4.9, 54, 31, 7, 19, 8, 56, 24, 48), {"tbsp": 10, "cup": 170})
# ---------------------------------------------------------------- water, salt, sweeteners
f("coconut water", r"coconut water|nariyal pani", (19, 0.7, 3.7, 0.2, 1.1, 0.2, 0.3, 24, 105, 0), U_LIQ)
f("water", r"(?<!rose )(?<!kewra )(?<!coconut )\b(water|ice cubes?|ice)\b", (0, 0, 0, 0, 0, 0, 0, 0, 0, 0), {"cup": 240, "": 10})
f("black salt", r"black salt|kala namak", (0, 0, 0, 0, 0, 0, 0.5, 0, 37000, 0), {"tsp": 6, "pinch": 0.4})
f("rock salt", r"sendha|rock salt|pink salt", (0, 0, 0, 0, 0, 0, 0, 0, 37500, 0), {"tsp": 6, "pinch": 0.4})
f("salt", r"\b(salt|namak)\b", (0, 0, 0, 0, 0, 0, 0.3, 24, 38758, 0), {"tsp": 6, "tbsp": 18, "pinch": 0.4})
f("jaggery", r"jaggery|\bgur\b|\bgud\b|vellam|panela", "I001", {"cup": 200, "tbsp": 15, "tsp": 5}, sugar_from="fsugar")
f("palm jaggery", r"palm jaggery|karupatti|nolen gur|date palm", (360, 1.2, 88, 0.1, 0, 0, 5, 100, 30, 85), {"cup": 200, "tbsp": 15, "tsp": 5})
f("honey", r"\bhoney\b|shahad", (304, 0.3, 82, 0, 0.2, 0, 0.4, 6, 4, 82), {"tbsp": 21, "tsp": 7})
f("condensed milk", r"condensed milk|milkmaid", (321, 7.9, 54, 8.7, 0, 5.5, 0.2, 284, 127, 45), {"cup": 300, "tbsp": 20, "tsp": 7})
f("maple syrup", r"maple syrup|date syrup|jaggery syrup|golden syrup", (260, 0, 67, 0.1, 0, 0, 0.1, 102, 12, 60), {"tbsp": 20, "tsp": 7})
f("sugar syrup", r"sugar syrup|chashni", (260, 0, 65, 0, 0, 0, 0, 1, 1, 65), {"cup": 300, "tbsp": 20})
f("sugar", r"sugar|\bbura\b|mishri|khand|caster", (387, 0, 100, 0, 0, 0, 0.1, 1, 1, 100), {"cup": 200, "tbsp": 12.5, "tsp": 4})
f("stevia", r"stevia|sweetener|sugar substitute", (0, 0, 0, 0, 0, 0, 0, 0, 0, 0), {"tsp": 1})
# ---------------------------------------------------------------- fats and oils (cooking oil before peanuts: "Oil (groundnut)" is oil)
f("thin coconut milk", r"thin coconut milk", (70, 0.7, 1.6, 7, 0.5, 6, 0.6, 6, 5, 0), {"cup": 240})
f("coconut milk", r"coconut milk|coconut cream", (197, 2, 2.8, 21, 0.2, 18, 1.6, 16, 13, 0), {"cup": 240, "tbsp": 15})
f("coconut oil", r"coconut oil", "T001", U_OIL)
f("mustard oil", r"mustard oil|sarson (ka )?tel", "T006", U_OIL)
f("sesame oil", r"gingelly|sesame oil|til (ka )?tel|nallennai", "T004", U_OIL)
f("ghee", r"\bghee\b|clarified butter", "T013", {"tbsp": 13, "tsp": 4.3, "cup": 205})
f("vanaspati", r"vanaspati|dalda", "T014", U_OIL)
f("rice bran oil", r"rice bran oil", "T008", U_OIL)
f("olive oil", r"olive oil", (884, 0, 0, 100, 0, 14, 0.6, 1, 2, 0), U_OIL)
f("sunflower oil", r"sunflower oil|refined oil|vegetable oil", "T012", U_OIL)
f("groundnut oil", r"groundnut oil|peanut oil|\boil\b", "T005", U_OIL)
f("white butter", r"white butter|\bmakk?han\b|unsalted butter|\bloni\b", (717, 0.9, 0.1, 81, 0, 51, 0, 24, 11, 0), {"tbsp": 14, "tsp": 4.7})
f("peanut butter", r"peanut butter", (588, 25, 13, 50, 6, 10, 1.9, 43, 430, 6), {"tbsp": 16, "tsp": 5})
f("butter", r"butter(?!milk)", (717, 0.9, 0.1, 81, 0, 51, 0, 24, 643, 0), {"tbsp": 14, "tsp": 4.7})
# ---------------------------------------------------------------- dairy
f("buttermilk", r"buttermilk|chaas|chhaas|majjige|\bmor\b", (40, 3.3, 4.8, 0.9, 0, 0.5, 0.1, 116, 105, 0), {"cup": 245, "glass": 250})
f("low-fat paneer", r"low[- ]fat paneer|skimmed paneer|toned milk paneer", (180, 22, 6, 8, 0, 5, 0.3, 300, 30, 0), {"cup": 150})
f("paneer", r"paneer|\bchh?ena\b(?! millet)|cottage cheese", "L003", {"cup": 150})
f("tofu", r"\btofu\b|soy paneer|soya paneer", (120, 13, 2, 7, 1, 1, 2.5, 350, 10, 0), {"cup": 150})
f("khoya", r"khoya|khoa|mawa", "L004", {"cup": 150})
f("hung curd", r"hung curd|greek yog|chakka|strained curd", (97, 9, 4, 5, 0, 3.2, 0.1, 110, 35, 0), {"cup": 230, "tbsp": 17})
f("low-fat curd", r"low[- ]fat (curd|yog)|skimmed (curd|yog)|toned (milk )?curd", (56, 5.7, 7.7, 0.2, 0, 0.1, 0.1, 199, 77, 0), {"cup": 245, "tbsp": 15})
f("curd", r"curd|dahi|yogh?urt|raita|thayir", (61, 3.5, 4.7, 3.3, 0, 2.1, 0.1, 121, 46, 0), {"cup": 245, "tbsp": 15})
f("cheese", r"processed cheese|cheese slice|cheddar|\bcheese\b", (311, 20, 4, 25, 0, 16, 0.5, 600, 1200, 0), {"cup": 110, "tbsp": 7, "": 20, "slice": 20})
f("mozzarella", r"mozzarella", (280, 22, 3, 17, 0, 11, 0.4, 505, 630, 0), {"cup": 110})
f("cream", r"\bcream\b(?! milk)|malai", (250, 2.5, 3.5, 25, 0, 15.6, 0.1, 80, 35, 0), {"cup": 240, "tbsp": 15})
f("skimmed milk", r"skimmed milk|skim milk|double toned|fat[- ]free milk", (35, 3.4, 5, 0.1, 0, 0.1, 0.1, 122, 42, 0), U_MILK)
f("toned milk", r"toned milk|low[- ]fat milk|slim milk", (58, 3.1, 4.7, 3, 0, 1.9, 0.1, 120, 44, 0), U_MILK)
f("milk powder", r"milk powder|dairy whitener", (496, 26, 38, 27, 0, 17, 0.5, 912, 371, 0), {"cup": 128, "tbsp": 7, "tsp": 2.5})
f("full-fat milk", r"full[- ]fat|full[- ]cream|whole milk|buffalo milk", "L001", U_MILK)
f("soy milk", r"soy(a)? milk", (43, 3.3, 3, 1.8, 0.4, 0.2, 0.6, 120, 50, 2), U_MILK)
f("almond milk", r"almond milk|oat milk", (17, 0.6, 0.6, 1.4, 0.3, 0.1, 0.3, 180, 70, 0), U_MILK)
f("milk", r"milk", "L002", U_MILK)
# ---------------------------------------------------------------- grains, flours, cereal products
f("cooked rice", r"cooked rice|steamed rice|leftover rice|boiled rice", (130, 2.7, 28, 0.3, 0.4, 0.1, 0.2, 10, 1, 0), {"cup": 160}, refined=True)
f("cooked brown rice", r"cooked brown rice", (112, 2.3, 22, 0.8, 1.8, 0.2, 0.4, 10, 5, 0), {"cup": 195}, whole=True)
f("rice flour", r"rice flour|chawal (ka )?atta|akki hittu|idiyappam flour", (366, 6, 80, 1.4, 2.4, 0.4, 0.4, 10, 0, 0), {"cup": 160, "tbsp": 10}, refined=True)
f("ragi flour", r"ragi|nachni|finger millet|mandua", "A010", {"cup": 120, "tbsp": 8}, whole=True)
f("jowar", r"jowar|sorghum|jonna|cholam", "A005", {"cup": 120, "tbsp": 8}, whole=True)
f("bajra", r"bajra|bajri|pearl millet|kambu|sajje", "A003", {"cup": 120, "tbsp": 8}, whole=True)
f("foxtail millet", r"foxtail|kangni|kakum|thinai|navane|korralu", (351, 12.3, 60, 4.3, 8, 0.6, 2.8, 31, 5, 0), {"cup": 180}, whole=True)
f("little millet", r"little millet|\bsamai\b|\bkutki\b|\bsama\b|\bsaame\b", "A016", {"cup": 180}, whole=True)
f("kodo millet", r"kodo|varagu|kodra|arikelu", "A017", {"cup": 180}, whole=True)
f("barnyard millet", r"barnyard|sanwa|samak|jhangora|kuthiraivali|udalu|vrat ke chawal", (307, 6.2, 59, 2.2, 10, 0.4, 5, 20, 5, 0), {"cup": 180}, whole=True)
f("proso millet", r"proso|chena millet|panivaragu|baragu", (341, 11, 64, 3.5, 7, 0.6, 2.9, 14, 5, 0), {"cup": 180}, whole=True)
f("quinoa", r"quinoa", "A009", {"cup": 170, "tbsp": 11}, whole=True)
f("amaranth seed", r"rajgira|amaranth (seed|flour)|ramdana|chaulai (seed|ke laddu)", "A002", {"cup": 120, "tbsp": 8}, whole=True)
f("buckwheat flour", r"kuttu|buckwheat", (343, 13, 62, 3.4, 10, 0.7, 2.2, 18, 1, 0), {"cup": 120, "tbsp": 8}, whole=True)
f("water chestnut flour", r"singhara|singhada|water chestnut", (330, 4.7, 71, 0.8, 5, 0.1, 2, 20, 10, 0), {"cup": 120, "tbsp": 8})
f("brown rice", r"brown rice", "A013", U_GRAIN, whole=True)
f("red rice", r"red rice|matta|rakthashali|kerala rice|parboiled", "A014", U_GRAIN)
f("puffed rice", r"puffed rice|murmura|kurmura|\bmamra\b|\bmuri\b|\bpori\b|mandakki", "A012", {"cup": 15, "tbsp": 1}, refined=True)
f("poha", r"poha|rice flakes|beaten rice|flattened rice|\baval\b|avalakki|\bchira\b|\bchuda\b", "A011", {"cup": 100, "tbsp": 6}, refined=True)
f("sabudana", r"sabudana|tapioca pearl|\bsago\b|javvarisi", (358, 0.2, 87, 0, 0.9, 0, 1.6, 20, 1, 0), {"cup": 150, "tbsp": 10}, refined=True)
f("rice", r"\brice\b|basmati|sona masoori|ponni|kolam|jeera samba|gobindobhog|kalanamak", "A015", U_GRAIN, refined=True)
f("oats", r"\boats\b|oatmeal|rolled oats|oat bran", (379, 13, 60, 6.5, 10, 1.1, 4.3, 52, 6, 0), {"cup": 80, "tbsp": 5}, whole=True)
f("barley", r"barley|\bjau\b", "A004", {"cup": 200, "tbsp": 12}, whole=True)
f("broken wheat", r"broken wheat|wheat dalia|daliya|^(?!.*(chana|gram)).*\bdalia\b|wheat rava|lapsi|godhuma rava|bulgur|cracked wheat", "A021", {"cup": 160, "tbsp": 10}, whole=True)
f("maize flour", r"makki|maize|cornmeal|corn flour \(makki|polenta", "A006", {"cup": 115, "tbsp": 8}, whole=True)
f("sweet corn", r"sweet corn|corn kernels|bhutta|corn on the cob|\bcorn\b(?!flour|starch| starch)", "A008", {"cup": 145, "": 150}, whole=True)
f("cornflour", r"cornflour|corn starch|cornstarch|arrowroot", (381, 0.3, 90, 0.1, 0.9, 0, 0.5, 2, 9, 0), {"tbsp": 8, "cup": 128, "tsp": 2.7}, refined=True)
f("multigrain atta", r"multigrain atta|multi-grain atta|multigrain flour", (335, 12, 63, 2.5, 11, 0.4, 4, 50, 5, 0), U_FLOUR, whole=True)
f("sattu", r"sattu", (406, 22, 58, 5.3, 13, 0.6, 5, 60, 30, 0), {"cup": 100, "tbsp": 8}, legume=True)
f("besan", r"besan|gram flour|chickpea flour|kadalai maavu", "B001", {"cup": 92, "tbsp": 7, "tsp": 2.3}, legume=True)
f("maida", r"maida|all-purpose|all purpose|refined flour|plain flour", "A018", {"cup": 125, "tbsp": 8}, refined=True)
f("vermicelli", r"vermicelli|seviyan|semiya|sevai", "A023", {"cup": 80, "tbsp": 6}, refined=True)
f("sooji", r"sooji|suji|semolina|\brava\b|bombay rava|upma rava", "A022", {"cup": 170, "tbsp": 11}, refined=True)
f("whole wheat", r"whole wheat grain|wheat berries|gehun\b|whole wheat\b(?! flour)", "A020", {"cup": 190}, whole=True)
f("atta", r"\batta\b|wheat flour|chakki|chapati flour|godhuma pindi", "A019", U_FLOUR, whole=True)
f("brown bread", r"brown bread|whole ?wheat bread|multigrain bread|atta bread", (247, 13, 36, 3.4, 7, 0.7, 2.5, 160, 450, 4), {"": 30, "slice": 30})
f("bread", r"\bbread\b|\bpav\b|\bbun\b|toast", (265, 9, 47, 3.2, 2.7, 0.7, 3.6, 260, 490, 5), {"": 35, "slice": 30}, refined=True)
f("pasta", r"pasta|macaroni|spaghetti|penne", (371, 13, 72, 1.5, 3.2, 0.3, 3.3, 21, 6, 0), {"cup": 100}, refined=True)
f("noodles", r"noodle", (384, 14, 68, 4.4, 3.3, 1.1, 4.5, 30, 20, 0), {"cup": 100}, refined=True)
f("cornflakes", r"cornflakes|corn flakes|muesli|breakfast cereal", (370, 7, 82, 1, 3.3, 0.2, 8, 5, 700, 8), {"cup": 30}, refined=True)
f("makhana", r"makhana|fox ?nut|lotus seed", (347, 9.7, 76, 0.1, 14.5, 0, 1.4, 60, 1, 0), {"cup": 15, "tbsp": 1})
f("papad", r"papad|papadum|appalam", (371, 26, 50, 3.3, 10, 0.5, 6, 104, 1750, 0), {"": 12})
f("farsan", r"farsan|\bsev\b|namkeen|bhujia|mixture|chivda", (530, 15, 45, 33, 8, 8, 4, 50, 700, 0), {"cup": 60, "tbsp": 6}, fried=True)
f("fried onion", r"fried onion|birista|barista", (590, 6, 37, 45, 6, 6, 1.5, 50, 40, 0), {"cup": 60, "tbsp": 5}, fried=True)
# ---------------------------------------------------------------- pulses and soy
f("soya chunks", r"soya chunk|soy chunk|soya bad|nutrela|meal maker|textured soy|soya granule|soya keema", (345, 52, 20, 0.5, 13, 0.1, 10, 350, 20, 0), {"cup": 50, "tbsp": 6}, legume=True)
f("edamame", r"edamame|green soy", (121, 12, 6, 5, 5, 0.6, 2.3, 63, 6, 0), {"cup": 155}, legume=True)
f("soya bean", r"soya ?bean|soybean|bhatmas", "B024", {"cup": 186}, legume=True)
f("sprouted moong", r"(sprouted|sprouts?).{0,20}(moong|mung|green gram)|(moong|mung|green gram).{0,12}sprout|mixed sprouts|\bsprouts\b", ("B011", 0.45), {"cup": 100}, legume=True)
f("sprouted moth", r"(sprouted|sprouts?).{0,20}(matki|moth)|(matki|moth).{0,12}sprout", ("B016", 0.4), {"cup": 100}, legume=True)
f("sprouted chana", r"(sprouted|sprouts?).{0,20}(chana|chickpea|kala chana)|(chana).{0,12}sprout", ("B002", 0.5), {"cup": 160}, legume=True)
f("boiled chickpeas", r"(boiled|cooked|canned|tinned) (kabuli |kala )?(chana|chickpeas?)", ("B002", 0.4), {"cup": 165}, legume=True)
f("boiled rajma", r"(boiled|cooked|canned|tinned) (rajma|kidney beans?)", ("B020", 0.4), {"cup": 175}, legume=True)
f("green chickpeas", r"hara chana|green chana|cholia|choliya|fresh chickpeas|green chickpeas", (180, 10, 28, 2, 7, 0.2, 2.5, 50, 25, 0), {"cup": 160}, legume=True)
f("kala chana", r"kala chana|black chana|brown chickpea|bengal gram, whole|desi chana|whole bengal gram", "B002", {"cup": 200}, legume=True)
f("chickpeas", r"kabuli|chickpea|chole|garbanzo", (364, 19, 51, 6, 12, 0.6, 4.3, 105, 24, 0), {"cup": 200}, legume=True)
f("rajma", r"rajma|kidney bean", "B020", {"cup": 185}, legume=True)
f("roasted chana", r"roasted chana|bhuna chana|roasted gram|futana|pottukadalai|hurigadale|chutney dalia|putani", (369, 22, 52, 5.2, 16, 0.6, 5, 58, 25, 0), {"tbsp": 9, "cup": 140}, legume=True)
f("chana dal", r"chana dal|bengal gram dal|kadalai paruppu|split chickpea", "B001", U_DAL, legume=True)
f("whole urad", r"whole (black )?urad|sabut urad|kali dal|black gram, whole|whole black gram", "B004", U_DAL, legume=True)
f("urad dal", r"urad|black gram|ulundu|uddina", "B003", U_DAL, legume=True)
f("whole moong", r"whole (green )?moong|green moong|sabut moong|whole mung|green gram, whole|whole green gram|cherupayar|pachai payaru", "B011", U_DAL, legume=True)
f("moong dal", r"moong|mung|green gram|pesara|payatham", "B010", U_DAL, legume=True)
f("whole masoor", r"whole masoor|sabut masoor|brown lentil|black lentil|whole lentil", "B014", U_DAL, legume=True)
f("masoor dal", r"masoor|red lentil|lentil", "B013", U_DAL, legume=True)
f("toor dal", r"toor|arhar|tuvar|tur dal|red gram|thuvaram|togari|kandi", "B021", U_DAL, legume=True)
f("mixed dal", r"mixed dals?|panchmel|panchratna", (345, 23, 54, 2, 11, 0.3, 5, 70, 15, 0), U_DAL, legume=True)
f("horse gram", r"horse gram|kulthi|kollu|hurali|ulavalu", "B012", U_DAL, legume=True)
f("moth beans", r"matki|moth bean|\bmoth\b", "B016", U_DAL, legume=True)
f("lobia", r"lobia|cowpea|black[- ]eyed|chawli|karamani|alasande", "B005", U_DAL, legume=True)
f("dry peas", r"dried (green |white )?peas|dry peas|white peas|safed matar|vatana|ragda|yellow peas", "B017", U_DAL, legume=True)
f("field beans", r"val dal|field bean|avarekalu|vaal|sem ki phali beej|lima", "B008", U_DAL, legume=True)
# ---------------------------------------------------------------- meat, fish, eggs
f("chicken stock", r"(chicken|mutton|meat|bone) (stock|broth)|\bstock\b|\bbroth\b", (15, 1.5, 1, 0.5, 0, 0.2, 0.2, 5, 300, 0), {"cup": 240})
f("vegetable stock", r"vegetable stock|veg stock", (6, 0.2, 1, 0.1, 0.2, 0, 0.1, 5, 250, 0), {"cup": 240})
f("chicken liver", r"chicken liver", "N005", {})
f("chicken breast", r"chicken breast|breast fillet", "N003", {"": 200})
f("chicken", r"chicken(?! (stock|broth|masala))|murg|kozhi|\bkeema\b(?=.*chicken)", "N002", {"": 120})
f("egg white", r"egg whites?", "M002", {"": 33})
f("egg", r"\beggs?\b|anda", "M001", {"": 50})
f("mutton liver", r"(mutton|goat|lamb) liver|kaleji", "O008", {})
f("mutton keema", r"(mutton|lamb|goat) (keema|mince)|keema|kheema|minced meat", (230, 18, 0, 17, 0, 7.5, 2.2, 15, 70, 0), {})
f("mutton", r"mutton|goat|lamb|gosht|\bmeat\b", "O001", {})
f("pork", r"\bpork\b|bacon|\bham\b", "O048", {})
f("beef", r"\bbeef\b|buff", "O025", {})
f("prawns", r"prawn|shrimp|jhinga|chingri|kolambi|eral", "S008", {"": 15})
f("crab", r"\bcrab\b|nandu|kekda", "Q001", {"": 150})
f("squid", r"squid|calamari|octopus", "R004", {})
f("mackerel", r"mackerel|bangda|ayala|bangude", "P034", {"": 150})
f("sardine", r"sardine|mathi|chaala|pedvey|tarli", "P071", {"": 40})
f("hilsa", r"hilsa|ilish", "P017", {})
f("pomfret", r"pomfret|paplet|vavval", "P057", {"": 300})
f("salmon", r"salmon|rawas|indian salmon", "P068", {})
f("tuna", r"tuna|choora", "P084", {})
f("seer fish", r"seer|surmai|vanjaram|neymeen|king ?fish", "P087", {})
f("rohu", r"rohu|katla|catla|rui\b|carp|tilapia|basa|pangas|freshwater fish", "S006", {})
f("dried fish", r"dried fish|dry fish|sukat|karuvadu|bombil|bombay duck", (300, 60, 0, 5, 0, 1.5, 5, 1500, 3000, 0), {})
f("fish", r"fish|meen|machli|machhli|maach|fillet", "S006", {})
# ---------------------------------------------------------------- nuts, seeds, dry fruit, coconut
f("chironji", r"chironji|charoli|charoli|cuddapah almond", (656, 19, 12, 59, 4, 9, 8.5, 280, 30, 0), {"tbsp": 9, "tsp": 3})
f("perilla seeds", r"perilla|thoiding|bhanjira|silam", (534, 18, 8, 43, 23, 4, 9, 300, 10, 0), U_SEED)
f("almonds", r"almond|badam", "H001", {"": 1.2, "tbsp": 9, "cup": 140})
f("cashews", r"cashew|kaju", "H005", {"": 1.5, "tbsp": 9, "cup": 130})
f("pistachios", r"pistachio|pista", "H018", {"tbsp": 8, "": 0.7, "cup": 125})
f("walnuts", r"walnut|akhrot", "H021", {"": 4, "tbsp": 7, "cup": 100})
f("peanuts", r"peanut|groundnut|moongphali|shengdana|verkadalai|kadalekai", "H012", {"tbsp": 9, "cup": 146})
f("raisins", r"raisin|kishmish|munakka|sultana", "E057", {"tbsp": 9, "cup": 145})
f("dates", r"\bdates?\b|khajur|khajoor|pind khajur", "E018", {"": 8, "cup": 150})
f("dried figs", r"dried figs?|anjeer|anjir", (249, 3.3, 54, 0.9, 9.8, 0.1, 2, 162, 10, 0), {"": 10})
f("dried apricot", r"dried apricot|khubani|jardalu", "E005", {"": 8})
f("flax seeds", r"flax|linseed|alsi|agasi", "H014", U_SEED)
f("chia seeds", r"chia", (486, 17, 8, 31, 34, 3.3, 7.7, 631, 16, 0), U_SEED)
f("sabja", r"sabja|basil seed|tukmaria|falooda seed", (442, 14, 22, 25, 22, 1.8, 10, 1676, 15, 0), U_SEED)
f("pumpkin seeds", r"pumpkin seed|magaz.*pumpkin|pepitas", (559, 30, 5, 49, 6, 8.7, 8.8, 46, 7, 0), U_SEED)
f("sunflower seeds", r"sunflower seed", "H020", U_SEED)
f("garden cress seeds", r"garden cress|halim|haleem seed|aliv|asaliya", "H008", U_SEED)
f("poppy seeds", r"poppy|posto|khus", "G032", {"tbsp": 9, "tsp": 3})
f("sesame seeds", r"sesame seed|\btil\b|ellu|gingelly seed", "H011", {"tbsp": 9, "tsp": 3})
f("melon seeds", r"melon seed|magaz|char magaz", (557, 28, 15, 47, 4, 9.8, 7, 54, 25, 0), {"tbsp": 9})
f("dry coconut", r"desiccated|dry coconut|dried coconut|copra|khopra|kopra", "H006", {"cup": 80, "tbsp": 5})
f("coconut", r"coconut|nariyal|thengai|kobbari", "H007", {"cup": 80, "tbsp": 6})
# ---------------------------------------------------------------- aromatics
f("idli batter", r"idli[- ]dosa batter|idli batter|dosa batter|appam batter", (150, 4.5, 31, 0.5, 1.6, 0.1, 0.8, 15, 150, 0), {"cup": 250, "tbsp": 16})
f("ginger-garlic paste", r"ginger-garlic|ginger garlic", (100, 4, 15, 0.5, 5, 0.1, 1.5, 15, 10, 0), {"tbsp": 16, "tsp": 5})
f("ginger-chilli paste", r"ginger-green chilli|ginger chilli|ginger-chilli", (60, 2.3, 8, 0.6, 5, 0.1, 1.5, 20, 10, 0), {"tsp": 5, "tbsp": 15})
f("dry ginger", r"dry ginger|sonth|saunth|sukku", (335, 9, 58, 4.2, 14, 2.6, 19.8, 114, 27, 0), U_SPICE)
f("ginger", r"ginger|adrak|inji", "G014", {"inch": 6, "tsp": 3, "tbsp": 8})
f("garlic", r"garlic|lahsun|lehsun|lasun|poondu", "G011", {"cloves": 4, "tbsp": 9, "tsp": 3, "": 4})
f("spring onion", r"spring onion|scallion|green onion|hara pyaz|onion stalk|onion greens", "D058", {"tbsp": 6, "cup": 60, "": 15})
f("shallots", r"shallot|sambar onion|small onion|chinna vengayam|pearl onion", "G018", {"": 10, "cup": 150})
f("onion", r"onion|kanda|pyaz|pyaaz|vengayam", "G017", {"": 110, "cup": 160, "tbsp": 10})
f("tomato puree", r"tomato pur[eé]e|tomato paste", (38, 1.7, 7, 0.2, 1.9, 0, 1.8, 18, 30, 0), {"cup": 250, "tbsp": 16})
f("tomato", r"tomato|tamatar|thakkali", "D076", {"": 100, "cup": 180})
f("green chilli", r"green chill|bhavnagri|long green|hari mirch|jalapeno|green chili", "G008", {"": 6, "tsp": 3, "tbsp": 9})
f("dried red chilli", r"dried red chill|dry red chill|kashmiri dried|mathania|raja mircha|king chilli|kashmiri chilli whole|byadgi|guntur|red chillies whole|whole red chill", "G022", {"": 0.8, "tsp": 2})
f("lemon", r"lemon|lime|nimbu|limbu", "E033", {"": 30, "tbsp": 15, "tsp": 5})
f("coriander leaves", r"coriander leaves|dhaniya patta|dhania patta|cilantro|hara dhaniya|kothamalli|coriander sprigs|fresh coriander", "G009", {"tbsp": 2, "cup": 20, "": 0.3, "sprig": 2})
f("mint", r"mint|pudina|pudhina", "G016", {"tbsp": 2, "cup": 20, "": 0.1, "sprig": 2})
f("dill leaves", r"\bdill\b|\bsuva\b|\bshepu\b|sabbasige", (43, 3.5, 4, 1.1, 2.1, 0.1, 6.6, 208, 61, 0), U_LEAFY)
f("curry leaves", r"curry leaves|kadi patta|kadi patta|karivepaku|karuveppilai", "G010", {"sprig": 1, "": 0.1, "tbsp": 1, "cup": 15})
f("kokum", r"kokum|kudampuli|malabar tamarind|\bamsul\b|gamboge", (60, 1, 14, 0.5, 6, 0.1, 1, 30, 20, 0), {"": 2, "pcs": 5})
f("tamarind", r"tamarind|imli|\bpuli\b|\bchinch\b", "E064", {"tbsp": 15, "tsp": 5, "lemon-size": 15, "small ball": 15, "": 10})
f("amla", r"amla|gooseberry|nellikai|awla", "E021", {"": 25})
# ---------------------------------------------------------------- vegetables
f("mixed vegetables", r"mixed vegetables|mixed veg|vegetables", (45, 2, 7, 0.3, 3, 0.1, 0.8, 30, 30, 0), {"cup": 130})
f("baby potatoes", r"baby potato", "F007", {"": 30})
f("sweet potato", r"sweet potato|shakarkandi|shakarkand|ratalu|genasu", "F013", {"": 150, "cup": 135})
f("potato", r"potato|aloo|alu\b|batata|urulai", "F006", {"": 170, "cup": 150})
f("carrot", r"carrot|gajar", "F002", {"": 60, "cup": 120})
f("beetroot", r"beetroot|\bbeet\b|chukandar", "F001", {"": 150, "cup": 135})
f("radish", r"radish|mooli|mullangi", "F010", {"": 200, "cup": 115})
f("turnip", r"turnip|shalgam|shaljam", (28, 0.9, 4.6, 0.1, 1.8, 0, 0.3, 30, 67, 0), {"": 120, "cup": 130})
f("yam", r"elephant yam|\bsuran\b|jimikand|\bsenai\b|\byam\b|\boal\b", "F017", {"cup": 130})
f("colocasia", r"colocasia|arbi|arvi|taro|chembu|seppankizhangu", "F004", {"": 40, "cup": 130})
f("tapioca", r"tapioca(?! pearl)|cassava|kappa", "F015", {"cup": 130})
f("lotus stem", r"lotus stem|lotus root|nadru|kamal kakdi|bhein", "F005", {"cup": 120})
f("raw banana", r"raw banana|plantain|kacha kela|vazhakkai|green banana", "D063", {"": 150, "cup": 130})
f("banana flower", r"banana flower|plantain flower|vazhaipoo|\bmocha\b", "D062", {"cup": 100, "": 300})
f("banana stem", r"banana stem|plantain stem|vazhaithandu|\bthor\b", "D064", {"cup": 100})
f("cauliflower leaves", r"cauliflower leaves|gobhi ke patte", "C017", U_LEAFY)
f("cauliflower", r"cauliflower|gobi|gobhi(?! ke patte)", "D036", {"cup": 100, "": 600})
f("broccoli", r"broccoli", (34, 2.8, 4, 0.4, 2.6, 0, 0.7, 47, 33, 0), {"cup": 90, "": 300})
f("red cabbage", r"red cabbage|purple cabbage|violet cabbage", "C016", {"cup": 90})
f("chinese cabbage", r"chinese cabbage|napa|bok choy|pak choi", "C013", {"cup": 75})
f("cabbage", r"cabbage|patta gobi|band gobi|muttaikose", "C015", {"cup": 90, "": 900})
f("lettuce", r"lettuce|salad leaves|iceberg|romaine", "C025", {"cup": 50, "": 10})
f("green peas", r"\bpeas\b|matar|mattar|green peas|pattani", "D061", {"cup": 145})
f("cluster beans", r"cluster bean|gawar|guar|kothavarangai|gorikayi", "D039", {"cup": 100, "": 3})
f("broad beans", r"broad bean|\bsem\b|avarakkai|\bpapdi\b|flat bean|\bvalor\b", "D032", {"cup": 100})
f("french beans", r"french bean|green beans|string bean|\bbeans\b|farasbi", "D050", {"": 5, "cup": 110})
f("baby corn", r"baby corn", "D042", {"": 10, "cup": 100})
f("green capsicum", r"capsicum|bell pepper|shimla mirch", "D033", {"": 120, "cup": 100})
f("brinjal", r"brinjal|baingan|eggplant|begun|vangi|kathirikai|aubergine", "D031", {"": 300, "cup": 90})
f("okra", r"okra|bhindi|ladies? ?finger|vendakkai|bhendi", "D056", {"": 12, "cup": 100})
f("bottle gourd", r"bottle gourd|lauki|doodhi|dudhi|ghiya|sorakaya|suraikai", "D007", {"cup": 120, "": 700})
f("ridge gourd", r"ridge gourd|\bturai\b|\btori\b|turiya|peerkangai|heerekai", "D068", {"cup": 120, "": 250})
f("bitter gourd", r"bitter gourd|karela|pavakkai|hagalakai|kakarakaya", "D004", {"cup": 95, "": 100})
f("snake gourd", r"snake gourd|chichinda|padwal|pudalangai", "D070", {"cup": 120})
f("ash gourd", r"ash gourd|petha|white pumpkin|kumbalanga|neer poosanikai|winter melon", "D001", {"cup": 130})
f("pumpkin", r"pumpkin|kaddu|kaddoo|bhopla|parangikai|kumro|kashiphal", "D066", {"cup": 120})
f("tinda", r"tinda|round gourd|apple gourd", "D073", {"": 50, "cup": 120})
f("parwal", r"parwal|pointed gourd|potol|patol", "D060", {"": 25, "cup": 120})
f("ivy gourd", r"ivy gourd|tindora|tondli|kovakkai|kundru|dondakaya", "D055", {"": 10, "cup": 120})
f("chayote", r"chayote|chow chow|seemebadanekai|squash", "D038", {"cup": 130})
f("zucchini", r"zucchini|courgette", "D077", {"": 200, "cup": 125})
f("drumstick", r"drumstick(?! leaves)|moringa pod|murungakkai|shevga|sajna", "D046", {"": 50, "cup": 100})
f("raw mango", r"raw mango|green mango|\bkairi\b|\bkeri\b|\bmangai\b|kacc?ha aam", "D057", {"": 200, "cup": 165})
f("raw jackfruit", r"raw jack ?fruit|kathal|tender jackfruit|chakka|idichakka|echor", "D051", {"cup": 150})
f("raw papaya", r"raw papaya|green papaya", "D059", {"cup": 140})
f("cucumber", r"cucumber|kheera|kakdi|kakadi|vellarikai|southekai", "D043", {"": 200, "cup": 120})
f("celery", r"celery", "D037", {"": 40, "cup": 100})
f("mushroom", r"mushroom|khumb|dhingri", "J001", {"cup": 70, "": 15})
f("kohlrabi", r"kohlrabi|knol|ganth gobi|nool kol", "D053", {"": 150, "cup": 135})
f("sangri", r"sangri|khejri|ker sangri", (300, 15, 40, 2, 30, 0.3, 6, 400, 20, 0), {"cup": 60, "": 1})
f("bamboo shoot", r"bamboo", "D002", {"cup": 120})
f("water chestnut", r"water chestnut(?! flour)|singhara fresh", "F016", {"cup": 120})
# ---------------------------------------------------------------- greens (iron!)
f("spinach", r"spinach|palak|keerai(?!.*(moringa|murungai))|pasalai", "C033", {"bunch": 250, "cup": 30})
f("mustard greens", r"mustard green|sarson|sarsoon|rai saag|lai saag", "C026", {"bunch": 300, "cup": 55})
f("bathua", r"bathua|chakvat|chilli bhaji|lamb'?s quarters|goosefoot", "C008", U_LEAFY)
f("methi leaves", r"methi leaves|fresh methi|fenugreek leaves|methi bhaji|vendhaya keerai", "C020", {"cup": 40, "bunch": 150})
f("amaranth leaves", r"amaranth leaves|chaulai|cholai|thotakura|harive|lal saag|red saag|keerai thandu|cheera", "C004", U_LEAFY)
f("moringa leaves", r"moringa|drumstick leaves|murungai keerai|shevga pala", "C019", U_LEAFY)
f("colocasia leaves", r"colocasia leaves|arbi ke patte|patra|alu vadi leaves|taro leaves", "C018", {"": 15, "cup": 30})
f("radish leaves", r"radish leaves|mooli ke patte", "C031", U_LEAFY)
f("beetroot leaves", r"beet ?root leaves|beet greens", "C009", U_LEAFY)
f("gongura", r"gongura|sorrel|ambadi|pitwa", "C022", U_LEAFY)
f("agathi", r"agathi|agase", "C001", U_LEAFY)
f("pumpkin leaves", r"pumpkin leaves|kaddu ke patte", "C030", U_LEAFY)
f("curry greens", r"\bsaag\b|\bgreens\b|leafy", (30, 3, 3, 0.5, 4, 0.1, 3, 200, 20, 0), U_LEAFY)
f("parsley", r"parsley", "C028", U_LEAFY)
f("kasuri methi", r"kasuri methi|kasoori methi|dried fenugreek leaves", (320, 23, 40, 4.5, 30, 1, 30, 1100, 140, 0), {"tsp": 1, "tbsp": 3})
f("dried mint", r"dried mint|mint powder", (285, 20, 22, 6, 30, 1.5, 87, 1490, 344, 0), {"tsp": 1, "tbsp": 3})
# ---------------------------------------------------------------- fruit
f("mango pulp", r"mango pulp|aamras|mango puree", (75, 0.5, 18, 0.3, 1, 0.1, 0.2, 10, 3, 5), {"cup": 250})
f("mango", r"mango(?! pickle)|\baam\b", "E036", {"cup": 165, "": 200})
f("banana", r"banana|kela|kele|vazhai", "E012", {"": 120, "cup": 150})
f("apple", r"\bapples?\b|\bseb\b", "E001", {"": 180, "cup": 125})
f("papaya", r"papaya|papita", "E049", {"cup": 145, "": 500})
f("guava", r"guava|amrood|\bperu\b|koyya", "E028", {"": 100, "cup": 165})
f("orange", r"orange|santra|mosambi|sweet lime|kinnow|narangi", "E047", {"": 130, "cup": 180})
f("pomegranate", r"pomegranate|\banaa?r\b|dalimb", "E055", {"cup": 175, "": 250, "tbsp": 10})
f("pineapple", r"pineapple|ananas", "E053", {"cup": 165})
f("watermelon", r"watermelon|tarbooz|tarbuj", "E066", {"cup": 150})
f("musk melon", r"musk ?melon|kharbooja|cantaloupe", "E045", {"cup": 160})
f("grapes", r"grape|angoor|angur", "E026", {"cup": 150})
f("strawberry", r"strawberr", "E063", {"cup": 150, "": 12})
f("chikoo", r"chiku|chikoo|sapota|sapodilla", "E060", {"": 80})
f("custard apple", r"custard apple|sitaphal|sharifa", "E016", {"": 150})
f("jackfruit", r"jack ?fruit", "E030", {"cup": 165})
f("pear", r"\bpears?\b|nashpati", "E051", {"": 180})
f("litchi", r"litchi|lychee", "E035", {"": 10})
f("figs", r"\bfigs?\b", "E020", {"": 50})
f("avocado", r"avocado", "E007", {"": 150})
f("jamun", r"jamun|java plum|black plum|naval pazham", "E031", {"": 5})
f("tirphal", r"tirphal|teppal|triphal|sichuan pepper", SPICE, {"": 0.3, "tsp": 2})
f("berries", r"berr(y|ies)|blueberr|cranberr", "E013", {"cup": 145})
f("coconut flesh", r"tender coconut|malai coconut", ("H007", 0.4), {"cup": 80})
# ---------------------------------------------------------------- whole spices and powders (IFCT where listed; generic otherwise)
f("jakhiya", r"jakhiya|jakhia|dog mustard", SPICE, U_SPICE)
f("turmeric", r"turmeric|haldi|manjal", "G033", U_SPICE)
f("fresh turmeric", r"fresh turmeric|amba haldi|mango ginger", "G015", {"inch": 6})
f("chilli flakes", r"chilli flakes|chili flakes", "G022", U_SPICE)
f("red chilli powder", r"chilli powder|chili powder|red chilli|lal mirch|kashmiri mirch|paprika|mirchi powder|cayenne", "G022", U_SPICE)
f("shahi jeera", r"shahi jeera|caraway|black cumin", "G025", U_SPICE)
f("cumin", r"cumin|jeera|zeera|jeeragam", "G025", U_SPICE)
f("mustard seeds", r"mustard seed|\brai\b|kadugu|sasive|mustard\b", "H013", U_SPICE)
f("asafoetida", r"asafoetida|\bhing\b|heeng|perungayam", "G019", {"pinch": 0.2, "tsp": 2.8})
f("coriander seeds", r"coriander powder|coriander seed|dhania|dhaniya|kothamalli vidhai", "G024", U_SPICE)
f("fenugreek seeds", r"fenugreek|methi seed|methi dana|vendhayam", "G026", U_SPICE)
f("fennel", r"fennel|saunf|sombu|perum jeerakam", (345, 16, 12, 15, 40, 0.5, 18.5, 1196, 88, 0), U_SPICE)
f("ajwain", r"ajwain|carom|omam|omum", "G029", U_SPICE)
f("nigella", r"nigella|kalonji|kalo jeere|onion seeds", (375, 18, 44, 22, 10, 1.5, 11, 570, 30, 0), U_SPICE)
f("black cardamom", r"black cardamom|badi elaichi|bada elaichi", "G021", {"": 3, "tsp": 2})
f("cardamom", r"cardamom|elaichi|elakkai|yelakki", "G020", {"": 0.2, "tsp": 2, "pinch": 0.2})
f("cloves", r"\bcloves?\b|laung|lavang|grambu", "G023", {"": 0.1, "tsp": 2})
f("cinnamon", r"cinnamon|dalchini|pattai", (247, 4, 27, 1.2, 53, 0.3, 8.3, 1002, 10, 0), {"inch": 1, "tsp": 2.6, "": 2})
f("bay leaf", r"bay lea|tej patta|tejpatta", (313, 7.6, 49, 8.4, 26, 2.3, 43, 834, 23, 0), {"": 0.2})
f("black pepper", r"pepper(?!mint)|kali mirch|milagu|pepper ?corns?", "G031", {"tsp": 2.3, "": 0.05, "tbsp": 7})
f("long pepper", r"long pepper|pippali|pipli", "G030", U_SPICE)
f("saffron", r"saffron|kesar|zafran", (310, 11, 62, 6, 4, 1.6, 11, 111, 148, 0), {"pinch": 0.05, "tsp": 0.7})
f("nutmeg", r"nutmeg|jaiphal|jathikai", "G028", {"pinch": 0.2, "tsp": 2.2, "": 5})
f("mace", r"\bmace\b|javitri|jathipathri", "G027", {"pinch": 0.2, "tsp": 1.7, "": 0.5})
f("star anise", r"star anise|chakri phool|badiyan|chakra phool", (337, 18, 35, 16, 15, 0.6, 37, 646, 16, 0), {"": 0.5})
f("panch phoron", r"panch phoron|panch phoran|panchphoron", SPICE, U_SPICE)
f("kalpasi", r"kalpasi|stone flower|dagad phool", SPICE, U_SPICE)
f("amchur", r"amchur|amchoor|dry mango|dried mango", (319, 2.5, 72, 1.8, 6, 0.4, 2.3, 90, 20, 0), U_SPICE)
f("anardana", r"anardana|dried pomegranate", (300, 5, 60, 3, 15, 0.4, 8, 60, 20, 0), U_SPICE)
f("cumin powder", r"jeera powder", "G025", U_SPICE)
f("spice", r"masala|powder|spice|seasoning|herbs|oregano|thyme|rosemary|basil|lemongrass|galangal", SPICE, U_SPICE)


def ifct_rows(path):
    rows = {}
    with open(path, newline="", encoding="utf-8") as fh:
        for r in csv.DictReader(fh):
            rows[r["code"]] = r
    return rows


def num(r, k):
    try:
        return float(r.get(k) or 0)
    except ValueError:
        return 0.0


def from_ifct(r, scale=1.0, sugar_from=None):
    kj = num(r, "enerc")
    p, c, fat, fib = num(r, "protcnt"), num(r, "choavldf"), num(r, "fatce"), num(r, "fibtg")
    if c == 0 and num(r, "fsugar") > 0:
        c = num(r, "fsugar")          # e.g. lemon juice: no available carbohydrate listed, sugars are
    kcal = kj / 4.184 if kj else 4 * p + 4 * c + 9 * fat + 2 * fib   # IFCT lists no energy for fats and oils
    v = [kcal, p, c, fat, fib, num(r, "fasat"), num(r, "fe") * 1000, num(r, "ca") * 1000, num(r, "na") * 1000,
         num(r, "fsugar") if sugar_from else 0]
    return [x * scale for x in v[:9]] + [v[9] * scale]


def rnd(x):
    if x == 0:
        return 0
    if abs(x) >= 100:
        return round(x)
    if abs(x) >= 10:
        return round(x, 1)
    return round(x, 2)


def main():
    path = sys.argv[1] if len(sys.argv) > 1 else "/tmp/ifct2017/compositions.csv"
    ifct = ifct_rows(path)
    seen = set()
    foods = []
    for key, rx, src, units, flags in F:
        assert key not in seen, "duplicate key " + key
        seen.add(key)
        re.compile(rx)
        sugar_from = flags.pop("sugar_from", None)
        if isinstance(src, str):
            vals, label = from_ifct(ifct[src], 1.0, sugar_from), "IFCT 2017 " + src + " (" + ifct[src]["name"] + ")"
        elif isinstance(src, tuple) and len(src) == 2 and isinstance(src[0], str):
            vals, label = from_ifct(ifct[src[0]], src[1], sugar_from), "IFCT 2017 %s (%s) x %s" % (src[0], ifct[src[0]]["name"], src[1])
        else:
            assert len(src) == 10, key
            vals = list(src)
            label = "generic dry spice profile" if src == SPICE else "USDA FoodData Central / label average (approx.)"
        names = ["kcal", "protein", "carbs", "fat", "fibre", "satfat", "iron", "calcium", "sodium", "sugar"]
        row = {"key": key, "match": rx, "per100": {n: rnd(v) for n, v in zip(names, vals)}, "src": label}
        if units:
            row["units"] = units
        for flag in ("legume", "whole", "refined", "fried"):
            if flags.get(flag):
                row[flag] = True
        foods.append(row)
    doc = {
        "_doc": "Rasoi ingredient nutrient table, per 100 g as bought. Generated by tools/make_nutrients.py from IFCT 2017 "
                "(NIN-ICMR) with USDA FoodData Central for foods IFCT does not list; values are rounded and APPROXIMATE. "
                "Rows are matched in order (first regex on the lower-cased 'name search-term' wins). sugar = added sugar. "
                "See docs/HEALTH.md.",
        "generic_units": GENERIC_UNITS,
        "foods": foods,
    }
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(doc, fh, ensure_ascii=False, indent=1)
        fh.write("\n")
    print("wrote %s: %d foods (%d from IFCT 2017)" % (OUT, len(foods), sum(1 for x in foods if x["src"].startswith("IFCT"))))


if __name__ == "__main__":
    main()
