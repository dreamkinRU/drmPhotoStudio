# D35 Crown Prior — fail-closed D34 default

Open `index.html` offline. The default route is the D34 baseline; D34 and the
stable product files are unchanged. The prior-only crown rule is available only
for diagnosis through `index.html?d35=1`. It is not approved for release.

Before changing or releasing D35, apply the
[release lessons and omission checklist](../../docs/release-lessons.md).

## Why the crown rule is disabled by default

At `2a1a771`, the single-anchor rule had no lower Y bound and restored prior
pixels up to the image frame (`y=0`). Binary alpha and connected-component
inspection showed a broad cap and side artifacts, not a bounded crown repair.
The ref2 crown defect is open to the exterior background, not an enclosed hole.
Bounded and morphological ablations either retained visible artifacts or failed
to recover the target crown, so none is presented as a verified fix.

The default therefore fails closed to D34. A green technical run must not be
interpreted as visual acceptance of crown recovery.

## Regression harness

`browser.test.mjs` runs D34 and default D35 in offline Chromium on all six
fixtures:

- `alex_lacamoire1`, `johnsnow_test1`, `kit_with_rose`, `obama1` (pinned public
  originals from the `d9-offline-evidence` artifact);
- `user-photo` and `ref2-sweater` (owner-provided fixtures in
  `experiments/evidence`).

For every fixture the test asserts equal dimensions, the corrected document
title, zero changed alpha pixels, an identical full canvas PNG, and an identical
SHA-256 for the downloaded PNG. It saves the downloaded PNG, canvas PNG, UI
screenshot, raw-alpha comparison, and engine metrics.

For `ref2-sweater`, `report.json` also contains zonal statistics for:

| Zone | Rectangle `(x,y,w,h)` |
|---|---|
| `crown-notch` | `(470,110,30,200)` |
| `face` | `(330,170,120,110)` |
| `background-fragment` | `(560,317,80,72)` |

Each zone reports nonzero, foreground (`alpha>=128`), opaque, mean alpha, and
D34→D35 changes. Magenta-composited 3× zone crops are saved as evidence.

## Local verification

Playwright 1.55.0 / offline Chromium passed all six default pairs. Every fixture
had `changed=0`, `pngIdentical=true`, and `downloadIdentical=true`:

| Fixture | Changed alpha | Canvas PNG | Downloaded PNG |
|---|---:|---|---|
| alex_lacamoire1 | 0 | identical | identical |
| johnsnow_test1 | 0 | identical | identical |
| kit_with_rose | 0 | identical | identical |
| obama1 | 0 | identical | identical |
| user-photo | 0 | identical | identical |
| ref2-sweater | 0 | identical | identical |

Ref2 default zonal foreground counts remained `crown-notch` 903→903, `face`
13200→13200, and `background-fragment` 2610→2610, with zero changed pixels in
all three zones. Independent `cmp` checks also passed for every downloaded and
canvas PNG pair.

Setting `D35_TEST_OPT_IN=1` additionally runs the rejected ref2 diagnostic route
and writes separate `*-diagnostic-*` evidence. The diagnostic run activated the
old rule (`45 690` changed pixels; crown foreground 903→1704; face unchanged).
This demonstrates the opt-in switch only; it is not visual acceptance. The
original public-fixture diagnostic evidence at `2a1a771` recorded 42 279 changed
pixels for Alex, 13 573 for John Snow, 89 255 for Obama, and 45 690 for ref2.

## Run locally

From the repository root:

```bash
npm install --no-save playwright@1.55.0
npx playwright install --with-deps chromium
node experiments/d35-auto-vision/browser.test.mjs
```

For the additional rejected diagnostic route:

```bash
D35_TEST_OPT_IN=1 node experiments/d35-auto-vision/browser.test.mjs
```

`D35_FIXTURE_DIR` and `D35_EVIDENCE_DIR` can override the input and output
directories. CI uses `.github/workflows/d35-offline.yml` on the experiment branch
and its pull requests, and uploads `d35-browser-evidence` plus `d35-standalone`.

## Status

Safe-default release-candidate plumbing only. Crown recovery remains rejected
pending a new evidence-backed algorithm and owner visual acceptance. No release
version or release type has been selected; no tag, release publication, merge,
or production deployment is implied.
