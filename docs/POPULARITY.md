# Popular-first order

The catalogue opens with the dishes most people in India cook and look for: Butter Chicken, Paneer Butter Masala, Hyderabadi Biryani, Dal Makhani, Masala Dosa, Chole, Rajma, Aloo Paratha, Idli, Poha… An A–Z list was opening on Aam Panna and Adai.

## What the score is

`tools/popularity.json` gives each recipe slug a score from 0 to 100. **It is an editorial estimate, not measured data.** No search, traffic or sales numbers were used, and the file says so in its `_basis` field. The scores are a judgement of how commonly a dish is cooked at home and asked for across India, as a cook or food editor would rank them.

How the scores were set:

- **95–100:** the national classics that almost every Indian kitchen or restaurant menu has (butter chicken, paneer butter masala, biryani, dal makhani, masala dosa, chole, rajma).
- **80–94:** everyday staples cooked across several regions (aloo paratha, idli, poha, palak paneer, aloo gobi, sambar, rava upma, jeera rice, khaman dhokla, anda bhurji, misal pav).
- **50–79:** well-known regional favourites and festival dishes (ven pongal, appam, ukadiche modak, avial, sakkarai pongal).
- **45–49:** known but less often cooked dishes (patra, thalipeeth, thekua, sattu paratha, pinni).
- **40 (the default):** everything not listed, mostly regional and specialist recipes. 148 of the 302 recipes have no entry and score 40.

Current spread of the 154 listed scores: 100 (1), 90s (17), 80s (31), 70s (30), 60s (30), 50s (30), 40s (15).

## Where it is used

- **Default order** of the catalogue: score, high to low, then A–Z (`catalogue_sort()` in `includes/repo.php`). The static home page ships its first 24 cards in this order.
- **Sort control:** Popular (default), A–Z, Quickest, Highest protein, in English and Hindi (लोकप्रिय…). The choice goes in the URL (`?sort=az`) so links and the back button keep it.
- **Search ties:** results still rank by relevance first (`search_rank`). When two recipes score the same for the query, the more popular one comes first.
- **Profile region:** with a home region set in the profile, popular dishes from that region come first.
- **Kitchen "Use soon"** recipe suggestions: most of your expiring items used first, then popularity.
- Each recipe's score ships as `pop` in `api/recipes.json` and the catalogue data.

## How to change it

1. Edit `tools/popularity.json`: `"slug": score` under `scores`. A slug you leave out scores 40. Unknown slugs are ignored.
2. Rebuild: `php tools/build_static.php`.
3. Check: `node tests/v34.test.js` (every recipe has a 0–100 score; the classics lead) and `node tests/v34.browser.test.js static /rasoi- popular` (Butter Chicken first, the first 24 cards are the 24 most popular, search ties break by popularity).
4. Commit `tools/popularity.json` with the rebuilt site.

If real usage data is collected later (for example anonymous, opt-in recipe-open counts), it can replace these scores without any other code change, because everything reads the same file.
