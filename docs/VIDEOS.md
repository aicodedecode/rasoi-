# Recipe videos (v3.6)

Each recipe page has a **Watch video / वीडियो देखें** button. Nothing from YouTube loads until it is tapped: no iframe,
no thumbnail, no script, no request (checked in `tests/v360.browser.test.js`, V1). The tap opens a sheet and only then
creates a lazy `<iframe src="https://www.youtube-nocookie.com/embed/<id>">` (privacy-enhanced mode, no autoplay: the
poster shows and the video streams when play is pressed). Hindi pages show the Hindi video first, English pages the
English one; a chip switches between them. **Open in YouTube** and **More videos on YouTube** links sit under the
player. Android back (a `CloseWatcher`), Esc, the close button or a tap on the backdrop closes the sheet and removes
the iframe, which stops the video.

A dish without a checked video shows **Search on YouTube** (`https://www.youtube.com/results?search_query=<dish>+recipe`,
new tab) instead. Profile → **Recipe videos** → *Hide it* removes the button everywhere (applied before first paint by
`assets/js/lang.js`).

Security: the page CSP adds only `frame-src https://www.youtube-nocookie.com` (no `img-src` change, no thumbnails).
Recipe pages are not cross-origin isolated (the service worker adds COOP/COEP to `/scan/` only), so the player works;
`/scan/` stays isolated. The service worker ignores every cross-origin request, so YouTube is never cached.

## Data: `tools/videos.json`

`{ "videos": { "<slug>": [ { "id", "lang", "channel", "title", "secs", "verified_at" } ] } }`, Hindi first.

How the videos were chosen (scripts in `tools/videos/`, 2026-12-07):

1. YouTube search pages for "<dish> recipe in hindi" and "<dish> recipe" (`ytInitialData`, videos only).
2. A candidate must name the dish (⅔ of the dish-name words, an alternate name in brackets, or the Hindi title; very
   short names like "Zan" or "Bai" also need the cuisine or state), last 60 s–45 min, and not be a short, compilation,
   "N recipes", vlog, review, street-food tour, a script other than Latin/Devanagari, or show a meat the recipe does not
   use (never beef).
3. Hindi: well-known Hindi cooking channels first (Nisha Madhulika, Kabita's Kitchen, Chef Ranveer Brar, Cook with
   Parul, Your Food Lab, Sanjeev Kapoor Khazana, Kunal Kapur, Hebbars Kitchen Hindi…), else a video whose title is in
   Hindi. English: Hebbars Kitchen, Get Curried, Bong Eats, Rajshri Food, Cookd, Kanak's Kitchen, HomeCookingShow…
   Regional-language channels (Bengali, Tamil, Telugu, Marathi, Gujarati, Kannada, Odia) only when nothing else fits.
4. Every id was checked with YouTube oEmbed (embeddable, title and channel match the search result, then the dish
   check again on the full title); 10 failed and were dropped.

Coverage (302 recipes): **262 with a Hindi video, 289 with an English video, 1 with only a regional-language video
(Idli, Tamil), 3 with none** (Tamatar Dal Shorba, Besan Chilla with Vegetables, Hariyali Grilled Fish: they show
Search on YouTube). Language labels come from the channel (or a Hindi title), not from listening to each video, and
videos can be removed by their owners: re-run the scripts now and then (`verified_at` says when each was checked).
