# D28 Ground Truth Metrics — Zero Neural experimental candidate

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