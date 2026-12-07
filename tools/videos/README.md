# Recipe video curation (v3.6)

Builds `tools/videos.json` (see `docs/VIDEOS.md`). Run from this folder, each step repeatable (results are cached in
this folder's `*_cache.json`, which are not committed):

    python3 fetch.py    # YouTube search pages for "<dish> recipe in hindi" and "<dish> recipe" (ytInitialData)
    python3 pick.py     # best Hindi + English candidate per dish: dish-name match, 60 s–45 min, no shorts/compilations/vlogs,
                        # no meat the recipe does not use, known Indian cooking channels preferred
    python3 verify.py   # YouTube oEmbed for every picked id (title + channel) and the youtube-nocookie embed page
    python3 final.py    # re-checks the oEmbed title, writes ../videos.json with verified_at, prints coverage
