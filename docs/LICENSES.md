# Open-source licenses and product naming (v3.4.1)

## What the UI says
The optional on-device AI is presented with neutral product names only, in English and Hindi:
**On-device AI / ऑन-डिवाइस AI**, **Smart Scan / स्मार्ट स्कैन**, **Voice cook mode / आवाज़ से कुकिंग**,
**Phone voice (offline) / फ़ोन की आवाज़ (ऑफ़लाइन)**, and on `/ai/` **Scan model (~23 MB)** and **Voice model (~18 MB)**.
No page, toast, error message, page title, meta tag, aria-label, alt text or the manifest names the runtime vendor or
the models. Worker/runtime errors are never shown raw (they contain file and function names): `RasoiAI.userError()`
in `assets/js/ai-core.js` maps them to the `ai.err.*` strings (network, checksum, memory, storage, runtime, input,
generic). `tests/brand.test.js` checks the i18n tables, every built page and the rendered DOM in both languages.

Code identifiers, file paths (`assets/vendor/cactus/4.0.0/`, `mirage.cact`, `whistle.cact`), the Cache Storage name
(`cactus-models-4.0.0`), model URLs and SHA-256 pins are unchanged on purpose: renaming them would break saved models
and the pinned downloads.

## What is kept, and why
- `assets/vendor/cactus/4.0.0/LICENSE` and `NOTICE` stay in the repo and in the static build. The runtime
  (`cactus.js`, `cactus.wasm`) is Apache-2.0 and redistributed unmodified; Apache 2.0 §4(a) requires a copy of the
  licence and §4(d) requires the NOTICE to be passed on. Neither requires branding in the product UI.
- The two models are Apache-2.0 too (recorded in that NOTICE with repository, revision and SHA-256). They are not
  redistributed: the visitor's browser downloads them only after turning the feature on.
- `/licenses/` ("Open-source licenses" / "खुला स्रोत लाइसेंस", linked from every footer, from `/ai/` and from
  `/credits/`) prints the NOTICE and the full Apache-2.0 text as plain text, plus the font licence line. Required notices
  only, no promotion. It is `noindex`.
- `/credits/` keeps every recipe-photo credit (author, licence, source): those are required by the CC BY / BY-SA
  licences of the photos and are not AI credits. Its former on-device AI section was removed.
