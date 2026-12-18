# D30 Unified Zero-Neural — Complete Pipeline
## Status: opt-in experiment (visual acceptance NOT passed)

The D23+ stages in this file are **disabled by default** (checkbox "экспериментальные стадии" / `opts.experimental`). With default settings the output is **byte-identical to the approved D22 baseline** on all public fixtures (verified pixel-exact on alex_lacamoire1, johnsnow_test1, kit_with_rose, obama1).

The experimental stages caused a white-halo regression on private photos (shoulders, curly hair) and were reverted to opt-in. They must not be enabled for real work until redesigned and visually approved by the owner.


Open `index.html` offline. D30 is the complete zero-neural pipeline combining all improvements from D9 through D29. No model or runtime dependency. Zero CDN requests. Full offline capability.

## Pipeline Architecture

```
Input Image (up to 12MP)
    │
    ├── flatBackdrop (D14) — uniform background fast path
    ├── autoContours (D13) — group photo detection (2-person)
    ├── d9 (D9-D9.6) — color clustering + graph cut + portrait prior
    │       ├── K-means color prototypes (fg/bg)
    │       ├── Potts energy max-flow/min-cut
    │       ├── Portrait geometry prior
    │       └── Chromatic background cleanup
    ├── d20Fusion (D19-D20) — multi-algorithm fusion
    │       ├── Spectral embedding (normalized graph Laplacian)
    │       ├── Random walker (Dirichlet + PCG solver)
    │       ├── Geodesic distance transforms
    │       └── Candidate ranking + silhouette recovery
    ├── humanGeometry22 (D21-D22) — facial geometry + anatomy
    │       ├── Paired eye contrast detection
    │       ├── Head envelope from silhouette + eye line
    │       ├── Jaw-to-neck transition (D22)
    │       ├── Shoulder/background DP boundary (D22)
    │       └── Mirrored alpha recovery + interior hole fill
    ├── steerableHairRecovery (D23) — orientation-agnostic hair
    │       ├── Steerable filter bank (6 orientations × 3 scales)
    │       ├── Local median background modeling
    │       ├── Directional coherence verification
    │       └── Confidence-weighted alpha projection
    ├── layeredAlphaRecovery (D24) — semi-transparent objects
    │       ├── Transmission coefficient estimation
    │       ├── Refractive edge detection (gradient disparity)
    │       └── Local color variance analysis
    ├── occlusionAwareness (D25) — multi-person depth ordering
    │       ├── Relative size + vertical position + boundary sharpness
    │       └── Occlusion boundary refinement
    ├── tileProcessor (D26) — performance for large images
    │       ├── 512×512 tiles with 64px overlap
    │       └── Raised cosine window blending
    ├── adaptiveDehalo (D27) — RGB color recovery (optional)
    │       ├── Local color line modeling
    │       ├── Confidence-gated correction
    │       └── Spill suppression
    └── boundaryRefinement (D29) — final boundary polish
            ├── Active contour-inspired optimization
            ├── T-junction detection and handling
            └── Multi-scale gradient-guided refinement
    │
    └── Output: RGBA PNG
```

## Stage Summary

| Stage | Function | What it does | Activated when |
|-------|----------|--------------|----------------|
| D9 | `d9()` | Color clustering + graph cut + portrait prior | Always (base) |
| D13 | `autoContours()` | Group photo detection | 2 warm anchors found |
| D14 | `flatBackdrop()` | Uniform background fast path | Border is uniform |
| D19-D20 | `d20Fusion()` | Spectral + walker + geodesic fusion | `d20` checkbox on |
| D21-D22 | `humanGeometry22()` | Facial geometry + anatomy + shadow | `d20` checkbox on |
| D23 | `steerableHairRecovery()` | Steerable filter hair recovery | `hair` checkbox on |
| D24 | `layeredAlphaRecovery()` | Semi-transparent object handling | Always (auto-classic) |
| D25 | `occlusionAwareness()` | Multi-person depth ordering | Group photo (2 contours) |
| D26 | `tileProcessor()` | Tile-based performance | Image > 1MP |
| D27 | `adaptiveDehalo()` | RGB color recovery | RGB Lock OFF |
| D28 | `computeMetrics()` | Ground-truth evaluation | Test only |
| D29 | `boundaryRefinement()` | Active contour boundary polish | Always (auto-classic) |

## Key Algorithms

### D23: Steerable Filter Bank
- 2nd derivative of Gaussian: `G''(u;σ) = exp(-(u²+v²)/2σ²)/(2πσ²) · (u²/σ⁴ - 1/σ²)`
- 6 orientations (0°, 30°, 60°, 90°, 120°, 150°) × 3 scales (σ=1.2, 2.4, 4.8)
- Max-pool across orientations → detects strands at any angle
- Works for dark-on-light AND light-on-dark hair
- Directional coherence check rejects isolated noise

### D24: Layered Alpha Decomposition
- Detects semi-transparent pixels (α ∈ 0.05-0.95) with high local color variance
- Gradient disparity identifies refractive double-edges (glass)
- Transmission confidence = f(variance, color variance)
- Refines alpha toward transmission-consistent values

### D25: Occlusion Awareness
- Depth score = 0.4·size + 0.35·vertical + 0.25·boundary_sharpness
- Front person's alpha dominates at overlap regions
- Sharpens partial alpha at occlusion boundaries

### D27: Adaptive Dehalo
- Color line: `observed = α·F + (1-α)·B`, solve for F
- Confidence = f(residual, fg/bg separation)
- Strength = (1-α) · confidence · 0.7
- Only active when RGB Lock is OFF

### D29: Boundary Refinement
- T-junction detection: 6+ alpha transitions in 8-neighborhood
- Active contour: move boundary toward gradient maxima
- 5 iterations, conservative at T-junctions (0.5× step)

## Testing

Browser CI runs `browser.test.mjs` which:
1. Processes 4 public originals through the full pipeline
2. Reports per-stage metrics (changed pixels, reason, timing)
3. Runs individual stress tests for each function (D23-D29)
4. Verifies all functions execute without errors

## Migration from Neural (main v0.5.1)

| Neural component | Zero-neural replacement |
|-----------------|------------------------|
| BiRefNet Lite (ONNX, ~5MB) | `d9()` + `d20Fusion()` |
| MediaPipe Hair Segmenter (TFLite, ~780KB) | `steerableHairRecovery()` |
| `refineObjectMatte()` | `d9()` alpha projection |
| `refineHairClosedForm()` | `steerableHairRecovery()` + `boundaryRefinement()` |
| `removeHairSpill()` | `adaptiveDehalo()` |
| ONNX Runtime Web (~2MB) | None needed |
| Model download (first launch) | None needed |

## Benefits

- **Zero download**: no model weights, no CDN
- **Instant start**: no model loading time
- **Full offline**: works without network
- **Privacy**: zero external requests (CSP enforced)
- **Deterministic**: same input → same output
- **Auditable**: every algorithm is readable JavaScript
- **Single file**: entire pipeline in one HTML file (~150KB)

## Limitations

- Quality on extreme cases may trail state-of-the-art neural models
- Heuristic thresholds may need tuning per use case
- No semantic understanding (cannot distinguish "person" from "statue")
- Very fine sub-pixel hair may not trigger sufficient filter response

Draft only; no release or merge without visual acceptance.
