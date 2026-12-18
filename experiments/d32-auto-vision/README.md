# D32 CF Matting — edge-quality candidate (owner review pending)

Open `index.html` offline. D32 is the approved D22 baseline with one change:
**closed-form matting (CF, Levin et al.) is enabled by default** (the `cf`
checkbox, previously off). CF solves a regularized Laplacian system on the
unknown band around the alpha boundary (compact unknown-only formulation,
Jacobi-preconditioned CG, adapted from PyMatting, MIT) and replaces hard
alpha steps with soft transitions.

No model, no runtime dependency, zero CDN requests, full offline capability.
RGB lock stays ON (foreground color decontamination / dehalo remains off:
in owner-photo tests it over-corrected — white patches on the temple,
eroded beard — so it is not part of this candidate).

## Why

Owner review of the owner-provided fixture (experiments/evidence/user-photo)
identified edge quality as the real remaining defect class: jagged contour
steps and light fringes at hair, beard and shoulder/collar boundaries.
Measured on that fixture (local Node harness, native resolution):

| Zone | Metric | D22 | D32 (CF) |
|---|---|---|---|
| hair | hard alpha steps (>200 jump) | 66 | 1 |
| hair | partial-alpha px (soft edge) | 6090 | 8532 |
| beard | hard steps | 39 | 29 |
| shoulders | hard steps | 17 | 13 |

Public fixtures (local harness, whole image): hard steps reduced on
alex_lacamoire1 (550→300), johnsnow_test1 (586→209), obama1 (655→616);
kit_with_rose (group route) unchanged (0 alpha px changed). No metric
regressions; visual zoom review found no eaten areas or new holes.

## Status

Draft candidate. Default files (D22…D31) are untouched and still reproduce
the approved D22 baseline byte-identically. Promotion of CF to the default
pipeline requires owner visual approval. CI: `.github/workflows/d32-offline.yml`
compares D22 vs D32 on the four public fixtures plus the owner fixture and
uploads evidence (`d32-browser-evidence`).
