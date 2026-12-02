<?php
// English / Hindi UI labels. Pages render both languages; CSS shows one, picked by
// <html data-lang> which assets/js/lang.js sets from localStorage before first paint.
// No cookies, no separate URLs, works offline from the service-worker cache.
declare(strict_types=1);

function i18n_dict(): array
{
    static $d = null;
    if ($d !== null) {
        return $d;
    }
    $d = [
        // nav & chrome
        'nav.recipes' => ['Recipes', 'व्यंजन'],
        'nav.pantry' => ['Pantry', 'भंडार'],
        'nav.planner' => ['Planner', 'योजना'],
        'nav.saved' => ['Saved', 'सहेजे'],
        'nav.list' => ['List', 'सूची'],
        'lang.switch' => ['हिंदी', 'English'],
        'lang.switch.label' => ['Switch to Hindi', 'अंग्रेज़ी में देखें'],
        'footer.about' => ['home-style recipes from across India. Grocery links open store searches; prices and stock are theirs. Nutrition figures are approximate.', 'पूरे भारत के घर जैसे व्यंजन। किराना लिंक दुकानों की खोज खोलते हैं; दाम और स्टॉक उन्हीं के हैं। पोषण के आंकड़े अनुमानित हैं।'],
        'footer.credits' => ['Photo credits', 'फ़ोटो श्रेय'],
        'footer.ai' => ['On-device AI', 'ऑन-डिवाइस AI'],
        // on-device AI (optional; Cactus runtime in a Web Worker)
        'ai.badge' => ['On-device AI · optional', 'ऑन-डिवाइस AI · वैकल्पिक'],
        'ai.enable' => ['Enable on-device AI (~{1} MB)', 'ऑन-डिवाइस AI चालू करें (~{1} MB)'],
        'ai.enablevoice' => ['Enable voice commands (~{1} MB)', 'आवाज़ से चलाना चालू करें (~{1} MB)'],
        'ai.cancel' => ['Cancel', 'रद्द करें'],
        'ai.downloading' => ['Downloading the model: {1} of {2} MB', 'मॉडल डाउनलोड हो रहा है: {2} में से {1} MB'],
        'ai.runtime' => ['Loading the AI runtime…', 'AI रनटाइम लोड हो रहा है…'],
        'ai.verifying' => ['Checking the download…', 'डाउनलोड जाँचा जा रहा है…'],
        'ai.starting' => ['Starting the model on this device…', 'इस डिवाइस पर मॉडल शुरू हो रहा है…'],
        'ai.ready' => ['Ready. It runs on this device; nothing is uploaded.', 'तैयार। यह इसी डिवाइस पर चलता है; कुछ भी अपलोड नहीं होता।'],
        'ai.saved' => ['Model saved on this device.', 'मॉडल इस डिवाइस पर सहेजा है।'],
        'ai.cancelled' => ['Download cancelled.', 'डाउनलोड रद्द।'],
        'ai.failed' => ["Couldn't start on-device AI: {1}", 'ऑन-डिवाइस AI शुरू नहीं हुआ: {1}'],
        'ai.unsupported' => ['On-device AI needs a browser with WebAssembly and Web Workers, over HTTPS. Everything else works as usual.', 'ऑन-डिवाइस AI के लिए WebAssembly और Web Workers वाला ब्राउज़र (HTTPS पर) चाहिए। बाकी सब पहले जैसा चलता है।'],
        'ai.settings' => ['On-device AI settings', 'ऑन-डिवाइस AI सेटिंग्स'],
        'ai.fridge.title' => ['Scan your fridge', 'फ्रिज की फ़ोटो से भरें'],
        'ai.fridge.lede' => ['Take a photo of your fridge, vegetable basket or shelf. A vision model on this device spots the ingredients and you choose which to add. The photo never leaves your phone.', 'फ्रिज, सब्ज़ी की टोकरी या शेल्फ़ की फ़ोटो लें। इसी डिवाइस पर चलने वाला मॉडल सामग्री पहचानता है और आप चुनते हैं कि क्या जोड़ना है। फ़ोटो फ़ोन से बाहर नहीं जाती।'],
        'ai.fridge.photo' => ['Take a photo', 'फ़ोटो लें'],
        'ai.fridge.pick' => ['Choose from gallery', 'गैलरी से चुनें'],
        'ai.fridge.looking' => ['Looking at your photo…', 'फ़ोटो देखी जा रही है…'],
        'ai.fridge.found' => ['Found {1}. Untick anything that is wrong, then add.', '{1} मिले। जो ग़लत हो उसका टिक हटाएँ, फिर जोड़ें।'],
        'ai.fridge.none' => ["Couldn't spot any ingredients the recipes use. Try a closer, brighter photo.", 'व्यंजनों में इस्तेमाल होने वाली कोई सामग्री नहीं दिखी। पास से, रोशनी में फ़ोटो लें।'],
        'ai.fridge.also' => ['Also seen (no recipe uses it yet): {1}', 'यह भी दिखा (अभी किसी व्यंजन में नहीं): {1}'],
        'ai.fridge.have' => ['already in your pantry', 'पहले से भंडार में'],
        'ai.fridge.add' => ['Add ticked to my pantry', 'टिक वाली चीज़ें भंडार में जोड़ें'],
        'ai.fridge.discard' => ['Discard', 'हटाएँ'],
        'ai.fridge.added' => ['Added {1} to your pantry.', 'भंडार में {1} जोड़े।'],
        'ai.fridge.yourphoto' => ['Your photo (stays on this device)', 'आपकी फ़ोटो (इसी डिवाइस पर)'],
        'ai.voice.title' => ['Voice', 'आवाज़'],
        'ai.voice.read' => ['Read steps aloud', 'क़दम पढ़कर सुनाएँ'],
        'ai.voice.ptt' => ['Hold to talk', 'दबाकर बोलें'],
        'ai.voice.listen' => ['Hands-free', 'बिना हाथ लगाए'],
        'ai.voice.listening' => ['Listening… say "next", "back", "repeat", "start timer" or "stop timer".', 'सुन रहा है… "next", "back", "repeat", "start timer" या "stop timer" बोलें।'],
        'ai.voice.english' => ['Voice commands understand English only for now (the speech model has no Hindi yet).', 'अभी आवाज़ के आदेश सिर्फ़ अंग्रेज़ी में समझे जाते हैं (स्पीच मॉडल में अभी हिंदी नहीं है)।'],
        'ai.voice.heard' => ['Heard "{1}"', 'सुना: "{1}"'],
        'ai.voice.unknown' => ['Heard "{1}", not a command.', 'सुना: "{1}", यह आदेश नहीं है।'],
        'ai.voice.nomic' => ["Couldn't use the microphone: {1}", 'माइक्रोफ़ोन नहीं चला: {1}'],
        'ai.voice.notimer' => ['This step has no timer.', 'इस क़दम में टाइमर नहीं है।'],
        'ai.voice.notrunning' => ['No timer is running.', 'कोई टाइमर नहीं चल रहा।'],
        'ai.voice.thinking' => ['Working it out…', 'समझ रहा है…'],
        'ai.models.title' => ['Models on this device', 'इस डिवाइस पर मॉडल'],
        'ai.models.saved' => ['Saved on this device', 'इस डिवाइस पर सहेजा'],
        'ai.models.notsaved' => ['Not downloaded', 'डाउनलोड नहीं हुआ'],
        'ai.models.delete' => ['Delete', 'मिटाएँ'],
        'ai.models.deleted' => ['Deleted {1}.', '{1} मिटाया।'],
        'ai.models.download' => ['Download (~{1} MB)', 'डाउनलोड करें (~{1} MB)'],
        'ai.models.storage' => ['This site uses {1} MB of storage on this device.', 'यह साइट इस डिवाइस पर {1} MB जगह लेती है।'],
        'footer.admin' => ['Kitchen office', 'रसोई दफ़्तर'],
        'footer.static' => ['Static edition; full version with reviews & admin runs on PHP hosting.', 'स्टैटिक संस्करण; समीक्षाओं और एडमिन वाला पूरा संस्करण PHP होस्टिंग पर चलता है।'],
        // catalogue
        'home.title' => ["What's cooking today?", 'आज क्या पक रहा है?'],
        'home.lede' => ['Home-style recipes from Amritsar to Alleppey and Shillong to Surat. Scale the servings, send the ingredients to your grocery app, then cook it step by step.', 'अमृतसर से अलप्पुझा और शिलांग से सूरत तक के घरेलू व्यंजन। सर्विंग बदलें, सामग्री किराना ऐप में भेजें, और क़दम-दर-क़दम पकाएँ।'],
        'saved.title' => ['Your saved recipes', 'आपके सहेजे व्यंजन'],
        'saved.lede' => ['Dishes you hearted, kept on this device.', 'जिन व्यंजनों को आपने पसंद किया, इसी डिवाइस पर।'],
        'saved.empty' => ['No saved recipes yet', 'अभी कोई व्यंजन सहेजा नहीं'],
        'saved.emptytext' => ['Tap the heart on any recipe to keep it here, ready to read offline.', 'किसी भी व्यंजन पर दिल दबाएँ, वह यहाँ रहेगा और ऑफ़लाइन भी खुलेगा।'],
        'search.label' => ['Search recipes or ingredients', 'व्यंजन या सामग्री खोजें'],
        'search.ph' => ['Paneer, dosa, biryani…', 'पनीर, डोसा, बिरयानी…'],
        'search.btn' => ['Search', 'खोजें'],
        'region.all' => ['All India', 'पूरा भारत'],
        'region.North' => ['North', 'उत्तर'],
        'region.South' => ['South', 'दक्षिण'],
        'region.East' => ['East', 'पूर्व'],
        'region.West' => ['West', 'पश्चिम'],
        'region.North-East' => ['North-East', 'पूर्वोत्तर'],
        'filters' => ['Filters', 'फ़िल्टर'],
        'filters.on' => ['on', 'चालू'],
        'f.region' => ['Region', 'क्षेत्र'],
        'f.cuisine' => ['Cuisine', 'व्यंजन शैली'],
        'f.diet' => ['Veg / non-veg', 'शाकाहारी / मांसाहारी'],
        'f.category' => ['Course', 'प्रकार'],
        'f.time' => ['Total time', 'कुल समय'],
        'f.tag' => ['Diet or festival', 'आहार या त्योहार'],
        'f.spice' => ['Spice', 'तीखापन'],
        'f.any' => ['Any', 'कोई भी'],
        'f.apply' => ['Apply', 'लागू करें'],
        'f.clear' => ['Clear all', 'सब हटाएँ'],
        'results.one' => ['recipe', 'व्यंजन'],
        'results.many' => ['recipes', 'व्यंजन'],
        'results.match' => ['match', 'मिले'],
        'empty.title' => ['Nothing in the pot', 'बर्तन ख़ाली है'],
        'empty.text' => ['No recipe matches those filters. Try a broader search, or clear the filters.', 'इन फ़िल्टर से कोई व्यंजन नहीं मिला। खोज बदलें या फ़िल्टर हटाएँ।'],
        'empty.all' => ['Show all recipes', 'सभी व्यंजन देखें'],
        'serves' => ['Serves', 'कितने लोग'],
        'serves.n' => ['Serves {1}', '{1} लोगों के लिए'],
        // recipe page
        'r.all' => ['All recipes', 'सभी व्यंजन'],
        'r.prep' => ['Prep', 'तैयारी'],
        'r.cook' => ['Cook', 'पकाना'],
        'r.total' => ['Total', 'कुल'],
        'r.nocook' => ['No cooking', 'पकाना नहीं'],
        'r.passive' => ['Soak / rest', 'भिगोना / रखना'],
        'r.planahead' => ['Plan ahead', 'पहले से तैयारी'],
        'r.about' => ['About {1}', 'लगभग {1}'],
        'r.day' => ['Day', 'दिन'],
        'r.meal' => ['Meal', 'भोजन'],
        'r.add' => ['Add', 'जोड़ें'],
        'r.openplanner' => ['Open planner', 'योजना खोलें'],
        'u.min' => ['min', 'मिनट'],
        'r.start' => ['Start cooking', 'पकाना शुरू करें'],
        'r.save' => ['Save', 'सहेजें'],
        'r.plan' => ['Add to planner', 'योजना में जोड़ें'],
        'r.print' => ['Print card', 'कार्ड प्रिंट करें'],
        'r.ahead' => ['Plan ahead.', 'पहले से तैयारी।'],
        'r.ingredients' => ['Ingredients', 'सामग्री'],
        'r.servings' => ['servings', 'सर्विंग'],
        'r.tick' => ['Tick what you already have. Tap “List” for what to buy, or add the rest in one go.', 'जो पहले से है उस पर टिक करें। जो ख़रीदना है उस पर “सूची” दबाएँ, या बाक़ी सब एक साथ जोड़ें।'],
        'r.have' => ['I have it', 'मेरे पास है'],
        'r.list' => ['List', 'सूची'],
        'r.onlist' => ['On list', 'सूची में'],
        'r.tolist' => ['Add to shopping list', 'ख़रीदारी सूची में जोड़ें'],
        'r.addall' => ['Add the rest to list', 'बाक़ी सब सूची में जोड़ें'],
        'r.openlist' => ['Open list', 'सूची खोलें'],
        'r.buy' => ['Buy', 'ख़रीदें'],
        'r.method' => ['Method', 'विधि'],
        'r.serve' => ['To serve', 'परोसने के लिए'],
        'r.cookstep' => ['Cook this step by step', 'क़दम-दर-क़दम पकाएँ'],
        'r.nutrition' => ['Nutrition per serving', 'प्रति सर्विंग पोषण'],
        'r.approx' => ['Approximate', 'अनुमानित'],
        'r.kcal' => ['Energy', 'ऊर्जा'],
        'r.protein' => ['Protein', 'प्रोटीन'],
        'r.carbs' => ['Carbs', 'कार्ब्स'],
        'r.fat' => ['Fat', 'वसा'],
        'r.subs' => ['Swaps & tips', 'बदलाव और सुझाव'],
        'r.similar' => ['You might also cook', 'ये भी बना सकते हैं'],
        'r.reviews' => ['Reviews', 'समीक्षाएँ'],
        'r.noreviews' => ['No reviews yet. Cooked it? Be the first to say how it went.', 'अभी कोई समीक्षा नहीं। बनाया है? सबसे पहले बताइए।'],
        'r.writereview' => ['Write a review', 'समीक्षा लिखें'],
        'r.yourname' => ['Your name', 'आपका नाम'],
        'r.rating' => ['Your rating', 'आपकी रेटिंग'],
        'r.review' => ['How did it turn out?', 'कैसा बना?'],
        'r.send' => ['Send review', 'समीक्षा भेजें'],
        'r.moderated' => ['Reviews appear after a quick check by the kitchen office.', 'समीक्षाएँ रसोई दफ़्तर की जाँच के बाद दिखती हैं।'],
        'spice.0' => ['No heat', 'बिना तीखा'],
        'spice.1' => ['Mild', 'हल्का तीखा'],
        'spice.2' => ['Medium', 'मध्यम तीखा'],
        'spice.3' => ['Hot', 'बहुत तीखा'],
        // pantry
        'p.title' => ['What can I cook?', 'मैं क्या बना सकता हूँ?'],
        'p.lede' => ['Pick what is in your kitchen. Recipes are ranked by how much of each one you already have, with the missing items one tap from your grocery app.', 'अपनी रसोई में मौजूद चीज़ें चुनें। व्यंजन इस हिसाब से दिखेंगे कि आपके पास कितना सामान है, और जो कम है वह एक टैप में मँगवाएँ।'],
        'p.add' => ['Add an ingredient', 'सामग्री जोड़ें'],
        'p.addph' => ['Type: paneer, rice, curd…', 'लिखें: पनीर, चावल, दही…'],
        'p.addbtn' => ['Add', 'जोड़ें'],
        'p.common' => ['Common in Indian kitchens', 'भारतीय रसोई में आम'],
        'p.basics' => ['I have the basics (salt, sugar, oil, ghee, water, turmeric, chilli powder, cumin, mustard seeds, hing, coriander powder, garam masala, ginger-garlic paste, green chillies)', 'बुनियादी चीज़ें हैं (नमक, चीनी, तेल, घी, पानी, हल्दी, मिर्च पाउडर, जीरा, राई, हींग, धनिया पाउडर, गरम मसाला, अदरक-लहसुन पेस्ट, हरी मिर्च)'],
        'p.have' => ['You have', 'आपके पास'],
        'p.clear' => ['Clear', 'हटाएँ'],
        'p.veg' => ['Vegetarian only', 'केवल शाकाहारी'],
        'p.ready' => ['{1} recipes ready to match. Pick a few ingredients to start.', '{1} व्यंजन मिलान के लिए तैयार। शुरू करने के लिए कुछ सामग्री चुनें।'],
        'p.count1' => ['1 recipe uses what you have', '1 व्यंजन में आपका सामान लगता है'],
        'p.count' => ['{1} recipes use what you have', '{1} व्यंजनों में आपका सामान लगता है'],
        'p.none' => ['No recipe uses those yet. Add a few more ingredients.', 'इनसे अभी कोई व्यंजन नहीं बनता। कुछ और सामग्री जोड़ें।'],
        'p.missing' => ['Missing {1}:', '{1} चीज़ें कम:'],
        'p.addmissing' => ['Add missing to list', 'कम चीज़ें सूची में जोड़ें'],
        'p.added' => ['{1} items added for {2}', '{2} के लिए {1} चीज़ें जोड़ीं'],
        'p.all' => ['You have everything. Time to cook!', 'सब कुछ है। पकाइए!'],
        'p.pct' => ['{1} percent of ingredients in your pantry', 'आपके पास {1} प्रतिशत सामग्री है'],
        'p.unknown' => ['No recipe uses “{1}” yet', '“{1}” किसी व्यंजन में नहीं'],
        'p.loadfail' => ['Could not load the recipes. Check your connection and reload.', 'व्यंजन लोड नहीं हुए। इंटरनेट देखें और पेज फिर खोलें।'],
        'p.loading' => ['Loading recipes…', 'व्यंजन लोड हो रहे हैं…'],
        'p.matching' => ['Matching recipes', 'मिलते व्यंजन'],
        'p.remove' => ['Remove {1}', '{1} हटाएँ'],
        'diet.vegshort' => ['veg', 'शाकाहारी'],
        'diet.nonvegshort' => ['non-veg', 'मांसाहारी'],
        // planner
        'pl.title' => ['Plan the week', 'हफ़्ते की योजना'],
        'pl.lede' => ['Put a recipe on each day and meal, then turn the whole week into one merged shopping list. Your plan stays on this device.', 'हर दिन और भोजन के लिए व्यंजन चुनें, फिर पूरे हफ़्ते की एक सूची बनाएँ। योजना इसी डिवाइस पर रहती है।'],
        'pl.makelist' => ['Make shopping list', 'ख़रीदारी सूची बनाएँ'],
        'pl.clear' => ['Clear week', 'हफ़्ता साफ़ करें'],
        'pl.empty' => ['Nothing planned yet', 'अभी कुछ तय नहीं'],
        'pl.hint' => ['Nothing planned yet. Type a dish into any meal, or use “Add to planner” on a recipe.', 'अभी कुछ तय नहीं। किसी भी भोजन में व्यंजन लिखें, या किसी व्यंजन पर “योजना में जोड़ें” दबाएँ।'],
        'pl.count1' => ['1 dish planned this week', 'इस हफ़्ते 1 व्यंजन तय'],
        'pl.count' => ['{1} dishes planned this week', 'इस हफ़्ते {1} व्यंजन तय'],
        'pl.dish' => ['+ dish', '+ व्यंजन'],
        'pl.adddish' => ['Add a dish for {1}, {2}', '{2}, {1} के लिए व्यंजन जोड़ें'],
        'pl.pick' => ['Pick a dish from the suggestions', 'सुझावों में से व्यंजन चुनें'],
        'pl.servings' => ['Servings of {1}', '{1} की सर्विंग'],
        'pl.serv' => ['Servings', 'सर्विंग'],
        'pl.remove' => ['Remove {1}', '{1} हटाएँ'],
        'pl.confirm' => ['Clear the whole week?', 'पूरा हफ़्ता साफ़ करें?'],
        'pl.loadfail' => ['Could not load the recipes. Check your connection and reload.', 'व्यंजन लोड नहीं हुए। इंटरनेट देखें और पेज फिर खोलें।'],
        'pl.loading' => ['Loading recipes…', 'व्यंजन लोड हो रहे हैं…'],
        'meal.breakfast' => ['Breakfast', 'नाश्ता'],
        'meal.lunch' => ['Lunch', 'दोपहर का खाना'],
        'meal.dinner' => ['Dinner', 'रात का खाना'],
        // list
        'l.title' => ['Shopping list', 'ख़रीदारी सूची'],
        'l.lede' => ['Everything you ticked, with matching items merged. Tap a store to search it there.', 'जो भी आपने चुना, एक जैसी चीज़ें मिलाकर। दुकान पर टैप करके वहाँ खोजें।'],
        'l.share' => ['Share on WhatsApp', 'व्हाट्सऐप पर भेजें'],
        'l.print' => ['Print', 'प्रिंट'],
        'l.summary' => ['{1} items · {2} in the basket', '{1} चीज़ें · {2} टोकरी में'],
        'l.for' => ['for {1}', '{1} के लिए'],
        'l.asneeded' => ['as needed', 'ज़रूरत भर'],
        'l.recipes' => ['Recipes on this list', 'इस सूची के व्यंजन'],
        'l.serves' => ['serves {1}', '{1} लोगों के लिए'],
        'l.meals' => ['{1} meals', '{1} बार'],
        'l.clear' => ['Clear the whole list', 'पूरी सूची साफ़ करें'],
        'l.confirm' => ['Clear every item from your shopping list?', 'ख़रीदारी सूची की सारी चीज़ें हटा दें?'],
        'l.got' => ['In the basket', 'टोकरी में'],
        'l.empty' => ['Your list is empty', 'आपकी सूची ख़ाली है'],
        'l.emptytext' => ['Open a recipe and tap “List” on what you need, or add the rest of a recipe at once.', 'कोई व्यंजन खोलें और जो चाहिए उस पर “सूची” दबाएँ, या बाक़ी सब एक साथ जोड़ें।'],
        'l.browse' => ['Browse recipes', 'व्यंजन देखें'],
        'l.plan' => ['Plan the week', 'हफ़्ते की योजना'],
        'buy.aria' => ['Buy {1} online', '{1} ऑनलाइन ख़रीदें'],
        'x.remove' => ['Remove {1}', '{1} हटाएँ'],
        'x.removelist' => ['Remove {1} from list', '{1} सूची से हटाएँ'],
        'toast.added' => ['Added {1} ingredients for {2} servings', '{2} सर्विंग के लिए {1} चीज़ें जोड़ीं'],
        'toast.removed' => ['{1} removed from your list', '{1} सूची से हटाया'],
        'toast.onlist' => ['{1} added to your list', '{1} सूची में जोड़ा'],
        'toast.gone' => ['{1} removed', '{1} हटाया'],
        'toast.cleared' => ['List cleared', 'सूची साफ़'],
        'toast.saved' => ['Saved to your recipes', 'आपके व्यंजनों में सहेजा'],
        'toast.unsaved' => ['Removed from saved', 'सहेजे से हटाया'],
        'toast.planned' => ['{1} → {2}, {3}', '{1} → {2}, {3}'],
        'save.on' => ['Saved', 'सहेजा'],
        'save.off' => ['Save', 'सहेजें'],
        // cook mode
        'c.leave' => ['Leave cook mode', 'कुकिंग मोड से बाहर'],
        'c.ready' => ['Get ready', 'तैयारी'],
        'c.readyh' => ['Get everything ready', 'सब सामान तैयार करें'],
        'c.step' => ['Step {1} of {2}', 'क़दम {1} / {2}'],
        'c.stepn' => ['Step', 'क़दम'],
        'c.of' => ['of', '/'],
        'c.finished' => ['Finished', 'तैयार'],
        'c.start' => ['Start cooking', 'पकाना शुरू करें'],
        'c.next' => ['Next step', 'अगला क़दम'],
        'c.finish' => ['Finish', 'पूरा करें'],
        'c.back' => ['Back', 'पीछे'],
        'c.steps' => ['Steps', 'क़दम'],
        'c.progress' => ['Recipe progress', 'व्यंजन की प्रगति'],
        'c.tstart' => ['Start timer', 'टाइमर शुरू करें'],
        'c.tpause' => ['Pause', 'रोकें'],
        'c.tresume' => ['Resume', 'जारी रखें'],
        'c.treset' => ['Reset', 'फिर से'],
        'c.tdone' => ["Time's up. Check the pan.", 'समय पूरा। बर्तन देखें।'],
        'c.tstarted' => ['Step {1} timer started: {2}', 'क़दम {1} का टाइमर शुरू: {2}'],
        'c.tpaused' => ['Step {1} timer paused at {2}', 'क़दम {1} का टाइमर {2} पर रुका'],
        'c.tfinished' => ['Step {1} timer is done', 'क़दम {1} का टाइमर पूरा'],
        'c.taway' => ['Step {1} timer finished while you were away', 'क़दम {1} का टाइमर आपके दूर रहते पूरा हुआ'],
        'c.pill' => ['Step {1} · {2}', 'क़दम {1} · {2}'],
        'c.goto' => ['Go to step {1} (timer {2})', 'क़दम {1} पर जाएँ (टाइमर {2})'],
        'c.notify' => ['Rasoi timer', 'रसोई टाइमर'],
        'c.done' => ['Finished! Your {1} is ready.', 'तैयार! आपका {1} बन गया।'],
        'c.plating' => ['Plating & serving', 'परोसने का तरीका'],
        'c.backrecipe' => ['Back to recipe', 'व्यंजन पर लौटें'],
        'c.nextdish' => ['Find the next dish', 'अगला व्यंजन खोजें'],
        'offline.title' => ['You are offline', 'आप ऑफ़लाइन हैं'],
        'offline.text' => ['This page has not been saved on this device yet. Recipes you have opened before still work, as do your list and planner.', 'यह पेज अभी इस डिवाइस पर सहेजा नहीं गया है। पहले खोले गए व्यंजन, आपकी सूची और योजना काम करेंगे।'],
    ];
    foreach (CATEGORIES as $k => $v) {
        $d['cat.' . $k] = [$v, ['main' => 'मुख्य व्यंजन और करी', 'rice' => 'चावल और बिरयानी', 'breakfast' => 'नाश्ता', 'bread' => 'रोटियाँ',
            'street' => 'स्ट्रीट फ़ूड', 'snack' => 'स्नैक्स', 'side' => 'चटनी और साइड', 'sweet' => 'मिठाइयाँ', 'drink' => 'पेय'][$k] ?? $v];
    }
    foreach (TAGS as $k => $v) {
        $d['tag.' . $k] = [$v, ['vegan' => 'वीगन', 'jain' => 'जैन', 'no-onion-garlic' => 'बिना प्याज़-लहसुन', 'gluten-free' => 'ग्लूटेन-फ़्री',
            'navratri' => 'नवरात्रि व्रत', 'diwali' => 'दिवाली', 'holi' => 'होली', 'eid' => 'ईद', 'durga-puja' => 'दुर्गा पूजा', 'onam' => 'ओणम',
            'pongal' => 'पोंगल', 'ganesh-chaturthi' => 'गणेश चतुर्थी', 'christmas' => 'क्रिसमस'][$k] ?? $v];
    }
    $d['diet.veg'] = ['Vegetarian', 'शाकाहारी'];
    $d['diet.non-veg'] = ['Non-vegetarian', 'मांसाहारी'];
    foreach (TIME_BUCKETS as $k => $v) {
        $d['time.' . $k] = [$v, ['30' => '30 मिनट से कम', '60' => '1 घंटे से कम', '120' => '2 घंटे से कम'][$k] ?? $v];
    }
    $days = [['Mon', 'सोम'], ['Tue', 'मंगल'], ['Wed', 'बुध'], ['Thu', 'गुरु'], ['Fri', 'शुक्र'], ['Sat', 'शनि'], ['Sun', 'रवि']];
    foreach ($days as $n => $pair) {
        $d['day.' . $n] = $pair;
    }
    return $d;
}

/** Plain string in one language (for attributes, titles, JSON). */
function tr(string $key, string $lang = 'en'): string
{
    $p = i18n_dict()[$key] ?? [$key, $key];
    return $lang === 'hi' ? $p[1] : $p[0];
}

/** Both languages as sibling spans; CSS shows the active one. */
function bi(string $en, ?string $hi): string
{
    if ($hi === null || $hi === '' || $hi === $en) {
        return e_text($en);
    }
    return '<span data-l="en">' . e_text($en) . '</span><span data-l="hi" lang="hi">' . e_text($hi) . '</span>';
}

function t(string $key): string
{
    $p = i18n_dict()[$key] ?? [$key, null];
    return bi($p[0], $p[1]);
}

/** placeholder / aria-label in both languages; lang.js swaps the live attribute. */
function t_attr(string $attr, string $key): string
{
    return $attr . '="' . e(tr($key)) . '" data-' . $attr . '-en="' . e(tr($key)) . '" data-' . $attr . '-hi="' . e(tr($key, 'hi')) . '"';
}

/** Dictionary subset for page scripts: {key: [en, hi]}. */
function i18n_json(array $prefixes): string
{
    $out = [];
    foreach (i18n_dict() as $k => $v) {
        foreach ($prefixes as $p) {
            if (str_starts_with($k, $p)) {
                $out[$k] = $v;
            }
        }
    }
    return json_encode($out, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE);
}
