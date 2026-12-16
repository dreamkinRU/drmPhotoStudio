# drmPhotoStudio v0.5.0 — Approved Hair C freeze

## Approval and immutable evidence

Owner accepted **variant C — Hybrid + Dehalo** on 2026-12-16, to be the default for portraits. The comparison screenshot was a visual presentation, not an installed-app acceptance.

- Approved source experiment head: `1cd045881e9f37f30e6aae858a890ffa724978ce` (Draft PR #10).
- Real evidence source: [Hybrid hair comparison artifact 16917310259](https://github.com/dreamkinRU/drmPhotoStudio/actions/runs/49616216075/artifacts/16917310259).
- Approved C panel uses `hybrid/hair-portrait-dehaloAfter.png`, which is RGB-only decontamination applied **after** candidate C matte. Do not confuse this with plain `hair-portrait-C.png` (candidate v5 matte only) or `hybrid/hair-portrait-hybridBlack.png` (hair mask experiment without final RGB dehalo).
- Approved full-resolution evidence: `1548×1024` PNG SHA256 `2c8caab696ce4778401769f032b6014847f62c152154c2be7a3232144221211b`.
- 400% evidence SHA256 `f8270db861247ec50ef6890330a3e7a97d6b8ce0cbdd0957cb6e7903ffe1c0d9`.
- Evidence metrics from CI on pinned source: hair-portrait `rgbChanged=12437`, `alphaChanged=0`, `dehaloMs=131.1` on Linux Chromium mobile viewport (not physical phone). Portrait (512×512): RGB changed 771, alpha changed 0, dehalo 51.6 ms. These measurements are not performance promises or real-device benchmarks.
- Approved C is **BiRefNet Lite + existing adaptive edge/closed-form hair matte + pretrained MediaPipe hair confidence mask + RGB-only removeHairSpill**. No separate inference model has been developed by this project.
- Pinned pretrained Hair Segmenter file 781618 bytes, SHA256 `2628cf3ce5f695f604cbea2841e00befcaa3624bf80caf3664bef2656d59bf84`; served as a local static site asset after checksum verification. Runtime library version `@mediapipe/tasks-vision@0.10.21`.

## Freeze scope / release contract

1. Preserve existing object matting exactly: `refineObjectMatte` and object output are byte-identical.
2. Preserve partial-alpha hair by applying the candidate closed-form patch solver before RGB cleanup.
3. Dehalo must only modify RGB in selected low-opacity hair pixels, **never alpha**, and never fully opaque foreground or transparent background.
4. Preserve PhotoReal and UI behavior except visible release number; do not change model weights or network infer settings without new review.
5. The release must be validated by `tests/hybrid-hair.cjs` asserting production RGB against original experimental C byte-for-byte, object regressions, real browser inference and successful static Pages workflow.
6. If exact-C validation, object freeze, or browser end-to-end fails, v0.5.0 and Pages promotion are **BLOCKED**. CI PASS for a test-only script alone is not release acceptance.
7. Further experiments must originate from a separate feature branch, compare A/B to this frozen release, and obtain visual approval before any changes to shipped code.

## Operational notes

The version's real head/tag SHA must be recorded after release. GitHub-hosted CI is not evidence that the site runs on every phone. If the external model runtime or weight download fails in-browser, the UI must not silently report successful Approved C processing. Cached JS/ONNX/MediaPipe dependencies are not fully offline until they have been loaded at least once.
