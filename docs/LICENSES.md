# Open-source licenses and product naming (v3.4.1, Smart Scan engine v3.5.0)

## What the UI says
The optional on-device AI is presented with neutral product names only, in English and Hindi:
**On-device AI / ऑन-डिवाइस AI**, **Smart Scan / स्मार्ट स्कैन**, **Voice cook mode / आवाज़ से कुकिंग**,
**Phone voice (offline) / फ़ोन की आवाज़ (ऑफ़लाइन)**, and on `/ai/` **Scan model (~86 MB)** and **Voice model (~18 MB)**
(v3.5; the pre-v3.5 scan model shows as **Old scan model (no longer used)** with a Delete button while it is still saved).
No page, toast, error message, page title, meta tag, aria-label, alt text or the manifest names the runtime vendor or
the models. Worker/runtime errors are never shown raw (they contain file and function names): `RasoiAI.userError()`
in `assets/js/ai-core.js` maps them to the `ai.err.*` strings (network, checksum, memory, storage, runtime, input,
generic). `tests/brand.test.js` checks the i18n tables, every built page and the rendered DOM in both languages. Since v3.5 it
also rejects the Smart Scan engine's names (the runtime, the model family and its makers, the exporter, the JS
library family: ONNX, CLIP, OpenAI, Apple as a company, Xenova, transformers, Microsoft) outside the licence blocks.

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

## Smart Scan engine (v3.5.0)
| Part | What | Licence | How it ships |
|---|---|---|---|
| Runtime | ONNX Runtime Web 1.22.0 (`ort.webgpu.min.js`, `ort-wasm-simd-threaded.jsep.mjs` / `.wasm`), npm `onnxruntime-web@1.22.0` (published 2025-05-10, integrity `sha512-Ud/+EBo6mhuaQWt/OjaOk0iNWjXqJoeeMFr6xQEERZdIZH2OWpGzuujz7lfuOBjUa6TEE/sc4nb7Da5dNL34fg==`), unmodified | MIT (Copyright (c) Microsoft Corporation) | Vendored in `assets/vendor/ort/1.22.0/` with `LICENSE` and `ThirdPartyNotices.txt` (both taken from the official `onnxruntime==1.22.0` wheel on PyPI). The `.wasm` SHA-256 is pinned in `RasoiAI.SCAN.runtime` and checked before use. |
| Model | Image encoder of CLIP ViT-B/32 (OpenAI), ONNX export with 4-bit weights: `Xenova/clip-vit-base-patch32`, `onnx/vision_model_q4.onnx`, revision `6b7c523703ae26e39be4b03774966f8571c7f523`, SHA-256 `0769eb1d2f6f68927bbfa6e5330df4c4c3c112f89cd43eae28baafa9e6bd34b4`, 63.6 MB | MIT (Copyright (c) 2021 OpenAI) | Not redistributed: downloaded by the browser from its pinned source only after the cook turns Smart Scan on, checked, kept in Cache Storage `scan-models-v1`. |
| Vocabulary vectors | `assets/data/scan-labels.json`, made once by `tools/scan_labels.js` from the same model's text encoder (`onnx/text_model.onnx`, same revision) and `tools/scan_vocab.json` | Our own file (derived output of the MIT model) | Ships with the site (92 KB). |

Why version 1.22.0 and not the newest runtime: the runtime's GitHub repository was made private by its owner on
2026-11-17 "while we investigate malicious content" (npm, PyPI and NuGet packages stayed up). 1.22.0 was published in
May 2025, long before, and is the release the browser library ecosystem has used most; it is pinned by file checksums.
Re-check before upgrading.

Why this model: MobileCLIP (smaller and faster) was considered and rejected because its weights are licensed for
non-commercial research only (Apple ML Research Model terms). CLIP ViT-B/32 is MIT. The 8-bit export (89 MB) would
have pushed the download over ~110 MB; the 4-bit export scored the same on the fixtures.

`/licenses/` prints the runtime's MIT licence and the model's MIT licence with its source, revision and SHA-256
inside `data-license-text` blocks (the only place those names may appear) and links the runtime's third-party notices.
