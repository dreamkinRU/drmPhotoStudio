# drmPhotoStudio Algorithmic v2

Independent clean-room candidate for fully algorithmic, offline background removal. The runtime is one HTML file with inline JavaScript and a blob worker. It has no neural networks, model weights, model downloads, CDN dependencies, external runtime dependencies, or network APIs.

This package is not the legacy public `/v2/` route. Do not overwrite or redirect `/v2/`; the Algorithmic v2 public path and release version are PENDING.

## Frozen stable product

- [Stable LightLM app](https://dreamkinru.github.io/drmPhotoStudio/)
- [Release v0.5.2 — LightLM](https://github.com/dreamkinRU/drmPhotoStudio/releases/tag/v0.5.2)
- Frozen commit: `356772fd6a6a6de756feb0218da3d260c0fd0fef`

The stable root app and immutable versioned packages are outside this candidate's scope. Static tests pin their current files by SHA-256.

## Baseline and scope

The algorithmic baseline was imported from the standalone D34 HTML at `c64c1a5efa0719b5e192d4956b45b4a7506b7f1f`. Visible stale D22/D34 labels and the export filename were renamed to Algorithmic v2 without changing the algorithm. Mobile layout places the result before controls and the original; desktop remains side-by-side.

Rejected D33/crown behavior, the D35 diagnostic opt-in, D23–D30 experiments, archived photos, and all model-based files are excluded.

The only active fixture is [`fixtures/ref2-sweater/original.png`](fixtures/ref2-sweater/original.png), 704×775 PNG, SHA-256:

```text
62f5792a116760d6b692ce1c011712793783e849047a86cc8550b0709b472353
```

Known baseline defects still requiring visual review: a beige background fragment right of the head and a notch in the hair crown. Technical tests do not claim that these defects are fixed.

## Run offline

Open `index.html` directly in a modern browser. No install, server, internet connection, or model download is used by the product.

## Verify

From the repository root:

```bash
node algorithmic-v2/build/build.mjs --check
node --test tests/algorithmic-v2.test.mjs tests/release-lessons.test.mjs tests/stable-release.test.mjs algorithmic-v2/tests/*.test.mjs
npm install --no-save playwright@1.55.0
npx playwright install --with-deps chromium
node algorithmic-v2/browser.test.mjs
```

Playwright is a development test dependency only. The browser harness uses an offline context, aborts and records every HTTP request, checks the exact title/engine/export name, compares independent canvas and downloaded PNG SHA-256 values, exercises circle/uniform/transparent synthetic inputs, and measures desktop and 390×844 mobile layouts. Ref2 desktop and mobile runs must produce identical PNG bytes.

Evidence is written to `algorithmic-v2-evidence/` by default; set `ALGORITHMIC_V2_EVIDENCE_DIR` to override it. CI is defined in [`.github/workflows/offline-v2.yml`](../.github/workflows/offline-v2.yml).

### Local evidence

Playwright 1.55.0 / Chromium 140 passed all five browser cases with zero external requests and zero page errors. The targeted dependency-free suite passed 14/14 tests, the full `node --test tests/*.test.mjs` suite passed 16/16, and independent `cmp` confirmed the ref2 downloads were identical.

- Ref2 desktop and mobile canvas/downloaded PNG SHA-256: `619315600ce536f2380aaeb1f78bd5629727ab9275285761fb45b3d7e02ee002` for all four files.
- Ref2 alpha: 267,825 opaque, 19,851 soft, 257,924 transparent pixels; route `automatic-classic`.
- Ref2 foreground counts remained at the D34 baseline: crown notch 903, face 13,200, background fragment 2,610. These measurements are regression evidence, not visual acceptance or a claim that the known defects are fixed.
- Synthetic circle used `automatic-uniform` with transparent background and opaque center; synthetic transparent input preserved existing alpha; uniform input failed closed with `No reliable foreground: insufficient color separation` and no PNG export.
- At 390×844, the result was 370 px wide, from y=114 to y=549.28, entirely inside the first viewport. Controls started at y=565.28 and the original at y=1109.13; `scrollWidth=390`. Desktop controls remained left and original/result side-by-side.
- Evidence identity tests prove that PR artifacts record `pull_request.head.sha`, not the merge commit exposed as `GITHUB_SHA`.

Baseline PR evidence is linked in [the reference measurements](../docs/algorithmic/BENCHMARKS.md). See the [combined review guide](../docs/algorithmic/REVIEW.md) for the modular build, extra diagnostics and offline comparison page.

## Gates

Read and update [the release lessons and omission checklist](../docs/release-lessons.md) before every experiment or release PR.

- Technical verification: local passed as documented above; see each PR for commit-specific CI.
- Visual acceptance: PENDING; approver and evidence PENDING.
- Merge target: PENDING.
- Public path: PENDING; `/v2/` is forbidden because it is an immutable legacy package.
- Version and release type: PENDING.
- Tag, Pages deployment, and publication: PENDING explicit owner approval.


### PR52 — Desktop chain controls (Draft)
- Drag handle or arrow keys reorder stages; clicking a stage name toggles it. Each stage has its own numerical threshold and mix, with a single expanded panel and individual reset.
- The Worker validates finite values and allowed ranges before segmentation, processes the exact active array, and reports executed/skipped stages in that order. Zero strength skips computation; manual correction still runs last.
- JSON v3 preserves the queue, parameters, mix, base segmentation settings, and texture mode; v2 import remains supported. A rejected import leaves state unchanged.
- Windows Chromium CI exercises actual mouse drag/drop, stage reset, single accordion, Worker order, and PNG byte equality, and creates 400%/800% crops from the sole pinned ref2 fixture. The default thresholds are unchanged from the prior candidate. Visual acceptance remains PENDING; no Stable edits or publication.
