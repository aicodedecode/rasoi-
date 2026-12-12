<?php
// v3.8 "simplified" labels (merged into i18n_dict()). [English, हिंदी]. Later keys override earlier ones of the same name.
// Fewer words per screen: short ledes, three-step empty states, ⋯ menus and collapsible sections.
declare(strict_types=1);

return [
    // shared
    'm.more' => ['More', 'और'],
    'm.moreof' => ['More options', 'और विकल्प'],
    'm.close' => ['Close', 'बंद करें'],
    'trust' => ['No account · No ads · Works offline', 'कोई अकाउंट नहीं · कोई विज्ञापन नहीं · बिना इंटरनेट भी चलता है'],
    'trust.label' => ['How Rasoi treats you', 'रसोई का वादा'],
    // home
    'home.lede' => ['Home-style recipes from every corner of India.', 'भारत के हर कोने के घरेलू व्यंजन।'],
    'home.entry' => ['Start here', 'यहाँ से शुरू करें'],
    'home.cook' => ['What can I cook?', 'क्या बना सकते हैं?'],
    'home.cook.sub' => ['From what you have', 'जो घर में है उससे'],
    'home.scan' => ['Scan fridge', 'फ्रिज स्कैन करें'],
    'home.scan.sub' => ['One photo', 'बस एक फ़ोटो'],
    'home.plan' => ['Plan week', 'हफ़्ता तय करें'],
    'home.plan.sub' => ['Then one list', 'फिर एक सूची'],
    'quick.more' => ['More filters', 'और फ़िल्टर'],
    'f.sort' => ['Sort', 'क्रम'],
    // recipe
    'r.aboutdish' => ['About this dish', 'इस व्यंजन के बारे में'],
    'r.aheadt' => ['Make ahead', 'पहले से तैयारी'],
    'r.subst' => ['Swaps & tips', 'बदलाव और सुझाव'],
    'r.times' => ['Time', 'समय'],
    'r.morefor' => ['More for this recipe', 'इस व्यंजन के और विकल्प'],
    'r.ingmore' => ['List or buy', 'सूची या ख़रीदें'],
    'r.ingmorefor' => ['List or buy: {1}', 'सूची या ख़रीदें: {1}'],
    'r.list' => ['Add to list', 'सूची में जोड़ें'],
    'r.onlist' => ['On your list', 'सूची में है'],
    'r.tick' => ['Tick what you have. Tap ⋯ to list or buy the rest.', 'जो है उस पर टिक करें। बाक़ी के लिए ⋯ दबाएँ।'],
    'r.buyat' => ['Buy online', 'ऑनलाइन ख़रीदें'],
    // kitchen
    'k.lede' => ['What you have at home. Cooking takes it out.', 'घर में क्या है। पकाने पर अपने आप घटता है।'],
    'k.steps' => ['How it works', 'कैसे काम करता है'],
    'k.step1' => ['Add it', 'जोड़ें'],
    'k.step1t' => ['Type, speak or scan what you bought.', 'जो ख़रीदा वह लिखें, बोलें या स्कैन करें।'],
    'k.step2' => ['Cook it', 'पकाएँ'],
    'k.step2t' => ['Tap “I cooked this” on a recipe.', 'व्यंजन पर “मैंने यह बनाया” दबाएँ।'],
    'k.step3' => ['It counts down', 'अपने आप घटता है'],
    'k.step3t' => ['Rasoi takes the ingredients out.', 'रसोई सामग्री घटा देती है।'],
    'k.howto' => ['Tips & privacy', 'सुझाव और गोपनीयता'],
    'k.addbtn' => ['Add', 'जोड़ें'],
    'k.tools' => ['Kitchen options', 'भंडार के विकल्प'],
    'k.records' => ['History & backup', 'इतिहास और बैकअप'],
    // planner
    'pl.lede' => ['Pick a dish for each meal, or let Rasoi fill the week.', 'हर भोजन के लिए व्यंजन चुनें, या रसोई से हफ़्ता भरवाएँ।'],
    'pl.tools' => ['Week options', 'हफ़्ते के विकल्प'],
    'pl.mealmore' => ['Change {1}', '{1} बदलें'],
    'pl.serv' => ['Servings', 'सर्विंग'],
    'pl.shufflet' => ['Shuffle', 'बदल दें'],
    'pl.swapt' => ['Pick another', 'दूसरा चुनें'],
    'pl.lockt' => ['Keep this', 'यही रखें'],
    'pl.removet' => ['Remove', 'हटाएँ'],
    // list / saved
    'l.lede' => ['Everything to buy, in one place.', 'जो ख़रीदना है, सब एक जगह।'],
    'saved.lede' => ['Dishes you saved, on this device.', 'आपके सहेजे व्यंजन, इसी डिवाइस पर।'],
    // health hub
    'h.how' => ['How we pick · Good to know', 'कैसे चुना · काम की बात'],
    // profile
    'pr.lede' => ['Tell Rasoi how you cook. Saved on this phone only.', 'बताइए आप कैसे पकाते हैं। सिर्फ़ इसी फ़ोन पर सहेजा जाता है।'],
    'pr.basics' => ['The basics', 'ज़रूरी बातें'],
    'pr.avoidt' => ['Foods to avoid', 'परहेज़'],
    'pr.health' => ['Taste & health', 'स्वाद और सेहत'],
    'pr.app' => ['App settings', 'ऐप सेटिंग'],
];
