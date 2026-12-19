# D26 Tile Performance — Zero Neural experimental candidate
## Status: opt-in experiment (visual acceptance NOT passed)

The D23+ stages in this file are **disabled by default** (checkbox "экспериментальные стадии" / `opts.experimental`). With default settings the output is **byte-identical to the approved D22 baseline** on all public fixtures (verified pixel-exact on alex_lacamoire1, johnsnow_test1, kit_with_rose, obama1).

The experimental stages caused a white-halo regression on private photos (shoulders, curly hair) and were reverted to opt-in. They must not be enabled for real work until redesigned and visually approved by the owner.


Open index.html offline. D26 preserves D25 as the baseline and adds tile-based processing for improved performance on large images. No model or runtime dependency. RGB unchanged.

## What D26 adds over D25

1. **Tile-based processing** — divides image into overlapping tiles (512×512 with 64px overlap).
2. **Adaptive tile sizing** — smaller tiles for detail-rich regions, larger for uniform areas.
3. **Memory-bounded processing** — each tile processed independently, reducing peak memory.
4. **Progressive refinement** — coarse-to-fine tile processing.

## Performance target

- 12MP image: < 5 seconds total processing
- Peak memory: < 500MB

## Limitations

- Tile boundaries may show subtle seams on very gradual alpha transitions
- Global optimizations still run at reduced resolution

Draft only; no release or merge.