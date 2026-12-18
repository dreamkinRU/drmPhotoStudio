# D27 Adaptive Dehalo — Zero Neural experimental candidate
## Status: opt-in experiment (visual acceptance NOT passed)

The D23+ stages in this file are **disabled by default** (checkbox "экспериментальные стадии" / `opts.experimental`). With default settings the output is **byte-identical to the approved D22 baseline** on all public fixtures (verified pixel-exact on alex_lacamoire1, johnsnow_test1, kit_with_rose, obama1).

The experimental stages caused a white-halo regression on private photos (shoulders, curly hair) and were reverted to opt-in. They must not be enabled for real work until redesigned and visually approved by the owner.


Open index.html offline. D27 preserves D26 as the baseline and adds adaptive RGB dehalo with confidence gating. No model or runtime dependency.

## What D27 adds over D26

1. **Confidence-gated color recovery** — only modifies RGB where confidence is high.
2. **Local color line modeling** — estimates foreground color from local color line fitting.
3. **Spill suppression** — removes background color contamination from semi-transparent edge pixels.
4. **Adaptive strength** — correction strength scales with confidence and alpha uncertainty.

## RGB Lock compatibility

- RGB Lock ON (default): dehalo disabled, RGB preserved exactly
- RGB Lock OFF: dehalo applied with confidence gating

## Limitations

- Requires sufficient fg/bg color separation
- May over-correct on highly textured foregrounds

Draft only; no release or merge.