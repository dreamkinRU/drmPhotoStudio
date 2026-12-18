# D25 Occlusion Awareness — Zero Neural experimental candidate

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