# D29 Boundary Refinement — Zero Neural experimental candidate
## Status: opt-in experiment (visual acceptance NOT passed)

The D23+ stages in this file are **disabled by default** (checkbox "экспериментальные стадии" / `opts.experimental`). With default settings the output is **byte-identical to the approved D22 baseline** on all public fixtures (verified pixel-exact on alex_lacamoire1, johnsnow_test1, kit_with_rose, obama1).

The experimental stages caused a white-halo regression on private photos (shoulders, curly hair) and were reverted to opt-in. They must not be enabled for real work until redesigned and visually approved by the owner.


Open index.html offline. D29 preserves D28 as the baseline and adds occlusion-aware boundary refinement. No model or runtime dependency. RGB unchanged.

## What D29 adds over D28

1. **Active contour refinement** — snakes/level-set inspired boundary optimization guided by image gradients.
2. **Occlusion-aware T-junction handling** — detects and correctly assigns boundaries at occlusion points.
3. **Multi-scale boundary smoothing** — preserves fine details while removing noise.
4. **Topology preservation** — ensures refined boundaries don't create self-intersections.

## Limitations

- Active contours may shrink on low-contrast boundaries
- T-junction detection requires clear intensity differences

Draft only; no release or merge.