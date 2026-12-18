# Evidence: D22 baseline restored (commit c880677)

Visual verification that the D23–D29 white-halo regression is reverted.
All result panels are composited on a magenta background so that white
halos and background bleed are maximally visible.

Panels in every image: 1. Original · 2. D22 approved baseline ·
3. OLD D30 (regressed, reverted) · 4. NEW D30 default (= D22, this commit).

- `*-compare.jpg` — full frame.
- `*-zoom.jpg` — 2x zoom on the region with the largest alpha difference
  between the old regressed pipeline and the restored baseline.

Verified numerically as well: new default output has 0 differing alpha
pixels vs the approved D22 evidence on all four public fixtures
(alex_lacamoire1, johnsnow_test1, kit_with_rose, obama1), in both a local
Node harness and the CI Chromium runs. The old regressed version
differed by 18K–41K alpha pixels per photo.

Sources: CI artifacts of runs 50280079231 (D22), 50283314293 (old D30),
50286995278 (new D30) on branch experiment/d9-zero-neural.
