<?php
// Ingredient catalogue: canonical keys (pantry matcher), Hindi labels and approximate nutrition.
// Pure functions, no database. Unit-tested in tests/unit.php and tests/nutrition.php.
//
// Nutrition figures are per 100 g of the ingredient as bought (raw dal, raw rice, uncooked meat),
// rounded from USDA FoodData Central and the Indian Food Composition Tables (IFCT 2017).
// They are approximate on purpose: home recipes vary, and labels on the site say so.
declare(strict_types=1);

const SPICE_NUTRI = [300, 12, 50, 9];   // generic dry spice / masala blend, per 100 g

/**
 * Ordered catalogue. The first regex that matches the lower-cased "name search-term" wins,
 * so specific entries come before general ones (coconut milk before milk, ginger-garlic before ginger).
 * Fields: key => [regex, hindi, [kcal, protein, carbs, fat] per 100 g | 'spice' | null, grams per unit, staple?]
 */
function ingredient_catalogue(): array
{
    static $c = null;
    if ($c !== null) {
        return $c;
    }
    $c = [
        // ---- named masala blends: the key is the blend's own name (chole masala, sambar powder…)
        'blend:*'          => ['/\b(chole|pav bhaji|sambar|rasam|biryani|misal|chaat|pickle|goda|kolhapuri) masala|\b(sambar|rasam|bisi bele bath) powder|citric acid/', null, 'spice', [], false],
        // ---- chutneys are their own thing (green chutney is not mint, dry garlic chutney is not garlic)
        'chutney:*'        => ['/chutney/', null, [120, 2, 25, 2], ['tbsp' => 15, 'cup' => 240], false],
        // ---- leavening, sauces, flavourings: each one is a separate thing to buy
        'eno'              => ['/\beno\b|fruit salt/', 'ईनो', [0, 0, 0, 0], [], false],
        'baking soda'      => ['/baking soda|soda bicarb|meetha soda/', 'खाने का सोडा', [0, 0, 0, 0], [], false],
        'yeast'            => ['/yeast/', 'खमीर', [325, 40, 41, 7.6], ['tsp' => 3], false],
        'soy sauce'        => ['/soy sauce/', 'सोया सॉस', [53, 8, 5, 0.6], ['tbsp' => 16, 'tsp' => 5], false],
        'rose water'       => ['/rose water|gulab jal/', 'गुलाब जल', [0, 0, 0, 0], [], false],
        'kewra water'      => ['/kewra|kewda/', 'केवड़ा जल', [0, 0, 0, 0], [], false],
        'black salt'       => ['/black salt|kala namak/', 'काला नमक', [0, 0, 0, 0], ['tsp' => 6, 'pinch' => 0.4], false],
        'sendha namak'     => ['/sendha|rock salt/', 'सेंधा नमक', [0, 0, 0, 0], ['tsp' => 6, 'pinch' => 0.4], false],
        'amchur'           => ['/amchur|dry mango/', 'अमचूर', 'spice', [], false],
        'vinegar'          => ['/vinegar/', 'सिरका', [20, 0, 1, 0], ['cup' => 240, 'tbsp' => 15], false],
        // ---- water & basics
        'water'            => ['/(?<!rose )\b(water|ice cubes?)\b/', 'पानी', [0, 0, 0, 0], ['cup' => 240, '' => 10], true],
        'salt'             => ['/\b(salt|namak)\b/', 'नमक', [0, 0, 0, 0], ['tsp' => 6, 'tbsp' => 18, 'pinch' => 0.4], true],
        'jaggery'          => ['/jaggery|\bgur\b/', 'गुड़', [383, 0.4, 98, 0.1], ['cup' => 200, 'tbsp' => 15, 'tsp' => 5], false],
        'sugar'            => ['/sugar|\bbura\b/', 'चीनी', [387, 0, 100, 0], ['cup' => 200, 'tbsp' => 12.5, 'tsp' => 4], true],
        // ---- fats
        'thin coconut milk'=> ['/thin coconut milk/', 'पतला नारियल दूध', [70, 0.7, 1.6, 7], ['cup' => 240], false],
        'coconut milk'     => ['/coconut milk/', 'नारियल का दूध', [197, 2, 2.8, 21], ['cup' => 240], false],
        'coconut oil'      => ['/coconut oil/', 'नारियल तेल', [884, 0, 0, 100], ['tbsp' => 13.5, 'tsp' => 4.5, 'cup' => 218], false],
        'mustard oil'      => ['/mustard oil/', 'सरसों का तेल', [884, 0, 0, 100], ['tbsp' => 13.5, 'tsp' => 4.5, 'cup' => 218], false],
        'ghee'             => ['/\bghee\b/', 'घी', [900, 0, 0, 100], ['tbsp' => 13, 'tsp' => 4.3, 'cup' => 205], true],
        'buttermilk'       => ['/buttermilk|chaas/', 'छाछ', [40, 3.3, 4.8, 0.9], ['cup' => 245], false],
        // Cooking oil before peanuts: "Oil (groundnut)" is oil, not peanuts.
        'oil'              => ['/\boil\b/', 'तेल', [884, 0, 0, 100], ['tbsp' => 13.5, 'tsp' => 4.5, 'cup' => 218], true],
        'peanut'           => ['/peanut|groundnut|moongphali/', 'मूंगफली', [567, 26, 16, 49], ['tbsp' => 9, 'cup' => 146], false],
        'butter'           => ['/butter|makkhan/', 'मक्खन', [717, 0.9, 0.1, 81], ['tbsp' => 14, 'tsp' => 4.7], false],
        // ---- dairy
        'paneer'           => ['/paneer/', 'पनीर', [265, 18, 1.2, 21], ['cup' => 150], false],
        'khoya'            => ['/khoya|mawa/', 'खोया', [420, 15, 25, 31], [], false],
        'curd'             => ['/curd|dahi|yogh?urt/', 'दही', [61, 3.5, 4.7, 3.3], ['cup' => 245, 'tbsp' => 15], false],
        'cream'            => ['/cream(?! milk)/', 'मलाई / क्रीम', [250, 2.5, 3.5, 25], ['cup' => 240, 'tbsp' => 15], false],
        'milk'             => ['/milk/', 'दूध', [67, 3.2, 4.8, 3.8], ['cup' => 245, 'l' => 1030, 'tbsp' => 15], false],
        // ---- grains & flours
        'cooked rice'      => ['/cooked rice/', 'पके चावल', [130, 2.7, 28, 0.3], ['cup' => 160], false],
        'rice flour'       => ['/rice flour/', 'चावल का आटा', [366, 6, 80, 1.4], ['cup' => 160], false],
        'poha'             => ['/poha/', 'पोहा', [350, 6.6, 77, 1.2], ['cup' => 100], false],
        'sabudana'         => ['/sabudana|tapioca/', 'साबूदाना', [358, 0.2, 88, 0], ['cup' => 150], false],
        'rice'             => ['/\brice\b|basmati|sona masoori/', 'चावल', [360, 7, 79, 0.6], ['cup' => 185, 'tbsp' => 12], false],
        'maize flour'      => ['/makki|maize|cornmeal/', 'मक्की का आटा', [365, 9, 76, 4], ['cup' => 115, 'tbsp' => 8], false],
        'cornflour'        => ['/cornflour|corn starch|cornstarch/', 'कॉर्नफ्लोर', [381, 0.3, 91, 0.1], ['tbsp' => 8, 'cup' => 128], false],
        'buckwheat flour'  => ['/kuttu|buckwheat/', 'कुट्टू का आटा', [343, 13, 72, 3.4], ['cup' => 120], false],
        'sattu'            => ['/sattu/', 'सत्तू', [400, 22, 60, 6], ['cup' => 100], false],
        'besan'            => ['/besan|gram flour/', 'बेसन', [387, 22, 58, 6.7], ['cup' => 92, 'tbsp' => 7], false],
        'maida'            => ['/maida|all-purpose/', 'मैदा', [364, 10, 76, 1], ['cup' => 125, 'tbsp' => 8], false],
        'sooji'            => ['/sooji|suji|semolina|\brava\b/', 'सूजी', [360, 12.7, 73, 1], ['cup' => 170, 'tbsp' => 11], false],
        'atta'             => ['/\batta\b|wheat flour/', 'गेहूं का आटा', [340, 12, 72, 1.7], ['cup' => 120, 'tbsp' => 8], false],
        'bread'            => ['/\bbread\b|\bpav\b/', 'ब्रेड / पाव', [265, 9, 49, 3.2], ['' => 35], false],
        'noodles'          => ['/noodle/', 'नूडल्स', [384, 14, 71, 4.4], [], false],
        'makhana'          => ['/makhana|fox nut/', 'मखाना', [347, 9.7, 77, 0.1], ['cup' => 15], false],
        'farsan'           => ['/farsan|\bsev\b|namkeen/', 'फरसाण / सेव', [530, 15, 45, 33], ['cup' => 60, 'tbsp' => 6], false],
        // ---- pulses
        'chickpeas'        => ['/kabuli|chickpea/', 'काबुली चना', [364, 19, 61, 6], ['cup' => 200], false],
        'rajma'            => ['/rajma|kidney bean/', 'राजमा', [333, 24, 60, 0.8], ['cup' => 185], false],
        'roasted chana'    => ['/roasted chana|dalia|roasted gram/', 'भुना चना', [369, 22, 58, 5.2], ['tbsp' => 9, 'cup' => 140], false],
        'chana dal'        => ['/chana dal/', 'चना दाल', [360, 20, 60, 5.6], ['cup' => 200, 'tbsp' => 12, 'tsp' => 4], false],
        'urad dal'         => ['/urad/', 'उड़द दाल', [341, 25, 59, 1.6], ['cup' => 200, 'tbsp' => 12, 'tsp' => 4], false],
        'moong dal'        => ['/moong/', 'मूंग दाल', [347, 24, 63, 1.2], ['cup' => 200, 'tbsp' => 12], false],
        'toor dal'         => ['/toor|arhar|tuvar/', 'अरहर / तूर दाल', [343, 22, 63, 1.5], ['cup' => 200], false],
        'mixed dal'        => ['/mixed dals|panchmel/', 'पंचमेल दाल', [345, 23, 61, 2], ['cup' => 200], false],
        'moth beans'       => ['/matki|moth bean/', 'मटकी', [120, 8, 22, 0.6], ['cup' => 100], false],
        // ---- meat, fish, eggs
        'chicken'          => ['/chicken(?! stock)/', 'चिकन', [165, 24, 0, 7], [], false],
        'mutton'           => ['/mutton|goat/', 'मटन', [200, 17, 0, 14], [], false],
        'pork'             => ['/\bpork\b/', 'पोर्क', [280, 16, 0, 24], [], false],
        'prawns'           => ['/prawn|shrimp|jhinga/', 'झींगा', [99, 24, 0.2, 0.3], [], false],
        'fish'             => ['/fish|rohu|katla|hilsa|surmai|pomfret/', 'मछली', [110, 19, 0, 3.5], [], false],
        'egg'              => ['/\beggs?\b/', 'अंडा', [143, 12.6, 0.7, 9.5], ['' => 50], false],
        'stock'            => ['/stock/', 'स्टॉक', [15, 1, 1, 0.5], ['cup' => 240], false],
        // ---- nuts, seeds, dry fruit
        'cashews'          => ['/cashew|kaju/', 'काजू', [553, 18, 30, 44], ['' => 1.5, 'tbsp' => 9, 'cup' => 130], false],
        'almonds'          => ['/almond|badam/', 'बादाम', [579, 21, 22, 50], ['' => 1.2, 'tbsp' => 9], false],
        'pistachios'       => ['/pistachio|pista/', 'पिस्ता', [560, 20, 28, 45], ['tbsp' => 8], false],
        'raisins'          => ['/raisin|kishmish/', 'किशमिश', [299, 3, 79, 0.5], ['tbsp' => 9], false],
        'poppy seeds'      => ['/poppy|posto|khus/', 'खसखस', [525, 18, 28, 42], ['tbsp' => 9, 'tsp' => 3], false],
        'sesame seeds'     => ['/sesame seed|\btil\b/', 'तिल', [573, 18, 23, 50], ['tbsp' => 9, 'tsp' => 3], false],
        'melon seeds'      => ['/melon seed|magaz/', 'मगज़', [557, 28, 15, 47], ['tbsp' => 9], false],
        'dry coconut'      => ['/desiccated|dry coconut/', 'सूखा नारियल', [660, 6.9, 24, 65], ['cup' => 80, 'tbsp' => 5], false],
        'coconut'          => ['/coconut/', 'नारियल', [354, 3.3, 15, 33], ['cup' => 80, 'tbsp' => 6], false],
        // ---- aromatics
        'ginger-garlic paste' => ['/ginger-garlic|ginger garlic/', 'अदरक-लहसुन पेस्ट', [100, 2.5, 22, 0.5], ['tbsp' => 16, 'tsp' => 5], true],
        'ginger-chilli paste' => ['/ginger-green chilli/', 'अदरक-मिर्च पेस्ट', [80, 2, 17, 0.6], ['tsp' => 5], false],
        'dry ginger'       => ['/dry ginger|sonth/', 'सोंठ', 'spice', [], false],
        'ginger'           => ['/ginger|adrak/', 'अदरक', [80, 1.8, 18, 0.8], ['inch' => 6, 'tsp' => 3, 'tbsp' => 8], false],
        'garlic'           => ['/garlic|lahsun/', 'लहसुन', [149, 6.4, 33, 0.5], ['cloves' => 4, 'tbsp' => 9, 'tsp' => 3], false],
        'spring onion'     => ['/spring onion/', 'हरा प्याज़', [32, 1.8, 7, 0.2], ['tbsp' => 6], false],
        'onion'            => ['/onion|shallot|birista|kanda|pyaz/', 'प्याज़', [40, 1.1, 9.3, 0.1], ['' => 110, 'cup' => 110], false],
        'tomato'           => ['/tomato|tamatar/', 'टमाटर', [18, 0.9, 3.9, 0.2], ['' => 100, 'cup' => 250], false],
        'green chilli'     => ['/green chill|bhavnagri|long green/', 'हरी मिर्च', [40, 2, 9, 0.2], ['' => 6], true],
        'dried red chilli' => ['/dried red chill|dry red chill|kashmiri dried|mathania|raja mircha|king chilli|kashmiri chilli whole/', 'सूखी लाल मिर्च', 'spice', ['' => 0.8], false],
        'lemon'            => ['/lemon|lime|nimbu/', 'नींबू', [22, 0.4, 7, 0.2], ['' => 30, 'tbsp' => 15, 'tsp' => 5], false],
        'coriander leaves' => ['/coriander leaves|dhaniya patta|cilantro/', 'हरा धनिया', [23, 2, 3.7, 0.5], ['tbsp' => 2, 'cup' => 20], false],
        'mint'             => ['/mint|pudina/', 'पुदीना', [44, 3.3, 8, 0.7], ['tbsp' => 2, 'cup' => 20, '' => 0.1], false],
        'curry leaves'     => ['/curry leaves|kadi patta/', 'करी पत्ता', [0, 0, 0, 0], [], false],
        'kokum'            => ['/kokum|kudampuli|malabar tamarind/', 'कोकम', [60, 1, 14, 0.5], ['' => 2, 'pcs' => 5], false],
        'tamarind'         => ['/tamarind|imli/', 'इमली', [239, 2.8, 62, 0.6], ['tbsp' => 15, 'lemon-size' => 15, 'small ball' => 15], false],
        // ---- vegetables
        'baby potatoes'    => ['/baby potato/', 'छोटे आलू', [77, 2, 17, 0.1], [], false],
        'potato'           => ['/potato|aloo|batata/', 'आलू', [77, 2, 17, 0.1], ['' => 170], false],
        'carrot'           => ['/carrot|gajar/', 'गाजर', [41, 0.9, 10, 0.2], ['' => 60], false],
        'cauliflower'      => ['/cauliflower|gobi/', 'फूलगोभी', [25, 1.9, 5, 0.3], ['cup' => 100], false],
        'cabbage'          => ['/cabbage/', 'पत्तागोभी', [25, 1.3, 6, 0.1], ['cup' => 90], false],
        'green peas'       => ['/\bpeas\b|matar/', 'हरी मटर', [81, 5.4, 14.5, 0.4], ['cup' => 145], false],
        'french beans'     => ['/french bean|\bbeans\b/', 'फ्रेंच बीन्स', [31, 1.8, 7, 0.2], ['' => 5], false],
        'capsicum'         => ['/capsicum|bell pepper/', 'शिमला मिर्च', [20, 0.9, 4.6, 0.2], ['' => 120], false],
        'brinjal'          => ['/brinjal|baingan|eggplant/', 'बैंगन', [25, 1, 6, 0.2], ['' => 300], false],
        'spinach'          => ['/spinach|palak/', 'पालक', [23, 2.9, 3.6, 0.4], ['bunch' => 250], false],
        'mustard greens'   => ['/mustard green|sarson/', 'सरसों का साग', [27, 2.9, 4.7, 0.4], [], false],
        'bathua'           => ['/bathua/', 'बथुआ', [43, 3.7, 7.3, 0.8], [], false],
        'methi leaves'     => ['/methi leaves|fresh methi/', 'मेथी पत्ता', [49, 4.4, 6, 0.9], ['cup' => 40], false],
        'mixed vegetables' => ['/mixed vegetables/', 'मिक्स सब्ज़ियाँ', [50, 2, 10, 0.3], ['cup' => 130], false],
        'lotus stem'       => ['/lotus stem|nadru|kamal kakdi/', 'कमल ककड़ी', [74, 2.6, 17, 0.1], [], false],
        'bamboo shoot'     => ['/bamboo/', 'बांस करील', [27, 2.6, 5.2, 0.3], ['cup' => 120], false],
        'mango'            => ['/mango(?! pickle)/', 'आम', [65, 0.5, 16, 0.3], ['cup' => 250], false],
        'dates'            => ['/\bdates?\b|khajur/', 'खजूर', [282, 2.5, 75, 0.4], ['' => 8], false],
        // ---- whole spices and powders (tiny amounts; generic nutrition)
        'turmeric'         => ['/turmeric|haldi/', 'हल्दी', 'spice', [], true],
        'chilli flakes'    => ['/chilli flakes/', 'चिली फ्लेक्स', 'spice', [], false],
        'kashmiri chilli powder' => ['/kashmiri (red )?chilli powder|kashmiri mirch/', 'कश्मीरी लाल मिर्च', 'spice', [], false],
        'red chilli powder'=> ['/chilli powder|red chilli/', 'लाल मिर्च पाउडर', 'spice', [], true],
        'shahi jeera'      => ['/shahi jeera|caraway/', 'शाही जीरा', 'spice', [], false],
        'cumin'            => ['/cumin|jeera/', 'जीरा', 'spice', [], true],
        'yellow mustard seeds' => ['/yellow mustard/', 'पीली सरसों', 'spice', [], false],
        'mustard seeds'    => ['/mustard seed/', 'राई', 'spice', [], true],
        'asafoetida'       => ['/asafoetida|\bhing\b/', 'हींग', 'spice', [], true],
        'coriander seeds'  => ['/coriander powder|coriander seed|dhania/', 'धनिया', 'spice', [], true],
        'garam masala'     => ['/garam masala/', 'गरम मसाला', 'spice', [], true],
        'kasuri methi'     => ['/kasuri methi/', 'कसूरी मेथी', 'spice', [], false],
        'fenugreek seeds'  => ['/fenugreek|methi seed/', 'मेथी दाना', 'spice', [], false],
        'fennel'           => ['/fennel|saunf/', 'सौंफ', 'spice', [], false],
        'ajwain'           => ['/ajwain|carom/', 'अजवाइन', 'spice', [], false],
        'black cardamom'   => ['/black cardamom|badi elaichi/', 'बड़ी इलायची', 'spice', ['' => 3], false],
        'cardamom'         => ['/cardamom|elaichi/', 'इलायची', 'spice', ['' => 0.2], false],
        'cloves'           => ['/\bcloves?\b|laung/', 'लौंग', 'spice', ['' => 0.1], false],
        'cinnamon'         => ['/cinnamon|dalchini/', 'दालचीनी', 'spice', ['inch' => 1], false],
        'bay leaf'         => ['/bay lea/', 'तेज पत्ता', 'spice', ['' => 0.2], false],
        'black pepper'     => ['/pepper/', 'काली मिर्च', 'spice', [], false],
        'saffron'          => ['/saffron|kesar/', 'केसर', 'spice', [], false],
        'tea'              => ['/\btea\b|tea leaves|tea bag/', 'चायपत्ती', [0, 0, 0, 0], ['' => 2], false],
        'coffee'           => ['/coffee/', 'कॉफ़ी', [0, 0, 0, 0], [], false],
        'nutmeg'           => ['/nutmeg|jaiphal/', 'जायफल', 'spice', [], false],
        'mace'             => ['/\bmace\b|javitri/', 'जावित्री', 'spice', [], false],
        'star anise'       => ['/star anise|chakri phool/', 'चक्र फूल', 'spice', ['' => 0.5], false],
        'nigella'          => ['/nigella|kalonji/', 'कलौंजी', 'spice', [], false],
        'panch phoron'     => ['/panch phoron/', 'पंच फोरन', 'spice', [], false],
        'kalpasi'          => ['/kalpasi|stone flower/', 'कल्पासी', 'spice', [], false],
        // Anything else sold as a masala or powder keeps its own name as its key (never one shared "spice blend").
        'spice:*'          => ['/masala|powder|chaat|pickle/', null, 'spice', [], false],
    ];
    return $c;
}

/** Normalise a free-text ingredient name for display-independent matching. */
function ingredient_text(string $name, ?string $search = null): string
{
    $s = mb_strtolower(trim($name . ' ' . ($search ?? '')));
    return trim(preg_replace('/\s+/', ' ', $s) ?? '');
}

/** Tidy a name into a key when the catalogue has no entry for it. */
function ingredient_tidy(string $name): string
{
    $s = mb_strtolower($name);
    $s = preg_replace('/\(.*?\)/', '', $s) ?? $s;
    $s = trim(preg_replace('/[^a-z]+/', ' ', $s) ?? '');
    $s = preg_replace('/ies$/', 'y', $s) ?? $s;
    $s = preg_replace('/(?<!s)s$/', '', $s) ?? $s;
    return $s === '' ? 'other' : $s;
}

/** [canonical key, catalogue row or null] for one ingredient. */
function ingredient_match(string $name, ?string $search = null): array
{
    $text = ingredient_text($name, $search);
    foreach (ingredient_catalogue() as $key => $row) {
        if (preg_match($row[0], $text)) {
            return [str_ends_with($key, ':*') ? ingredient_tidy($name) : $key, $row];
        }
    }
    return [ingredient_tidy($name), null];
}

/** Canonical key for an ingredient ("Onions" -> "onion", "Thick curd (dahi)" -> "curd"). */
function ingredient_key(string $name, ?string $search = null): string
{
    return ingredient_match($name, $search)[0];
}

/**
 * True when the names in one recipe that share a key are really one ingredient used twice
 * ("Salt" + "Salt", "Ghee" + "Ghee or oil", "Chilled water" + "Ice cubes"), not two things collapsed into one.
 */
function ingredient_same_thing(array $names, string $key = ''): bool
{
    if ($key === 'water') {
        return true;
    }
    $norm = array_unique(array_map(static function (string $n): string {
        $n = mb_strtolower($n);
        $n = preg_replace('/\(.*?\)|\bor\b.*$/', '', $n) ?? $n;
        return trim(preg_replace('/\s+/', ' ', $n) ?? $n);
    }, $names));
    return count($norm) === 1;
}

/** Hinglish / everyday names typed into the pantry → catalogue key. */
function ingredient_aliases(): array
{
    return [
        'aloo' => 'potato', 'alu' => 'potato', 'batata' => 'potato', 'dahi' => 'curd', 'yogurt' => 'curd', 'yoghurt' => 'curd',
        'jeera' => 'cumin', 'zeera' => 'cumin', 'pyaz' => 'onion', 'pyaaz' => 'onion', 'kanda' => 'onion', 'tamatar' => 'tomato', 'tamater' => 'tomato',
        'adrak' => 'ginger', 'lehsun' => 'garlic', 'lahsun' => 'garlic', 'lasun' => 'garlic', 'haldi' => 'turmeric', 'mirch' => 'green chilli',
        'hari mirch' => 'green chilli', 'chilli' => 'green chilli', 'chillies' => 'green chilli', 'chilies' => 'green chilli', 'chili' => 'green chilli',
        'lal mirch' => 'red chilli powder', 'mirchi' => 'green chilli', 'chawal' => 'rice', 'chaawal' => 'rice', 'atta' => 'atta', 'aata' => 'atta',
        'gehun' => 'atta', 'besan' => 'besan', 'paneer' => 'paneer', 'panir' => 'paneer', 'dhaniya' => 'coriander leaves', 'dhania' => 'coriander leaves',
        'hara dhaniya' => 'coriander leaves', 'cilantro' => 'coriander leaves', 'gobi' => 'cauliflower', 'phool gobi' => 'cauliflower',
        'patta gobi' => 'cabbage', 'band gobi' => 'cabbage', 'palak' => 'spinach', 'matar' => 'green peas', 'mattar' => 'green peas', 'peas' => 'green peas',
        'gajar' => 'carrot', 'baingan' => 'brinjal', 'methi' => 'methi leaves', 'nimbu' => 'lemon', 'neembu' => 'lemon',
        'imli' => 'tamarind', 'chana' => 'chickpeas', 'chole' => 'chickpeas', 'kabuli chana' => 'chickpeas', 'arhar' => 'toor dal', 'toor' => 'toor dal',
        'tuvar' => 'toor dal', 'moong' => 'moong dal', 'urad' => 'urad dal', 'doodh' => 'milk', 'dudh' => 'milk', 'malai' => 'cream',
        'makhan' => 'butter', 'makkhan' => 'butter', 'cheeni' => 'sugar', 'chini' => 'sugar', 'shakkar' => 'sugar', 'namak' => 'salt', 'tel' => 'oil',
        'gud' => 'jaggery', 'gur' => 'jaggery', 'nariyal' => 'coconut', 'kaju' => 'cashews', 'badam' => 'almonds', 'kishmish' => 'raisins',
        'elaichi' => 'cardamom', 'laung' => 'cloves', 'dalchini' => 'cinnamon', 'kali mirch' => 'black pepper', 'rai' => 'mustard seeds',
        'sarson' => 'mustard seeds', 'hing' => 'asafoetida', 'heeng' => 'asafoetida', 'ajwain' => 'ajwain', 'saunf' => 'fennel', 'kesar' => 'saffron',
        'sooji' => 'sooji', 'suji' => 'sooji', 'rava' => 'sooji', 'semolina' => 'sooji', 'maida' => 'maida', 'poha' => 'poha', 'sabudana' => 'sabudana',
        'murgh' => 'chicken', 'murga' => 'chicken', 'gosht' => 'mutton', 'machli' => 'fish', 'machhi' => 'fish', 'anda' => 'egg', 'ande' => 'egg',
        'jhinga' => 'prawns', 'pudina' => 'mint', 'kadi patta' => 'curry leaves', 'curry patta' => 'curry leaves', 'shimla mirch' => 'capsicum',
        'kasoori methi' => 'kasuri methi', 'garam masala' => 'garam masala', 'tej patta' => 'bay leaf', 'khoya' => 'khoya', 'mawa' => 'khoya',
    ];
}

/** How much an ingredient carries the dish, for pantry ranking: 3 main (≥150 g), 2 supporting (≥40 g), 1 seasoning. */
function ingredient_weight(string $name, ?string $search, ?float $qty, string $unit): int
{
    [, $row] = ingredient_match($name, $search);
    if (!$row || $row[2] === 'spice' || $qty === null) {
        return 1;
    }
    $g = ingredient_grams($row, $qty, $unit);
    return $g === null ? 1 : ($g >= 150 ? 3 : ($g >= 40 ? 2 : 1));
}

function ingredient_hi(string $key): ?string
{
    return ingredient_catalogue()[$key][1] ?? null;
}

function is_staple(string $key): bool
{
    return (bool)(ingredient_catalogue()[$key][4] ?? false);
}

/** Staple keys the pantry matcher can assume ("I have the basics"). */
function staple_keys(): array
{
    return array_keys(array_filter(ingredient_catalogue(), static fn($r) => $r[4]));
}

/** Grams for a quantity + unit of a catalogue ingredient, or null if we can't tell. */
function ingredient_grams(string|array $key, ?float $qty, string $unit, string $note = ''): ?float
{
    if ($qty === null) {
        return 0.0;   // "to taste": negligible
    }
    $unit = mb_strtolower(trim($unit));
    $row = is_array($key) ? $key : (ingredient_catalogue()[$key] ?? null);
    $per = $row[3] ?? [];
    $generic = ['g' => 1, 'kg' => 1000, 'ml' => 1, 'l' => 1000, 'cup' => 240, 'tbsp' => 15, 'tsp' => 5,
                'pinch' => 0.3, 'sprig' => 1, 'inch' => 5, 'cloves' => 4, 'bunch' => 200];
    if (isset($per[$unit])) {
        $g = $qty * $per[$unit];
    } elseif (in_array($unit, ['g', 'kg', 'ml', 'l'], true)) {
        $g = $qty * $generic[$unit];
    } elseif ($row && $row[2] === 'spice' && $unit === '') {
        $g = $qty * 0.5;
    } elseif (isset($generic[$unit]) && $unit !== '') {
        $g = $qty * $generic[$unit];
    } else {
        return null;
    }
    // Deep-frying oil is mostly left in the pan: count roughly what the food absorbs.
    if (preg_match('/\bfor (deep[- ])?frying\b/', mb_strtolower($note))) {
        $g *= 0.1;
    }
    return $g;
}

/**
 * Approximate nutrition per serving.
 * $ingredients: [['name','quantity','unit','note','search_term'], ...]
 * Returns kcal, protein, carbs, fat (per serving) and coverage: how many ingredients were counted.
 */
function recipe_nutrition(array $ingredients, int $servings): array
{
    $tot = [0.0, 0.0, 0.0, 0.0];
    $known = 0;
    foreach ($ingredients as $i) {
        [, $row] = ingredient_match((string)$i['name'], $i['search_term'] ?? null);
        if (!$row || $row[2] === null) {
            continue;
        }
        $q = $i['quantity'] === null ? null : (float)$i['quantity'];
        $g = ingredient_grams($row, $q, (string)($i['unit'] ?? ''), (string)($i['note'] ?? ''));
        if ($g === null) {
            continue;
        }
        $n = $row[2] === 'spice' ? SPICE_NUTRI : $row[2];
        for ($k = 0; $k < 4; $k++) {
            $tot[$k] += $n[$k] * $g / 100;
        }
        $known++;
    }
    $s = max(1, $servings);
    return [
        'kcal'    => (int)(round($tot[0] / $s / 10) * 10),
        'protein' => (int)round($tot[1] / $s),
        'carbs'   => (int)round($tot[2] / $s),
        'fat'     => (int)round($tot[3] / $s),
        'counted' => $known,
        'total'   => count($ingredients),
    ];
}
