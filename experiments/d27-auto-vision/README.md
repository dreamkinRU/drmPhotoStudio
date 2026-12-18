# D27 Adaptive Dehalo — Zero Neural experimental candidate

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