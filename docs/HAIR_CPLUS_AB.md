# Hair C+ isolated A/B comparison (NOT RELEASED)

- Baseline immutable release: [v0.5.0](https://github.com/dreamkinRU/drmPhotoStudio/releases/tag/v0.5.0), commit `94785112350f10af3ff954fdeae66b8626bbbfec`.
- Branch: `experiment/hair-after-v050`. Production `applyApprovedHairRgb`, `index.html`, `closed-form-hair.mjs`, `matte-refinement.mjs`, PhotoReal, and model unchanged.
- Candidate: `applyExperimentalHairRgb` in `hair-dehalo.mjs`, **not wired into site**. First runs approved C exactly. Only for partial-alpha pixels with hair segmentation confidence, seeks a reliable local dark-hair foreground and light background, applies conservative color recovery along a validated bright spill axis. Never modifies alpha, fully opaque foreground, fully transparent background or areas outside hair confidence threshold.
- Rejects uncertain anchors, weak local luminance contrast and non-axis-aligned RGB changes. Includes stronger exclusion of high-alpha/high-confidence hair centerlines (Strand Protection).
- No new network, model, UI or deployed changes. RGB restoration is an experimental proposal, not a visual PASS.
- Reproducible real A/B: GitHub workflow `Hybrid hair browser experiment` runs actual ONNX output + MediaPipe segmenter on **identical pinned** portrait and hair portrait, writes `hybrid/<name>-dehaloAfter.png` (approved C) and `hybrid/<name>-plusBlack.png` (C+), transparent PNG and aligned `-dehaloAfter400.png` / `-plus400.png` 4x crops. `hybrid/metrics.json` reports `plusMetrics.vsApprovedRgbChanged`, alpha/opaque/background/outside hair differences and time (Chromium mobile viewport on GitHub Actions runner, not physical phone).
- This branch must not merge or publish into `main` without the owner's explicit visual approval of actual PNGs and 400% details.

## Owner approval — 2026-12-16
Owner explicitly approved the visual experiment at 97621bd7d0ec170b5ab230317f3310ecfd2a72f4 and requested release. Candidate v0.5.1 connects the exact approved helper without changing its algorithm. Prior experimental-only statements describe the original experiment. Release requires fresh product CI. Physical device acceptance not run.
