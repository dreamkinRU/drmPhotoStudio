# D24 Layered Alpha — Zero Neural experimental candidate

Open index.html offline. D24 preserves D23 as the baseline and adds layered alpha decomposition for semi-transparent objects (glass, smoke, veil, sheer fabric). No model or runtime dependency. RGB unchanged.

## What D24 adds over D23

1. **Multi-layer alpha decomposition** — detects pixels where foreground is partially transparent (alpha 0.05-0.95) AND shows background color bleeding through.
2. **Transmission modeling** — estimates per-pixel transmission coefficient using local color line analysis.
3. **Refractive edge detection** — identifies characteristic double-edge patterns of glass/refractive objects using gradient disparity.
4. **Smoke/veil density estimation** — for volumetric semi-transparency, estimates density from local variance and color desaturation.

## Limitations

- Requires sufficient local color separation between fg and bg
- Highly reflective glass may confuse transmission estimation
- Colored glass tints the transmission model

Draft only; no release or merge.