# D26 Tile Performance — Zero Neural experimental candidate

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