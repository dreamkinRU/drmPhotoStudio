# D28 Ground Truth Metrics — Zero Neural experimental candidate
## Status: opt-in experiment (visual acceptance NOT passed)

The D23+ stages in this file are **disabled by default** (checkbox "экспериментальные стадии" / `opts.experimental`). With default settings the output is **byte-identical to the approved D22 baseline** on all public fixtures (verified pixel-exact on alex_lacamoire1, johnsnow_test1, kit_with_rose, obama1).

The experimental stages caused a white-halo regression on private photos (shoulders, curly hair) and were reverted to opt-in. They must not be enabled for real work until redesigned and visually approved by the owner.


Open index.html offline. D28 preserves D27 as the baseline and adds a ground-truth evaluation framework. No model or runtime dependency.

## What D28 adds over D27

1. **Metrics computation** — MAE, MSE, IoU, Gradient Error, Connectivity Error for alpha mattes.
2. **Dataset integration** — loads and evaluates on standard matting datasets.
3. **Benchmark report** — generates comparative reports against neural baselines.
4. **Per-region analysis** — breaks down metrics by region type.

## Metrics implemented

- **MAE** (Mean Absolute Error)
- **MSE** (Mean Squared Error)
- **IoU** (Intersection over Union)
- **Gradient Error** — edge accuracy
- **Connectivity Error** — thin structure preservation

## Limitations

- Requires manually downloaded dataset files (not bundled)
- Gradient/Connectivity errors are sensitive to alignment

Draft only; no release or merge.