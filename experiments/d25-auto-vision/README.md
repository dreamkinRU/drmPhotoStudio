# D25 Occlusion Awareness — Zero Neural experimental candidate
## Status: opt-in experiment (visual acceptance NOT passed)

The D23+ stages in this file are **disabled by default** (checkbox "экспериментальные стадии" / `opts.experimental`). With default settings the output is **byte-identical to the approved D22 baseline** on all public fixtures (verified pixel-exact on alex_lacamoire1, johnsnow_test1, kit_with_rose, obama1).

The experimental stages caused a white-halo regression on private photos (shoulders, curly hair) and were reverted to opt-in. They must not be enabled for real work until redesigned and visually approved by the owner.


Open index.html offline. D25 preserves D24 as the baseline and adds multi-person occlusion handling. No model or runtime dependency. RGB unchanged.

## What D25 adds over D24

1. **Depth ordering heuristics** — estimates relative depth of overlapping persons using relative size, vertical position, and occlusion boundary sharpness.
2. **Occlusion boundary detection** — identifies T-junctions and boundary discontinuities.
3. **Per-person alpha separation** — maintains separate alpha estimates for each detected person.
4. **Group photo refinement** — extends D13-D16 group handling with explicit occlusion reasoning.

## Limitations

- Same-size persons at same depth may have ambiguous ordering
- Severe occlusion (only small part visible) may not be detected

Draft only; no release or merge.