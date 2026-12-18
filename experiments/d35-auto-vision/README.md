# D35 Crown Prior — isolated prior-only crown recovery

Open `index.html` offline. D35 is an experimental child of D34; D34 and the
stable product files are unchanged. The automatic pipeline and D34 owner marks
remain in their existing order. The only new stage is inside the single-anchor
`portraitRefine` route: after its graph cut, non-core pixels with geometric
prior `q>.25` in the upper `0.10*anchorHeight` and `0.75*anchorWidth` crown
region are restored before native-resolution matting.

This is deliberately **prior-only**. It does not use a texture-based redirect,
a trained model, external runtime, or network resource. Pixels in the protected
head/torso core are excluded. Routes without one portrait anchor are unchanged.

## Regression harness

`browser.test.mjs` runs D34 and D35 in offline Chromium on all six fixtures:

- `alex_lacamoire1`, `johnsnow_test1`, `kit_with_rose`, `obama1` (pinned public
  originals from the `d9-offline-evidence` artifact);
- `user-photo` and `ref2-sweater` (owner-approved fixtures in `experiments/evidence`).

For every fixture it saves the downloaded PNG, canvas PNG, UI screenshot,
raw-alpha comparison, and engine metrics. The comparison includes changed,
increased/decreased alpha, nonzero/opaque counts, threshold crossings, and
alpha MAE. The test asserts equal dimensions, unchanged `kit_with_rose` and
`user-photo` routes, and an unchanged ref2 face zone. It does not assert visual
acceptance; the public-fixture foreground changes require owner review.

For `ref2-sweater`, `report.json` also contains zonal statistics for:

| Zone | Rectangle `(x,y,w,h)` |
|---|---|
| `crown-notch` | `(470,110,30,200)` |
| `face` | `(330,170,120,110)` |
| `background-fragment` | `(560,317,80,72)` |

Each zone reports nonzero, foreground (`alpha>=128`), opaque, mean alpha, and
D34→D35 changes. Magenta-composited 3× zone crops are saved as evidence.

## Local verification

The offline Chromium run passed all six fixture pairs and the invariant checks.
Raw-alpha results (D34→D35) were:

| Fixture | Changed | Added alpha | Removed alpha | Δ nonzero |
|---|---:|---:|---:|---:|
| alex_lacamoire1 | 42 279 | 40 791 | 1 488 | +29 905 |
| johnsnow_test1 | 13 573 | 13 382 | 191 | +8 684 |
| kit_with_rose | 0 | 0 | 0 | 0 |
| obama1 | 89 255 | 88 956 | 299 | +82 851 |
| user-photo | 0 | 0 | 0 | 0 |
| ref2-sweater | 45 690 | 45 494 | 196 | +43 154 |

Ref2 zonal foreground counts (`alpha>=128`) were `crown-notch` 903→1704,
`face` 13200→13200 with zero changed pixels, and `background-fragment`
2610→2610 with 65 changed pixels. Initial PNG inspection flags a partial crown
recovery rather than complete hair-mass recovery, plus visible foreground
artifacts on Alex/Obama; these results are evidence for owner review, not visual
acceptance.

## Run locally

From the repository root:

```bash
npm install --no-save playwright@1.55.0
npx playwright install --with-deps chromium
node experiments/d35-auto-vision/browser.test.mjs
```

`D35_FIXTURE_DIR` and `D35_EVIDENCE_DIR` can override the input and output
directories for a local run. CI uses `.github/workflows/d35-offline.yml`, which
uploads `d35-browser-evidence` and `d35-standalone` artifacts.

## Status

Draft candidate; owner visual approval is pending. No merge, release, tag, or
production deployment is implied by this experiment.
